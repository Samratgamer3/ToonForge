#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(root, 'src/vendor/openbone-three.bundle.js');
await build({
  entryPoints: [path.join(root, 'src/openbone-entry.mjs')],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['chrome110'],
  external: ['three'],
  minify: true,
  legalComments: 'eof',
});
console.log(`OpenBone Three.js runtime bundled: ${path.relative(root, outfile)}`);
