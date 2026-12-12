#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectPlanQuality } from '../src/quality.mjs';
import { validateScenePlan } from '../src/scene-plan.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const json = args.includes('--json');
const minScoreArg = args.findIndex(value => value === '--min-score');
const minScore = minScoreArg >= 0 ? Number(args[minScoreArg + 1]) : null;
const input = args.find(value => !value.startsWith('--') && !(minScoreArg >= 0 && value === args[minScoreArg + 1]));
if (!input || args.includes('--help')) {
  console.log('Usage: node scripts/quality-check.mjs <plan.json> [--json] [--min-score N]');
  process.exit(input ? 0 : 1);
}
const file = path.resolve(input);
let plan;
try { plan = JSON.parse(fs.readFileSync(file, 'utf8')); }
catch (error) { console.error(`Cannot read plan ${file}: ${error.message}`); process.exit(1); }
const errors = validateScenePlan(plan);
if (errors.length) {
  if (json) console.log(JSON.stringify({ valid: false, errors }, null, 2));
  else console.error(`Plan is invalid:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
const report = { valid: true, file, ...inspectPlanQuality(plan) };
if (json) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`Quality: ${report.score}/100 (${report.grade}) — ${report.sceneCount} scenes`);
  if (!report.findings.length) console.log('No quality issues found.');
  for (const finding of report.findings) {
    console.log(`[${finding.level.toUpperCase()}] Scene ${finding.scene} (${finding.sceneId}) — ${finding.message}`);
    console.log(`  Fix: ${finding.fix}`);
  }
}
if (Number.isFinite(minScore) && report.score < minScore) process.exit(2);
