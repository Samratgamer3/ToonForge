import test from 'node:test';
import assert from 'node:assert/strict';
import { validateScenePlan } from '../src/scene-plan.mjs';

const base = () => ({
  fps: 24,
  scenes: [{ duration: 2, environment: { type: 'room' }, characters: [{ id: 'rick' }], props: [] }],
});

test('a valid gltf character config passes validation', () => {
  const plan = base();
  plan.scenes[0].characters[0].gltf = {
    src: 'assets/characters/rick.glb',
    worldHeight: 1.5,
    animations: { idle: 'Idle', walk: 'Walk' },
  };
  assert.deepEqual(validateScenePlan(plan), []);
});

test('invalid gltf character configs are rejected', () => {
  const plan = base();
  plan.scenes[0].characters[0].gltf = { src: '', worldHeight: -1, animations: [] };
  const errors = validateScenePlan(plan);
  assert.equal(errors.length, 3);
  assert.ok(errors.every(error => error.includes('.gltf')));
});
