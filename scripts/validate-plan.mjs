#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { validateScenePlan, buildTimeline } from '../src/scene-plan.mjs';
import { resolveStyle } from '../src/styles.mjs';
import { normalizeAssetPath } from '../src/asset-loader.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const json = args.includes('--json');
const input = args.find(arg => !arg.startsWith('--'));

if (!input || args.includes('--help')) {
  console.log('Usage: node scripts/validate-plan.mjs <plan.json> [--json]');
  process.exit(input ? 0 : 1);
}

const file = path.resolve(input);
let plan;
try {
  plan = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (error) {
  console.error(`Cannot read plan ${file}: ${error.message}`);
  process.exit(1);
}

const errors = validateScenePlan(plan);
const warnings = [];

function checkAsset(label, value) {
  if (!value) return;
  if (/^https?:\/\//i.test(value) || String(value).startsWith('data:')) return;
  const normalized = normalizeAssetPath(value);
  const local = path.join(root, normalized);
  if (!fs.existsSync(local)) warnings.push(`${label}: asset not found on disk: ${value}`);
}

const rawStyle = plan.style ?? plan.stylePreset;
if (rawStyle && resolveStyle(plan).key === 'default' && String(rawStyle).toLowerCase().trim() !== 'default') {
  warnings.push(`style "${rawStyle}" does not match a preset; resolving to default`);
}

for (const [index, scene] of (plan.scenes ?? []).entries()) {
  const label = `scenes[${index}]`;
  checkAsset(`${label}.environment.background`, scene.environment?.background);
  const camera = scene.camera;
  if (camera) {
    for (const key of ['from', 'to', 'endFrom', 'endTo']) {
      const value = camera[key];
      if (value != null && (!Array.isArray(value) || value.length !== 3 || value.some(n => !Number.isFinite(Number(n))))) {
        warnings.push(`${label}.camera.${key} should be [x,y,z] numbers`);
      }
    }
  }
  for (const [cIndex, character] of (scene.characters ?? []).entries()) {
    checkAsset(`${label}.characters[${cIndex}].sprite`, character.sprite);
    if (character.accessory && !['none', 'glasses', 'antenna', 'headphones', 'beard', 'hat', 'cap'].includes(character.accessory)) {
      warnings.push(`${label}.characters[${cIndex}].accessory "${character.accessory}" is not drawn; using none`);
    }
    if (character.pose && !['idle', 'walk', 'run', 'wave', 'point', 'think', 'celebrate', 'sit', 'reach', 'pickup', 'hold', 'aim', 'jump', 'land', 'react', 'fall', 'punch', 'block', 'throw', 'climb', 'get_up', 'stand', 'turn', 'look'].includes(character.pose)) {
      warnings.push(`${label}.characters[${cIndex}].pose "${character.pose}" is not a known pose; using idle`);
    }
  }
  for (const [pIndex, prop] of (scene.props ?? []).entries()) {
    checkAsset(`${label}.props[${pIndex}].sprite`, prop.sprite);
    if (!prop.type) warnings.push(`${label}.props[${pIndex}] has no type; drawing a generic box`);
  }
}

const report = {
  file,
  valid: errors.length === 0,
  scenes: plan.scenes?.length ?? 0,
  duration: errors.length ? null : buildTimeline(plan).duration,
  style: plan.style ?? 'default',
  errors,
  warnings,
};

if (json) {
  console.log(JSON.stringify(report, null, 2));
} else if (errors.length) {
  console.error(`Invalid plan: ${file}`);
  for (const error of errors) console.error(`  error: ${error}`);
  for (const warning of warnings) console.error(`  warn:  ${warning}`);
} else {
  console.log(`OK ${file}`);
  console.log(`  scenes: ${report.scenes}, duration: ${report.duration.toFixed(2)}s, style: ${report.style}`);
  for (const warning of warnings) console.log(`  warn: ${warning}`);
}

process.exit(errors.length ? 1 : 0);
