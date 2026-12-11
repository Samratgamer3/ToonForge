import test from 'node:test';
import assert from 'node:assert/strict';
import { splitFrames, chunkPlan, planChunks, rendererGroups } from '../src/chunks.mjs';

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

test('planChunks splits at renderer boundaries and covers every frame once', () => {
  const plan = { fps: 24, scenes: [
    { duration: 1, renderer: '2d' },
    { duration: 1, renderer: '2d' },
    { duration: 1, renderer: 'three' },
  ] };
  const chunks = planChunks(plan, 2);
  const two = chunks.filter(c => c.renderer === '2d');
  const three = chunks.filter(c => c.renderer === 'three');
  assert.ok(two.length && three.length);
  assert.equal(two.at(-1).end, 48);
  assert.equal(three[0].start, 48);
  assert.equal(three.at(-1).end, 72);
  const covered = chunks.flatMap(c => Array.from({ length: c.end - c.start }, (_, i) => c.start + i));
  assert.deepEqual(covered, Array.from({ length: 72 }, (_, i) => i));
});

test('plan.renderer is the default and planChunks matches splitFrames without overrides', () => {
  const groups = rendererGroups({ renderer: 'three', fps: 24, scenes: [{ duration: 1 }, { duration: 1 }] }, 48);
  assert.deepEqual(groups, [{ renderer: 'three', start: 0, end: 48 }]);
  assert.equal(planChunks({ renderer: 'three', fps: 24, scenes: [{ duration: 1 }, { duration: 1 }] }, 2).every(c => c.renderer === 'three'), true);
  const plain = planChunks({ fps: 24, scenes: [{ duration: 3 }] }, 2);
  assert.deepEqual(plain.map(c => [c.start, c.end]), splitFrames(72, 2).map(c => [c.start, c.end]));
});

test('120s clips and 5min+ long-form split across 1-8 workers', () => {
  const clip = { fps: 24, scenes: [{ duration: 60 }, { duration: 60 }] };
  for (let workers = 1; workers <= 8; workers++) {
    const result = chunkPlan(clip, workers);
    assert.equal(result.totalFrames, 2880);
    assert.equal(result.chunks.length, workers);
    assert.equal(result.chunks.reduce((sum, chunk) => sum + chunk.count, 0), 2880);
    assert.equal(result.chunks.at(-1).end, 2880);
  }
  const long = chunkPlan({ fps: 24, scenes: [{ duration: 150 }, { duration: 150 }] }, 8);
  assert.equal(long.totalFrames, 7200);
  assert.equal(long.chunks.length, 8);
  assert.equal(long.chunks.reduce((sum, chunk) => sum + chunk.count, 0), 7200);
});
