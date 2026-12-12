import test from 'node:test';
import assert from 'node:assert/strict';
import { solveTwoBone, sampleStickman } from '../src/stickman.mjs';

test('two-bone IK reaches an in-range target', () => {
  const { end } = solveTwoBone({ x: 0, y: 0 }, { x: 0.2, y: 0.1 }, 0.16, 0.15, 1);
  assert.ok(Math.hypot(end.x - 0.2, end.y - 0.1) < 1e-6);
});

test('two-bone IK clamps an out-of-range target', () => {
  const { end } = solveTwoBone({ x: 0, y: 0 }, { x: 5, y: 0 }, 0.16, 0.15, 1);
  assert.ok(Math.abs(Math.hypot(end.x, end.y) - (0.16 + 0.15)) < 1e-3);
});

test('the elbow stays one upper-arm length from the shoulder', () => {
  const { joint } = solveTwoBone({ x: 0, y: 0 }, { x: 0.2, y: 0.05 }, 0.16, 0.15, 1);
  assert.ok(Math.abs(Math.hypot(joint.x, joint.y) - 0.16) < 1e-6);
});

test('sampling is deterministic and actions differ', () => {
  const a = sampleStickman({ action: 'run', time: 0.4, phase: 0.2 });
  const b = sampleStickman({ action: 'run', time: 0.4, phase: 0.2 });
  assert.deepEqual(a, b);
  const idle = sampleStickman({ action: 'idle', time: 0.4, phase: 0.2 });
  assert.notDeepEqual(a.footL, idle.footL);
});

test('walking lifts the feet across the cycle', () => {
  const a = sampleStickman({ action: 'walk', time: 0 });
  const b = sampleStickman({ action: 'walk', time: Math.PI / 5.5 / 2 });
  assert.notEqual(a.footL.y, b.footL.y);
});

test('aim puts the right hand forward and higher than the left', () => {
  const aim = sampleStickman({ action: 'aim', time: 0 });
  assert.ok(aim.handR.x > aim.handL.x);
  assert.ok(aim.handR.y < aim.handL.y);
});
