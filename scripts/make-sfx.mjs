#!/usr/bin/env node
// Regenerate the bundled sound-effect catalog (assets/sfx/*.wav).
// Usage: node scripts/make-sfx.mjs [--out assets/sfx]
import fs from 'node:fs';
import path from 'node:path';
import { SOUND_NAMES, renderSound } from '../src/sfx.mjs';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const out = path.resolve(outIndex >= 0 ? args[outIndex + 1] : 'assets/sfx');
fs.mkdirSync(out, { recursive: true });

for (const name of SOUND_NAMES) {
  const buffer = renderSound(name);
  fs.writeFileSync(path.join(out, `${name}.wav`), buffer);
  console.log(`${name}.wav  ${(buffer.length / 1024).toFixed(1)} KB`);
}
console.log(`\nWrote ${SOUND_NAMES.length} effects to ${out}`);
