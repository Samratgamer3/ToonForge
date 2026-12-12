#!/usr/bin/env node
// Generate a low-poly RicksClips-style 3D character as a .glb - pure Node.js, no Blender.
// Usage: node scripts/generate-rick-glb.mjs [--out assets/characters/rick.glb]
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from '../node_modules/three/examples/jsm/exporters/GLTFExporter.js';

// GLTFExporter reads its final GLB Blob through FileReader, which Node lacks.
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(buffer => {
        this.result = buffer;
        this.onloadend?.({ target: this });
      });
    }
  };
}

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const out = path.resolve(outIndex >= 0 ? args[outIndex + 1] : 'assets/characters/rick.glb');

const option = (name, fallback) => { const index = args.indexOf(`--${name}`); return index >= 0 ? args[index + 1] : fallback; };
const COLORS = {
  skin: option('skin', '#f1d7bd'), coat: option('coat', '#eef4f6'), shirt: option('shirt', '#68b6c2'),
  pants: option('pants', '#42516b'), hair: option('hair', '#b9d6e8'), ink: '#1a1412',
  white: '#ffffff', shoe: '#23242b', eye: '#17171b',
};
const material = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.02, flatShading: true, ...opts });
const MATERIALS = Object.fromEntries(Object.entries(COLORS).map(([key, color]) => [key, material(color)]));

let triangles = 0;
function part(geometry, mat, parent, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  triangles += geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3;
  return mesh;
}

const capsule = (radius, length, radial = 6, cap = 3) => new THREE.CapsuleGeometry(radius, length, cap, radial);
const sphere = (radius, width = 10, height = 8) => new THREE.SphereGeometry(radius, width, height);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cone = (radius, height, segments = 5) => new THREE.ConeGeometry(radius, height, segments);

const root = new THREE.Group();
root.name = 'Rick';

function bone(name, parent, position) {
  const b = new THREE.Bone();
  b.name = name;
  b.position.set(...position);
  parent.add(b);
  return b;
}

// ---- Skeleton ----
const hips = bone('hips', root, [0, 0.95, 0]);
const spine = bone('spine', hips, [0, 0.12, 0]);
const chest = bone('chest', spine, [0, 0.2, 0]);
const neck = bone('neck', chest, [0, 0.32, 0]);
const head = bone('head', neck, [0, 0.14, 0]);
const shoulderL = bone('shoulderL', chest, [-0.2, 0.22, 0]);
const upperArmL = bone('upperArmL', shoulderL, [0, -0.08, 0]);
const forearmL = bone('forearmL', upperArmL, [0, -0.17, 0]);
const handL = bone('handL', forearmL, [0, -0.15, 0]);
const shoulderR = bone('shoulderR', chest, [0.2, 0.22, 0]);
const upperArmR = bone('upperArmR', shoulderR, [0, -0.08, 0]);
const forearmR = bone('forearmR', upperArmR, [0, -0.17, 0]);
const handR = bone('handR', forearmR, [0, -0.15, 0]);
const thighL = bone('thighL', hips, [-0.1, -0.05, 0]);
const shinL = bone('shinL', thighL, [0, -0.22, 0]);
const footL = bone('footL', shinL, [0, -0.22, 0]);
const thighR = bone('thighR', hips, [0.1, -0.05, 0]);
const shinR = bone('shinR', thighR, [0, -0.22, 0]);
const footR = bone('footR', shinR, [0, -0.22, 0]);

// ---- Body ----
part(capsule(0.17, 0.1, 8, 3), MATERIALS.pants, hips, [0, 0, 0]);
part(capsule(0.2, 0.26, 8, 3), MATERIALS.coat, chest, [0, 0.02, 0]);
part(cone(0.13, 0.24, 4), MATERIALS.shirt, chest, [0, 0.08, 0.16], [Math.PI, 0, 0], [1, 1, 0.55]);
part(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8), MATERIALS.skin, neck, [0, 0.02, 0]);

