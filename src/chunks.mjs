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

export function chunkPlan(plan, workers = 1) {
  const fps = Number(plan.fps ?? 24);
  const duration = (plan.scenes ?? []).reduce((sum, scene) => sum + Number(scene.duration ?? 0), 0);
  const totalFrames = Math.ceil(duration * fps);
  return { totalFrames, duration, fps, chunks: splitFrames(totalFrames, workers) };
}
