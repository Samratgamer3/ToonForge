// Deterministic voice alignment.
// Turns word timings (or detected speech regions) into dialogue/caption/speech timings.
// No AI is required: timings can come from an external TTS/ASR step, or from FFmpeg silence detection.

export function normalizeWord(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}']/gu, '');
}

export function parseTimestamp(value) {
  const text = String(value ?? '').trim().replace(',', '.');
  if (!text) return NaN;
  const parts = text.split(':').map(Number);
  if (parts.some(n => !Number.isFinite(n))) return NaN;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0];
}

function splitTextAcross(text, start, end) {
  const tokens = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  const span = Math.max(0, end - start);
  const weights = tokens.map(token => token.replace(/[^\p{L}\p{N}]/gu, '').length + 1);
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const words = [];
  let cursor = 0;
  for (const [index, token] of tokens.entries()) {
    const from = start + span * (cursor / total);
    cursor += weights[index];
    const to = start + span * (cursor / total);
    words.push({ word: token, start: Number(from.toFixed(3)), end: Number(to.toFixed(3)) });
  }
  return words;
}

function wordsFromJson(data) {
  if (Array.isArray(data)) return data.flatMap(item => wordsFromJson(item));
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data.words)) return wordsFromJson(data.words);
  if (Array.isArray(data.segments)) return data.segments.flatMap(segment => wordsFromJson(segment));
  if (data.word != null || data.text != null) {
    const word = String(data.word ?? data.text ?? '').trim();
    if (!word) return [];
    const start = Number(data.start ?? data.begin ?? data.offset ?? 0);
    const rawEnd = data.end ?? data.finish;
    const end = rawEnd != null ? Number(rawEnd) : data.duration != null ? start + Number(data.duration) : NaN;
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
      return /\s/.test(word) ? splitTextAcross(word, start, end) : [{ word, start, end }];
    }
    // Segment/cue text without usable timings: spread across the segment span if there is one.
    const spanStart = Number(data.start ?? data.begin ?? 0);
    const spanEnd = Number(data.end ?? data.finish ?? spanStart + 0.5);
    return splitTextAcross(word, spanStart, Math.max(spanEnd, spanStart + 0.2));
  }
  return [];
}

function wordsFromCues(text) {
  const words = [];
  const lines = text.split(/\r?\n/);
  let cue = null;
  const flush = () => {
    if (!cue) return;
    words.push(...splitTextAcross(cue.text.join(' '), cue.start, cue.end));
    cue = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    const timing = line.match(/^([\d:.,]+)\s*-->\s*([\d:.,]+)/);
    if (timing) {
      flush();
      cue = { start: parseTimestamp(timing[1]), end: parseTimestamp(timing[2]), text: [] };
      continue;
    }
    if (!line) { flush(); continue; }
    if (cue && !/^WEBVTT/i.test(line) && !/^\d+$/.test(line)) cue.text.push(line);
  }
  flush();
  return words.filter(w => Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > w.start);
}

function wordsFromLines(text) {
  const words = [];
  let pending = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const two = line.match(/^([\d:.]+)\s+([\d:.]+)\s+(.+)$/);
    if (two) {
      words.push(...splitTextAcross(two[3], parseTimestamp(two[1]), parseTimestamp(two[2])));
      pending = null;
      continue;
    }
    const one = line.match(/^([\d:.]+)\s+(.+)$/);
    if (one) {
      const start = parseTimestamp(one[1]);
      if (pending) { pending.end = start; words.push(...splitTextAcross(pending.text, pending.start, Math.max(start, pending.start + 0.05))); }
      pending = { start, text: one[2] };
      continue;
    }
    const wordFirst = line.match(/^(.+?)\s+([\d:.]+)(?:\s+([\d:.]+))?$/);
    if (wordFirst) {
      const start = parseTimestamp(wordFirst[2]);
      const end = wordFirst[3] ? parseTimestamp(wordFirst[3]) : start + 0.3;
      words.push({ word: wordFirst[1], start, end });
    }
  }
  if (pending) words.push(...splitTextAcross(pending.text, pending.start, pending.start + 0.5));
  return words.filter(w => Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > w.start);
}

/** Parse word timings from JSON (word/segment arrays), SRT/VTT cues, or "start end word" lines. */
export function parseWordTimings(input) {
  const text = String(input ?? '').trim();
  if (!text) return [];
  if (text.startsWith('{') || text.startsWith('[')) {
    return wordsFromJson(JSON.parse(text)).map(w => ({ ...w, start: Number(w.start), end: Number(w.end) }));
  }
  if (/-->/m.test(text)) return wordsFromCues(text);
  return wordsFromLines(text);
}

/**
 * Match dialogue lines to a word-timing stream (greedy, in order, with lookahead).
 * Returns copies of the lines with start/end set where a match was found.
 */
export function alignDialogueLines(dialogue = [], words = [], options = {}) {
  const list = words
    .map((word, index) => ({ ...word, index, key: normalizeWord(word.word) }))
    .filter(word => word.key);
  const lookahead = Math.max(1, Number(options.lookahead ?? 10));
  let cursor = 0;
  const output = [];
  for (const line of dialogue) {
    const text = String(line.text ?? line.line ?? '').trim();
    const tokens = text.split(/\s+/).map(normalizeWord).filter(Boolean);
    let first = null, last = null, search = cursor, matched = 0;
    for (const token of tokens) {
      let found = -1;
      for (let j = search; j < Math.min(list.length, search + lookahead); j++) {
        if (list[j].key === token) { found = j; break; }
      }
      if (found >= 0) {
        if (first === null) first = found;
        last = found;
        search = found + 1;
        matched++;
      }
    }
    if (first !== null) {
      output.push({ ...line, start: Number(list[first].start.toFixed(3)), end: Number(list[last].end.toFixed(3)), matchRatio: tokens.length ? matched / tokens.length : 0 });
      cursor = last + 1;
    } else {
      output.push({ ...line });
    }
  }
  return output;
}

