import test from 'node:test';
import assert from 'node:assert/strict';
import {
  directScript,
  inferEnvironment,
  inferProps,
  inferRole,
  inferPose,
  chooseShot,
  chooseCamera,
  hashString,
} from '../src/director.mjs';
import { parseScriptText, scriptToPlan } from '../src/script-to-plan.mjs';

test('director is deterministic for the same script', () => {
  const script = {
    title: 'Determinism',
    style: 'rickclips',
    scenes: [{
      duration: 5,
      visual: 'A scientist and a teen argue in a garage with a portal and a router.',
      dialogue: [
        { character: 'Rick', text: 'Turn the portal off!' },
        { character: 'Morty', text: 'I did not touch it!' },
      ],
    }],
  };
  const a = directScript(script);
  const b = directScript(structuredClone(script));
  assert.deepEqual(a, b);
  assert.equal(a.scenes[0].characters.length, 2);
});

test('director adds speakers that were not declared', () => {
  const plan = scriptToPlan({
    scenes: [{
      duration: 4,
      visual: 'An alien lands in a forest.',
      characters: [],
      dialogue: [{ character: 'Zorp the alien', text: 'Greetings, Earthling.' }],
    }],
  });
  const alien = plan.scenes[0].characters.find(c => c.name === 'Zorp the alien');
  assert.ok(alien);
  assert.equal(alien.role, 'alien');
  assert.equal(alien.hair, 'none');
  assert.equal(alien.accessory, 'antenna');
  assert.deepEqual(alien.speech[0].map(n => Number(n.toFixed(2))), [0.35, 1.15]);
});

test('director infers props and environment from the visual prompt', () => {
  const plan = scriptToPlan({
    scenes: [{
      duration: 5,
      visual: 'Tight shot in a cluttered garage. A portal hums beside a desk with a router and an old TV.',
      dialogue: [{ character: 'Rick', text: 'Why is the TV buffering?' }],
    }],
  });
  const types = plan.scenes[0].props.map(p => p.type);
  assert.deepEqual([...new Set(types)].sort(), ['crate', 'desk', 'portal', 'router', 'tv']);
  assert.equal(plan.scenes[0].environment.type, 'room');
  assert.equal(plan.scenes[0].camera.shot, 'tight');
});

test('explicit scene duration is honored and captions stay inside it', () => {
  const plan = scriptToPlan({
    scenes: [{
      duration: 3,
      visual: 'A room.',
      dialogue: [{ character: 'A', text: 'This line is deliberately long enough that an uncapped estimate would push past the requested three seconds.' }],
    }],
  });
  assert.equal(plan.scenes[0].duration, 3);
  for (const caption of plan.scenes[0].captions) assert.ok(caption.end <= 3.001);
});

test('role, pose, environment and shot inference cover common script words', () => {
  assert.equal(inferRole('Professor Vega'), 'scientist');
  assert.equal(inferRole('Teenager Morty'), 'teen');
  assert.equal(inferRole('Unit 7'), 'robot');
  assert.equal(inferRole('The Narrator'), 'narrator');
  assert.equal(inferPose('Hello there!'), 'wave');
  assert.equal(inferPose('Look at that portal!'), 'point');
  assert.equal(inferPose('Hmm, what if we reroute it?'), 'think');
  assert.equal(inferEnvironment('', 'spaceship cockpit').location, 'spaceship');
  assert.equal(inferEnvironment('', 'deep forest clearing').location, 'forest');
  assert.equal(chooseShot('wide establishing shot'), 'wide');
  assert.equal(chooseShot('extreme close up on the eyes'), 'closeup');
  assert.ok(inferProps('portal router tv').length >= 3);
  assert.equal(hashString('same'), hashString('same'));
  assert.notEqual(hashString('same'), hashString('different'));
});

