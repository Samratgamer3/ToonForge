/**
 * Create one timed caption per spoken word.
 *
 * Exact scene-local word timings are used when they match the narration.
 * Otherwise, the word duration is estimated from word length and punctuation
 * across the supplied segment interval. Estimated timings are not ASR alignment.
 */
export function makeWordCaptions(text, start, end, wordTimings = []) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  const from = Number(start);
  const to = Number(end);
  if (!words.length || !Number.isFinite(from) || !Number.isFinite(to) || to <= from) return [];

  const normalize = value => String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}']/gu, '');

  const exact = Array.isArray(wordTimings) &&
    wordTimings.length === words.length &&
    words.every((word, index) => {
      const item = wordTimings[index];
      const timedWord = normalize(item?.word ?? item?.text ?? word);
      return timedWord === normalize(word) &&
        Number.isFinite(Number(item?.start)) &&
        Number.isFinite(Number(item?.end)) &&
        Number(item.end) > Number(item.start);
    });

  if (exact) {
    return words.map((word, index) => {
      const a = Math.max(from, Math.min(to, Number(wordTimings[index].start)));
      const b = Math.max(a, Math.min(to, Number(wordTimings[index].end)));
      return { start: Number(a.toFixed(3)), end: Number(b.toFixed(3)), text: word };
    }).filter(caption => caption.end > caption.start);
  }

  const weights = words.map(word => {
    const letters = word.replace(/[^\p{L}\p{N}]/gu, '').length;
    const punctuation = /[.!?]$/.test(word) ? 1.4 : /[,;:]$/.test(word) ? 0.6 : 0;
    return Math.max(1, letters + 1 + punctuation);
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = 0;
  return words.map((word, index) => {
    const a = from + (to - from) * cursor / total;
    cursor += weights[index];
    const b = from + (to - from) * cursor / total;
    return { start: Number(a.toFixed(3)), end: Number(b.toFixed(3)), text: word };
  });
}
