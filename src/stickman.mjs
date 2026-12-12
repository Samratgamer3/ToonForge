// Reusable 2D stickman rig: joints, two-bone IK, action sampling, and drawing.
// Local character space matches character-2d.mjs: y grows downward, feet near y=0.95, head near y=0.15.

export const LIMB_LENGTHS = { upperArm: 0.16, forearm: 0.15, thigh: 0.2, shin: 0.19 };

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Two-bone IK. Returns the joint and the clamped end position. bend=1 bends one way, -1 the other. */
export function solveTwoBone(root, target, len1, len2, bend = 1) {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const distance = Math.hypot(dx, dy);
  const reach = clamp(distance, Math.abs(len1 - len2) + 1e-4, len1 + len2 - 1e-4);
  const base = Math.atan2(dy, dx);
  const cosA = (reach * reach + len1 * len1 - len2 * len2) / (2 * reach * len1);
  const angle = Math.acos(clamp(cosA, -1, 1));
  const jointAngle = base + angle * (bend >= 0 ? 1 : -1);
  return {
    joint: { x: root.x + Math.cos(jointAngle) * len1, y: root.y + Math.sin(jointAngle) * len1 },
    end: { x: root.x + Math.cos(base) * reach, y: root.y + Math.sin(base) * reach },
  };
}

function feetAndHands(action, cycle, phase, intensity) {
  const swing = Math.sin(cycle);
  const lift = Math.max(0, Math.sin(cycle));
  const opposite = Math.max(0, -Math.sin(cycle));
  switch (action) {
    case 'walk':
      return {
        footL: { x: 0.1 + swing * 0.1, y: 0.95 - lift * 0.07 },
        footR: { x: -0.1 - swing * 0.1, y: 0.95 - opposite * 0.07 },
        handL: { x: 0.17 - swing * 0.08, y: 0.52 },
        handR: { x: -0.17 + swing * 0.08, y: 0.52 },
        lean: 0.03,
      };
    case 'run':
      return {
        footL: { x: 0.12 + swing * 0.18, y: 0.95 - lift * 0.14 },
        footR: { x: -0.12 - swing * 0.18, y: 0.95 - opposite * 0.14 },
        handL: { x: 0.2 - swing * 0.14, y: 0.42 - Math.abs(swing) * 0.02 },
        handR: { x: -0.2 + swing * 0.14, y: 0.42 - Math.abs(swing) * 0.02 },
        lean: 0.12,
      };
    case 'jump': {
      const tuck = Math.sin(Math.min(1, Math.max(0, intensity)) * Math.PI);
      return {
        footL: { x: 0.08, y: 0.9 - tuck * 0.16 },
        footR: { x: -0.08, y: 0.92 - tuck * 0.12 },
        handL: { x: 0.2, y: 0.32 - tuck * 0.1 },
        handR: { x: -0.2, y: 0.32 - tuck * 0.1 },
        lean: -0.04,
        lift: tuck * 0.18,
      };
    }
    case 'land':
      return { footL: { x: 0.16, y: 0.95 }, footR: { x: -0.16, y: 0.95 }, handL: { x: 0.22, y: 0.52 }, handR: { x: -0.22, y: 0.52 }, lean: 0.05, crouch: 0.06 };
    case 'reach':
      return { footL: { x: 0.1, y: 0.95 }, footR: { x: -0.1, y: 0.95 }, handL: { x: 0.16, y: 0.5 }, handR: { x: 0.34, y: 0.3 }, lean: 0.06 };
    case 'pickup':
      return { footL: { x: 0.12, y: 0.95 }, footR: { x: -0.12, y: 0.95 }, handL: { x: 0.12, y: 0.64 }, handR: { x: 0.2, y: 0.82 }, lean: 0.14, crouch: 0.04 };
    case 'hold':
      return { footL: { x: 0.1, y: 0.95 }, footR: { x: -0.1, y: 0.95 }, handL: { x: 0.1, y: 0.46 }, handR: { x: 0.22, y: 0.44 }, lean: 0 };
    case 'aim':
      return { footL: { x: 0.14, y: 0.95 }, footR: { x: -0.12, y: 0.95 }, handL: { x: 0.17, y: 0.38 }, handR: { x: 0.33, y: 0.34 }, lean: 0.04 };
    case 'point':
      return { footL: { x: 0.1, y: 0.95 }, footR: { x: -0.1, y: 0.95 }, handL: { x: 0.16, y: 0.52 }, handR: { x: 0.36, y: 0.3 }, lean: 0.03 };
    case 'wave':
      return { footL: { x: 0.1, y: 0.95 }, footR: { x: -0.1, y: 0.95 }, handL: { x: 0.16, y: 0.52 }, handR: { x: 0.28 + Math.sin(cycle * 3) * 0.05, y: 0.14 }, lean: 0 };
    case 'react':
      return { footL: { x: 0.12, y: 0.95 }, footR: { x: -0.14, y: 0.95 }, handL: { x: 0.24, y: 0.3 }, handR: { x: -0.24, y: 0.3 }, lean: -0.12 };
    case 'fall':
      return { footL: { x: 0.16, y: 0.9 }, footR: { x: -0.12, y: 0.86 }, handL: { x: 0.22, y: 0.42 }, handR: { x: -0.18, y: 0.38 }, lean: -0.2, crouch: 0.18 };
    default:
      return { footL: { x: 0.1, y: 0.95 }, footR: { x: -0.1, y: 0.95 }, handL: { x: 0.16, y: 0.52 }, handR: { x: -0.16, y: 0.52 }, lean: 0 };
  }
}

