// Shared camera-frame math for both renderers.
// Supports the scene-plan camera contract plus optional orbit, roll, shake, and drift.
import { gsap } from './vendor/gsap.module.js';

const smoothEase = gsap.parseEase('power2.inOut');

function lerp3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function resolveCameraFrame(camera = {}, localTime = 0, sceneDuration = 4, globalTime = 0) {
  const from0 = camera.from ?? [4.7, 3.5, 8.8];
  const to0 = camera.to ?? [0, 1.3, 0];
  const from1 = camera.endFrom ?? from0;
  const to1 = camera.endTo ?? to0;
  const u = Math.min(1, Math.max(0, localTime / Math.max(0.1, camera.duration ?? sceneDuration)));
  const eased = smoothEase(u);
  let from = lerp3(from0, from1, eased);
  const to = lerp3(to0, to1, eased);

  if (camera.orbit) {
    const angle = Number(camera.orbit) * eased;
    const dx = from[0] - to[0];
    const dz = from[2] - to[2];
    const cos = Math.cos(angle), sin = Math.sin(angle);
    from = [to[0] + dx * cos - dz * sin, from[1], to[2] + dx * sin + dz * cos];
  }
  const shake = Number(camera.shake ?? 0);
  if (shake) {
    from = [
      from[0] + Math.sin(globalTime * 7.3) * shake,
      from[1] + Math.sin(globalTime * 9.1 + 1.7) * shake * 0.6,
      from[2] + Math.sin(globalTime * 8.2 + 0.5) * shake * 0.5,
    ];
  }
  const drift = Number(camera.drift ?? 0.04);
  if (drift) from = [from[0] + Math.sin(globalTime * 0.7) * drift, from[1], from[2]];

  return { from, to, fov: Number(camera.fov ?? 42), roll: Number(camera.roll ?? 0) };
}
