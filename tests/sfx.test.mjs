import test from 'node:test';
import assert from 'node:assert/strict';
import { SOUND_NAMES, renderSound, renderSamples, inferSounds } from '../src/sfx.mjs';

test('every catalog effect renders a valid, non-silent WAV', () => {
  for (const name of SOUND_NAMES) {
    const wav = renderSound(name);
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF', name);
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE', name);
    assert.equal(wav.length, 44 + wav.readUInt32LE(40), name);
    const samples = renderSamples(name);
    assert.ok(samples.some(sample => Math.abs(sample) > 0.05), `${name} is silent`);
  }
});

test('synthesis is deterministic', () => {
  assert.deepEqual(renderSound('zap'), renderSound('zap'));
  assert.deepEqual(renderSound('boom'), renderSound('boom'));
});

test('inferSounds maps script keywords to bundled effects in time order', () => {
  const sounds = inferSounds('A glowing portal sparks while the TV glitches', 'the router beeps', '../assets/sfx');
  assert.ok(sounds.length > 0 && sounds.length <= 4);
  assert.ok(sounds.every(sound => sound.file.startsWith('../assets/sfx/')));
  const times = sounds.map(sound => sound.time);
  assert.deepEqual(times, [...times].sort((a, b) => a - b));
  const names = sounds.map(sound => sound.file.split('/').pop());
  assert.ok(names.includes('portal.wav'));
  assert.ok(names.includes('static.wav'));
});

test('inferSounds returns nothing for plain text and respects the limit', () => {
  assert.deepEqual(inferSounds('Two people talk in a room', '', '../sfx'), []);
  assert.equal(inferSounds('portal sparks explosion tv router magic alien', '', '../sfx', 2).length, 2);
});
