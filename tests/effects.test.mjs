import test from 'node:test';
import assert from 'node:assert/strict';
import { inferEffects, normalizeEffects, EFFECT_TYPES } from '../src/effects.mjs';

test('inferEffects maps script keywords to capped effects', () => {
  const effects = inferEffects('Police lights flash as a gunshot rings out in the rain with a glitch');
  assert.ok(effects.length > 0 && effects.length <= 3);
  assert.ok(effects.every(effect => EFFECT_TYPES.has(effect.type)));
  assert.ok(effects.some(effect => effect.type === 'police_lights'));
  assert.ok(effects.some(effect => effect.type === 'impact'));
});

test('inferEffects returns nothing for plain text', () => {
  assert.deepEqual(inferEffects('Two friends talk in a quiet room'), []);
});

test('normalizeEffects clamps values and drops unknown types', () => {
  const normalized = normalizeEffects([
    { type: 'flash', at: -2, duration: 0, intensity: 9 },
    { type: 'not-a-real-effect' },
  ]);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].at, 0);
  assert.equal(normalized[0].duration, 0.05);
  assert.equal(normalized[0].intensity, 2);
});
