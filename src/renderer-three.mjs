import * as THREE from 'three';

function buildTimeline(input){let cursor=0;const scenes=input.scenes.map((scene,index)=>{const row={...scene,index,start:cursor,end:cursor+Number(scene.duration)};cursor=row.end;return row;});return{fps:Number(input.fps??24),width:Number(input.width??540),height:Number(input.height??960),duration:cursor,scenes};}

const binary = atob(window.__TOONFORGE_PLAN_B64__ ?? new URLSearchParams(location.search).get('plan'));
const planBytes = Uint8Array.from(binary, char => char.charCodeAt(0));
const plan = JSON.parse(new TextDecoder().decode(planBytes));
const timeline = buildTimeline(plan);

const webgl = document.querySelector('#stage3d');
const overlay = document.querySelector('#stage2d');
const octx = overlay.getContext('2d');
webgl.width = overlay.width = timeline.width;
webgl.height = overlay.height = timeline.height;

const renderer = new THREE.WebGLRenderer({ canvas: webgl, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(timeline.width, timeline.height, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, timeline.width / timeline.height, 0.1, 120);

const hemi = new THREE.HemisphereLight(0xddeeff, 0x889966, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 1.15);
sun.position.set(-8, 14, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -20; sun.shadow.camera.right = 20;
sun.shadow.camera.top = 20; sun.shadow.camera.bottom = -20;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 60;
scene.add(sun);
scene.add(sun.target);

const V = (x=0,y=0,z=0) => ({x,y,z});
const lerp = (a,b,t) => ({x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t, z:a.z+(b.z-a.z)*t});
const hex = (c, fallback=0x888888) => {
  if (typeof c === 'number') return c;
  const s = String(c ?? '').trim();
  if (s.startsWith('#')) return parseInt(s.slice(1), 16) || fallback;
  return fallback;
};
const mat = (color, opts={}) => new THREE.MeshStandardMaterial({ color: hex(color), roughness: 0.85, metalness: 0.05, ...opts });

function box(w,h,d,color,opts={}){ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat(color,opts)); m.castShadow=true; m.receiveShadow=true; return m; }
function cyl(rt,rb,h,color,opts={}){ const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,10), mat(color,opts)); m.castShadow=true; m.receiveShadow=true; return m; }
function cone(r,h,color,opts={}){ const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,10), mat(color,opts)); m.castShadow=true; m.receiveShadow=true; return m; }

function addTree(group,x,z,scale=1){
  const trunk = cyl(.16*scale,.18*scale,1.4*scale,'#725033');
  trunk.position.set(x, .7*scale, z); group.add(trunk);
  const c1 = cone(.95*scale,1.5*scale,'#426c50'); c1.position.set(x, 1.45*scale, z); group.add(c1);
  const c2 = cone(.72*scale,1.4*scale,'#56815a'); c2.position.set(x, 2.2*scale, z); group.add(c2);
  const c3 = cone(.48*scale,1.05*scale,'#6c9463'); c3.position.set(x, 2.8*scale, z); group.add(c3);
}

