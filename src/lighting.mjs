// Shared lighting presets. The 2D renderer uses them for shading, tint, and vignette;
// the Three.js renderer maps them onto its lights and fog.

export const LIGHTING_PRESETS = {
  day:    { ambient: 0.5,  key: [0.4, 0.9, 0.35],  keyStrength: 0.55, tint: 'rgba(255,255,255,0)',    vignette: 0.12, fog: null },
  night:  { ambient: 0.28, key: [-0.3, 0.7, 0.4],  keyStrength: 0.35, tint: 'rgba(16,24,64,0.28)',    vignette: 0.35, fog: '#1a2438' },
  dusk:   { ambient: 0.36, key: [0.9, 0.35, 0.25], keyStrength: 0.5,  tint: 'rgba(255,120,60,0.18)',  vignette: 0.22, fog: '#c46a4a' },
  dawn:   { ambient: 0.4,  key: [0.7, 0.5, 0.4],   keyStrength: 0.45, tint: 'rgba(255,190,140,0.14)', vignette: 0.18, fog: '#e8b090' },
  golden: { ambient: 0.4,  key: [0.85, 0.7, 0.3],  keyStrength: 0.6,  tint: 'rgba(255,180,70,0.16)',  vignette: 0.14, fog: null },
  neon:   { ambient: 0.25, key: [0.2, 0.5, 1],     keyStrength: 0.5,  tint: 'rgba(80,0,160,0.22)',    vignette: 0.3,  fog: '#2a1046', glow: '#7af2ff' },
  noir:   { ambient: 0.2,  key: [0.3, 0.8, 0.6],   keyStrength: 0.4,  tint: 'rgba(0,0,0,0.35)',       vignette: 0.45, fog: '#14161a' },
  horror: { ambient: 0.15, key: [-0.5, 0.5, 0.2],  keyStrength: 0.3,  tint: 'rgba(60,0,0,0.3)',       vignette: 0.5,  fog: '#2a0f12' },
  cozy:   { ambient: 0.5,  key: [0.5, 0.5, 0.6],   keyStrength: 0.4,  tint: 'rgba(255,160,80,0.12)',  vignette: 0.16, fog: null },
  storm:  { ambient: 0.3,  key: [0.2, 0.8, 0.5],   keyStrength: 0.4,  tint: 'rgba(40,60,90,0.25)',    vignette: 0.3,  fog: '#3a4a5e' },
  sci_fi: { ambient: 0.3,  key: [0.3, 0.6, 1],     keyStrength: 0.5,  tint: 'rgba(20,80,140,0.18)',   vignette: 0.25, fog: '#1c3348', glow: '#7af2ff' },
};

const ALIASES = {
  daytime: 'day', daylight: 'day', sunny: 'day',
  nighttime: 'night', moon: 'night', moonlit: 'night', dark: 'night',
  sunset: 'dusk', evening: 'dusk',
  sunrise: 'dawn', morning: 'dawn',
  warm: 'golden', 'golden_hour': 'golden',
  cyberpunk: 'neon', synthwave: 'neon',
  detective: 'noir', shadowy: 'noir',
  scary: 'horror', haunted: 'horror',
  indoor: 'cozy', lamp: 'cozy',
  rain: 'storm', thunder: 'storm',
  scifi: 'sci_fi', 'sci-fi': 'sci_fi', space: 'sci_fi', lab: 'sci_fi',
};

export function inferLighting(text = '', environment = {}) {
  const t = String(text).toLowerCase();
  if (/night|midnight|moon|stars|dark/.test(t)) return 'night';
  if (/sunset|dusk|evening/.test(t)) return 'dusk';
  if (/dawn|sunrise|morning/.test(t)) return 'dawn';
  if (/golden hour|warm light/.test(t)) return 'golden';
  if (/neon|cyberpunk|synthwave/.test(t)) return 'neon';
  if (/noir|detective|shadowy/.test(t)) return 'noir';
  if (/horror|haunted|scary|blood/.test(t)) return 'horror';
  if (/storm|rain|thunder/.test(t)) return 'storm';
  if (/cozy|warm room|lamp/.test(t)) return 'cozy';
  if (/spaceship|sci-?fi|laser|portal|robot|alien/.test(t)) return 'sci_fi';
  if (environment.location === 'spaceship' || environment.location === 'lab') return 'sci_fi';
  if (environment.location === 'basement') return 'horror';
  return 'day';
}

export function resolveLighting(scene = {}, plan = {}) {
  const raw = scene.lighting ?? plan.lighting;
  if (raw == null) {
    const name = inferLighting(`${scene.visual ?? ''} ${scene.prompt ?? ''} ${scene.action ?? ''}`, scene.environment ?? {});
    return { name, ...LIGHTING_PRESETS[name] };
  }
  if (typeof raw === 'string') {
    const key = raw.toLowerCase().trim().replace(/[\s-]+/g, '_');
    const name = LIGHTING_PRESETS[key] ? key : ALIASES[key] || (LIGHTING_PRESETS[key.replace(/_/g, '')] ? key.replace(/_/g, '') : 'day');
    return { name, ...LIGHTING_PRESETS[name] };
  }
  return { name: 'custom', ...LIGHTING_PRESETS.day, ...raw };
}
