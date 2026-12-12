import fs from 'node:fs';
import path from 'node:path';

function mixGraph({ audio, music, soundEvents = [], planDir = process.cwd(), duration, startIndex = 0 }) {
  const dur = Number(duration).toFixed(3);
  const inputs = [];
  const filters = [];
  const labels = [];
  let idx = startIndex;
  let voiceLabel = null;
  let musicLabel = null;
  if (audio) {
    inputs.push(audio);
    filters.push(`[${idx}:a]volume=1.0,apad=pad_dur=${dur},atrim=0:${dur}[voice]`);
    voiceLabel = '[voice]';
    idx++;
  }
  if (music) {
    inputs.push(music);
    filters.push(`[${idx}:a]aloop=loop=-1:size=2e+09,volume=0.12,atrim=0:${dur}[music]`);
    musicLabel = '[music]';
    idx++;
  }
  // Duck the music under the narrator with a sidechain compressor.
  if (voiceLabel && musicLabel) {
    filters.push('[voice]asplit=2[voiceout][voicekey]');
    filters.push('[music][voicekey]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=500[musicduck]');
    labels.push('[voiceout]', '[musicduck]');
  } else {
    if (voiceLabel) labels.push(voiceLabel);
    if (musicLabel) labels.push(musicLabel);
  }
  soundEvents.forEach((event, i) => {
    const file = path.resolve(planDir, event.file);
    if (!fs.existsSync(file)) throw new Error(`Sound-effect file not found: ${file}`);
    inputs.push(file);
    const delay = Math.max(0, Math.round(Number(event.time) * 1000));
    const volume = Math.max(0, Math.min(2, Number(event.volume ?? .8)));
    filters.push(`[${idx}:a]volume=${volume},adelay=${delay}|${delay},apad=pad_dur=${dur},atrim=0:${dur}[sfx${i}]`);
    labels.push(`[sfx${i}]`);
    idx++;
  });
  if (labels.length) {
    filters.push(`${labels.join('')}amix=inputs=${labels.length}:duration=longest:dropout_transition=0,atrim=0:${dur}[aout]`);
  }
  return { inputs, filters };
}

export async function buildAudioArgs({ silentVideo, output, audio, music, soundEvents = [], planDir = process.cwd(), duration }) {
  const mix = mixGraph({ audio, music, soundEvents, planDir, duration, startIndex: 1 });
  if (!mix.inputs.length) return ['-y', '-i', silentVideo, '-c', 'copy', '-movflags', '+faststart', output];
  const args = ['-y', '-i', silentVideo];
  for (const input of mix.inputs) args.push('-i', input);
  args.push('-filter_complex', mix.filters.join(';'), '-map', '0:v:0', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', Number(duration).toFixed(3), '-movflags', '+faststart', output);
  return args;
}

/**
 * Prepare one master audio track for the whole timeline (voice + music + SFX).
 * Returns null when there is nothing to mix, so callers can keep the silent-video path.
 */
export async function buildMasterAudioArgs({ output, audio, music, soundEvents = [], planDir = process.cwd(), duration }) {
  const mix = mixGraph({ audio, music, soundEvents, planDir, duration, startIndex: 0 });
  if (!mix.inputs.length) return null;
  const args = ['-y'];
  for (const input of mix.inputs) args.push('-i', input);
  args.push('-filter_complex', mix.filters.join(';'), '-map', '[aout]', '-c:a', 'aac', '-b:a', '192k', '-t', Number(duration).toFixed(3), output);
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