function addProp(group, prop){
  const [x,y,z]=prop.position??[0,0,-1];
  if(prop.type==='crate'){
    const b=box(1,.86,.86, prop.color??'#987044'); b.position.set(x,y+.43,z); group.add(b);
    const s1=box(1.04,.08,.07,'#57402d'); s1.position.set(x,y+.2,z+.445); group.add(s1);
    const s2=box(1.04,.08,.07,'#57402d'); s2.position.set(x,y+.65,z+.445); group.add(s2);
  } else if(prop.type==='bench'){
    const seat=box(1.9,.16,.55,'#825634'); seat.position.set(x,y+.68,z); group.add(seat);
    const back=box(1.9,.16,.25,'#825634'); back.position.set(x,y+1.02,z-.15); group.add(back);
    for(const dx of [-.7,.7]){ const leg=box(.13,.65,.15,'#343943'); leg.position.set(x+dx,y+.32,z); group.add(leg); }
  } else if(prop.type==='streetlamp'){
    const pole=cyl(.06,.07,3.1,'#343c45'); pole.position.set(x,y+1.55,z); group.add(pole);
    const arm=box(.82,.09,.1,'#343c45'); arm.position.set(x+.36,y+3.08,z); group.add(arm);
    const lamp=box(.24,.18,.16,'#ffe7a0',{emissive:0xffe7a0,emissiveIntensity:1.2,roughness:0.3}); lamp.position.set(x+.72,y+2.98,z); group.add(lamp);
    const light=new THREE.PointLight(0xffe7a0, 1.5, 8); light.position.set(x+.72,y+2.7,z); group.add(light);
  } else if(prop.type==='tree'){
    addTree(group,x,z,prop.scale??1);
  } else if(prop.type==='sign'){
    const pole=cyl(.045,.045,1.5,'#55504a'); pole.position.set(x,y+.75,z); group.add(pole);
    const board=box(1,.55,.1,prop.color??'#34566d'); board.position.set(x,y+1.72,z); group.add(board);
  } else if(prop.type==='table'){
    const top=box(1.5,.14,.9,'#8b5e3d'); top.position.set(x,y+.8,z); group.add(top);
    for(const dx of [-.62,.62]) for(const dz of [-.32,.32]){ const leg=box(.1,.8,.1,'#765035'); leg.position.set(x+dx,y+.4,z+dz); group.add(leg); }
  } else {
    const b=box(.7,.7,.7,prop.color??'#bd8450'); b.position.set(x,y+.35,z); group.add(b);
  }
}

function buildEnvironment(sceneData){
  const group = new THREE.Group();
  const env = sceneData.environment ?? {};
  const groundColor = env.ground ?? '#858b78';
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90,90), mat(groundColor,{roughness:1}));
  ground.rotation.x = -Math.PI/2;
  ground.receiveShadow = true;
  group.add(ground);

  // subtle grid lines
  const grid = new THREE.GridHelper(60, 20, 0x000000, 0x000000);
  grid.material.transparent = true; grid.material.opacity = 0.08;
  grid.position.y = 0.01;
  group.add(grid);

  if(env.type==='street'){
    const road = new THREE.Mesh(new THREE.PlaneGeometry(8,60), mat('#5a5f66',{roughness:0.95}));
    road.rotation.x = -Math.PI/2; road.position.set(0,0.015,0); road.receiveShadow=true; group.add(road);
    for(let i=-6;i<=6;i++){ const dash=box(.18,.02,1.2,'#d8d2b8'); dash.position.set(0,0.02,i*4); dash.receiveShadow=true; group.add(dash); }
    const wall = box(30,5.2,2.1,'#66717d'); wall.position.set(0,2.6,-15); group.add(wall);
    for(let i=0;i<8;i++){
      const x=-12+i*3.4, h=4.2+(i%3)*1.4;
      const b=box(3,h,2.4,i%2?'#8c817a':'#777e87'); b.position.set(x,h/2,-12); group.add(b);
      for(let floor=0;floor<Math.floor(h/1.2);floor++) for(const side of [-.65,.65]){
        const win=box(.42,.56,.06,'#e4c78e',{emissive:0xe4c78e,emissiveIntensity:0.25,roughness:0.3});
        win.position.set(x+side,1+floor*1.15,-10.77); group.add(win);
      }
    }
  } else if(env.type==='room'){
    const wall = box(15,7.2,.25, env.wall??'#b49c82'); wall.position.set(0,3.6,-4); group.add(wall);
    const left = box(.25,7.2,9, env.wall??'#b49c82'); left.position.set(-7.5,3.6,0); group.add(left);
    const right= box(.25,7.2,9, env.wall??'#b49c82'); right.position.set(7.5,3.6,0); group.add(right);
    const ceil = box(15,.16,9,'#5d5148'); ceil.position.set(0,7.2,0); ceil.receiveShadow=true; group.add(ceil);
    for(const x of [-4.3,4.3]){
      const frame=box(2.3,2.1,.06,'#557486',{roughness:0.4,metalness:0.1}); frame.position.set(x,2.15,-3.82); group.add(frame);
      const pane=box(2.0,1.8,.04,'#a8d4ea',{transparent:true,opacity:0.25,roughness:0.1,metalness:0.1}); pane.position.set(x,2.15,-3.8); group.add(pane);
      const barV=box(.1,2.2,.08,'#e9dbbc'); barV.position.set(x,2.15,-3.74); group.add(barV);
      const barH=box(2.4,.1,.08,'#e9dbbc'); barH.position.set(x,2.15,-3.74); group.add(barH);
    }
  } else if(env.type==='forest'){
    for(let i=0;i<19;i++) addTree(group,(i%7-3)*4.3,-5-Math.floor(i/7)*4,.72+(i%3)*.15);
    for(const [x,z,r] of [[-8,-10,1.4],[7,-13,1.8],[0,-17,2]]){
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r*.8,0), mat('#626d66',{roughness:1}));
      rock.position.set(x,r*.35,z); rock.scale.set(1.2,.5,1); rock.castShadow=true; rock.receiveShadow=true; group.add(rock);
    }
  } else {
    for(const [x,z,w,h,c] of [[-9,-13,6,3,'#71887a'],[0,-17,8,4,'#879483'],[9,-13,6,3.4,'#697f78']]){
      const b=box(w,h,1,c); b.position.set(x,h/2,z); group.add(b);
    }
  }

  (sceneData.props ?? []).forEach(p => addProp(group, p));
  return group;
}

