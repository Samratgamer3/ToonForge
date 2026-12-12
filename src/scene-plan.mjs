/** Validate scene plans and create a deterministic global timeline. */
import { validateChoreography } from './choreography.mjs';

export function validateScenePlan(plan) {
  const errors = [];
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return ['Plan must be a JSON object.'];
  if (!Array.isArray(plan.scenes) || plan.scenes.length === 0) errors.push('Plan must contain a non-empty scenes array.');
  const fps = Number(plan.fps ?? 24);
  if (!Number.isFinite(fps) || fps < 1 || fps > 60) errors.push('fps must be between 1 and 60.');
  const width = Number(plan.width ?? 540), height = Number(plan.height ?? 960);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 160 || height < 160) errors.push('width and height must be integers of at least 160 pixels.');
  if (!Array.isArray(plan.scenes)) return errors;

  plan.scenes.forEach((scene, index) => {
    const label = `scenes[${index}]`;
    if (!scene || typeof scene !== 'object') { errors.push(`${label} must be an object.`); return; }
    if (!(Number(scene.duration) > 0)) errors.push(`${label}.duration must be greater than zero.`);
    if (!scene.environment || typeof scene.environment !== 'object') errors.push(`${label}.environment must be an object.`);
    if (!Array.isArray(scene.characters)) errors.push(`${label}.characters must be an array.`);
    else {
      const characterIds = scene.characters.map(character => character?.id).filter(Boolean);
      scene.characters.forEach((character, cIndex) => {
        const characterLabel = `${label}.characters[${cIndex}]`;
        if (!character?.id) errors.push(`${characterLabel} needs a stable id.`);
        if (character?.position && (!Array.isArray(character.position) || character.position.length !== 3)) errors.push(`${characterLabel}.position must be [x,y,z].`);
        if (character?.speech != null && !Array.isArray(character.speech)) errors.push(`${characterLabel}.speech must be an array when provided.`);
        if (character?.gltf != null) {
          if (typeof character.gltf !== 'object' || Array.isArray(character.gltf)) errors.push(`${characterLabel}.gltf must be an object.`);
          else {
            if (typeof character.gltf.src !== 'string' || !character.gltf.src.trim()) errors.push(`${characterLabel}.gltf.src must be a non-empty string.`);
            if (character.gltf.worldHeight != null && !(Number(character.gltf.worldHeight) > 0)) errors.push(`${characterLabel}.gltf.worldHeight must be greater than zero.`);
            if (character.gltf.animations != null && (typeof character.gltf.animations !== 'object' || Array.isArray(character.gltf.animations))) errors.push(`${characterLabel}.gltf.animations must be an object mapping pose names to clip names.`);
          }
        }
        for (const [speechIndex, span] of (Array.isArray(character?.speech) ? character.speech : []).entries()) {
          const start = Number(Array.isArray(span) ? span[0] : span?.start);
          const end = Number(Array.isArray(span) ? span[1] : span?.end);
          if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > Number(scene.duration) + 0.001) {
            errors.push(`${characterLabel}.speech[${speechIndex}] must be a valid [start,end] interval within the scene.`);
          }
        }
      });
      if (scene.choreography != null) {
        errors.push(...validateChoreography(scene.choreography, characterIds, Number(scene.duration)).map(error => `${label}.choreography: ${error}`));
      }
    }
    if (scene.captions != null && !Array.isArray(scene.captions)) errors.push(`${label}.captions must be an array when provided.`);
    for (const [cIndex, caption] of (scene.captions ?? []).entries()) {
      if (typeof caption.text !== 'string' || caption.text.trim() === '') errors.push(`${label}.captions[${cIndex}].text must be non-empty.`);
      if (!(Number(caption.end) > Number(caption.start ?? 0))) errors.push(`${label}.captions[${cIndex}] must have end > start.`);
      if (Number(caption.end) > Number(scene.duration) + 0.001) errors.push(`${label}.captions[${cIndex}] ends after its scene duration.`);
    }
    if (scene.props != null && !Array.isArray(scene.props)) errors.push(`${label}.props must be an array when provided.`);
    for (const [pIndex, prop] of (Array.isArray(scene.props) ? scene.props : []).entries()) {
      if (prop?.gltf == null) continue;
      if (typeof prop.gltf !== 'object' || Array.isArray(prop.gltf)) errors.push(`${label}.props[${pIndex}].gltf must be an object.`);
      else if (typeof prop.gltf.src !== 'string' || !prop.gltf.src.trim()) errors.push(`${label}.props[${pIndex}].gltf.src must be a non-empty string.`);
    }
    if (scene.renderer != null && !['2d', 'three'].includes(String(scene.renderer))) errors.push(`${label}.renderer must be "2d" or "three" when provided.`);
  });
  return errors;
}

export function buildTimeline(plan) {
  const errors = validateScenePlan(plan);
  if (errors.length) throw new Error(`Invalid ToonForge scene plan:\n- ${errors.join('\n- ')}`);
  let cursor = 0;
  const scenes = plan.scenes.map((scene, index) => {
    const entry = { ...scene, index, start: cursor, end: cursor + Number(scene.duration) };
    cursor = entry.end;
    return entry;
  });
  return { fps: Number(plan.fps ?? 24), width: Number(plan.width ?? 540), height: Number(plan.height ?? 960), duration: cursor, scenes };
}
