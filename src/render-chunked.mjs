#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildTimeline } from './scene-plan.mjs';
import { buildAudioArgs, collectSoundEvents } from './audio.mjs';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { if (!out.input) out.input = a; continue; }
    const k = a.slice(2);
    if (k === 'keep-frames') { out[k] = true; continue; }
    if (!argv[i + 1]) throw new Error(`Missing value for --${k}`);
    out[k] = argv[++i];
  }
  return out;
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${r.stderr || r.stdout}`);
  return r.stdout.trim();
}

const args = parseArgs(process.argv.slice(2));
if (!args.input) {
  console.log('Usage: node src/render-chunked.mjs <plan.json> --chunk-seconds 20 --out out/final.mp4 [--renderer 2d|three] [--format 9:16] [--audio voice.wav] [--music bed.mp3]');
  process.exit(1);
}
const chunkSeconds = Number(args['chunk-seconds'] ?? 20);
if (!(chunkSeconds > 0)) throw new Error('--chunk-seconds must be > 0');
const planPath = path.resolve(args.input);
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const timeline = buildTimeline(plan);
const out = path.resolve(args.out ?? `out/${path.basename(planPath, '.json')}-chunked.mp4`);
const audio = args.audio ? path.resolve(args.audio) : null;
const music = args.music ? path.resolve(args.music) : null;
for (const file of [audio, music].filter(Boolean)) if (!fs.existsSync(file)) throw new Error(`Audio file not found: ${file}`);
const tmp = path.resolve('out/tmp/chunks', String(Date.now()));
fs.mkdirSync(tmp, { recursive: true });

// Chunk by scene boundaries (keeps scene-plan contract intact).
let bucket = [], bucketDur = 0, part = 0;
const parts = [];
function flush() {
  if (!bucket.length) return;
  part++;
  parts.push({ part, scenes: bucket, duration: bucketDur });
  bucket = [];
  bucketDur = 0;
}
for (const scene of plan.scenes) {
  const dur = Number(scene.duration);
  if (bucketDur + dur > chunkSeconds && bucket.length) flush();
  bucket.push(scene);
  bucketDur += dur;
  if (bucketDur >= chunkSeconds) flush();
}
flush();

const concatList = [];
for (const p of parts) {
  const scenes = p.scenes.map(scene => ({ ...scene, sounds: [] }));
  const partPlan = { ...plan, scenes, title: `${plan.title || 'toonforge'}-part-${p.part}` };
  const planFile = path.join(tmp, `part-${p.part}.json`);
  const mp4 = path.join(tmp, `part-${p.part}.mp4`);
  fs.writeFileSync(planFile, JSON.stringify(partPlan, null, 2));
  const cmdArgs = ['src/render.mjs', planFile, '--out', mp4];
  if (args.renderer) cmdArgs.push('--renderer', args.renderer);
  if (args.format) cmdArgs.push('--format', args.format);
  console.log(`\nRendering chunk ${p.part}/${parts.length} (${p.duration.toFixed(2)}s)`);
  const r = spawnSync(process.execPath, cmdArgs, { stdio: 'inherit', env: process.env });
  if (r.status !== 0) process.exit(r.status || 1);
  concatList.push(`file '${mp4.replace(/'/g, "'\\''")}'`);
}

fs.mkdirSync(path.dirname(out), { recursive: true });
let silentVideo;
if (parts.length === 1) {
  silentVideo = path.join(tmp, 'part-1.mp4');
} else {
  silentVideo = path.join(tmp, 'silent.mp4');
  const listFile = path.join(tmp, 'concat.txt');
  fs.writeFileSync(listFile, concatList.join('\n'));
  run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', silentVideo]);
}

// Mix narration, music, and SFX once against the full concatenated video.
run('ffmpeg', await buildAudioArgs({
  silentVideo,
  output: out,
  audio,
  music,
  soundEvents: collectSoundEvents(plan),
  planDir: path.dirname(planPath),
  duration: timeline.duration,
}));

console.log(`\nChunked video ready: ${out}`);
console.log(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,width,height,nb_frames', '-of', 'default', out]));