const sceneGroups = timeline.scenes.map(s => {
  const g = buildEnvironment(s);
  g.visible = false;
  scene.add(g);
  return { data: s, group: g };
});

// ---- 2D overlay: characters/captions/fade (same visual language as 2.5D) ----
function projectPoint(wx,wy,wz){
  const v = new THREE.Vector3(wx,wy,wz);
  const projected = v.clone().project(camera);
  const camSpace = v.clone().applyMatrix4(camera.matrixWorldInverse);
  const depth = -camSpace.z;
  if(depth <= 0.05) return null;
  const focal = overlay.height / (2 * Math.tan((camera.fov * Math.PI/180) / 2));
  return { x:(projected.x*0.5+0.5)*overlay.width, y:(-projected.y*0.5+0.5)*overlay.height, depth, scale: focal / depth };
}
function drawCharacter(character,localTime,globalTime,activeCaption){
  const origin=character.position??[0,0,0],end=character.endPosition;
  const travel=end?Math.min(1,Math.max(0,localTime/Math.max(.1,character.travelDuration??2.5))):0;
  const wx=end?origin[0]+(end[0]-origin[0])*travel:origin[0];
  const wz=end?origin[2]+(end[2]-origin[2])*travel:origin[2];
  const walk=character.action==='walk'||character.action==='run';
  const phase=localTime*(character.action==='run'?9:5.4)+(character.phase??0);
  const bob=walk?Math.abs(Math.sin(phase))*.075:Math.sin(localTime*2.4)*.018;
  const projected=projectPoint(wx,(origin[1]??0)+bob,wz);if(!projected)return;
  const scale=projected.scale*2.65;
  const charHeight=scale;
  octx.save();octx.translate(projected.x,projected.y-charHeight);octx.scale(scale,scale);
  const skin=character.skin??'#f4eadc',shirt=character.shirt??'#3e7896',pants=character.pants??'#273448',ink='#24212a';
  const swing=walk?Math.sin(phase)*.22:Math.sin(localTime*1.8)*.018;
  // Ground shadow: soft contact makes the flat character sit inside the 3D set.
  octx.restore();
  octx.save();octx.translate(projected.x,projected.y);octx.scale(scale,scale);
  octx.fillStyle='rgba(7,10,13,.32)';octx.beginPath();octx.ellipse(0,.02,.62,.13,0,0,Math.PI*2);octx.fill();octx.restore();
  octx.save();octx.translate(projected.x,projected.y-charHeight);octx.scale(scale,scale);
  octx.lineCap='round';octx.lineJoin='round';
  // Legs and shoes.
  octx.lineWidth=.19;octx.strokeStyle=ink;
  for(const side of [-1,1]){const x=side*.2,legSwing=side*swing;octx.beginPath();octx.moveTo(x,.69);octx.lineTo(x+legSwing,.95);octx.stroke();octx.strokeStyle=pants;octx.lineWidth=.12;octx.beginPath();octx.moveTo(x,.69);octx.lineTo(x+legSwing,.95);octx.stroke();octx.strokeStyle=ink;octx.lineWidth=.19;octx.fillStyle='#25252b';octx.beginPath();octx.ellipse(x+legSwing-.045,.97,.14,.055,-.08,0,Math.PI*2);octx.fill();}
  // Arms behind torso.
  for(const side of [-1,1]){const shoulder=side*.28,hand=side*(.48+swing*.55),handY=.52+(walk?Math.cos(phase)*.09:0)+(character.expression==='scared'?.04:0);octx.strokeStyle=ink;octx.lineWidth=.18;octx.beginPath();octx.moveTo(shoulder,.43);octx.lineTo(hand,handY);octx.stroke();octx.strokeStyle=shirt;octx.lineWidth=.115;octx.stroke();octx.fillStyle=skin;octx.beginPath();octx.arc(hand,handY,.07,0,Math.PI*2);octx.fill();}
  // Body, neck, head.
  octx.fillStyle=ink;octx.beginPath();octx.roundRect(-.36,.34,.72,.4,.16);octx.fill();octx.fillStyle=shirt;octx.beginPath();octx.roundRect(-.32,.36,.64,.36,.13);octx.fill();
  octx.fillStyle=skin;octx.fillRect(-.075,.27,.15,.14);
  octx.fillStyle=ink;octx.beginPath();octx.ellipse(0,.17,.39,.4,0,0,Math.PI*2);octx.fill();octx.fillStyle=skin;octx.beginPath();octx.ellipse(0,.16,.36,.37,0,0,Math.PI*2);octx.fill();
  if(character.hair!=='none'){octx.fillStyle=character.hairColor??'#322723';octx.beginPath();octx.moveTo(-.35,.12);octx.quadraticCurveTo(-.34,-.24,0,-.25);octx.quadraticCurveTo(.34,-.23,.36,.12);octx.quadraticCurveTo(.16,-.05,0,-.05);octx.quadraticCurveTo(-.18,-.05,-.35,.12);octx.fill();}
  // Face / expression.
  octx.strokeStyle=ink;octx.lineWidth=.035;const tilt=character.expression==='angry'?.04:character.expression==='sad'?-.02:0;
  octx.beginPath();octx.moveTo(-.23,.1-tilt);octx.lineTo(-.1,.12+tilt);octx.stroke();octx.beginPath();octx.moveTo(.1,.12+tilt);octx.lineTo(.23,.1-tilt);octx.stroke();
  octx.fillStyle='#17171b';octx.beginPath();octx.ellipse(-.14,.19,.035,.05,0,0,Math.PI*2);octx.fill();octx.beginPath();octx.ellipse(.14,.19,.035,.05,0,0,Math.PI*2);octx.fill();
  const talking=Array.isArray(character.speech)?character.speech.some(span=>localTime>=Number(Array.isArray(span)?span[0]:span.start)&&localTime<Number(Array.isArray(span)?span[1]:span.end)):typeof character.speaking==='boolean'?character.speaking:activeCaption?true:(character.autoSpeak!==false&&Math.sin(globalTime*11.5)>.25);
  if(talking&&Math.abs(Math.sin(globalTime*15.7))>.3){octx.fillStyle='#7f2632';octx.beginPath();octx.ellipse(0,.29,.07,.055+Math.abs(Math.sin(globalTime*15.7))*.025,0,0,Math.PI*2);octx.fill();octx.strokeStyle=ink;octx.lineWidth=.018;octx.stroke();}
  else{octx.strokeStyle=ink;octx.lineWidth=.025;octx.beginPath();octx.moveTo(-.07,.29);octx.quadraticCurveTo(0,character.expression==='sad'?.25:.34,.07,.29);octx.stroke();}
  octx.restore();
}

