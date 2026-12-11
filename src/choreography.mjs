const TYPES = new Set(['animation', 'input', 'move', 'look', 'expression']);
const EASINGS = new Set(['linear', 'smooth']);

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const finiteVector3 = value => Array.isArray(value) && value.length === 3 && value.every(n => Number.isFinite(Number(n)));
const nonEmpty = value => typeof value === 'string' && value.trim().length > 0;

/**
 * Choreography v1 is scene-local and deterministic.
 *
 * Each track belongs to one declared character. Cues are sorted by seconds from
 * the scene start. Movement/look coordinates use the same Y-up world as camera
 * and character positions.
 */
export function validateChoreography(choreography, characterIds, sceneDuration) {
  const errors = [];
  if (!isRecord(choreography)) return ['must be an object.'];
  if (choreography.version !== 1) errors.push('version must be 1.');
  if (!Array.isArray(choreography.tracks)) {
    errors.push('tracks must be an array.');
    return errors;
  }
  const knownCharacters = new Set(characterIds);
  const seenTracks = new Set();

  choreography.tracks.forEach((track, trackIndex) => {
    const label = `tracks[${trackIndex}]`;
    if (!isRecord(track)) { errors.push(`${label} must be an object.`); return; }
    if (!nonEmpty(track.characterId)) errors.push(`${label}.characterId must be a non-empty character id.`);
    else {
      if (!knownCharacters.has(track.characterId)) errors.push(`${label}.characterId "${track.characterId}" does not match a character in this scene.`);
      if (seenTracks.has(track.characterId)) errors.push(`${label} duplicates track for character "${track.characterId}".`);
      seenTracks.add(track.characterId);
    }
    if (!Array.isArray(track.cues)) {
      errors.push(`${label}.cues must be an array.`);
      return;
    }
    let previousAt = -Infinity;
    track.cues.forEach((cue, cueIndex) => {
      const cueLabel = `${label}.cues[${cueIndex}]`;
      if (!isRecord(cue)) { errors.push(`${cueLabel} must be an object.`); return; }
      const at = Number(cue.at);
      if (!Number.isFinite(at) || at < 0 || at > sceneDuration + 0.001) errors.push(`${cueLabel}.at must be within the scene duration.`);
      if (at < previousAt) errors.push(`${cueLabel}.at must be in nondecreasing order.`);
      previousAt = at;
      if (!TYPES.has(cue.type)) {
        errors.push(`${cueLabel}.type must be one of: ${[...TYPES].join(', ')}.`);
        return;
      }
      if (cue.type === 'animation' && !nonEmpty(cue.name)) errors.push(`${cueLabel}.name is required for animation cues.`);
      if (cue.type === 'animation' && cue.loop != null && typeof cue.loop !== 'boolean') errors.push(`${cueLabel}.loop must be a boolean.`);
      if (cue.type === 'input') {
        if (!nonEmpty(cue.name)) errors.push(`${cueLabel}.name is required for input cues.`);
        const value = cue.value;
        if (!(typeof value === 'boolean' || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)))) errors.push(`${cueLabel}.value must be a finite number, string, or boolean.`);
      }
      if (cue.type === 'move') {
        if (!finiteVector3(cue.position)) errors.push(`${cueLabel}.position must be a finite [x,y,z] vector.`);
        const duration = Number(cue.duration);
        if (!Number.isFinite(duration) || duration <= 0 || at + duration > sceneDuration + 0.001) errors.push(`${cueLabel}.duration must be positive and finish within the scene.`);
        if (cue.easing != null && !EASINGS.has(cue.easing)) errors.push(`${cueLabel}.easing must be "linear" or "smooth".`);
      }
      if (cue.type === 'look') {
        const hasTarget = nonEmpty(cue.target);
        const hasPosition = cue.position != null;
        if (hasTarget === hasPosition) errors.push(`${cueLabel} must provide exactly one of target or position.`);
        if (hasTarget && !knownCharacters.has(cue.target)) errors.push(`${cueLabel}.target "${cue.target}" does not match a character in this scene.`);
        if (hasPosition && !finiteVector3(cue.position)) errors.push(`${cueLabel}.position must be a finite [x,y,z] vector.`);
      }
      if (cue.type === 'expression' && !nonEmpty(cue.value)) errors.push(`${cueLabel}.value is required for expression cues.`);
    });
  });
  return errors;
}

/** Return the last cue of a requested type at or before time; useful for frame sampling. */
export function cueAt(track, type, time) {
  let active = null;
  for (const cue of track?.cues ?? []) {
    if (Number(cue.at) > time) break;
    if (cue.type === type) active = cue;
  }
  return active;
}

/** Sample a move cue at scene-local time, using deterministic linear/smooth interpolation. */
export function sampleMove(cue, from, time) {
  if (!cue || cue.type !== 'move' || !finiteVector3(cue.position) || !finiteVector3(from)) return null;
  const duration = Number(cue.duration);
  if (!(duration > 0)) return null;
  const raw = Math.max(0, Math.min(1, (time - Number(cue.at)) / duration));
  const t = cue.easing === 'smooth' ? raw * raw * (3 - 2 * raw) : raw;
  return from.map((value, index) => Number(value) + (Number(cue.position[index]) - Number(value)) * t);
}
