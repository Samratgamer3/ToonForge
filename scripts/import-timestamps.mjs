#!/usr/bin/env node
// Import a scene script plus a timestamped narration JSON into a renderable plan.
// Usage: node scripts/import-timestamps.mjs <script.txt> <timestamps.json> [--audio voice.mp3|--duration 41.09] [--out examples/plan.json]
//
// Timestamps shape: { title, segments: [{ scene, start: "0:04", end: "0:14", voiceover, sfx: [], music }] }
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseScriptText, scriptToPlan } from '../src/script-to-plan.mjs';
import { parseTimestamp, distributeAcrossRegions, speechRegionsFromSilenceLog } from '../src/align.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { (out.positional ??= []).push(arg); continue; }
    const key = arg.slice(2);
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error(`Missing value for --${key}`);
    out[key] = argv[++i];
  }
  return out;
}

function audioDuration(file) {
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  if (probe.status !== 0) throw new Error(`ffprobe failed for ${file}: ${probe.error?.message || probe.stderr}`);
  return Number(probe.stdout.trim());
}

function speechRegions(file, duration) {
  const detect = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-35dB:d=0.25', '-f', 'null', '-'], { encoding: 'utf8' });
  if (detect.status !== 0) return null;
  return speechRegionsFromSilenceLog(detect.stderr, duration);
}

function chunkText(text, maxWords = 6) {
  const chunks = [];
  for (const sentence of String(text ?? '').split(/(?<=[.!?])\s+/).filter(Boolean)) {
    const words = sentence.split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length; i += maxWords) chunks.push(words.slice(i, i + maxWords).join(' '));
  }
  return chunks;
}

const SFX_MAP = [
  [/siren/i, 'riser'], [/gunshot|gun shot|\bshot\b|boom|bass|heartbeat|drum|impact/i, 'boom'],
  [/whoosh/i, 'whoosh'], [/radio|chatter|static/i, 'static'], [/footstep/i, 'click'],
  [/riser|tension/i, 'riser'], [/drone/i, 'portal'], [/pop/i, 'pop'],
];

const LOCATION_HINTS = [
  [/urban|street|alley|sidewalk|city/i, 'street'], [/garage|workshop/i, 'garage'],
  [/lab|laboratory/i, 'lab'], [/forest|woods|jungle/i, 'forest'],
  [/office|cubicle/i, 'office'], [/space|ship|cockpit/i, 'spaceship'],
  [/kitchen/i, 'kitchen'], [/school|classroom/i, 'school'], [/beach|ocean/i, 'beach'],
];

const FALLBACK_PROPS = {
  street: { type: 'streetlamp', position: [1.6, 0, -1.8] },
  room: { type: 'desk', position: [1.4, 0, -0.8] },
  office: { type: 'desk', position: [1.4, 0, -0.8] },
  garage: { type: 'crate', position: [-1.5, 0, -1.2] },
  lab: { type: 'flask', position: [1.2, 0, -0.7] },
  spaceship: { type: 'tv', position: [1.2, 0, -1.2] },
  forest: { type: 'tree', position: [-1.6, 0, -1.5] },
  outdoor: { type: 'bench', position: [-1.5, 0, -1.2] },
};

const args = parseArgs(process.argv.slice(2));
const [scriptPath, timingsPath] = args.positional ?? [];
if (!scriptPath || !timingsPath) {
  console.log('Usage: node scripts/import-timestamps.mjs <script.txt> <timestamps.json> [--audio voice.mp3|--duration 41.09] [--out examples/plan.json]');
  process.exit(1);
}

const parsed = parseScriptText(fs.readFileSync(scriptPath, 'utf8'));
const timings = JSON.parse(fs.readFileSync(timingsPath, 'utf8'));
const segments = timings.segments ?? [];
if (!segments.length) throw new Error(`No segments found in ${timingsPath}`);

let cursor = 0;
const scriptScenes = parsed.scenes.map(scene => {
  const row = { ...scene, start: cursor, end: cursor + Number(scene.duration) };
  cursor = row.end;
  return row;
});

const declaredTotal = parseTimestamp(segments.at(-1).end) - parseTimestamp(segments[0].start);
const targetDuration = args.audio ? audioDuration(path.resolve(args.audio)) : Number(args.duration ?? declaredTotal);
if (!(targetDuration > 0) || !(declaredTotal > 0)) throw new Error('Could not determine durations');
const scale = targetDuration / declaredTotal;
const regions = args.audio ? speechRegions(path.resolve(args.audio), targetDuration) : null;

const SHOTS = ['wide', 'medium', 'tight', 'closeup'];
const scenes = [];
let shotIndex = 0;
let previousShot = null;

