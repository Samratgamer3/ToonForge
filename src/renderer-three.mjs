import * as THREE from 'three';
import { resolveStyle } from './styles.mjs';
import { drawCharacter2D, drawCaption2D, drawGrade2D } from './character-2d.mjs';
import { collectImageAssets, preloadImages, imageFor, normalizeAssetPath } from './asset-loader.mjs';
import { GLTFLoader } from './vendor/three-addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from './vendor/three-addons/utils/SkeletonUtils.js';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ChromaticAberrationEffect, VignetteEffect } from './vendor/postprocessing.module.js';
import { resolveLighting } from './lighting.mjs';
import { resolveCameraFrame } from './camera.mjs';
import { drawEffects2D } from './effects.mjs';
import { sampleCharacterChoreography } from './choreography.mjs';
import { getOpenBoneSpec, getOpenBoneTransform, getOpenBoneInputs, getOpenBoneAnimation, advanceOpenBoneRig } from './openbone-adapter.mjs';

function buildTimeline(input){let cursor=0;const scenes=input.scenes.map((scene,index)=>{const row={...scene,index,start:cursor,end:cursor+Number(scene.duration)};cursor=row.end;return row;});return{fps:Number(input.fps??24),width:Number(input.width??540),height:Number(input.height??960),duration:cursor,scenes};}

const binary = atob(window.__TOONFORGE_PLAN_B64__ ?? new URLSearchParams(location.search).get('plan'));
const planBytes = Uint8Array.from(binary, char => char.charCodeAt(0));
const plan = JSON.parse(new TextDecoder().decode(planBytes));
const timeline = buildTimeline(plan);
const style = resolveStyle(plan);
const assetImages = await preloadImages(collectImageAssets(plan));
const imageTexture = image => {
  const texture = new THREE.Texture(image);
  texture.needsUpdate = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};
const assetTextures = new Map([...assetImages].map(([path, image]) => [path, imageTexture(image)]));
for (const s of timeline.scenes) for (const c of s.characters ?? []) c.spriteImage = imageFor(assetImages, c.sprite);

// Preload every .glb referenced by the plan once; instances are cloned per character.
const gltfLoader = new GLTFLoader();
const gltfSources = [...new Set(timeline.scenes.flatMap(s => [
  ...(s.characters ?? []).map(c => c.gltf?.src),
  ...(s.props ?? []).map(p => p.gltf?.src),
]).filter(Boolean))];
const gltfModels = new Map();
for (const src of gltfSources) gltfModels.set(src, await gltfLoader.loadAsync(normalizeAssetPath(src)));

const webgl = document.querySelector('#stage3d');
const overlay = document.querySelector('#stage2d');
const octx = overlay.getContext('2d');
webgl.width = overlay.width = timeline.width;
webgl.height = overlay.height = timeline.height;

const hasOpenBone = timeline.scenes.some(s => (s.characters ?? []).some(c => getOpenBoneSpec(c)));
const renderer = new THREE.WebGLRenderer({ canvas: webgl, antialias: true, preserveDrawingBuffer: true, stencil: hasOpenBone });
renderer.setSize(timeline.width, timeline.height, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, timeline.width / timeline.height, 0.1, 120);

const composer = new EffectComposer(renderer);
const bloomEffect = new BloomEffect({ intensity: 0.35, luminanceThreshold: 0.9, mipmapBlur: true });
const chromaEffect = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0.0006, 0.0004) });
const vignetteEffect = new VignetteEffect({ darkness: 0.35, offset: 0.3 });
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new EffectPass(camera, bloomEffect, chromaEffect, vignetteEffect));
composer.setSize(timeline.width, timeline.height);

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

