const vector3 = value => Array.isArray(value) && value.length === 3 && value.every(n => Number.isFinite(Number(n)));
const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;

/** Return the OpenBone runtime configuration attached to a ToonForge character. */
export function getOpenBoneSpec(character) {
  const spec = character?.openbone;
  if (!spec || typeof spec !== 'object' || typeof spec.src !== 'string' || !spec.src.trim()) return null;
  return spec;
}

/** Fit an OpenBone artboard to the requested character height and floor position. */
export function getOpenBoneTransform(character, artboard, spec = {}) {
  const width = finite(artboard?.width, 0), height = finite(artboard?.height, 0);
  if (!(width > 0) || !(height > 0)) throw new Error('OpenBone rig has an invalid artboard size.');
  const worldHeight = finite(character?.worldHeight, finite(spec.worldHeight, 1.35));
  const scale = finite(spec.scale, worldHeight / height);
  if (!(scale > 0)) throw new Error('OpenBone scale must be greater than zero.');
  const originX = finite(artboard.x, 0), originY = finite(artboard.y, 0);
  const position = vector3(character?.position) ? character.position.map(Number) : [0, 0, 0];
  const offset = vector3(spec.offset) ? spec.offset.map(Number) : [0, 0, 0];
  return {
    scale,
    position: [
      position[0] - (originX + width / 2) * scale + offset[0],
      position[1] - originY * scale + offset[1],
      position[2] + offset[2],
    ],
  };
}

/** Translate ToonForge action state into explicitly configured OpenBone state-machine inputs. */
export function getOpenBoneInputs(character, spec = {}) {
  const map = spec.inputs ?? {};
  const values = {};
  const set = (key, value) => {
    if (typeof map[key] === 'string' && map[key].trim()) values[map[key]] = value;
  };
  const action = String(character?.action ?? 'idle').toLowerCase();
  set('walk', action === 'walk');
  set('run', action === 'run');
  set('idle', action === 'idle');
  set('talking', Boolean(character?.speaking));
  if (typeof character?.pose === 'string') set('pose', character.pose);
  if (typeof character?.expression === 'string') set('expression', character.expression);
  return values;
}

/** Resolve a named animation for rigs that use direct animation playback rather than a state machine. */
export function getOpenBoneAnimation(character, spec = {}) {
  if (spec.stateMachine) return null;
  const map = spec.animations ?? {};
  const action = String(character?.action ?? 'idle').toLowerCase();
  const pose = String(character?.pose ?? '').toLowerCase();
  return map[action] ?? map[pose] ?? map.default ?? spec.animation ?? null;
}

/**
 * Advance a rig in fixed 1/60s steps. The caller applies sampled inputs at each
 * step boundary; this makes frame-range renders deterministic when they pre-roll
 * from scene time zero before capturing their first requested frame.
 */
export function advanceOpenBoneRig(entry, targetTime, applyState, step = 1 / 60) {
  const target = Number(targetTime);
  if (!Number.isFinite(target) || target < 0) throw new Error('OpenBone target time must be a non-negative number.');
  const current = Number(entry.time ?? 0);
  if (target + 1e-8 < current) throw new Error('OpenBone rigs cannot seek backwards; create a fresh rig instance and pre-roll from zero.');
  let time = current;
  while (time + step < target - 1e-8) {
    applyState(time);
    entry.object.update(step);
    time += step;
  }
  const remainder = target - time;
  if (remainder > 1e-8) {
    applyState(time);
    entry.object.update(remainder);
    time = target;
  }
  applyState(target);
  entry.time = target;
  return time;
}
