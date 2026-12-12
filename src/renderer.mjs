import { resolveStyle } from './styles.mjs';
import { drawCharacter2D, drawCaption2D, drawGrade2D } from './character-2d.mjs';
import { collectImageAssets, preloadImages, imageFor, drawCover, drawBillboard } from './asset-loader.mjs';
import { resolveLighting } from './lighting.mjs';
import { resolveCameraFrame } from './camera.mjs';
import { drawEffects2D } from './effects.mjs';
import { sampleCharacterChoreography } from './choreography.mjs';
function buildTimeline(input){let cursor=0;const scenes=input.scenes.map((scene,index)=>{const row={...scene,index,start:cursor,end:cursor+Number(scene.duration)};cursor=row.end;return row;});return{fps:Number(input.fps??24),width:Number(input.width??540),height:Number(input.height??960),duration:cursor,scenes};}

const params = new URLSearchParams(location.search);
const binary = atob(window.__TOONFORGE_PLAN_B64__ ?? params.get('plan'));
const planBytes = Uint8Array.from(binary, char => char.charCodeAt(0));
const plan = JSON.parse(new TextDecoder().decode(planBytes));
const timeline = buildTimeline(plan);
const style = resolveStyle(plan);
const assetImages = await preloadImages(collectImageAssets(plan));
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

