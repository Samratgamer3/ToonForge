import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWordCaptions } from '../src/captions.mjs';

test('creates one caption per word with weighted estimated timing', () => {
  const captions = makeWordCaptions('He fired first.', 0.1, 2.1);
  assert.deepEqual(captions.map(item => item.text), ['He', 'fired', 'first.']);
  assert.equal(captions[0].start, 0.1);
  assert.equal(captions.at(-1).end, 2.1);
  assert.ok(captions.every(item => item.end > item.start));
});

test('uses exact matching word timestamps when supplied', () => {
  const captions = makeWordCaptions('He fired first.', 0.1, 1.1, [
    { word: 'He', start: 0.12, end: 0.22 },
    { word: 'fired', start: 0.24, end: 0.53 },
    { word: 'first.', start: 0.55, end: 0.95 },
  ]);
  assert.deepEqual(captions.map(item => item.start), [0.12, 0.24, 0.55]);
  assert.deepEqual(captions.map(item => item.end), [0.22, 0.53, 0.95]);
});

test('falls back to estimates when supplied word labels do not match', () => {
  const captions = makeWordCaptions('He fired first.', 0, 1, [
    { word: 'not-this-line', start: 0.1, end: 0.2 },
  ]);
  assert.equal(captions.length, 3);
  assert.equal(captions[0].start, 0);
  assert.equal(captions.at(-1).end, 1);
});
