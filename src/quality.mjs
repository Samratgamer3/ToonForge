const words = value => String(value ?? '').trim().split(/\s+/).filter(Boolean).length;
const distance3 = (a, b) => Math.hypot(
  Number(a?.[0] ?? 0) - Number(b?.[0] ?? 0),
  Number(a?.[1] ?? 0) - Number(b?.[1] ?? 0),
  Number(a?.[2] ?? 0) - Number(b?.[2] ?? 0),
);
const round = value => Math.round(value * 10) / 10;

/**
 * Static preflight for visual/storytelling issues that schema validation cannot catch.
 * Findings are advisory: the report never mutates the scene plan.
 */
export function inspectPlanQuality(plan = {}) {
  const scenes = Array.isArray(plan.scenes) ? plan.scenes : [];
  const findings = [];
  const add = (level, code, sceneIndex, message, fix) => findings.push({
    level, code, scene: sceneIndex + 1, sceneId: scenes[sceneIndex]?.id ?? `scene-${sceneIndex + 1}`, message, fix,
  });

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i] ?? {};
    const duration = Number(scene.duration ?? 0);
    const characters = Array.isArray(scene.characters) ? scene.characters : [];
    const captions = Array.isArray(scene.captions) ? scene.captions : [];
    const props = Array.isArray(scene.props) ? scene.props : [];
    const camera = scene.camera ?? {};
    const shot = String(camera.shot ?? camera.angle ?? '').toLowerCase();

    if (duration > 8) add('warning', 'long-shot', i,
      `Scene lasts ${round(duration)}s, which may feel visually static in a short-form video.`,
      'Split the beat or add a meaningful camera move, character action, or cutaway.');
    if (!scene.camera) add('warning', 'missing-camera', i,
      'No camera is defined; the renderer will use its default framing.',
      'Add a camera preset or generate the scene through the script director.');
    else if (!camera.endFrom && !camera.endTo && !camera.orbit && !camera.shake && !camera.move && duration > 3.5) {
      add('info', 'static-camera', i,
        'The shot has no authored camera move.',
        'Consider a gentle push-in, pan, orbit, or a deliberate locked-off shot for contrast.');
    }

    if (!scene.environment?.background && !props.length && characters.length && scene.environment?.type !== 'forest') {
      add('info', 'sparse-set', i,
        'The scene has no explicit props or image backdrop.',
        'Add one or two story-relevant objects to give the characters something to interact with.');
    }
    if (characters.length > 1 && /close.?up|tight/.test(shot)) {
      add('warning', 'crowded-closeup', i,
        `A ${shot} shot contains ${characters.length} characters and may crop the cast.`,
        'Use a medium/two-shot, or isolate the speaking character in a separate reaction shot.');
    }
    if (characters.length > 1) {
      for (let a = 0; a < characters.length; a++) {
        for (let b = a + 1; b < characters.length; b++) {
          if (distance3(characters[a].position, characters[b].position) < 0.55) {
            add('warning', 'character-overlap', i,
              `Characters "${characters[a].id}" and "${characters[b].id}" start very close together.`,
              'Spread their starting positions or use a deliberate group composition.');
          }
        }
      }
    }
    for (const character of characters) {
      if (character.endPosition && (!character.action || character.action === 'idle')) {
        add('info', 'moving-idle-character', i,
          `Character "${character.id}" has an end position but an idle action.`,
          'Set action to walk/run, or add an explicit choreography animation cue.');
      }
      if (Number(character.worldHeight) > 0 && (Number(character.worldHeight) < 0.45 || Number(character.worldHeight) > 3.2)) {
        add('warning', 'unusual-character-scale', i,
          `Character "${character.id}" has unusual worldHeight ${character.worldHeight}.`,
          'Check the scale against nearby props and the selected camera distance.');
      }
    }

    const sortedCaptions = [...captions].sort((a, b) => Number(a.start) - Number(b.start));
    for (let c = 0; c < sortedCaptions.length; c++) {
      const caption = sortedCaptions[c];
      const start = Number(caption.start ?? 0), end = Number(caption.end ?? 0);
      const count = words(caption.text);
      if (end - start > 3.8 && count > 7) add('warning', 'dense-caption', i,
        `Caption has ${count} words over ${round(end - start)}s.`,
        'Split it into shorter phrases or use word-level timing for karaoke-style captions.');
      if (c > 0 && Number(sortedCaptions[c - 1].end) > start + 0.02) add('warning', 'caption-overlap', i,
        'Two captions overlap in time; both may compete for the same screen space.',
        'Adjust the intervals so only one caption is active at a time.');
    }

    if (i > 0) {
      const previous = scenes[i - 1] ?? {};
      const previousShot = String(previous.camera?.shot ?? previous.camera?.angle ?? '').toLowerCase();
      if (shot && previousShot && shot === previousShot) add('info', 'repeated-shot', i,
        `This scene repeats the previous "${shot}" camera framing.`,
        'Vary shot scale or angle, unless the repeated framing is an intentional continuity choice.');
      if (scene.environment?.type && scene.environment.type === previous.environment?.type &&
          !scene.environment?.background && !previous.environment?.background && i > 1 &&
          scenes[i - 2]?.environment?.type === scene.environment.type) {
        add('info', 'repeated-environment', i,
          `Three consecutive scenes use the "${scene.environment.type}" environment preset.`,
          'Change location, lighting, set dressing, or camera direction to make the sequence feel less repetitive.');
      }
    }
  }

  const weights = { error: 18, warning: 7, info: 2 };
  const deductions = findings.reduce((sum, finding) => sum + weights[finding.level], 0);
  const score = Math.max(0, 100 - deductions);
  return {
    score,
    grade: score >= 90 ? 'excellent' : score >= 75 ? 'good' : score >= 55 ? 'needs-work' : 'weak',
    sceneCount: scenes.length,
    findingCount: findings.length,
    findings,
  };
}
