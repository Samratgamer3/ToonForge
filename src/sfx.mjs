// Deterministic sound-effect synthesis. No samples, no downloads: every effect is
// generated from oscillators, seeded noise, and envelopes, then encoded as 16-bit WAV.

const SAMPLE_RATE = 44100;
const TAU = Math.PI * 2;

function seededRandom(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function synth(duration, fn, sampleRate = SAMPLE_RATE) {
  const length = Math.max(1, Math.floor(duration * sampleRate));
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = fn(i / sampleRate, i, length);
  return out;
}

function normalize(samples, peak = 0.8) {
  let max = 0;
  for (const sample of samples) max = Math.max(max, Math.abs(sample));
  if (max < 1e-6) return samples;
  const gain = peak / max;
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return samples;
}

function fadeEdges(samples, seconds = 0.008) {
  const edge = Math.min(Math.floor(samples.length / 2), Math.floor(seconds * SAMPLE_RATE));
  for (let i = 0; i < edge; i++) {
    samples[i] *= i / edge;
    samples[samples.length - 1 - i] *= i / edge;
  }
  return samples;
}

const EFFECTS = {
  pop: () => synth(0.22, t => {
    const frequency = 180 + 520 * Math.exp(-t * 10);
    return Math.sin(TAU * frequency * t) * Math.exp(-t * 22);
  }),

  beep: () => synth(0.16, t => Math.sign(Math.sin(TAU * 880 * t)) * 0.35 * Math.exp(-t * 12)),

  click: () => {
    const random = seededRandom(5);
    return synth(0.05, t => (random() * 2 - 1) * Math.exp(-t * 90));
  },

  zap: () => {
    const random = seededRandom(7);
    let phase = 0, lowpass = 0;
    return synth(0.4, t => {
      const frequency = 140 + 1400 * Math.exp(-t * 6);
      phase += TAU * frequency / SAMPLE_RATE;
      const noise = random() * 2 - 1;
      lowpass += (noise - lowpass) * 0.3;
      return (Math.sin(phase) * 0.5 + lowpass * 0.5) * Math.exp(-t * 7);
    });
  },

  whoosh: () => {
    const random = seededRandom(11);
    let lowpass = 0;
    return synth(0.65, t => {
      const progress = Math.min(1, t / 0.65);
      const noise = random() * 2 - 1;
      lowpass += (noise - lowpass) * (0.02 + 0.25 * Math.sin(Math.PI * progress));
      return lowpass * Math.sin(Math.PI * progress);
    });
  },

  boom: () => {
    const random = seededRandom(3);
    let phase = 0;
    return synth(0.9, t => {
      const frequency = 35 + 90 * Math.exp(-t * 3);
      phase += TAU * frequency / SAMPLE_RATE;
      const noise = (random() * 2 - 1) * Math.exp(-t * 18);
      return Math.sin(phase) * Math.exp(-t * 4) * 0.9 + noise * 0.4;
    });
  },

  portal: () => {
    const random = seededRandom(9);
    let p1 = 0, p2 = 0;
    return synth(1.4, t => {
      const frequency = 200 + 140 * Math.sin(TAU * 2.5 * t) + 40 * Math.sin(TAU * 0.7 * t);
      p1 += TAU * frequency / SAMPLE_RATE;
      p2 += TAU * frequency * 1.5 / SAMPLE_RATE;
      const shimmer = (random() * 2 - 1) * 0.08;
      const envelope = Math.min(1, t / 0.15) * Math.pow(1 - t / 1.4, 1.5);
      return (Math.sin(p1) * 0.4 + Math.sin(p2) * 0.15 + shimmer) * envelope;
    });
  },

  sparkle: () => {
    const notes = [880, 1174, 1568, 2093];
    return synth(0.8, t => {
      const index = Math.min(3, Math.floor(t / 0.2));
      const local = t - index * 0.2;
      return Math.sin(TAU * notes[index] * t) * Math.exp(-local * 8) * 0.3;
    });
  },

  error: () => synth(0.5, t => {
    const frequency = t < 0.22 ? 220 : 165;
    return Math.sign(Math.sin(TAU * frequency * t)) * 0.3 * Math.exp(-((t % 0.22)) * 10);
  }),

  success: () => {
    const notes = [523, 659, 784, 1047];
    return synth(0.7, t => {
      const index = Math.min(3, Math.floor(t / 0.15));
      return Math.sin(TAU * notes[index] * t) * Math.exp(-(t - index * 0.15) * 6) * 0.35;
    });
  },

  static: () => {
    const random = seededRandom(13);
    return synth(0.55, t => (random() * 2 - 1) * 0.25 * (1 - t / 0.55));
  },

  riser: () => {
    const random = seededRandom(17);
    let phase = 0, lowpass = 0;
    return synth(1.0, t => {
      const frequency = 120 + t * t * 900;
      phase += TAU * frequency / SAMPLE_RATE;
      const noise = random() * 2 - 1;
      lowpass += (noise - lowpass) * (0.05 + t * 0.2);
      const envelope = Math.pow(t, 1.5);
      return (Math.sin(phase) * 0.25 + lowpass * 0.35) * envelope;
    });
  },

  impact: () => {
    const random = seededRandom(21);
    let phase = 0;
    return synth(0.7, t => {
      const frequency = 45 + 120 * Math.exp(-t * 5);
      phase += TAU * frequency / SAMPLE_RATE;
      const noise = (random() * 2 - 1) * Math.exp(-t * 30);
      return Math.sin(phase) * Math.exp(-t * 6) + noise * 0.5;
    });
  },

  heartbeat: () => synth(0.9, t => {
    const beat = (offset, amp) => {
      const local = t - offset;
      return local >= 0 && local < 0.3 ? Math.sin(TAU * (70 - local * 80) * local) * Math.exp(-local * 18) * amp : 0;
    };
    return beat(0, 1) + beat(0.32, 0.6);
  }),

  siren: () => {
    let phase = 0;
    return synth(1.6, t => {
      const frequency = 620 + 260 * Math.sin(TAU * 1.1 * t);
      phase += TAU * frequency / SAMPLE_RATE;
      return Math.sin(phase) * 0.35 * Math.min(1, t / 0.1) * (1 - t / 1.6);
    });
  },

  footsteps: () => {
    const random = seededRandom(23);
    return synth(1.2, t => {
      const local = t - Math.floor(t / 0.3) * 0.3;
      return local < 0.12 ? (random() * 2 - 1) * Math.exp(-local * 40) * 0.5 : 0;
    });
  },

  gunshot_muffled: () => {
    const random = seededRandom(29);
    let phase = 0, lowpass = 0;
    return synth(0.6, t => {
      const frequency = 40 + 100 * Math.exp(-t * 8);
      phase += TAU * frequency / SAMPLE_RATE;
      lowpass += ((random() * 2 - 1) - lowpass) * 0.08;
      return (Math.sin(phase) * 0.8 + lowpass * 0.6) * Math.exp(-t * 7);
    });
  },

  radio_chatter: () => {
    const random = seededRandom(31);
    let lowpass = 0;
    return synth(1.1, t => {
      const gate = Math.sin(TAU * 6 * t) > 0 ? 1 : 0.15;
      lowpass += ((random() * 2 - 1) - lowpass) * 0.25;
      return lowpass * gate * 0.55 * (1 - t / 1.1);
    });
  },

  synth_drone: () => {
    let p1 = 0, p2 = 0;
    return synth(2.4, t => {
      p1 += TAU * 55 / SAMPLE_RATE;
      p2 += TAU * 82.5 / SAMPLE_RATE;
      const envelope = Math.min(1, t / 0.4) * Math.min(1, (2.4 - t) / 0.5);
      return (Math.sin(p1) * 0.3 + Math.sin(p2) * 0.18 + Math.sin(p1 * 2) * 0.05) * envelope;
    });
  },
};

export const SOUND_NAMES = Object.keys(EFFECTS);

/** Render one named effect to mono float samples. */
export function renderSamples(name, { fade = true } = {}) {
  const effect = EFFECTS[name];
  if (!effect) throw new Error(`Unknown sound effect "${name}". Available: ${SOUND_NAMES.join(', ')}`);
  const samples = normalize(effect());
  return fade ? fadeEdges(samples) : samples;
}

/** Encode mono float samples as a 16-bit PCM WAV buffer. */
export function encodeWav(samples, sampleRate = SAMPLE_RATE) {
  const buffer = Buffer.alloc(44 + samples.length * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + samples.length * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return buffer;
}

/** Render one named effect to a WAV buffer. */
export function renderSound(name) {
  return encodeWav(renderSamples(name));
}

// Script keywords -> sound cues. Time is scene-relative seconds.
const SOUND_RULES = [
  { pattern: /portal|wormhole|rift|gateway/i, cues: [{ name: 'portal', time: 0.2, volume: 0.7 }] },
  { pattern: /spark|electric|zap|lightning|shock/i, cues: [{ name: 'zap', time: 0.9, volume: 0.7 }] },
  { pattern: /explosion|explode|blast|crash|slam|smash/i, cues: [{ name: 'boom', time: 0.8, volume: 0.9 }] },
  { pattern: /router|wifi|wi-fi|modem|signal|glitch/i, cues: [{ name: 'beep', time: 0.6, volume: 0.6 }, { name: 'error', time: 1.5, volume: 0.5 }] },
  { pattern: /tv\b|television|static|screen/i, cues: [{ name: 'static', time: 0.5, volume: 0.5 }] },
  { pattern: /whoosh|zoom|speed|rush|dash|run/i, cues: [{ name: 'whoosh', time: 0.3, volume: 0.6 }] },
  { pattern: /magic|magical|shimmer|glow|sparkle|fairy/i, cues: [{ name: 'sparkle', time: 1.0, volume: 0.5 }] },
  { pattern: /computer|console|typing|keyboard|hack/i, cues: [{ name: 'click', time: 0.4, volume: 0.7 }, { name: 'click', time: 0.65, volume: 0.6 }] },
  { pattern: /alarm|danger|warning|siren|tense/i, cues: [{ name: 'riser', time: 0.4, volume: 0.6 }] },
  { pattern: /success|works|worked|fixed|victory|hooray/i, cues: [{ name: 'success', time: 1.2, volume: 0.6 }] },
  { pattern: /error|broken|fail|malfunction/i, cues: [{ name: 'error', time: 0.5, volume: 0.6 }] },
  { pattern: /alien|creature|monster|growl/i, cues: [{ name: 'riser', time: 0.8, volume: 0.5 }] },
  { pattern: /door|open|enter/i, cues: [{ name: 'whoosh', time: 0.6, volume: 0.4 }] },
  { pattern: /funny|joke|laugh|comedy/i, cues: [{ name: 'pop', time: 0.9, volume: 0.5 }] },
];

/**
 * Infer sound cues from visual/dialogue text.
 * `base` is the path prefix used in the plan's sound entries (relative to the plan file).
 */
export function inferSounds(visual = '', dialogue = '', base = '../assets/sfx', limit = 4) {
  const text = `${visual} ${dialogue}`;
  const cues = [];
  for (const rule of SOUND_RULES) {
    if (!rule.pattern.test(text)) continue;
    for (const cue of rule.cues) cues.push({ ...cue });
  }
  cues.sort((a, b) => a.time - b.time);
  return cues.slice(0, limit).map(cue => ({
    time: cue.time,
    file: `${base.replace(/\/+$/, '')}/${cue.name}.wav`,
    volume: cue.volume,
  }));
}
