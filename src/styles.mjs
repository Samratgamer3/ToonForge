export const STYLE_PRESETS = {
  default: {
    name: 'Default',
    caption: { fontFamily: 'system-ui, sans-serif', fontWeight: 900, fill: '#ffffff', stroke: 'rgba(10,12,15,.9)', sizeFactor: 0.062 },
    character: { outline: '#24212a', shadow: 'rgba(7,10,13,.32)', headScale: 1, bodyScale: 1, lineScale: 1, eyeColor: '#17171b', mouthColor: '#7f2632' },
    overlayFade: 'rgba(4,7,12,ALPHA)',
  },
  rickclips: {
    name: 'RicksClips-like',
    caption: { fontFamily: 'Impact, "Arial Black", system-ui, sans-serif', fontWeight: 900, fill: '#fff7d6', stroke: 'rgba(18,10,8,.95)', sizeFactor: 0.048 },
    character: { worldHeight: 1.35, outline: '#1a1412', shadow: 'rgba(10,8,6,.35)', headScale: 1.08, bodyScale: 1.02, lineScale: 1.08, eyeColor: '#141210', mouthColor: '#6d1f2a', browHeavy: true, pupilHighlight: true },
    overlayFade: 'rgba(18,10,8,ALPHA)',
  },
  scifi_comedy: {
    name: 'Sci-Fi Comedy',
    caption: { fontFamily: 'Impact, "Arial Black", system-ui, sans-serif', fontWeight: 900, fill: '#f8ff7a', stroke: 'rgba(12,14,18,.96)', sizeFactor: 0.048 },
    character: { worldHeight: 1.35, outline: '#16181d', shadow: 'rgba(8,10,14,.36)', headScale: 1.1, bodyScale: 1.02, lineScale: 1.12, eyeColor: '#121318', mouthColor: '#7a2130', pupilHighlight: true },
    overlayFade: 'rgba(10,14,18,ALPHA)',
  },
  noir: {
    name: 'Noir',
    caption: { fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: 800, fill: '#f2efe8', stroke: 'rgba(0,0,0,.95)', sizeFactor: 0.056 },
    character: { outline: '#111111', shadow: 'rgba(0,0,0,.4)', headScale: 1, bodyScale: 1, lineScale: 1.05, eyeColor: '#0e0e0e', mouthColor: '#5a1d28' },
    overlayFade: 'rgba(0,0,0,ALPHA)',
  },
};

export function resolveStyle(plan) {
  const raw = (plan?.style || plan?.stylePreset || 'default').toString().toLowerCase().trim();
  const key = raw.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g,'');
  const aliases = {
    rick_clips: 'rickclips', rickclips_like: 'rickclips', ricksclips: 'rickclips', ricksclips_like: 'rickclips', ricks_clips: 'rickclips',
    sci_fi_comedy: 'scifi_comedy', scifi: 'scifi_comedy', adult_animated_sci_fi_comedy: 'scifi_comedy',
    '2d_adult_animated_sci_fi_comedy': 'scifi_comedy'
  };
  let resolved = aliases[key] || key;
  if (!STYLE_PRESETS[resolved]) {
    if (key.includes('rick') || key.includes('morty') || key.includes('adult') && key.includes('sci_fi')) resolved = 'scifi_comedy';
    else if (key.includes('noir')) resolved = 'noir';
    else resolved = 'default';
  }
  return { key: resolved, ...(STYLE_PRESETS[resolved] || STYLE_PRESETS.default) };
}
