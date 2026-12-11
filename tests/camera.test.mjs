import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCameraFrame } from '../src/camera.mjs';

test('resolveCameraFrame interpolates from/to and exposes fov and roll', () => {
  const frame = resolveCameraFrame({ from: [10, 5, 0], endFrom: [0, 1, 0], to: [0, 1, 0], fov: 40, roll: 0.2, drift: 0 }, 2, 4, 0);
  assert.ok(Math.abs(frame.from[0] - 5) < 0.001);
  assert.ok(Math.abs(frame.from[2]) < 0.001);
  assert.equal(frame.fov, 40);
  assert.equal(frame.roll, 0.2);
});

test('orbit rotates the camera around its target', () => {
  const frame = resolveCameraFrame({ from: [0, 2, 4], to: [0, 1, 0], orbit: Math.PI / 2, drift: 0 }, 4, 4, 0);
  assert.ok(Math.abs(frame.from[0] + 4) < 0.001);
  assert.ok(Math.abs(frame.from[2]) < 0.001);
  assert.equal(frame.from[1], 2);
});

test('shake is deterministic and time-varying', () => {
  const camera = { from: [0, 1, 4], to: [0, 1, 0], shake: 0.1, drift: 0 };
  const a = resolveCameraFrame(camera, 1, 4, 1.25);
  const b = resolveCameraFrame(camera, 1, 4, 1.25);
  const c = resolveCameraFrame(camera, 1, 4, 2.5);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.from, c.from);
});

test('drift defaults on and can be disabled', () => {
  const drifted = resolveCameraFrame({ from: [0, 1, 4], to: [0, 1, 0] }, 0, 4, 2);
  const still = resolveCameraFrame({ from: [0, 1, 4], to: [0, 1, 0], drift: 0 }, 0, 4, 2);
  assert.notEqual(drifted.from[0], still.from[0]);
  assert.equal(still.from[0], 0);
});