function cameraBasis(from,to,roll=0){
  const forward=norm(sub(to,from));
  let right=norm(cross(forward,worldUp));
  if(Math.hypot(right.x,right.y,right.z)<.001)right=V(1,0,0);
  let up=norm(cross(right,forward));
  if(roll){const c=Math.cos(roll),s=Math.sin(roll);const r=add(mul(right,c),mul(up,s));const u=sub(mul(up,c),mul(right,s));right=norm(r);up=norm(u);}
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
    box(faces,0,.05,-6,30,.1,5,'#9a958c');
    for(let z=-9;z<=9;z+=3)pushFace(faces,[V(-.08,.012,z),V(.08,.012,z),V(.08,.012,z+1.4),V(-.08,.012,z+1.4)],'#d8c46a',V(0,1,0));
    for(let i=0;i<8;i++){
      const x=-12+i*3.4,h=4.2+(i%3)*1.4;
      box(faces,x,h/2,-12,3,h,2.4,i%2?'#8c817a':'#777e87');
      for(let floor=0;floor<Math.floor(h/1.2);floor++)for(const side of [-.65,.65])box(faces,x+side,1+floor*1.15,-10.77,.42,.56,.035,'#e4c78e');
    }
    cylinder(faces,2.4,0,1.4,.12,.5,'#b84a3f',8);
    pushFace(faces,[V(2.28,.5,1.28),V(2.52,.5,1.28),V(2.52,.5,1.52),V(2.28,.5,1.52)],'#b84a3f',V(0,1,0));
  }else if(env.type==='room'){
    const wall=env.wall??'#b49c82';
    box(faces,0,3.6,-4,15,7.2,.25,wall);
    box(faces,0,3.47,0,15,.16,9,'#5d5148');
    box(faces,0,.1,-3.87,15,.2,.1,shade(wall,.62));
    // Rug
    pushFace(faces,[V(-2.6,.012,-.4),V(2.6,.012,-.4),V(2.6,.012,2.2),V(-2.6,.012,2.2)],'#7a4f4a',V(0,1,0));
    pushFace(faces,[V(-2.2,.013,-.2),V(2.2,.013,-.2),V(2.2,.013,2.0),V(-2.2,.013,2.0)],'#8f625b',V(0,1,0));
    for(const x of [-4.3,4.3]){
      box(faces,x,2.15,-3.82,2.3,2.1,.06,'#557486');
      box(faces,x,2.15,-3.74,.1,2.2,.08,'#e9dbbc');
      box(faces,x,2.15,-3.74,2.4,.1,.08,'#e9dbbc');
    }
    // Posters
    for(const [px,py,w,h,c] of [[-2.4,2.9,1.3,1.7,'#e0b56a'],[.9,2.1,1.1,1.4,'#8fb4c9'],[2.9,3.1,.9,1.1,'#c9857a']]){
      box(faces,px,py,-3.84,w,h,.06,'#2f2a26');
      pushFace(faces,[V(px-w/2+.07,py-h/2+.07,-3.8),V(px+w/2-.07,py-h/2+.07,-3.8),V(px+w/2-.07,py+h/2-.07,-3.8),V(px-w/2+.07,py+h/2-.07,-3.8)],c,V(0,0,1));
    }
    // Shelf with clutter
    box(faces,-5.6,2.3,-3.8,2.4,.1,.5,'#6b4a2f');
    for(const [dx,dy,w,h,c] of [[-.8,.25,.35,.5,'#8fc7b2'],[0,.2,.3,.4,'#e0b56a'],[.7,.3,.45,.6,'#c46a5a']]) box(faces,-5.6+dx,2.35+dy/2,-3.8,w,h,.22,c);
    // Ceiling lamp
    box(faces,0,6.9,0,.08,.7,.08,'#3a3632');
    box(faces,0,6.45,0,1.0,.28,1.0,'#4a4640');
    pushFace(faces,[V(-.42,6.3,-.42),V(.42,6.3,-.42),V(.42,6.3,.42),V(-.42,6.3,.42)],'#fff1c4',V(0,-1,0));
  }else if(env.type==='forest'){
    for(let i=0;i<19;i++)addTree(faces,(i%7-3)*4.3,-5-Math.floor(i/7)*4,.72+(i%3)*.15);
    for(const [x,z,r] of [[-6,-3,0.6],[-4.6,-4,0.45],[5.6,-3.2,0.55],[4.6,-4.4,0.4]]){ cone(faces,x,0,z,r,r*1.2,'#3f6b4a',8); cone(faces,x,0,z,r*.7,r*.9,'#4f7d58',8); }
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
  }else if(prop.type==='portal'){
    const c=prop.color??'#58f7a8';
    box(faces,x,y+1.35,z,1.7,2.7,.16,shade(c,.45));
    pushFace(faces,[V(x-.66,y+.18,z+.09),V(x+.66,y+.18,z+.09),V(x+.66,y+2.46,z+.09),V(x-.66,y+2.46,z+.09)],c,V(0,0,1));
    pushFace(faces,[V(x-.34,y+.52,z+.1),V(x+.34,y+.52,z+.1),V(x+.34,y+2.08,z+.1),V(x-.34,y+2.08,z+.1)],shade(c,1.28),V(0,0,1));
  }else if(prop.type==='router'){
    box(faces,x,y+.11,z,.52,.18,.32,'#262b33');
    for(const dx of [-.16,.16])cylinder(faces,x+dx,y+.2,z-.03,.018,.38,'#262b33',5);
    pushFace(faces,[V(x-.2,y+.08,z+.161),V(x-.14,y+.08,z+.161),V(x-.14,y+.13,z+.161),V(x-.2,y+.13,z+.161)],'#70ff9a',V(0,0,1));
    pushFace(faces,[V(x-.05,y+.08,z+.161),V(x+.01,y+.08,z+.161),V(x+.01,y+.13,z+.161),V(x-.05,y+.13,z+.161)],'#ffd166',V(0,0,1));
  }else if(prop.type==='flask'){
    cylinder(faces,x,y+.06,z,.24,.42,'#b7e4f2',10);
    cylinder(faces,x,y+.06,z,.2,.2,'#6be2b0',10);
    cylinder(faces,x,y+.48,z,.08,.3,'#b7e4f2',8);
  }else if(prop.type==='tv'){
    box(faces,x,y+.4,z,.95,.62,.16,'#22262c');
    pushFace(faces,[V(x-.4,y+.14,z+.081),V(x+.4,y+.14,z+.081),V(x+.4,y+.66,z+.081),V(x-.4,y+.66,z+.081)],prop.color??'#7fd4ff',V(0,0,1));
    for(const dx of [-.2,.2])box(faces,x+dx,y+.03,z,.08,.06,.08,'#15181c');
  }else if(prop.type==='desk'){
    box(faces,x,y+.78,z,1.6,.1,.8,prop.color??'#8b5e3d');
    for(const dx of [-.66,.66])box(faces,x+dx,y+.39,z,.09,.78,.72,shade(prop.color??'#8b5e3d',.72));
    box(faces,x,y+1.3,z-.34,1.6,.9,.08,shade(prop.color??'#8b5e3d',1.12));
  }else if(prop.type==='fence'){
    const c=prop.color??'#7a8288';
    for(const dx of [-1.05,1.05])cylinder(faces,x+dx,y,z,.05,1.6,c,6);
    box(faces,x,y+1.55,z,2.2,.06,.06,c);
    box(faces,x,y+.08,z,2.2,.06,.06,c);
    for(let i=-4;i<=4;i++)pushFace(faces,[V(x+i*.26,y+.12,z+.02),V(x+i*.26+.2,y+.12,z+.02),V(x+i*.26+.2,y+1.52,z+.02),V(x+i*.26,y+1.52,z+.02)],shade(c,.85),V(0,0,1));
  }else if(prop.type==='gun'){
    const c=prop.color??'#22252b';
    box(faces,x,y+.05,z,.4,.08,.06,c);
    box(faces,x-.12,y+.1,z,.1,.18,.06,c);
  }else if(prop.type==='car'){
    const c=prop.color??'#2b3a55';
    box(faces,x,y+.5,z,2.0,.55,1.0,c);
    box(faces,x,y+1.0,z-.05,1.15,.4,.9,shade(c,1.2));
    for(const [dx,dz] of [[-.65,.42],[.65,.42],[-.65,-.42],[.65,-.42]])box(faces,x+dx,y+.2,z+dz,.32,.4,.2,'#1a1a1e');
    box(faces,x-.25,y+1.26,z,.4,.12,.2,'#d0392f');
    box(faces,x+.25,y+1.26,z,.4,.12,.2,'#3a6fd0');
  }else if(prop.type==='door'){
    const c=prop.color??'#6b4a2f';
    box(faces,x,y+1.1,z,1.0,2.2,.1,c);
    box(faces,x+.34,y+1.05,z+.06,.07,.07,.05,'#d8c46a');
  }else box(faces,x,y+.35,z,.7,.7,.7,prop.color??'#bd8450');
}
const prepared=timeline.scenes.map(scene=>{
  for(const character of scene.characters??[]) character.spriteImage=imageFor(assetImages,character.sprite);
  for(const prop of scene.props??[]) prop.spriteImage=imageFor(assetImages,prop.sprite);
  const envFaces=[];addEnvironment(envFaces,scene);
  const propFaces=[];(scene.props??[]).filter(p=>!p.spriteImage).forEach(p=>addProp(propFaces,p));
  return {data:scene,envFaces,propFaces,backgroundImage:imageFor(assetImages,scene.environment?.background)};
});

