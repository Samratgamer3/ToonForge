#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildTimeline } from '../src/scene-plan.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const valueAfter = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const input = args.find(value => !value.startsWith('--'));
if (!input || args.includes('--help')) {
  console.log('Usage: node scripts/storyboard.mjs <plan.json> [--out out/storyboard.jpg] [--renderer three|2d] [--columns 3]');
  process.exit(input ? 0 : 1);
}
const planPath = path.resolve(input);
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const timeline = buildTimeline(plan);
const renderer = valueAfter('--renderer', 'three');
const columns = Number(valueAfter('--columns', '3'));
if (!['three', '2d'].includes(renderer)) throw new Error('--renderer must be three or 2d');
if (!Number.isInteger(columns) || columns < 1 || columns > 8) throw new Error('--columns must be an integer from 1 to 8');
const output = path.resolve(valueAfter('--out', path.join('out', `${path.basename(planPath, path.extname(planPath))}.storyboard.jpg`)));
fs.mkdirSync(path.dirname(output), { recursive: true });
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'toonforge-storyboard-'));
const renderScript = path.join(root, 'src/render.mjs');
const shots = [];
let cursor = 0;
try {
  for (let index = 0; index < timeline.scenes.length; index++) {
    const scene = timeline.scenes[index];
    const frame = Math.min(Math.ceil(timeline.duration * timeline.fps) - 1,
      Math.max(0, Math.floor((cursor + Number(scene.duration) * 0.5) * timeline.fps)));
    const framesDir = path.join(temp, `scene-${String(index + 1).padStart(3, '0')}`);
    const result = spawnSync(process.execPath, [
      renderScript, planPath, '--renderer', renderer, '--capture', 'jpeg',
      '--quality', '88', '--frame-start', String(frame), '--frame-end', String(frame + 1),
      '--frames-only', framesDir,
    ], { cwd: root, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`Rendering storyboard frame for scene ${index + 1} failed with exit code ${result.status}`);
    const rendered = path.join(framesDir, `frame_${String(frame).padStart(6, '0')}.jpg`);
    if (!fs.existsSync(rendered)) throw new Error(`Expected storyboard frame was not written: ${rendered}`);
    const shot = path.join(temp, `shot_${String(index).padStart(3, '0')}.jpg`);
    fs.copyFileSync(rendered, shot);
    shots.push(shot);
    cursor += Number(scene.duration);
  }
  const rows = Math.ceil(shots.length / columns);
  const filter = `scale=360:-1,tile=${columns}x${rows}:padding=12:margin=12`;
  const result = spawnSync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error', '-framerate', '1',
    '-i', path.join(temp, 'shot_%03d.jpg'), '-vf', filter, '-frames:v', '1', '-q:v', '2', output,
  ], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`FFmpeg could not create the storyboard (exit code ${result.status})`);
  console.log(`Storyboard ready: ${output}`);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
