#!/usr/bin/env node
// Local parallel renderer: split frames across worker processes, then stitch + mux once.
// Usage: node scripts/render-parallel.mjs <plan.json> --workers 4 --out out/final.mp4
//        [--renderer 2d|three] [--format 9:16|16:9] [--audio voice.wav] [--music bed.mp3]
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chunkPlan } from '../src/chunks.mjs';
import { buildMasterAudioArgs, collectSoundEvents } from '../src/audio.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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

function runProcess(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', env: process.env });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new Error(`${command} ${args.join(' ')} exited with code ${code}`)));
  });
}

const args = parseArgs(process.argv.slice(2));
if (!args.input) {
  console.log('Usage: node scripts/render-parallel.mjs <plan.json> --workers 4 --out out/final.mp4 [--renderer 2d|three] [--format 9:16] [--capture png|jpeg] [--audio voice.wav] [--music bed.mp3]');
  process.exit(1);
}

const planPath = path.resolve(args.input);
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const workers = Math.max(1, Number(args.workers ?? 4));
const { totalFrames, chunks, duration } = chunkPlan(plan, workers);
const out = path.resolve(args.out ?? `out/${path.basename(planPath, '.json')}-parallel.mp4`);
const runDir = path.resolve('out/tmp/parallel', String(Date.now()));
const framesDir = path.join(runDir, 'frames');
fs.mkdirSync(framesDir, { recursive: true });

console.log(`Parallel render: ${totalFrames} frames (${duration.toFixed(2)}s) across ${chunks.length} worker(s)`);

const jobs = chunks.map(chunk => {
  const cmdArgs = [
    path.join(root, 'src/render.mjs'), planPath,
    '--frame-start', String(chunk.start),
    '--frame-end', String(chunk.end),
    '--frames-only', framesDir,
  ];
  if (chunk.renderer) cmdArgs.push('--renderer', chunk.renderer);
  else if (args.renderer) cmdArgs.push('--renderer', args.renderer);
  if (args.renderer) cmdArgs.push('--renderer', args.renderer);
  if (args.format) cmdArgs.push('--format', args.format);
  if (args.capture) cmdArgs.push('--capture', args.capture);
  return runProcess(process.execPath, cmdArgs).then(() => {
    console.log(`Worker ${chunk.index + 1}/${chunks.length} done (frames ${chunk.start}-${chunk.end - 1})`);
  });
});

try {
  await Promise.all(jobs);
} catch (error) {
  console.error(`\n${error.message}`);
  console.error(`Frames are kept in ${framesDir}; fix the failure and stitch manually with:`);
  console.error(`  node src/stitch-frames.mjs ${path.relative(process.cwd(), planPath)} ${path.relative(process.cwd(), framesDir)} --out ${path.relative(process.cwd(), out)}`);
  process.exit(1);
}

const stitchArgs = [path.join(root, 'src/stitch-frames.mjs'), planPath, framesDir, '--out', out];
if (args.crf) stitchArgs.push('--crf', args.crf);
const masterPath = path.join(runDir, 'master.m4a');
const masterArgs = await buildMasterAudioArgs({
  output: masterPath,
  audio: args.audio ? path.resolve(args.audio) : null,
  music: args.music ? path.resolve(args.music) : null,
  soundEvents: collectSoundEvents(plan),
  planDir: path.dirname(planPath),
  duration,
});
if (masterArgs) {
  await runProcess('ffmpeg', masterArgs);
  stitchArgs.push('--master-audio', masterPath);
}
await runProcess(process.execPath, stitchArgs);
fs.rmSync(runDir, { recursive: true, force: true });
