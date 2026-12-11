#!/usr/bin/env node
// Download external assets listed in a manifest into the repository.
// Usage: node scripts/fetch-assets.mjs [manifest.json] [--force]
// Manifest shape: { "files": [ { "url": "https://...", "path": "assets/backdrops/x.png" } ] }
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const force = args.includes('--force');
const input = args.find(arg => !arg.startsWith('--')) ?? 'assets/manifest.json';

if (!fs.existsSync(input)) {
  console.log(`No asset manifest at ${input}; nothing to fetch.`);
  process.exit(0);
}

const manifest = JSON.parse(fs.readFileSync(input, 'utf8'));
const files = Array.isArray(manifest) ? manifest : manifest.files ?? [];
let fetched = 0, skipped = 0;

for (const entry of files) {
  const url = typeof entry === 'string' ? entry : entry.url;
  const target = typeof entry === 'string'
    ? path.join('assets/downloads', path.basename(new URL(url).pathname))
    : entry.path;
  if (!url || !target) throw new Error(`Manifest entry needs url and path: ${JSON.stringify(entry)}`);
  if (/^https?:\/\//i.test(target)) throw new Error(`Manifest path must be a local repository path: ${target}`);
  if (fs.existsSync(target) && !force) { skipped++; continue; }
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok) throw new Error(`Failed to download ${url}: HTTP ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length) throw new Error(`Downloaded an empty file: ${url}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, buffer);
  console.log(`${target} <- ${url} (${(buffer.length / 1024).toFixed(1)} KB)`);
  fetched++;
}

console.log(`Fetched ${fetched}, skipped ${skipped} existing asset(s).`);
