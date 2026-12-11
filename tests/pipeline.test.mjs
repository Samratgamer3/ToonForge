import test from 'node:test';
import assert from 'node:assert/strict';
import { scriptToPlan, parseScriptText } from '../src/script-to-plan.mjs';
import { resolveStyle, STYLE_PRESETS } from '../src/styles.mjs';
import { collectSoundEvents } from '../src/audio.mjs';

test('parseScriptText converts SCENE and Dialogue blocks into a valid plan', () => {
  const script = parseScriptText(`
STYLE: 2D adult animated sci-fi comedy, bold outlines
SCENE 1 (0:00 - 0:05)
Visual Prompt: Tight shot in a cluttered garage with a portal.
Dialogue:
Scientist: Why is the TV buffering?
Teen: Maybe unplug the router?
SCENE 2 (0:05 - 0:08)
Visual Prompt: Wide shot.
Dialogue:
Alien: Have you tried turning it off and on again?
`);
  const plan = scriptToPlan(script);
  assert.equal(plan.scenes.length, 2);
  assert.equal(plan.scenes[0].duration, 5);
  assert.equal(plan.scenes[1].duration, 3);
  assert.equal(plan.style.includes('sci-fi'), true);
  assert.equal(plan.scenes[0].captions.length, 2);
  assert.equal(plan.scenes[0].characters.length, 2);
  assert.equal(plan.scenes[0].characters[0].speech.length, 1);
});

test('scriptToPlan accepts explicit scene objects and preserves dialogue timing', () => {
  const plan = scriptToPlan({
    title: 'Test',
    style: 'rickclips',
    scenes: [{
      duration: 4,
      location: 'lab',
      shot: 'tight',
      characters: [{ id: 'a', name: 'A' }],
      dialogue: [{ character: 'a', text: 'Hello there.', start: 1, end: 3 }],
    }],
  });
  assert.equal(plan.scenes.length, 1);
  assert.equal(plan.scenes[0].captions[0].text, 'Hello there.');
  assert.deepEqual(plan.scenes[0].characters[0].speech, [[1, 3]]);
});

test('style presets resolve aliases and fall back safely', () => {
  assert.equal(resolveStyle({ style: 'rickclips' }).key, 'rickclips');
  assert.equal(resolveStyle({ style: 'RicksClips-like' }).key, 'rickclips');
  assert.equal(resolveStyle({ style: '2D adult animated sci-fi comedy' }).key, 'scifi_comedy');
  assert.equal(resolveStyle({ style: 'nope' }).key, 'default');
  assert.ok(STYLE_PRESETS.rickclips);
});

test('collectSoundEvents offsets scene-local sound times globally', () => {
  const events = collectSoundEvents({ scenes: [
    { duration: 2, sounds: [{ time: 0.5, file: 'a.wav' }] },
    { duration: 3, sounds: [{ time: 1, file: 'b.wav' }] },
  ] });
  assert.equal(events.length, 2);
  assert.equal(events[0].time, 0.5);
  assert.equal(events[1].time, 3);
});
