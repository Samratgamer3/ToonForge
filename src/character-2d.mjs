import { sampleStickman, drawStickman } from './stickman.mjs';

const EXPRESSIONS = {
  neutral:   { brow: 0,     browTilt: 0,     eyeOpen: 1,    eyeSquint: 0 },
  happy:     { brow: -0.02, browTilt: -0.03, eyeOpen: 1,    eyeSquint: 0.25 },
  curious:   { brow: -0.04, browTilt: 0.05,  eyeOpen: 1.08, eyeSquint: 0 },
  angry:     { brow: 0.05,  browTilt: 0.09,  eyeOpen: 0.9,  eyeSquint: 0.35 },
  sad:       { brow: 0.02,  browTilt: -0.08, eyeOpen: 0.95, eyeSquint: 0.2 },
  scared:    { brow: -0.05, browTilt: -0.05, eyeOpen: 1.25, eyeSquint: 0 },
  excited:   { brow: -0.05, browTilt: -0.02, eyeOpen: 1.1,  eyeSquint: 0.1 },
  surprised: { brow: -0.06, browTilt: 0,     eyeOpen: 1.3,  eyeSquint: 0 },
  sleepy:    { brow: 0.01,  browTilt: 0,     eyeOpen: 0.12, eyeSquint: 0.5 },
};

// One mouth library per expression: a resting shape and shapes cycled while talking.
const MOUTHS = {
  neutral:   { rest: ['smile'],  talk: ['smallo', 'flat', 'smile'] },
  happy:     { rest: ['grin'],   talk: ['grin', 'wide', 'smallo'] },
  curious:   { rest: ['smallo'], talk: ['smallo', 'flat', 'wide'] },
  angry:     { rest: ['frown'],  talk: ['grit', 'frown', 'wide'] },
  sad:       { rest: ['frown'],  talk: ['frown', 'flat', 'smallo'] },
  scared:    { rest: ['smallo'], talk: ['wide', 'smallo', 'wide'] },
  excited:   { rest: ['grin'],   talk: ['grin', 'wide', 'grin'] },
  surprised: { rest: ['smallo'], talk: ['wide', 'smallo'] },
  sleepy:    { rest: ['tiny'],   talk: ['tiny', 'flat'] },
};

const BODY_TYPES = {
  normal: { width: 1, height: 1, head: 1 },
  round:  { width: 1.18, height: 0.94, head: 1.04 },
  tall:   { width: 0.9, height: 1.12, head: 0.94 },
  small:  { width: 0.88, height: 0.8, head: 1.1 },
};

function drawSpriteCharacter(ctx, projected, character, localTime, style){
  const image = character.spriteImage;
  const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
  if(!iw || !ih) return;
  const s = style?.character || {};
  const worldHeight = Number(character.worldHeight ?? s.worldHeight ?? 1.35);
  const scale = projected.scale * worldHeight * (character.heightScale ?? 1);
  const height = scale * 1.18 * (character.spriteScale ?? 1);
  const width = height * (iw / ih);
  const flip = (character.look ?? 0) < -0.15;
  ctx.save();
  ctx.fillStyle = s.shadow || 'rgba(7,10,13,.32)';
  ctx.beginPath(); ctx.ellipse(projected.x, projected.y, width * .34, height * .045, 0, 0, Math.PI*2); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(projected.x, projected.y - height);
  if(flip){ ctx.translate(width, 0); ctx.scale(-1, 1); }
  const sway = character.pose === 'sit' ? 0 : Math.sin(localTime * 2.1 + (character.phase ?? 0)) * .012;
  ctx.rotate(sway);
  ctx.drawImage(image, 0, 0, width, height);
  ctx.restore();
}