function drawAtmosphere(lighting,t){
  if(lighting.name==='night'){
    for(let i=0;i<46;i++){
      const x=((i*137.5)%100)/100*canvas.width;
      const y=((i*79.3)%52)/100*canvas.height*.62;
      const twinkle=.35+.65*Math.abs(Math.sin(t*1.3+i*.7));
      ctx.fillStyle=`rgba(255,250,220,${(.2+.6*twinkle).toFixed(2)})`;
      ctx.fillRect(x,y,2,2);
    }
    const moonR=Math.min(canvas.width,canvas.height)*.045;
    ctx.fillStyle='rgba(244,240,214,.92)';
    ctx.beginPath();ctx.arc(canvas.width*.78,canvas.height*.15,moonR,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(200,196,180,.5)';
    ctx.beginPath();ctx.arc(canvas.width*.78-moonR*.28,canvas.height*.145,moonR*.22,0,Math.PI*2);ctx.fill();
  } else if(lighting.name==='storm'){
    ctx.strokeStyle='rgba(170,200,230,.35)';ctx.lineWidth=1.4;
    for(let i=0;i<70;i++){
      const x=((i*53.7+t*260)%110)/100*canvas.width;
      const y=((i*97.1+t*1400)%110)/100*canvas.height;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-5,y+22);ctx.stroke();
    }
  }
}