// Atmosphere toggled by lighting preset.
const starGeometry = new THREE.BufferGeometry();
const starPositions = new Float32Array(240 * 3);
for (let i = 0; i < 240; i++) {
  const angle = i * 2.399;
  const radius = 45 + ((i * 37) % 25);
  starPositions[i * 3] = Math.cos(angle) * radius;
  starPositions[i * 3 + 1] = 8 + ((i * 53) % 30);
  starPositions[i * 3 + 2] = Math.sin(angle) * radius;
}
starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xfffbe0, size: 0.4, transparent: true, opacity: 0.9 }));
stars.visible = false;
scene.add(stars);
const moon = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf4f0d6 }));
moon.position.set(18, 16, -30);
moon.visible = false;
scene.add(moon);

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
  if (prop.gltf?.src) {
    const model = gltfModels.get(prop.gltf.src);
    if (model) {
      const object = cloneSkeleton(model.scene);
      object.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(object);
      const size = new THREE.Vector3(); bounds.getSize(size);
      const targetHeight = Number(prop.gltf.worldHeight ?? prop.worldHeight ?? 1);
      const scale = size.y > 0 ? targetHeight / size.y : 1;
      object.scale.setScalar(scale);
      object.position.set(x, y - bounds.min.y * scale, z);
      object.traverse(child => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
      group.add(object);
      return;
    }
  }
  const spriteTexture = prop.sprite ? imageFor(assetTextures, prop.sprite) : null;
  if (spriteTexture) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTexture, transparent: true, depthWrite: false }));
    const image = spriteTexture.image;
    const h = prop.worldHeight ?? prop.scale ?? 2.4;
    sprite.scale.set(h * (image.width / image.height), h, 1);
    sprite.position.set(x, y + h/2, z);
    group.add(sprite);
    return;
  }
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
  } else if(prop.type==='portal'){
    const c=prop.color??'#58f7a8';
    const frame=box(1.7,2.7,.16,c); frame.position.set(x,y+1.35,z); group.add(frame);
    const glow=box(1.32,2.28,.06,c,{emissive:c,emissiveIntensity:1.1,roughness:0.25}); glow.position.set(x,y+1.35,z+.09); group.add(glow);
    const core=box(.68,1.56,.04,'#eafff2',{emissive:'#eafff2',emissiveIntensity:1.4,roughness:0.2,transparent:true,opacity:0.8}); core.position.set(x,y+1.3,z+.13); group.add(core);
    const light=new THREE.PointLight(c, 2.2, 9); light.position.set(x,y+1.4,z+.4); group.add(light);
  } else if(prop.type==='router'){
    const body=box(.52,.18,.32,'#262b33'); body.position.set(x,y+.11,z); group.add(body);
    for(const dx of [-.16,.16]){ const ant=cyl(.018,.018,.38,'#262b33'); ant.position.set(x+dx,y+.39,z-.03); group.add(ant); }
    for(const [dx,color] of [[-.2,'#70ff9a'],[-.05,'#ffd166']]){
      const led=box(.06,.05,.02,color,{emissive:color,emissiveIntensity:1.4,roughness:0.3}); led.position.set(x+dx,y+.105,z+.165); group.add(led);
    }
  } else if(prop.type==='flask'){
    const glass=cyl(.24,.24,.42,'#b7e4f2',{transparent:true,opacity:0.55,roughness:0.15,metalness:0.05}); glass.position.set(x,y+.27,z); group.add(glass);
    const liquid=cyl(.2,.2,.2,'#6be2b0',{emissive:'#6be2b0',emissiveIntensity:0.45,roughness:0.3}); liquid.position.set(x,y+.16,z); group.add(liquid);
    const neck=cyl(.08,.08,.3,'#b7e4f2',{transparent:true,opacity:0.55,roughness:0.15}); neck.position.set(x,y+.63,z); group.add(neck);
  } else if(prop.type==='tv'){
    const body=box(.95,.62,.16,'#22262c'); body.position.set(x,y+.4,z); group.add(body);
    const screen=box(.8,.52,.02,prop.color??'#7fd4ff',{emissive:prop.color??'#7fd4ff',emissiveIntensity:0.9,roughness:0.3}); screen.position.set(x,y+.4,z+.09); group.add(screen);
    for(const dx of [-.2,.2]){ const foot=box(.08,.06,.08,'#15181c'); foot.position.set(x+dx,y+.03,z); group.add(foot); }
  } else if(prop.type==='desk'){
    const top=box(1.6,.1,.8,prop.color??'#8b5e3d'); top.position.set(x,y+.78,z); group.add(top);
    for(const dx of [-.66,.66]){ const panel=box(.09,.78,.72,prop.color??'#8b5e3d'); panel.position.set(x+dx,y+.39,z); group.add(panel); }
    const back=box(1.6,.9,.08,prop.color??'#8b5e3d'); back.position.set(x,y+1.3,z-.34); group.add(back);
  } else if(prop.type==='fence'){
    const c=prop.color??'#7a8288';
    for(const dx of [-1.05,1.05]){ const post=cyl(.05,.05,1.6,c); post.position.set(x+dx,y+.8,z); group.add(post); }
    for(const height of [.08,1.55]){ const rail=box(2.2,.06,.06,c); rail.position.set(x,y+height,z); group.add(rail); }
    for(let i=-4;i<=4;i++){ const wire=box(.02,1.4,.02,c); wire.position.set(x+i*.26,y+.82,z+.02); wire.rotation.z=.18; group.add(wire); }
  } else if(prop.type==='gun'){
    const c=prop.color??'#22252b';
    const body=box(.4,.08,.06,c); body.position.set(x,y+.05,z); group.add(body);
    const grip=box(.1,.18,.06,c); grip.position.set(x-.12,y+.1,z); group.add(grip);
  } else if(prop.type==='car'){
    const c=prop.color??'#2b3a55';
    const body=box(2.0,.55,1.0,c); body.position.set(x,y+.5,z); group.add(body);
    const cabin=box(1.15,.4,.9,c); cabin.position.set(x,y+1.0,z-.05); group.add(cabin);
    for(const [dx,dz] of [[-.65,.42],[.65,.42],[-.65,-.42],[.65,-.42]]){ const wheel=box(.32,.4,.2,'#1a1a1e'); wheel.position.set(x+dx,y+.2,z+dz); group.add(wheel); }
    const red=box(.4,.12,.2,'#d0392f',{emissive:0xd0392f,emissiveIntensity:1.1}); red.position.set(x-.25,y+1.26,z); group.add(red);
    const blue=box(.4,.12,.2,'#3a6fd0',{emissive:0x3a6fd0,emissiveIntensity:1.1}); blue.position.set(x+.25,y+1.26,z); group.add(blue);
  } else if(prop.type==='door'){
    const c=prop.color??'#6b4a2f';
    const panel=box(1.0,2.2,.1,c); panel.position.set(x,y+1.1,z); group.add(panel);
    const knob=box(.07,.07,.05,'#d8c46a'); knob.position.set(x+.34,y+1.05,z+.07); group.add(knob);
  } else {
    const b=box(.7,.7,.7,prop.color??'#bd8450'); b.position.set(x,y+.35,z); group.add(b);
  }
}

