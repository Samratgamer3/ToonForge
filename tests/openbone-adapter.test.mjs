import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getOpenBoneSpec, getOpenBoneTransform, getOpenBoneInputs,
  getOpenBoneAnimation, advanceOpenBoneRig,
} from '../src/openbone-adapter.mjs';

test('OpenBone spec requires a source path', () => {
  assert.equal(getOpenBoneSpec({}), null);
  assert.equal(getOpenBoneSpec({ openbone: { src: '  ' } }), null);
  assert.deepEqual(getOpenBoneSpec({ openbone: { src: 'characters/mira.obone' } }), { src: 'characters/mira.obone' });
});

test('artboard is scaled to character height and centred at world position', () => {
  const result = getOpenBoneTransform(
    { position: [2, 0, -1], worldHeight: 2 },
    { x: 10, y: 20, width: 400, height: 200 },
    { offset: [0.1, 0, 0.2] },
  );
  assert.equal(result.scale, 0.01);
  assert.ok(Math.abs(result.position[0]) < 1e-12);
  assert.ok(Math.abs(result.position[0]) < 1e-12);
  assert.ok(Math.abs(result.position[1] + 0.2) < 1e-12);
  assert.ok(Math.abs(result.position[2] + 0.8) < 1e-12);
});

test('state machine inputs only use explicitly mapped names', () => {
  const inputs = getOpenBoneInputs(
    { action: 'walk', speaking: true, pose: 'wave', expression: 'happy' },
    { inputs: { walk: 'moving', talking: 'voice', pose: 'gesture', expression: 'face' } },
  );
  assert.deepEqual(inputs, { moving: true, voice: true, gesture: 'wave', face: 'happy' });
});

test('direct animation resolves action before pose and default', () => {
  assert.equal(getOpenBoneAnimation({ action: 'walk', pose: 'wave' }, { animations: { walk: 'WalkCycle', wave: 'Wave' } }), 'WalkCycle');
  assert.equal(getOpenBoneAnimation({ action: 'idle' }, { animations: { default: 'Idle' } }), 'Idle');
  assert.equal(getOpenBoneAnimation({ action: 'run' }, { stateMachine: 'Hero' }), null);
});

test('fixed-step advancement is repeatable and samples state at step boundaries', () => {
  const calls = [];
  const entry = { time: 0, object: { update: dt => calls.push(dt) } };
  advanceOpenBoneRig(entry, 0.05, t => calls.push(Number(t.toFixed(4))), 0.02);
  assert.equal(entry.time, 0.05);
  assert.deepEqual(calls, [0, 0.02, 0.02, 0.02, 0.04, 0.010000000000000002, 0.05]);
});

test('fixed-step advancement rejects backwards seeking', () => {
  const entry = { time: 1, object: { update() {} } };
  assert.throws(() => advanceOpenBoneRig(entry, 0.5, () => {}), /cannot seek backwards/);
});
