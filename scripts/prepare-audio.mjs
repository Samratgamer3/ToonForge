#!/usr/bin/env node
// Prepare one master audio track for the whole timeline.
// Usage: node scripts/prepare-audio.mjs <plan.json> [--audio voice.wav] [--music bed.mp3] [--out out/master.m4a]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildTimeline } from '../src/scene-plan.mjs';
import { buildMasterAudioArgs, collectSoundEvents } from '../src/audio.mjs';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { if (!out.input) out.input = arg; continue; }
    const key = arg.slice(2);
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error(`Missing value for --${key}`);
    out[key] = argv[++i];
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (!args.input) {
  console.log('Usage: node scripts/prepare-audio.mjs <plan.json> [--audio voice.wav] [--music bed.mp3] [--out out/master.m4a]');
  process.exit(1);
}

const planPath = path.resolve(args.input);
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const timeline = buildTimeline(plan);
const audio = args.audio ? path.resolve(args.audio) : null;
const music = args.music ? path.resolve(args.music) : null;
const output = path.resolve(args.out ?? 'out/master.m4a');
for (const file of [audio, music].filter(Boolean)) if (!fs.existsSync(file)) throw new Error(`Audio file not found: ${file}`);

const ffmpegArgs = await buildMasterAudioArgs({
  output,
  audio,
  music,
  soundEvents: collectSoundEvents(plan),
  planDir: path.dirname(planPath),
  duration: timeline.duration,
});

if (!ffmpegArgs) {
  console.log('No narration, music, or sound events to mix; leaving the video silent.');
  process.exit(0);
}

fs.mkdirSync(path.dirname(output), { recursive: true });
const result = spawnSync('ffmpeg', ffmpegArgs, { encoding: 'utf8' });
if (result.status !== 0) throw new Error(`FFmpeg master-audio mix failed:\n${result.stderr}`);
console.log(`Master audio ready: ${output}`);
