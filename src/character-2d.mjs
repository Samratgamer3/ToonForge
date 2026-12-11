const EXPRESSIONS = {
  neutral:   { brow: 0,     browTilt: 0,     eyeOpen: 1,    eyeSquint: 0,    mouth: 'smile',  mouthSize: 1 },
  happy:     { brow: -0.02, browTilt: -0.03, eyeOpen: 1,    eyeSquint: 0.25, mouth: 'grin',   mouthSize: 1.1 },
  curious:   { brow: -0.04, browTilt: 0.05,  eyeOpen: 1.08, eyeSquint: 0,    mouth: 'smallo', mouthSize: 0.8 },
  angry:     { brow: 0.05,  browTilt: 0.09,  eyeOpen: 0.9,  eyeSquint: 0.35, mouth: 'frown',  mouthSize: 1 },
  sad:       { brow: 0.02,  browTilt: -0.08, eyeOpen: 0.95, eyeSquint: 0.2,  mouth: 'frown',  mouthSize: 0.9 },
  scared:    { brow: -0.05, browTilt: -0.05, eyeOpen: 1.25, eyeSquint: 0,    mouth: 'smallo', mouthSize: 1.2 },
  excited:   { brow: -0.05, browTilt: -0.02, eyeOpen: 1.1,  eyeSquint: 0.1,  mouth: 'grin',   mouthSize: 1.25 },
  surprised: { brow: -0.06, browTilt: 0,     eyeOpen: 1.3,  eyeSquint: 0,    mouth: 'smallo', mouthSize: 1.3 },
  sleepy:    { brow: 0.01,  browTilt: 0,     eyeOpen: 0.12, eyeSquint: 0.5,  mouth: 'tiny',   mouthSize: 0.7 },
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
  const scale = projected.scale * 2.65 * (character.heightScale ?? 1);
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

function drawMouth(ctx, hx, expression, mouthSize, ink, mouthColor, lineMul){
  const exp = EXPRESSIONS[expression] || EXPRESSIONS.neutral;
  const y = 0.29;
  ctx.strokeStyle = ink;
  ctx.lineWidth = .024 * lineMul;
  if (exp.mouth === 'grin') {
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.moveTo(hx - .1 * mouthSize, y - .01);
    ctx.quadraticCurveTo(hx, y + .11 * mouthSize, hx + .1 * mouthSize, y - .01);
    ctx.quadraticCurveTo(hx, y + .02, hx - .1 * mouthSize, y - .01);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.rect(hx - .075 * mouthSize, y - .005, .15 * mouthSize, .025); ctx.fill();
  } else if (exp.mouth === 'frown') {
    ctx.beginPath(); ctx.moveTo(hx - .07, y + .04); ctx.quadraticCurveTo(hx, y - .02, hx + .07, y + .04); ctx.stroke();
  } else if (exp.mouth === 'smallo') {
    ctx.fillStyle = mouthColor;
    ctx.beginPath(); ctx.ellipse(hx, y + .01, .035 * mouthSize, .045 * mouthSize, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
  } else if (exp.mouth === 'tiny') {
    ctx.beginPath(); ctx.moveTo(hx - .04, y); ctx.lineTo(hx + .04, y); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(hx - .07, y); ctx.quadraticCurveTo(hx, y + .05 * mouthSize, hx + .07, y); ctx.stroke();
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
  const bob = walk ? Math.abs(Math.sin(phase)) * (run ? .1 : .06) : Math.sin(localTime * 2.4) * .018;
  const scale = projected.scale * 2.65 * heightMul;
  const charHeight = scale;
  const skin = character.skin ?? '#f4eadc';
  const shirt = character.shirt ?? '#3e7896';
  const pants = character.pants ?? '#273448';
  const ink = outline;
  const blink = (Math.sin(globalTime * 2.2 + (character.phase ?? 0) * 3) > 0.97);
  const look = Math.max(-1, Math.min(1, character.look ?? (walk ? 0.15 : Math.sin(localTime*.7)*.08)));
  const expression = EXPRESSIONS[character.expression] ? character.expression : 'neutral';
  const exp = EXPRESSIONS[expression];
  const mouthOpen = (()=>{
    const talking = Array.isArray(character.speech)
      ? character.speech.some(span => localTime >= Number(Array.isArray(span)?span[0]:span.start) && localTime < Number(Array.isArray(span)?span[1]:span.end))
      : typeof character.speaking === 'boolean' ? character.speaking : activeCaption ? true : (character.autoSpeak !== false && Math.sin(globalTime*11.5)>.25);
    return talking ? Math.abs(Math.sin(globalTime*15.7)) * .055 + .015 : 0;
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
  ctx.lineCap='round'; ctx.lineJoin='round';

  // Legs: alternating stride with knee bend and foot lift.
  for(const side of [-1,1]){
    const hipX = side * .16 * bodyMul, hipY = .62;
    if (pose === 'sit') {
      ctx.strokeStyle = ink; ctx.lineWidth = .17 * lineMul;
      ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(hipX + side * .08, .8); ctx.lineTo(hipX + .18, .93); ctx.stroke();
      ctx.strokeStyle = pants; ctx.lineWidth = .11 * lineMul;
      ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(hipX + side * .08, .8); ctx.lineTo(hipX + .18, .93); ctx.stroke();
      ctx.fillStyle = '#25252b'; ctx.beginPath(); ctx.ellipse(hipX + .22, .95, .14, .055, -.08, 0, Math.PI*2); ctx.fill();
      continue;
    }
    const legPhase = phase + (side > 0 ? 0 : Math.PI);
    const stride = walk ? Math.sin(legPhase) * (run ? .26 : .18) : 0;
    const lift = walk ? Math.max(0, Math.sin(legPhase)) * (run ? .16 : .1) : 0;
    const kneeX = hipX + stride * .5, kneeY = .78 - lift * .45;
    const footX = hipX + stride, footY = .95 - lift;
    ctx.strokeStyle = ink; ctx.lineWidth = .18 * lineMul;
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kneeX, kneeY); ctx.lineTo(footX, footY); ctx.stroke();
    ctx.strokeStyle = pants; ctx.lineWidth = .115 * lineMul;
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kneeX, kneeY); ctx.lineTo(footX, footY); ctx.stroke();
    ctx.fillStyle = '#25252b';
    ctx.beginPath(); ctx.ellipse(footX - .045, footY + .02, .14, .055, -.08, 0, Math.PI*2); ctx.fill();
  }

  // Arms / gestures: counter-swing the legs while walking.
  for(const side of [-1,1]){
    const shoulder = side * .28 * bodyMul;
    const armPhase = phase + (side > 0 ? Math.PI : 0);
    const armSwing = walk ? Math.sin(armPhase) * (run ? .22 : .14) : 0;
    let handX = side * .48 + armSwing;
    let handY = .52 + (walk ? Math.cos(armPhase) * .06 : 0);
    if (pose === 'wave' && side === 1) { handX = .55 + Math.sin(localTime*8)*.12; handY = .18 + Math.abs(Math.cos(localTime*8))*.08; }
    if (pose === 'point' && side === 1) { handX = .72; handY = .36; }
    if (pose === 'think' && side === 1) { handX = .18; handY = .2; }
    if (pose === 'celebrate') { handX = side*.42; handY = .16 + Math.sin(localTime*6+side)*.05; }
    if (pose === 'sit') { handY += .08; }
    ctx.strokeStyle = ink; ctx.lineWidth = .18 * lineMul;
    ctx.beginPath(); ctx.moveTo(shoulder, .43); ctx.lineTo(handX, handY); ctx.stroke();
    ctx.strokeStyle = shirt; ctx.lineWidth = .115 * lineMul;
    ctx.beginPath(); ctx.moveTo(shoulder, .43); ctx.lineTo(handX, handY); ctx.stroke();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(handX, handY, .07, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = .018 * lineMul; ctx.stroke();
  }

  // Body
  ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(-.36*bodyMul,.34,.72*bodyMul,.4,.16); ctx.fill();
  ctx.fillStyle = shirt; ctx.beginPath(); ctx.roundRect(-.32*bodyMul,.36,.64*bodyMul,.36,.13); ctx.fill();
  ctx.fillStyle = skin; ctx.fillRect(-.075,.27,.15,.14);
  // Collar
  ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(-.09,.35); ctx.lineTo(0,.42); ctx.lineTo(.09,.35); ctx.closePath(); ctx.fill();

  // Head
  const hx = look * 0.045;
  const headWobble = Math.sin(localTime * 1.6 + (character.phase ?? 0)) * .008;
  ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(hx,.17+headWobble,.39*headMul,.4*headMul,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(hx,.16+headWobble,.36*headMul,.37*headMul,0,0,Math.PI*2); ctx.fill();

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

  // Accessories (behind face details)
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

  // Face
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
      const rx = .055, ry = .06 * exp.eyeOpen;
      ctx.fillStyle='#ffffff';
      ctx.beginPath(); ctx.ellipse(ex,.19,rx,ry,0,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle=ink; ctx.lineWidth=.022*lineMul; ctx.stroke();
      ctx.fillStyle=eyeColor;
      ctx.beginPath(); ctx.ellipse(ex + look*.018, .19 + (exp.eyeSquint?.01:0), .028, Math.max(.012,.034*exp.eyeOpen), 0, 0, Math.PI*2); ctx.fill();
      if (s.pupilHighlight){ ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(ex + look*.018 - .008, .175, .009, 0, Math.PI*2); ctx.fill(); }
    }
  }

  // Glasses
  if (accessory === 'glasses') {
    ctx.strokeStyle=ink; ctx.lineWidth=.03*lineMul;
    for(const side of [-1,1]){ ctx.beginPath(); ctx.ellipse(hx+side*.14,.19,.075,.06,0,0,Math.PI*2); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(hx-.065,.19); ctx.lineTo(hx+.065,.19); ctx.stroke();
  }

  // Beard sits under the mouth.
  if (accessory === 'beard') {
    ctx.fillStyle=character.hairColor??'#322723';
    ctx.beginPath(); ctx.moveTo(hx-.2,.24); ctx.quadraticCurveTo(hx-.22,.43,hx,.45); ctx.quadraticCurveTo(hx+.22,.43,hx+.2,.24); ctx.quadraticCurveTo(hx,.34,hx-.2,.24); ctx.fill();
  }

  // Mouth: speech animation wins over the resting expression.
  if (mouthOpen > 0.02) {
    ctx.fillStyle = mouthColor;
    ctx.beginPath(); ctx.ellipse(hx, .29, .07, .045 + mouthOpen, 0, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = .018 * lineMul; ctx.stroke();
  } else {
    drawMouth(ctx, hx, expression, exp.mouthSize, ink, mouthColor, lineMul);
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

export function drawCaption2D(ctx, canvasW, canvasH, caption, style){
  if(!caption) return;
  const s = style?.caption || {};
  const fontFamily = s.fontFamily || 'system-ui, sans-serif';
  const fontWeight = s.fontWeight || 900;
  const fill = s.fill || '#fff';
  const stroke = s.stroke || 'rgba(10,12,15,.9)';
  const sizeFactor = s.sizeFactor || 0.062;
  const maxWidth=canvasW*.84; let fontSize=Math.round(canvasW*sizeFactor);
  ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.font=`${fontWeight} ${fontSize}px ${fontFamily}`;
  while(ctx.measureText(caption.text).width>maxWidth&&fontSize>20){fontSize-=2; ctx.font=`${fontWeight} ${fontSize}px ${fontFamily}`;}
  const lines=[]; let line=''; for(const word of String(caption.text).split(/\s+/)){const test=line?`${line} ${word}`:word; if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word;} else line=test;} if(line) lines.push(line);
  const lineHeight=fontSize*1.15,y=canvasH*.84-(lines.length-1)*lineHeight/2;
  ctx.lineJoin='round'; ctx.strokeStyle=stroke; ctx.lineWidth=Math.max(4,fontSize*.12); ctx.fillStyle=fill;
  lines.forEach((text,i)=>{ctx.strokeText(text,canvasW/2,y+i*lineHeight,maxWidth); ctx.fillText(text,canvasW/2,y+i*lineHeight,maxWidth);});
}
