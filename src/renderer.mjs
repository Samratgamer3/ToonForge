function buildTimeline(input){let cursor=0;const scenes=input.scenes.map((scene,index)=>{const row={...scene,index,start:cursor,end:cursor+Number(scene.duration)};cursor=row.end;return row;});return{fps:Number(input.fps??24),width:Number(input.width??540),height:Number(input.height??960),duration:cursor,scenes};}

const params = new URLSearchParams(location.search);
const binary = atob(window.__TOONFORGE_PLAN_B64__ ?? params.get('plan'));
const planBytes = Uint8Array.from(binary, char => char.charCodeAt(0));
const plan = JSON.parse(new TextDecoder().decode(planBytes));
const timeline = buildTimeline(plan);
const canvas = document.querySelector('#stage');
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
const captionFont = '800 46px system-ui, sans-serif';
canvas.width = timeline.width; canvas.height = timeline.height;

const V = (x=0,y=0,z=0) => ({x,y,z});
const add = (a,b) => V(a.x+b.x,a.y+b.y,a.z+b.z);
const sub = (a,b) => V(a.x-b.x,a.y-b.y,a.z-b.z);
const mul = (a,k) => V(a.x*k,a.y*k,a.z*k);
const dot = (a,b) => a.x*b.x+a.y*b.y+a.z*b.z;
const cross = (a,b) => V(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const norm = a => {const n=Math.hypot(a.x,a.y,a.z)||1;return mul(a,1/n);};
const lerp = (a,b,t) => add(mul(a,1-t),mul(b,t));
const hexRgb = color => {
  if(Array.isArray(color))return color;
  const s=String(color??'#888888').replace('#','');
  if(s.length===3)return s.split('').map(c=>parseInt(c+c,16));
  const n=parseInt(s,16);return Number.isFinite(n)?[(n>>16)&255,(n>>8)&255,n&255]:[136,136,136];
};
const shade = (color,factor) => {const [r,g,b]=hexRgb(color);const f=Math.max(.28,Math.min(1.45,factor));return `rgb(${Math.min(255,Math.round(r*f))},${Math.min(255,Math.round(g*f))},${Math.min(255,Math.round(b*f))})`;};
const cameraDefaults = { from:V(4,4,9), to:V(0,1.3,0) };
const worldUp=V(0,1,0);

function cameraBasis(from,to){
  const forward=norm(sub(to,from));
  let right=norm(cross(forward,worldUp));
  if(Math.hypot(right.x,right.y,right.z)<.001)right=V(1,0,0);
  const up=norm(cross(right,forward));
  return {forward,right,up};
}
function project(point,camera){
  const rel=sub(point,camera.from);
  const depth=dot(rel,camera.basis.forward);
  if(depth<.08)return null;
  const focal=canvas.height/(2*Math.tan((camera.fov*Math.PI/180)/2));
  return {x:canvas.width/2+dot(rel,camera.basis.right)*focal/depth,y:canvas.height/2-dot(rel,camera.basis.up)*focal/depth,depth,scale:focal/depth};
}
function pushFace(faces,points,color,normal=V(0,1,0),extra={}){faces.push({points:points.map(p=>V(p.x,p.y,p.z)),color,normal,...extra});}
function box(faces,cx,cy,cz,sx,sy,sz,color){
  const x0=cx-sx/2,x1=cx+sx/2,y0=cy-sy/2,y1=cy+sy/2,z0=cz-sz/2,z1=cz+sz/2;
  const v=[V(x0,y0,z0),V(x1,y0,z0),V(x1,y1,z0),V(x0,y1,z0),V(x0,y0,z1),V(x1,y0,z1),V(x1,y1,z1),V(x0,y1,z1)];
  pushFace(faces,[v[0],v[1],v[2],v[3]],shade(color,.76),V(0,0,1));
  pushFace(faces,[v[5],v[4],v[7],v[6]],shade(color,.62),V(0,0,-1));
  pushFace(faces,[v[4],v[0],v[3],v[7]],shade(color,.84),V(-1,0,0));
  pushFace(faces,[v[1],v[5],v[6],v[2]],shade(color,1.12),V(1,0,0));
  pushFace(faces,[v[3],v[2],v[6],v[7]],shade(color,1.18),V(0,1,0));
  pushFace(faces,[v[4],v[5],v[1],v[0]],shade(color,.48),V(0,-1,0));
}
function cylinder(faces,x,y,z,r,h,color,sides=8){
  const bottom=[],top=[];
  for(let i=0;i<sides;i++){const a=i/sides*Math.PI*2;bottom.push(V(x+Math.cos(a)*r,y,z+Math.sin(a)*r));top.push(V(x+Math.cos(a)*r,y+h,z+Math.sin(a)*r));}
  pushFace(faces,top,color,V(0,1,0));
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides,n=norm(V(Math.cos((i+.5)/sides*Math.PI*2),0,Math.sin((i+.5)/sides*Math.PI*2)));
    pushFace(faces,[bottom[i],bottom[j],top[j],top[i]],shade(color,.72+Math.max(0,n.x*.25+n.z*.16)),n);
  }
}
function cone(faces,x,y,z,r,h,color,sides=9){
  const ring=[];for(let i=0;i<sides;i++){const a=i/sides*Math.PI*2;ring.push(V(x+Math.cos(a)*r,y,z+Math.sin(a)*r));}
  const tip=V(x,y+h,z);
  for(let i=0;i<sides;i++){const j=(i+1)%sides;const n=norm(cross(sub(ring[j],ring[i]),sub(tip,ring[i])));pushFace(faces,[ring[i],ring[j],tip],shade(color,.83+Math.max(0,n.x*.16+n.z*.12)),n);}
  pushFace(faces,ring.slice().reverse(),shade(color,.65),V(0,-1,0));
}
function addTree(faces,x,z,scale=1){
  cylinder(faces,x,0,z,.16*scale,1.4*scale,'#725033',7);
  cone(faces,x,.7*scale,z,.95*scale,1.5*scale,'#426c50');
  cone(faces,x,1.45*scale,z,.72*scale,1.4*scale,'#56815a');
  cone(faces,x,2.05*scale,z,.48*scale,1.05*scale,'#6c9463');
}
function addEnvironment(faces,sceneData){
  const env=sceneData.environment??{};
  // Ground slab, with perspective seams for scale and depth.
  pushFace(faces,[V(-45,0,-45),V(45,0,-45),V(45,0,45),V(-45,0,45)],env.ground??'#858b78',V(0,1,0));
  for(let x=-30;x<=30;x+=3)pushFace(faces,[V(x-.008,.006,-25),V(x+.008,.006,-25),V(x+.008,.006,25),V(x-.008,.006,25)],shade(env.ground??'#858b78',.87),V(0,1,0));
  for(let z=-24;z<=24;z+=3)pushFace(faces,[V(-30,.007,z-.008),V(30,.007,z-.008),V(30,.007,z+.008),V(-30,.007,z+.008)],shade(env.ground??'#858b78',.87),V(0,1,0));
  if(env.type==='street'){
    box(faces,0,2.6,-15,30,5.2,2.1,'#66717d');
    for(let i=0;i<8;i++){
      const x=-12+i*3.4,h=4.2+(i%3)*1.4;
      box(faces,x,h/2,-12,3,h,2.4,i%2?'#8c817a':'#777e87');
      for(let floor=0;floor<Math.floor(h/1.2);floor++)for(const side of [-.65,.65])box(faces,x+side,1+floor*1.15,-10.77,.42,.56,.035,'#e4c78e');
    }
  }else if(env.type==='room'){
    box(faces,0,3.6,-4,15,7.2,.25,env.wall??'#b49c82');
    box(faces,0,3.47,0,15,.16,9,'#5d5148');
    for(const x of [-4.3,4.3]){
      box(faces,x,2.15,-3.82,2.3,2.1,.06,'#557486');
      box(faces,x,2.15,-3.74,.1,2.2,.08,'#e9dbbc');
      box(faces,x,2.15,-3.74,2.4,.1,.08,'#e9dbbc');
    }
  }else if(env.type==='forest'){
    for(let i=0;i<19;i++)addTree(faces,(i%7-3)*4.3,-5-Math.floor(i/7)*4,.72+(i%3)*.15);
    // distant rock outcrops
    for(const [x,z,r] of [[-8,-10,1.4],[7,-13,1.8],[0,-17,2]])box(faces,x,r*.35,z,r*1.7,r*.7,r,'#626d66');
  }else{
    for(const [x,z,w,h,c] of [[-9,-13,6,3,'#71887a'],[0,-17,8,4,'#879483'],[9,-13,6,3.4,'#697f78']])box(faces,x,h/2,z,w,h,1,c);
  }
}
function addProp(faces,prop){
  const [x,y,z]=prop.position??[0,0,-1];
  if(prop.type==='crate'){
    box(faces,x,y+.43,z,1,.86,.86,prop.color??'#987044');
    box(faces,x,y+.2,z+.445,1.04,.08,.07,'#57402d');box(faces,x,y+.65,z+.445,1.04,.08,.07,'#57402d');
  }else if(prop.type==='bench'){
    box(faces,x,y+.68,z,1.9,.16,.55,'#825634');box(faces,x,y+1.02,z-.15,1.9,.16,.25,'#825634');
    for(const dx of [-.7,.7])box(faces,x+dx,y+.32,z,.13,.65,.15,'#343943');
  }else if(prop.type==='streetlamp'){
    cylinder(faces,x,y,z,.06,3.1,'#343c45',8);box(faces,x+.36,y+3.08,z,.82,.09,.1,'#343c45');
    pushFace(faces,[V(x+.54,y+2.98,z-.08),V(x+.86,y+2.98,z-.08),V(x+.86,y+3.14,z-.08),V(x+.54,y+3.14,z-.08)],'#ffe7a0',V(0,0,1));
  }else if(prop.type==='tree')addTree(faces,x,z,prop.scale??1);
  else if(prop.type==='sign'){
    cylinder(faces,x,y,z,.045,1.5,'#55504a',7);box(faces,x,y+1.72,z,1,.55,.1,prop.color??'#34566d');
  }else if(prop.type==='table'){
    box(faces,x,y+.8,z,1.5,.14,.9,'#8b5e3d');for(const dx of [-.62,.62])for(const dz of [-.32,.32])box(faces,x+dx,y+.4,z+dz,.1,.8,.1,'#765035');
  }else box(faces,x,y+.35,z,.7,.7,.7,prop.color??'#bd8450');
}
const prepared=timeline.scenes.map(scene=>{
  const faces=[];addEnvironment(faces,scene);(scene.props??[]).forEach(p=>addProp(faces,p));
  return {data:scene,faces};
});