function addGltfCharacters(group, sceneData) {
  const entries = [];
  for (const character of sceneData.characters ?? []) {
    const model = character.gltf?.src ? gltfModels.get(character.gltf.src) : null;
    if (!model) continue;
    const object = cloneSkeleton(model.scene);
    const clipByName = new Map(model.animations.map(clip => [clip.name, clip]));
    const animationMap = character.gltf.animations ?? {};
    const actions = {};
    const mixer = new THREE.AnimationMixer(object);
    const pick = (key, fallback) => clipByName.get(animationMap[key] ?? fallback) ?? null;
    for (const [key, fallback] of [['idle','Idle'],['walk','Walk'],['run','Run'],['talk','Talking'],['point','Point'],['shocked','Shocked']]) {
      const clip = pick(key, fallback);
      if (clip) actions[key] = mixer.clipAction(clip);
    }
    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    const size = new THREE.Vector3(); bounds.getSize(size);
    const targetHeight = Number(character.gltf.worldHeight ?? 1.5);
    const scale = size.y > 0 ? targetHeight / size.y : 1;
    object.scale.setScalar(scale);
    object.position.y = -bounds.min.y * scale;
    object.traverse(child => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
    if (character.holding === 'gun') {
      const hand = object.getObjectByName('handR') ?? object.getObjectByName('handL');
      if (hand) {
        const gunMaterial = new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.6, metalness: 0.2 });
        const gun = new THREE.Group();
        const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.05), gunMaterial);
        barrel.position.set(0, 0.09, 0);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.05), gunMaterial);
        grip.position.set(0, -0.04, 0.035);
        grip.rotation.x = 0.25;
        gun.add(barrel, grip);
        gun.position.set(0, -0.02, 0.02);
        hand.add(gun);
      }
    }
    group.add(object);
    entries.push({ character, object, mixer, actions, active: null, baseY: object.position.y });
  }
  return entries;
}

