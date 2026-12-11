#!/usr/bin/env node
// Print a GitHub Actions matrix (and totals) for parallel frame rendering.
// Usage: node scripts/chunk-plan.mjs <plan.json> [--workers 4] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { chunkPlan } from '../src/chunks.mjs';

const args = process.argv.slice(2);
const input = args.find(arg => !arg.startsWith('--'));
const workersIndex = args.indexOf('--workers');
const workers = workersIndex >= 0 ? Number(args[workersIndex + 1]) : 4;

if (!input) {
  console.log('Usage: node scripts/chunk-plan.mjs <plan.json> [--workers 4] [--json]');
  process.exit(1);
}

const plan = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'));
const result = chunkPlan(plan, workers);
console.log(JSON.stringify({
  totalFrames: result.totalFrames,
  duration: result.duration,
  fps: result.fps,
  workers: result.chunks.length,
  matrix: { chunk: result.chunks },
}, null, 2));