/** Parse FFmpeg silencedetect output into silence intervals. */
export function parseSilenceLog(log) {
  const silences = [];
  let open = null;
  for (const match of String(log ?? '').matchAll(/silence_(start|end):\s*([\d.]+)/g)) {
    if (match[1] === 'start') open = Number(match[2]);
    else if (open !== null) { silences.push({ start: open, end: Number(match[2]) }); open = null; }
  }
  if (open !== null) silences.push({ start: open, end: Infinity });
  return silences;
}

/** Complement of silence intervals inside [0, duration] -> speech regions. */
export function speechRegionsFromSilenceLog(log, duration) {
  const limit = Number(duration);
  const regions = [];
  let cursor = 0;
  for (const silence of parseSilenceLog(log)) {
    const start = Math.max(0, Math.min(limit, silence.start));
    const end = Math.max(0, Math.min(limit, silence.end));
    if (start > cursor + 0.01) regions.push({ start: cursor, end: start });
    cursor = Math.max(cursor, end);
  }
  if (Number.isFinite(limit) && limit > cursor + 0.01) regions.push({ start: cursor, end: limit });
  return regions;
}

/**
 * Fit lines across speech regions proportionally to word count.
 * Regions are global [{start,end}]; lines are laid end-to-end across speech time only,
 * so captions never run through long silences.
 */
export function distributeAcrossRegions(lines = [], regions = []) {
  const usable = regions.filter(r => Number(r.end) > Number(r.start)).sort((a, b) => a.start - b.start);
  const speechTotal = usable.reduce((sum, region) => sum + (region.end - region.start), 0);
  if (!usable.length || speechTotal <= 0) return lines;
  const weights = lines.map(line => Math.max(1, String(line.text ?? line.line ?? '').split(/\s+/).filter(Boolean).length));
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const timeAt = (fraction, side = 'start') => {
    let target = Math.max(0, Math.min(1, fraction)) * speechTotal;
    for (const region of usable) {
      const length = region.end - region.start;
      const inside = side === 'end' ? target <= length + 1e-9 : target < length - 1e-9;
      if (inside) return region.start + Math.min(target, length);
      target -= length;
    }
    return usable.at(-1).end;
  };
  let cursor = 0;
  return lines.map((line, index) => {
    const start = timeAt(cursor / total, 'start');
    cursor += weights[index];
    const end = timeAt(cursor / total, 'end');
    return { ...line, start: Number(start.toFixed(3)), end: Number(Math.max(end, start + 0.2).toFixed(3)) };
  });
}

function sceneDialogue(scene) {
  return Array.isArray(scene.dialogue) ? scene.dialogue : Array.isArray(scene.lines) ? scene.lines : [];
}

function assignDialogue(scene, lines) {
  if (Array.isArray(scene.dialogue)) scene.dialogue = lines;
  else if (Array.isArray(scene.lines)) scene.lines = lines;
}

/**
 * Re-time a script from word timings and/or speech regions.
 * Word timings win; regions are the audio-only fallback.
 */
export function alignScript(script = {}, words = [], options = {}) {
  const aligned = structuredClone(script);
  const regions = options.regions ?? [];
  let sceneStart = 0;
  for (const scene of aligned.scenes ?? []) {
    const duration = Number(scene.duration ?? 6);
    const dialogue = sceneDialogue(scene);
    if (dialogue.length && words.length) {
      const windowWords = words.filter(word => Number(word.start) >= sceneStart - 0.01 && Number(word.start) < sceneStart + duration + 0.75);
      const lines = alignDialogueLines(dialogue, windowWords, options);
      assignDialogue(scene, lines);
      const lastEnd = Math.max(0, ...lines.map(line => Number(line.end) || 0));
      if (lastEnd + 0.4 > sceneStart + duration) scene.duration = Number((lastEnd - sceneStart + 0.6).toFixed(2));
    } else if (dialogue.length && regions.length) {
      const clipped = regions
        .map(region => ({ start: Math.max(region.start, sceneStart), end: Math.min(region.end, sceneStart + duration) }))
        .filter(region => region.end > region.start);
      const lines = distributeAcrossRegions(dialogue, clipped);
      assignDialogue(scene, lines);
      const lastEnd = Math.max(0, ...lines.map(line => Number(line.end) || 0));
      if (lastEnd + 0.4 > sceneStart + duration) scene.duration = Number((lastEnd - sceneStart + 0.6).toFixed(2));
    }
    sceneStart += Number(scene.duration);
  }
  return aligned;
}

export function countAlignedLines(script) {
  let total = 0, aligned = 0;
  for (const scene of script.scenes ?? []) {
    for (const line of sceneDialogue(scene)) {
      total++;
      if (Number.isFinite(Number(line.start)) && Number.isFinite(Number(line.end))) aligned++;
    }
  }
  return { total, aligned };
}
