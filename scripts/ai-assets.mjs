#!/usr/bin/env node
// Build an asset manifest for a plan and generate/fixture the required 2D assets.
// Usage: node scripts/ai-assets.mjs <plan.json> --out assets/generated [--mock]
import fs from 'node:fs';
import path from 'node:path';
import { loadAiConfig, loadEnvFile, generateImage, requireKey } from '../src/ai-provider.mjs';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { if (!out.input) out.input = arg; continue; }
    const key = arg.slice(2);
    if (key === 'mock') { out[key] = true; continue; }
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error(`Missing value for --${key}`);
    out[key] = argv[++i];
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (!args.input) {
  console.log('Usage: node scripts/ai-assets.mjs <plan.json> --out assets/generated [--mock]');
  process.exit(1);
}
const plan = JSON.parse(fs.readFileSync(path.resolve(args.input), 'utf8'));
const outDir = path.resolve(args.out ?? 'assets/generated');
fs.mkdirSync(outDir, { recursive: true });

const entries = [];
const seen = new Set();
const add = (id, kind, prompt) => {
  if (seen.has(id)) return;
  seen.add(id);
  entries.push({ id, kind, prompt, file: `${id}.png`, anchor: [0.5, 1], bounds: { width: 1024, height: 1024 } });
};
plan.scenes.forEach((scene, index) => {
  const env = scene.environment ?? {};
  add(`bg-${String(index + 1).padStart(2, '0')}-${env.type ?? 'room'}`, 'background',
    `2D cartoon background, ${env.type ?? 'room'} interior, flat cel colours, bold outlines, ${scene.lighting ?? 'day'} lighting, no characters, no text`);
  const props = [...new Set((scene.props ?? []).map(prop => prop.type).filter(Boolean))];
  for (const type of props) add(`prop-${type}`, 'prop', `2D cartoon prop: ${type}, transparent background, flat cel colours, bold outline, centred`);
});

const config = loadAiConfig({ ...loadEnvFile(), ...process.env });
const mock = args.mock || !config.image.apiKey;
if (!mock) requireKey(config.image.apiKey, 'TOONFORGE_IMAGE_API_KEY');

const manifest = { provider: mock ? 'mock' : config.image.model, style: 'rickclips-2d', assets: [] };
for (const entry of entries) {
  const file = path.join(outDir, entry.file);
  if (mock) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="${entry.kind === 'background' ? '#7da0b8' : 'none'}"/><text x="512" y="512" font-family="sans-serif" font-size="42" text-anchor="middle" fill="#1a1412">${entry.id}</text></svg>`;
    fs.writeFileSync(file.replace(/\.png$/, '.svg'), svg);
    manifest.assets.push({ ...entry, file: entry.file.replace(/\.png$/, '.svg'), mock: true });
  } else {
    const buffer = await generateImage(entry.prompt, { config: config.image });
    fs.writeFileSync(file, buffer);
    manifest.assets.push(entry);
  }
}
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Wrote ${manifest.assets.length} asset(s) to ${outDir} (${mock ? 'mock fixtures' : config.image.model})`);
