#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scriptToPlan, parseScriptText } from './script-to-plan.mjs';
import { parseWordTimings, alignScript, countAlignedLines, speechRegionsFromSilenceLog, parseTimestamp } from './align.mjs';
import { buildTimeline } from './scene-plan.mjs';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { if (!out.input) out.input = arg; continue; }
    const key = arg.slice(2);
    if (key === 'help') { out[key] = true; continue; }
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error(`Missing value for --${key}`);
    out[key] = argv[++i];
  }
  return out;
}

const usage = `Usage: node src/script-to-plan-cli.mjs <script.json|script.txt> [--out out/plan.json] [--timings words.json|words.srt|words.vtt] [--audio voice.wav]

  --timings   Word timings from your TTS/ASR step (JSON, SRT, VTT, or "start end word" lines)
  --audio     Voiceover; speech regions are detected with FFmpeg when no timings are supplied
  --threshold Silence threshold for --audio (default -35dB)
  --min-silence Minimum silence in seconds for --audio (default 0.25)`;

const args = parseArgs(process.argv.slice(2));
if (!args.input || args.help) {
  console.log(usage);
  process.exit(args.input ? 0 : 1);
}

const input = path.resolve(args.input);
const out = args.out ? path.resolve(args.out) : path.resolve('out/generated-plan.json');
const raw = fs.readFileSync(input, 'utf8');
let script = input.endsWith('.json') ? JSON.parse(raw) : parseScriptText(raw);

// Optional timestamp sheet: override scene durations with exact start/end times.
if (args.timestamps) {
  const stamps = JSON.parse(fs.readFileSync(path.resolve(args.timestamps), 'utf8'));
  const segments = stamps.segments ?? [];
  segments.forEach((segment, i) => {
    const scene = script.scenes?.[i];
    if (!scene) return;
    const start = parseTimestamp(segment.start);
    const end = parseTimestamp(segment.end);
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) scene.duration = Number((end - start).toFixed(2));
  });
}

let words = [];
let regions = [];
if (args.timings) {
  const timingsFile = path.resolve(args.timings);
  words = parseWordTimings(fs.readFileSync(timingsFile, 'utf8'));
  if (!words.length) throw new Error(`No word timings found in ${timingsFile}`);
}
if (args.audio) {
  const audio = path.resolve(args.audio);
  if (!fs.existsSync(audio)) throw new Error(`Audio file not found: ${audio}`);
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio], { encoding: 'utf8' });
  const audioDuration = Number(probe.stdout?.trim());
  const duration = Number.isFinite(audioDuration) && audioDuration > 0 ? audioDuration : buildTimeline(scriptToPlan(script)).duration;
  const threshold = args.threshold ?? '-35dB';
  const minSilence = args['min-silence'] ?? '0.25';
  const detect = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', audio, '-af', `silencedetect=noise=${threshold}:d=${minSilence}`, '-f', 'null', '-'], { encoding: 'utf8' });
  if (detect.status !== 0) throw new Error(`FFmpeg silence detection failed:\n${detect.stderr}`);
  regions = speechRegionsFromSilenceLog(detect.stderr, duration);
}

if (words.length || regions.length) script = alignScript(script, words, { regions });

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sfxDir = path.join(root, 'assets', 'sfx');
const sfxBase = fs.existsSync(sfxDir) ? path.relative(path.dirname(out), sfxDir).split(path.sep).join('/') : null;
const plan = scriptToPlan(script, sfxBase ? { sfxBase } : {});
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(plan, null, 2));

const stats = countAlignedLines(script);
console.log(`Wrote scene plan: ${out}`);
console.log(`Scenes: ${plan.scenes.length}, duration: ${plan.scenes.reduce((sum, scene) => sum + Number(scene.duration), 0)}s, style: ${plan.style}`);
if (words.length) console.log(`Alignment: ${stats.aligned}/${stats.total} dialogue lines matched ${words.length} word timings`);
else if (regions.length) console.log(`Alignment: ${stats.aligned}/${stats.total} dialogue lines fitted into ${regions.length} detected speech regions`);
