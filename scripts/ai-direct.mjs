#!/usr/bin/env node
// LLM-assisted script directing with schema validation and a deterministic fallback.
// Usage: node scripts/ai-direct.mjs <script.txt|script.json> --out examples/plan.json [--mock] [--retries 2]
import fs from 'node:fs';
import path from 'node:path';
import { parseScriptText, scriptToPlan } from '../src/script-to-plan.mjs';
import { buildTimeline } from '../src/scene-plan.mjs';
import { loadAiConfig, loadEnvFile, chatJson, requireKey } from '../src/ai-provider.mjs';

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

const SYSTEM = `You are a 2D animation director. Convert the script into a ToonForge scene plan as strict JSON.
Rules:
- Keep the plan shape: { title, style, fps, width, height, scenes: [...] }.
- Each scene: id, duration, environment { type: room|street|forest|outdoor|studio, sky?, ground?, wall? }, lighting preset, camera { from:[x,y,z], to:[x,y,z], endFrom?, endTo?, fov, shot }, characters, props, captions, optional sounds.
- Every character needs a stable id and position [x,y,z]; optional action (idle|walk|run), pose (idle|wave|point|think|celebrate|sit|reach|pickup|hold|aim|jump|land|react|fall|punch|block|throw|climb|get_up|stand|turn|look), expression, speech intervals [[start,end]], shirt/skin/hairColor.
- Use only props the renderer supports: crate, bench, streetlamp, tree, sign, table, portal, router, flask, tv, desk, fence, gun, car, door.
- 2-6 second beats, varied shot sizes (wide|medium|tight|closeup), captions inside each scene's duration.
- Represent every important action and noun from the script. Do not invent contradictory actions.
- Output JSON only, no prose.`;

const args = parseArgs(process.argv.slice(2));
if (!args.input) {
  console.log('Usage: node scripts/ai-direct.mjs <script.txt|script.json> --out examples/plan.json [--mock] [--retries 2]');
  process.exit(1);
}
const input = path.resolve(args.input);
const raw = fs.readFileSync(input, 'utf8');
const script = input.endsWith('.json') ? JSON.parse(raw) : parseScriptText(raw);
const draft = scriptToPlan(script);
const output = path.resolve(args.out ?? 'out/ai-plan.json');
fs.mkdirSync(path.dirname(output), { recursive: true });

const config = loadAiConfig({ ...loadEnvFile(), ...process.env });
if (args.mock || !config.llm.apiKey) {
  if (!args.mock) requireKey(config.llm.apiKey, 'TOONFORGE_LLM_API_KEY');
  fs.writeFileSync(output, JSON.stringify(draft, null, 2));
  console.log(`Wrote deterministic draft plan: ${output}`);
  console.log(args.mock ? 'Mock mode: no LLM call was made.' : 'No LLM key configured, so the deterministic director was used.');
  process.exit(0);
}

const retries = Math.max(0, Number(args.retries ?? 2));
let messages = [
  { role: 'system', content: SYSTEM },
  { role: 'user', content: `SCRIPT:\n${raw}\n\nDETERMINISTIC DRAFT (improve it, keep the schema):\n${JSON.stringify(draft)}` },
];
let lastError = null;
for (let attempt = 0; attempt <= retries; attempt++) {
  try {
    const plan = await chatJson(messages, { config: config.llm });
    buildTimeline(plan); // throws with actionable schema errors
    fs.writeFileSync(output, JSON.stringify(plan, null, 2));
    const duration = plan.scenes.reduce((sum, scene) => sum + Number(scene.duration), 0);
    console.log(`Wrote LLM-directed plan: ${output}`);
    console.log(`Scenes: ${plan.scenes.length}, duration: ${duration.toFixed(2)}s`);
    process.exit(0);
  } catch (error) {
    lastError = error;
    console.error(`Attempt ${attempt + 1} failed: ${error.message}`);
    messages = [...messages,
      { role: 'assistant', content: 'The previous plan was rejected.' },
      { role: 'user', content: `The plan was rejected with: ${error.message}\nReturn corrected JSON only.` }];
  }
}
console.error(`Giving up after ${retries + 1} attempts: ${lastError?.message}`);
process.exit(1);