function drawWorld(scene, camera){
  const projected=[];
  for(const face of scene.faces){
    const points=face.points.map(p=>project(p,camera));
    if(points.some(p=>!p))continue;
    const depth=points.reduce((sum,p)=>sum+p.depth,0)/points.length;
    const light=norm(V(-.42,.82,.38));
    const factor=.62+Math.max(0,dot(norm(face.normal),light))*.55;
    projected.push({points,color:shade(face.color,factor),depth});
  }
  projected.sort((a,b)=>b.depth-a.depth);
  for(const p of projected){
    ctx.beginPath();ctx.moveTo(p.points[0].x,p.points[0].y);for(let i=1;i<p.points.length;i++)ctx.lineTo(p.points[i].x,p.points[i].y);
    ctx.closePath();ctx.fillStyle=p.color;ctx.fill();ctx.strokeStyle='rgba(20,26,30,.11)';ctx.lineWidth=1;ctx.stroke();
  }
}
function drawCharacter(character,localTime,globalTime,camera,activeCaption){
  const origin=character.position??[0,0,0],end=character.endPosition;
  const travel=end?Math.min(1,Math.max(0,localTime/Math.max(.1,character.travelDuration??2.5))):0;
  const wx=end?origin[0]+(end[0]-origin[0])*travel:origin[0];
  const wz=end?origin[2]+(end[2]-origin[2])*travel:origin[2];
  const walk=character.action==='walk'||character.action==='run';
  const phase=localTime*(character.action==='run'?9:5.4)+(character.phase??0);
  const bob=walk?Math.abs(Math.sin(phase))*.075:Math.sin(localTime*2.4)*.018;
  const projected=project(V(wx,(origin[1]??0)+bob,wz),camera);if(!projected)return;
  const scale=projected.scale*2.65;
  const charHeight=scale*768/768;
  ctx.save();ctx.translate(projected.x,projected.y-charHeight);ctx.scale(scale,scale);
  const skin=character.skin??'#f4eadc',shirt=character.shirt??'#3e7896',pants=character.pants??'#273448',ink='#24212a';
  const swing=walk?Math.sin(phase)*.22:Math.sin(localTime*1.8)*.018;
  // Ground shadow: soft contact makes the flat character sit inside the 3D set.
  ctx.restore();
  ctx.save();ctx.translate(projected.x,projected.y);ctx.scale(scale,scale);
  ctx.fillStyle='rgba(7,10,13,.32)';ctx.beginPath();ctx.ellipse(0,.02,.62,.13,0,0,Math.PI*2);ctx.fill();ctx.restore();
  ctx.save();ctx.translate(projected.x,projected.y-charHeight);ctx.scale(scale,scale);
  ctx.lineCap='round';ctx.lineJoin='round';
  // Legs and shoes.
  ctx.lineWidth=.19;ctx.strokeStyle=ink;
  for(const side of [-1,1]){const x=side*.2,legSwing=side*swing;ctx.beginPath();ctx.moveTo(x,.69);ctx.lineTo(x+legSwing,.95);ctx.stroke();ctx.strokeStyle=pants;ctx.lineWidth=.12;ctx.beginPath();ctx.moveTo(x,.69);ctx.lineTo(x+legSwing,.95);ctx.stroke();ctx.strokeStyle=ink;ctx.lineWidth=.19;ctx.fillStyle='#25252b';ctx.beginPath();ctx.ellipse(x+legSwing-.045,.97,.14,.055,-.08,0,Math.PI*2);ctx.fill();}
  // Arms behind torso.
  for(const side of [-1,1]){const shoulder=side*.28,hand=side*(.48+swing*.55),handY=.52+(walk?Math.cos(phase)*.09:0)+(character.expression==='scared'?.04:0);ctx.strokeStyle=ink;ctx.lineWidth=.18;ctx.beginPath();ctx.moveTo(shoulder,.43);ctx.lineTo(hand,handY);ctx.stroke();ctx.strokeStyle=shirt;ctx.lineWidth=.115;ctx.stroke();ctx.fillStyle=skin;ctx.beginPath();ctx.arc(hand,handY,.07,0,Math.PI*2);ctx.fill();}
  // Body, neck, head.
  ctx.fillStyle=ink;ctx.beginPath();ctx.roundRect(-.36,.34,.72,.4,.16);ctx.fill();ctx.fillStyle=shirt;ctx.beginPath();ctx.roundRect(-.32,.36,.64,.36,.13);ctx.fill();
  ctx.fillStyle=skin;ctx.fillRect(-.075,.27,.15,.14);
  ctx.fillStyle=ink;ctx.beginPath();ctx.ellipse(0,.17,.39,.4,0,0,Math.PI*2);ctx.fill();ctx.fillStyle=skin;ctx.beginPath();ctx.ellipse(0,.16,.36,.37,0,0,Math.PI*2);ctx.fill();
  if(character.hair!=='none'){ctx.fillStyle=character.hairColor??'#322723';ctx.beginPath();ctx.moveTo(-.35,.12);ctx.quadraticCurveTo(-.34,-.24,0,-.25);ctx.quadraticCurveTo(.34,-.23,.36,.12);ctx.quadraticCurveTo(.16,-.05,0,-.05);ctx.quadraticCurveTo(-.18,-.05,-.35,.12);ctx.fill();}
  // Face / expression.
  ctx.strokeStyle=ink;ctx.lineWidth=.035;const tilt=character.expression==='angry'?.04:character.expression==='sad'?-.02:0;
  ctx.beginPath();ctx.moveTo(-.23,.1-tilt);ctx.lineTo(-.1,.12+tilt);ctx.stroke();ctx.beginPath();ctx.moveTo(.1,.12+tilt);ctx.lineTo(.23,.1-tilt);ctx.stroke();
  ctx.fillStyle='#17171b';ctx.beginPath();ctx.ellipse(-.14,.19,.035,.05,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(.14,.19,.035,.05,0,0,Math.PI*2);ctx.fill();
  const talking=Array.isArray(character.speech)?character.speech.some(span=>localTime>=Number(Array.isArray(span)?span[0]:span.start)&&localTime<Number(Array.isArray(span)?span[1]:span.end)):typeof character.speaking==='boolean'?character.speaking:activeCaption?true:(character.autoSpeak!==false&&Math.sin(globalTime*11.5)>.25);
  if(talking&&Math.abs(Math.sin(globalTime*15.7))>.3){ctx.fillStyle='#7f2632';ctx.beginPath();ctx.ellipse(0,.29,.07,.055+Math.abs(Math.sin(globalTime*15.7))*.025,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=.018;ctx.stroke();}
  else{ctx.strokeStyle=ink;ctx.lineWidth=.025;ctx.beginPath();ctx.moveTo(-.07,.29);ctx.quadraticCurveTo(0,character.expression==='sad'?.25:.34,.07,.29);ctx.stroke();}
  ctx.restore();
}
function drawCaption(caption){
  if(!caption)return;
  const maxWidth=canvas.width*.84;let fontSize=Math.round(canvas.width*.062);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`900 ${fontSize}px system-ui, sans-serif`;
  while(ctx.measureText(caption.text).width>maxWidth&&fontSize>20){fontSize-=2;ctx.font=`900 ${fontSize}px system-ui, sans-serif`;}
  const lines=[];let line='';for(const word of caption.text.split(/\s+/)){const test=line?`${line} ${word}`:word;if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word;}else line=test;}if(line)lines.push(line);
  const lineHeight=fontSize*1.15,y=canvas.height*.84-(lines.length-1)*lineHeight/2;
  ctx.lineJoin='round';ctx.strokeStyle='rgba(10,12,15,.9)';ctx.lineWidth=Math.max(4,fontSize*.12);ctx.fillStyle='#fff';
  lines.forEach((text,i)=>{ctx.strokeText(text,canvas.width/2,y+i*lineHeight,maxWidth);ctx.fillText(text,canvas.width/2,y+i*lineHeight,maxWidth);});
}
function renderFrame(time){
  const t=Math.max(0,Math.min(timeline.duration,time));
  const scene=prepared.find(s=>t>=s.data.start&&t<s.data.end)??prepared.at(-1);
  const d=scene.data,local=t-d.start,cam=d.camera??{};
  const from0=cam.from??[4.7,3.5,8.8],to0=cam.to??[0,1.3,0],from1=cam.endFrom??from0,to1=cam.endTo??to0;
  const u=Math.min(1,Math.max(0,local/Math.max(.1,cam.duration??d.duration))),eased=u*u*(3-2*u);
  const from=lerp(V(...from0),V(...from1),eased);from.x+=Math.sin(t*.7)*(cam.drift??.04);
  const to=lerp(V(...to0),V(...to1),eased);
  const camera={from,to,basis:cameraBasis(from,to),fov:cam.fov??42};
  const sky=hexRgb(d.environment?.sky??'#9aaeb8');
  const gradient=ctx.createLinearGradient(0,0,0,canvas.height);gradient.addColorStop(0,shade(sky,1.08));gradient.addColorStop(.66,shade(sky,.86));gradient.addColorStop(1,shade(sky,.65));
  ctx.fillStyle=gradient;ctx.fillRect(0,0,canvas.width,canvas.height);
  drawWorld(scene,camera);
  const caption=(d.captions??[]).find(c=>local>=Number(c.start)&&local<Number(c.end));
  d.characters?.forEach(character=>drawCharacter(character,local,t,camera,caption));
  drawCaption(caption);
  // Short fade between scenes; no static slideshow transitions.
  const fd=Number(d.transition?.duration??.22);
  const fi=d.index===0?0:Math.max(0,1-local/fd);
  const fo=d.index===timeline.scenes.length-1?0:Math.max(0,1-(d.duration-local)/fd);
  const alpha=Math.max(fi,fo)*.72;if(alpha>0){ctx.fillStyle=`rgba(4,7,12,${alpha})`;ctx.fillRect(0,0,canvas.width,canvas.height);}
  return true;
}
window.renderFrame=renderFrame;
window.toonforgeReady=true;
renderFrame(0);