// Head
part(sphere(0.24, 12, 10), MATERIALS.skin, head, [0, 0.08, 0], [0, 0, 0], [1, 1.02, 0.94]);
for (const side of [-1, 1]) {
  part(sphere(0.075, 8, 6), MATERIALS.white, head, [side * 0.09, 0.12, 0.2], [0, 0, 0], [1, 1.15, 0.55]);
  part(sphere(0.032, 6, 5), MATERIALS.eye, head, [side * 0.09, 0.11, 0.235], [0, 0, 0], [1, 1.2, 0.6]);
  part(box(0.09, 0.02, 0.03), MATERIALS.hair, head, [side * 0.09, 0.21, 0.21], [0, 0, side * 0.12]);
  part(cone(0.05, 0.16, 5), MATERIALS.hair, head, [side * 0.16, 0.3, -0.02], [0.35, 0, side * 0.9]);
}
part(cone(0.06, 0.2, 5), MATERIALS.hair, head, [0, 0.32, -0.02], [0.2, 0, 0]);
part(cone(0.05, 0.18, 5), MATERIALS.hair, head, [-0.08, 0.31, 0.02], [0.1, 0, -0.5]);
part(cone(0.05, 0.18, 5), MATERIALS.hair, head, [0.08, 0.31, 0.02], [0.1, 0, 0.5]);
part(sphere(0.045, 6, 5), MATERIALS.skin, head, [0, 0.03, 0.24], [0, 0, 0], [1, 0.8, 1]);

// Limbs
for (const [upper, fore, hand, side] of [[upperArmL, forearmL, handL, -1], [upperArmR, forearmR, handR, 1]]) {
  part(capsule(0.055, 0.1, 6, 3), MATERIALS.coat, upper, [0, -0.05, 0]);
  part(capsule(0.05, 0.09, 6, 3), MATERIALS.coat, fore, [0, -0.05, 0]);
  part(sphere(0.06, 7, 6), MATERIALS.skin, hand, [0, -0.03, 0]);
  part(sphere(0.02, 5, 4), MATERIALS.skin, hand, [side * 0.04, -0.05, 0.02]);
}
for (const [thigh, shin, foot] of [[thighL, shinL, footL], [thighR, shinR, footR]]) {
  part(capsule(0.07, 0.1, 6, 3), MATERIALS.pants, thigh, [0, -0.08, 0]);
  part(capsule(0.06, 0.1, 6, 3), MATERIALS.pants, shin, [0, -0.08, 0]);
  part(box(0.12, 0.06, 0.22), MATERIALS.shoe, foot, [0, -0.02, 0.05]);
}