segments.forEach((segment, index) => {
  const segStart = parseTimestamp(segment.start);
  const segEnd = parseTimestamp(segment.end);
  const overlapping = scriptScenes.filter(scene => scene.start < segEnd && scene.end > segStart);
  const visual = [...new Set(overlapping.map(scene => scene.visual).filter(Boolean))].join(' ');
  const characters = [];
  for (const scene of overlapping) {
    for (const character of scene.characters ?? []) {
      if (!characters.some(existing => existing.name === character.name)) characters.push({ name: character.name, description: character.description });
    }
  }
  const renderer = overlapping.some(scene => scene.renderer === 'three') ? 'three' : overlapping.find(scene => scene.renderer)?.renderer;
  let location = '';
  for (const scene of overlapping) {
    const background = scene.environment?.background ?? '';
    for (const [pattern, name] of LOCATION_HINTS) if (pattern.test(background) || pattern.test(scene.location ?? '')) location ||= name;
  }

  const totalDuration = (segEnd - segStart) * scale;
  const parts = Math.max(1, Math.ceil(totalDuration / 6));
  const partDuration = totalDuration / parts;
  const chunks = chunkText(segment.voiceover);
  const perPart = Math.max(1, Math.ceil(chunks.length / parts));

  for (let part = 0; part < parts; part++) {
    let shot = SHOTS[shotIndex % SHOTS.length];
    const crowded = characters.length > 1;
    if (shot === previousShot || (crowded && (shot === 'tight' || shot === 'closeup'))) {
      shot = SHOTS.find(candidate => candidate !== previousShot && !(crowded && (candidate === 'tight' || candidate === 'closeup'))) ?? 'medium';
    }
    previousShot = shot;
    shotIndex++;

    const partChunks = chunks.slice(part * perPart, (part + 1) * perPart);
    const offset = (segStart + (segEnd - segStart) * (part / parts)) * scale;
    const clipped = regions
      ? regions
          .map(region => ({ start: Math.max(region.start, offset), end: Math.min(region.end, offset + partDuration) }))
          .filter(region => region.end > region.start)
          .map(region => ({ start: region.start - offset, end: region.end - offset }))
      : [];
    let captions;
    if (partChunks.length && clipped.length) {
      captions = distributeAcrossRegions(partChunks.map(text => ({ text })), clipped)
        .map(({ text, start, end }) => ({ text, start, end }));
    } else {
      const usable = Math.max(0.5, partDuration - 0.2);
      const per = usable / Math.max(1, partChunks.length);
      captions = partChunks.map((text, i) => ({
        start: Number((0.1 + i * per).toFixed(2)),
        end: Number(Math.min(partDuration - 0.05, 0.1 + (i + 1) * per * 0.95).toFixed(2)),
        text,
      }));
    }

    const sounds = [];
    if (part === 0) {
      for (const label of segment.sfx ?? []) {
        const match = SFX_MAP.find(([pattern]) => pattern.test(label));
        if (!match || sounds.length >= 4) continue;
        sounds.push({ time: Number((0.3 + sounds.length * 0.9).toFixed(2)), file: `../assets/sfx/${match[1]}.wav`, volume: 0.7 });
      }
    }

    // Keep captions inside the scene after rounding and region clipping.
    captions = captions
      .map(caption => ({
        ...caption,
        start: Math.max(0, Math.min(caption.start, partDuration - 0.1)),
        end: Math.min(caption.end, partDuration - 0.05),
      }))
      .filter(caption => caption.end > caption.start && caption.text.trim());

    scenes.push({
      id: `segment-${segment.scene ?? index + 1}${parts > 1 ? `-${part + 1}` : ''}`,
      duration: Number(partDuration.toFixed(2)),
      visual,
      characters,
      shot,
      ...(location ? { location } : {}),
      ...(renderer ? { renderer } : {}),
      captions,
      ...(sounds.length ? { sounds } : {}),
    });
  }
});

const plan = scriptToPlan({
  title: timings.title || 'Timestamps import',
  style: 'rickclips',
  fps: 24,
  width: 540,
  height: 960,
  scenes,
});

// Guarantee at least one story prop in character scenes.
for (const scene of plan.scenes) {
  if ((scene.props ?? []).length || !(scene.characters ?? []).length) continue;
  const key = scene.environment?.location ?? scene.environment?.type ?? 'room';
  scene.props = [{ ...(FALLBACK_PROPS[key] ?? FALLBACK_PROPS.room) }];
}

const out = path.resolve(args.out ?? 'out/imported-plan.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
const duration = plan.scenes.reduce((sum, scene) => sum + Number(scene.duration), 0);
console.log(`Wrote ${out}`);
console.log(`Scenes: ${plan.scenes.length}, duration: ${duration.toFixed(2)}s, target audio: ${targetDuration.toFixed(2)}s${regions ? `, speech regions: ${regions.length}` : ''}`);
