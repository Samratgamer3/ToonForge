import { buildTimeline } from './scene-plan.mjs';

const PRESET_ENVS = {
  garage: { type: 'room', sky: '#7db7a8', ground: '#7a7f86', wall: '#8ea39a' },
  lab: { type: 'room', sky: '#7ab8c8', ground: '#7a8088', wall: '#9aaab2' },
  street: { type: 'street', sky: '#9fb4c0', ground: '#858b78' },
  forest: { type: 'forest', sky: '#8db3c7', ground: '#6f8a63' },
  room: { type: 'room', sky: '#c9d7df', ground: '#8b8477', wall: '#b49c82' },
  outdoor: { type: 'outdoor', sky: '#9cc2d8', ground: '#7f9a72' },
};

const CAMERA_PRESETS = {
  wide: { from: [4.2, 3.0, 8.2], to: [0, 1.2, 0], endFrom: [3.6, 2.8, 7.6], endTo: [0, 1.2, 0], fov: 44 },
  medium: { from: [2.8, 2.2, 6.2], to: [-0.1, 1.2, 0.1], endFrom: [2.3, 2.0, 5.4], endTo: [-0.2, 1.25, 0.1], fov: 42 },
  tight: { from: [1.8, 1.9, 4.6], to: [-0.3, 1.35, 0.1], endFrom: [1.3, 1.8, 3.9], endTo: [-0.4, 1.4, 0.0], fov: 40 },
  closeup: { from: [1.2, 1.8, 3.4], to: [-0.2, 1.45, 0.1], endFrom: [1.0, 1.75, 3.1], endTo: [-0.2, 1.45, 0.1], fov: 38 },
};

function pickEnv(location = 'room') {
  const key = String(location).toLowerCase();
  for (const [name, env] of Object.entries(PRESET_ENVS)) if (key.includes(name)) return structuredClone(env);
  return structuredClone(PRESET_ENVS.room);
}

function pickCamera(shot = 'medium') {
  const key = String(shot).toLowerCase();
  return structuredClone(CAMERA_PRESETS[key] || CAMERA_PRESETS.medium);
}

function normalizeCharacter(c, i) {
  const id = c.id || c.name?.toLowerCase().replace(/[^a-z0-9]+/g, '_') || `char_${i+1}`;
  return {
    id,
    name: c.name || id,
    position: c.position || [-1.2 + i * 1.4, 0, 0.4 + (i % 2) * 0.3],
    endPosition: c.endPosition,
    travelDuration: c.travelDuration,
    action: c.action || 'idle',
    pose: c.pose || 'idle',
    look: c.look ?? 0,
    hair: c.hair || 'short',
    hairColor: c.hairColor || '#4a372d',
    skin: c.skin || '#f1dfcf',
    shirt: c.shirt || '#5a7ea8',
    pants: c.pants || '#445066',
    expression: c.expression || 'neutral',
    phase: c.phase ?? i * 0.7,
    speech: c.speech || [],
  };
}

function dialogueToCaptionsAndSpeech(dialogue = [], characters = []) {
  const captions = [];
  const byChar = new Map();
  for (const line of dialogue) {
    const start = Number(line.start ?? 0);
    const end = Number(line.end ?? Math.max(start + 0.5, start + 2));
    const text = String(line.text || '').trim();
    if (!text) continue;
    captions.push({ start, end, text });
    const charKey = String(line.character || line.speaker || '').toLowerCase();
    const match = characters.find(c => c.id.toLowerCase() === charKey || (c.name||'').toLowerCase() === charKey);
    if (match) {
      if (!byChar.has(match.id)) byChar.set(match.id, []);
      byChar.get(match.id).push([start, end]);
    }
  }
  return { captions, byChar };
}

/**
 * Convert a simple "story script" JSON into a ToonForge scene-plan JSON.
 * Input shape (flexible):
 * { title, style, fps, width, height, scenes:[{ id,duration,location,shot,camera,props,characters:[...], dialogue:[{character,text,start,end}] }] }
 */
export function scriptToPlan(script) {
  const fps = Number(script.fps ?? 24);
  const width = Number(script.width ?? 540);
  const height = Number(script.height ?? 960);
  const scenes = (script.scenes || []).map((s, idx) => {
    const duration = Number(s.duration ?? 6);
    const characters = (s.characters || []).map(normalizeCharacter);
    const { captions, byChar } = dialogueToCaptionsAndSpeech(s.dialogue || s.lines || [], characters);
    for (const c of characters) {
      const spans = byChar.get(c.id);
      if (spans && spans.length) c.speech = spans;
    }
    // allow explicit captions/speech to override
    const finalCaptions = Array.isArray(s.captions) && s.captions.length ? s.captions : captions;
    return {
      id: s.id || `scene-${idx + 1}`,
      duration,
      environment: s.environment || pickEnv(s.location || s.setting || 'room'),
      camera: s.camera || pickCamera(s.shot || s.cameraShot || (idx === 0 ? 'medium' : 'tight')),
      props: Array.isArray(s.props) ? s.props : [],
      characters,
      captions: finalCaptions,
      transition: s.transition || { type: 'cut', duration: 0.2 },
      ...(Array.isArray(s.sounds) ? { sounds: s.sounds } : {}),
    };
  });

  const plan = {
    title: script.title || 'Untitled ToonForge Script',
    style: script.style || 'default',
    fps, width, height,
    scenes,
  };
  // validate
  buildTimeline(plan);
  return plan;
}