test('parser accepts background, sprites, cast and dialogue', () => {  const script = parseScriptText(`
STYLE: rickclips
Title: Garage Lab
SCENE 1 (0:00 - 0:06)
Background: assets/backdrops/garage-lab.svg
Renderer: three
Visual Prompt: Wide shot of a garage. A portal glows behind a desk with a router.
Characters: Rick (scientist), Morty (teen)
Sprite: portal = assets/sprites/portal-swirl.svg height 2.9
Character Sprite: Rick = assets/sprites/character-scientist.svg
Dialogue:
Rick (excited): Morty, fire up the portal!
Morty: Aw geez, not again.
`);
  assert.equal(script.style, 'rickclips');
  assert.equal(script.title, 'Garage Lab');
  assert.equal(script.scenes.length, 1);
  assert.equal(script.scenes[0].environment.background, 'assets/backdrops/garage-lab.svg');
  assert.equal(script.scenes[0].renderer, 'three');
  const portal = script.scenes[0].props.find(p => p.type === 'portal');
  assert.ok(portal?.sprite);
  assert.equal(portal.worldHeight, 2.9);
  const rick = script.scenes[0].characters.find(c => c.name === 'Rick');
  assert.equal(rick.sprite, 'assets/sprites/character-scientist.svg');
  assert.equal(script.scenes[0].dialogue.length, 2);
});

test('camera angles and moves are inferred from the visual prompt', () => {
  const low = chooseCamera('low angle hero shot', 0, 3);
  assert.equal(low.angle, 'low');
  assert.ok(low.from[1] <= 1);
  const dutch = chooseCamera('dutch angle close up', 0, 3);
  assert.equal(dutch.angle, 'dutch');
  assert.ok(dutch.roll > 0);
  const orbit = chooseCamera('orbit around the portal', 0, 3);
  assert.equal(orbit.move, 'orbit');
  assert.ok(orbit.orbit > 0);
  const push = chooseCamera('push in on the router', 0, 3);
  assert.equal(push.move, 'push_in');
});

test('parser creates B-roll scenes without dialogue', () => {
  const script = parseScriptText(`
SCENE 1 (0:00 - 0:04)
Dialogue:
Rick: Hello.
B-ROLL (0:04 - 0:07): Slow pan across the glowing portal and city skyline.
SCENE 2 (0:07 - 0:10)
Dialogue:
Rick: Back.
`);
  assert.equal(script.scenes.length, 3);
  assert.equal(script.scenes[1].broll, true);
  assert.equal(script.scenes[0].broll, undefined);
  assert.equal(script.scenes[1].duration, 3);
  const plan = scriptToPlan(script);
  assert.equal(plan.scenes[1].broll, true);
  assert.equal(plan.scenes[1].characters.length, 0);
  assert.equal(plan.scenes[1].camera.shot, 'wide');
});


test('director creates automatic walk, pose, expression and speech choreography', () => {
  const plan = directScript({
    style: 'rickclips',
    scenes: [{
      duration: 6,
      visual: 'A scientist walks toward the camera and points at a flickering portal.',
      characters: [{ id: 'scientist', name: 'Scientist', role: 'scientist' }],
      dialogue: [
        { character: 'Scientist', text: 'Look at that portal!', start: 0.5, end: 2.0 },
        { character: 'Scientist', text: 'It is getting closer!', start: 3.0, end: 4.2 },
      ],
    }],
  });
  const scene = plan.scenes[0];
  const track = scene.choreography.tracks.find(item => item.characterId === 'scientist');
  assert.ok(track);
  assert.ok(track.cues.some(cue => cue.type === 'animation' && cue.name === 'walk'));
  assert.ok(track.cues.some(cue => cue.type === 'move'));
  assert.ok(track.cues.some(cue => cue.type === 'input' && cue.name === 'pose' && cue.value === 'point'));
  assert.ok(track.cues.some(cue => cue.type === 'input' && cue.name === 'talking' && cue.value === true));
  assert.ok(track.cues.some(cue => cue.type === 'input' && cue.name === 'talking' && cue.value === false));
  assert.ok(track.cues.every((cue, index) => index === 0 || cue.at >= track.cues[index - 1].at));
});

test('explicit choreography tracks override generated defaults for that character', () => {
  const explicit = {
    version: 1,
    tracks: [{ characterId: 'rick', cues: [{ at: 0, type: 'animation', name: 'run', loop: true }] }],
  };
  const plan = directScript({
    scenes: [{
      duration: 4,
      visual: 'Rick walks into the room.',
      characters: [{ id: 'rick', name: 'Rick' }],
      choreography: explicit,
    }],
  });
  const track = plan.scenes[0].choreography.tracks.find(item => item.characterId === 'rick');
  assert.deepEqual(track.cues, explicit.tracks[0].cues);
});
