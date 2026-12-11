export function normalizeAssetPath(src) {
  if (!src) return null;
  const value = String(src).trim().replace(/\\/g, '/');
  if (!value) return null;
  if (/^(https?:|data:)/i.test(value)) return value;
  // Resolve relative to the render root (the repository root served by the static server).
  const parts = [];
  for (const part of value.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') { parts.pop(); continue; }
    parts.push(part);
  }
  return '/' + parts.join('/');
}

export function collectImageAssets(plan) {
  const paths = new Set();
  for (const scene of plan.scenes ?? []) {
    const bg = scene.environment?.background;
    if (bg) paths.add(normalizeAssetPath(bg));
    for (const character of scene.characters ?? []) {
      if (character.sprite) paths.add(normalizeAssetPath(character.sprite));
    }
    for (const prop of scene.props ?? []) {
      if (prop.sprite) paths.add(normalizeAssetPath(prop.sprite));
    }
  }
  return [...paths].filter(Boolean);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load asset: ${src} (paths are resolved from the repository root)`));
    img.src = src;
  });
}

export async function preloadImages(paths) {
  const entries = await Promise.all(paths.map(async path => [path, await loadImage(path)]));
  return new Map(entries);
}

export function drawCover(ctx, image, width, height) {
  const iw = image.naturalWidth || image.width;
  const ih = image.naturalHeight || image.height;
  if (!iw || !ih) return;
  const scale = Math.max(width / iw, height / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(image, (width - dw) / 2, (height - dh) / 2, dw, dh);
}

export function drawBillboard(ctx, image, projected, worldHeight, anchor = 'bottom') {
  if (!projected || !image) return;
  const iw = image.naturalWidth || image.width;
  const ih = image.naturalHeight || image.height;
  if (!iw || !ih) return;
  const height = Math.max(1, projected.scale * worldHeight);
  const width = height * (iw / ih);
  const x = projected.x - width / 2;
  const y = anchor === 'bottom' ? projected.y - height : projected.y - height / 2;
  ctx.drawImage(image, x, y, width, height);
}

export function imageFor(map, src) {
  if (!map || !src) return null;
  return map.get(normalizeAssetPath(src)) ?? null;
}