export function parseScriptText(text) {
  // Minimal parser for the user's SCENE/DIALOGUE format.
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  const scenes = [];
  let current = null;
  let mode = null;
  let topStyle = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const topStyleMatch = line.match(/^STYLE:\s*(.+)$/i);
    if (topStyleMatch && !current) { topStyle = topStyleMatch[1].trim(); continue; }
    const sceneMatch = line.match(/^SCENE\s+(\d+)\s*(?:\(([^)]+)\))?/i);
    if (sceneMatch) {
      if (current) scenes.push(current);
      const timing = sceneMatch[2] || '';
      const tm = timing.match(/(\d+):(\d+)\s*-\s*(\d+):(\d+)/);
      let duration = 6;
      if (tm) {
        const start = Number(tm[1]) * 60 + Number(tm[2]);
        const end = Number(tm[3]) * 60 + Number(tm[4]);
        duration = Math.max(1, end - start);
      }
      current = { id: `scene-${sceneMatch[1]}`, duration, location: 'room', shot: 'medium', characters: [], dialogue: [], props: [], _dialogueCursor: 0 };
      mode = null;
      continue;
    }
    if (!current) continue;
    if (/^Visual Prompt:/i.test(line)) { current.visual = line.replace(/^Visual Prompt:\s*/i,'').trim(); mode = 'visual'; continue; }
    if (/^Dialogue:/i.test(line)) { mode = 'dialogue'; continue; }
    if (mode === 'visual') { current.visual = (current.visual ? current.visual + ' ' : '') + line; continue; }
    if (mode === 'dialogue') {
      const m = line.match(/^([^:]+?)(?:\s*\(([^)]+)\))?\s*:\s*(.+)$/);
      if (m) {
        const speaker = m[1].trim();
        const text = m[3].trim().replace(/^"|"$/g,'');
        const start = current._dialogueCursor;
        const est = Math.max(1.2, Math.min(6, text.split(/\s+/).length / 2.6));
        const end = Math.min(current.duration - 0.1, start + est);
        current.dialogue.push({ character: speaker.toLowerCase().replace(/[^a-z0-9]+/g,'_'), text, start: Number(start.toFixed(2)), end: Number(end.toFixed(2)) });
        current._dialogueCursor = Math.min(current.duration - 0.5, end + 0.2);
        if (!current.characters.find(c => c.id === speaker.toLowerCase().replace(/[^a-z0-9]+/g,'_'))) {
          current.characters.push({ id: speaker.toLowerCase().replace(/[^a-z0-9]+/g,'_'), name: speaker, expression: /angry|deadpan/i.test(m[2]||'') ? 'angry' : 'neutral' });
        }
      }
      continue;
    }
    // metadata
    const styleMatch = line.match(/^STYLE:\s*(.+)$/i);
    if (styleMatch) { current._style = styleMatch[1].trim(); }
  }
  if (current) scenes.push(current);
  // infer location/shot from visual
  for (const s of scenes) {
    const v = (s.visual || '').toLowerCase();
    if (v.includes('garage') || v.includes('lab')) s.location = 'garage';
    if (v.includes('street')) s.location = 'street';
    if (v.includes('forest')) s.location = 'forest';
    if (v.includes('tight') || v.includes('close')) s.shot = 'tight';
    else if (v.includes('wide')) s.shot = 'wide';
    else s.shot = 'medium';
    // basic props
    if (v.includes('portal')) s.props.push({ type:'sign', position:[2.6,0,-2.8], color:'#53f28f' });
    if (v.includes('table') || v.includes('desk') || v.includes('cubicle')) s.props.push({ type:'table', position:[1.4,0,-0.5] });
    if (v.includes('crate') || v.includes('clutter')) s.props.push({ type:'crate', position:[-2.2,0,-1.2], color:'#6b5b4a' });
    // ensure characters have positions
    s.characters = s.characters.map((c, i) => ({ ...c, position: c.position || [-1.0 + i*1.2, 0, 0.4 + i*0.2], shirt: c.shirt || (c.name.toLowerCase().includes('teen') ? '#f2d34a' : c.name.toLowerCase().includes('alien') ? '#d9f7d9' : '#e7f0f2'), skin: c.skin || (c.name.toLowerCase().includes('alien') ? '#8fe58f' : '#f2dfcf'), hair: c.hair || (c.name.toLowerCase().includes('alien') ? 'none' : c.name.toLowerCase().includes('teen') ? 'short' : 'spiky'), hairColor: c.hairColor || (c.name.toLowerCase().includes('scientist') ? '#cfd7ea' : '#5a3a2a') }));
    delete s._dialogueCursor;
  }
  return {
    title: 'Script import',
    style: topStyle || scenes.find(s=>s._style)?._style || 'default',
    fps: 24, width: 540, height: 960,
    scenes: scenes.map(({_style, visual, ...rest}) => rest),
  };
}
