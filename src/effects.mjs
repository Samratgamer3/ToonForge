// Deterministic scene effects drawn over the character/caption layer.
// Effects are plain data in the plan: { type, at, duration, intensity }.

export const EFFECT_TYPES = new Set(['flash', 'impact', 'muzzle', 'police_lights', 'glitch', 'grain', 'comic', 'speedlines']);

const hash = value => {
  const x = Math.sin(value * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

export function inferEffects(visual = '') {
  const v = String(visual).toLowerCase();
  const effects = [];
  const push = (type, extra = {}) => {
    if (!effects.some(effect => effect.type === type)) effects.push({ type, at: 0.2, duration: 1, intensity: 1, ...extra });
  };
  if (/explosion|explode|blast|gunshot|fires|fired back|boom|bass drop|drum hit|impact/.test(v)) { push('impact', { at: 0.3, duration: 0.5, intensity: 1.1 }); push('comic', { at: 0.3, duration: 0.55, text: 'BANG!' }); }
  if (/surprise|suddenly|shock|alert|stops? dead/.test(v)) push('comic', { at: 0.25, duration: 0.5, text: '!' });
  if (/police|siren|patrol lights|red and blue/.test(v)) push('police_lights', { at: 0, duration: 999, intensity: 1 });
  if (/muzzle|flash|lightning|camera flash/.test(v)) push('muzzle', { at: 0.45, duration: 0.35 });
  if (/glitch|static|signal|bodycam/.test(v)) push('glitch', { at: 0.2, duration: 1.2, intensity: 0.8 });
  if (/rain|storm|gritty|grain|dark atmosphere/.test(v)) push('grain', { at: 0, duration: 999, intensity: 0.8 });
  if (/sprint|running|fast|rush|dash|speed|chase/.test(v)) push('speedlines', { at: 0, duration: 999, intensity: 0.7 });
  if (/freeze[- ]frame|snap back|whip/.test(v)) push('flash', { at: 0.1, duration: 0.25, intensity: 0.6 });
  return effects.slice(0, 3);
}

export function normalizeEffects(effects = []) {
  return (Array.isArray(effects) ? effects : [])
    .filter(effect => effect && EFFECT_TYPES.has(String(effect.type)))
    .map(effect => ({
      type: String(effect.type),
      at: Math.max(0, Number(effect.at ?? 0)),
      duration: Math.max(0.05, Number(effect.duration ?? 0.5)),
      intensity: Math.max(0, Math.min(2, Number(effect.intensity ?? 1))),
      ...(effect.text != null ? { text: String(effect.text) } : {}),
    }));
}

export function drawEffects2D(ctx, width, height, effects = [], localTime = 0) {
  for (const effect of normalizeEffects(effects)) {
    const t = localTime - effect.at;
    if (t < 0 || t > effect.duration) continue;
    const progress = t / effect.duration;
    const intensity = effect.intensity;

    if (effect.type === 'flash' || effect.type === 'impact' || effect.type === 'muzzle') {
      const alpha = Math.pow(1 - progress, 2) * (effect.type === 'impact' ? 0.75 : 0.9) * intensity;
      const color = effect.type === 'muzzle' ? '255,235,170' : '255,250,240';
      ctx.fillStyle = `rgba(${color},${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    } else if (effect.type === 'police_lights') {
      const phase = Math.sin(localTime * 9);
      for (const [side, alpha, color] of [[0.15, phase > 0 ? phase : 0, '255,40,40'], [0.85, phase < 0 ? -phase : 0, '40,90,255']]) {
        if (alpha < 0.01) continue;
        const gradient = ctx.createRadialGradient(width * side, height * 0.4, 0, width * side, height * 0.4, width * 0.9);
        gradient.addColorStop(0, `rgba(${color},${(alpha * 0.32 * intensity).toFixed(3)})`);
        gradient.addColorStop(1, `rgba(${color},0)`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
      }
    } else if (effect.type === 'glitch') {
      for (let i = 0; i < 6; i++) {
        const y = Math.floor((Math.sin(localTime * 37 + i * 13.7) * 0.5 + 0.5) * height);
        const h = Math.floor(6 + (Math.sin(localTime * 23 + i * 7.1) * 0.5 + 0.5) * 22);
        const dx = Math.sin(localTime * 51 + i * 3.3) * 18;
        ctx.fillStyle = i % 2 ? `rgba(120,220,255,${(0.18 * intensity).toFixed(3)})` : `rgba(255,80,180,${(0.14 * intensity).toFixed(3)})`;
        ctx.fillRect(dx, y, width, h);
      }
    } else if (effect.type === 'grain') {
      for (let i = 0; i < 180; i++) {
        const x = hash(i * 1.13 + localTime * 7.7) * width;
        const y = hash(i * 2.71 + localTime * 9.3) * height;
        ctx.fillStyle = `rgba(255,255,255,${(0.04 + hash(i + localTime) * 0.08 * intensity).toFixed(3)})`;
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    } else if (effect.type === 'comic') {
      const pop = Math.sin(Math.min(1, progress) * Math.PI);
      const radius = 46 * (0.6 + pop * 0.6) * intensity;
      ctx.save();
      ctx.translate(width * 0.68, height * 0.38);
      ctx.rotate(-0.12);
      ctx.fillStyle = 'rgba(255,225,80,.95)';
      ctx.strokeStyle = '#1a1412';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const angle = i / 16 * Math.PI * 2;
        const r = radius * (i % 2 ? 0.72 : 1);
        ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1a1412';
      ctx.font = `900 ${Math.round(radius * 0.42)}px Impact, "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(effect.text || 'BANG!', 0, 2);
      ctx.restore();
    } else if (effect.type === 'speedlines') {
      ctx.save();
      ctx.strokeStyle = `rgba(255,255,255,${(0.25 * intensity).toFixed(2)})`;
      ctx.lineWidth = 2;
      const cx = width / 2, cy = height * 0.45;
      for (let i = 0; i < 28; i++) {
        const angle = hash(i * 3.1 + localTime * 5.0) * Math.PI * 2;
        const inner = Math.min(width, height) * (0.35 + hash(i * 1.7) * 0.2);
        const outer = inner + Math.min(width, height) * (0.1 + hash(i * 2.3 + localTime) * 0.25);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
