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
import { parseTimestamp } from '../src/align.mjs';
import { makeWordCaptions } from '../src/captions.mjs';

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

const SFX_MAP = [
  [/siren/i, 'riser'], [/gunshot|gun shot|\bshot\b|boom|bass|heartbeat|drum|impact/i, 'boom'],
  [/whoosh/i, 'whoosh'], [/radio|chatter|static/i, 'static'], [/footstep/i, 'click'],
  [/riser|tension/i, 'riser'], [/drone/i, 'portal'], [/pop/i, 'pop'],
];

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

const scenes = segments.map((segment, index) => {
  const segStart = parseTimestamp(segment.start);
  const segEnd = parseTimestamp(segment.end);
  const overlapping = scriptScenes.filter(scene => scene.start < segEnd && scene.end > segStart);
  const visual = [...new Set(overlapping.map(scene => scene.visual).filter(Boolean))].join(' ');
  const characters = [];
  for (const scene of overlapping) {
    for (const character of scene.characters ?? []) {
      if (!characters.some(existing => existing.name === character.name)) {
        characters.push({ name: character.name, description: character.description });
      }
    }
  }
  const renderer = overlapping.some(scene => scene.renderer === 'three') ? 'three' : overlapping.find(scene => scene.renderer)?.renderer;
  const duration = Number(((segEnd - segStart) * scale).toFixed(2));

  const toSeconds = value => typeof value === 'string' && value.includes(':') ? parseTimestamp(value) : Number(value);
  let wordTimings = [];
  if (Array.isArray(segment.words)) {
    // Segment-local word boundaries.
    wordTimings = segment.words.map(item => ({
      word: item.word ?? item.text,
      start: 0.1 + toSeconds(item.start) * scale,
      end: 0.1 + toSeconds(item.end) * scale,
    }));
  } else if (Array.isArray(timings.words)) {
    // Top-level word boundaries are absolute audio timestamps.
    wordTimings = timings.words.filter(item => {
      const start = toSeconds(item.start ?? item.begin);
      return Number.isFinite(start) && start >= segStart && start < segEnd;
    }).map(item => ({
      word: item.word ?? item.text,
      start: 0.1 + (toSeconds(item.start ?? item.begin) - segStart) * scale,
      end: 0.1 + (toSeconds(item.end ?? item.finish) - segStart) * scale,
    }));
  }
  // Exact word times win. Otherwise use a visible word-by-word estimate across the segment.
  const captions = makeWordCaptions(segment.voiceover, 0.1, duration - 0.05, wordTimings);

  const sounds = [];
  for (const label of segment.sfx ?? []) {
    const match = SFX_MAP.find(([pattern]) => pattern.test(label));
    if (!match || sounds.length >= 4) continue;
    sounds.push({ time: Number((0.3 + sounds.length * 0.9).toFixed(2)), file: `../assets/sfx/${match[1]}.wav`, volume: 0.7 });
  }

  return {
    id: `segment-${segment.scene ?? index + 1}`,
    duration,
    visual,
    characters,
    ...(renderer ? { renderer } : {}),
    captions,
    ...(sounds.length ? { sounds } : {}),
  };
});

const plan = scriptToPlan({
  title: timings.title || 'Timestamps import',
  style: 'rickclips',
  fps: 24,
  width: 540,
  height: 960,
  scenes,
});

const out = path.resolve(args.out ?? 'out/imported-plan.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
const duration = plan.scenes.reduce((sum, scene) => sum + Number(scene.duration), 0);
console.log(`Wrote ${out}`);
console.log(`Scenes: ${plan.scenes.length}, duration: ${duration.toFixed(2)}s, target audio: ${targetDuration.toFixed(2)}s`);
