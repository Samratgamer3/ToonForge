#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { scriptToPlan, parseScriptText } from './script-to-plan.mjs';

const args = process.argv.slice(2);
if (!args[0] || args.includes('--help')) {
  console.log('Usage: node src/script-to-plan-cli.mjs <script.json|script.txt> --out out/plan.json');
  process.exit(args[0] ? 0 : 1);
}
const input = path.resolve(args[0]);
const outIdx = args.indexOf('--out');
const out = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : path.resolve('out/generated-plan.json');
const raw = fs.readFileSync(input, 'utf8');
let script;
if (input.endsWith('.json')) script = JSON.parse(raw);
else script = parseScriptText(raw);
const plan = scriptToPlan(script);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`Wrote scene plan: ${out}`);
console.log(`Scenes: ${plan.scenes.length}, duration: ${plan.scenes.reduce((s,c)=>s+Number(c.duration),0)}s, style: ${plan.style}`);