function buildEnvironment(sceneData){
  const group = new THREE.Group();
  const env = sceneData.environment ?? {};
  const background = imageFor(assetTextures, env.background);
  if (background) {
    group.userData.background = background;
    // External backdrop replaces the procedural set; props still layer in 3D.
    (sceneData.props ?? []).forEach(p => addProp(group, p));
    return { group, gltfCharacters: addGltfCharacters(group, sceneData) };
  }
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
    const baseboard = box(15,.2,.1,'#8a6f5a'); baseboard.position.set(0,.1,-3.87); group.add(baseboard);
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(5.2,2.6), mat('#7a4f4a',{roughness:1}));
    rug.rotation.x = -Math.PI/2; rug.position.set(0,.012,.9); rug.receiveShadow = true; group.add(rug);
    const rugInner = new THREE.Mesh(new THREE.PlaneGeometry(4.4,2.2), mat('#8f625b',{roughness:1}));
    rugInner.rotation.x = -Math.PI/2; rugInner.position.set(0,.013,.9); group.add(rugInner);
    for(const x of [-4.3,4.3]){
      const frame=box(2.3,2.1,.06,'#557486',{roughness:0.4,metalness:0.1}); frame.position.set(x,2.15,-3.82); group.add(frame);
      const pane=box(2.0,1.8,.04,'#a8d4ea',{transparent:true,opacity:0.25,roughness:0.1,metalness:0.1}); pane.position.set(x,2.15,-3.8); group.add(pane);
      const barV=box(.1,2.2,.08,'#e9dbbc'); barV.position.set(x,2.15,-3.74); group.add(barV);
      const barH=box(2.4,.1,.08,'#e9dbbc'); barH.position.set(x,2.15,-3.74); group.add(barH);
    }
    for(const [px,py,w,h,c] of [[-2.4,2.9,1.3,1.7,'#e0b56a'],[.9,2.1,1.1,1.4,'#8fb4c9'],[2.9,3.1,.9,1.1,'#c9857a']]){
      const frame=box(w,h,.06,'#2f2a26'); frame.position.set(px,py,-3.84); group.add(frame);
      const art=box(w-.14,h-.14,.03,c); art.position.set(px,py,-3.8); group.add(art);
    }
    const shelf=box(2.4,.1,.5,'#6b4a2f'); shelf.position.set(-5.6,2.3,-3.8); group.add(shelf);
    for(const [dx,dy,w,h,c] of [[-.8,.25,.35,.5,'#8fc7b2'],[0,.2,.3,.4,'#e0b56a'],[.7,.3,.45,.6,'#c46a5a']]){
      const item=box(w,h,.22,c); item.position.set(-5.6+dx,2.35+dy/2,-3.8); group.add(item);
    }
    const cord=box(.08,.7,.08,'#3a3632'); cord.position.set(0,6.9,0); group.add(cord);
    const shade=box(1.0,.28,1.0,'#4a4640'); shade.position.set(0,6.45,0); group.add(shade);
    const bulb=box(.8,.06,.8,'#fff1c4',{emissive:0xfff1c4,emissiveIntensity:1.4,roughness:.3}); bulb.position.set(0,6.3,0); group.add(bulb);
    const lampLight=new THREE.PointLight(0xfff1c4, 1.6, 14); lampLight.position.set(0,6.0,0); group.add(lampLight);
  } else if(env.type==='forest'){
    for(let i=0;i<19;i++) addTree(group,(i%7-3)*4.3,-5-Math.floor(i/7)*4,.72+(i%3)*.15);
    for(const [x,z,r] of [[-6,-3,.6],[-4.6,-4,.45],[5.6,-3.2,.55],[4.6,-4.4,.4]]){
      const bush = new THREE.Mesh(new THREE.SphereGeometry(r*1.2, 10, 8), mat('#3f6b4a',{roughness:1}));
      bush.position.set(x, r*.8, z); bush.scale.y = .7; bush.castShadow = true; group.add(bush);
    }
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
  return { group, gltfCharacters: addGltfCharacters(group, sceneData) };
}

