import test from 'node:test';
import assert from 'node:assert/strict';
import { splitFrames, chunkPlan } from '../src/chunks.mjs';

test('splitFrames covers every frame exactly once', () => {
  for (const total of [0, 1, 7, 144, 630, 1451]) {
    for (const workers of [1, 2, 3, 4, 8]) {
      const ranges = splitFrames(total, workers);
      if (total === 0) { assert.equal(ranges.length, 0); continue; }
      assert.equal(ranges[0].start, 0);
      assert.equal(ranges.at(-1).end, total);
      assert.equal(ranges.reduce((sum, r) => sum + r.count, 0), total);
      for (let i = 1; i < ranges.length; i++) assert.equal(ranges[i].start, ranges[i - 1].end);
      const sizes = ranges.map(r => r.count);
      assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    }
  }
});

test('splitFrames clamps workers to available frames', () => {
  assert.equal(splitFrames(3, 8).length, 3);
  assert.equal(splitFrames(10, 0).length, 1);
});

test('chunkPlan derives total frames from fps and scene durations', () => {
  const result = chunkPlan({ fps: 30, scenes: [{ duration: 2 }, { duration: 5 }] }, 4);
  assert.equal(result.totalFrames, 210);
  assert.equal(result.duration, 7);
  assert.equal(result.chunks.length, 4);
});