/** Sample the rig for one action at one time. Deterministic for identical inputs. */
export function sampleStickman(options = {}) {
  const action = String(options.action || 'idle');
  const pose = String(options.pose || 'idle');
  const time = Number(options.time ?? 0);
  const phase = Number(options.phase ?? 0);
  const speed = action === 'run' ? 9 : action === 'walk' ? 5.5 : 2;
  const cycle = time * speed + phase;
  const targets = feetAndHands(action === 'idle' && pose !== 'idle' ? pose : action, cycle, phase, options.intensity ?? 1);
  const bob = action === 'run' || action === 'walk'
    ? Math.abs(Math.sin(cycle)) * (action === 'run' ? 0.05 : 0.03)
    : Math.sin(cycle) * 0.01;
  const hip = { x: 0, y: 0.6 - bob + (targets.crouch ?? 0) - (targets.lift ?? 0) };
  const shoulderY = hip.y - 0.25;
  const lean = targets.lean ?? 0;
  const neck = { x: Math.sin(lean) * 0.2 + lean * 0.15, y: shoulderY - 0.02 };
  const head = { x: neck.x + lean * 0.05, y: neck.y - 0.12 };
  const shoulderL = { x: neck.x - 0.09, y: neck.y + 0.03 };
  const shoulderR = { x: neck.x + 0.09, y: neck.y + 0.03 };
  const armL = solveTwoBone(shoulderL, targets.handL, LIMB_LENGTHS.upperArm, LIMB_LENGTHS.forearm, 1);
  const armR = solveTwoBone(shoulderR, targets.handR, LIMB_LENGTHS.upperArm, LIMB_LENGTHS.forearm, -1);
  const legL = solveTwoBone({ x: hip.x - 0.07, y: hip.y }, targets.footL, LIMB_LENGTHS.thigh, LIMB_LENGTHS.shin, -1);
  const legR = solveTwoBone({ x: hip.x + 0.07, y: hip.y }, targets.footR, LIMB_LENGTHS.thigh, LIMB_LENGTHS.shin, 1);
  return {
    action, pose, time,
    hip, neck, head,
    shoulderL, shoulderR,
    elbowL: armL.joint, handL: armL.end,
    elbowR: armR.joint, handR: armR.end,
    kneeL: legL.joint, footL: legL.end,
    kneeR: legR.joint, footR: legR.end,
    lean,
  };
}

/** Draw sampled joints as an expressive 2D stick figure. */
export function drawStickman(ctx, joints, options = {}) {
  const ink = options.ink || '#1a1412';
  const skin = options.skin || '#f4eadc';
  const accent = options.accent || options.shirt || '#3e7896';
  const line = Number(options.lineWidth ?? 0.05);
  const outline = line * 1.35;
  const strokePath = (points, width, color) => {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Limbs and torso with a darker outline pass.
  const torso = [joints.hip, { x: (joints.hip.x + joints.neck.x) / 2, y: (joints.hip.y + joints.neck.y) / 2 }, joints.neck];
  const limbs = [
    [joints.shoulderL, joints.elbowL, joints.handL],
    [joints.shoulderR, joints.elbowR, joints.handR],
    [{ x: joints.hip.x - 0.07, y: joints.hip.y }, joints.kneeL, joints.footL],
    [{ x: joints.hip.x + 0.07, y: joints.hip.y }, joints.kneeR, joints.footR],
  ];
  for (const limb of limbs) {
    strokePath(limb, outline, ink);
    strokePath(limb, line * 0.85, limb === limbs[0] || limb === limbs[1] ? accent : ink);
  }
  strokePath(torso, outline, ink);
  strokePath(torso, line * 1.15, accent);

  // Head
  ctx.beginPath();
  ctx.ellipse(joints.head.x, joints.head.y, 0.13, 0.14, joints.lean, 0, Math.PI * 2);
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = line * 0.7;
  ctx.stroke();

  // Face: eyes and a small mouth, looking toward the lean.
  const eyeX = joints.head.x + joints.lean * 0.4;
  ctx.fillStyle = ink;
  ctx.beginPath(); ctx.ellipse(eyeX - 0.04, joints.head.y - 0.01, 0.018, 0.026, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(eyeX + 0.04, joints.head.y - 0.01, 0.018, 0.026, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = line * 0.4;
  ctx.beginPath();
  ctx.moveTo(joints.head.x - 0.035, joints.head.y + 0.07);
  ctx.quadraticCurveTo(joints.head.x, joints.head.y + 0.1, joints.head.x + 0.035, joints.head.y + 0.07);
  ctx.stroke();
}