const sceneGroups = timeline.scenes.map(s => {
  const { group, gltfCharacters } = buildEnvironment(s);
  group.visible = false;
  scene.add(group);
  return { data: s, group, gltfCharacters };
});

// Load optional skeletal characters after the scene environments exist.
const openBoneEntries = [];
const openBoneBySceneCharacter = new Map();
if (hasOpenBone) {
  let OpenBoneObject3D;
  try {
    ({ OpenBoneObject3D } = await import('./vendor/openbone-three.bundle.js'));
  } catch (error) {
    throw new Error(`OpenBone rigs were requested but the runtime bundle is missing. Run "npm install" and "npm run build:openbone" first. Original error: ${error.message}`);
  }
  for (const sceneEntry of sceneGroups) {
    for (const character of sceneEntry.data.characters ?? []) {
      const spec = getOpenBoneSpec(character);
      if (!spec) continue;
      const source = new URL(`/${spec.src.replace(/^\/+/, '')}`, location.origin).href;
      const rig = await OpenBoneObject3D.from(source, {
        ...(spec.stateMachine ? { stateMachine: spec.stateMachine } : {}),
        ...(spec.animation ? { animation: spec.animation } : {}),
        loop: true,
        audio: false,
        scripts: 'none',
      });
      const transform = getOpenBoneTransform(character, rig.artboard, spec);
      rig.scale.setScalar(transform.scale);
      rig.position.set(...transform.position);
      rig.visible = false;
      rig.renderOrder = 20;
      scene.add(rig);
      const entry = { object: rig, character, spec, time: 0, inputs: {}, animation: null, sceneIndex: sceneEntry.data.index };
      openBoneEntries.push(entry);
      openBoneBySceneCharacter.set(`${sceneEntry.data.index}:${character.id}`, entry);
    }
  }
}