function drawCaption(caption){
  if(!caption) return;
  const maxWidth=overlay.width*.84; let fontSize=Math.round(overlay.width*.062);
  octx.textAlign='center'; octx.textBaseline='middle'; octx.font=`900 ${fontSize}px system-ui, sans-serif`;
  while(octx.measureText(caption.text).width>maxWidth&&fontSize>20){fontSize-=2;octx.font=`900 ${fontSize}px system-ui, sans-serif`;}
  const lines=[]; let line=''; for(const word of caption.text.split(/\s+/)){const test=line?`${line} ${word}`:word; if(octx.measureText(test).width>maxWidth&&line){lines.push(line);line=word;} else line=test;} if(line) lines.push(line);
  const lineHeight=fontSize*1.15,y=overlay.height*.84-(lines.length-1)*lineHeight/2;
  octx.lineJoin='round'; octx.strokeStyle='rgba(10,12,15,.9)'; octx.lineWidth=Math.max(4,fontSize*.12); octx.fillStyle='#fff';
  lines.forEach((text,i)=>{octx.strokeText(text,overlay.width/2,y+i*lineHeight,maxWidth); octx.fillText(text,overlay.width/2,y+i*lineHeight,maxWidth);});
}

function renderFrame(time){
  const t=Math.max(0,Math.min(timeline.duration, time));
  const sceneEntry = sceneGroups.find(s=>t>=s.data.start&&t<s.data.end) ?? sceneGroups.at(-1);
  sceneGroups.forEach(s => { s.group.visible = (s === sceneEntry); });
  const d = sceneEntry.data;
  const local = t - d.start;
  const cam = d.camera ?? {};
  const from0 = cam.from ?? [4.7,3.5,8.8], to0 = cam.to ?? [0,1.3,0];
  const from1 = cam.endFrom ?? from0, to1 = cam.endTo ?? to0;
  const u = Math.min(1, Math.max(0, local/Math.max(.1, cam.duration ?? d.duration)));
  const eased = u*u*(3-2*u);
  const from = lerp(V(...from0), V(...from1), eased);
  from.x += Math.sin(t*.7) * (cam.drift ?? .04);
  const to = lerp(V(...to0), V(...to1), eased);
  camera.fov = cam.fov ?? 42;
  camera.aspect = overlay.width / overlay.height;
  camera.position.set(from.x, from.y, from.z);
  camera.lookAt(to.x, to.y, to.z);
  camera.updateProjectionMatrix();

  const sky = hex(d.environment?.sky ?? '#9aaeb8');
  scene.background = new THREE.Color(sky);
  scene.fog = new THREE.Fog(sky, 18, 55);

  renderer.render(scene, camera);

  // overlay
  octx.clearRect(0,0,overlay.width,overlay.height);
  const caption = (d.captions ?? []).find(c => local >= Number(c.start) && local < Number(c.end));
  d.characters?.forEach(character => drawCharacter(character, local, t, caption));
  drawCaption(caption);
  const fd = Number(d.transition?.duration ?? .22);
  const fi = d.index===0 ? 0 : Math.max(0, 1-local/fd);
  const fo = d.index===timeline.scenes.length-1 ? 0 : Math.max(0, 1-(d.duration-local)/fd);
  const alpha = Math.max(fi,fo)*.72;
  if(alpha>0){ octx.fillStyle=`rgba(4,7,12,${alpha})`; octx.fillRect(0,0,overlay.width,overlay.height); }
  return true;
}

window.renderFrame = renderFrame;
window.toonforgeReady = true;
renderFrame(0);