// ---- Animations ----
const quat = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)).toArray();
function track(name, times, eulers) {
  return new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, eulers.flatMap(e => quat(...e)));
}
const clip = (name, duration, tracks) => new THREE.AnimationClip(name, duration, tracks);
const animations = [
  clip('Idle', 2, [
    track('chest', [0, 1, 2], [[0, 0, 0], [0.03, 0, 0], [0, 0, 0]]),
    track('head', [0, 1, 2], [[0, 0, 0], [0.05, 0.04, 0], [0, 0, 0]]),
    track('upperArmL', [0, 1, 2], [[0, 0, 0.06], [0, 0, 0.1], [0, 0, 0.06]]),
    track('upperArmR', [0, 1, 2], [[0, 0, -0.06], [0, 0, -0.1], [0, 0, -0.06]]),
  ]),
  clip('Walk', 1, [
    track('thighL', [0, .25, .5, .75, 1], [[.5, 0, 0], [0, 0, 0], [-.5, 0, 0], [0, 0, 0], [.5, 0, 0]]),
    track('thighR', [0, .25, .5, .75, 1], [[-.5, 0, 0], [0, 0, 0], [.5, 0, 0], [0, 0, 0], [-.5, 0, 0]]),
    track('shinL', [0, .25, .5, .75, 1], [[0, 0, 0], [.5, 0, 0], [0, 0, 0], [.1, 0, 0], [0, 0, 0]]),
    track('shinR', [0, .25, .5, .75, 1], [[0, 0, 0], [.1, 0, 0], [0, 0, 0], [.5, 0, 0], [0, 0, 0]]),
    track('upperArmL', [0, .5, 1], [[-.35, 0, .06], [.35, 0, .06], [-.35, 0, .06]]),
    track('upperArmR', [0, .5, 1], [[.35, 0, -.06], [-.35, 0, -.06], [.35, 0, -.06]]),
  ]),
  clip('Run', 0.6, [
    track('thighL', [0, .15, .3, .45, .6], [[.8, 0, 0], [0, 0, 0], [-.8, 0, 0], [0, 0, 0], [.8, 0, 0]]),
    track('thighR', [0, .15, .3, .45, .6], [[-.8, 0, 0], [0, 0, 0], [.8, 0, 0], [0, 0, 0], [-.8, 0, 0]]),
    track('shinL', [0, .15, .3, .45, .6], [[0, 0, 0], [.9, 0, 0], [0, 0, 0], [.2, 0, 0], [0, 0, 0]]),
    track('shinR', [0, .15, .3, .45, .6], [[0, 0, 0], [.2, 0, 0], [0, 0, 0], [.9, 0, 0], [0, 0, 0]]),
    track('upperArmL', [0, .3, .6], [[-.7, 0, .1], [.7, 0, .1], [-.7, 0, .1]]),
    track('upperArmR', [0, .3, .6], [[.7, 0, -.1], [-.7, 0, -.1], [.7, 0, -.1]]),
    track('chest', [0, .6], [[.15, 0, 0], [.15, 0, 0]]),
  ]),
  clip('Talking', 1.2, [
    track('head', [0, .3, .6, .9, 1.2], [[0, 0, 0], [.08, 0, .04], [0, 0, 0], [.06, 0, -.04], [0, 0, 0]]),
    track('upperArmR', [0, .6, 1.2], [[0, 0, -.3], [0, 0, -.5], [0, 0, -.3]]),
    track('forearmR', [0, .6, 1.2], [[0, 0, -.4], [0, 0, -.8], [0, 0, -.4]]),
    track('chest', [0, .6, 1.2], [[.02, 0, 0], [.04, 0, 0], [.02, 0, 0]]),
  ]),
  clip('Point', 1, [
    track('upperArmR', [0, .2, 1], [[0, 0, -1.1], [0, 0, -1.3], [0, 0, -1.1]]),
    track('forearmR', [0, .2, 1], [[0, 0, -.2], [0, 0, -.1], [0, 0, -.2]]),
    track('head', [0, 1], [[0, 0.2, 0], [0, 0.2, 0]]),
  ]),
  clip('Shocked', 0.8, [
    track('upperArmL', [0, .3, .8], [[0, 0, 1.2], [0, 0, 1.4], [0, 0, 1.2]]),
    track('upperArmR', [0, .3, .8], [[0, 0, -1.2], [0, 0, -1.4], [0, 0, -1.2]]),
    track('head', [0, .3, .8], [[-.15, 0, 0], [-.2, 0, 0], [-.15, 0, 0]]),
    track('chest', [0, .8], [[-.1, 0, 0], [-.1, 0, 0]]),
  ]),
];

// ---- Export ----
if (triangles >= 2000) throw new Error(`Triangle budget exceeded: ${Math.round(triangles)} >= 2000`);
const exporter = new GLTFExporter();
const glb = await exporter.parseAsync(root, { binary: true, animations, onlyVisible: true });
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(glb));
console.log(`Wrote ${out}`);
console.log(`Triangles: ${Math.round(triangles)} (< 2000), bones: ${root.getObjectByName('hips') ? countBones(root) : 0}, animations: ${animations.map(a => a.name).join(', ')}`);
console.log(`Size: ${(fs.statSync(out).size / 1024).toFixed(1)} KB`);

function countBones(object) {
  let count = 0;
  object.traverse(child => { if (child.isBone) count++; });
  return count;
}
