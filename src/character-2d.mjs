export function drawCharacter2D(ctx, projected, character, localTime, globalTime, activeCaption, style){
  if(!projected) return;
  const s = style?.character || {};
  const outline = s.outline || '#24212a';
  const eyeColor = s.eyeColor || '#17171b';
  const mouthColor = s.mouthColor || '#7f2632';
  const lineMul = s.lineScale || 1;
  const headMul = s.headScale || 1;
  const bodyMul = s.bodyScale || 1;
  const walk = character.action === 'walk' || character.action === 'run';
  const pose = character.pose || character.action || 'idle';
  const phase = localTime * (character.action === 'run' ? 9 : 5.4) + (character.phase ?? 0);
  const bob = walk ? Math.abs(Math.sin(phase)) * .075 : Math.sin(localTime * 2.4) * .018;
  const scale = projected.scale * 2.65;
  const charHeight = scale;
  const skin = character.skin ?? '#f4eadc';
  const shirt = character.shirt ?? '#3e7896';
  const pants = character.pants ?? '#273448';
  const ink = outline;
  const swing = walk ? Math.sin(phase) * .22 : Math.sin(localTime * 1.8) * .018;
  const blink = (Math.sin(globalTime * 2.2 + (character.phase ?? 0) * 3) > 0.97);
  const look = Math.max(-1, Math.min(1, character.look ?? (walk ? 0.15 : Math.sin(localTime*.7)*.08)));
  const mouthOpen = (()=>{
    const talking = Array.isArray(character.speech)
      ? character.speech.some(span => localTime >= Number(Array.isArray(span)?span[0]:span.start) && localTime < Number(Array.isArray(span)?span[1]:span.end))
      : typeof character.speaking === 'boolean' ? character.speaking : activeCaption ? true : (character.autoSpeak !== false && Math.sin(globalTime*11.5)>.25);
    return talking ? Math.max(0, Math.abs(Math.sin(globalTime*15.7))>.2 ? (0.04 + Math.abs(Math.sin(globalTime*15.7))*.03) : 0.01) : 0;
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

  // Legs
  ctx.lineWidth=.19*lineMul; ctx.strokeStyle=ink;
  for(const side of [-1,1]){
    const x=side*.2*bodyMul;
    const legSwing = pose==='sit' ? side*.02 : side*swing;
    const footY = pose==='sit' ? .86 : .95;
    const kneeY = pose==='sit' ? .82 : .69;
    ctx.beginPath(); ctx.moveTo(x,.69); ctx.lineTo(x+legSwing,footY); ctx.stroke();
    ctx.strokeStyle=pants; ctx.lineWidth=.12*lineMul; ctx.beginPath(); ctx.moveTo(x,kneeY); ctx.lineTo(x+legSwing,footY); ctx.stroke();
    ctx.strokeStyle=ink; ctx.lineWidth=.19*lineMul; ctx.fillStyle='#25252b';
    ctx.beginPath(); ctx.ellipse(x+legSwing-.045, footY+.02, .14,.055,-.08,0,Math.PI*2); ctx.fill();
  }

  // Arms / gestures
  for(const side of [-1,1]){
    const shoulder=side*.28*bodyMul;
    let handX = side*(.48+swing*.55);
    let handY = .52 + (walk?Math.cos(phase)*.09:0) + (character.expression==='scared'?.04:0);
    if (pose==='wave' && side===1) { handX = .55 + Math.sin(localTime*8)*.12; handY = .18 + Math.abs(Math.cos(localTime*8))*.08; }
    if (pose==='point' && side===1) { handX = .72; handY = .36; }
    if (pose==='think' && side===1) { handX = .18; handY = .28; }
    if (pose==='celebrate') { handX = side*.42; handY = .16 + Math.sin(localTime*6+side)*.05; }
    ctx.strokeStyle=ink; ctx.lineWidth=.18*lineMul; ctx.beginPath(); ctx.moveTo(shoulder,.43); ctx.lineTo(handX,handY); ctx.stroke();
    ctx.strokeStyle=shirt; ctx.lineWidth=.115*lineMul; ctx.stroke();
    ctx.fillStyle=skin; ctx.beginPath(); ctx.arc(handX,handY,.07,0,Math.PI*2); ctx.fill();
  }

  // Body
  ctx.fillStyle=ink; ctx.beginPath(); ctx.roundRect(-.36*bodyMul,.34,.72*bodyMul,.4,.16); ctx.fill();
  ctx.fillStyle=shirt; ctx.beginPath(); ctx.roundRect(-.32*bodyMul,.36,.64*bodyMul,.36,.13); ctx.fill();
  ctx.fillStyle=skin; ctx.fillRect(-.075,.27,.15,.14);

  // Head
  const hx = look*0.03;
  ctx.fillStyle=ink; ctx.beginPath(); ctx.ellipse(hx,.17,.39*headMul,.4*headMul,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle=skin; ctx.beginPath(); ctx.ellipse(hx,.16,.36*headMul,.37*headMul,0,0,Math.PI*2); ctx.fill();
  if(character.hair!=='none'){
    ctx.fillStyle=character.hairColor??'#322723';
    ctx.beginPath(); ctx.moveTo(hx-.35*headMul,.12); ctx.quadraticCurveTo(hx-.34*headMul,-.24, hx,-.25*headMul); ctx.quadraticCurveTo(hx+.34*headMul,-.23, hx+.36*headMul,.12); ctx.quadraticCurveTo(hx+.16*headMul,-.05, hx,-.05*headMul); ctx.quadraticCurveTo(hx-.18*headMul,-.05, hx-.35*headMul,.12); ctx.fill();
  }

  // Face
  ctx.strokeStyle=ink; ctx.lineWidth=.035*lineMul;
  const tilt = character.expression==='angry'?.04:character.expression==='sad'?-.02:0;
  ctx.beginPath(); ctx.moveTo(hx-.23,.1-tilt); ctx.lineTo(hx-.1,.12+tilt); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx+.1,.12+tilt); ctx.lineTo(hx+.23,.1-tilt); ctx.stroke();

  // Eyes
  if (blink) {
    ctx.strokeStyle=ink; ctx.lineWidth=.03*lineMul;
    ctx.beginPath(); ctx.moveTo(hx-.17,.19); ctx.lineTo(hx-.11,.19); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx+.11,.19); ctx.lineTo(hx+.17,.19); ctx.stroke();
  } else {
    ctx.fillStyle=eyeColor;
    ctx.beginPath(); ctx.ellipse(hx-.14+look*.02,.19,.035,.05,0,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx+.14+look*.02,.19,.035,.05,0,0,Math.PI*2); ctx.fill();
    if (s.pupilHighlight){ ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(hx-.15+look*.02,.175,.01,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(hx+.13+look*.02,.175,.01,0,Math.PI*2); ctx.fill(); }
  }

  // Mouth
  if(mouthOpen > 0.02){
    ctx.fillStyle=mouthColor; ctx.beginPath(); ctx.ellipse(hx,.29,.07,.055+mouthOpen,0,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle=ink; ctx.lineWidth=.018*lineMul; ctx.stroke();
  } else {
    ctx.strokeStyle=ink; ctx.lineWidth=.025*lineMul; ctx.beginPath();
    ctx.moveTo(hx-.07,.29); ctx.quadraticCurveTo(hx, character.expression==='sad'?.25:character.expression==='angry'?.27:.34, hx+.07,.29); ctx.stroke();
  }
  ctx.restore();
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