// A tapered limb: a polygon with rounded joints and tips, outlined like ink.
function taperedLimb(ctx, points, widths, fill, ink, lineMul){
  const direction = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1; return { x: dx / len, y: dy / len }; };
  const left = [], right = [];
  points.forEach((point, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const d = direction(prev, next);
    const w = widths[i] / 2;
    left.push({ x: point.x - d.y * w, y: point.y + d.x * w });
    right.push({ x: point.x + d.y * w, y: point.y - d.x * w });
  });
  const dStart = direction(points[0], points[1] || points[0]);
  const dEnd = direction(points.at(-2) || points.at(-1), points.at(-1));
  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for(const point of left.slice(1)) ctx.lineTo(point.x, point.y);
  ctx.lineTo(points.at(-1).x + dEnd.x * widths.at(-1) / 2, points.at(-1).y + dEnd.y * widths.at(-1) / 2);
  for(const point of right.slice().reverse()) ctx.lineTo(point.x, point.y);
  ctx.lineTo(points[0].x - dStart.x * widths[0] / 2, points[0].y - dStart.y * widths[0] / 2);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if(ink){ ctx.strokeStyle = ink; ctx.lineWidth = .03 * lineMul; ctx.stroke(); }
}

function drawHand(ctx, x, y, angle, kind, skin, ink, lineMul){
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = skin;
  ctx.strokeStyle = ink;
  ctx.lineWidth = .022 * lineMul;
  ctx.beginPath(); ctx.ellipse(0, 0, .06, .055, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
  if(kind === 'point'){
    ctx.beginPath(); ctx.moveTo(.03, 0); ctx.lineTo(.15, 0); ctx.stroke();
  } else if(kind === 'open'){
    for(const spread of [-.55, 0, .55]){
      ctx.beginPath(); ctx.moveTo(.03, 0);
      ctx.lineTo(.03 + Math.cos(spread) * .095, Math.sin(spread) * .095); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-.02, .03); ctx.lineTo(-.07, .08); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(.02, -.02); ctx.lineTo(.055, -.045); ctx.stroke();
  }
  ctx.restore();
}

function drawMouthShape(ctx, hx, y, shape, size, ink, mouthColor, lineMul){
  ctx.strokeStyle = ink;
  ctx.lineWidth = .024 * lineMul;
  if(shape === 'grin'){
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.moveTo(hx - .1 * size, y - .01);
    ctx.quadraticCurveTo(hx, y + .12 * size, hx + .1 * size, y - .01);
    ctx.quadraticCurveTo(hx, y + .02, hx - .1 * size, y - .01);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.rect(hx - .075 * size, y - .005, .15 * size, .025); ctx.fill();
  } else if(shape === 'wide'){
    ctx.fillStyle = mouthColor;
    ctx.beginPath(); ctx.ellipse(hx, y + .02, .06 * size, .08 * size, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
  } else if(shape === 'frown'){
    ctx.beginPath(); ctx.moveTo(hx - .07, y + .04); ctx.quadraticCurveTo(hx, y - .02, hx + .07, y + .04); ctx.stroke();
  } else if(shape === 'grit'){
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.roundRect(hx - .075, y - .005, .15, .045, .02); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx - .075, y + .018); ctx.lineTo(hx + .075, y + .018); ctx.stroke();
  } else if(shape === 'flat'){
    ctx.beginPath(); ctx.moveTo(hx - .06, y + .01); ctx.lineTo(hx + .06, y + .01); ctx.stroke();
  } else if(shape === 'smallo'){
    ctx.fillStyle = mouthColor;
    ctx.beginPath(); ctx.ellipse(hx, y + .01, .035 * size, .045 * size, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
  } else if(shape === 'tiny'){
    ctx.beginPath(); ctx.moveTo(hx - .04, y); ctx.lineTo(hx + .04, y); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(hx - .07, y); ctx.quadraticCurveTo(hx, y + .05 * size, hx + .07, y); ctx.stroke();
  }
}

export function drawCharacter2D(ctx, projected, character, localTime, globalTime, activeCaption, style){
  if(!projected) return;
  if(character.spriteImage){ drawSpriteCharacter(ctx, projected, character, localTime, style); return; }
  const s = style?.character || {};
  const outline = s.outline || '#24212a';
  const eyeColor = s.eyeColor || '#17171b';
  const mouthColor = s.mouthColor || '#7f2632';
  const lineMul = s.lineScale || 1;
  const bodyType = BODY_TYPES[character.bodyType] || BODY_TYPES.normal;
  const headMul = (s.headScale || 1) * (character.headScale || 1) * bodyType.head;
  const bodyMul = (s.bodyScale || 1) * (character.widthScale || 1) * bodyType.width;
  const heightMul = (character.heightScale || 1) * bodyType.height;
  const action = character.action || 'idle';
  const walk = action === 'walk' || action === 'run';
  const run = action === 'run';
  const pose = character.pose || action || 'idle';
  const phase = localTime * (run ? 10.5 : 6.2) + (character.phase ?? 0);
  const worldHeight = Number(character.worldHeight ?? s.worldHeight ?? 1.35);
  const scale = projected.scale * worldHeight * heightMul;
  const charHeight = scale;
  const skin = character.skin ?? '#f4eadc';
  const shirt = character.shirt ?? '#3e7896';
  const pants = character.pants ?? '#273448';
  const ink = outline;
  const blink = (Math.sin(globalTime * 2.2 + (character.phase ?? 0) * 3) > 0.97);
  const look = Math.max(-1, Math.min(1, character.look ?? (walk ? 0.15 : Math.sin(localTime*.7)*.08)));
  const expression = EXPRESSIONS[character.expression] ? character.expression : 'neutral';
  const exp = EXPRESSIONS[expression];
  const mouthLibrary = MOUTHS[expression] || MOUTHS.neutral;
  const talking = (()=>{
    const speaking = typeof character.speaking === 'boolean'
      ? character.speaking
      : Array.isArray(character.speech) && character.speech.length
        ? character.speech.some(span => localTime >= Number(Array.isArray(span)?span[0]:span.start) && localTime < Number(Array.isArray(span)?span[1]:span.end))
        : activeCaption ? true : (character.autoSpeak !== false && Math.sin(globalTime*11.5)>.25);
    return speaking && Math.abs(Math.sin(globalTime*15.7)) > .15;
  })();

  // Ground shadow
  ctx.save();
  ctx.translate(projected.x, projected.y);
  ctx.scale(scale, scale);
  ctx.fillStyle = s.shadow || 'rgba(7,10,13,.32)';
  ctx.beginPath(); ctx.ellipse(0,.02,.62,.13,0,0,Math.PI*2); ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(projected.x, projected.y - charHeight);
  ctx.scale(scale, scale);
  // Cartoon squash and stretch on the bounce.
  const bounce = walk ? Math.abs(Math.sin(phase)) : Math.sin(localTime * 2.4) * .5 + .5;
  ctx.scale(1 - bounce * .03, 1 + bounce * .045);
  ctx.lineCap='round'; ctx.lineJoin='round';

  if (character.rig === 'stickman' || s.artStyle === 'stickman') {
    const joints = sampleStickman({
      action, pose, time: localTime,
      phase: character.phase ?? 0,
      intensity: run ? 1 : 0.6,
    });
    drawStickman(ctx, joints, { ink, skin, shirt, accent: character.accent, lineWidth: .05 * lineMul });
    if (character.holding === 'gun') {
      const angle = Math.atan2(joints.handR.y - joints.elbowR.y, joints.handR.x - joints.elbowR.x);
      ctx.save();
      ctx.translate(joints.handR.x, joints.handR.y);
      ctx.rotate(angle);
      ctx.fillStyle = '#22252b';
      ctx.strokeStyle = ink;
      ctx.lineWidth = .02;
      ctx.beginPath(); ctx.roundRect(0, -.02, .12, .04, .01); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-.01, .01, .035, .08, .01); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Legs
  for(const side of [-1,1]){
    const hip = { x: side * .16 * bodyMul, y: .62 };
    if (pose === 'sit') {
      taperedLimb(ctx, [hip, { x: hip.x + side * .08, y: .8 }, { x: hip.x + .18, y: .93 }], [.15, .12, .085], pants, ink, lineMul);
      ctx.fillStyle = '#25252b'; ctx.beginPath(); ctx.ellipse(hip.x + .22, .95, .14, .055, -.08, 0, Math.PI*2); ctx.fill();
      continue;
    }
    const legPhase = phase + (side > 0 ? 0 : Math.PI);
    const stride = walk ? Math.sin(legPhase) * (run ? .26 : .18) : 0;
    const lift = walk ? Math.max(0, Math.sin(legPhase)) * (run ? .16 : .1) : 0;
    const knee = { x: hip.x + stride * .5, y: .78 - lift * .45 };
    const ankle = { x: hip.x + stride, y: .95 - lift };
    taperedLimb(ctx, [hip, knee, ankle], [.15, .12, .085], pants, ink, lineMul);
    // Shoe with heel.
    ctx.fillStyle = '#25252b';
    ctx.beginPath(); ctx.ellipse(ankle.x - .045, ankle.y + .02, .14, .055, -.08, 0, Math.PI*2); ctx.fill();
    ctx.fillRect(ankle.x + .03, ankle.y - .01, .05, .04);
  }

  // Arms
  let heldHand = null;
  for(const side of [-1,1]){
    const shoulder = { x: side * .28 * bodyMul, y: .43 };
    const armPhase = phase + (side > 0 ? Math.PI : 0);
    const armSwing = walk ? Math.sin(armPhase) * (run ? .22 : .14) : 0;
    let handX = side * .48 + armSwing;
    let handY = .52 + (walk ? Math.cos(armPhase) * .06 : 0);
    let handKind = 'relaxed';
    if (pose === 'wave' && side === 1) { handX = .55 + Math.sin(localTime*8)*.12; handY = .16 + Math.abs(Math.cos(localTime*8))*.08; handKind = 'open'; }
    if (pose === 'point' && side === 1) { handX = .72; handY = .36; handKind = 'point'; }
    if (pose === 'think' && side === 1) { handX = .18; handY = .2; handKind = 'open'; }
    if (pose === 'celebrate') { handX = side*.42; handY = .16 + Math.sin(localTime*6+side)*.05; handKind = 'open'; }
    if (pose === 'sit') handY += .08;
    const elbow = { x: (shoulder.x + handX) / 2 + side * .03, y: (shoulder.y + handY) / 2 + .04 };
    taperedLimb(ctx, [shoulder, elbow, { x: handX, y: handY }], [.13, .10, .075], shirt, ink, lineMul);
    const angle = Math.atan2(handY - elbow.y, handX - elbow.x);
    drawHand(ctx, handX, handY, angle, handKind, skin, ink, lineMul);
    if (side === 1) heldHand = { x: handX, y: handY, angle };
  }

  // Held story props (gun, flashlight, phone).
  if (heldHand && character.holding && character.holding !== 'none') {
    ctx.save();
    ctx.translate(heldHand.x, heldHand.y);
    ctx.rotate(heldHand.angle);
    ctx.strokeStyle = ink; ctx.lineWidth = .02 * lineMul;
    if (character.holding === 'gun') {
      ctx.fillStyle = '#22252b';
      ctx.beginPath(); ctx.roundRect(0, -.025, .14, .05, .012); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-.012, .012, .045, .085, .012); ctx.fill(); ctx.stroke();
    } else if (character.holding === 'flashlight') {
      ctx.fillStyle = '#3a3f46';
      ctx.beginPath(); ctx.roundRect(0, -.03, .12, .06, .015); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,240,170,.85)';
      ctx.beginPath(); ctx.moveTo(.12, -.045); ctx.lineTo(.2, -.09); ctx.lineTo(.2, .09); ctx.lineTo(.12, .045); ctx.closePath(); ctx.fill();
    } else if (character.holding === 'phone') {
      ctx.fillStyle = '#1c2026';
      ctx.beginPath(); ctx.roundRect(0, -.04, .055, .1, .012); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7fd4ff'; ctx.fillRect(.008, -.028, .039, .07);
    }
    ctx.restore();
  }

  // Body
  ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(-.30*bodyMul,.34,.60*bodyMul,.38,.12); ctx.fill();
  ctx.fillStyle = shirt; ctx.beginPath(); ctx.roundRect(-.27*bodyMul,.36,.54*bodyMul,.34,.10); ctx.fill();
  ctx.fillStyle = skin; ctx.fillRect(-.06,.26,.12,.13);
  ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(-.09,.35); ctx.lineTo(0,.42); ctx.lineTo(.09,.35); ctx.closePath(); ctx.fill();
  // Shirt seam detail.
  ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = .018;
  ctx.beginPath(); ctx.moveTo(0,.42); ctx.lineTo(0,.7); ctx.stroke();
  ctx.fillStyle = ink;
  for(const by of [.5,.58]){ ctx.beginPath(); ctx.arc(0,by,.012,0,Math.PI*2); ctx.fill(); }
  ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = .014;
  ctx.beginPath(); ctx.moveTo(-.14*bodyMul,.52); ctx.lineTo(-.06*bodyMul,.52); ctx.stroke();

  // Head with ears and cel shading
  const hx = look * 0.045;
  const headWobble = Math.sin(localTime * 1.6 + (character.phase ?? 0)) * .008;
  for(const side of [-1,1]){
    ctx.fillStyle = skin; ctx.strokeStyle = ink; ctx.lineWidth = .025 * lineMul;
    ctx.beginPath(); ctx.ellipse(hx + side * .36 * headMul, .18 + headWobble, .06 * headMul, .08 * headMul, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(hx,.17+headWobble,.33*headMul,.34*headMul,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(hx,.16+headWobble,.33*headMul,.34*headMul,0,0,Math.PI*2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.ellipse(hx,.16+headWobble,.33*headMul,.34*headMul,0,0,Math.PI*2); ctx.clip();
  ctx.fillStyle = 'rgba(24,18,30,.10)';
  ctx.beginPath(); ctx.ellipse(hx + .17*headMul, .2+headWobble, .3*headMul, .36*headMul, 0, 0, Math.PI*2); ctx.fill();
  ctx.restore();

  if(character.hair!=='none'){
    const hairColor = character.hairColor ?? '#322723';
    const hairStyle = character.hairStyle ?? 'short';
    ctx.fillStyle = hairColor;
    if (hairStyle === 'spiky') {
      ctx.beginPath(); ctx.moveTo(hx-.36*headMul,.1);
      for (let i=0;i<5;i++){ const px=hx-.32*headMul+i*.16*headMul; ctx.lineTo(px,-.16*headMul-(i%2?0.13:0.02)); ctx.lineTo(px+.08*headMul,.0); }
      ctx.lineTo(hx+.36*headMul,.1); ctx.quadraticCurveTo(hx+.16*headMul,-.05,hx,-.05*headMul); ctx.quadraticCurveTo(hx-.18*headMul,-.05,hx-.36*headMul,.1); ctx.fill();
    } else if (hairStyle === 'long') {
      ctx.beginPath(); ctx.moveTo(hx-.38*headMul,.1); ctx.quadraticCurveTo(hx-.4*headMul,-.26,hx,-.27*headMul); ctx.quadraticCurveTo(hx+.4*headMul,-.26,hx+.38*headMul,.1); ctx.lineTo(hx+.3*headMul,.52); ctx.lineTo(hx+.2*headMul,.18); ctx.quadraticCurveTo(hx,-.02,hx-.2*headMul,.18); ctx.lineTo(hx-.3*headMul,.52); ctx.fill();
    } else if (hairStyle === 'bob') {
      ctx.beginPath(); ctx.ellipse(hx,-.02*headMul,.4*headMul,.34*headMul,0,Math.PI,0); ctx.fill();
      ctx.beginPath(); ctx.rect(hx-.4*headMul,-.02*headMul,.12*headMul,.3*headMul); ctx.rect(hx+.28*headMul,-.02*headMul,.12*headMul,.3*headMul); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(hx-.35*headMul,.12); ctx.quadraticCurveTo(hx-.34*headMul,-.24, hx,-.25*headMul); ctx.quadraticCurveTo(hx+.34*headMul,-.23, hx+.36*headMul,.12); ctx.quadraticCurveTo(hx+.16*headMul,-.05, hx,-.05*headMul); ctx.quadraticCurveTo(hx-.18*headMul,-.05, hx-.35*headMul,.12); ctx.fill();
    }
  }

  if(character.hair!=='none'){
    ctx.strokeStyle='rgba(255,255,255,.20)'; ctx.lineWidth=.025*lineMul;
    ctx.beginPath(); ctx.arc(hx,.04,.2*headMul,Math.PI*1.12,Math.PI*1.55); ctx.stroke();
  }

  // Accessories
  const accessory = character.accessory ?? 'none';
  if (accessory === 'antenna') {
    ctx.strokeStyle=ink; ctx.lineWidth=.03*lineMul;
    for(const side of [-1,1]){ ctx.beginPath(); ctx.moveTo(hx+side*.12*headMul,-.24*headMul); ctx.lineTo(hx+side*.2*headMul,-.42*headMul); ctx.stroke(); ctx.fillStyle=character.accent??'#8fe58f'; ctx.beginPath(); ctx.arc(hx+side*.2*headMul,-.43*headMul,.045,0,Math.PI*2); ctx.fill(); }
  } else if (accessory === 'hat') {
    ctx.fillStyle=character.accent??'#c4663f'; ctx.beginPath(); ctx.ellipse(hx,-.2*headMul,.34*headMul,.09,0,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.roundRect(hx-.2*headMul,-.44*headMul,.4*headMul,.26,.06); ctx.fill();
  } else if (accessory === 'cap') {
    ctx.fillStyle=character.accent??'#3f76c4'; ctx.beginPath(); ctx.ellipse(hx,-.18*headMul,.34*headMul,.16,0,Math.PI,0); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx+.22*headMul,-.14*headMul,.22*headMul,.05,0,0,Math.PI*2); ctx.fill();
  } else if (accessory === 'headphones') {
    ctx.strokeStyle=ink; ctx.lineWidth=.06*lineMul; ctx.beginPath(); ctx.arc(hx,-.02*headMul,.34*headMul,Math.PI*1.05,Math.PI*1.95); ctx.stroke();
    ctx.fillStyle=character.accent??'#d94f70';
    for(const side of [-1,1]){ ctx.beginPath(); ctx.roundRect(hx+side*.34*headMul-.06,-.02*headMul,.12,.18,.05); ctx.fill(); }
  }

  // Brows
  const browBase = .11 + exp.brow;
  const browInner = browBase + exp.browTilt;
  const browOuter = browBase - exp.browTilt;
  ctx.strokeStyle=ink; ctx.lineWidth=.035*lineMul;
  ctx.beginPath(); ctx.moveTo(hx-.23,browOuter); ctx.lineTo(hx-.1,browInner); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx+.1,browInner); ctx.lineTo(hx+.23,browOuter); ctx.stroke();

  // Eyes
  if (blink || exp.eyeOpen < 0.2) {
    ctx.strokeStyle=ink; ctx.lineWidth=.03*lineMul;
    ctx.beginPath(); ctx.moveTo(hx-.18,.19); ctx.lineTo(hx-.1,.19); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx+.1,.19); ctx.lineTo(hx+.18,.19); ctx.stroke();
  } else {
    for (const side of [-1,1]) {
      const ex = hx + side*.14 + look*.02;
      const ry = .06 * exp.eyeOpen;
      ctx.fillStyle='#ffffff';
      ctx.beginPath(); ctx.ellipse(ex,.19,.055,ry,0,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle=ink; ctx.lineWidth=.022*lineMul; ctx.stroke();
      // Upper lid / lash line
      ctx.lineWidth=.03*lineMul;
      ctx.beginPath(); ctx.ellipse(ex,.19,.058,ry,0,Math.PI,0); ctx.stroke();
      ctx.fillStyle=eyeColor;
      ctx.beginPath(); ctx.ellipse(ex + look*.018, .19 + exp.eyeSquint*.01, .028, Math.max(.012,.034*exp.eyeOpen), 0, 0, Math.PI*2); ctx.fill();
      if (s.pupilHighlight){ ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(ex + look*.018 - .008, .175, .009, 0, Math.PI*2); ctx.fill(); }
    }
  }

  // Glasses
  if (accessory === 'glasses') {
    ctx.strokeStyle=ink; ctx.lineWidth=.03*lineMul;
    for(const side of [-1,1]){ ctx.beginPath(); ctx.ellipse(hx+side*.14,.19,.075,.06,0,0,Math.PI*2); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(hx-.065,.19); ctx.lineTo(hx+.065,.19); ctx.stroke();
  }

  // Beard under the mouth.
  if (accessory === 'beard') {
    ctx.fillStyle=character.hairColor??'#322723';
    ctx.beginPath(); ctx.moveTo(hx-.2,.24); ctx.quadraticCurveTo(hx-.22,.43,hx,.45); ctx.quadraticCurveTo(hx+.22,.43,hx+.2,.24); ctx.quadraticCurveTo(hx,.34,hx-.2,.24); ctx.fill();
  }

  // Blush
  if (expression === 'happy' || expression === 'excited') {
    ctx.fillStyle = 'rgba(255,110,120,.20)';
    for(const side of [-1,1]){ ctx.beginPath(); ctx.ellipse(hx + side*.24, .255, .05, .028, 0, 0, Math.PI*2); ctx.fill(); }
  }

  // Mouth library: rest shape, or cycled talk shapes.
  const mouthY = .29;
  if (talking) {
    const shape = mouthLibrary.talk[Math.floor(globalTime * 9) % mouthLibrary.talk.length];
    drawMouthShape(ctx, hx, mouthY, shape, 1.05, ink, mouthColor, lineMul);
  } else {
    drawMouthShape(ctx, hx, mouthY, mouthLibrary.rest[0], 1, ink, mouthColor, lineMul);
  }
  ctx.restore();
}

export function drawGrade2D(ctx, width, height, lighting){
  if(!lighting) return;
  const tint = lighting.tint;
  if(tint && !/rgba\(255,\s*255,\s*255,\s*0\)/.test(tint)){ ctx.fillStyle=tint; ctx.fillRect(0,0,width,height); }
  const v = Math.max(0, Math.min(.8, Number(lighting.vignette ?? 0)));
  if(v > 0){
    const cx=width/2, cy=height*.45;
    const gradient=ctx.createRadialGradient(cx,cy,Math.min(width,height)*.32,cx,cy,Math.hypot(width,height)*.62);
    gradient.addColorStop(0,'rgba(0,0,0,0)');
    gradient.addColorStop(1,`rgba(0,0,0,${v})`);
    ctx.fillStyle=gradient; ctx.fillRect(0,0,width,height);
  }
}

export function drawCaption2D(ctx, canvasW, canvasH, caption, style, time = 0){
  if(!caption) return;
  const s = style?.caption || {};
  const fontFamily = s.fontFamily || 'system-ui, sans-serif';
  const fontWeight = s.fontWeight || 900;
  const fill = s.fill || '#fff';
  const highlight = s.highlight || '#ffe14d';
  const stroke = s.stroke || 'rgba(10,12,15,.9)';
  const sizeFactor = s.sizeFactor || 0.062;
  const powerColor = s.power || '#ff5a4d';
  const POWER_WORDS = /^(FIRED|MISTAKE|HEARTBEAT|BANG|GUN|SHOT|RUN|FREEZE|DEAD|NO|NEVER|HELP|WARNING|BOOM)$/i;
  const maxWidth=canvasW*.78; let fontSize=Math.round(canvasW*sizeFactor);
  ctx.textAlign='left'; ctx.textBaseline='middle'; ctx.font=`${fontWeight} ${fontSize}px ${fontFamily}`;
  const words=String(caption.text).split(/\s+/).filter(Boolean);
  const space=ctx.measureText(' ').width;
  let lines=[]; let line=[];
  for(const word of words){
    const test=[...line, word];
    const width=test.reduce((sum, value, i)=>sum+ctx.measureText(value).width+(i?space:0), 0);
    if(line.length && width>maxWidth){ lines.push(line); line=[word]; } else line.push(word);
  }
  if(line.length) lines.push(line);
  const start=Number(caption.start ?? 0), end=Number(caption.end ?? start+1);
  const progress=end>start?Math.max(0,Math.min(1,(time-start)/(end-start))):0;
  const activeIndex=Math.min(words.length-1, Math.floor(progress*words.length));
  const lineHeight=fontSize*1.15, y=canvasH*.8-(lines.length-1)*lineHeight/2;
  let index=0;
  lines.forEach((lineWords, lineIndex)=>{
    const widths=lineWords.map(word=>ctx.measureText(word).width);
    const totalWidth=widths.reduce((sum, value)=>sum+value, 0)+space*(lineWords.length-1);
    let x=canvasW/2-totalWidth/2;
    lineWords.forEach((word, wordIndex)=>{
      const active=index===activeIndex;
      const scale=active?1.12:1;
      ctx.save();
      ctx.translate(x+widths[wordIndex]/2, y+lineIndex*lineHeight);
      ctx.scale(scale, scale);
      const power = POWER_WORDS.test(word.replace(/[^\w]/g, ''));
      ctx.fillStyle=active?highlight:power?powerColor:fill;
      ctx.lineJoin='round'; ctx.strokeStyle=stroke; ctx.lineWidth=Math.max(4,fontSize*.12);
      ctx.strokeText(word, -widths[wordIndex]/2, 0);
      ctx.fillText(word, -widths[wordIndex]/2, 0);
      ctx.restore();
      x+=widths[wordIndex]+space;
      index++;
    });
  });
}