// Deterministic script director: script text/JSON -> complete scene plan.
// No AI, no network, no randomness beyond a stable hash of names and words.
import { buildTimeline } from './scene-plan.mjs';
import { inferSounds } from './sfx.mjs';
import { inferLighting } from './lighting.mjs';
import { inferEffects } from './effects.mjs';

export function hashString(value) {
  let h = 2166136261;
  const s = String(value ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick(list, seed) {
  return list[Math.abs(seed) % list.length];
}

function slug(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'character';
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// ---------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------

const ROLE_RULES = [
  ['alien', /alien|extraterrestrial|martian|creature from|space squid/i],
  ['robot', /robot|android|droid|\bbot\b|\bunit\s+\d+|machine|artificial intelligence/i],
  ['scientist', /scientist|professor|doctor|inventor|engineer|researcher|nerd|tech\b/i],
  ['villain', /villain|evil|tyrant|overlord|antagonist|commander/i],
  ['kid', /\bkid\b|\bchild\b|little (boy|girl)|toddler/i],
  ['teen', /teen|teenager|student|schoolkid|son|daughter|boy|girl/i],
  ['adult', /mom|mum|dad|parent|teacher|neighbor|neighbour|officer|agent|guard|boss|manager/i],
  ['narrator', /narrator|voice ?over|announcer/i],
];

const ROLE_LOOKS = {
  scientist: {
    skins: ['#f1dfcf', '#e8c9a8', '#c98e63'],
    shirts: ['#e7f0f2', '#cfe8d8', '#d8e6f0', '#f0e6c8'],
    pants: ['#3f4d63', '#445066', '#556070'],
    hairs: ['spiky', 'short', 'bob'],
    hairColors: ['#cfd7ea', '#8a6a4f', '#3b2f2a'],
    accessories: ['glasses', 'none', 'beard'],
    accents: ['#5fbf8f', '#6b9fd8', '#d8a34f'],
  },
  teen: {
    skins: ['#f6dcc6', '#d9a67f', '#8d5a3b', '#e7b98f'],
    shirts: ['#f2d34a', '#e05d5d', '#5fa8e0', '#7bd389'],
    pants: ['#2c3a52', '#3d3348', '#4a4f5a'],
    hairs: ['short', 'spiky', 'bob', 'long'],
    hairColors: ['#5a3a2a', '#2b211e', '#a9703f', '#d9c27a'],
    accessories: ['headphones', 'cap', 'none', 'none'],
    accents: ['#f2d34a', '#e05d5d', '#5fa8e0'],
  },
  alien: {
    skins: ['#8fe58f', '#b78fe5', '#7fe0d0', '#e5a1c8'],
    shirts: ['#d9f7d9', '#e8d9f7', '#d9f2f7', '#f7e6d9'],
    pants: ['#3c4d5a', '#4a3c5a', '#2f4a44'],
    hairs: ['none'],
    hairColors: ['#2b211e'],
    accessories: ['antenna', 'antenna', 'none'],
    accents: ['#c8ff7a', '#7af2ff', '#ff9ee5'],
  },
  robot: {
    skins: ['#b9c2cc', '#9aa6b2', '#c8d0d8'],
    shirts: ['#6b7a8a', '#4f5f6f', '#7a6f8a'],
    pants: ['#3a4550', '#444a55'],
    hairs: ['none'],
    hairColors: ['#5a6470'],
    accessories: ['antenna', 'none'],
    accents: ['#7af2ff', '#ffd166', '#ff7a9e'],
  },
  villain: {
    skins: ['#e8c9a8', '#c98e63', '#b7c4a4'],
    shirts: ['#3a2a3f', '#4a2a2a', '#2f3a4a'],
    pants: ['#241d2a', '#2a2020'],
    hairs: ['spiky', 'long', 'short'],
    hairColors: ['#1f1a22', '#5a2a2a', '#c8c8d2'],
    accessories: ['none', 'hat', 'beard'],
    accents: ['#b04a6a', '#6a4ab0', '#4ab07a'],
  },
  kid: {
    skins: ['#f6dcc6', '#d9a67f', '#8d5a3b'],
    shirts: ['#7bd389', '#f2d34a', '#e05d5d'],
    pants: ['#3d4f6a', '#4a4f5a'],
    hairs: ['short', 'spiky', 'bob'],
    hairColors: ['#5a3a2a', '#2b211e', '#a9703f'],
    accessories: ['cap', 'none'],
    accents: ['#7bd389', '#f2d34a'],
  },
  adult: {
    skins: ['#f1dfcf', '#e8c9a8', '#c98e63', '#8d5a3b'],
    shirts: ['#5a7ea8', '#8a5a6a', '#5a8a6a', '#8a7a5a'],
    pants: ['#3a4550', '#4a4048', '#2f3a44'],
    hairs: ['short', 'bob', 'long', 'spiky'],
    hairColors: ['#3b2f2a', '#5a3a2a', '#8a6a4f', '#cfd7ea'],
    accessories: ['none', 'glasses', 'beard'],
    accents: ['#5a7ea8', '#8a5a6a', '#5a8a6a'],
  },
  narrator: {
    skins: ['#e8c9a8'],
    shirts: ['#2a2f3a'],
    pants: ['#1f242c'],
    hairs: ['short'],
    hairColors: ['#d9d2c8'],
    accessories: ['glasses'],
    accents: ['#c8b06a'],
  },
  lead: {
    skins: ['#f1dfcf', '#e8c9a8', '#d9a67f', '#8d5a3b', '#b9c2cc'],
    shirts: ['#3e7896', '#c45a48', '#6a8a4a', '#8a5a9a', '#d8a34f'],
    pants: ['#273448', '#3a3348', '#445066'],
    hairs: ['short', 'spiky', 'bob', 'long', 'none'],
    hairColors: ['#2b211e', '#5a3a2a', '#a9703f', '#cfd7ea'],
    accessories: ['none', 'glasses', 'cap', 'headphones', 'none'],
    accents: ['#3e7896', '#c45a48', '#d8a34f'],
  },
};

export function inferRole(name = '', text = '') {
  const source = `${name} ${text}`.toLowerCase();
  for (const [role, pattern] of ROLE_RULES) if (pattern.test(source)) return role;
  return 'lead';
}

export function createCharacter(spec = {}, index = 0) {
  const name = spec.name || spec.id || `Character ${index + 1}`;
  const role = spec.role || inferRole(name, spec.description || spec.hint || '');
  const look = ROLE_LOOKS[role] || ROLE_LOOKS.lead;
  const seed = hashString(`${name}:${role}`);
  const bodyForRole = { kid: 'small', robot: 'tall', alien: 'tall', villain: 'tall', adult: 'round' };
  const generated = {
    bodyType: bodyForRole[role] || 'normal',
    hair: pick(look.hairs, seed),
    hairStyle: pick(look.hairs, seed >>> 3),
    hairColor: pick(look.hairColors, seed >>> 5),
    skin: pick(look.skins, seed >>> 7),
    shirt: pick(look.shirts, seed >>> 11),
    pants: pick(look.pants, seed >>> 13),
    accessory: pick(look.accessories, seed >>> 17),
    accent: pick(look.accents, seed >>> 19),
    headScale: 0.96 + ((seed >>> 23) % 9) / 100,
    widthScale: 0.94 + ((seed >>> 27) % 13) / 100,
    heightScale: 0.96 + ((seed >>> 29) % 11) / 100,
  };
  return {
    id: spec.id || slug(name),
    name,
    role,
    position: spec.position || [-1.1 + index * 1.2, 0, 0.3],
    endPosition: spec.endPosition,
    travelDuration: spec.travelDuration,
    action: spec.action || 'idle',
    pose: spec.pose || 'idle',
    look: spec.look,
    expression: spec.expression || 'neutral',
    phase: spec.phase ?? index * 0.7,
    speech: spec.speech || [],
    ...generated,
    ...spec,
    id: spec.id || slug(name),
    name,
    role,
    hairStyle: spec.hairStyle || spec.hair || generated.hairStyle,
  };
}

// ---------------------------------------------------------------------------
// Environments
// ---------------------------------------------------------------------------

const ENVIRONMENTS = {
  garage: { type: 'room', sky: '#7db7a8', ground: '#7a7f86', wall: '#8ea39a' },
  lab: { type: 'room', sky: '#7ab8c8', ground: '#7a8088', wall: '#9aaab2' },
  street: { type: 'street', sky: '#9fb4c0', ground: '#858b78' },
  forest: { type: 'forest', sky: '#8db3c7', ground: '#6f8a63' },
  room: { type: 'room', sky: '#c9d7df', ground: '#8b8477', wall: '#b49c82' },
  outdoor: { type: 'outdoor', sky: '#9cc2d8', ground: '#7f9a72' },
  spaceship: { type: 'room', sky: '#27384c', ground: '#4a5260', wall: '#5f6b7a' },
  kitchen: { type: 'room', sky: '#e0d5c4', ground: '#9a8d7c', wall: '#c9b8a2' },
  office: { type: 'room', sky: '#b9c8d4', ground: '#7d8288', wall: '#a8b4bd' },
  school: { type: 'room', sky: '#cfd9c4', ground: '#8b8d7c', wall: '#b9c2a8' },
  basement: { type: 'room', sky: '#39424a', ground: '#565c5a', wall: '#6a6f68' },
  desert: { type: 'outdoor', sky: '#e3c48f', ground: '#c8a86a' },
  beach: { type: 'outdoor', sky: '#8fcbe0', ground: '#d8c89a' },
  city: { type: 'street', sky: '#a8b8c4', ground: '#7d8288' },
  studio: { type: 'outdoor', sky: '#d8dde2', ground: '#9aa0a6' },
};

const LOCATION_RULES = [
  ['spaceship', /spaceship|starship|cockpit|space ?station|shuttle|orbit|control room/i],
  ['garage', /garage|workshop|workspace|shed/i],
  ['lab', /lab\b|laboratory|science room|experiment/i],
  ['kitchen', /kitchen|counter|fridge|stove/i],
  ['office', /office|cubicle|workplace|meeting room/i],
  ['school', /school|classroom|hallway|locker/i],
  ['basement', /basement|cellar|dungeon|underground/i],
  ['forest', /forest|woods|jungle|trees|clearing/i],
  ['street', /street|road|alley|sidewalk|downtown/i],
  ['city', /city|skyline|rooftop|metropolis/i],
  ['desert', /desert|dunes|wasteland/i],
  ['beach', /beach|ocean|shore|sea ?side/i],
  ['studio', /studio|soundstage|void|white room/i],
  ['room', /room|apartment|bedroom|living room|indoors/i],
  ['outdoor', /outdoor|field|yard|garden|park|nature/i],
];

export function inferEnvironment(location = '', visual = '') {
  const source = `${location} ${visual}`.toLowerCase();
  for (const [key, pattern] of LOCATION_RULES) if (pattern.test(source)) return { ...ENVIRONMENTS[key], location: key };
  return { ...ENVIRONMENTS.room, location: 'room' };
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

const PROP_RULES = [
  { type: 'portal', pattern: /portal|wormhole|rift|gateway|teleport/i, color: '#58f7a8', worldHeight: 2.9 },
  { type: 'router', pattern: /router|wifi|wi-fi|modem|internet box/i, color: '#262b33', worldHeight: 0.9 },
  { type: 'tv', pattern: /tv\b|television|screen|monitor|display|computer/i, color: '#7fd4ff', worldHeight: 1.2 },
  { type: 'flask', pattern: /flask|beaker|potion|serum|chemical|experiment|test tube/i, color: '#6be2b0', worldHeight: 0.9 },
  { type: 'desk', pattern: /desk|cubicle|workstation|console|control panel/i, color: '#8b5e3d', worldHeight: 1.6 },
  { type: 'table', pattern: /table|counter|dining/i, color: '#8b5e3d', worldHeight: 1.2 },
  { type: 'crate', pattern: /crate|box|container|clutter|junk/i, color: '#987044', worldHeight: 0.9 },
  { type: 'bench', pattern: /bench|park bench/i, color: '#825634', worldHeight: 1.2 },
  { type: 'streetlamp', pattern: /street ?lamp|lamp post|streetlight/i, color: '#343c45', worldHeight: 3.2 },
  { type: 'sign', pattern: /sign|billboard|poster|placard/i, color: '#34566d', worldHeight: 1.9 },
  { type: 'tree', pattern: /tree|plant|bush|potted/i, color: '#426c50', worldHeight: 3.4 },
  { type: 'fence', pattern: /fence|chain-link|gate\b/i, color: '#7a8288', worldHeight: 1.7 },
  { type: 'gun', pattern: /handgun|pistol|\bgun\b|firearm|weapon/i, color: '#22252b', worldHeight: 1.1 },
  { type: 'car', pattern: /patrol car|police car|squad car|vehicle|\bcar\b/i, color: '#2b3a55', worldHeight: 1.5 },
  { type: 'door', pattern: /doorway|\bdoor\b|entrance/i, color: '#6b4a2f', worldHeight: 2.3 },
];

const PROP_SLOTS = [
  [1.6, 0, -1.7], [-1.6, 0, -1.5], [1.4, 0, -0.4], [-1.5, 0, -0.3],
  [0.2, 0, -2.0], [1.9, 0, -1.0], [-1.9, 0, -0.9],
];

export function inferProps(visual = '', seed = 0, options = {}) {
  const source = String(visual);
  const props = [];
  let slot = 0;
  for (const rule of PROP_RULES) {
    if (!rule.pattern.test(source)) continue;
    const position = PROP_SLOTS[(slot + (seed % PROP_SLOTS.length)) % PROP_SLOTS.length];
    props.push({ type: rule.type, position: [...position], color: rule.color, worldHeight: rule.worldHeight });
    slot++;
    if (props.length >= 6) break;
  }
  if (options.sitting && !props.some(p => p.type === 'desk')) {
    props.push({ type: 'desk', position: [1.9, 0, -0.9], color: '#8b5e3d', worldHeight: 1.6 });
  }
  return props;
}

// ---------------------------------------------------------------------------
// Camera and blocking
// ---------------------------------------------------------------------------

const CAMERA_PRESETS = {
  wide: { from: [4.2, 3.0, 8.2], to: [0, 1.2, 0], endFrom: [3.6, 2.8, 7.6], endTo: [0, 1.2, 0], fov: 44 },
  medium: { from: [2.8, 2.2, 6.2], to: [-0.1, 1.2, 0.1], endFrom: [2.3, 2.0, 5.4], endTo: [-0.2, 1.25, 0.1], fov: 42 },
  tight: { from: [1.8, 1.9, 4.6], to: [-0.3, 1.35, 0.1], endFrom: [1.3, 1.8, 3.9], endTo: [-0.4, 1.4, 0.0], fov: 40 },
  closeup: { from: [1.2, 1.8, 3.4], to: [-0.2, 1.45, 0.1], endFrom: [1.0, 1.75, 3.1], endTo: [-0.2, 1.45, 0.1], fov: 38 },
};

export function chooseShot(visual = '', index = 0) {
  const v = String(visual).toLowerCase();
  if (/extreme close|close ?up|face|eyes|reaction/.test(v)) return 'closeup';
  if (/tight|medium close|portrait|shoulder/.test(v)) return 'tight';
  if (/wide|establishing|landscape|cityscape|full shot|room shot/.test(v)) return 'wide';
  if (/medium|two ?shot/.test(v)) return 'medium';
  return index === 0 ? 'wide' : index % 3 === 0 ? 'wide' : index % 2 === 0 ? 'tight' : 'medium';
}

export function chooseCamera(visual = '', index = 0, seed = 0, shotOverride = null) {
  const shot = CAMERA_PRESETS[shotOverride] ? shotOverride : chooseShot(visual, index);
  const preset = CAMERA_PRESETS[shot];
  const jitter = ((seed % 7) - 3) / 40;
  const lift = ((seed >>> 3) % 5) / 50;
  const shift = (camera) => ([camera[0] + jitter, camera[1] + lift, camera[2]]);
  const camera = {
    ...structuredClone(preset),
    from: shift(preset.from),
    endFrom: shift(preset.endFrom),
    fov: preset.fov + (seed % 3) - 1,
    shot,
  };
  const v = String(visual).toLowerCase();
  // Angles
  if (/low angle|worm'?s eye|from below|hero shot/.test(v)) { camera.from[1] = 0.6; camera.endFrom[1] = 0.7; camera.to[1] = 1.5; camera.fov = 46; camera.angle = 'low'; }
  else if (/high angle|from above|looking down/.test(v)) { camera.from[1] = 4.4; camera.endFrom[1] = 4.0; camera.to[1] = 0.8; camera.angle = 'high'; }
  else if (/overhead|top down|bird'?s eye/.test(v)) { camera.from = [0.2, 6.5, 3.2]; camera.endFrom = [0.1, 6.0, 2.8]; camera.to = [0, 0, 0.6]; camera.fov = 50; camera.angle = 'overhead'; }
  else if (/over the shoulder|shoulder shot/.test(v)) { camera.from = [1.4, 1.8, 3.0]; camera.endFrom = [1.2, 1.75, 2.7]; camera.to = [0, 1.4, 0]; camera.fov = 40; camera.angle = 'shoulder'; }
  else if (/\bpov\b|first person/.test(v)) { camera.from = [0, 1.65, 1.6]; camera.endFrom = [0, 1.7, 1.2]; camera.to = [0, 1.5, -0.6]; camera.fov = 55; camera.angle = 'pov'; }
  if (/dutch|canted angle/.test(v)) { camera.roll = 0.16; camera.angle = 'dutch'; }
  // Moves
  if (/push in|zoom in|dolly in/.test(v)) { camera.endFrom = camera.from.map((n, i) => i === 2 ? n * 0.72 : n); camera.move = 'push_in'; }
  else if (/pull back|pull out|zoom out|dolly out/.test(v)) { camera.endFrom = camera.from.map((n, i) => i === 2 ? n * 1.3 : n); camera.move = 'pull_out'; }
  else if (/whip pan/.test(v)) { camera.from[0] -= 1.2; camera.endFrom[0] += 1.2; camera.move = 'whip_pan'; }
  else if (/pan (left|right)|sweeping shot/.test(v)) { camera.endFrom[0] += /left/.test(v) ? 1.4 : -1.4; camera.move = 'pan'; }
  else if (/tilt (up|down)/.test(v)) { camera.endFrom[1] += /up/.test(v) ? 1.0 : -0.9; camera.move = 'tilt'; }
  else if (/orbit|circle around|rotate around/.test(v)) { camera.orbit = 0.55; camera.move = 'orbit'; }
  if (/handheld|shaky cam/.test(v)) { camera.shake = 0.06; camera.move = camera.move || 'handheld'; }
  return camera;
}

const LAYOUTS = {
  1: [[0, 0, 0.2]],
  2: [[-1.05, 0, 0.25], [1.05, 0, 0.15]],
  3: [[-1.5, 0, 0.3], [0, 0, 0.05], [1.5, 0, 0.3]],
  4: [[-1.7, 0, 0.4], [-0.6, 0, 0.1], [0.6, 0, 0.1], [1.7, 0, 0.4]],
  5: [[-1.9, 0, 0.45], [-0.95, 0, 0.15], [0, 0, 0.0], [0.95, 0, 0.15], [1.9, 0, 0.45]],
};

export function blockCharacters(characters, options = {}) {
  const list = characters.slice(0, 5);
  const layout = LAYOUTS[list.length] || list.map((_, i) => [-1.2 + i * 1.2, 0, 0.2]);
  const sitting = /sit|desk|cubicle|console|couch|chair/i.test(options.visual || '');
  list.forEach((character, i) => {
    if (!character.position || options.force) character.position = [...layout[i]];
    if (sitting) character.pose = character.pose === 'idle' ? 'sit' : character.pose;
    if (character.look == null) {
      const center = layout.length / 2 - 0.5;
      character.look = clamp((i - center) * -0.8, -1, 1);
    }
    if (character.endPosition == null && layout.length > 2) {
      character.endPosition = [character.position[0] * 0.82, 0, character.position[2] + 0.05];
      character.travelDuration = 3.2;
    }
  });
  return list;
}

// ---------------------------------------------------------------------------
// Acting
// ---------------------------------------------------------------------------

export function inferExpression(text = '', fallback = 'neutral') {
  const t = String(text);
  if (/[!]{2,}|hooray|we did it|victory|awesome|amazing/i.test(t)) return 'excited';
  if (/haha|lol|laugh|funny|joke/i.test(t)) return 'happy';
  if (/\?|why|how|what|huh|really/i.test(t)) return 'curious';
  if (/run|help|danger|scared|afraid|monster|nooo/i.test(t)) return 'scared';
  if (/angry|shut up|stupid|idiot|damn|furious/i.test(t)) return 'angry';
  if (/sad|sorry|lonely|cry|miss you/i.test(t)) return 'sad';
  if (/wow|whoa|unbelievable|surprise/i.test(t)) return 'surprised';
  return fallback;
}

export function inferPose(text = '', role = 'lead', environment = {}) {
  const t = String(text).toLowerCase();
  if (/sit|desk|console|couch|chair/.test(t) || environment.location === 'office') return 'sit';
  if (/wave|hello|hi\b|hey|greetings|goodbye|bye/.test(t)) return 'wave';
  if (/look|there|that|point|over here|behind you|the portal/.test(t)) return 'point';
  if (/think|wonder|maybe|hmm|why|how do|what if/.test(t)) return 'think';
  if (/celebrate|victory|success|we did it|hooray|yes!/.test(t)) return 'celebrate' ;
  if (role === 'scientist' && /explain|theory|actually|technically/.test(t)) return 'point';
  return 'idle';
}

function dialogueText(line) {
  return String(line.text ?? line.line ?? '').replace(/^["']|["']$/g, '').trim();
}

function estimateSpeechSeconds(text) {
  const words = text.split(/\s+/).filter(Boolean).length;
  return clamp(words / 2.6, 0.8, 6.5);
}

function timingForDialogue(dialogue, characters, requestedDuration) {
  const captions = [];
  const byCharacter = new Map();
  const lines = dialogue.filter(line => dialogueText(line));
  const fixedDuration = Number(requestedDuration) > 0 ? Number(requestedDuration) : null;
  let cursor = 0.35;
  let lastEnd = 0;
  for (const line of lines) {
    const text = dialogueText(line);
    const explicitStart = Number.isFinite(Number(line.start)) ? Number(line.start) : null;
    const explicitEnd = Number.isFinite(Number(line.end)) ? Number(line.end) : null;
    let start = explicitStart ?? cursor;
    let end = explicitEnd ?? (start + estimateSpeechSeconds(text));
    if (fixedDuration) {
      start = clamp(start, 0, Math.max(0, fixedDuration - 0.2));
      end = clamp(end, start + 0.2, Math.max(start + 0.2, fixedDuration - 0.08));
    }
    captions.push({ start: Number(start.toFixed(2)), end: Number(end.toFixed(2)), text });
    const key = String(line.character || line.speaker || '').toLowerCase();
    const match = characters.find(c => c.id.toLowerCase() === key || (c.name || '').toLowerCase() === key);
    if (match) {
      if (!byCharacter.has(match.id)) byCharacter.set(match.id, []);
      byCharacter.get(match.id).push([Number(start.toFixed(2)), Number(end.toFixed(2))]);
    }
    lastEnd = Math.max(lastEnd, end);
    cursor = Math.max(cursor, end + 0.22);
  }
  return {
    captions,
    byCharacter,
    duration: fixedDuration ?? Math.max(lastEnd + 0.65, 2.5),
  };
}

function mergeProps(inferred, explicit = []) {
  const result = [...inferred];
  for (const prop of explicit) {
    const index = prop.sprite
      ? result.findIndex(p => p.type === prop.type)
      : result.findIndex(p => p.type === prop.type && p.position && prop.position && p.position[0] === prop.position[0] && p.position[2] === prop.position[2]);
    if (index >= 0) result[index] = { ...result[index], ...prop };
    else result.push({ ...prop, position: prop.position || PROP_SLOTS[result.length % PROP_SLOTS.length] });
  }
  return result;
}


/**
 * Create default scene-local animation cues from the visual direction and timed
 * dialogue. Explicit tracks supplied by the script replace these defaults.
 */
function buildDefaultChoreography(characters, duration, visual) {
  const actionFromVisual = /\b(run|runs|running|chase|chasing|rush|rushes|sprint|sprinting)\b/i.test(visual)
    ? 'run'
    : /\b(walk|walks|walking|approach|approaches|approaching|enter|enters|entering|leave|leaves|leaving)\b/i.test(visual)
      ? 'walk'
      : null;

  return {
    version: 1,
    tracks: characters.map(character => {
      const cues = [];
      const action = character.action && character.action !== 'idle'
        ? character.action
        : actionFromVisual || 'idle';
      character.action = action;

      cues.push({ at: 0, type: 'animation', name: action, loop: true });
      if (character.pose && character.pose !== 'idle') {
        cues.push({ at: 0, type: 'input', name: 'pose', value: character.pose });
      }
      if (character.expression && character.expression !== 'neutral') {
        cues.push({ at: 0, type: 'expression', value: character.expression });
      }

      let target = character.endPosition;
      if (!target && actionFromVisual) {
        const from = character.position ?? [0, 0, 0];
        const distance = actionFromVisual === 'run' ? 1.05 : 0.72;
        // Move deeper into the set unless the prompt explicitly says toward camera.
        const toward = /toward(?:s)? camera|approach(?:es|ing)? (?:the )?camera/i.test(visual);
        target = [Number(from[0]) + distance * 0.35, Number(from[1]) || 0, Number(from[2]) + (toward ? distance : -distance)];
        character.endPosition = target;
        character.travelDuration = character.travelDuration ?? Math.min(2.4, duration);
      }
      if (Array.isArray(target)) {
        const travelDuration = Math.max(0.05, Math.min(duration, Number(character.travelDuration ?? 2.4)));
        cues.push({
          at: 0,
          type: 'move',
          position: target.map(Number),
          duration: travelDuration,
          easing: 'smooth',
        });
        if (action === 'idle') {
          character.action = 'walk';
          cues.push({ at: 0, type: 'animation', name: 'walk', loop: true });
        }
      }

      for (const span of character.speech ?? []) {
        const start = Number(Array.isArray(span) ? span[0] : span?.start);
        const end = Number(Array.isArray(span) ? span[1] : span?.end);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
        cues.push({ at: start, type: 'input', name: 'talking', value: true });
        cues.push({ at: end, type: 'input', name: 'talking', value: false });
      }

      cues.sort((a, b) => a.at - b.at);
      return { characterId: character.id, cues };
    }),
  };
}

function mergeChoreography(defaults, explicit) {
  if (!explicit) return defaults;
  const tracks = new Map((defaults?.tracks ?? []).map(track => [track.characterId, track]));
  for (const track of explicit.tracks ?? []) tracks.set(track.characterId, track);
  return { version: explicit.version ?? defaults?.version ?? 1, tracks: [...tracks.values()] };
}

// ---------------------------------------------------------------------------
// Scene + script direction
// ---------------------------------------------------------------------------

export function directScene(scene = {}, index = 0, context = {}) {
  const visual = [scene.visual, scene.prompt, scene.action].filter(Boolean).join(' ');
  const environment = {
    ...inferEnvironment(scene.location || scene.setting || '', visual),
    ...(scene.environment || {}),
  };
  if (scene.background && !environment.background) environment.background = scene.background;

  const characters = (scene.characters || []).map((c, i) => createCharacter(c, i));
  const dialogue = Array.isArray(scene.dialogue) ? scene.dialogue : Array.isArray(scene.lines) ? scene.lines : [];
  const broll = scene.broll === true || (!dialogue.length && !characters.length);

  // Characters who speak are added automatically.
  for (const line of dialogue) {
    const name = line.character || line.speaker;
    if (!name) continue;
    const key = String(name).toLowerCase();
    if (!characters.some(c => c.id.toLowerCase() === key || (c.name || '').toLowerCase() === key)) {
      characters.push(createCharacter({ id: slug(name), name }, characters.length));
    }
  }

  const timed = timingForDialogue(dialogue, characters, scene.duration);
  for (const character of characters) {
    const spans = timed.byCharacter.get(character.id);
    if (spans && spans.length) character.speech = spans;
  }

  // Acting: speakers drive the scene pose/expression; listeners get a reaction.
  let lead = null;
  for (const line of dialogue) {
    const key = String(line.character || line.speaker || '').toLowerCase();
    const character = characters.find(c => c.id.toLowerCase() === key || (c.name || '').toLowerCase() === key);
    if (!character) continue;
    const text = dialogueText(line);
    if (character.expression === 'neutral') character.expression = inferExpression(text, character.expression);
    if (character.pose === 'idle') character.pose = inferPose(text, character.role, environment);
    if (!lead && text) lead = character;
  }
  if (lead && lead.pose === 'idle') lead.pose = 'point';

  const sitting = /sit|desk|cubicle|console|couch|chair/i.test(visual) || environment.location === 'office';
  blockCharacters(characters, { visual, force: false });
  if (sitting) for (const c of characters) if (c.pose === 'idle') c.pose = 'sit';

  // Map script verbs onto the rigs: run, walk, aim, fall.
  const motionText = visual.toLowerCase();
  const running = /sprint|running|\brun\b|chase|flee|dash|foot chase|rushes|bolts/.test(motionText);
  const walking = /walk|approach|enters|steps|stroll|creep|backs away|paces/.test(motionText);
  const aiming = /aim|draws? (his|her|a|the)? ?(gun|weapon|pistol)|points? (the|a) gun|fires|shoots|muzzle/.test(motionText);
  const falling = /falls|drops to the ground|collapses|knocked down|drops\b/.test(motionText);
  for (const c of characters) {
    if (running && c.action === 'idle') {
      c.action = 'run';
      c.endPosition ??= [Number(c.position[0]) * -0.6, 0, Number(c.position[2]) - 0.4];
      c.travelDuration = Math.min(2.4, Math.max(0.8, timed.duration * 0.6));
    } else if (walking && c.action === 'idle') {
      c.action = 'walk';
      c.endPosition ??= [Number(c.position[0]) * 0.5, 0, Number(c.position[2]) + 0.35];
      c.travelDuration = Math.min(3, Math.max(1, timed.duration * 0.7));
    }
    if (aiming && c.pose === 'idle') c.pose = 'point';
    if (falling && c.pose === 'idle') c.pose = 'sit';
  }

  const holding = /(handgun|pistol|\bgun\b|firearm|weapon)/i.test(visual) ? 'gun'
    : /flashlight/i.test(visual) ? 'flashlight'
    : /(phone|smartphone)/i.test(visual) ? 'phone' : null;
  if (holding) {
    const holder = characters.find(c => /suspect|shooter|officer|hero|lead/i.test(c.name)) ?? characters[0];
    if (holder && !holder.holding) holder.holding = holding;
  }

  // Listener reactions.
  for (const character of characters) {
    if (character === lead) continue;
    const reaction = inferExpression(dialogueText(dialogue.find(l => (l.character || l.speaker)?.toLowerCase() !== character.id) || {}));
    if (character.expression === 'neutral' && reaction !== 'neutral') character.expression = reaction;
    if (character.pose === 'idle' && characters.length > 1) character.pose = pick(['idle', 'think', 'point'], hashString(character.id));
  }

  const seed = hashString(`${scene.id || ''}:${visual}:${index}`);
  const props = mergeProps(
    inferProps(visual, seed, { sitting }),
    Array.isArray(scene.props) ? scene.props : [],
  );
  const inferredSounds = context.sfxBase
    ? inferSounds(visual, dialogue.map(dialogueText).join(' '), context.sfxBase)
    : [];
  const choreography = mergeChoreography(
    buildDefaultChoreography(characters, timed.duration, visual),
    scene.choreography,
  );

  const effects = Array.isArray(scene.effects) ? scene.effects : inferEffects(visual);
  const camera = scene.camera || chooseCamera(broll ? `wide establishing ${visual}` : visual, index, seed, scene.shot);
  if (effects.some(effect => effect.type === 'impact' || effect.type === 'muzzle') && camera.shake == null) camera.shake = 0.045;

  const SFX_NAME_MAP = [[/whoosh/i,'whoosh'],[/muffled.*(shot|gun)|gunshot_muffled/i,'gunshot_muffled'],[/gun|shot|bang/i,'boom'],[/heart/i,'heartbeat'],[/siren/i,'siren'],[/footstep|steps/i,'footsteps'],[/radio|chatter/i,'radio_chatter'],[/drone|synth/i,'synth_drone'],[/riser|tension/i,'riser'],[/bass|boom|impact/i,'boom'],[/static/i,'static'],[/pop/i,'pop']];
  const explicitSounds = context.sfxBase
    ? (scene.sfx ?? []).map((label, i) => {
        const match = SFX_NAME_MAP.find(([pattern]) => pattern.test(label));
        return match ? { time: Number((0.3 + i * 0.8).toFixed(2)), file: `${context.sfxBase.replace(/\/+$/, '')}/${match[1]}.wav`, volume: 0.5 } : null;
      }).filter(Boolean)
    : [];
  const mergedSounds = Array.isArray(scene.sounds)
    ? scene.sounds
    : [...explicitSounds, ...inferredSounds].sort((a, b) => a.time - b.time).slice(0, 4);

  const cameraEffect = String(scene.cameraEffect ?? '').toLowerCase();
  if (cameraEffect) {
    if (/punch|zoom in|push/.test(cameraEffect)) camera.endFrom = camera.from.map((value, i) => i === 2 ? Number(value) * 0.75 : value);
    if (/shake/.test(cameraEffect)) camera.shake = Math.max(Number(camera.shake ?? 0), 0.06);
    if (/freeze/.test(cameraEffect)) { camera.drift = 0; camera.endFrom = [...camera.from]; camera.endTo = [...camera.to]; }
    if (/dutch/.test(cameraEffect)) camera.roll = 0.16;
    if (/orbit/.test(cameraEffect)) camera.orbit = 0.5;
  }
  // Hook: the opening shot always punches in.
  if (index === 0 && !scene.camera && camera.endFrom && camera.from) {
    camera.endFrom = camera.endFrom.map((value, i) => i === 2 ? Number(value) * 0.82 : value);
  }
  const overlayCaptions = [...(Array.isArray(scene.captions) && scene.captions.length ? scene.captions : timed.captions)];
  if (scene.overlayText) overlayCaptions.unshift({ start: 0, end: Math.min(2.4, timed.duration), text: scene.overlayText });

  return {
    id: scene.id || `scene-${index + 1}`,
    duration: Number(timed.duration.toFixed(2)),
    environment,
    lighting: scene.lighting || inferLighting(visual, environment),
    camera,
    effects,
    ...(broll ? { broll: true } : {}),
    props,
    characters,
    choreography,
    captions: overlayCaptions,
    transition: scene.transition || { type: index % 2 ? 'fade' : 'cut', duration: index % 2 ? 0.28 : 0.18 },
    ...(mergedSounds.length ? { sounds: mergedSounds } : {}),
  };
}

export function inferStyle(script = {}) {
  if (script.style || script.stylePreset) return script.style || script.stylePreset;
  const text = [
    script.title,
    ...(script.scenes || []).flatMap(s => [s.visual, s.prompt, s.location, ...(s.dialogue || []).map(l => l.text)]),
  ].filter(Boolean).join(' ').toLowerCase();
  if (/noir|detective|rain|shadow|1940s/.test(text)) return 'noir';
  if (/portal|alien|spaceship|robot|laser|sci-fi|science fiction|multiverse|lab/.test(text)) return 'scifi_comedy';
  if (/comedy|funny|joke|laugh|silly|rick|morty/.test(text)) return 'rickclips';
  return 'default';
}

export function directScript(script = {}, options = {}) {
  const scenes = (script.scenes || []).map((scene, index) => directScene(scene, index, { ...script, ...options }));
  const plan = {
    title: script.title || 'Untitled ToonForge Script',
    style: inferStyle(script),
    fps: Number(script.fps ?? 24),
    width: Number(script.width ?? 540),
    height: Number(script.height ?? 960),
    scenes,
  };
  buildTimeline(plan);
  return plan;
}
