import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectPlanQuality } from '../src/quality.mjs';

test('quality checker reports missing camera, static shots and sparse sets', () => {
  const report = inspectPlanQuality({ scenes: [{
    id: 'opening', duration: 6, environment: { type: 'room' },
    characters: [{ id: 'hero', position: [0, 0, 0] }], captions: [],
  }] });
  assert.ok(report.findings.some(item => item.code === 'missing-camera'));
  assert.ok(report.findings.some(item => item.code === 'sparse-set'));
  assert.ok(report.score < 100);
});

test('quality checker catches caption overlap and dense long captions', () => {
  const report = inspectPlanQuality({ scenes: [{
    duration: 6, environment: { type: 'forest' }, camera: { shot: 'wide', from: [4, 3, 8], to: [0, 1, 0] },
    characters: [], captions: [
      { start: 0, end: 4.5, text: 'This is a very long caption that should be split up' },
      { start: 4, end: 5, text: 'Overlapping caption' },
    ],
  }] });
  assert.ok(report.findings.some(item => item.code === 'dense-caption'));
  assert.ok(report.findings.some(item => item.code === 'caption-overlap'));
});

test('quality checker catches overlapping cast and idle travel', () => {
  const report = inspectPlanQuality({ scenes: [{
    duration: 5, environment: { type: 'room' }, camera: { shot: 'tight' },
    characters: [
      { id: 'a', position: [0, 0, 0], endPosition: [1, 0, 0], action: 'idle' },
      { id: 'b', position: [0.2, 0, 0] },
    ],
  }] });
  assert.ok(report.findings.some(item => item.code === 'character-overlap'));
  assert.ok(report.findings.some(item => item.code === 'moving-idle-character'));
  assert.ok(report.findings.some(item => item.code === 'crowded-closeup'));
});

test('quality checker is advisory and does not mutate the plan', () => {
  const plan = { scenes: [{ duration: 2, environment: { type: 'forest' }, characters: [], props: [] }] };
  const before = structuredClone(plan);
  const report = inspectPlanQuality(plan);
  assert.equal(report.sceneCount, 1);
  assert.deepEqual(plan, before);
});

test('quality score is bounded and grade is deterministic', () => {
  const plan = { scenes: Array.from({ length: 5 }, () => ({
    duration: 10, environment: { type: 'room' }, characters: [{ id: 'a', position: [0, 0, 0] }],
  })) };
  const a = inspectPlanQuality(plan), b = inspectPlanQuality(plan);
  assert.deepEqual(a, b);
  assert.ok(a.score >= 0 && a.score <= 100);
});
