import { directScript } from './director.mjs';

/**
 * Convert a script JSON object into a render scene plan.
 * The deterministic director fills in characters, sets, props, blocking, shot choice,
 * and acting when the script does not specify them. Explicit fields always win.
 */
export function scriptToPlan(script, options = {}) {
  return directScript(script, options);
}

const SCENE_KEYS = /^(style|title|visual|visual prompt|action|shot|camera|renderer|dialogue|characters?|cast|background|setting|sprite|character sprite|sfx|sound|music|text|transition|duration)\s*:/i;

function parseTiming(text) {
  const match = text.match(/(\d+):(\d+)\s*(?:-|–|—|to)\s*(\d+):(\d+)/i);
  if (!match) return null;
  const start = Number(match[1]) * 60 + Number(match[2]);
  const end = Number(match[3]) * 60 + Number(match[4]);
  return { start, end, duration: Math.max(1, end - start) };
}

function parseCastLine(line) {
  const body = line.replace(/^(characters?|cast)\s*:\s*/i, '');
  return body.split(/[;,]/).map(part => part.trim()).filter(Boolean).map(entry => {
    const parenthetical = entry.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    if (parenthetical) {
      const name = parenthetical[1].trim();
      const role = parenthetical[2].trim();
      return { name, role, description: `${name} ${role}` };
    }
    const dashed = entry.match(/^(.+?)\s+-\s+(.+)$/);
    if (dashed) return { name: dashed[1].trim(), role: dashed[2].trim(), description: entry };
    return { name: entry, description: entry };
  });
}

/**
 * Starter parser for a readable screenplay format:
 *   SCENE 1 (0:00 - 0:05)
 *   Visual Prompt: ...
 *   Characters: Rick (scientist), Morty (teen)
 *   Background: assets/backdrops/garage.svg
 *   Sprite: portal = assets/sprites/portal.svg
 *   Dialogue:
 *   Rick: Turn it off and on again.
 *
 * An external AI can generate the JSON scene plan directly; this parser is only a convenience.
 */