function updateOpenBoneEntry(entry, character, sceneCharacters, localTime, caption) {
  const sceneData = sceneGroups[entry.sceneIndex].data;
  const applyState = at => {
    const sampled = sampleCharacterChoreography(
      sceneData.choreography, character, sceneCharacters, at,
    );
    const speech = Array.isArray(character.speech)
      ? character.speech.some(span => {
          const start = Number(Array.isArray(span) ? span[0] : span.start);
          const end = Number(Array.isArray(span) ? span[1] : span.end);
          return at >= start && at < end;
        })
      : (sceneData.captions ?? []).some(item => at >= Number(item.start) && at < Number(item.end));
    if (sampled.speaking == null) sampled.speaking = speech;
    const mappedInputs = getOpenBoneInputs(sampled, entry.spec);
    for (const [name, value] of Object.entries(mappedInputs)) {
      if (entry.inputs[name] !== value) {
        entry.object.setInput(name, value);
        entry.inputs[name] = value;
      }
    }
    const animation = getOpenBoneAnimation(sampled, entry.spec);
    if (animation && animation !== entry.animation) {
      entry.object.play(animation, true);
      entry.animation = animation;
    }
  };
  advanceOpenBoneRig(entry, localTime, applyState);
  const sampled = sampleCharacterChoreography(
    sceneData.choreography, character, sceneCharacters, localTime,
  );
  const transform = getOpenBoneTransform(sampled, entry.object.artboard, entry.spec);
  entry.object.position.set(...transform.position);
  entry.object.scale.setScalar(transform.scale);
}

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
  const origin=character.position??[0,0,0],endPos=character.endPosition;
  const travel=endPos?Math.min(1,Math.max(0,localTime/Math.max(.1,character.travelDuration??2.5))):0;
  const wx=endPos?origin[0]+(endPos[0]-origin[0])*travel:origin[0];
  const wz=endPos?origin[2]+(endPos[2]-origin[2])*travel:origin[2];
  const walk=character.action==='walk'||character.action==='run';
  const phase=localTime*(character.action==='run'?9:5.4)+(character.phase??0);
  const bob=walk?Math.abs(Math.sin(phase))*.075:Math.sin(localTime*2.4)*.018;
  const jump=character.jump;
  let jumpY=0;
  if(jump){
    const start=Number(jump.start??0),end=Number(jump.end??start+1);
    const u=(localTime-start)/Math.max(.01,end-start);
    if(u>0&&u<1)jumpY=Math.sin(u*Math.PI)*Number(jump.height??.8);
  }
  const acting=jumpY>0.001?{...character,pose:'jump',action:'jump'}:character;
  const projected=projectPoint(wx,(origin[1]??0)+bob+jumpY,wz);
  drawCharacter2D(octx, projected, acting, localTime, globalTime, activeCaption, style);
}
function drawCaption(caption, time = 0){
  drawCaption2D(octx, overlay.width, overlay.height, caption, style, time);
}
function renderFrame(time){
  const t=Math.max(0,Math.min(timeline.duration, time));
  const sceneEntry = sceneGroups.find(s=>t>=s.data.start&&t<s.data.end) ?? sceneGroups.at(-1);
  sceneGroups.forEach(s => { s.group.visible = (s === sceneEntry); });
  openBoneEntries.forEach(entry => { entry.object.visible = false; });
  const d = sceneEntry.data;
  const local = t - d.start;
  const cam = d.camera ?? {};
  const frame = resolveCameraFrame(cam, local, d.duration, t);
  camera.fov = frame.fov;
  camera.aspect = overlay.width / overlay.height;
  camera.position.set(frame.from[0], frame.from[1], frame.from[2]);
  camera.lookAt(frame.to[0], frame.to[1], frame.to[2]);
  camera.updateProjectionMatrix();
  if (frame.roll) camera.rotateZ(frame.roll);

  const sky = hex(d.environment?.sky ?? '#9aaeb8');
  const lighting = resolveLighting(d, plan);
  const background = sceneEntry.group.userData.background;
  scene.background = background ?? new THREE.Color(lighting.fog ?? sky);
  scene.fog = background ? null : new THREE.Fog(lighting.fog ?? sky, 18, 55);
  const KEY_COLORS = { day:'#fff2d8', night:'#a8c0ff', dusk:'#ffb070', dawn:'#ffd0b0', golden:'#ffd27a', neon:'#b47aff', noir:'#e8f0ff', horror:'#ff8a7a', cozy:'#ffc890', storm:'#c8d4e8', sci_fi:'#9ad4ff' };
  hemi.intensity = 0.45 + lighting.ambient;
  sun.intensity = 0.5 + lighting.keyStrength;
  sun.color.set(KEY_COLORS[lighting.name] ?? '#fff2d8');
  sun.position.set(lighting.key[0] * 12, Math.max(2, lighting.key[1] * 12), lighting.key[2] * 12);
  stars.visible = moon.visible = lighting.name === 'night';

  // Update skeletal rigs before drawing the WebGL scene; updating them in
  // the overlay pass would make captured WebGL frames one frame late.
  const caption = (d.captions ?? []).find(c => local >= Number(c.start) && local < Number(c.end));
  d.characters?.forEach(character => {
    const entry = openBoneBySceneCharacter.get(`${d.index}:${character.id}`);
    if (entry) {
      updateOpenBoneEntry(entry, character, d.characters ?? [], local, caption);
      entry.object.visible = true;
    }
  });

  // Deterministic .glb characters: position from scene time, mixer stepped by setTime.
  const gltfIds = new Set((sceneEntry.gltfCharacters ?? []).map(entry => entry.character.id));
  for (const entry of sceneEntry.gltfCharacters ?? []) {
    const character = entry.character;
    const origin = character.position ?? [0,0,0];
    const end = character.endPosition;
    const travel = end ? Math.min(1, Math.max(0, local / Math.max(.1, character.travelDuration ?? 2.5))) : 0;
    const x = end ? origin[0] + (end[0]-origin[0]) * travel : origin[0];
    const z = end ? origin[2] + (end[2]-origin[2]) * travel : origin[2];
    entry.object.position.set(x, entry.baseY, z);
    entry.object.rotation.y = -(Number(character.look ?? 0)) * 0.45;
    const talking = Array.isArray(character.speech)
      ? character.speech.some(span => local >= Number(Array.isArray(span)?span[0]:span.start) && local < Number(Array.isArray(span)?span[1]:span.end))
      : typeof character.speaking === 'boolean' ? character.speaking : !!caption;
    const key = talking && entry.actions.talk ? 'talk'
      : character.action === 'run' && entry.actions.run ? 'run'
      : character.action === 'walk' && entry.actions.walk ? 'walk'
      : character.pose === 'point' && entry.actions.point ? 'point'
      : character.expression === 'scared' && entry.actions.shocked ? 'shocked'
      : 'idle';
    const action = entry.actions[key] ?? entry.actions.idle;
    if (action) {
      if (entry.active !== action) {
        entry.previous = entry.active;
        entry.active = action;
        entry.switchedAt = local;
        action.reset().play();
        if (entry.previous) entry.previous.play();
      }
      const blend = entry.previous ? Math.min(1, Math.max(0, (local - entry.switchedAt) / 0.25)) : 1;
      if (entry.previous) entry.previous.setEffectiveWeight(1 - blend);
      action.setEffectiveWeight(blend);
      if (entry.previous && blend >= 1) { entry.previous.stop(); entry.previous = null; }
      entry.mixer.setTime(Math.max(0, local));
    }
  }

  // Drive post effects from the active scene effects.
  const effectActive = type => (d.effects ?? []).some(effect => {
    const elapsed = local - Number(effect.at ?? 0);
    return effect.type === type && elapsed >= 0 && elapsed <= Number(effect.duration ?? 0.5);
  });
  bloomEffect.intensity = effectActive('muzzle') || effectActive('impact') ? 1.5 : 0.35;
  const glitch = effectActive('glitch');
  chromaEffect.offset.set(glitch ? 0.004 : 0.0006, glitch ? 0.0025 : 0.0004);
  vignetteEffect.darkness = Math.min(0.95, 0.2 + Number(lighting.vignette ?? 0) + (effectActive('impact') ? 0.25 : 0));

  composer.render(1 / timeline.fps);

  // overlay
  octx.clearRect(0,0,overlay.width,overlay.height);
  d.characters?.forEach(character => {
    if (openBoneBySceneCharacter.has(`${d.index}:${character.id}`)) return;
    if (gltfIds.has(character.id)) return;
    const sampled = sampleCharacterChoreography(d.choreography, character, d.characters ?? [], local);
    drawCharacter(sampled, local, t, caption);
  });
  drawGrade2D(octx, overlay.width, overlay.height, lighting);
  drawEffects2D(octx, overlay.width, overlay.height, d.effects ?? [], local);
  drawCaption(caption, local);
  const fd = Number(d.transition?.duration ?? .22);
  const fi = d.index===0 ? 0 : Math.max(0, 1-local/fd);
  const fo = d.index===timeline.scenes.length-1 ? 0 : Math.max(0, 1-(d.duration-local)/fd);
  const alpha = Math.max(fi,fo)*.72;
  if(alpha>0){ octx.fillStyle=(style.overlayFade||'rgba(4,7,12,ALPHA)').replace('ALPHA', String(alpha)); octx.fillRect(0,0,overlay.width,overlay.height); }
  return true;
}

window.renderFrame = renderFrame;
window.toonforgeReady = true;
renderFrame(0);
