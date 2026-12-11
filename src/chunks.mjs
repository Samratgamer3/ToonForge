/**
 * Split a total frame count into balanced, non-overlapping ranges.
 * Every frame is covered exactly once: ranges[0].start = 0,
 * ranges[i].end = ranges[i+1].start, last end = totalFrames.
 */
export function splitFrames(totalFrames, workers = 1) {
  const total = Math.max(0, Math.floor(Number(totalFrames) || 0));
  const count = Math.max(1, Math.min(Math.floor(Number(workers) || 1), Math.max(1, total)));
  if (!total) return [];
  const base = Math.floor(total / count);
  const remainder = total % count;
  const ranges = [];
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const size = base + (i < remainder ? 1 : 0);
    ranges.push({ index: i, start: cursor, end: cursor + size, count: size });
    cursor += size;
  }
  return ranges;
}

/**
 * Contiguous frame groups sharing a renderer.
 * Scene renderer overrides `plan.renderer`; scenes without either inherit the CLI default (null).
 */
export function rendererGroups(plan, totalFrames) {
  const fps = Number(plan.fps ?? 24);
  const groups = [];
  let seconds = 0;
  let previousBoundary = 0;
  for (const scene of plan.scenes ?? []) {
    seconds += Number(scene.duration ?? 0);
    const boundary = Math.min(totalFrames, Math.max(previousBoundary, Math.round(seconds * fps)));
    const renderer = scene.renderer ?? plan.renderer ?? null;
    const last = groups.at(-1);
    if (last && last.renderer === renderer) last.end = boundary;
    else groups.push({ renderer, start: previousBoundary, end: boundary });
    previousBoundary = boundary;
  }
  if (groups.length) groups.at(-1).end = totalFrames;
  return groups.filter(group => group.end > group.start);
}

/**
 * Split a plan into frame ranges, keeping each range inside one renderer group.
 * With no per-scene renderers this is identical to splitFrames.
 */
export function planChunks(plan, workers = 1) {
  const fps = Number(plan.fps ?? 24);
  const duration = (plan.scenes ?? []).reduce((sum, scene) => sum + Number(scene.duration ?? 0), 0);
  const totalFrames = Math.ceil(duration * fps);
  const groups = rendererGroups(plan, totalFrames);
  if (!groups.some(group => group.renderer)) {
    return splitFrames(totalFrames, workers).map(chunk => ({ ...chunk, renderer: null }));
  }
  const chunks = [];
  const requested = Math.max(1, Number(workers) || 1);
  for (const group of groups) {
    const groupFrames = group.end - group.start;
    if (!groupFrames) continue;
    const share = Math.max(1, Math.round(requested * groupFrames / Math.max(1, totalFrames)));
    for (const range of splitFrames(groupFrames, Math.min(share, groupFrames))) {
      chunks.push({ index: chunks.length, start: group.start + range.start, end: group.start + range.end, count: range.count, renderer: group.renderer });
    }
  }
  return chunks;
}

export function chunkPlan(plan, workers = 1) {
  const fps = Number(plan.fps ?? 24);
  const duration = (plan.scenes ?? []).reduce((sum, scene) => sum + Number(scene.duration ?? 0), 0);
  const totalFrames = Math.ceil(duration * fps);
  return { totalFrames, duration, fps, chunks: planChunks(plan, workers) };
}