export function parseScriptText(text) {
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  const scenes = [];
  let topStyle = null;
  let topTitle = null;
  let current = null;
  let mode = null;
  let lastDialogue = null;

  const finish = () => { if (current) scenes.push(current); current = null; mode = null; lastDialogue = null; };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (!current) {
      const style = line.match(/^style\s*:\s*(.+)$/i);
      if (style) { topStyle = style[1].trim(); continue; }
      const title = line.match(/^title\s*:\s*(.+)$/i);
      if (title) { topTitle = title[1].trim(); continue; }
    }

    const sceneMatch = line.match(/^\[?\s*scene\s+(\d+)\s*\]?\s*[:\-–—]?\s*(.*)$/i);
    if (sceneMatch) {
      finish();
      const rest = sceneMatch[2] || '';
      const timing = parseTiming(rest);
      const title = rest.replace(/(\d+):(\d+)\s*(?:-|–|—|to)\s*(\d+):(\d+)/i, '').replace(/^[\s:–—-]+|[\s:–—-]+$/g, '');
      current = {
        id: `scene-${sceneMatch[1]}`,
        title: title || undefined,
        duration: timing?.duration ?? 6,
        location: '',
        shot: '',
        visual: '',
        characters: [],
        dialogue: [],
        props: [],
        sprites: [],
        characterSprites: {},
      };
      mode = null;
      continue;
    }

    const brollMatch = line.match(/^\[?\s*(b-?roll|insert|cutaway)\s*\]?\s*(?:\(([^)]+)\))?\s*[:\-–—]?\s*(.*)$/i);
    if (brollMatch) {
      finish();
      const timing = parseTiming(brollMatch[2] || brollMatch[3] || '');
      const visual = (brollMatch[3] || '').replace(/(\d+):(\d+)\s*(?:-|–|—|to)\s*(\d+):(\d+)/i, '').replace(/^[\s:–—-]+/, '').trim();
      current = {
        id: `broll-${scenes.length + 1}`,
        broll: true,
        duration: timing?.duration ?? 3,
        location: '',
        shot: 'wide',
        visual,
        characters: [],
        dialogue: [],
        props: [],
        sprites: [],
        characterSprites: {},
      };
      mode = visual ? 'visual' : null;
      continue;
    }

    if (!current) continue;

    const styleLine = line.match(/^style\s*:\s*(.+)$/i);
    if (styleLine) { current.style = styleLine[1].trim(); continue; }

    const visualLine = line.match(/^(visual prompt|visual|action|description)\s*:\s*(.*)$/i);
    if (visualLine) {
      current.visual = [current.visual, visualLine[2].trim()].filter(Boolean).join(' ');
      mode = 'visual';
      continue;
    }

    const shotLine = line.match(/^shot\s*:\s*(.+)$/i);
    if (shotLine) { current.shot = shotLine[1].trim(); mode = null; continue; }

    const castLine = line.match(/^(characters?|cast)\s*:\s*(.+)$/i);
    if (castLine) {
      current.characters.push(...parseCastLine(line));
      mode = null;
      continue;
    }

    const backgroundLine = line.match(/^background\s*:\s*(.+)$/i);
    if (backgroundLine) { current.background = backgroundLine[1].trim(); mode = null; continue; }

    const rendererLine = line.match(/^renderer\s*:\s*(2d|three)\s*$/i);
    if (rendererLine) { current.renderer = rendererLine[1].toLowerCase(); mode = null; continue; }

    const characterSprite = line.match(/^character sprite\s*:\s*([^=]+?)\s*=\s*(.+)$/i);
    if (characterSprite) {
      current.characterSprites[characterSprite[1].trim().toLowerCase()] = characterSprite[2].trim();
      mode = null;
      continue;
    }

    const spriteLine = line.match(/^sprite\s*:\s*([\w-]+)\s*=\s*(.+?)(?:\s+height\s+([\d.]+))?$/i);
    if (spriteLine) {
      current.sprites.push({ type: spriteLine[1], sprite: spriteLine[2].trim(), worldHeight: spriteLine[3] ? Number(spriteLine[3]) : undefined });
      mode = null;
      continue;
    }

    const locationLine = line.match(/^(setting|location|place)\s*:\s*(.+)$/i);
    if (locationLine) { current.location = locationLine[2].trim(); mode = null; continue; }

    const sfxLine = line.match(/^(sfx|sound)\s*:\s*(.+)$/i);
    if (sfxLine) {
      current.sfx = [...(current.sfx ?? []), ...sfxLine[2].split(/[,;]/).map(value => value.trim()).filter(Boolean)];
      mode = null;
      continue;
    }
    const musicLine = line.match(/^music\s*:\s*(.+)$/i);
    if (musicLine) { current.music = musicLine[1].trim(); mode = null; continue; }
    const cameraLine = line.match(/^camera\s*:\s*(.+)$/i);
    if (cameraLine) { current.cameraEffect = cameraLine[1].trim(); mode = null; continue; }
    const textLine = line.match(/^text\s*:\s*(.+)$/i);
    if (textLine) { current.overlayText = textLine[1].trim(); mode = null; continue; }

    if (/^dialogue\s*:/i.test(line)) { mode = 'dialogue'; lastDialogue = null; continue; }

    if (mode === 'visual') {
      if (SCENE_KEYS.test(line)) { mode = null; }
      else { current.visual = [current.visual, line].filter(Boolean).join(' '); continue; }
    }

    if (mode === 'dialogue') {
      const speaker = line.match(/^([^:()]{1,48}?)(?:\s*\(([^)]*)\))?\s*:\s*(.+)$/);
      if (speaker) {
        const name = speaker[1].trim();
        const emotion = (speaker[2] || '').trim();
        const dialogueText = speaker[3].trim().replace(/^["']|["']$/g, '');
        lastDialogue = {
          character: name,
          speaker: name,
          text: dialogueText,
          ...(emotion ? { emotion } : {}),
        };
        current.dialogue.push(lastDialogue);
        if (!current.characters.some(c => (c.name || '').toLowerCase() === name.toLowerCase())) {
          current.characters.push({ name, description: `${name} ${emotion}` });
        }
      } else if (lastDialogue && !SCENE_KEYS.test(line)) {
        lastDialogue.text = `${lastDialogue.text} ${line}`.trim();
      }
      continue;
    }

    if (/^(sfx|sound)\s*:/i.test(line)) continue;
    if (/^(transition|music|duration)\s*:/i.test(line)) continue;
  }
  finish();

  for (const scene of scenes) {
    const v = `${scene.location} ${scene.visual}`.toLowerCase();
    if (!scene.location) {
      if (/garage|workshop/.test(v)) scene.location = 'garage';
      else if (/lab|laboratory/.test(v)) scene.location = 'lab';
      else if (/street|alley|road/.test(v)) scene.location = 'street';
      else if (/forest|woods|trees/.test(v)) scene.location = 'forest';
      else if (/space|ship|cockpit/.test(v)) scene.location = 'spaceship';
      else if (/office|cubicle/.test(v)) scene.location = 'office';
      else if (/outdoor|park|field/.test(v)) scene.location = 'outdoor';
      else scene.location = 'room';
    }
    if (!scene.shot) {
      if (/close ?up|face|eyes/.test(v)) scene.shot = 'closeup';
      else if (/tight|portrait/.test(v)) scene.shot = 'tight';
      else if (/wide|establishing/.test(v)) scene.shot = 'wide';
      else scene.shot = 'medium';
    }
    if (scene.background) scene.environment = { ...(scene.environment || {}), background: scene.background };
    for (const sprite of scene.sprites) scene.props.push(sprite);
    for (const character of scene.characters) {
      const key = (character.name || character.id || '').toLowerCase();
      const sprite = scene.characterSprites[key];
      if (sprite) character.sprite = sprite;
    }
    delete scene.sprites;
    delete scene.characterSprites;
    delete scene.background;
  }

  return {
    title: topTitle || 'Script import',
    ...(topStyle ? { style: topStyle } : scenes.find(s => s.style)?.style ? { style: scenes.find(s => s.style).style } : {}),
    fps: 24,
    width: 540,
    height: 960,
    scenes: scenes.map(({ style, ...scene }) => scene),
  };
}
