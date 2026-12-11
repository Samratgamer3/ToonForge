import fs from 'node:fs';
import path from 'node:path';

export async function buildAudioArgs({ silentVideo, output, audio, music, soundEvents = [], planDir = process.cwd(), duration }) {
  const inputs = [silentVideo];
  if (audio) inputs.push(audio);
  if (music) inputs.push(music);
  for (const event of soundEvents) {
    const file = path.resolve(planDir, event.file);
    if (!fs.existsSync(file)) throw new Error(`Sound-effect file not found: ${file}`);
    inputs.push(file);
  }
  if (inputs.length === 1) return ['-y', '-i', silentVideo, '-c', 'copy', '-movflags', '+faststart', output];

  const filters = [], labels = [];
  let idx = 1;
  if (audio) {
    filters.push(`[${idx}:a]volume=1.0,apad=pad_dur=${duration.toFixed(3)},atrim=0:${duration.toFixed(3)}[voice]`);
    labels.push('[voice]'); idx++;
  }
  if (music) {
    filters.push(`[${idx}:a]aloop=loop=-1:size=2e+09,volume=0.18,atrim=0:${duration.toFixed(3)}[music]`);
    labels.push('[music]'); idx++;
  }
  soundEvents.forEach((event, i) => {
    const delay = Math.max(0, Math.round(Number(event.time) * 1000));
    const volume = Math.max(0, Math.min(2, Number(event.volume ?? .8)));
    filters.push(`[${idx}:a]volume=${volume},adelay=${delay}|${delay},apad=pad_dur=${duration.toFixed(3)},atrim=0:${duration.toFixed(3)}[sfx${i}]`);
    labels.push(`[sfx${i}]`); idx++;
  });
  filters.push(`${labels.join('')}amix=inputs=${labels.length}:duration=longest:dropout_transition=0,atrim=0:${duration.toFixed(3)}[aout]`);
  const args = ['-y', '-i', silentVideo];
  for (const input of inputs.slice(1)) args.push('-i', input);
  args.push('-filter_complex', filters.join(';'), '-map', '0:v:0', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', duration.toFixed(3), '-movflags', '+faststart', output);
  return args;
}

export function collectSoundEvents(plan) {
  const events = [];
  let offset = 0;
  for (const scene of plan.scenes ?? []) {
    for (const event of scene.sounds ?? []) events.push({ ...event, time: offset + Number(event.time ?? 0) });
    offset += Number(scene.duration);
  }
  return events;
}
