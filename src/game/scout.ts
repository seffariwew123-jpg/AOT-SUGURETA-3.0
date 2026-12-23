import * as THREE from 'three';
import { TextureSet } from './textures';
import { PartState, WeaponMode } from './types';

export type AttackType =
  | 'none'
  | 'ground1'
  | 'ground2'
  | 'ground3'
  | 'airHorizLR'
  | 'airHorizRL'
  | 'airVert'
  | 'slideSpinLR'
  | 'slideSpinRL';

export interface ScoutRig {
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftHookSocket: THREE.Object3D;
  rightHookSocket: THREE.Object3D;
  /** Exhaust #1: Rear central turbine exhaust */
  centerExhaustSocket: THREE.Object3D;
  /** Exhaust #2: Vent underneath LEFT circular wire drum */
  leftNozzleSocket: THREE.Object3D;
  /** Exhaust #3: Vent underneath RIGHT circular wire drum */
  rightNozzleSocket: THREE.Object3D;
  leftFootSocket: THREE.Object3D;
  rightFootSocket: THREE.Object3D;
  leftHandSocket: THREE.Object3D;
  rightHandSocket: THREE.Object3D;
  leftBladeBaseSocket: THREE.Object3D;
  rightBladeBaseSocket: THREE.Object3D;
  leftBladeTipSocket: THREE.Object3D;
  rightBladeTipSocket: THREE.Object3D;
  leftSpearTipSocket: THREE.Object3D;
  rightSpearTipSocket: THREE.Object3D;
  leftSpearTailSocket: THREE.Object3D;
  rightSpearTailSocket: THREE.Object3D;
  neckWoundSocket: THREE.Object3D;
  waistWoundSocket: THREE.Object3D;
  leftShoulderWoundSocket: THREE.Object3D;
  rightShoulderWoundSocket: THREE.Object3D;
  leftHipWoundSocket: THREE.Object3D;
  rightHipWoundSocket: THREE.Object3D;
  chestSteamSocket: THREE.Object3D;
  leftCheekMarkSocket: THREE.Object3D;
  rightCheekMarkSocket: THREE.Object3D;
  updatePose: (params: {
    dt: number;
    time: number;
    speed: number;
    grounded: boolean;
    sliding: boolean;
    leftHooked: boolean;
    rightHooked: boolean;
    boosting: boolean;
    megadashing: boolean;
    dodgeTilt: number;
    strafeInput: number;
    forwardInput: number;
    verticalVel: number;
    camPitch: number;
    freeFall: boolean;
    freeFallDive: number;
    airBoosting: boolean;
    weaponMode: WeaponMode;
    attackType: AttackType;
    attackProgress: number; // 0..1
    reloading: boolean;
    reloadProgress: number; // 0..1
    ejectAnim: number; // 0..1
    bladeSegments: number; // 0..8
    leftBladeSegments: number; // 0..8
    rightBladeSegments: number; // 0..8
    leftBagBlades: number; // 0..6
    rightBagBlades: number; // 0..6
    leftSpears: number; // 0..4
    rightSpears: number; // 0..4
    spearAimTimer: number; // seconds remaining holding aim pose
    spearAimSide: -1 | 1;
    spearAimElev: number; // exact world elevation angle toward target
    spearCharging: boolean; // true during 0.5s pre-launch ignition charge
    spearRecoil: number; // 0..1
    headState: PartState;
    upperTorsoState: PartState;
    lowerTorsoState: PartState;
    leftArmState: PartState;
    rightArmState: PartState;
    leftLegState: PartState;
    rightLegState: PartState;
    canLeftWeapon: boolean;
    canRightWeapon: boolean;
    hopping: boolean;
    crawling: boolean;
    lowerTorsoFatalCrawl: boolean;
    dead: boolean;
    deathFallProgress: number; // 0..1
    legsToppleAngle: number;
    legsToppleDirX: number;
    legsToppleDirZ: number;
    showGear?: boolean;
    clothesTorn?: boolean;
    tornParts?: {
      leftArm?: boolean;
      rightArm?: boolean;
      leftLeg?: boolean;
      rightLeg?: boolean;
      lowerTorso?: boolean;
    };
    shifterMarksOpacity?: number;
    shifterMarksStyle?: 'attack' | 'female' | 'armored';
    biteProgress?: number; // 0..1 raises hand to mouth to bite
    regenProgress?: {
      leftArm?: number;
      rightArm?: number;
      leftLeg?: number;
      rightLeg?: number;
      lowerTorso?: number;
    };
    pilotMode?: 'none' | 'inside' | 'peek' | 'emerge' | 'emergeLegs';
    pilotPull?: number; // 0..1 progress during emerge / emergeLegs
    hideHead?: boolean;
  }) => void;
  animJoints?: {
    body: THREE.Object3D;
    torso: THREE.Object3D;
    head: THREE.Object3D;
    lShoulder: THREE.Object3D;
    rShoulder: THREE.Object3D;
    lHip: THREE.Object3D;
    rHip: THREE.Object3D;
  };
  resetPoseState?: () => void;
  dispose: () => void;
}

function makeTorsoFrontTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  // Clean off-white inner shirt
  ctx.fillStyle = '#e6e0d4';
  ctx.fillRect(0, 0, 128, 128);
  // Cropped brown Survey Corps jacket
  ctx.fillStyle = '#8b613c';
  ctx.fillRect(0, 0, 128, 72);
  // Clean front opening showing shirt
  ctx.fillStyle = '#e6e0d4';
  ctx.fillRect(46, 0, 36, 72);
  // Subtle jacket lapel edges
  ctx.fillStyle = '#6c492a';
  ctx.fillRect(40, 0, 6, 72);
  ctx.fillRect(82, 0, 6, 72);
  // Pure dark brown leather shoulder straps (vertical, NOT an X!)
  ctx.fillStyle = '#3b281b';
  ctx.fillRect(22, 0, 12, 108);
  ctx.fillRect(94, 0, 12, 108);
  // Belly / chest horizontal leather strap + waist belt
  ctx.fillStyle = '#3b281b';
  ctx.fillRect(0, 56, 128, 9);
  ctx.fillRect(0, 82, 128, 10);
  ctx.fillRect(0, 104, 128, 15);
  // Subtle grey metal buckles
  ctx.fillStyle = '#9aa3ac';
  ctx.fillRect(56, 80, 16, 14);
  ctx.fillRect(54, 103, 20, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTorsoBackTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e6e0d4';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#8b613c';
  ctx.fillRect(0, 0, 128, 72);
  // Simple clean crest silhouette on upper back
  ctx.fillStyle = '#dce4ec';
  ctx.beginPath();
  ctx.moveTo(64, 12);
  ctx.lineTo(86, 22);
  ctx.lineTo(80, 52);
  ctx.lineTo(64, 62);
  ctx.lineTo(48, 52);
  ctx.lineTo(42, 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2d5c7a';
  ctx.fillRect(53, 22, 11, 24);
  ctx.fillStyle = '#bfc8d1';
  ctx.fillRect(64, 22, 11, 24);
  // Vertical shoulder straps on back
  ctx.fillStyle = '#3b281b';
  ctx.fillRect(22, 0, 12, 108);
  ctx.fillRect(94, 0, 12, 108);
  // Lower back horizontal leather strap + waist belt
  ctx.fillRect(0, 82, 128, 10);
  ctx.fillRect(0, 104, 128, 15);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Matching side texture for Scout torso so armpits and lower sides align seamlessly with front/back */
function makeTorsoSideTexture(torn = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  // Off-white shirt lower torso (matches front/back y=72..128)
  ctx.fillStyle = torn ? '#d9ccb8' : '#e6e0d4';
  ctx.fillRect(0, 0, 128, 128);
  // Cropped brown Survey Corps jacket upper half (matches front/back y=0..72)
  ctx.fillStyle = torn ? '#755032' : '#8b613c';
  if (torn) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(128, 0);
    ctx.lineTo(128, 66);
    ctx.lineTo(92, 54);
    ctx.lineTo(66, 70);
    ctx.lineTo(34, 52);
    ctx.lineTo(0, 62);
    ctx.closePath();
    ctx.fill();
    // Subtle torn skin peek on lower side
    ctx.fillStyle = '#e6c5a3';
    ctx.beginPath();
    ctx.moveTo(28, 128);
    ctx.lineTo(48, 96);
    ctx.lineTo(74, 108);
    ctx.lineTo(98, 94);
    ctx.lineTo(108, 128);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(38, 24, 16, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(22, 68);
    ctx.lineTo(54, 88);
    ctx.moveTo(78, 62);
    ctx.lineTo(106, 86);
    ctx.stroke();
  } else {
    ctx.fillRect(0, 0, 128, 72);
    // Subtle jacket bottom hem shadow
    ctx.fillStyle = '#6c492a';
    ctx.fillRect(0, 68, 128, 4);
    // Horizontal leather belly strap + waist belt (matches front/back exactly!)
    ctx.fillStyle = '#3b281b';
    ctx.fillRect(0, 56, 128, 9);
    ctx.fillRect(0, 82, 128, 10);
    ctx.fillRect(0, 104, 128, 15);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGripTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#473022';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#291a11';
  ctx.lineWidth = 2;
  for (let i = -64; i < 128; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 64, 64);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 64, 0);
    ctx.lineTo(i, 64);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Torn/ripped Survey Corps uniform front texture (after Titan shifting!) */
function makeTornTorsoFrontTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d9ccb8';
  ctx.fillRect(0, 0, 128, 128);
  // Scorched/dirtied lower shirt tears exposing skin
  ctx.fillStyle = '#e6c5a3';
  ctx.beginPath();
  ctx.moveTo(22, 128);
  ctx.lineTo(36, 92);
  ctx.lineTo(58, 108);
  ctx.lineTo(74, 86);
  ctx.lineTo(96, 110);
  ctx.lineTo(106, 128);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, 62);
  ctx.lineTo(32, 54);
  ctx.lineTo(24, 78);
  ctx.closePath();
  ctx.fill();
  // Tattered brown jacket remnants
  ctx.fillStyle = '#755032';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(46, 0);
  ctx.lineTo(40, 56);
  ctx.lineTo(28, 44);
  ctx.lineTo(16, 68);
  ctx.lineTo(0, 58);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(82, 0);
  ctx.lineTo(128, 0);
  ctx.lineTo(128, 66);
  ctx.lineTo(106, 72);
  ctx.lineTo(98, 46);
  ctx.lineTo(86, 62);
  ctx.closePath();
  ctx.fill();
  // Dark char / soot rips & scorch streaks
  ctx.fillStyle = 'rgba(28, 22, 20, 0.42)';
  ctx.fillRect(14, 80, 18, 6);
  ctx.fillRect(72, 68, 28, 5);
  ctx.fillRect(42, 34, 16, 4);
  ctx.fillRect(62, 102, 22, 5);
  // Torn diagonal slash scars across fabric
  ctx.strokeStyle = '#3b2418';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(26, 20);
  ctx.lineTo(48, 52);
  ctx.moveTo(88, 16);
  ctx.lineTo(110, 58);
  ctx.moveTo(34, 74);
  ctx.lineTo(54, 102);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Torn/ripped Survey Corps uniform back texture */
function makeTornTorsoBackTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d8ccb8';
  ctx.fillRect(0, 0, 128, 128);
  // Exposed torn skin patch across spine/shoulder (where player bursts out!)
  ctx.fillStyle = '#e6c5a3';
  ctx.beginPath();
  ctx.moveTo(42, 18);
  ctx.lineTo(84, 24);
  ctx.lineTo(78, 86);
  ctx.lineTo(46, 94);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#734e30';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(128, 0);
  ctx.lineTo(128, 64);
  ctx.lineTo(94, 48);
  ctx.lineTo(78, 68);
  ctx.lineTo(64, 30);
  ctx.lineTo(38, 64);
  ctx.lineTo(12, 52);
  ctx.lineTo(0, 68);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30, 22, 18, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(42, 22);
  ctx.lineTo(84, 26);
  ctx.moveTo(48, 84);
  ctx.lineTo(78, 80);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Cropped ripped upper shirt texture when lower torso regenerates (bare lower belly/back + white boxer waistband) */
function makeCroppedShirtTexture(isBack: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  // Bare skin lower torso/waist
  ctx.fillStyle = '#e6c5a3';
  ctx.fillRect(0, 0, 128, 128);
  // Intact upper off-white shirt half
  ctx.fillStyle = '#e6e0d4';
  ctx.fillRect(0, 0, 128, 62);
  // Ragged torn shirt hem across waist
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.lineTo(18, 72);
  ctx.lineTo(36, 58);
  ctx.lineTo(58, 76);
  ctx.lineTo(78, 60);
  ctx.lineTo(100, 74);
  ctx.lineTo(118, 60);
  ctx.lineTo(128, 66);
  ctx.lineTo(128, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();
  // Upper Survey Corps cropped brown jacket
  ctx.fillStyle = '#8b613c';
  if (isBack) {
    ctx.fillRect(0, 0, 128, 52);
  } else {
    ctx.fillRect(0, 0, 38, 54);
    ctx.fillRect(90, 0, 38, 54);
  }
  // Subtle dark torn fabric edge
  ctx.strokeStyle = 'rgba(40, 26, 18, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.lineTo(18, 72);
  ctx.lineTo(36, 58);
  ctx.lineTo(58, 76);
  ctx.lineTo(78, 60);
  ctx.lineTo(100, 74);
  ctx.lineTo(118, 60);
  ctx.lineTo(128, 66);
  ctx.stroke();
  // Crisp white boxer shorts waistband at bottom of torso
  ctx.fillStyle = '#f5f6f8';
  ctx.fillRect(0, 110, 128, 18);
  ctx.fillStyle = '#d4d8de';
  ctx.fillRect(0, 110, 128, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Iconic Attack Titan Shifter facial marks strictly matching image_70542f58.png:
 * ONLY beneath both eyes (no upper brow/forehead marks) — sharp angular zigzagged
 * ribbons tapering to needle points, with crisp dark rusty-crimson edges and
 * striated pale fleshy muscle fibers running along each kink!
 */
function makeShifterFaceMarksTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  type SpineNode = [x: number, y: number, halfW: number];

  const computeOffsetLine = (nodes: SpineNode[], lateralFactor: number): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    const n = nodes.length;
    for (let i = 0; i < n; i++) {
      const [x, y, hw] = nodes[i];
      if (i === n - 1 && hw <= 0.01) {
        out.push([x, y]);
        continue;
      }

      let nx = 1;
      let ny = 0;
      if (i === 0) {
        const dx = nodes[1][0] - x;
        const dy = nodes[1][1] - y;
        const len = Math.hypot(dx, dy) || 1;
        // Perpendicular pointing right of travel direction (downward)
        nx = dy / len;
        ny = -dx / len;
      } else if (i === n - 1) {
        const dx = x - nodes[i - 1][0];
        const dy = y - nodes[i - 1][1];
        const len = Math.hypot(dx, dy) || 1;
        nx = dy / len;
        ny = -dx / len;
      } else {
        const dx1 = x - nodes[i - 1][0];
        const dy1 = y - nodes[i - 1][1];
        const l1 = Math.hypot(dx1, dy1) || 1;
        const n1x = dy1 / l1;
        const n1y = -dx1 / l1;

        const dx2 = nodes[i + 1][0] - x;
        const dy2 = nodes[i + 1][1] - y;
        const l2 = Math.hypot(dx2, dy2) || 1;
        const n2x = dy2 / l2;
        const n2y = -dx2 / l2;

        // Sharp angular miter bisector so every zigzag corner stays crisp!
        let bx = n1x + n2x;
        let by = n1y + n2y;
        const bl = Math.hypot(bx, by) || 1;
        bx /= bl;
        by /= bl;
        const dot = Math.max(0.42, bx * n1x + by * n1y);
        const miter = Math.min(2.1, 1 / dot);
        nx = bx * miter;
        ny = by * miter;
      }

      out.push([x + nx * hw * lateralFactor, y + ny * hw * lateralFactor]);
    }
    return out;
  };

  const drawSharpZigzagRibbon = (nodes: SpineNode[]) => {
    const leftEdge = computeOffsetLine(nodes, -1);
    const rightEdge = computeOffsetLine(nodes, 1);

    const traceRibbon = () => {
      ctx.beginPath();
      ctx.moveTo(leftEdge[0][0], leftEdge[0][1]);
      for (let i = 1; i < leftEdge.length; i++) {
        ctx.lineTo(leftEdge[i][0], leftEdge[i][1]);
      }
      for (let i = rightEdge.length - 2; i >= 0; i--) {
        ctx.lineTo(rightEdge[i][0], rightEdge[i][1]);
      }
      ctx.closePath();
    };

    ctx.save();
    // Base warm rusty-terracotta exposed muscle fill
    traceRibbon();
    ctx.fillStyle = 'rgba(154, 58, 38, 0.96)';
    ctx.fill();

    // Clip striations strictly inside the sharp zigzag ribbon
    ctx.clip();

    // Subtle dark burgundy root shadow only at the very top edge beneath the lower eye
    const topY = nodes[0][1];
    const rootGrad = ctx.createLinearGradient(0, topY, 0, topY + 26);
    rootGrad.addColorStop(0, 'rgba(66, 18, 12, 0.58)');
    rootGrad.addColorStop(1, 'rgba(66, 18, 12, 0)');
    ctx.fillStyle = rootGrad;
    ctx.fillRect(0, topY - 12, size, 40);

    // Alternating sharp pale fleshy fibers & deep dark crimson muscle grooves
    const fibers: Array<{ f: number; color: string; w: number }> = [
      { f: -0.52, color: 'rgba(232, 194, 162, 0.78)', w: 2.3 },
      { f: -0.22, color: 'rgba(88, 22, 15, 0.92)', w: 2.0 },
      { f: 0.04, color: 'rgba(238, 200, 168, 0.74)', w: 2.1 },
      { f: 0.30, color: 'rgba(88, 22, 15, 0.92)', w: 1.9 },
      { f: 0.56, color: 'rgba(226, 186, 154, 0.68)', w: 1.9 },
    ];
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 6;
    ctx.lineCap = 'butt';
    for (const fib of fibers) {
      const pts = computeOffsetLine(nodes, fib.f);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.strokeStyle = fib.color;
      ctx.lineWidth = fib.w;
      ctx.stroke();
    }

    // Fine dark inner crease along the outer vertical walls for high-contrast anime linework
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = 'rgba(78, 18, 13, 0.94)';
    ctx.beginPath();
    ctx.moveTo(leftEdge[0][0], leftEdge[0][1]);
    for (let i = 1; i < leftEdge.length; i++) ctx.lineTo(leftEdge[i][0], leftEdge[i][1]);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rightEdge[0][0], rightEdge[0][1]);
    for (let i = 1; i < rightEdge.length; i++) ctx.lineTo(rightEdge[i][0], rightEdge[i][1]);
    ctx.stroke();

    ctx.restore();

    // Crisp sharp outer dark-crimson edge stroke (NO soft blurred halo!)
    ctx.save();
    traceRibbon();
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 6;
    ctx.strokeStyle = 'rgba(76, 19, 14, 0.88)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  };

  const subdivideFlameSpine = (pts: SpineNode[], segSteps = 8): SpineNode[] => {
    if (pts.length < 3) return pts;
    const out: SpineNode[] = [];
    const n = pts.length;
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(n - 1, i + 2)];
      const steps = i === n - 2 ? segSteps + 1 : segSteps;
      for (let s = 0; s < steps; s++) {
        const t = i === n - 2 && s === segSteps ? 1 : s / segSteps;
        const t2 = t * t;
        const t3 = t2 * t;
        // Uniform Catmull-Rom interpolation for smooth flame flow with sharp end tip
        const interp = (a: number, b: number, c: number, d: number) =>
          0.5 *
          (2 * b +
            (-a + c) * t +
            (2 * a - 5 * b + 4 * c - d) * t2 +
            (-a + 3 * b - 3 * c + d) * t3);
        const x = interp(p0[0], p1[0], p2[0], p3[0]);
        const y = interp(p0[1], p1[1], p2[1], p3[1]);
        const hw = Math.max(0, interp(p0[2], p1[2], p2[2], p3[2]));
        out.push([x, y, i === n - 2 && s === segSteps ? 0 : hw]);
      }
    }
    return out;
  };

  const drawErenLowerEyeFlames = (side: -1 | 1) => {
    const eyeX = 256 + side * 114;
    const eyeY = 236;

    // Strictly beneath both eyes (NO upper brow/temple marks).
    // Right eye (side=+1): down -> curve slightly RIGHT -> drop sharply straight down to a fine point.
    // Left eye  (side=-1): exact mirror opposite (down -> curve slightly LEFT -> sharp downward drop).
    const flameDefs: SpineNode[][] = [
      // 1. Innermost near nose: short delicate flame tongue
      [
        [-62, 18, 4.6],
        [-62, 32, 3.8],
        [-55, 48, 2.7],
        [-61, 66, 1.3],
        [-62, 84, 0],
      ],
      // 2. Inner-mid flame
      [
        [-44, 26, 6.6],
        [-44, 44, 5.6],
        [-32, 64, 4.3],
        [-39, 92, 2.4],
        [-41, 114, 1.0],
        [-41, 130, 0],
      ],
      // 3. Center-inner flame
      [
        [-22, 32, 8.0],
        [-22, 52, 6.8],
        [-6, 78, 5.1],
        [-15, 114, 2.9],
        [-18, 144, 1.2],
        [-19, 166, 0],
      ],
      // 4. Center-outer main flame (thickest & longest iconic cheek streak!)
      [
        [4, 32, 9.4],
        [4, 56, 8.1],
        [23, 86, 6.2],
        [12, 128, 3.8],
        [9, 170, 1.6],
        [7, 210, 0],
      ],
      // 5. Outer-mid flame
      [
        [32, 26, 8.2],
        [32, 48, 6.9],
        [51, 76, 5.1],
        [42, 114, 2.9],
        [39, 144, 1.2],
        [38, 166, 0],
      ],
      // 6. Outer cheek flame
      [
        [56, 16, 6.8],
        [58, 34, 5.5],
        [75, 58, 3.9],
        [68, 86, 2.1],
        [66, 116, 0],
      ],
      // 7. Far outer corner tiny flicker
      [
        [76, 4, 4.4],
        [78, 18, 3.3],
        [89, 34, 1.8],
        [85, 58, 0],
      ],
    ];

    for (const def of flameDefs) {
      const smooth = subdivideFlameSpine(def, 8);
      const mirrored: SpineNode[] = smooth.map(([lx, ly, hw]) => [eyeX + lx * side, eyeY + ly, hw]);
      drawSharpZigzagRibbon(mirrored);
    }
  };

  drawErenLowerEyeFlames(-1);
  drawErenLowerEyeFlames(1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Annie Leonhart / Female Titan human shifter marks matching image_97693904.png:
 *  ONLY the neat curved rows of chunky rounded-rectangular/blocky reddish-brown marks under BOTH eyes,
 *  enlarged so they read clearly and boldly on the character's face! */
function makeFemaleShifterFaceMarksTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const drawUnderEyeRow = (side: -1 | 1) => {
    const eyeX = 256 + side * 114;
    const eyeY = 236;

    // 7 bold, neat chunky rounded-rectangular dashes fanning widely beneath each eye (~1.65x larger)
    const marks = [
      { ox: -76, oy: 20, w: 15.5, h: 46, rot: -0.44 },
      { ox: -52, oy: 34, w: 17.8, h: 58, rot: -0.30 },
      { ox: -26, oy: 42, w: 19.5, h: 68, rot: -0.15 },
      { ox: 0, oy: 45, w: 20.4, h: 72, rot: 0.0 },
      { ox: 26, oy: 42, w: 19.5, h: 68, rot: 0.15 },
      { ox: 52, oy: 34, w: 17.8, h: 58, rot: 0.30 },
      { ox: 76, oy: 20, w: 15.5, h: 46, rot: 0.44 },
    ];
    for (const m of marks) {
      ctx.save();
      ctx.translate(eyeX + m.ox * side, eyeY + m.oy);
      ctx.rotate(m.rot * side);

      // Warm bruised reddish-brown soft outer halo
      ctx.fillStyle = 'rgba(130, 44, 34, 0.38)';
      ctx.beginPath();
      ctx.roundRect(-m.w * 0.64, -m.h * 0.56, m.w * 1.28, m.h * 1.12, 6.2);
      ctx.fill();

      // Rich deep reddish-brown main rounded-block mark
      ctx.fillStyle = 'rgba(98, 29, 24, 0.94)';
      ctx.beginPath();
      ctx.roundRect(-m.w * 0.5, -m.h * 0.5, m.w, m.h, 4.6);
      ctx.fill();

      // Subtle inner vertical fiber highlight matching close-up anime detail
      ctx.fillStyle = 'rgba(164, 78, 60, 0.24)';
      ctx.beginPath();
      ctx.roundRect(-m.w * 0.18, -m.h * 0.36, m.w * 0.36, m.h * 0.72, 2.2);
      ctx.fill();

      ctx.restore();
    }
  };

  drawUnderEyeRow(-1);
  drawUnderEyeRow(1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Armored Titan shifter face marks:
 * Clean, straight vertical lines descending directly from beneath both eyes down to the jawline.
 */
function makeArmoredShifterFaceMarksTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  ctx.lineCap = 'round';

  const drawSide = (dir: -1 | 1) => {
    // Straight, clean vertical lines dropping from under each eye directly to the jawline
    const lines = [
      { ox: 28, y0: 112, y1: 186, w: 3.6 },
      { ox: 42, y0: 110, y1: 204, w: 4.2 },
      { ox: 56, y0: 108, y1: 214, w: 4.6 },
      { ox: 70, y0: 108, y1: 208, w: 4.0 },
      { ox: 84, y0: 110, y1: 192, w: 3.4 },
    ];
    for (const l of lines) {
      const x = cx + dir * l.ox;
      const grad = ctx.createLinearGradient(x, l.y0, x, l.y1);
      grad.addColorStop(0, 'rgba(116, 28, 22, 0.94)');
      grad.addColorStop(0.75, 'rgba(136, 38, 30, 0.86)');
      grad.addColorStop(1, 'rgba(136, 38, 30, 0.0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = l.w;
      ctx.beginPath();
      ctx.moveTo(x, l.y0);
      ctx.lineTo(x, l.y1);
      ctx.stroke();
    }
  };

  drawSide(-1);
  drawSide(1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Tall Roblox-proportioned Scout with:
 * - Square blank head (NO face!) + sleek blocky dark hair + toggleable Shifter facial marks
 * - Proper vertical shoulder harness straps + belly & lower-back horizontal leather straps
 * - Authentic cool grey-steel 3D ODM gear (NO yellow/brass!) with leather tank straps
 * - 3 exact exhaust sockets: rear center barrel + underside vent of left drum + underside vent of right drum
 * - Authentic Ultrahard Steel Dual Swords (curved crosshatched grip, dual trigger guard, curved brake lever, 8 diagonal snap-off blade segments!)
 */
export function createScoutRig(textures: TextureSet): ScoutRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const localTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const frontTex = makeTorsoFrontTexture();
  const backTex = makeTorsoBackTexture();
  const sideTex = makeTorsoSideTexture(false);
  const tornFrontTex = makeTornTorsoFrontTexture();
  const tornBackTex = makeTornTorsoBackTexture();
  const tornSideTex = makeTorsoSideTexture(true);
  const croppedFrontTex = makeCroppedShirtTexture(false);
  const croppedBackTex = makeCroppedShirtTexture(true);
  const shifterMarksTex = makeShifterFaceMarksTexture();
  const femaleShifterMarksTex = makeFemaleShifterFaceMarksTexture();
  const armoredShifterMarksTex = makeArmoredShifterFaceMarksTexture();
  const gripTex = makeGripTexture();
  localTex.push(
    frontTex,
    backTex,
    sideTex,
    tornFrontTex,
    tornBackTex,
    tornSideTex,
    croppedFrontTex,
    croppedBackTex,
    shifterMarksTex,
    femaleShifterMarksTex,
    armoredShifterMarksTex,
    gripTex
  );
  const gripMat = trackMat(new THREE.MeshLambertMaterial({ map: gripTex }));

  // Body materials
  const skinMat = trackMat(new THREE.MeshLambertMaterial({ color: '#e6c5a3' }));
  const whiteBoxerMat = trackMat(new THREE.MeshLambertMaterial({ color: '#f5f6f8' }));
  const boxerBandMat = trackMat(new THREE.MeshLambertMaterial({ color: '#dde1e7' }));
  const hairMat = trackMat(new THREE.MeshLambertMaterial({ color: '#1d1815' }));
  const jacketMat = trackMat(new THREE.MeshLambertMaterial({ color: '#8b613c' }));
  const tornJacketMat = trackMat(new THREE.MeshLambertMaterial({ color: '#6b472b' }));
  const torsoFrontMat = trackMat(new THREE.MeshLambertMaterial({ map: frontTex }));
  const torsoBackMat = trackMat(new THREE.MeshLambertMaterial({ map: backTex }));
  const torsoSideMat = trackMat(new THREE.MeshLambertMaterial({ map: sideTex }));
  const tornTorsoFrontMat = trackMat(new THREE.MeshLambertMaterial({ map: tornFrontTex }));
  const tornTorsoBackMat = trackMat(new THREE.MeshLambertMaterial({ map: tornBackTex }));
  const tornTorsoSideMat = trackMat(new THREE.MeshLambertMaterial({ map: tornSideTex }));
  const croppedTorsoFrontMat = trackMat(new THREE.MeshLambertMaterial({ map: croppedFrontTex }));
  const croppedTorsoBackMat = trackMat(new THREE.MeshLambertMaterial({ map: croppedBackTex }));
  const pantsMat = trackMat(new THREE.MeshLambertMaterial({ color: '#e4dfd4' }));
  const tornPantsMat = trackMat(new THREE.MeshLambertMaterial({ color: '#bdb09e' }));
  const leatherStrapMat = trackMat(new THREE.MeshLambertMaterial({ color: '#4a311f' }));
  const bootMat = trackMat(new THREE.MeshLambertMaterial({ color: '#2b2420' }));
  const shifterMarksMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shifterMarksTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const regenFleshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      emissive: new THREE.Color('#7f1d1d'),
      emissiveIntensity: 0.45,
      roughness: 0.45,
      metalness: 0.08,
    })
  );

  // Pure cool silver-grey ODM steel (NO yellow/gold/brass tint anywhere!)
  const silverSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.metalColor,
      color: '#b8c0c8',
      roughness: 0.28,
      metalness: 0.85,
    })
  );
  const boxMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#737b84',
      roughness: 0.36,
      metalness: 0.78,
    })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2c3136',
      roughness: 0.44,
      metalness: 0.72,
    })
  );
  const drumCenterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#464d54',
      roughness: 0.48,
      metalness: 0.6,
    })
  );
  const cableBlackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#141619',
      roughness: 0.55,
      metalness: 0.2,
    })
  );

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Upper body pivot placed EXACTLY at the waist (y = 1.18) so waist pushes forward & chest arches back!
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.18, 0);
  body.add(upperBody);

  // ── Tall Roblox R6 Character Proportions (~2.78m height) ──
  const cleanTorsoMats = [torsoSideMat, torsoSideMat, jacketMat, pantsMat, torsoBackMat, torsoFrontMat];
  const tornTorsoMats = [tornTorsoSideMat, tornTorsoSideMat, tornJacketMat, tornPantsMat, tornTorsoBackMat, tornTorsoFrontMat];
  const croppedTorsoMats = [skinMat, skinMat, jacketMat, whiteBoxerMat, croppedTorsoBackMat, croppedTorsoFrontMat];
  const bareTorsoMats = [skinMat, skinMat, skinMat, whiteBoxerMat, skinMat, skinMat];
  const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 1.04, 0.46)), cleanTorsoMats);
  torso.position.y = 0.48;
  upperBody.add(torso);

  // Clean white boxer shorts waistband wrapping bottom of pelvis/torso (hidden unless torn!)
  const boxerWaist = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.95, 0.16, 0.49)),
    whiteBoxerMat
  );
  boxerWaist.position.set(0, 0.04, 0);
  boxerWaist.visible = false;
  upperBody.add(boxerWaist);

  const boxerBand = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.96, 0.045, 0.5)),
    boxerBandMat
  );
  boxerBand.position.set(0, 0.11, 0);
  boxerBand.visible = false;
  upperBody.add(boxerBand);

  const chestSteamSocket = new THREE.Object3D();
  chestSteamSocket.position.set(0, 0.56, 0);
  upperBody.add(chestSteamSocket);

  // Physical 3D shoulder straps & belly/back belt strap for crisp depth!
  const shStrapGeo = trackGeo(new THREE.BoxGeometry(0.11, 1.08, 0.5));
  const shStrapL = new THREE.Mesh(shStrapGeo, leatherStrapMat);
  shStrapL.position.set(-0.27, 0.48, 0);
  upperBody.add(shStrapL);
  const shStrapR = new THREE.Mesh(shStrapGeo, leatherStrapMat);
  shStrapR.position.set(0.27, 0.48, 0);
  upperBody.add(shStrapR);

  const bellyBelt = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.96, 0.1, 0.5)),
    leatherStrapMat
  );
  bellyBelt.position.set(0, 0.2, 0);
  upperBody.add(bellyBelt);

  const waistBelt = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.98, 0.13, 0.52)),
    leatherStrapMat
  );
  waistBelt.position.set(0, 1.18, 0);
  body.add(waistBelt);

  // Stylized wound cap & white bandage materials for dismembered joints
  const woundCapMat = trackMat(
    new THREE.MeshLambertMaterial({ color: '#7f1d1d' })
  );
  const woundCoreMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#b91c1c' })
  );
  const bandageMat = trackMat(
    new THREE.MeshLambertMaterial({ color: '#f1f5f9' })
  );
  const bandageCrossMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#dc2626' })
  );

  const makeWoundGroup = (w: number, h: number, d: number, vertical = false) => {
    const cap = new THREE.Group();
    const outer = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), woundCapMat);
    const inner = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w * 0.62, h * 1.15, d * 0.62)),
      woundCoreMat
    );
    cap.add(outer, inner);
    cap.visible = false;

    const wrap = new THREE.Group();
    const bw = vertical ? w * 1.08 : w * 1.25;
    const bh = vertical ? h * 1.7 : h * 1.08;
    const bd = d * 1.08;
    const cloth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, bh, bd)), bandageMat);
    const strip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bw * 1.05, Math.min(bh, 0.08), bd * 1.05)),
      bandageCrossMat
    );
    wrap.add(cloth, strip);
    wrap.visible = false;

    const sock = new THREE.Object3D();
    return { cap, wrap, sock };
  };

  // Neck wound (when head lost)
  const neckWound = makeWoundGroup(0.32, 0.08, 0.32, true);
  neckWound.cap.position.set(0, 1.02, 0);
  neckWound.wrap.position.set(0, 1.03, 0);
  neckWound.sock.position.set(0, 1.08, 0);
  upperBody.add(neckWound.cap, neckWound.wrap, neckWound.sock);

  // Upper waist underside wound (when lower torso split away)
  const upperWaistWound = makeWoundGroup(0.86, 0.1, 0.42, true);
  upperWaistWound.cap.position.set(0, -0.04, 0);
  upperWaistWound.wrap.position.set(0, -0.04, 0);
  upperBody.add(upperWaistWound.cap, upperWaistWound.wrap);

  // Lower waist top wound (when upper torso destroyed, visible on standing legs!)
  const lowerWaistWound = makeWoundGroup(0.86, 0.12, 0.44, true);
  lowerWaistWound.cap.position.set(0, 1.22, 0);
  lowerWaistWound.wrap.position.set(0, 1.22, 0);
  lowerWaistWound.sock.position.set(0, 1.28, 0);
  body.add(lowerWaistWound.cap, lowerWaistWound.wrap, lowerWaistWound.sock);

  // Shoulder wounds (left/right arm severed)
  const leftShoulderWound = makeWoundGroup(0.1, 0.34, 0.36, false);
  leftShoulderWound.cap.position.set(-0.48, 0.82, 0);
  leftShoulderWound.wrap.position.set(-0.5, 0.82, 0);
  leftShoulderWound.sock.position.set(-0.54, 0.82, 0);
  upperBody.add(leftShoulderWound.cap, leftShoulderWound.wrap, leftShoulderWound.sock);

  const rightShoulderWound = makeWoundGroup(0.1, 0.34, 0.36, false);
  rightShoulderWound.cap.position.set(0.48, 0.82, 0);
  rightShoulderWound.wrap.position.set(0.5, 0.82, 0);
  rightShoulderWound.sock.position.set(0.54, 0.82, 0);
  upperBody.add(rightShoulderWound.cap, rightShoulderWound.wrap, rightShoulderWound.sock);

  // Hip wounds (left/right leg severed)
  const leftHipWound = makeWoundGroup(0.38, 0.1, 0.39, true);
  leftHipWound.cap.position.set(-0.23, 1.12, 0);
  leftHipWound.wrap.position.set(-0.23, 1.11, 0);
  leftHipWound.sock.position.set(-0.23, 1.05, 0);
  body.add(leftHipWound.cap, leftHipWound.wrap, leftHipWound.sock);

  const rightHipWound = makeWoundGroup(0.38, 0.1, 0.39, true);
  rightHipWound.cap.position.set(0.23, 1.12, 0);
  rightHipWound.wrap.position.set(0.23, 1.11, 0);
  rightHipWound.sock.position.set(0.23, 1.05, 0);
  body.add(rightHipWound.cap, rightHipWound.wrap, rightHipWound.sock);

  // Square Blocky Head (NO FACE!) + sleek layered blocky dark hair
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.28;

  const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.56, 0.56)), skinMat);
  headGroup.add(head);

  // Blocky hair top + back + sides + subtle front bangs (clean Roblox/anime silhouette, NO face)
  const hairTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.22, 0.62)), hairMat);
  hairTop.position.set(0, 0.22, 0.01);
  headGroup.add(hairTop);

  const hairBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 0.5, 0.18)), hairMat);
  hairBack.position.set(0, 0.04, 0.23);
  headGroup.add(hairBack);

  const hairSideL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.36, 0.54)), hairMat);
  hairSideL.position.set(-0.27, 0.1, 0.04);
  headGroup.add(hairSideL);

  const hairSideR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.36, 0.54)), hairMat);
  hairSideR.position.set(0.27, 0.1, 0.04);
  headGroup.add(hairSideR);

  // Clean front bangs overhang (top edge only)
  const hairBangs = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.15, 0.1)), hairMat);
  hairBangs.position.set(0, 0.18, -0.27);
  headGroup.add(hairBangs);

  // Shifter facial marks overlay (appears after exiting Titan form!)
  const marksPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.54, 0.52)), shifterMarksMat);
  marksPlane.position.set(0, -0.02, -0.285);
  marksPlane.rotation.y = Math.PI; // face forward along -Z!
  marksPlane.visible = false;
  headGroup.add(marksPlane);

  const leftCheekMarkSocket = new THREE.Object3D();
  leftCheekMarkSocket.position.set(-0.14, -0.05, -0.32);
  const rightCheekMarkSocket = new THREE.Object3D();
  rightCheekMarkSocket.position.set(0.14, -0.05, -0.32);
  headGroup.add(leftCheekMarkSocket, rightCheekMarkSocket);

  // Visual regenerating flesh stumps (shown growing slowly during 10s Shifter recovery!)
  const regenArmGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.9, 0.34));
  regenArmGeo.translate(0, -0.45, 0);
  const regenLeftArm = new THREE.Mesh(regenArmGeo, regenFleshMat);
  regenLeftArm.position.set(-0.66, 0.9, 0);
  regenLeftArm.visible = false;
  const regenRightArm = new THREE.Mesh(regenArmGeo, regenFleshMat);
  regenRightArm.position.set(0.66, 0.9, 0);
  regenRightArm.visible = false;
  upperBody.add(regenLeftArm, regenRightArm);

  const regenLegGeo = trackGeo(new THREE.BoxGeometry(0.36, 1.05, 0.36));
  regenLegGeo.translate(0, -0.525, 0);
  const regenLeftLeg = new THREE.Mesh(regenLegGeo, regenFleshMat);
  regenLeftLeg.position.set(-0.23, 1.12, 0);
  regenLeftLeg.visible = false;
  const regenRightLeg = new THREE.Mesh(regenLegGeo, regenFleshMat);
  regenRightLeg.position.set(0.23, 1.12, 0);
  regenRightLeg.visible = false;
  body.add(regenLeftLeg, regenRightLeg);

  const regenWaistGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.42, 0.4));
  regenWaistGeo.translate(0, -0.21, 0);
  const regenLowerTorso = new THREE.Mesh(regenWaistGeo, regenFleshMat);
  regenLowerTorso.position.set(0, 0.0, 0);
  regenLowerTorso.visible = false;
  upperBody.add(regenLowerTorso);

  upperBody.add(headGroup);

  // Tall Slender Arms + Authentic AoT Ultrahard Steel Dual Swords (matching user reference images!)
  const bladeEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#dce4ec',
      roughness: 0.16,
      metalness: 0.94,
    })
  );
  const bladeSeamMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#2b3138' })
  );

  // Build one detailed 8-segment snap-off ODM sword mounted along local -Z
  const buildOdmSword = () => {
    const sword = new THREE.Group();
    sword.position.set(0, -0.96, -0.02);

    // 1. Curved crosshatched brown pistol grip (sweeps down & back)
    const grip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.085, 0.16, 0.34)),
      gripMat
    );
    grip.position.set(0, -0.06, 0.14);
    grip.rotation.x = 0.42;
    sword.add(grip);

    // Steel pommel cap + bottom connector nub
    const pommel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.1, 0.15, 0.08)),
      silverSteelMat
    );
    pommel.position.set(0, -0.14, 0.3);
    pommel.rotation.x = 0.42;
    sword.add(pommel);
    const nub = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.026, 0.032, 0.07, 6)),
      darkMetalMat
    );
    nub.rotation.x = Math.PI / 2 + 0.42;
    nub.position.set(0, -0.18, 0.35);
    sword.add(nub);

    // 2. Brushed steel receiver frame ahead of grip
    const receiver = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.095, 0.18, 0.24)),
      silverSteelMat
    );
    receiver.position.set(0, 0.02, -0.08);
    sword.add(receiver);

    // Slotted blade clamp collar + release latch nub
    const clamp = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, 0.19, 0.13)),
      boxMetalMat
    );
    clamp.position.set(0, 0.04, -0.24);
    sword.add(clamp);

    const latchNub = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.055, 0.06, 0.07)),
      darkMetalMat
    );
    latchNub.position.set(0, 0.13, -0.16);
    sword.add(latchNub);

    // 3. Open dual-trigger guard frame + two inner silver trigger bars
    const guardBottom = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.05, 0.024, 0.19)),
      silverSteelMat
    );
    guardBottom.position.set(0, -0.15, -0.08);
    sword.add(guardBottom);
    const guardFront = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.05, 0.12, 0.024)),
      silverSteelMat
    );
    guardFront.position.set(0, -0.09, -0.17);
    sword.add(guardFront);
    const trigA = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.036, 0.09, 0.022)),
      bladeEdgeMat
    );
    trigA.position.set(0, -0.09, -0.05);
    trigA.rotation.x = 0.22;
    const trigB = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.036, 0.09, 0.022)),
      bladeEdgeMat
    );
    trigB.position.set(0, -0.09, -0.11);
    trigB.rotation.x = 0.22;
    sword.add(trigA, trigB);

    // 4. Hinged steel BRAKE LEVER curving down behind the trigger frame
    const pivotCyl = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.095, 8)),
      boxMetalMat
    );
    pivotCyl.rotation.z = Math.PI / 2;
    pivotCyl.position.set(0, -0.06, -0.24);
    sword.add(pivotCyl);

    const leverCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.08, -0.24),
      new THREE.Vector3(0, -0.21, -0.2),
      new THREE.Vector3(0, -0.28, -0.05),
      new THREE.Vector3(0, -0.36, 0.04),
    ]);
    const brakeLever = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(leverCurve, 8, 0.018, 5, false)),
      silverSteelMat
    );
    sword.add(brakeLever);

    // 5. 8 DISTINCT SNAP-OFF STEEL BLADE SEGMENTS with diagonal box-cutter seams!
    const segLen = 0.26;
    const segHeight = 0.145;
    const segThick = 0.026;
    const bladeSegments: THREE.Group[] = [];
    const baseZ = -0.31;

    for (let i = 0; i < 8; i++) {
      const segGroup = new THREE.Group();
      const zCenter = baseZ - i * segLen - segLen * 0.5;

      // Subtle taper near final segments for sleek silhouette
      const hScale = i === 7 ? 0.96 : 1.0;

      if (i < 7) {
        // Rectangular snap segment with sharp reflective edge strip
        const bodySeg = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(segThick, segHeight * hScale, segLen - 0.008)),
          silverSteelMat
        );
        bodySeg.position.set(0, 0.04, zCenter);
        segGroup.add(bodySeg);

        const edgeSeg = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(segThick * 0.55, 0.036, segLen - 0.008)),
          bladeEdgeMat
        );
        edgeSeg.position.set(0, 0.04 - segHeight * 0.44, zCenter);
        segGroup.add(edgeSeg);

        // Crisp diagonal snap-off score seam line separating adjacent segments
        const seam = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(segThick + 0.006, segHeight * 1.12, 0.014)),
          bladeSeamMat
        );
        seam.position.set(0, 0.04, zCenter - segLen * 0.49);
        seam.rotation.x = 0.34;
        segGroup.add(seam);
      } else {
        // Segment 8: sharp diagonal chisel/box-cutter tip!
        const tipShape = new THREE.Shape();
        const hh = segHeight * 0.5;
        tipShape.moveTo(0, -hh);
        tipShape.lineTo(segLen * 1.18, hh); // Iconic slanted sharp AoT tip edge!
        tipShape.lineTo(0, hh);
        tipShape.closePath();

        const tipGeo = trackGeo(
          new THREE.ExtrudeGeometry(tipShape, {
            depth: segThick,
            bevelEnabled: false,
          })
        );
        tipGeo.center();
        // Extrude lies in XY; rotate so +X extends forward along -Z
        tipGeo.rotateY(Math.PI / 2);
        const tipMesh = new THREE.Mesh(tipGeo, bladeEdgeMat);
        tipMesh.position.set(0, 0.04, zCenter - segLen * 0.08);
        segGroup.add(tipMesh);
      }

      sword.add(segGroup);
      bladeSegments.push(segGroup);
    }

    const bladeBaseSocket = new THREE.Object3D();
    bladeBaseSocket.position.set(0, 0.04, baseZ);
    sword.add(bladeBaseSocket);

    const bladeTipSocket = new THREE.Object3D();
    bladeTipSocket.position.set(0, 0.04, baseZ - 8 * segLen);
    sword.add(bladeTipSocket);

    return { sword, bladeSegments, bladeBaseSocket, bladeTipSocket, baseZ, segLen };
  };

  // Authentic 4-tube forearm Thunder Spear rack (matching reference images!):
  //   4 long slender silver-steel rocket tubes clamped side-by-side with 2 dark bands,
  //   conical warhead tips pointing down-arm (-Y -> points straight FORWARD -Z when raised!),
  //   flared exhaust rocket bells pointing up-arm (+Y -> behind elbow!).
  const spearTubeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9aa7b4',
      roughness: 0.3,
      metalness: 0.84,
    })
  );
  const spearTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#6b7785',
      roughness: 0.32,
      metalness: 0.88,
    })
  );
  const spearBandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2d333b',
      roughness: 0.48,
      metalness: 0.72,
    })
  );

  const buildThunderSpearRack = (side: -1 | 1) => {
    const rack = new THREE.Group();
    // Mounted neatly along outer forearm side, protruding past hand & past elbow
    rack.position.set(side * 0.28, -0.58, -0.02);
    rack.visible = false;

    const spearMeshes: THREE.Group[] = [];
    const tubeGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 2.85, 8));
    const ringGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.055, 8));
    const coneGeo = trackGeo(new THREE.ConeGeometry(0.048, 0.32, 8));
    coneGeo.rotateX(Math.PI); // Tip points -Y (forward when arm raises!)
    const bellGeo = trackGeo(new THREE.CylinderGeometry(0.046, 0.068, 0.22, 8));

    // Compact 4-tube flat-stacked cluster matching reference images 1, 2, 3, 4!
    const offsets: Array<[number, number]> = [
      [0, -0.145],
      [0, -0.048],
      [0, 0.048],
      [0, 0.145],
    ];

    for (let i = 0; i < 4; i++) {
      const [ox, oz] = offsets[i];
      const sp = new THREE.Group();
      sp.position.set(ox + (i === 1 || i === 2 ? side * 0.022 : 0), -0.1, oz);

      const shaft = new THREE.Mesh(tubeGeo, spearTubeMat);
      sp.add(shaft);

      const collar = new THREE.Mesh(ringGeo, spearBandMat);
      collar.position.y = -1.36;
      sp.add(collar);

      const warhead = new THREE.Mesh(coneGeo, spearTipMat);
      warhead.position.y = -1.56;
      sp.add(warhead);

      const nozzle = new THREE.Mesh(bellGeo, spearTipMat);
      nozzle.position.y = 1.5;
      sp.add(nozzle);

      rack.add(sp);
      spearMeshes.push(sp);
    }

    // Two dark gunmetal forearm mounting clamp bands wrapping all 4 spears!
    const bandGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.16, 0.43));
    const bandFront = new THREE.Mesh(bandGeo, spearBandMat);
    bandFront.position.set(side * 0.01, -0.34, 0);
    rack.add(bandFront);

    const bandMid = new THREE.Mesh(bandGeo, spearBandMat);
    bandMid.position.set(side * 0.01, 0.16, 0);
    rack.add(bandMid);

    // Forearm grip strut connecting clamp to arm sleeve
    const strutGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.08, 0.22));
    const strut = new THREE.Mesh(strutGeo, spearBandMat);
    strut.position.set(-side * 0.09, -0.12, 0);
    rack.add(strut);

    // Tip muzzle socket (-Y) & rear exhaust socket (+Y) for blue-green launch flame & black smoke!
    const tipSock = new THREE.Object3D();
    tipSock.position.set(0, -1.72, 0);
    rack.add(tipSock);

    const tailSock = new THREE.Object3D();
    tailSock.position.set(0, 1.58, 0);
    rack.add(tailSock);

    return { rack, spearMeshes, tipSock, tailSock };
  };

  const makeArm = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.67, 0.92, 0);
    const sleeve = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.78, 0.4)), jacketMat);
    sleeve.position.y = -0.39;
    g.add(sleeve);
    const cuff = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.08, 0.42)), bootMat);
    cuff.position.y = -0.8;
    g.add(cuff);
    const hand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.22, 0.38)), skinMat);
    hand.position.y = -0.94;
    g.add(hand);
    const handSock = new THREE.Object3D();
    handSock.position.set(0, -1.04, 0);
    g.add(handSock);
    const swordObj = buildOdmSword();
    g.add(swordObj.sword);
    const spearObj = buildThunderSpearRack(side);
    g.add(spearObj.rack);
    return { g, handSock, swordObj, spearObj };
  };
  const leftArmObj = makeArm(-1);
  const rightArmObj = makeArm(1);
  const leftArm = leftArmObj.g;
  const rightArm = rightArmObj.g;
  const leftHandSocket = leftArmObj.handSock;
  const rightHandSocket = rightArmObj.handSock;
  const leftBladeBaseSocket = leftArmObj.swordObj.bladeBaseSocket;
  const rightBladeBaseSocket = rightArmObj.swordObj.bladeBaseSocket;
  const leftBladeTipSocket = leftArmObj.swordObj.bladeTipSocket;
  const rightBladeTipSocket = rightArmObj.swordObj.bladeTipSocket;
  const leftSpearTipSocket = leftArmObj.spearObj.tipSock;
  const rightSpearTipSocket = rightArmObj.spearObj.tipSock;
  const leftSpearTailSocket = leftArmObj.spearObj.tailSock;
  const rightSpearTailSocket = rightArmObj.spearObj.tailSock;
  upperBody.add(leftArm, rightArm);

  // Tall Slender Legs (flush at ground y = 0)
  const makeLeg = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.23, 1.14, 0);
    const thigh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.54, 0.43)), pantsMat);
    thigh.position.y = -0.27;
    g.add(thigh);
    const s1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.06, 0.46)), leatherStrapMat);
    s1.position.y = -0.22;
    g.add(s1);
    const s2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.06, 0.46)), leatherStrapMat);
    s2.position.y = -0.44;
    g.add(s2);
    const boot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.43, 0.6, 0.44)), bootMat);
    boot.position.y = -0.84;
    g.add(boot);
    // Crisp white boxer short leg sleeve (shown ONLY when this leg's clothing is torn!)
    const boxerLeg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.44, 0.34, 0.45)),
      whiteBoxerMat
    );
    boxerLeg.position.y = -0.17;
    boxerLeg.visible = false;
    g.add(boxerLeg);
    const footSock = new THREE.Object3D();
    footSock.position.set(0, -1.1, 0.14);
    g.add(footSock);
    return { g, footSock, thigh, s1, s2, boot, boxerLeg };
  };
  const leftLegObj = makeLeg(-1);
  const rightLegObj = makeLeg(1);
  const leftLeg = leftLegObj.g;
  const rightLeg = rightLegObj.g;
  const leftFootSocket = leftLegObj.footSock;
  const rightFootSocket = rightLegObj.footSock;
  body.add(leftLeg, rightLeg);

  // ══════════════════════════════════════════════════════════════
  // AUTHENTIC GREY-STEEL 3D ODM GEAR (NO brass/yellow, leather tank straps!)
  // 3 REAL EXHAUST VENTS:
  //   1) Rear center main barrel
  //   2) Vent directly UNDERNEATH left circular drum
  //   3) Vent directly UNDERNEATH right circular drum
  // ══════════════════════════════════════════════════════════════
  const odm = new THREE.Group();
  odm.position.set(0, 1.18, 0.0);
  body.add(odm);

  const rearCore = new THREE.Group();
  rearCore.position.set(0, 0.08, 0.34);
  odm.add(rearCore);

  // Upper spine mounting plates
  const plateGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.24, 0.16));
  const plateL = new THREE.Mesh(plateGeo, silverSteelMat);
  plateL.position.set(-0.22, 0.1, -0.02);
  rearCore.add(plateL);
  const plateR = new THREE.Mesh(plateGeo, silverSteelMat);
  plateR.position.set(0.22, 0.1, -0.02);
  rearCore.add(plateR);

  // Exhaust #1: Central rear turbine jet barrel
  const centralJet = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.18, 0.15, 0.32, 12)),
    silverSteelMat
  );
  centralJet.rotation.x = Math.PI / 2;
  centralJet.position.set(0, -0.04, 0.12);
  rearCore.add(centralJet);

  const jetOpening = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12)),
    darkMetalMat
  );
  jetOpening.rotation.x = Math.PI / 2;
  jetOpening.position.set(0, -0.04, 0.26);
  rearCore.add(jetOpening);

  const jetRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.15, 0.025, 6, 12)), silverSteelMat);
  jetRim.position.set(0, -0.04, 0.29);
  rearCore.add(jetRim);

  const centerExhaustSocket = new THREE.Object3D();
  centerExhaustSocket.position.set(0, -0.04, 0.38);
  rearCore.add(centerExhaustSocket);

  // Flared trumpet bell lathe profile
  const bellPoints = [
    new THREE.Vector2(0.08, 0.0),
    new THREE.Vector2(0.095, 0.14),
    new THREE.Vector2(0.14, 0.26),
    new THREE.Vector2(0.24, 0.36),
    new THREE.Vector2(0.32, 0.42),
  ];
  const bellGeo = trackGeo(new THREE.LatheGeometry(bellPoints, 12));

  const buildOdmSide = (side: -1 | 1) => {
    const drumWing = new THREE.Group();
    drumWing.position.set(side * 0.14, -0.02, 0.08);
    drumWing.rotation.y = -side * 0.42;
    drumWing.rotation.z = -side * 0.1;

    const bell = new THREE.Mesh(bellGeo, silverSteelMat);
    bell.rotation.z = -side * (Math.PI / 2);
    drumWing.add(bell);

    // Large Flat Circular Wire Spool Drum
    const drumGroup = new THREE.Group();
    drumGroup.position.set(side * 0.46, 0, 0);
    drumGroup.rotation.y = side * 0.28;

    const drumOuter = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.11, 16)),
      silverSteelMat
    );
    drumOuter.rotation.z = Math.PI / 2;
    drumGroup.add(drumOuter);

    const drumFace = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.25, 0.25, 0.125, 16)),
      drumCenterMat
    );
    drumFace.rotation.z = Math.PI / 2;
    drumGroup.add(drumFace);

    const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.44, 0.075)), silverSteelMat);
    drumGroup.add(bar);
    const barSlot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.15, 0.34, 0.03)), darkMetalMat);
    drumGroup.add(barSlot);

    // ── Exhaust #2 / #3: Real gas outlet vent directly UNDERNEATH each circular drum! ──
    const underVent = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.06, 0.085, 0.14, 8)),
      darkMetalMat
    );
    underVent.position.set(side * 0.02, -0.34, 0.02);
    drumGroup.add(underVent);

    const underVentRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.08, 0.016, 5, 8)),
      silverSteelMat
    );
    underVentRim.rotation.x = Math.PI / 2;
    underVentRim.position.set(side * 0.02, -0.4, 0.02);
    drumGroup.add(underVentRim);

    const nozzleSock = new THREE.Object3D();
    nozzleSock.position.set(side * 0.02, -0.44, 0.02);
    drumGroup.add(nozzleSock);

    drumWing.add(drumGroup);
    rearCore.add(drumWing);

    // Rectangular hip pack (empty blade box, NO swords)
    const hipPack = new THREE.Group();
    hipPack.position.set(side * 0.64, -0.34, 0.02);
    hipPack.rotation.x = 0.24;
    hipPack.rotation.y = -side * 0.06;

    const mainBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, 0.38, 1.56)),
      boxMetalMat
    );
    mainBox.position.set(0, -0.1, 0.06);
    hipPack.add(mainBox);

    const emptySlot = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.3, 0.04)),
      darkMetalMat
    );
    emptySlot.position.set(0, -0.1, -0.72);
    hipPack.add(emptySlot);

    // 6 visible spare ultrahard steel blade tips stacked inside each hip box!
    const spareBladeTips: THREE.Mesh[] = [];
    const spareTipGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.22, 0.09));
    for (let i = 0; i < 6; i++) {
      const tip = new THREE.Mesh(spareTipGeo, bladeEdgeMat);
      tip.position.set(-0.062 + i * 0.025, -0.1, -0.76);
      hipPack.add(tip);
      spareBladeTips.push(tip);
    }

    const sideStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.025, 0.08, 0.72)),
      silverSteelMat
    );
    sideStrip.position.set(side * 0.13, -0.04, 0.26);
    hipPack.add(sideStrip);

    // Pure cool silver-grey gas tank on top (NO yellow/brass!)
    const gasTank = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.125, 0.125, 1.32, 12)),
      silverSteelMat
    );
    gasTank.rotation.x = Math.PI / 2;
    gasTank.position.set(side * 0.02, 0.22, 0.08);
    hipPack.add(gasTank);

    // Grey steel valve collar & rear cap (NO yellow tint!)
    const frontValve = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.09, 0.125, 0.1, 10)),
      darkMetalMat
    );
    frontValve.rotation.x = Math.PI / 2;
    frontValve.position.set(side * 0.02, 0.22, -0.62);
    hipPack.add(frontValve);

    const rearCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.125, 0.11, 0.12, 10)),
      silverSteelMat
    );
    rearCap.rotation.x = Math.PI / 2;
    rearCap.position.set(side * 0.02, 0.22, 0.78);
    hipPack.add(rearCap);

    // DARK BROWN LEATHER clamping straps holding gas tank to box!
    const strapGeo = trackGeo(new THREE.BoxGeometry(0.31, 0.64, 0.11));
    const strapF = new THREE.Mesh(strapGeo, leatherStrapMat);
    strapF.position.set(side * 0.01, 0.04, -0.26);
    hipPack.add(strapF);
    const strapB = new THREE.Mesh(strapGeo, leatherStrapMat);
    strapB.position.set(side * 0.01, 0.04, 0.44);
    hipPack.add(strapB);

    // Subtle steel buckle rivet on outer leather strap face
    const buckleGeo = trackGeo(new THREE.BoxGeometry(0.03, 0.09, 0.09));
    const buckF = new THREE.Mesh(buckleGeo, silverSteelMat);
    buckF.position.set(side * 0.165, 0.02, -0.26);
    hipPack.add(buckF);
    const buckB = new THREE.Mesh(buckleGeo, silverSteelMat);
    buckB.position.set(side * 0.165, 0.02, 0.44);
    hipPack.add(buckB);

    // Forward grapple anchor muzzle
    const anchorMuzzle = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.045, 0.065, 0.22, 8)),
      darkMetalMat
    );
    anchorMuzzle.rotation.x = Math.PI / 2;
    anchorMuzzle.position.set(side * 0.06, 0.06, -0.78);
    hipPack.add(anchorMuzzle);

    const hookSock = new THREE.Object3D();
    hookSock.position.set(side * 0.06, 0.06, -0.9);
    hipPack.add(hookSock);

    odm.add(hipPack);

    // Diagonal rear support strut
    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.1, -0.02, 0.34),
      new THREE.Vector3(side * 0.38, -0.18, 0.32),
      new THREE.Vector3(side * 0.56, -0.32, 0.3),
    ]);
    const strut = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(strutCurve, 4, 0.032, 6, false)),
      silverSteelMat
    );
    odm.add(strut);

    // Curved black pressure cables looping between drums & side packs
    const hoseOuterCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.56, 0.12, 0.42),
      new THREE.Vector3(side * 0.88, -0.05, 0.72),
      new THREE.Vector3(side * 0.86, -0.58, 0.44),
      new THREE.Vector3(side * 0.7, -0.26, -0.45),
    ]);
    const hoseOuter = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(hoseOuterCurve, 12, 0.024, 5, false)),
      cableBlackMat
    );
    odm.add(hoseOuter);

    const hoseInnerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.42, 0.06, 0.34),
      new THREE.Vector3(side * 0.62, -0.32, 0.58),
      new THREE.Vector3(side * 0.68, -0.08, 0.04),
    ]);
    const hoseInner = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(hoseInnerCurve, 8, 0.02, 5, false)),
      cableBlackMat
    );
    odm.add(hoseInner);

    return { hookSock, nozzleSock, spareBladeTips };
  };

  const leftSide = buildOdmSide(-1);
  const rightSide = buildOdmSide(1);

  let curPitch = 0;
  let curYaw = 0;
  let curRoll = 0;
  let curBodyY = 0;
  let curBodyZ = 0;
  let curUpperPitch = 0;
  let curUpperYaw = 0;
  let curOdmPitch = 0;
  let curOdmOffsetZ = 0;
  let prevVertVel = 0;
  let landSquash = 0;
  let wasGrounded = true;
  let runPhase = 0;
  let prevRootYaw = 0;
  let hasPrevRootYaw = false;
  let smTurnBank = 0;

  const resetPoseState = () => {
    curPitch = 0;
    curYaw = 0;
    curRoll = 0;
    curBodyY = 0;
    curBodyZ = 0;
    curUpperPitch = 0;
    curUpperYaw = 0;
    curOdmPitch = 0;
    curOdmOffsetZ = 0;
    prevVertVel = 0;
    landSquash = 0;
    wasGrounded = true;
    runPhase = 0;
    prevRootYaw = 0;
    hasPrevRootYaw = false;
    smTurnBank = 0;

    body.position.set(0, 0, 0);
    body.rotation.order = 'YXZ';
    body.rotation.set(0, 0, 0);
    upperBody.rotation.set(0, 0, 0);
    headGroup.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, -0.06);
    rightArm.rotation.set(0, 0, 0.06);
    leftLeg.rotation.set(0, 0, 0);
    rightLeg.rotation.set(0, 0, 0);
    leftArmObj.swordObj.sword.rotation.set(0, 0, 0);
    rightArmObj.swordObj.sword.rotation.set(0, 0, 0);
    odm.position.set(0, 1.18, 0);
    odm.rotation.set(0, 0, 0);
  };

  // Verified right-hand-rule signs for Scout facing -Z:
  //   body.rotation.x < 0 => lean FORWARD (-Z) | > 0 => lean BACK (+Z)
  //   upperBody.rotation.x > 0 => arch chest BACK (+Z) from waist
  //   body.rotation.z < 0 => bank RIGHT (+X)   | > 0 => bank LEFT (-X)
  //   arm/leg.rotation.x > 0 => swing FORWARD (-Z) | < 0 => swing BACK (+Z)
  //   arm.rotation.y < 0 => swing forward arm RIGHT (+X) | > 0 => LEFT (-X)
  //   leftArm/leftLeg.rotation.z < 0 => flare OUT LEFT (-X)
  //   rightArm/rightLeg.rotation.z > 0 => flare OUT RIGHT (+X)
  //   headGroup.rotation.x > 0 => look UP (+Z tilts top back)
  const updatePose: ScoutRig['updatePose'] = ({
    dt,
    time,
    speed,
    grounded,
    sliding,
    leftHooked,
    rightHooked,
    boosting,
    megadashing,
    dodgeTilt,
    strafeInput,
    forwardInput,
    verticalVel,
    camPitch,
    freeFall,
    freeFallDive,
    airBoosting,
    weaponMode,
    attackType,
    attackProgress,
    reloading,
    reloadProgress,
    ejectAnim,
    bladeSegments,
    leftBagBlades,
    rightBagBlades,
    leftSpears,
    rightSpears,
    spearAimTimer,
    spearAimSide,
    spearAimElev,
    spearCharging,
    spearRecoil,
    leftBladeSegments,
    rightBladeSegments,
    headState,
    upperTorsoState,
    lowerTorsoState,
    leftArmState,
    rightArmState,
    leftLegState,
    rightLegState,
    canLeftWeapon,
    canRightWeapon,
    hopping,
    crawling,
    lowerTorsoFatalCrawl,
    dead,
    deathFallProgress,
    legsToppleAngle,
    legsToppleDirX,
    legsToppleDirZ,
    showGear = true,
    clothesTorn = false,
    tornParts,
    shifterMarksOpacity = 0,
    shifterMarksStyle = 'attack',
    biteProgress = 0,
    regenProgress,
    pilotMode = 'none',
    pilotPull = 0,
    hideHead = false,
  }) => {
    const isSpears = weaponMode === 'spears';
    const hasHead = headState !== 'severed' && headState !== 'bandaged' && headState !== 'regenerating';
    const hasUpperTorso = upperTorsoState !== 'severed' && upperTorsoState !== 'bandaged' && upperTorsoState !== 'regenerating';
    const hasLowerTorso = lowerTorsoState !== 'severed' && lowerTorsoState !== 'bandaged' && lowerTorsoState !== 'regenerating';
    const hasLeftArm = leftArmState !== 'severed' && leftArmState !== 'bandaged' && leftArmState !== 'regenerating';
    const hasRightArm = rightArmState !== 'severed' && rightArmState !== 'bandaged' && rightArmState !== 'regenerating';
    const hasLeftLeg = leftLegState !== 'severed' && leftLegState !== 'bandaged' && leftLegState !== 'regenerating';
    const hasRightLeg = rightLegState !== 'severed' && rightLegState !== 'bandaged' && rightLegState !== 'regenerating';

    // Per-limb realistic torn clothing state:
    //  • Lost left/right leg -> white boxer half + bare leg + NO boot, NO straps!
    //  • Lost both legs -> full white boxer shorts + both bare legs/feet!
    //  • Lost left/right arm -> bare skin arm (no sleeve/cuff)
    //  • Lost both arms -> FULL outfit stripped (bare torso + bare arms + white boxers + bare legs/feet!)
    //  • Lost lowerTorso -> ONLY the lower part of the shirt/jacket is torn (croppedTorsoMats); pants, boots & waist belt stay intact!
    const armLTorn = Boolean(tornParts?.leftArm);
    const armRTorn = Boolean(tornParts?.rightArm);
    const bothArmsTorn = armLTorn && armRTorn;
    const lowerTorn = Boolean(tornParts?.lowerTorso);
    const legLTorn = Boolean(tornParts?.leftLeg || bothArmsTorn);
    const legRTorn = Boolean(tornParts?.rightLeg || bothArmsTorn);
    const bothLegsTorn = legLTorn && legRTorn;

    // Torso clothing swap
    if (bothArmsTorn) {
      torso.material = bareTorsoMats;
    } else if (lowerTorn) {
      torso.material = croppedTorsoMats;
    } else if (clothesTorn) {
      torso.material = tornTorsoMats;
    } else {
      torso.material = cleanTorsoMats;
    }

    // White boxer waistband visible when wearing full boxers (both legs or both arms lost)
    const showFullBoxerBand = bothLegsTorn || bothArmsTorn;
    boxerWaist.visible = hasUpperTorso && showFullBoxerBand;
    boxerBand.visible = hasUpperTorso && showFullBoxerBand;

    // Left / Right arm clothing (bare skin if that arm or both arms lost)
    const lArmBare = armLTorn || bothArmsTorn;
    const rArmBare = armRTorn || bothArmsTorn;
    (leftArm.children[0] as THREE.Mesh).material = lArmBare
      ? skinMat
      : clothesTorn
        ? tornJacketMat
        : jacketMat;
    (leftArm.children[1] as THREE.Mesh).material = lArmBare ? skinMat : bootMat;
    (rightArm.children[0] as THREE.Mesh).material = rArmBare
      ? skinMat
      : clothesTorn
        ? tornJacketMat
        : jacketMat;
    (rightArm.children[1] as THREE.Mesh).material = rArmBare ? skinMat : bootMat;

    // Left leg clothing (white boxer half + bare skin leg & barefoot if torn!)
    leftLegObj.thigh.material = legLTorn ? skinMat : clothesTorn ? tornPantsMat : pantsMat;
    leftLegObj.boot.material = legLTorn ? skinMat : bootMat;
    leftLegObj.s1.visible = !legLTorn;
    leftLegObj.s2.visible = !legLTorn;
    leftLegObj.boxerLeg.visible = legLTorn;

    // Right leg clothing (white boxer half + bare skin leg & barefoot if torn!)
    rightLegObj.thigh.material = legRTorn ? skinMat : clothesTorn ? tornPantsMat : pantsMat;
    rightLegObj.boot.material = legRTorn ? skinMat : bootMat;
    rightLegObj.s1.visible = !legRTorn;
    rightLegObj.s2.visible = !legRTorn;
    rightLegObj.boxerLeg.visible = legRTorn;

    // Titan Shifter face marks (Eren-style streaks OR Annie-style under-eye/chin ticks!)
    const mo = THREE.MathUtils.clamp(shifterMarksOpacity, 0, 1);
    const targetMarksTex =
      shifterMarksStyle === 'female'
        ? femaleShifterMarksTex
        : shifterMarksStyle === 'armored'
          ? armoredShifterMarksTex
          : shifterMarksTex;
    if (shifterMarksMat.map !== targetMarksTex) {
      shifterMarksMat.map = targetMarksTex;
      shifterMarksMat.needsUpdate = true;
    }
    marksPlane.visible = hasUpperTorso && hasHead && mo > 0.01;
    shifterMarksMat.opacity = mo;

    // Apply structural dismemberment visibility (also keep legs strictly tucked INSIDE the Titan nape during G peek & upper-body F pull!)
    const legsInsideNape = pilotMode === 'peek' || (pilotMode === 'emerge' && pilotPull < 0.92);
    upperBody.visible = hasUpperTorso;
    headGroup.visible = hasUpperTorso && hasHead;
    leftArm.visible = hasUpperTorso && hasLeftArm;
    rightArm.visible = hasUpperTorso && hasRightArm;
    waistBelt.visible = hasLowerTorso && !showFullBoxerBand && !legsInsideNape;
    leftLeg.visible = hasLowerTorso && hasLeftLeg && !legsInsideNape;
    rightLeg.visible = hasLowerTorso && hasRightLeg && !legsInsideNape;
    odm.visible = showGear && hasUpperTorso && hasLowerTorso && !legsInsideNape;
    shStrapL.visible = showGear && !bothArmsTorn;
    shStrapR.visible = showGear && !bothArmsTorn;
    bellyBelt.visible = showGear && !bothArmsTorn && !lowerTorn && !legsInsideNape;

    // Regenerating red-flesh stumps growing gradually during 10s Shifter recovery
    const rLA = regenProgress?.leftArm ?? 0;
    regenLeftArm.visible = hasUpperTorso && leftArmState === 'regenerating' && rLA > 0.01;
    if (regenLeftArm.visible) regenLeftArm.scale.set(1, Math.max(0.05, rLA), 1);

    const rRA = regenProgress?.rightArm ?? 0;
    regenRightArm.visible = hasUpperTorso && rightArmState === 'regenerating' && rRA > 0.01;
    if (regenRightArm.visible) regenRightArm.scale.set(1, Math.max(0.05, rRA), 1);

    const rLL = regenProgress?.leftLeg ?? 0;
    regenLeftLeg.visible = hasLowerTorso && leftLegState === 'regenerating' && rLL > 0.01;
    if (regenLeftLeg.visible) regenLeftLeg.scale.set(1, Math.max(0.05, rLL), 1);

    const rRL = regenProgress?.rightLeg ?? 0;
    regenRightLeg.visible = hasLowerTorso && rightLegState === 'regenerating' && rRL > 0.01;
    if (regenRightLeg.visible) regenRightLeg.scale.set(1, Math.max(0.05, rRL), 1);

    const rLT = regenProgress?.lowerTorso ?? 0;
    regenLowerTorso.visible = hasUpperTorso && lowerTorsoState === 'regenerating' && rLT > 0.01;
    if (regenLowerTorso.visible) regenLowerTorso.scale.set(1, Math.max(0.05, rLT), 1);

    // Show wound caps for severed unbandaged joints, white bandage wraps for bandaged joints!
    neckWound.cap.visible = hasUpperTorso && headState === 'severed';
    neckWound.wrap.visible = hasUpperTorso && headState === 'bandaged';

    upperWaistWound.cap.visible = hasUpperTorso && (lowerTorsoState === 'severed' || lowerTorsoState === 'regenerating');
    upperWaistWound.wrap.visible = hasUpperTorso && lowerTorsoState === 'bandaged';

    lowerWaistWound.cap.visible = !hasUpperTorso && hasLowerTorso;
    lowerWaistWound.wrap.visible = false;

    leftShoulderWound.cap.visible = hasUpperTorso && (leftArmState === 'severed' || leftArmState === 'regenerating');
    leftShoulderWound.wrap.visible = hasUpperTorso && leftArmState === 'bandaged';

    rightShoulderWound.cap.visible = hasUpperTorso && (rightArmState === 'severed' || rightArmState === 'regenerating');
    rightShoulderWound.wrap.visible = hasUpperTorso && rightArmState === 'bandaged';

    leftHipWound.cap.visible = hasLowerTorso && (leftLegState === 'severed' || leftLegState === 'regenerating');
    leftHipWound.wrap.visible = hasLowerTorso && leftLegState === 'bandaged';

    rightHipWound.cap.visible = hasLowerTorso && (rightLegState === 'severed' || rightLegState === 'regenerating');
    rightHipWound.wrap.visible = hasLowerTorso && rightLegState === 'bandaged';

    // Show blade segments ONLY in swords mode & if gear enabled & arm can wield a weapon;
    // show forearm spear racks ONLY in spears mode & if gear enabled & arm can wield a weapon!
    const showLeftWeapon = showGear && canLeftWeapon && hasLeftArm && hasUpperTorso;
    const showRightWeapon = showGear && canRightWeapon && hasRightArm && hasUpperTorso;

    leftArmObj.swordObj.sword.visible = showLeftWeapon && !isSpears;
    rightArmObj.swordObj.sword.visible = showRightWeapon && !isSpears;

    leftArmObj.spearObj.rack.visible = showLeftWeapon && isSpears;
    rightArmObj.spearObj.rack.visible = showRightWeapon && isSpears;
    for (let i = 0; i < 4; i++) {
      leftArmObj.spearObj.spearMeshes[i].visible = showLeftWeapon && isSpears && i < leftSpears;
      rightArmObj.spearObj.spearMeshes[i].visible = showRightWeapon && isSpears && i < rightSpears;
    }

    // Update visible snap-off blade segments (0..8) independently per arm!
    const clampedLeftSegs = !isSpears && showLeftWeapon ? Math.max(0, Math.min(8, leftBladeSegments)) : 0;
    const clampedRightSegs = !isSpears && showRightWeapon ? Math.max(0, Math.min(8, rightBladeSegments)) : 0;
    for (let i = 0; i < 8; i++) {
      leftArmObj.swordObj.bladeSegments[i].visible = i < clampedLeftSegs;
      rightArmObj.swordObj.bladeSegments[i].visible = i < clampedRightSegs;
    }
    leftBladeTipSocket.position.z =
      clampedLeftSegs > 0
        ? leftArmObj.swordObj.baseZ - clampedLeftSegs * leftArmObj.swordObj.segLen
        : leftArmObj.swordObj.baseZ + 0.04;
    rightBladeTipSocket.position.z =
      clampedRightSegs > 0
        ? rightArmObj.swordObj.baseZ - clampedRightSegs * rightArmObj.swordObj.segLen
        : rightArmObj.swordObj.baseZ + 0.04;

    // Update visible spare blades peeking inside left/right hip boxes (0..6)
    for (let i = 0; i < 6; i++) {
      leftSide.spareBladeTips[i].visible = i < leftBagBlades;
      rightSide.spareBladeTips[i].visible = i < rightBagBlades;
    }
    void bladeSegments;

    const anyHook = leftHooked || rightHooked;

    // Subtle landing impact squash
    if (grounded && !wasGrounded && prevVertVel < -10) {
      landSquash = Math.min(0.28, Math.abs(prevVertVel) * 0.008);
    }
    wasGrounded = grounded;
    prevVertVel = verticalVel;
    landSquash = THREE.MathUtils.damp(landSquash, 0, 14, dt);

    // Subtle wind flutter only at real airspeed (never jagged/twitchy)
    const aero = Math.min(1, speed / 110);
    const flutter = Math.sin(time * 16) * 0.03 * aero;
    const rumble = boosting || megadashing || airBoosting ? Math.sin(time * 48) * 0.015 : 0;

    let targetBodyY = 0;
    let targetBodyZ = 0;
    let targetPitch = 0;
    let targetUpperPitch = 0;
    let targetUpperYaw = 0;
    let targetOdmPitch = 0;
    let targetOdmOffsetZ = 0;
    let targetYaw = 0;
    let targetRoll = 0;

    let tLAx = 0, tLAy = 0, tLAz = -0.06;
    let tRAx = 0, tRAy = 0, tRAz = 0.06;
    let tLLx = 0, tLLz = 0;
    let tRLx = 0, tRLz = 0;
    let tHx = 0, tHy = 0, tHz = 0;
    let tSwordRollL = 0;
    let tSwordRollR = 0;
    let tSwordPitch = 0;

    const isDodging = Math.abs(dodgeTilt) > 0.06;
    const isAttacking = attackType !== 'none';

    // EXCLUSIVE top-priority branches: attacks, reloads & eject flicks NEVER mix with FreeFall / airBoost!
    if (reloading) {
      const p = reloadProgress;
      const pull = Math.sin(Math.min(1, p / 0.85) * Math.PI);
      tLAx = -0.35 - pull * 0.15;
      tRAx = -0.35 - pull * 0.15;
      tLAz = -0.35 + pull * 0.25;
      tRAz = 0.35 - pull * 0.25;
      targetUpperPitch = -0.22 * pull;
      tHx = 0.14 * pull;
      tSwordPitch = 0.28 * pull;
    } else if (ejectAnim > 0.01) {
      // Crisp outward flick throwing old blades off both hilts!
      const f = Math.sin(ejectAnim * Math.PI);
      tLAx = 0.95 * f;
      tRAx = 0.95 * f;
      tLAz = -0.92 * f - 0.1;
      tRAz = 0.92 * f + 0.1;
      tSwordPitch = -0.45 * f;
    } else if (isAttacking) {
      // Crisp snappy whip curve: quick wind-up (0..0.14) -> explosive slash (0.14..0.58) -> hold (0.58..1)
      const whip = (t: number) => {
        if (t < 0.14) {
          return -0.14 * Math.sin((t / 0.14) * Math.PI);
        }
        const s = Math.min(1, (t - 0.14) / 0.44);
        return 1 - Math.pow(1 - s, 3.2);
      };

      if (attackType === 'ground1') {
        // Hit 1: FEROCIOUS RIGHT -> LEFT horizontal whip slash (arm & torso turn fast!)
        const w = whip(attackProgress);
        targetPitch = -0.16;
        targetBodyZ = -0.28 * Math.sin(attackProgress * Math.PI);
        targetUpperPitch = -0.22;
        targetUpperYaw = THREE.MathUtils.lerp(-0.72, 0.82, w);
        targetRoll = THREE.MathUtils.lerp(-0.14, 0.14, w);

        // Right arm coiled FAR RIGHT -> whips straight across to FAR LEFT!
        tRAx = 1.56;
        tRAy = THREE.MathUtils.lerp(-1.5, 1.4, w);
        tRAz = 0.08;
        tSwordRollR = Math.PI * 0.5; // Flat razor edge slicing horizontally!

        // Off-hand guard pulled back-left
        tLAx = -0.45;
        tLAy = 0.2;
        tLAz = -0.42;

        // Strong rooted combat lunge stance
        tLLx = 0.42;
        tRLx = -0.42;
        tHx = 0.22;
        tHy = -targetUpperYaw * 0.55;
      } else if (attackType === 'ground2') {
        // Hit 2: FEROCIOUS LEFT -> RIGHT horizontal whip slash!
        const w = whip(attackProgress);
        targetPitch = -0.16;
        targetBodyZ = -0.28 * Math.sin(attackProgress * Math.PI);
        targetUpperPitch = -0.22;
        targetUpperYaw = THREE.MathUtils.lerp(0.72, -0.82, w);
        targetRoll = THREE.MathUtils.lerp(0.14, -0.14, w);

        // Left arm coiled FAR LEFT -> whips straight across to FAR RIGHT!
        tLAx = 1.56;
        tLAy = THREE.MathUtils.lerp(1.5, -1.4, w);
        tLAz = -0.08;
        tSwordRollL = -Math.PI * 0.5;

        tRAx = -0.45;
        tRAy = -0.2;
        tRAz = 0.42;

        tLLx = -0.42;
        tRLx = 0.42;
        tHx = 0.22;
        tHy = -targetUpperYaw * 0.55;
      } else if (attackType === 'ground3') {
        // Hit 3: Wide-open arms coil front-right -> BLAZING fast 360° spin back to right -> heavy finishing strike!
        targetPitch = -0.22;
        targetUpperPitch = -0.2;
        tLAx = 1.56;
        tRAx = 1.56;
        tSwordRollL = -Math.PI * 0.5;
        tSwordRollR = Math.PI * 0.5;
        tLLx = 0.34;
        tRLx = -0.38;
        tHx = 0.24;

        if (attackProgress < 0.16) {
          const t = attackProgress / 0.16;
          targetYaw = THREE.MathUtils.lerp(0, -0.46, t);
          targetUpperYaw = THREE.MathUtils.lerp(0, -0.24, t);
          tLAy = THREE.MathUtils.lerp(0.65, 1.5, t);
          tRAy = THREE.MathUtils.lerp(-0.65, -1.5, t);
          tLAz = -0.14;
          tRAz = 0.14;
        } else if (attackProgress < 0.72) {
          const s = (attackProgress - 0.16) / 0.56;
          const spin = s < 0.5 ? 2 * s * s : 1 - Math.pow(-2 * s + 2, 2) / 2;
          targetYaw = -0.46 - spin * Math.PI * 2; // Fast full 360° returning right back to front-right!
          targetUpperYaw = -0.24;
          tLAy = 1.52;
          tRAy = -1.52;
          tLAz = -0.1;
          tRAz = 0.1;
        } else {
          const s = Math.min(1, (attackProgress - 0.72) / 0.2);
          const hit = 1 - Math.pow(1 - s, 3.2);
          targetYaw = -0.46 - Math.PI * 2;
          targetUpperYaw = THREE.MathUtils.lerp(-0.24, 0.86, hit);
          targetBodyZ = -0.34 * Math.sin(Math.min(1, (attackProgress - 0.72) / 0.28) * Math.PI);
          tLAy = THREE.MathUtils.lerp(1.52, 0.82, hit);
          tRAy = THREE.MathUtils.lerp(-1.52, 1.38, hit);
          tLAz = -0.1;
          tRAz = 0.1;
          tHy = -targetUpperYaw * 0.5;
        }
      } else if (attackType === 'airHorizLR' || attackType === 'airHorizRL') {
        // Directional aerial horizontal spin (1.0s exact, ONLY when holding Space!):
        //   airHorizLR: LEFT -> RIGHT (negative Y rotation)
        //   airHorizRL: RIGHT -> LEFT (positive Y rotation)
        const dirSign = attackType === 'airHorizRL' ? 1 : -1;
        targetBodyY = 0.25;
        targetPitch = -0.24;
        targetUpperPitch = -0.1;
        targetYaw = dirSign * attackProgress * Math.PI * 8;
        tLAx = 1.56;
        tRAx = 1.56;
        tLAy = 1.25;
        tRAy = -1.25;
        tLAz = -0.12;
        tRAz = 0.12;
        tSwordRollL = -Math.PI * 0.5;
        tSwordRollR = Math.PI * 0.5;
        tLLx = -0.26;
        tRLx = -0.42;
        tHx = 0.2;
      } else if (attackType === 'airVert') {
        // Aerial vertical flip (1.0s exact): rapid TOP -> BOTTOM forward flip spin!
        targetBodyY = 1.1;
        targetPitch = -attackProgress * Math.PI * 8; // Negative X = TOP -> BOTTOM flip!
        targetYaw = 0;
        targetRoll = 0;
        tLAx = 1.58;
        tRAx = 1.58;
        tLAy = 0;
        tRAy = 0;
        tLAz = -0.48;
        tRAz = 0.48;
        tLLx = -0.52;
        tRLx = -0.66;
        tHx = 0.22;
      } else if (attackType === 'slideSpinLR' || attackType === 'slideSpinRL') {
        // Hooked slide M1 spin (1.0s exact): rapid 360° horizontal spin with BOTH legs lifted cleanly off the ground!
        const dirSign = attackType === 'slideSpinRL' ? 1 : -1;
        targetBodyY = 0.62;
        targetPitch = 0.22;
        targetUpperPitch = -0.1;
        targetYaw = dirSign * attackProgress * Math.PI * 8;
        targetRoll = 0;
        tLAx = 1.56;
        tRAx = 1.56;
        tLAy = 1.25;
        tRAy = -1.25;
        tLAz = -0.12;
        tRAz = 0.12;
        tSwordRollL = -Math.PI * 0.5;
        tSwordRollR = Math.PI * 0.5;
        // Both boots raised high forward/tucked off the ground throughout the entire spin
        tLLx = 0.96;
        tLLz = -0.1;
        tRLx = 0.66;
        tRLz = 0.12;
        tHx = -0.18;
      }
    } else if (sliding) {
      // Clean heroic low power-slide: lean slightly back, front leg forward, back leg trailing
      targetBodyY = -0.26;
      targetPitch = 0.28;
      targetYaw = -strafeInput * 0.12;
      targetRoll = -strafeInput * 0.16;

      tLLx = 0.78;  // Front boot forward (-Z)
      tLLz = -0.06;
      tRLx = -0.52; // Back boot tucked behind (+Z)
      tRLz = 0.08;

      if (anyHook) {
        // Hooked slide: BOTH arms spread straight wide out horizontally!
        tLAx = 0.08 + flutter * 0.6;
        tLAy = 0;
        tLAz = -1.52;
        tRAx = 0.08 - flutter * 0.6;
        tRAy = 0;
        tRAz = 1.52;
        tSwordPitch = -0.08;
      } else {
        tLAx = -0.25 + flutter;
        tLAz = -0.42;
        tRAx = -0.25 - flutter;
        tRAz = 0.42;
      }

      tHx = -0.24;
      tHy = 0;
      tHz = -targetRoll * 0.5;
    } else if (grounded) {
      // Keep grounded locomotion strictly upright around world Y so turning/spinning never skews the rig!
      hasPrevRootYaw = false;
      prevRootYaw = root.rotation.y;
      smTurnBank = 0;

      // Calibrated precisely to actual human speeds: Walk = 8.5, Sprint = 21.0
      const walkBlend = THREE.MathUtils.clamp(speed / 8.5, 0, 1);
      const sprintBlend = THREE.MathUtils.clamp((speed - 8.5) / 12.5, 0, 1);

      if (speed > 0.35) {
        // Continuous accumulated phase prevents limb jumping/jitter when speed or direction changes!
        // Walk = 6.8 rad/s (~0.92s cycle), Sprint = 11.8 rad/s (~0.53s cycle — clean natural R6 stride)
        const strideFreq = 5.2 + walkBlend * 1.6 + sprintBlend * 5.0;
        runPhase += dt * strideFreq;

        const s = Math.sin(runPhase);
        const c = Math.cos(runPhase);
        const rawW = THREE.MathUtils.clamp((speed - 0.35) / 4.2, 0, 1);
        const strideWeight = rawW * rawW * (3 - 2 * rawW);

        // Subtle grounded walk bob -> crisp athletic sprint lift (no pogo bounce)
        const bob =
          Math.abs(c) * (0.03 * walkBlend + 0.07 * sprintBlend) -
          0.015 * walkBlend -
          0.035 * sprintBlend;
        targetBodyY = bob * strideWeight - landSquash;

        // Sleek natural forward lean without pulsing pitch wobble
        targetPitch = -(0.04 * walkBlend + 0.14 * sprintBlend) - landSquash * 0.32;
        targetUpperPitch = -(0.02 * walkBlend + 0.06 * sprintBlend);
        // Gentle opposite-shoulder counter-twist (stays clean even while spinning fast)
        targetUpperYaw = s * (0.04 * walkBlend + 0.06 * sprintBlend);
        targetYaw = 0;
        // Zero sideways turn tilt so running while turning looks identical to running straight
        targetRoll = 0;

        // Clean wide-open athletic R6 leg stride (balanced front/back in world space, zero chest-kicking)
        const legSwing = 0.48 * walkBlend + 0.44 * sprintBlend;
        const legLeanComp = 0.1 * sprintBlend * strideWeight;
        tLLx = s * legSwing * strideWeight + legLeanComp;
        tRLx = -s * legSwing * strideWeight + legLeanComp;
        tLLz = -0.025;
        tRLz = 0.025;

        // Pure clean opposite arm swing matching legs (no twisted yaw kinks)
        const armSwing = 0.38 * walkBlend + 0.48 * sprintBlend;
        const armLeanComp = 0.12 * sprintBlend * strideWeight;
        tLAx = -s * armSwing * strideWeight + armLeanComp;
        tRAx = s * armSwing * strideWeight + armLeanComp;
        tLAy = 0;
        tRAy = 0;
        tLAz = -0.08 - walkBlend * 0.03 - sprintBlend * 0.06 * strideWeight;
        tRAz = 0.08 + walkBlend * 0.03 + sprintBlend * 0.06 * strideWeight;

        // Smooth head stabilization looking cleanly ahead
        tHx = -(targetPitch + targetUpperPitch) * 0.82 - camPitch * 0.18;
        tHy = -targetUpperYaw * 0.65;
        tHz = 0;
      } else {
        // Reset stride phase cleanly when idle so next step always starts smoothly from neutral!
        runPhase = 0;
        // Calm subtle idle breathing with zero snap
        const breathe = Math.sin(time * 2.2);
        targetBodyY = breathe * 0.022 - landSquash;
        targetPitch = -landSquash * 0.28;
        targetUpperPitch = breathe * 0.014;
        targetUpperYaw = 0;
        targetYaw = 0;
        targetRoll = 0;

        tLLx = 0;
        tRLx = 0;
        tLLz = -0.025;
        tRLz = 0.025;
        tLAx = breathe * 0.02;
        tRAx = -breathe * 0.02;
        tLAz = -0.06 - breathe * 0.012;
        tRAz = 0.06 + breathe * 0.012;
        tHx = -camPitch * 0.22;
        tHy = 0;
        tHz = 0;
      }
    } else if (megadashing) {
      // Sleek forward missile dash: lean forward, arms swept cleanly BACK, legs streamlined BACK
      targetBodyY = 0.05 + rumble;
      targetPitch = -0.78;
      targetYaw = 0;
      targetRoll = -strafeInput * 0.28;

      tLAx = -1.02 + flutter; // BACK (+Z)
      tRAx = -1.02 - flutter;
      tLAz = -0.22;
      tRAz = 0.22;

      tLLx = -0.44 + flutter; // Streamlined trailing behind
      tRLx = -0.58 - flutter;
      tLLz = -0.03;
      tRLz = 0.03;

      tHx = 0.68; // Look straight forward
      tHy = 0;
      tHz = -targetRoll * 0.45;
    } else if (isDodging) {
      // Crisp banked evade glide — NO twisted limbs or wild splits
      targetBodyY = 0.02;
      targetPitch = -0.26 - forwardInput * 0.1;
      targetYaw = dodgeTilt * 0.25;
      targetRoll = dodgeTilt * 0.72;

      tLAx = -0.38;
      tRAx = -0.38;
      tLAz = -0.44;
      tRAz = 0.44;

      tLLx = -0.24;
      tRLx = -0.44;
      tLLz = -0.06;
      tRLz = 0.06;

      tHx = 0.22;
      tHy = -targetYaw * 0.6;
      tHz = -targetRoll * 0.5;
    } else if (anyHook) {
      // Clean heroic Survey Corps ODM flight pose!
      const boostExtra = boosting ? 0.18 : 0;
      targetBodyY = rumble * 0.8;
      targetPitch = -0.34 - aero * 0.22 - boostExtra;
      targetYaw = -strafeInput * 0.14;
      targetRoll = -strafeInput * 0.34;

      // Both arms cleanly swept BACK (classic AoT aerial stance), slightly flared outward
      tLAx = -0.54 - aero * 0.24 - boostExtra + flutter;
      tRAx = -0.54 - aero * 0.24 - boostExtra - flutter;
      tLAz = -0.18 - aero * 0.1;
      tRAz = 0.18 + aero * 0.1;

      // Cohesive natural trailing legs with subtle stagger (zero weird twisting!)
      tLLx = -0.22 - aero * 0.16 + flutter * 0.8;
      tRLx = -0.38 - aero * 0.18 - flutter * 0.8;
      tLLz = -0.04;
      tRLz = 0.04;

      // Head lifted straight ahead toward destination
      tHx = -targetPitch * 0.85 - camPitch * 0.15;
      tHy = -targetYaw * 0.5;
      tHz = -targetRoll * 0.45;
    } else if (airBoosting) {
      // Mid-air Space gas boost pose (works even when falling!):
      // Waist/pelvis pushed FORWARD (-Z), chest arched BACK (+Z), arms pulled slightly back!
      targetBodyY = rumble * 0.9;
      targetBodyZ = -0.22;
      targetPitch = -0.14;
      targetUpperPitch = 0.44;
      targetYaw = -strafeInput * 0.14;
      targetRoll = -strafeInput * 0.24;

      // Arms swept slightly back & flared softly outward
      tLAx = -0.34 + flutter * 0.7;
      tRAx = -0.34 - flutter * 0.7;
      tLAz = -0.24;
      tRAz = 0.24;

      // Legs trailing cleanly behind the forward-thrusting waist
      tLLx = -0.2 + flutter * 0.5;
      tRLx = -0.38 - flutter * 0.5;
      tLLz = -0.05;
      tRLz = 0.05;

      // Counter-pitch head forward so gaze stays locked ahead
      tHx = -0.38 - camPitch * 0.14;
      tHy = -targetYaw * 0.5;
      tHz = -targetRoll * 0.4;
    } else if (freeFall) {
      // Custom FreeFall system:
      //   freeFallDive = 1.0 (looking straight down): head-first upside-down fast dive (head down, legs up!)
      //   freeFallDive = 0.0 (looking forward or above): belly-down spread-eagle air brake (limbs wide open!)
      const d = THREE.MathUtils.clamp(freeFallDive, 0, 1);
      const ffWave = Math.sin(time * (14 + d * 10)) * (0.045 + (1 - d) * 0.04);

      targetBodyY = 0.8 + d * 0.9; // Lift pivot slightly so head doesn't sink when inverted
      targetPitch = THREE.MathUtils.lerp(-Math.PI * 0.52, -Math.PI + 0.14, d);
      targetYaw = -strafeInput * 0.16;
      targetRoll = -strafeInput * (0.28 + (1 - d) * 0.14);

      // Arms: tucked close along flanks in head-first dive, spread wide open in brake!
      tLAx = THREE.MathUtils.lerp(-0.18, -0.58, d) + ffWave * 0.6;
      tRAx = THREE.MathUtils.lerp(-0.18, -0.58, d) - ffWave * 0.6;
      tLAz = THREE.MathUtils.lerp(-1.18, -0.14, d);
      tRAz = THREE.MathUtils.lerp(1.18, 0.14, d);

      // Legs: spread wide open in brake, straight together pointing skyward in dive!
      tLLx = THREE.MathUtils.lerp(-0.26, -0.05, d) + ffWave * 0.5;
      tRLx = THREE.MathUtils.lerp(-0.26, -0.14, d) - ffWave * 0.5;
      tLLz = THREE.MathUtils.lerp(-0.56, -0.03, d);
      tRLz = THREE.MathUtils.lerp(0.56, 0.03, d);

      // Head looks forward in brake, aligned down in dive
      tHx = THREE.MathUtils.lerp(0.75, 0.15, d);
      tHy = -targetYaw * 0.5;
      tHz = -targetRoll * 0.35;
    } else {
      // Dynamic athletic unhooked jump: explosive rise tuck -> balanced mid-air apex -> landing brace
      const jumpBlend = THREE.MathUtils.clamp((verticalVel + 10) / 24, 0, 1); // 1 = rising launch, 0 = descending brace
      const riseFactor = Math.max(0, Math.min(1, verticalVel / 14));
      targetBodyY = 0.08 * riseFactor;
      targetPitch = THREE.MathUtils.lerp(-0.18, -0.06, jumpBlend) - forwardInput * 0.1;
      targetUpperPitch = THREE.MathUtils.lerp(-0.08, 0.06, jumpBlend);
      targetUpperYaw = THREE.MathUtils.lerp(0, -0.14, riseFactor);
      targetYaw = 0;
      targetRoll = -strafeInput * 0.18;

      // Legs: front knee drives high on launch, then opens into landing brace during descent
      tLLx = THREE.MathUtils.lerp(0.18, 0.68, jumpBlend) + (1 - jumpBlend) * flutter * 0.5;
      tRLx = THREE.MathUtils.lerp(-0.24, -0.46, jumpBlend) - (1 - jumpBlend) * flutter * 0.5;
      tLLz = THREE.MathUtils.lerp(-0.09, -0.04, jumpBlend);
      tRLz = THREE.MathUtils.lerp(0.09, 0.04, jumpBlend);

      // Arms: dynamic opposite launch lift transitioning to wide balance spread in descent
      tLAx = THREE.MathUtils.lerp(-0.28, 0.48, jumpBlend) + (1 - jumpBlend) * flutter * 0.6;
      tRAx = THREE.MathUtils.lerp(-0.22, -0.32, jumpBlend) - (1 - jumpBlend) * flutter * 0.6;
      tLAz = THREE.MathUtils.lerp(-0.54, -0.22, jumpBlend);
      tRAz = THREE.MathUtils.lerp(0.54, 0.22, jumpBlend);

      tHx = -(targetPitch + targetUpperPitch) * 0.72 - camPitch * 0.18;
      tHy = -targetUpperYaw * 0.5;
      tHz = -targetRoll * 0.4;
    }

    // ── Dismemberment & Death Procedural Pose Overrides ──
    const movingOnGround = grounded && speed > 1.2;
    if (!hasUpperTorso && hasLowerTorso) {
      // Upper torso destroyed: remaining legs stand briefly, then stagger/topple from blast!
      targetBodyY = 0;
      targetBodyZ = 0;
      targetPitch = legsToppleAngle * legsToppleDirZ;
      targetRoll = -legsToppleAngle * legsToppleDirX;
      targetYaw = 0;
      tLLx = 0.04;
      tRLx = -0.04;
      tLLz = -0.06;
      tRLz = 0.06;
    } else if (dead) {
      // Collapse onto ground on death (head lost / bled out / lower torso bleedout)
      const fall = THREE.MathUtils.clamp(deathFallProgress, 0, 1);
      const eased = 1 - Math.pow(1 - fall, 2);
      targetBodyY = THREE.MathUtils.lerp(lowerTorsoFatalCrawl ? 0.04 : 0, 0.22, eased);
      targetPitch = THREE.MathUtils.lerp(lowerTorsoFatalCrawl ? -1.32 : 0, -1.48, eased);
      targetUpperPitch = 0.08 * eased;
      targetOdmPitch = 1.24 * eased;
      targetOdmOffsetZ = 0.34 * eased;
      targetRoll = 0.15 * eased;
      tLAx = 0.2 * eased;
      tRAx = -0.15 * eased;
      tLAz = -0.65 * eased;
      tRAz = 0.65 * eased;
      tLLx = 0.05;
      tRLx = -0.05;
    } else if (lowerTorsoFatalCrawl || crawling) {
      // Crawling low on ground using intact arm(s), keeping torso & ODM flat above y = 0!
      const phase = time * 5.2;
      const pull = movingOnGround ? Math.sin(phase) : 0;
      const bob = movingOnGround ? Math.abs(Math.cos(phase)) * 0.06 : 0;
      const crawlingAttack = crawling && isAttacking;

      if (lowerTorsoFatalCrawl) {
        targetBodyY = 0.04 + bob;
        targetPitch = -1.32 + bob * 0.3;
        targetUpperPitch = 0.28; // lift head/chest slightly forward while crawling
        targetOdmPitch = 0;
        targetOdmOffsetZ = 0;
      } else {
        targetBodyY = 0.14 + bob;
        targetPitch = -1.36 + bob * 0.3;
        targetUpperPitch = 0.34; // lift head/chest slightly forward while crawling
        targetOdmPitch = 1.12; // keep hip boxes parallel to ground instead of stabbing downward
        targetOdmOffsetZ = 0.26; // lift ODM slightly onto waist flanks so bottom rests flush on y = 0
      }

      if (!crawlingAttack) {
        targetYaw = 0;
        targetUpperYaw = 0;
        tHx = 0.8;
        if (lowerTorsoFatalCrawl) {
          if (movingOnGround) {
            tLAx = 2.08 + pull * 0.28;
            tLAz = -0.28 - Math.max(0, pull) * 0.14;
            tRAx = 2.08 - pull * 0.28;
            tRAz = 0.28 + Math.max(0, -pull) * 0.14;
          } else {
            tLAx = 1.82;
            tLAz = -0.28;
            tRAx = 1.82;
            tRAz = 0.28;
          }
          targetRoll = Math.sin(phase) * (movingOnGround ? 0.1 : 0.02);
        } else {
          if (movingOnGround) {
            tLAx = 1.98 + pull * 0.38;
            tLAz = -0.28 - Math.max(0, pull) * 0.16;
            tRAx = 1.98 - pull * 0.38;
            tRAz = 0.28 + Math.max(0, -pull) * 0.16;
          } else {
            tLAx = 1.65;
            tLAz = -0.28;
            tRAx = 1.65;
            tRAz = 0.28;
          }
          targetRoll = Math.sin(phase) * (movingOnGround ? 0.08 : 0.015);
        }
      } else {
        // Right-arm attack while crawling: stay flat above ground, sweep blade level!
        targetBodyZ = 0;
        targetRoll = 0;
        tRAx = 2.55;
        tLAx = 1.65;
        tLAy = 0;
        tLAz = -0.32;
        tHx = 0.8;
      }
      tLLx = -0.1;
      tRLx = -0.1;
    } else if (hopping && grounded && !anyHook && !sliding) {
      // One leg lost: visibly sway/wobble to balance on the single remaining leg (idle & hopping)!
      const hopPhase = time * 8.2;
      const swayPhase = time * 3.1;
      const hopWave = movingOnGround ? Math.max(0, Math.sin(hopPhase)) : 0;
      const tiltSign = hasLeftLeg ? -1 : 1; // lean slightly onto the standing leg
      const balanceSway = Math.sin(swayPhase) * (movingOnGround ? 0.13 : 0.095);
      const secondaryWobble = Math.cos(swayPhase * 1.7) * (movingOnGround ? 0.06 : 0.04);
      targetBodyY = hopWave * 0.44 + (movingOnGround ? 0 : Math.abs(Math.sin(swayPhase)) * 0.03);
      targetRoll = tiltSign * (0.14 + hopWave * 0.06) + balanceSway + Math.sin(hopPhase * 0.5) * (movingOnGround ? 0.09 : 0);
      targetPitch = (movingOnGround ? -0.15 - hopWave * 0.08 : -0.05) + secondaryWobble;
      targetUpperPitch = -secondaryWobble * 0.8 + (movingOnGround ? 0.08 : 0.04);
      targetUpperYaw = balanceSway * 0.7;
      tLAz = -0.38 - hopWave * 0.24 - Math.max(0, balanceSway) * 1.8;
      tRAz = 0.38 + hopWave * 0.24 + Math.max(0, -balanceSway) * 1.8;
      tLAx = 0.24 - hopWave * 0.38 + balanceSway * 1.1;
      tRAx = 0.24 - hopWave * 0.38 - balanceSway * 1.1;
      tHz = -targetRoll * 0.45;
      if (hasLeftLeg) {
        tLLx = movingOnGround ? Math.sin(hopPhase) * 0.42 : secondaryWobble * 0.4;
        tLLz = 0.11 - balanceSway * 0.35; // keep single leg planted beneath swaying torso
      } else {
        tRLx = movingOnGround ? Math.sin(hopPhase) * 0.42 : secondaryWobble * 0.4;
        tRLz = -0.11 - balanceSway * 0.35;
      }
    }

    const pMode = pilotMode;
    const pPull = THREE.MathUtils.clamp(pilotPull, 0, 1);
    if (pMode === 'inside') {
      // Embedded upright Attack on Titan shifter cockpit pose (matching anime reference shots!)
      const pBreath = Math.sin(time * 2.8);
      const pSway = Math.sin(time * 1.45);
      const moveIntensity = THREE.MathUtils.clamp(speed / 28, 0, 1);
      const pShake = Math.sin(time * 10.0) * 0.025 * moveIntensity;
      targetBodyY = pBreath * 0.025 + pShake;
      targetBodyZ = 0;
      targetPitch = -0.04 + pBreath * 0.018;
      targetUpperPitch = 0.03 + pBreath * 0.02;
      targetUpperYaw = pSway * 0.025;
      targetYaw = 0;
      targetRoll = pSway * 0.018;
      // Arms held straight down closely at sides (embedded inside the tight muscular nape!)
      tLAx = 0.04;
      tRAx = 0.04;
      tLAy = 0;
      tRAy = 0;
      tLAz = -0.1;
      tRAz = 0.1;
      // Legs straight & slightly tucked down
      tLLx = 0.08;
      tRLx = 0.04;
      tLLz = -0.03;
      tRLz = 0.03;
      // Intense focused gaze directly forward into the glowing tendon cocoon
      tHx = -0.06 - moveIntensity * 0.04 + pBreath * 0.02;
      tHy = pSway * 0.035;
      tHz = 0;
    } else if (pMode === 'peek') {
      // Partial exit (G): waist & legs stay strictly INSIDE nape flesh, only upper torso, arms & head lean out!
      const pBreath = Math.sin(time * 2.5);
      targetBodyY = -0.18 + pBreath * 0.02;
      targetBodyZ = -0.06;
      targetPitch = -0.26;
      targetUpperPitch = 0.14 + pBreath * 0.02;
      targetUpperYaw = 0;
      targetYaw = 0;
      targetRoll = Math.sin(time * 1.6) * 0.022;
      // Hands resting forward gripping the parted flesh rim while watching ahead
      tLAx = 1.24 + pBreath * 0.03;
      tRAx = 1.24 + pBreath * 0.03;
      tLAy = 0.18;
      tRAy = -0.18;
      tLAz = -0.46;
      tRAz = 0.46;
      tLLx = 0.45;
      tRLx = 0.42;
      tLLz = -0.05;
      tRLz = 0.05;
      tHx = -0.22;
      tHy = Math.sin(time * 1.1) * 0.05;
      tHz = 0;
    } else if (pMode === 'emerge') {
      // Stage 1 of full exit (F): pilot leans forward, grips nape rim & pulls upper body out (legs remain tucked inside!)
      const struggle = Math.sin(time * 12.0) * 0.045 * (1 - pPull * 0.55);
      targetBodyY = THREE.MathUtils.lerp(-0.14, 0.24, pPull);
      targetBodyZ = THREE.MathUtils.lerp(-0.04, 0.12, pPull);
      targetPitch = THREE.MathUtils.lerp(-0.28, -0.1, pPull);
      targetUpperPitch = THREE.MathUtils.lerp(0.18, 0.08, pPull);
      targetUpperYaw = struggle;
      targetYaw = 0;
      targetRoll = struggle * 0.7;
      tLAx = THREE.MathUtils.lerp(1.44, 0.62, pPull);
      tRAx = THREE.MathUtils.lerp(1.44, 0.62, pPull);
      tLAy = 0.14;
      tRAy = -0.14;
      tLAz = -0.52;
      tRAz = 0.52;
      tLLx = 0.25 + struggle * 0.6;
      tRLx = 0.22 - struggle * 0.6;
      tLLz = -0.05;
      tRLz = 0.05;
      tHx = -0.24;
      tHy = 0;
      tHz = 0;
    } else if (pMode === 'emergeLegs') {
      // Stage 2 of full exit (F): pulls legs cleanly up through nape opening, crouches, & launches upward/backward!
      const tuck = Math.sin(pPull * Math.PI);
      targetBodyY = 0.18 + tuck * 0.26;
      targetBodyZ = 0.12 + pPull * 0.14;
      targetPitch = THREE.MathUtils.lerp(-0.12, 0.14, pPull);
      targetUpperPitch = THREE.MathUtils.lerp(0.12, -0.14, pPull);
      targetUpperYaw = 0;
      targetYaw = 0;
      targetRoll = 0;
      tLAx = THREE.MathUtils.lerp(0.62, -0.38, pPull);
      tRAx = THREE.MathUtils.lerp(0.62, -0.38, pPull);
      tLAz = -0.45;
      tRAz = 0.45;
      tLLx = 1.02 * tuck + 0.14 * (1 - tuck);
      tRLx = 0.86 * tuck - 0.12 * (1 - tuck);
      tLLz = -0.1;
      tRLz = 0.1;
      tHx = THREE.MathUtils.lerp(-0.22, 0.08, pPull);
      tHy = 0;
      tHz = 0;
    }

    headGroup.visible = hasHead && !hideHead;

    const k =
      pMode !== 'none'
        ? 18
        : sliding || megadashing || isDodging
          ? 22
          : dead || !hasUpperTorso
            ? 16
            : grounded
              ? 9.5
              : 14;
    // Scale cyclic limb tracking rate up during walk/sprint so fast strides reach full wide-open extension
    const groundWalkB = grounded ? THREE.MathUtils.clamp(speed / 8.5, 0, 1) : 0;
    const groundSprintB = grounded ? THREE.MathUtils.clamp((speed - 8.5) / 12.5, 0, 1) : 0;
    const kLimb =
      grounded && !sliding && !megadashing && !isDodging && !dead && hasUpperTorso && pMode === 'none'
        ? 9.5 + groundWalkB * 6.5 + groundSprintB * 10.0
        : k;

    // Always use YXZ order for upright/crawling movement so yaw turns rotate cleanly around world Y without tilting sideways!
    body.rotation.order = 'YXZ';

    if (isAttacking) {
      // Zero lag, zero bleed from FreeFall / airBoost during sword swings & spins!
      curBodyY = targetBodyY;
      curBodyZ = targetBodyZ;
      curPitch = targetPitch;
      curUpperPitch = targetUpperPitch;
      curUpperYaw = targetUpperYaw;
      curOdmPitch = targetOdmPitch;
      curOdmOffsetZ = targetOdmOffsetZ;
      curYaw = targetYaw;
      curRoll = targetRoll;

      body.position.y = curBodyY;
      body.position.z = curBodyZ;
      body.rotation.x = curPitch;
      body.rotation.y = curYaw;
      body.rotation.z = curRoll;
      upperBody.rotation.x = curUpperPitch;
      upperBody.rotation.y = curUpperYaw;

      leftArm.rotation.set(tLAx, tLAy, tLAz);
      rightArm.rotation.set(tRAx, tRAy, tRAz);
      leftArmObj.swordObj.sword.rotation.set(tSwordPitch, 0, tSwordRollL);
      rightArmObj.swordObj.sword.rotation.set(tSwordPitch, 0, tSwordRollR);

      leftLeg.rotation.set(tLLx, 0, tLLz);
      rightLeg.rotation.set(tRLx, 0, tRLz);
      headGroup.rotation.set(THREE.MathUtils.clamp(tHx, -0.55, 0.8), tHy, tHz);
    } else {
      curBodyY = THREE.MathUtils.damp(curBodyY, targetBodyY, kLimb, dt);
      curBodyZ = THREE.MathUtils.damp(curBodyZ, targetBodyZ, k, dt);
      curPitch = THREE.MathUtils.damp(curPitch, targetPitch, k, dt);
      curUpperPitch = THREE.MathUtils.damp(curUpperPitch, targetUpperPitch, k, dt);
      curUpperYaw = THREE.MathUtils.damp(curUpperYaw, targetUpperYaw, kLimb, dt);
      curOdmPitch = THREE.MathUtils.damp(curOdmPitch, targetOdmPitch, k, dt);
      curOdmOffsetZ = THREE.MathUtils.damp(curOdmOffsetZ, targetOdmOffsetZ, k, dt);
      curYaw = THREE.MathUtils.damp(curYaw, targetYaw, k, dt);
      curRoll = THREE.MathUtils.damp(curRoll, targetRoll, k, dt);

      body.position.y = curBodyY;
      body.position.z = curBodyZ;
      body.rotation.x = curPitch;
      body.rotation.y = curYaw;
      body.rotation.z = curRoll;
      upperBody.rotation.x = curUpperPitch;
      upperBody.rotation.y = curUpperYaw;

      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, tLAx, kLimb, dt);
      leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, tLAy, kLimb, dt);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, tLAz, kLimb, dt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, tRAx, kLimb, dt);
      rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, tRAy, kLimb, dt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, tRAz, kLimb, dt);
      leftArmObj.swordObj.sword.rotation.set(tSwordPitch, 0, 0);
      rightArmObj.swordObj.sword.rotation.set(tSwordPitch, 0, 0);

      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, tLLx, kLimb, dt);
      leftLeg.rotation.y = THREE.MathUtils.damp(leftLeg.rotation.y, 0, kLimb, dt);
      leftLeg.rotation.z = THREE.MathUtils.damp(leftLeg.rotation.z, tLLz, kLimb, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, tRLx, kLimb, dt);
      rightLeg.rotation.y = THREE.MathUtils.damp(rightLeg.rotation.y, 0, kLimb, dt);
      rightLeg.rotation.z = THREE.MathUtils.damp(rightLeg.rotation.z, tRLz, kLimb, dt);

      headGroup.rotation.x = THREE.MathUtils.damp(
        headGroup.rotation.x,
        THREE.MathUtils.clamp(tHx, -0.55, 0.8),
        k,
        dt
      );
      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, tHy, k, dt);
      headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, tHz, k, dt);
    }

    // Thunder Spear TRUE aim-raise overlay (arm points straight at target elevation + 0.5s charge tremble + recoil kick!)
    if (isSpears && !reloading && !isAttacking) {
      if (spearCharging || spearAimTimer > 0) {
        const aimElev = spearAimElev;
        const rawArmX = Math.PI * 0.5 + aimElev - curPitch - curUpperPitch;
        const clampedAim = THREE.MathUtils.clamp(rawArmX, 0.15, 2.95);
        const vibe = spearCharging ? Math.sin(time * 88) * 0.022 : 0;
        const recoilKick = spearRecoil * 0.34;
        const activeRate = spearCharging ? 34 : 26;

        // Straighten chest & head cleanly toward target so raised arm aims laser-true!
        upperBody.rotation.y = THREE.MathUtils.damp(upperBody.rotation.y, 0, 22, dt);
        headGroup.rotation.x = THREE.MathUtils.damp(
          headGroup.rotation.x,
          THREE.MathUtils.clamp(aimElev * 0.55 - curPitch * 0.65, -0.5, 0.72),
          20,
          dt
        );
        headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, 0, 20, dt);

        if (spearAimSide === 1 && showRightWeapon) {
          rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, clampedAim + recoilKick + vibe, activeRate, dt);
          rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, 0, 26, dt);
          rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, 0.08 + vibe * 0.5, 26, dt);
          if (hasLeftArm && !crawling) {
            leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, clampedAim * 0.68 + 0.12, 16, dt);
            leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, 0, 18, dt);
            leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -0.26, 18, dt);
          }
        } else if (spearAimSide === -1 && showLeftWeapon) {
          leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, clampedAim + recoilKick + vibe, activeRate, dt);
          leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, 0, 26, dt);
          leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -0.08 - vibe * 0.5, 26, dt);
          if (hasRightArm) {
            rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, clampedAim * 0.68 + 0.12, 16, dt);
            rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, 0, 18, dt);
            rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, 0.26, 18, dt);
          }
        }
      } else if (!sliding && !freeFall && !crawling && !dead) {
        // Ready stance showcasing both 4-spear forearm racks cleanly!
        leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, Math.min(leftArm.rotation.z, -0.22), 10, dt);
        rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, Math.max(rightArm.rotation.z, 0.22), 10, dt);
      }
    }

    // Dramatic Titan Shifter hand-bite pose (raises right hand — or left if right severed — directly to mouth!)
    if (biteProgress > 0.01 && !dead && hasUpperTorso) {
      const b = Math.sin(Math.min(1, biteProgress) * Math.PI);
      const lift = Math.min(1, biteProgress * 2.2) * (1 - Math.max(0, (biteProgress - 0.85) / 0.15));
      tHx = THREE.MathUtils.lerp(tHx, -0.34, lift);
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, -0.32 * lift, 22, dt);
      upperBody.rotation.x = THREE.MathUtils.damp(upperBody.rotation.x, -0.18 * lift, 20, dt);
      if (hasRightArm) {
        rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, 2.38 * lift + b * 0.1, 24, dt);
        rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, 0.58 * lift, 24, dt);
        rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, -0.45 * lift, 24, dt);
      } else if (hasLeftArm) {
        leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 2.38 * lift + b * 0.1, 24, dt);
        leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, -0.58 * lift, 24, dt);
        leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, 0.45 * lift, 24, dt);
      }
    }

    odm.position.y = 1.18 + rumble * 0.6;
    odm.position.z = curOdmOffsetZ;
    odm.rotation.x = curOdmPitch;
  };

  return {
    root,
    body,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftHookSocket: leftSide.hookSock,
    rightHookSocket: rightSide.hookSock,
    centerExhaustSocket,
    leftNozzleSocket: leftSide.nozzleSock,
    rightNozzleSocket: rightSide.nozzleSock,
    leftFootSocket,
    rightFootSocket,
    leftHandSocket,
    rightHandSocket,
    leftBladeBaseSocket,
    rightBladeBaseSocket,
    leftBladeTipSocket,
    rightBladeTipSocket,
    leftSpearTipSocket,
    rightSpearTipSocket,
    leftSpearTailSocket,
    rightSpearTailSocket,
    neckWoundSocket: neckWound.sock,
    waistWoundSocket: lowerWaistWound.sock,
    leftShoulderWoundSocket: leftShoulderWound.sock,
    rightShoulderWoundSocket: rightShoulderWound.sock,
    leftHipWoundSocket: leftHipWound.sock,
    rightHipWoundSocket: rightHipWound.sock,
    chestSteamSocket,
    leftCheekMarkSocket,
    rightCheekMarkSocket,
    animJoints: {
      body,
      torso: upperBody,
      head: headGroup,
      lShoulder: leftArm,
      rShoulder: rightArm,
      lHip: leftLeg,
      rHip: rightLeg,
    },
    resetPoseState,
    updatePose,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      localTex.forEach((t) => t.dispose());
    },
  };
}
