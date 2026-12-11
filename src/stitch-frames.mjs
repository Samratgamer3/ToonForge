#!/usr/bin/env node
// Stitch a complete frame sequence into the final MP4 with one master audio mix.
// Usage: node src/stitch-frames.mjs <plan.json> <framesDir> --out out/final.mp4 [--audio voice.wav] [--music bed.mp3]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { buildTimeline } from './scene-plan.mjs';
import { buildAudioArgs, collectSoundEvents } from './audio.mjs';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      if (!out.input) out.input = arg;
      else if (!out.frames) out.frames = arg;
      else throw new Error(`Unexpected argument: ${arg}`);
      continue;
    }
    const key = arg.slice(2);
    if (key === 'keep-frames') { out[key] = true; continue; }
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error(`Missing value for --${key}`);
    out[key] = argv[++i];
  }
  return out;
}

function run(cmd, args) {
  const result = spawnSync(cmd, args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${result.stderr || result.stdout}`);
  return result.stdout.trim();
}

const args = parseArgs(process.argv.slice(2));
if (!args.input || !args.frames) {
  console.log('Usage: node src/stitch-frames.mjs <plan.json> <framesDir> --out out/final.mp4 [--master-audio mix.m4a] [--audio voice.wav] [--music bed.mp3] [--crf 20]');
  process.exit(1);
}

const planPath = path.resolve(args.input);
const framesDir = path.resolve(args.frames);
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const timeline = buildTimeline(plan);
const fps = timeline.fps;
const totalFrames = Math.ceil(timeline.duration * fps);
const output = path.resolve(args.out ?? `out/${path.basename(planPath, '.json')}-stitched.mp4`);
const audio = args.audio ? path.resolve(args.audio) : null;
const music = args.music ? path.resolve(args.music) : null;
const masterAudio = args['master-audio'] ? path.resolve(args['master-audio']) : null;
const crf = Math.max(0, Math.min(51, Number(args.crf ?? 20)));
for (const file of [audio, music, masterAudio].filter(Boolean)) if (!fs.existsSync(file)) throw new Error(`Audio file not found: ${file}`);

// Frames can be lossless PNG or faster JPEG captures; the format is auto-detected.
const frameExt = fs.existsSync(path.join(framesDir, 'frame_000000.png')) ? 'png'
  : fs.existsSync(path.join(framesDir, 'frame_000000.jpg')) ? 'jpg'
  : 'png';

// Verify the frame sequence is complete and contiguous before encoding.
const missing = [];
for (let frame = 0; frame < totalFrames; frame++) {
  const file = path.join(framesDir, `frame_${String(frame).padStart(6, '0')}.${frameExt}`);
  if (!fs.existsSync(file)) missing.push(frame);
}
if (missing.length) {
  const preview = missing.slice(0, 12).join(', ');
  throw new Error(`Frame sequence incomplete: ${missing.length}/${totalFrames} frames missing (first: ${preview}${missing.length > 12 ? ', ...' : ''}). Re-run the failed render job(s) before stitching.`);
}
const extra = fs.readdirSync(framesDir).filter(name => /^frame_\d{6}\.(png|jpg)$/.test(name)).length - totalFrames;
if (extra > 0) console.warn(`Warning: ${extra} extra frame(s) in ${framesDir}; they will be ignored.`);

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toonforge-stitch-'));
const silentVideo = path.join(tempDir, 'silent.mp4');
try {
  console.log(`Encoding ${totalFrames} frames at ${fps} fps (${timeline.duration.toFixed(2)} s)`);
  run('ffmpeg', ['-y', '-framerate', String(fps), '-i', path.join(framesDir, `frame_%06d.${frameExt}`), '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', silentVideo]);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  if (masterAudio) {
    run('ffmpeg', ['-y', '-i', silentVideo, '-i', masterAudio, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'copy', '-t', timeline.duration.toFixed(3), '-movflags', '+faststart', output]);
  } else {
    run('ffmpeg', await buildAudioArgs({
      silentVideo,
      output,
      audio,
      music,
      soundEvents: collectSoundEvents(plan),
      planDir: path.dirname(planPath),
      duration: timeline.duration,
    }));
  }
  console.log(`\nVideo ready: ${output}`);
  console.log(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,width,height,r_frame_rate,nb_frames', '-of', 'json', output]));
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
