import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeWord,
  parseTimestamp,
  parseWordTimings,
  alignDialogueLines,
  parseSilenceLog,
  speechRegionsFromSilenceLog,
  distributeAcrossRegions,
  alignScript,
  countAlignedLines,
} from '../src/align.mjs';

test('normalizeWord lowercases and strips punctuation and accents', () => {
  assert.equal(normalizeWord('Héllo,'), 'hello');
  assert.equal(normalizeWord("Don't!"), "don't");
  assert.equal(normalizeWord('--'), '');
});

test('parseTimestamp handles seconds, mm:ss and hh:mm:ss with comma or dot', () => {
  assert.equal(parseTimestamp('2.5'), 2.5);
  assert.equal(parseTimestamp('01:02.5'), 62.5);
  assert.equal(parseTimestamp('01:02:03,250'), 3723.25);
});

test('parseWordTimings reads JSON word arrays', () => {
  const words = parseWordTimings(JSON.stringify([
    { word: 'Hello', start: 0.1, end: 0.4 },
    { word: 'world', start: 0.45, end: 0.9 },
  ]));
  assert.equal(words.length, 2);
  assert.equal(words[1].word, 'world');
  assert.equal(words[1].start, 0.45);
});

test('parseWordTimings flattens Whisper-style segments and splits plain segment text', () => {
  const words = parseWordTimings(JSON.stringify({
    segments: [
      { text: 'one two', start: 1, end: 3, words: [{ word: 'one', start: 1, end: 1.5 }, { word: 'two', start: 1.6, end: 3 }] },
      { text: 'three four', start: 4, end: 6 },
    ],
  }));
  assert.deepEqual(words.map(w => w.word), ['one', 'two', 'three', 'four']);
  assert.equal(words[2].start, 4);
  assert.ok(words[3].end <= 6.0001 && words[3].end > words[3].start);
});

test('parseWordTimings splits SRT and VTT cues across their spans', () => {
  const srt = `1
00:00:01,000 --> 00:00:03,000
Hello there world

2
00:00:04,000 --> 00:00:05,000
Again
`;
  const words = parseWordTimings(srt);
  assert.deepEqual(words.map(w => w.word), ['Hello', 'there', 'world', 'Again']);
  assert.equal(words[0].start, 1);
  assert.ok(Math.abs(words[2].end - 3) < 0.001);
  const vtt = `WEBVTT

00:00:01.000 --> 00:00:02.000
Hi
`;
  assert.equal(parseWordTimings(vtt).length, 1);
});

test('parseWordTimings reads plain start/end lines', () => {
  const words = parseWordTimings('0.0 0.3 Hello\n0.35 0.7 world\n');
  assert.equal(words.length, 2);
  assert.equal(words[1].end, 0.7);
});

test('alignDialogueLines matches lines in order and leaves unmatched lines alone', () => {
  const words = [
    { word: 'Turn', start: 0.1, end: 0.3 },
    { word: 'it', start: 0.32, end: 0.4 },
    { word: 'off', start: 0.42, end: 0.6 },
    { word: 'Not', start: 2, end: 2.2 },
    { word: 'yet', start: 2.22, end: 2.5 },
  ];
  const lines = [
    { character: 'rick', text: 'Turn it off!' },
    { character: 'morty', text: 'completely different words' },
    { character: 'rick', text: 'Not yet.' },
  ];
  const aligned = alignDialogueLines(lines, words);
  assert.equal(aligned[0].start, 0.1);
  assert.equal(aligned[0].end, 0.6);
  assert.equal(aligned[1].start, undefined);
  assert.equal(aligned[2].start, 2);
  assert.equal(aligned[2].end, 2.5);
});

test('parseSilenceLog and speechRegionsFromSilenceLog produce the complement', () => {
  const log = `
[silencedetect @ 0x1] silence_start: 2
[silencedetect @ 0x1] silence_end: 3.5 | silence_duration: 1.5
[silencedetect @ 0x1] silence_start: 8
[silencedetect @ 0x1] silence_end: 12 | silence_duration: 4
`;
  const silences = parseSilenceLog(log);
  assert.deepEqual(silences, [{ start: 2, end: 3.5 }, { start: 8, end: 12 }]);
  const regions = speechRegionsFromSilenceLog(log, 14);
  assert.deepEqual(regions, [{ start: 0, end: 2 }, { start: 3.5, end: 8 }, { start: 12, end: 14 }]);
});

test('open-ended silence is trimmed to the duration', () => {
  const regions = speechRegionsFromSilenceLog('silence_start: 5', 9);
  assert.deepEqual(regions, [{ start: 0, end: 5 }]);
});

test('distributeAcrossRegions lays lines over speech only, skipping gaps', () => {
  const regions = [{ start: 0, end: 2 }, { start: 10, end: 12 }];
  const lines = [
    { text: 'one' },
    { text: 'two' },
  ];
  const fitted = distributeAcrossRegions(lines, regions);
  assert.equal(fitted[0].start, 0);
  assert.equal(fitted[0].end, 2);
  assert.equal(fitted[1].start, 10);
  assert.equal(fitted[1].end, 12);
});

test('alignScript retimes dialogue from words and extends an overrun scene', () => {
  const script = {
    scenes: [{
      duration: 3,
      dialogue: [{ character: 'a', text: 'Hello there' }],
    }],
  };
  const words = [
    { word: 'Hello', start: 0.2, end: 0.5 },
    { word: 'there', start: 0.55, end: 1.0 },
  ];
  const aligned = alignScript(script, words);
  assert.equal(aligned.scenes[0].dialogue[0].start, 0.2);
  assert.equal(aligned.scenes[0].dialogue[0].end, 1.0);
  assert.equal(aligned.scenes[0].duration, 3);

  const long = [
    { word: 'Hello', start: 0.2, end: 0.5 },
    { word: 'there', start: 3.5, end: 4.0 },
  ];
  const extended = alignScript(script, long);
  assert.ok(extended.scenes[0].duration >= 4.4);
  assert.equal(countAlignedLines(extended).aligned, 1);
});
