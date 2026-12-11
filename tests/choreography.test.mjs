import test from 'node:test';
import assert from 'node:assert/strict';
import { cueAt, sampleMove, validateChoreography } from '../src/choreography.mjs';
import { validateScenePlan, buildTimeline } from '../src/scene-plan.mjs';

const valid = {
  version: 1,
  tracks: [{
    characterId: 'mira',
    cues: [
      { at: 0, type: 'animation', name: 'idle', loop: true },
      { at: 1, type: 'look', target: 'friend' },
      { at: 2, type: 'move', position: [2, 0, 0], duration: 2, easing: 'smooth' },
      { at: 4, type: 'expression', value: 'surprised' },
    ],
  }],
};

test('accepts valid scene-local choreography and character references', () => {
  assert.deepEqual(validateChoreography(valid, ['mira', 'friend'], 5), []);
});

test('rejects unsupported versions, unknown characters, and duplicate tracks', () => {
  const value = structuredClone(valid);
  value.version = 2;
  value.tracks.push({ characterId: 'mira', cues: [] });
  assert.ok(validateChoreography(value, ['mira'], 5).some(error => error.includes('version must be 1')));
  assert.ok(validateChoreography(value, ['mira'], 5).some(error => error.includes('duplicates track')));
  assert.ok(validateChoreography(valid, [], 5).some(error => error.includes('does not match a character')));
});

test('rejects unsorted cues, invalid timestamps, and unknown cue types', () => {
  const value = { version: 1, tracks: [{ characterId: 'mira', cues: [
    { at: 2, type: 'animation', name: 'idle' },
    { at: 1, type: 'teleport' },
    { at: 9, type: 'expression', value: 'happy' },
  ] }] };
  const errors = validateChoreography(value, ['mira'], 5);
  assert.ok(errors.some(error => error.includes('nondecreasing order')));
  assert.ok(errors.some(error => error.includes('within the scene duration')));
  assert.ok(errors.some(error => error.includes('type must be one of')));
});

test('validates movement vectors, durations, easing and look targets', () => {
  const value = { version: 1, tracks: [{ characterId: 'mira', cues: [
    { at: 1, type: 'move', position: [1, 2], duration: 5, easing: 'bounce' },
    { at: 2, type: 'look', target: 'missing' },
    { at: 3, type: 'look', target: 'friend', position: [0, 0, 0] },
  ] }] };
  const errors = validateChoreography(value, ['mira', 'friend'], 5);
  assert.ok(errors.some(error => error.includes('finite [x,y,z] vector')));
  assert.ok(errors.some(error => error.includes('finish within the scene')));
  assert.ok(errors.some(error => error.includes('easing must')));
  assert.ok(errors.some(error => error.includes('does not match a character')));
  assert.ok(errors.some(error => error.includes('exactly one of target or position')));
});

test('samples the most recent cue and deterministic movement interpolation', () => {
  const track = { cues: [
    { at: 0, type: 'animation', name: 'idle' },
    { at: 2, type: 'animation', name: 'talk' },
  ] };
  assert.equal(cueAt(track, 'animation', 1).name, 'idle');
  assert.equal(cueAt(track, 'animation', 2).name, 'talk');
  assert.deepEqual(sampleMove({ at: 1, type: 'move', position: [4, 2, 0], duration: 2 }, [0, 0, 0], 2), [2, 1, 0]);
});

test('scene-plan validation includes choreography and preserves plans without it', () => {
  const plan = {
    scenes: [{
      duration: 5, environment: {}, characters: [{ id: 'mira' }, { id: 'friend' }],
      choreography: valid,
    }],
  };
  assert.deepEqual(validateScenePlan(plan), []);
  assert.equal(buildTimeline(plan).duration, 5);
  plan.scenes[0].choreography.tracks[0].characterId = 'missing';
  assert.ok(validateScenePlan(plan).some(error => error.includes('choreography')));
});
