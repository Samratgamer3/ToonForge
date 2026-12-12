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


const clampLook = value => Math.max(-1, Math.min(1, Number(value) || 0));
const normalizeCueName = value => String(value ?? '').trim().toLowerCase().replace(/[ -]+/g, '_');

/** Pure scene-local sampling so parallel frame workers produce deterministic poses. */
export function sampleCharacterChoreography(choreography, character, sceneCharacters = [], time = 0) {
  const track = choreography?.tracks?.find(item => item.characterId === character?.id);
  if (!track) return character;
  const state = { ...character };
  const initial = (character.position ?? [0, 0, 0]).map(Number);
  let from = [...initial], position = [...initial], moving = false;
  for (const cue of track.cues ?? []) {
    if (cue.type !== 'move' || Number(cue.at) > time) continue;
    moving = true;
    if (time < Number(cue.at) + Number(cue.duration)) {
      position = sampleMove(cue, from, time) ?? [...from];
      break;
    }
    from = cue.position.map(Number);
    position = [...from];
  }
  if (moving) { state.position = position; delete state.endPosition; }

  const animation = cueAt(track, 'animation', time);
  if (animation?.name) {
    const name = normalizeCueName(animation.name);
    const actions = { idle:'idle', stand:'idle', walk:'walk', walking:'walk', run:'run', running:'run' };
    const poses = { wave:'wave', point:'point', think:'think', celebrate:'celebrate', sit:'sit' };
    if (actions[name]) state.action = actions[name];
    if (poses[name]) state.pose = poses[name];
    if (['talk','talking','speak','speaking'].includes(name)) state.speaking = true;
    if (['stop_talking','stop_speaking'].includes(name)) state.speaking = false;
  }

  const inputs = {};
  for (const cue of track.cues ?? []) if (cue.type === 'input' && Number(cue.at) <= time) inputs[cue.name] = cue.value;
  const walking = inputs.walk ?? inputs.walking;
  if (walking !== undefined) state.action = walking ? 'walk' : 'idle';
  const running = inputs.run ?? inputs.running;
  if (running === true) state.action = 'run';
  if (inputs.talking !== undefined || inputs.talk !== undefined || inputs.speaking !== undefined) {
    state.speaking = Boolean(inputs.talking ?? inputs.talk ?? inputs.speaking);
  }
  if (typeof inputs.pose === 'string') state.pose = inputs.pose;
  if (typeof inputs.expression === 'string') state.expression = inputs.expression;
  const expression = cueAt(track, 'expression', time);
  if (expression?.value) state.expression = expression.value;
  const look = cueAt(track, 'look', time);
  if (look) {
    let target = look.position;
    if (look.target) target = sceneCharacters.find(item => item.id === look.target)?.position ?? target;
    if (Array.isArray(target)) state.look = clampLook((Number(target[0]) - Number((state.position ?? initial)[0])) / 1.25);
  }
  return state;
}
