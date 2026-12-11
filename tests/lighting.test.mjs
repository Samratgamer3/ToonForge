import test from 'node:test';
import assert from 'node:assert/strict';
import { inferLighting, resolveLighting, LIGHTING_PRESETS } from '../src/lighting.mjs';

test('inferLighting reads mood words from the script', () => {
  assert.equal(inferLighting('a dark haunted night'), 'night');
  assert.equal(inferLighting('sunset over the city'), 'dusk');
  assert.equal(inferLighting('neon cyberpunk alley'), 'neon');
  assert.equal(inferLighting('noir detective in the rain'), 'noir');
  assert.equal(inferLighting('spaceship cockpit'), 'sci_fi');
  assert.equal(inferLighting('cozy warm room'), 'cozy');
  assert.equal(inferLighting('nothing special'), 'day');
  assert.equal(inferLighting('quiet hallway', { location: 'basement' }), 'horror');
});

test('resolveLighting accepts aliases, overrides, and explicit objects', () => {
  assert.equal(resolveLighting({ lighting: 'sunset' }).name, 'dusk');
  assert.equal(resolveLighting({ lighting: 'cyberpunk' }).name, 'neon');
  assert.equal(resolveLighting({ lighting: 'not-a-preset' }).name, 'day');
  const custom = resolveLighting({ lighting: { vignette: 0.9, tint: 'rgba(1,2,3,.5)' } });
  assert.equal(custom.name, 'custom');
  assert.equal(custom.vignette, 0.9);
  assert.equal(custom.tint, 'rgba(1,2,3,.5)');
  for (const [name, preset] of Object.entries(LIGHTING_PRESETS)) {
    assert.ok(Array.isArray(preset.key) && preset.key.length === 3, name);
    assert.ok(Number.isFinite(preset.ambient), name);
  }
});