function drawWorld(faces, camera, propSprites, lighting){
  const projected=[];
  for(const face of faces){
    const points=face.points.map(p=>project(p,camera));
    if(points.some(p=>!p))continue;
    const depth=points.reduce((sum,p)=>sum+p.depth,0)/points.length;
    const light=norm(V(...(lighting?.key??[-.42,.82,.38])));
    const factor=(lighting?.ambient??.45)+Math.max(0,dot(norm(face.normal),light))*(lighting?.keyStrength??.55);
    projected.push({points,color:shade(face.color,factor),depth});
  }
  for(const prop of propSprites){
    const [x,y,z]=prop.position??[0,0,-1];
    const p=project(V(x,y,z),camera);
    if(!p)continue;
    projected.push({sprite:prop.spriteImage,projected:p,worldHeight:prop.worldHeight??prop.scale??2.4,depth:p.depth});
  }
  projected.sort((a,b)=>b.depth-a.depth);
  for(const p of projected){
    if(p.sprite){ drawBillboard(ctx,p.sprite,p.projected,p.worldHeight); continue; }
    ctx.beginPath();ctx.moveTo(p.points[0].x,p.points[0].y);for(let i=1;i<p.points.length;i++)ctx.lineTo(p.points[i].x,p.points[i].y);
    ctx.closePath();ctx.fillStyle=p.color;ctx.fill();ctx.strokeStyle='rgba(20,26,30,.11)';ctx.lineWidth=1;ctx.stroke();
  }
}
function drawCharacter(character,localTime,globalTime,camera,activeCaption){
  const origin=character.position??[0,0,0],endPos=character.endPosition;
  const travel=endPos?Math.min(1,Math.max(0,localTime/Math.max(.1,character.travelDuration??2.5))):0;
  const wx=endPos?origin[0]+(endPos[0]-origin[0])*travel:origin[0];
  const wz=endPos?origin[2]+(endPos[2]-origin[2])*travel:origin[2];
  const walk=character.action==='walk'||character.action==='run';
  const phase=localTime*(character.action==='run'?9:5.4)+(character.phase??0);
  const bob=walk?Math.abs(Math.sin(phase))*.075:Math.sin(localTime*2.4)*.018;
  const jumpY=jumpHeight(character,localTime);
  const acting=jumpY>0.001?{...character,pose:'jump',action:'jump'}:character;
  const projected=project(V(wx,(origin[1]??0)+bob+jumpY,wz),camera);
  drawCharacter2D(ctx, projected, acting, localTime, globalTime, activeCaption, style);
}

function jumpHeight(character,localTime){
  const jump=character.jump;
  if(!jump)return 0;
  const start=Number(jump.start??0),end=Number(jump.end??start+1);
  const u=(localTime-start)/Math.max(.01,end-start);
  return u>0&&u<1?Math.sin(u*Math.PI)*Number(jump.height??.8):0;
}
function drawCaption(caption, time = 0){
  drawCaption2D(ctx, canvas.width, canvas.height, caption, style, time);
}
function renderFrame(time){
  const t=Math.max(0,Math.min(timeline.duration,time));
  const scene=prepared.find(s=>t>=s.data.start&&t<s.data.end)??prepared.at(-1);
  const d=scene.data,local=t-d.start,cam=d.camera??{};
  const frame=resolveCameraFrame(cam,local,d.duration,t);
  const from=V(...frame.from),to=V(...frame.to);
  const camera={from,to,basis:cameraBasis(from,to,frame.roll),fov:frame.fov};
  const lighting=resolveLighting(d,plan);
  const sky=hexRgb(d.environment?.sky??'#9aaeb8');
  const gradient=ctx.createLinearGradient(0,0,0,canvas.height);gradient.addColorStop(0,shade(sky,1.08));gradient.addColorStop(.66,shade(sky,.86));gradient.addColorStop(1,shade(sky,.65));
  ctx.fillStyle=gradient;ctx.fillRect(0,0,canvas.width,canvas.height);
  if(scene.backgroundImage)drawCover(ctx,scene.backgroundImage,canvas.width,canvas.height);
  else drawAtmosphere(lighting,t);
  const propSprites=(d.props??[]).filter(p=>p.spriteImage);
  drawWorld(scene.backgroundImage?scene.propFaces:[...scene.envFaces,...scene.propFaces],camera,propSprites,lighting);
  const caption=(d.captions??[]).find(c=>local>=Number(c.start)&&local<Number(c.end));
  d.characters?.forEach(character=>{
    const sampled = sampleCharacterChoreography(d.choreography, character, d.characters ?? [], local);
    drawCharacter(sampled,local,t,camera,caption);
  });
  drawGrade2D(ctx,canvas.width,canvas.height,lighting);
  drawEffects2D(ctx,canvas.width,canvas.height,d.effects??[],local);
  drawCaption(caption, local);
  // Short fade between scenes; no static slideshow transitions.
  const fd=Number(d.transition?.duration??.22);
  const fi=d.index===0?0:Math.max(0,1-local/fd);
  const fo=d.index===timeline.scenes.length-1?0:Math.max(0,1-(d.duration-local)/fd);
  const alpha=Math.max(fi,fo)*.72;if(alpha>0){ctx.fillStyle=(style.overlayFade||'rgba(4,7,12,ALPHA)').replace('ALPHA', String(alpha));ctx.fillRect(0,0,canvas.width,canvas.height);}
  return true;
}
window.renderFrame=renderFrame;
window.toonforgeReady=true;
renderFrame(0);
