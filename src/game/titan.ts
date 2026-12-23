import * as THREE from 'three';
import { PartState, TitanPartKey } from './types';
import { computeCrawlTargets, type CrawlArmState, type CrawlHeightStage, type CrawlMode } from './titanMath';

export interface TitanPoseParams {
  dt: number;
  time: number;
  speed: number;
  grounded: boolean;
  verticalVel: number;
  formationProgress: number; // 0..1 (bone -> muscle/veins -> skin outward from chest!)
  roarAmount: number; // 0..1 arching back, jaw wide open, chest heave
  kneelAmount: number; // 0..1 collapses onto knees + eyes shut
  napeCutAmount: number; // 0..1 normal skin slit opens into roomy red muscular chamber!
  decomposeProgress: number; // 0..1 Stage 1 (0..20s): skin & muscle melt off -> ONLY skeleton left!
  boneDecayProgress: number; // 0..1 Stage 2 (20..40s): bone skeleton turns to ash & vanishes!
  airborne?: boolean;
  freeFall?: boolean;
  freeFallDive?: number; // 0..1 looking down during high spread-eagle freefall
  legBuckle?: number; // 0..1 legs shatter/sink deep into ground on mid-air unshift impact
  exploded?: boolean; // catastrophic freefall slam: ONLY head + upperTorso remain!
  tripping?: number; // 0..1 falling forward & lying flat when armless sprint trips
  crawling?: boolean; // both legs severed -> progressive limb-loss crawl!
  crawlArms?: number; // 0, 1, or 2 usable pulling arms
  crawlHeightStage?: CrawlHeightStage;
  crawlArmStateL?: CrawlArmState;
  crawlArmStateR?: CrawlArmState;
  crawlMode?: CrawlMode;
  canCrawl?: boolean;
  limping?: boolean; // 1 leg or 1 foot severed -> limping/swaying hop
  limpSide?: -1 | 0 | 1; // -1 = left injured, +1 = right injured
  eyesOpenOverride?: boolean; // true during G napePeek so eyes stay open!
  hideHead?: boolean; // true in First Person Titan view to avoid clipping
  insideView?: boolean; // true in Inside Person view (shows dark crimson muscular room!)
  titanPartStates?: Partial<Record<TitanPartKey, PartState>>;
  titanRegenProgress?: Partial<Record<TitanPartKey, number>>; // 0..1 over 30s
  combatMode?: 'combat' | 'grab';
  blocking?: boolean; // F hold X-guard (combat mode only!)
  attackAction?:
    | 'none'
    | 'punchR'
    | 'punchL'
    | 'kickL'
    | 'kickR'
    | 'grab'
    | 'grabL'
    | 'grabR'
    | 'eatL'
    | 'eatR'
    | 'throwL'
    | 'throwR'
    | 'highKick'
    | 'legCaught'
    | 'bullRush'
    | 'tackleMount'
    | 'shovedOff'
    | 'pinnedDown'
    | 'shoveOff'
    | 'armoredCharge'
    | 'armoredSlam'
    | 'armoredArmSlamR'
    | 'armoredArmSlamL';
  attackProgress?: number; // 0..1
  holdingSide?: 'none' | 'left' | 'right';
  holdGripActive?: boolean; // Keep holding arm clenched & raised even while kneeling/exiting!
  eyesClosedOverride?: boolean; // true during standing hold-exit carcass so eyes stay shut while upright!
  standHold?: boolean; // true when exited via F while holding captive: stay standing upright until last muscle decays & arm snaps!
  faceDamaged?: boolean; // true after Thunder Spear blasts Titan's face: jaw blown off, blood dripping, tongue visible, eyes ruined!
  hardened?: boolean; // Combat T toggle: light-blue diamond hardening over hands, forearms & nape!
  hardeningProgress?: number; // 0..1 progressive spark-fed growth (hands -> forearms -> nape)
  crystalFreeze?: number; // 0..1 full-body diamond freeze sweeping outward from chest (Z ability)
  crystalCrack?: number; // 0..1 cracking & piece-by-piece shatter collapse progress after 60s
  jawTear?: number; // 0..1 Female Titan cheek skin torn open during/after eating (wide unhinged jaw)
  rearLegArmorBroken?: boolean; // Armored Titan T toggle: behind-knee armor shattered to unlock sprint
  rearLegArmorRegen?: number; // 0..1 gradual regrowth of behind-knee armor plates
  armoredShellBroken?: boolean; // Armored Titan enemy outer armor plates shattered (vulnerable to lethal hit)
}

export interface TitanRig {
  root: THREE.Group;
  body: THREE.Group;
  napeSeatSocket: THREE.Object3D;
  napePeekSocket: THREE.Object3D;
  napeSocket: THREE.Object3D;
  exitSocket: THREE.Object3D;
  insideCamSocket: THREE.Object3D;
  firstPersonCamSocket: THREE.Object3D;
  mouthSocket: THREE.Object3D;
  chestSocket: THREE.Object3D;
  headSocket: THREE.Object3D;
  lowerTorsoSocket: THREE.Object3D;
  partSockets: Record<TitanPartKey, THREE.Object3D>;
  leftFootSocket: THREE.Object3D;
  rightFootSocket: THREE.Object3D;
  leftHandSocket: THREE.Object3D;
  rightHandSocket: THREE.Object3D;
  /** World-space scale height (~46.52 units = exact 30m vs 2.79-unit / 1.8m player!) */
  worldHeight: number;
  animJoints?: {
    body: THREE.Object3D;
    torso: THREE.Object3D;
    head: THREE.Object3D;
    jaw: THREE.Object3D;
    lShoulder: THREE.Object3D;
    rShoulder: THREE.Object3D;
    lElbow: THREE.Object3D;
    rElbow: THREE.Object3D;
    lHip: THREE.Object3D;
    rHip: THREE.Object3D;
    lKnee: THREE.Object3D;
    rKnee: THREE.Object3D;
  };
  updatePose: (params: TitanPoseParams) => { footstepSide: 'left' | 'right' | null };
  dispose: () => void;
}

interface LayerItem {
  obj: THREE.Object3D;
  layer: 'bone' | 'muscle' | 'skin';
  part: TitanPartKey;
  distFromChest: number; // 0 (sternum) .. 1 (extremities)
  heightNorm: number; // 0 (feet) .. 1 (head top) for top-down decomposition!
  baseScale: THREE.Vector3;
  origMat: THREE.Material | THREE.Material[] | null;
  baseCaptured: boolean;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  fallSeed: number;
  detached: boolean;
  settled: boolean;
  detachTime: number;
  physPos: THREE.Vector3;
  physQuat: THREE.Quaternion;
  physVel: THREE.Vector3;
  physRotVel: THREE.Vector3;
}

const _tParentQ = new THREE.Quaternion();
const _tWPos = new THREE.Vector3();
const _tWQuat = new THREE.Quaternion();
const _tRotAxis = new THREE.Vector3();
const _tDeltaQ = new THREE.Quaternion();

function makeMuscleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#5a0909');
  grad.addColorStop(0.5, '#8a1412');
  grad.addColorStop(1, '#4a0707');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = (i / 90) * 256 + (Math.random() - 0.5) * 3;
    ctx.fillStyle =
      i % 6 === 0
        ? 'rgba(235, 72, 48, 0.72)'
        : i % 3 === 0
          ? 'rgba(170, 28, 24, 0.85)'
          : 'rgba(55, 6, 8, 0.7)';
    ctx.fillRect(x, 0, 1.4 + Math.random() * 2.2, 256);
  }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(255, 130, 100, 0.14)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 22 + Math.random() * 48);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crisp pixel-art canvas helper matching the blocky stylized Attack Titan reference images:
 * dark mahogany crevices, crimson striation lines, warm peach-tan highlights, NearestFilter!
 */
function finalizePixelTex(c: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeSkinTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#cf9f7a';
  ctx.fillRect(0, 0, s, s);

  // Warm sunlit center highlight panel
  const g = ctx.createRadialGradient(s * 0.5, s * 0.45, s * 0.06, s * 0.5, s * 0.5, s * 0.58);
  g.addColorStop(0, '#e6c5a3');
  g.addColorStop(0.55, '#cf9f7a');
  g.addColorStop(0.86, '#965a40');
  g.addColorStop(1, '#5d241c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Crisp blocky pixel muscle border shading
  ctx.fillStyle = 'rgba(72, 24, 18, 0.55)';
  ctx.fillRect(0, 0, s, 2);
  ctx.fillRect(0, s - 2, s, 2);
  ctx.fillRect(0, 0, 2, s);
  ctx.fillRect(s - 2, 0, 2, s);

  // Subtle longitudinal painted striations
  for (let i = 0; i < 18; i++) {
    const x = 4 + i * 3.1;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(94, 34, 27, 0.24)' : 'rgba(242, 214, 184, 0.16)';
    ctx.fillRect(x, 3, 1, s - 6);
  }
  return finalizePixelTex(c, true);
}

/** Clean, simple symmetrical voxel chest matching image_1f39f0e1.png exactly! */
function makeChestFrontTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;

  // Dark maroon-brown crevice background
  ctx.fillStyle = '#4f2019';
  ctx.fillRect(0, 0, s, s);

  const drawRoundedCushion = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ) => {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.clip();

    // Soft shaded outer rim -> warm peach-tan center highlight
    const g = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.42,
      Math.min(w, h) * 0.08,
      x + w * 0.5,
      y + h * 0.5,
      Math.max(w, h) * 0.68
    );
    g.addColorStop(0, '#e5c7a7');
    g.addColorStop(0.55, '#d1a481');
    g.addColorStop(0.84, '#9a5f47');
    g.addColorStop(1, '#5a261e');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    // Subtle soft horizontal highlight band along upper-middle of cushion
    ctx.fillStyle = 'rgba(248, 224, 198, 0.28)';
    ctx.fillRect(x + 2, y + 2, w - 4, Math.max(2, Math.floor(h * 0.28)));
    ctx.restore();
  };

  // Top collarbone horizontal bar + center V-dip notch (image_1f39f0e1.png!)
  ctx.fillStyle = '#5c261e';
  ctx.fillRect(0, 0, s, 15);
  // Left & right collarbone highlights
  drawRoundedCushion(1, 1, 27, 8, 2);
  drawRoundedCushion(36, 1, 27, 8, 2);
  // Smooth rounded center V/U dip right between collarbones
  ctx.fillStyle = '#d3a886';
  ctx.beginPath();
  ctx.moveTo(22, 1);
  ctx.lineTo(42, 1);
  ctx.quadraticCurveTo(36, 15, 32, 16);
  ctx.quadraticCurveTo(28, 15, 22, 1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4e1f18';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(19, 8);
  ctx.quadraticCurveTo(27, 17, 32, 17);
  ctx.quadraticCurveTo(37, 17, 45, 8);
  ctx.stroke();

  // Middle row: clean upper pectoral cushions (left & right)
  drawRoundedCushion(3, 14, 27, 18, 5);
  drawRoundedCushion(34, 14, 27, 18, 5);

  // Lower row: fuller main pectoral cushions (left & right)
  drawRoundedCushion(4, 34, 26, 25, 6);
  drawRoundedCushion(34, 34, 26, 25, 6);

  // Crisp narrow center sternum cleft & bottom horizontal shadow line
  ctx.fillStyle = '#471a14';
  ctx.fillRect(30, 16, 4, 44);
  ctx.fillRect(0, 59, s, 5);

  // Subtle side shading along far left & right edges framing the chest
  for (const side of [0, 1]) {
    const sg = ctx.createLinearGradient(side === 0 ? 0 : s, 0, side === 0 ? 8 : s - 8, 0);
    sg.addColorStop(0, 'rgba(66, 24, 18, 0.72)');
    sg.addColorStop(1, 'rgba(66, 24, 18, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(side === 0 ? 0 : s - 8, 0, 8, s);
  }

  return finalizePixelTex(c);
}

/** Cohesive smooth-edged 6-pack/8-pack abdominal + serratus texture matching image_5fc944ad.png! */
function makeAbsFrontTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#4e1914';
  ctx.fillRect(0, 0, s, s);

  // Subtle side oblique strips framing central abs smoothly
  for (const x0 of [1, 51]) {
    const og = ctx.createLinearGradient(x0, 0, x0 + 12, 0);
    og.addColorStop(0, '#5a1e18');
    og.addColorStop(0.5, '#c8926d');
    og.addColorStop(1, '#4c1713');
    ctx.fillStyle = og;
    ctx.fillRect(x0, 2, 12, s - 4);
  }
  // Crisp sculpted ab blocks & dark crimson rib/oblique gashes
  for (let row = 0; row < 4; row++) {
    const y0 = 2 + row * 15;
    for (const side of [0, 1]) {
      const x0 = side === 0 ? 15 : 33;
      const g = ctx.createRadialGradient(x0 + 8, y0 + 6, 1, x0 + 8, y0 + 6, 11);
      g.addColorStop(0, '#f0d2b6');
      g.addColorStop(0.6, '#cf9b76');
      g.addColorStop(1, '#63221a');
      ctx.fillStyle = g;
      ctx.fillRect(x0, y0, 16, 13);
    }
    ctx.fillStyle = '#380f0c';
    ctx.fillRect(14, y0 + 13, 36, 2);
    ctx.fillStyle = '#3d120e';
    ctx.fillRect(1, y0 + 11, 12, 3);
    ctx.fillRect(51, y0 + 11, 12, 3);
  }
  // Sharp center linea alba cleft
  ctx.fillStyle = '#330c09';
  ctx.fillRect(30, 0, 4, s);
  return finalizePixelTex(c);
}

/** Heroic V-taper back musculature with scapula blades & erector spine groove */
function makeBackMuscleTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#5a221c';
  ctx.fillRect(0, 0, s, s);

  for (const side of [0, 1]) {
    const x0 = side === 0 ? 3 : 33;
    const g = ctx.createRadialGradient(x0 + 14, 22, 2, x0 + 14, 24, 22);
    g.addColorStop(0, '#e3be99');
    g.addColorStop(0.6, '#c18967');
    g.addColorStop(1, '#682720');
    ctx.fillStyle = g;
    ctx.fillRect(x0, 4, 28, 56);

    // Scapula plate highlight
    ctx.fillStyle = '#ebd0b0';
    ctx.fillRect(x0 + 3, 8, 20, 14);
    ctx.fillStyle = '#6c2820';
    ctx.fillRect(x0 + 3, 22, 20, 2);

    // Diagonal lat fiber lines fanning outward
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(88, 30, 23, 0.36)' : 'rgba(242, 214, 186, 0.22)';
      ctx.fillRect(x0 + 2, 27 + i * 5, 24, 1);
    }
  }
  ctx.fillStyle = '#3b110d';
  ctx.fillRect(30, 0, 4, s);
  return finalizePixelTex(c);
}

/** Bold vertical striated limb texture (deltoids, arms, forearms, quads, calves!) */
function makeLimbMuscleTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#5d231c';
  ctx.fillRect(0, 0, s, s);

  // Two bulging vertical muscle bellies separated by subtle crease
  for (const bx of [3, 33]) {
    const g = ctx.createLinearGradient(bx, 0, bx + 28, 0);
    g.addColorStop(0, '#722c23');
    g.addColorStop(0.25, '#ca9671');
    g.addColorStop(0.55, '#e8c7a4');
    g.addColorStop(0.82, '#c08764');
    g.addColorStop(1, '#68261e');
    ctx.fillStyle = g;
    ctx.fillRect(bx, 2, 28, s - 4);
  }
  // Longitudinal muscle fiber striations
  for (let x = 6; x < s - 6; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(84, 28, 22, 0.34)' : 'rgba(246, 220, 194, 0.22)';
    ctx.fillRect(x, 4, 1, s - 8);
  }
  // Darkened top/bottom joint borders
  ctx.fillStyle = 'rgba(66, 21, 16, 0.65)';
  ctx.fillRect(0, 0, s, 3);
  ctx.fillRect(0, s - 3, s, 3);
  ctx.fillStyle = '#471612';
  ctx.fillRect(31, 0, 2, s);
  return finalizePixelTex(c);
}

/** Gaunt Attack Titan face paint matching image_5fc944ad.png: crimson scarred forehead, dark eye pits, exposed cheek tendons! */
function makeFaceFrontTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#cf9f7a';
  ctx.fillRect(0, 0, s, s);

  // Dark crimson-maroon scarred forehead shading (iconic image_5fc944ad.png!)
  const fhGrad = ctx.createLinearGradient(0, 0, 0, 22);
  fhGrad.addColorStop(0, '#6a1f1b');
  fhGrad.addColorStop(0.55, '#8f362c');
  fhGrad.addColorStop(1, '#cfa17c');
  ctx.fillStyle = fhGrad;
  ctx.fillRect(0, 0, s, 22);

  // Vertical tan glabella/frown ridge highlight between eyes
  ctx.fillStyle = '#e6c3a0';
  ctx.fillRect(26, 8, 12, 22);
  ctx.fillStyle = '#4a1511';
  ctx.fillRect(31, 6, 2, 16);

  // Sunken dark shadow eye socket troughs
  ctx.fillStyle = '#2d0f0c';
  ctx.fillRect(4, 18, 22, 13);
  ctx.fillRect(38, 18, 22, 13);
  ctx.fillStyle = '#5c1e18';
  ctx.fillRect(2, 16, 24, 3);
  ctx.fillRect(38, 16, 24, 3);

  // Sharp tan nose bridge & dark nasal shadow
  ctx.fillStyle = '#ebd0b2';
  ctx.fillRect(28, 20, 8, 16);
  ctx.fillStyle = '#541a15';
  ctx.fillRect(24, 24, 4, 13);
  ctx.fillRect(36, 24, 4, 13);
  ctx.fillStyle = '#330d0a';
  ctx.fillRect(26, 36, 12, 4);

  // Prominent cheekbones lit sharply above dark red gaunt cheek muscles!
  ctx.fillStyle = '#e3be99';
  ctx.fillRect(4, 31, 20, 6);
  ctx.fillRect(40, 31, 20, 6);
  ctx.fillStyle = '#621d17';
  ctx.fillRect(2, 37, 20, 22);
  ctx.fillRect(42, 37, 20, 22);
  ctx.fillStyle = '#923a2e';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(4 + i * 4, 38, 2, 19);
    ctx.fillRect(44 + i * 4, 38, 2, 19);
  }
  // Thin upper gum shadow right above exposed grin
  ctx.fillStyle = '#481310';
  ctx.fillRect(14, 44, 36, 5);
  return finalizePixelTex(c);
}

/** Streaky charcoal-olive-brown Eren hair texture matching image_5fc944ad.png! */
function makeHairStrandTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1e1912';
  ctx.fillRect(0, 0, s, s);

  for (let x = 0; x < s; x += 2) {
    const pick = (x * 7) % 6;
    ctx.fillStyle =
      pick === 0
        ? '#0d0a07'
        : pick === 1
          ? '#382f20'
          : pick === 2
            ? '#4d412d'
            : pick === 3
              ? '#241d15'
              : '#14100b';
    ctx.fillRect(x, 0, 2, s);
  }
  // Slightly darker roots & ends for depth
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, 'rgba(10, 8, 5, 0.45)');
  g.addColorStop(0.5, 'rgba(62, 52, 36, 0.08)');
  g.addColorStop(1, 'rgba(8, 6, 4, 0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return finalizePixelTex(c, true);
}

function makeMuscleBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? '#686868' : '#969696';
    ctx.fillRect(x, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Dramatic fiery crimson organic cocoon backdrop matching the iconic anime shifter shots */
function makeCocoonBackdropTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;

  const rad = ctx.createRadialGradient(s * 0.5, s * 0.48, s * 0.04, s * 0.5, s * 0.5, s * 0.58);
  rad.addColorStop(0.0, '#ff8e53');
  rad.addColorStop(0.24, '#e04224');
  rad.addColorStop(0.55, '#8c1111');
  rad.addColorStop(0.84, '#360406');
  rad.addColorStop(1.0, '#120102');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, s, s);

  // Radiating dark & bright fibrous flesh veins streaming straight from center outward
  ctx.save();
  ctx.translate(s * 0.5, s * 0.48);
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2 + (Math.random() - 0.5) * 0.04;
    ctx.rotate(a);
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(255, 130, 75, 0.36)'
        : i % 2 === 0
          ? 'rgba(42, 4, 5, 0.5)'
          : 'rgba(145, 22, 18, 0.38)';
    ctx.fillRect(36 + Math.random() * 28, -1.5, 240, 2.2 + Math.random() * 4.5);
    ctx.rotate(-a);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBoneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e5dcc8';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(165, 150, 125, 0.18)' : 'rgba(255, 250, 238, 0.18)';
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 8 + Math.random() * 20, 4 + Math.random() * 10);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function easeOutCubic(t: number): number {
  const u = 1 - THREE.MathUtils.clamp(t, 0, 1);
  return 1 - u * u * u;
}

function smoothRange(val: number, start: number, end: number): number {
  return THREE.MathUtils.clamp((val - start) / Math.max(0.0001, end - start), 0, 1);
}

/**
 * True-Scale Blocky Roblox-style 30m Attack Titan (Eren Jaeger):
 * - Exact 30m / 1.8m ratio (SCALE = 2.90 -> ~46.52 units vs Scout 2.79 units = 16.67×!)
 * - Exact matching dark layered hair silhouette (`#1d1815` — UNTOUCHED!)
 * - Spacious bone-FREE crimson muscular nape chamber behind a normal smooth skin slit
 *   (large enough to comfortably enclose the full 1.8m player!)
 * - 15 independent damageable parts (upper/lower arms & legs + hands/feet + head/torsos)
 *   with bloody stump caps and 30s bone -> muscle -> skin regeneration
 */
export function createTitanRig(): TitanRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const layers: LayerItem[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const muscleTex = makeMuscleTexture();
  const skinTex = makeSkinTexture();
  const chestFrontTex = makeChestFrontTexture();
  const absFrontTex = makeAbsFrontTexture();
  const backMuscleTex = makeBackMuscleTexture();
  const limbMuscleTex = makeLimbMuscleTexture();
  const faceFrontTex = makeFaceFrontTexture();
  const hairTex = makeHairStrandTexture();
  const skinBumpTex = makeMuscleBumpTexture();
  const boneTex = makeBoneTexture();
  const cocoonTex = makeCocoonBackdropTexture();
  textures.push(
    muscleTex,
    skinTex,
    chestFrontTex,
    absFrontTex,
    backMuscleTex,
    limbMuscleTex,
    faceFrontTex,
    hairTex,
    skinBumpTex,
    boneTex,
    cocoonTex
  );

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e6c5a3',
      map: skinTex,
      bumpMap: skinBumpTex,
      bumpScale: 0.025,
      roughness: 0.82,
      metalness: 0.02,
    })
  );
  const skinHighlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f0d4b6',
      map: skinTex,
      bumpMap: skinBumpTex,
      bumpScale: 0.02,
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  const skinShadowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#a8674b',
      map: skinTex,
      bumpMap: skinBumpTex,
      bumpScale: 0.03,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const skinCreviceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#5a221c',
      roughness: 0.92,
      metalness: 0.01,
    })
  );
  const chestFrontMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fff9f2',
      map: chestFrontTex,
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  const absFrontMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fff8f0',
      map: absFrontTex,
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  const backMuscleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f2dac2',
      map: backMuscleTex,
      roughness: 0.82,
      metalness: 0.02,
    })
  );
  const limbMuscleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f4d9be',
      map: limbMuscleTex,
      roughness: 0.8,
      metalness: 0.02,
    })
  );
  const faceFrontMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: faceFrontTex,
      roughness: 0.8,
      metalness: 0.02,
    })
  );
  // BoxGeometry material order: [+X, -X, +Y, -Y, +Z (BACK), -Z (FRONT)]
  const chestBoxMats = [limbMuscleMat, limbMuscleMat, skinHighlightMat, skinShadowMat, backMuscleMat, chestFrontMat];
  const waistBoxMats = [skinShadowMat, skinShadowMat, skinShadowMat, skinShadowMat, backMuscleMat, absFrontMat];
  const headBoxMats = [skinShadowMat, skinShadowMat, skinMat, skinShadowMat, skinShadowMat, faceFrontMat];

  const muscleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9e1c1a',
      map: muscleTex,
      roughness: 0.56,
      metalness: 0.08,
    })
  );
  const chamberWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#5a0c10',
      map: muscleTex,
      roughness: 0.45,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  );
  const chamberDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#340507',
      map: muscleTex,
      roughness: 0.55,
      side: THREE.DoubleSide,
    })
  );
  const tendonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c92a2a',
      roughness: 0.4,
      metalness: 0.08,
    })
  );
  const rawFleshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#6b0f12',
      map: muscleTex,
      roughness: 0.38,
      metalness: 0.12,
    })
  );
  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e8dfd0',
      map: boneTex,
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  // Textured streaky charcoal-olive-brown Eren hair (lighter tint lets hairTex streaks read crisply!)
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d8cab4',
      map: hairTex,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  const hairDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#8c7d66',
      map: hairTex,
      roughness: 0.94,
      metalness: 0.01,
    })
  );
  const socketDarkMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#0c0605' })
  );
  const scleraMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#f6fff8' })
  );
  // Fierce glowing pale white-mint Attack Titan eyes matching image_5fc944ad.png!
  const emeraldEyeMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#a8ffd0' })
  );
  const pupilMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#0a2b18' })
  );
  const mouthCavityMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#180606' })
  );
  const gumsMat = trackMat(
    new THREE.MeshLambertMaterial({ color: '#691818' })
  );
  const teethMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#efe7d6',
      roughness: 0.35,
      metalness: 0.04,
    })
  );

  const register = <T extends THREE.Object3D>(
    obj: T,
    layer: 'bone' | 'muscle' | 'skin',
    distFromChest: number,
    heightNorm: number,
    part: TitanPartKey
  ): T => {
    layers.push({
      obj,
      layer,
      part,
      distFromChest: THREE.MathUtils.clamp(distFromChest, 0, 1),
      heightNorm: THREE.MathUtils.clamp(heightNorm, 0, 1),
      baseScale: obj.scale.clone(),
      origMat: obj instanceof THREE.Mesh ? obj.material : null,
      baseCaptured: false,
      basePos: new THREE.Vector3(),
      baseRot: new THREE.Euler(),
      fallSeed: (layers.length + 1) * 1.6180339,
      detached: false,
      settled: false,
      detachTime: -1,
      physPos: new THREE.Vector3(),
      physQuat: new THREE.Quaternion(),
      physVel: new THREE.Vector3(),
      physRotVel: new THREE.Vector3(),
    });
    return obj;
  };

  const makeBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    layer: 'bone' | 'muscle' | 'skin',
    dist: number,
    heightNorm: number,
    part: TitanPartKey
  ) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    return register(m, layer, dist, heightNorm, part);
  };

  /**
   * Custom faceted trapezoidal frustum prism (hard normals, crisp per-face [0..1] UVs,
   * BoxGeometry material group order: [+X, -X, +Y, -Y, +Z back, -Z front]).
   * Replaces plain rectangular boxes with real heroic angular voxel Titan anatomy!
   */
  const makeTaperedGeo = (
    wTop: number,
    dTop: number,
    wBot: number,
    dBot: number,
    h: number,
    topOffZ = 0,
    botOffZ = 0,
    topOffX = 0,
    botOffX = 0
  ): THREE.BufferGeometry => {
    const hy = h * 0.5;
    const tx0 = topOffX - wTop * 0.5;
    const tx1 = topOffX + wTop * 0.5;
    const tz0 = topOffZ - dTop * 0.5;
    const tz1 = topOffZ + dTop * 0.5;

    const bx0 = botOffX - wBot * 0.5;
    const bx1 = botOffX + wBot * 0.5;
    const bz0 = botOffZ - dBot * 0.5;
    const bz1 = botOffZ + dBot * 0.5;

    // Corners: front = -Z (0), back = +Z (1)
    const tbl = [tx0, hy, tz0];
    const tbr = [tx1, hy, tz0];
    const tfl = [tx0, hy, tz1];
    const tfr = [tx1, hy, tz1];
    const bbl = [bx0, -hy, bz0];
    const bbr = [bx1, -hy, bz0];
    const bfl = [bx0, -hy, bz1];
    const bfr = [bx1, -hy, bz1];

    const positions: number[] = [];
    const uvs: number[] = [];
    const geo = new THREE.BufferGeometry();

    // Emit one CCW outward-facing quad (a=bot-left, b=bot-right, c=top-right, d=top-left)
    const addFace = (
      a: number[],
      b: number[],
      c: number[],
      d: number[],
      matIdx: number
    ) => {
      const start = positions.length / 3;
      positions.push(
        a[0], a[1], a[2],
        b[0], b[1], b[2],
        c[0], c[1], c[2],
        a[0], a[1], a[2],
        c[0], c[1], c[2],
        d[0], d[1], d[2]
      );
      uvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
      geo.addGroup(start, 6, matIdx);
    };

    // Match BoxGeometry face order: [+X, -X, +Y, -Y, +Z (BACK), -Z (FRONT)]
    addFace(bfr, bbr, tbr, tfr, 0); // +X right
    addFace(bbl, bfl, tfl, tbl, 1); // -X left
    addFace(tfl, tfr, tbr, tbl, 2); // +Y top
    addFace(bbl, bbr, bfr, bfl, 3); // -Y bottom
    addFace(bfl, bfr, tfr, tfl, 4); // +Z back
    addFace(bbr, bbl, tbl, tbr, 5); // -Z front

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return trackGeo(geo);
  };

  const makeTapered = (
    wTop: number,
    dTop: number,
    wBot: number,
    dBot: number,
    h: number,
    mat: THREE.Material | THREE.Material[],
    layer: 'bone' | 'muscle' | 'skin',
    dist: number,
    heightNorm: number,
    part: TitanPartKey,
    topOffZ = 0,
    botOffZ = 0,
    topOffX = 0,
    botOffX = 0
  ) => {
    const m = new THREE.Mesh(
      makeTaperedGeo(wTop, dTop, wBot, dBot, h, topOffZ, botOffZ, topOffX, botOffX),
      mat
    );
    return register(m, layer, dist, heightNorm, part);
  };

  const makeStump = (w: number, h: number, d: number) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), rawFleshMat);
    m.visible = false;
    return m;
  };

  // Exact 30m Titan relative to 2.79-unit / 1.8m Scout player (ratio = 16.67× -> 46.52 units!)
  const SCALE = 2.9;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(SCALE);
  root.add(body);

  // ── 1. PELVIS / HIPS (y = 7.4) -> 'lowerTorso' (tight ripped V-taper pelvis!) ──
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 7.4, 0);
  body.add(pelvis);

  const lowerTorsoSocket = new THREE.Object3D();
  lowerTorsoSocket.position.set(0, 0, 0);
  pelvis.add(lowerTorsoSocket);

  const pelvisBone = makeBox(2.6, 0.92, 1.24, boneMat, 'bone', 0.24, 0.48, 'lowerTorso');
  pelvis.add(pelvisBone);

  for (const s of [-1, 1] as const) {
    const hipSocketBone = makeBox(0.76, 0.72, 0.78, boneMat, 'bone', 0.28, 0.44, 'lowerTorso');
    hipSocketBone.position.set(s * 1.06, -0.35, 0);
    pelvis.add(hipSocketBone);
  }

  const pelvisMuscle = makeBox(2.86, 1.12, 1.54, muscleMat, 'muscle', 0.25, 0.48, 'lowerTorso');
  pelvis.add(pelvisMuscle);

  // Tight angular inverted-trapezoid pelvis (tucked cleanly under narrow V-taper waist!)
  const pelvisSkin = makeTapered(2.74, 1.56, 2.28, 1.38, 1.24, skinMat, 'skin', 0.26, 0.48, 'lowerTorso');
  pelvis.add(pelvisSkin);

  // Carved iliac V-cut hip flexor wedges & glute trapezoids
  for (const s of [-1, 1] as const) {
    const iliacWedge = makeTapered(
      0.72, 0.34, 0.36, 0.22, 0.98,
      skinHighlightMat, 'skin', 0.26, 0.49, 'lowerTorso'
    );
    iliacWedge.position.set(s * 0.92, 0.14, -0.78);
    iliacWedge.rotation.z = s * 0.46;
    pelvis.add(iliacWedge);

    const iliacCut = makeBox(0.12, 0.88, 0.18, skinCreviceMat, 'skin', 0.26, 0.49, 'lowerTorso');
    iliacCut.position.set(s * 0.72, 0.12, -0.82);
    iliacCut.rotation.z = s * 0.46;
    pelvis.add(iliacCut);

    const hipSideCap = makeTapered(0.46, 1.38, 0.36, 1.18, 0.94, skinShadowMat, 'skin', 0.26, 0.48, 'lowerTorso');
    hipSideCap.position.set(s * 1.26, 0.04, 0);
    pelvis.add(hipSideCap);

    const glutePlate = makeTapered(1.24, 0.42, 0.96, 0.26, 1.08, skinHighlightMat, 'skin', 0.26, 0.48, 'lowerTorso');
    glutePlate.position.set(s * 0.64, -0.02, 0.78);
    pelvis.add(glutePlate);
  }

  // Bloody stump caps underneath hips when upper legs are severed
  const leftHipStump = makeStump(1.62, 0.36, 1.72);
  leftHipStump.position.set(-1.06, -0.58, 0);
  pelvis.add(leftHipStump);
  const rightHipStump = makeStump(1.62, 0.36, 1.72);
  rightHipStump.position.set(1.06, -0.58, 0);
  pelvis.add(rightHipStump);

  // ── 2. UPPER TORSO (pivot at waist y = 7.9, shoulders ~12.08) -> 'upperTorso' ──
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 7.9, 0);
  body.add(upperBody);

  const chestSocket = new THREE.Object3D();
  chestSocket.position.set(0, 2.8, 0);
  upperBody.add(chestSocket);

  // Raw bloody waist stump exposed when lowerTorso is exploded/severed
  const waistSeverStump = makeStump(3.58, 0.52, 1.92);
  waistSeverStump.position.set(0, 0.06, 0);
  upperBody.add(waistSeverStump);
  const waistSpineStump = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.72, 0.58, 0.72)), boneMat);
  waistSpineStump.position.set(0, -0.18, 0.44);
  waistSpineStump.visible = false;
  upperBody.add(waistSpineStump);

  // Internal spine vertebrae blocks curving continuously up from pelvis through neck into skull base!
  const spineBlocks: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const hNorm = 0.5 + (i / 4) * 0.2;
    const vert = makeBox(0.58, 0.42, 0.56, boneMat, 'bone', Math.abs(i - 2) * 0.06, hNorm, 'upperTorso');
    vert.position.set(0, 0.2 + i * 0.58, 0.3);
    upperBody.add(vert);
    spineBlocks.push(vert);
  }
  // Upper thoracic & cervical neck spine vertebrae rigidly bridging ribcage -> skull!
  const neckVertSpecs = [
    { y: 3.08, z: 0.28, w: 0.56, h: 0.46, d: 0.54, dist: 0.14, hN: 0.72 },
    { y: 3.64, z: 0.24, w: 0.54, h: 0.46, d: 0.52, dist: 0.16, hN: 0.75 },
    { y: 4.2, z: 0.18, w: 0.52, h: 0.46, d: 0.5, dist: 0.2, hN: 0.79 },
    { y: 4.76, z: 0.08, w: 0.5, h: 0.48, d: 0.48, dist: 0.24, hN: 0.82 },
    { y: 5.3, z: -0.04, w: 0.48, h: 0.48, d: 0.46, dist: 0.28, hN: 0.85 },
    { y: 5.84, z: -0.16, w: 0.5, h: 0.54, d: 0.5, dist: 0.32, hN: 0.88 },
    { y: 6.26, z: -0.22, w: 0.56, h: 0.46, d: 0.56, dist: 0.34, hN: 0.9 },
  ];
  for (const nv of neckVertSpecs) {
    const vert = makeBox(nv.w, nv.h, nv.d, boneMat, 'bone', nv.dist, nv.hN, 'upperTorso');
    vert.position.set(0, nv.y, nv.z);
    upperBody.add(vert);
    spineBlocks.push(vert);
  }

  // Sternum plate
  const sternum = makeBox(0.56, 2.26, 0.3, boneMat, 'bone', 0.02, 0.68, 'upperTorso');
  sternum.position.set(0, 3.05, -0.76);
  upperBody.add(sternum);

  // 6 crisp pairs of blocky ribs connecting spine -> sternum
  const upperRibs: THREE.Mesh[] = [];
  for (let r = 0; r < 6; r++) {
    const ry = 1.65 + r * 0.46;
    const rw = 1.48 + Math.sin((r / 5) * Math.PI * 0.82) * 0.42;
    const hNorm = 0.58 + (r / 5) * 0.2;
    const ribDist = 0.04 + Math.abs(r - 3) * 0.04;
    for (const s of [-1, 1] as const) {
      const ribFront = makeBox(rw, 0.24, 0.26, boneMat, 'bone', ribDist, hNorm, 'upperTorso');
      ribFront.position.set(s * rw * 0.52, ry, -0.72);
      upperBody.add(ribFront);

      const ribSide = makeBox(0.26, 0.24, 1.2, boneMat, 'bone', ribDist + 0.04, hNorm, 'upperTorso');
      ribSide.position.set(s * rw * 0.94, ry, -0.1);
      upperBody.add(ribSide);

      const ribBack = makeBox(rw * 0.9, 0.24, 0.26, boneMat, 'bone', ribDist + 0.05, hNorm, 'upperTorso');
      ribBack.position.set(s * rw * 0.45, ry, 0.44);
      upperBody.add(ribBack);
      if (r >= 2) upperRibs.push(ribBack);
    }
  }

  // Wide collarbones, shoulder blades & joint bridges anchoring massive deltoids
  for (const s of [-1, 1] as const) {
    const clav = makeBox(3.12, 0.3, 0.3, boneMat, 'bone', 0.14, 0.81, 'upperTorso');
    clav.position.set(s * 1.56, 4.22, -0.44);
    clav.rotation.y = -s * 0.2;
    clav.rotation.z = s * 0.04;
    upperBody.add(clav);

    const scapula = makeBox(1.62, 0.96, 0.26, boneMat, 'bone', 0.16, 0.78, 'upperTorso');
    scapula.position.set(s * 2.06, 3.85, 0.44);
    scapula.rotation.y = s * 0.2;
    upperBody.add(scapula);

    const shoulderBridge = makeBox(0.96, 0.94, 0.96, boneMat, 'bone', 0.22, 0.79, 'upperTorso');
    shoulderBridge.position.set(s * 2.86, 4.18, 0);
    upperBody.add(shoulderBridge);
  }

  // Shoulder stump flesh caps (visible when upper arm is severed)
  const leftShoulderStump = makeStump(0.36, 1.58, 1.62);
  leftShoulderStump.position.set(-2.54, 4.18, 0);
  upperBody.add(leftShoulderStump);
  const rightShoulderStump = makeStump(0.36, 1.58, 1.62);
  rightShoulderStump.position.set(2.54, 4.18, 0);
  upperBody.add(rightShoulderStump);

  // Heavy muscular core + crimson tendon strips
  const abMuscle = makeBox(2.72, 2.15, 1.44, muscleMat, 'muscle', 0.12, 0.58, 'upperTorso');
  abMuscle.position.set(0, 1.08, -0.04);
  upperBody.add(abMuscle);

  const chestMuscle = makeBox(4.06, 2.38, 1.72, muscleMat, 'muscle', 0.06, 0.72, 'upperTorso');
  chestMuscle.position.set(0, 3.28, -0.1);
  upperBody.add(chestMuscle);

  const backTendons: THREE.Mesh[] = [];
  for (const s of [-1, 1] as const) {
    const tend = makeBox(0.24, 3.65, 0.22, tendonMat, 'muscle', 0.08, 0.66, 'upperTorso');
    tend.position.set(s * 1.04, 2.42, -0.96);
    upperBody.add(tend);
    const tendBack = makeBox(0.22, 3.45, 0.22, tendonMat, 'muscle', 0.1, 0.66, 'upperTorso');
    tendBack.position.set(s * 1.58, 2.45, 0.8);
    upperBody.add(tendBack);
    backTendons.push(tendBack);
  }

  // ── CLEAN COMPACT VOXEL TORSO (exact simple proportions matching image_1f39f0e1.png!) ──
  // Lower core / waist column sitting smoothly below chest
  const waistSkin = makeTapered(
    3.48, 1.7, 2.68, 1.54, 2.26,
    waistBoxMats, 'skin', 0.14, 0.58, 'upperTorso',
    -0.06, 0.0
  );
  waistSkin.position.set(0, 1.08, -0.04);
  upperBody.add(waistSkin);

  // Clean compact chest block (NO oversized barrel overhang!)
  const chestSkin = makeTapered(
    4.56, 2.02, 3.92, 1.88, 2.48,
    chestBoxMats, 'skin', 0.09, 0.72, 'upperTorso',
    -0.12, -0.08
  );
  chestSkin.position.set(0, 3.3, -0.1);
  upperBody.add(chestSkin);

  // Upper horizontal collarbone / shoulder shelf connecting cleanly shoulder-to-shoulder
  const upperShelf = makeTapered(
    4.56, 1.98, 4.52, 2.02, 0.36,
    skinHighlightMat, 'skin', 0.1, 0.81, 'upperTorso',
    -0.1, -0.12
  );
  upperShelf.position.set(0, 4.52, -0.1);
  upperBody.add(upperShelf);

  // Clean collarbone edges & subtle side serratus wedges (front chest & abs remain completely unobstructed!)
  for (const s of [-1, 1] as const) {
    const collarboneRidge = makeTapered(
      1.96, 0.3, 1.84, 0.22, 0.2,
      skinHighlightMat, 'skin', 0.1, 0.82, 'upperTorso'
    );
    collarboneRidge.position.set(s * 1.18, 4.58, -1.04);
    collarboneRidge.rotation.z = s * 0.06;
    upperBody.add(collarboneRidge);

    for (let r = 0; r < 3; r++) {
      const serY = 2.06 - r * 0.56;
      const serX = 1.62 - r * 0.16;
      const serratus = makeTapered(
        0.54, 1.28 - r * 0.08, 0.4, 1.16 - r * 0.08, 0.36,
        skinShadowMat, 'skin', 0.14, 0.62 - r * 0.04, 'upperTorso'
      );
      serratus.position.set(s * serX, serY, -0.02);
      serratus.rotation.z = s * 0.28;
      upperBody.add(serratus);
    }
  }

  // Sculpted angular V-taper back musculature & sweeping scapula blades
  for (const s of [-1, 1] as const) {
    const backWing = makeTapered(
      1.68, 0.48, 1.02, 0.28, 2.5,
      backMuscleMat, 'skin', 0.17, 0.72, 'upperTorso'
    );
    backWing.position.set(s * 1.24, 3.3, 0.88);
    backWing.rotation.y = s * -0.18;
    upperBody.add(backWing);

    const erectorSpinae = makeTapered(
      0.56, 0.28, 0.42, 0.2, 3.05,
      skinShadowMat, 'skin', 0.15, 0.66, 'upperTorso'
    );
    erectorSpinae.position.set(s * 0.46, 2.48, 0.88);
    upperBody.add(erectorSpinae);
  }
  const spineFurrow = makeBox(0.24, 3.55, 0.2, skinCreviceMat, 'skin', 0.17, 0.68, 'upperTorso');
  spineFurrow.position.set(0, 2.75, 0.94);
  upperBody.add(spineFurrow);

  // Sharp angled diagonal trapezius wedges sloping cleanly from neck down to flat shoulder tops (images 1 & 2!)
  for (const s of [-1, 1] as const) {
    const trap = makeTapered(
      0.92, 1.48, 2.38, 1.88, 0.86,
      limbMuscleMat, 'skin', 0.18, 0.81, 'upperTorso',
      0.06, -0.06, -s * 0.42, 0
    );
    trap.position.set(s * 1.44, 4.98, -0.02);
    upperBody.add(trap);
  }
  const trapsCenter = makeTapered(1.86, 1.56, 2.46, 1.82, 0.76, skinHighlightMat, 'skin', 0.18, 0.81, 'upperTorso');
  trapsCenter.position.set(0, 4.96, 0.08);
  upperBody.add(trapsCenter);

  // ── 3. LEAN SINEWY FORWARD-RAKED NECK (tucked back so gaunt jaw & grin project sharply!) ──
  const neckMuscle = makeTapered(1.24, 1.2, 1.62, 1.42, 1.56, muscleMat, 'muscle', 0.26, 0.84, 'upperTorso', -0.18, 0.12);
  neckMuscle.position.set(0, 5.1, 0.24);
  upperBody.add(neckMuscle);

  const neckSkin = makeTapered(1.42, 1.36, 1.86, 1.62, 1.56, skinMat, 'skin', 0.28, 0.84, 'upperTorso', -0.18, 0.12);
  neckSkin.position.set(0, 5.1, 0.22);
  upperBody.add(neckSkin);

  for (const s of [-1, 1] as const) {
    // Prominent V-shaped sternocleidomastoid tendons framing throat
    const neckCord = makeTapered(0.24, 0.26, 0.34, 0.32, 1.54, skinShadowMat, 'skin', 0.27, 0.84, 'upperTorso');
    neckCord.position.set(s * 0.56, 5.06, -0.44);
    neckCord.rotation.z = s * 0.22;
    neckCord.rotation.x = 0.18;
    upperBody.add(neckCord);

    const neckGroove = makeBox(0.11, 1.4, 0.18, skinCreviceMat, 'skin', 0.27, 0.84, 'upperTorso');
    neckGroove.position.set(s * 0.34, 5.04, -0.54);
    neckGroove.rotation.z = s * 0.22;
    neckGroove.rotation.x = 0.18;
    upperBody.add(neckGroove);

    const napeCord = makeBox(0.34, 1.44, 0.32, skinShadowMat, 'skin', 0.27, 0.83, 'upperTorso');
    napeCord.position.set(s * 0.52, 5.02, 0.96);
    napeCord.rotation.z = s * -0.16;
    upperBody.add(napeCord);
  }

  // Narrow razor-cut vertical crimson slit flush against the muscular nape skin (INVISIBLE when closed!)
  const napeSlitGroup = new THREE.Group();
  napeSlitGroup.position.set(0, 4.38, 1.12);
  napeSlitGroup.visible = false;
  upperBody.add(napeSlitGroup);

  // Dark raw crimson flesh backing visible inside the narrow parted slit
  const slitBacking = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 2.08, 0.22)),
    chamberDarkMat
  );
  slitBacking.position.set(0, 0, -0.06);
  napeSlitGroup.add(slitBacking);

  // Stretched wet crimson inner tendon strands peeking through the narrow slit
  for (let i = 0; i < 4; i++) {
    const s = i % 2 === 0 ? -1 : 1;
    const strand = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, 1.88, 0.1)),
      i < 2 ? tendonMat : muscleMat
    );
    strand.position.set(s * (0.28 + Math.floor(i / 2) * 0.14), 0, 0.02);
    strand.rotation.z = s * 0.08;
    napeSlitGroup.add(strand);
  }

  // Two thin sliced skin/raw-flesh lips that part ONLY a narrow crack (~0.84 local wide!)
  const slitLipL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 2.1, 0.18)), skinMat);
  const slitRawL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 2.04, 0.21)), rawFleshMat);
  slitRawL.position.set(0.11, 0, 0.0);
  slitLipL.add(slitRawL);
  slitLipL.position.set(-0.14, 0, 0.08);

  const slitLipR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 2.1, 0.18)), skinMat);
  const slitRawR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 2.04, 0.21)), rawFleshMat);
  slitRawR.position.set(-0.11, 0, 0.0);
  slitLipR.add(slitRawR);
  slitLipR.position.set(0.14, 0, 0.08);
  napeSlitGroup.add(slitLipL, slitLipR);

  // Soft fiery-crimson glow coming from inside the sliced nape slit
  const slitGlowLight = new THREE.PointLight('#ff5638', 0, 9.0, 1.2);
  slitGlowLight.position.set(0, 0.15, 0.45);
  napeSlitGroup.add(slitGlowLight);

  // ── Sleek Glossy Diamond Materials (NO spikes — pure beveled diamond-glass sheen for T & Z!) ──
  const hardCrystalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.28,
      roughness: 0.04,
      metalness: 0.56,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.92,
    })
  );
  const hardCrystalBrightMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#f0f9ff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.42,
      roughness: 0.03,
      metalness: 0.62,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.94,
    })
  );
  const diamondSkinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      emissive: '#0284c7',
      emissiveIntensity: 0.22,
      roughness: 0.05,
      metalness: 0.58,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.9,
    })
  );
  const diamondMuscleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#7dd3fc',
      emissive: '#0369a1',
      emissiveIntensity: 0.28,
      roughness: 0.06,
      metalness: 0.54,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.92,
    })
  );
  const diamondBoneMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 0.36,
      roughness: 0.04,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
    })
  );
  const diamondWaveFrontMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#f0f9ff',
      emissive: '#7dd3fc',
      emissiveIntensity: 1.45,
      roughness: 0.02,
      metalness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
    })
  );
  const crystalCrackDarkMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#07223a' })
  );
  const crystalCrackEdgeMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#e0f2fe' })
  );

  // Smooth beveled diamond spine plate sealing the nape (NO spikes/cones!)
  const napeHardGroup = new THREE.Group();
  napeHardGroup.position.set(0, 4.38, 1.12);
  napeHardGroup.visible = false;
  upperBody.add(napeHardGroup);
  const napeOuterPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.48, 2.34, 0.32)), hardCrystalMat);
  const napeInnerCore = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 1.98, 0.4)), hardCrystalBrightMat);
  napeInnerCore.position.set(0, 0, 0.04);
  const napeBevelL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 2.18, 0.24)), hardCrystalBrightMat);
  napeBevelL.position.set(-0.72, 0, -0.06);
  napeBevelL.rotation.y = -0.45;
  const napeBevelR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 2.18, 0.24)), hardCrystalBrightMat);
  napeBevelR.position.set(0.72, 0, -0.06);
  napeBevelR.rotation.y = 0.45;
  const napeTopCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.24, 0.26, 0.34)), hardCrystalBrightMat);
  napeTopCap.position.set(0, 1.18, -0.02);
  napeTopCap.rotation.x = 0.38;
  const napeBotCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.24, 0.26, 0.34)), hardCrystalBrightMat);
  napeBotCap.position.set(0, -1.18, -0.02);
  napeBotCap.rotation.x = -0.38;
  napeHardGroup.add(napeOuterPlate, napeInnerCore, napeBevelL, napeBevelR, napeTopCap, napeBotCap);

  // Subtle expanding diamond sheen crest radiating from sternum center when Z starts (NO spikes!)
  const chestCrystalBurst = new THREE.Group();
  chestCrystalBurst.position.set(0, 2.9, -1.04);
  chestCrystalBurst.visible = false;
  upperBody.add(chestCrystalBurst);
  const chestCoreOcta = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.68, 0)), diamondWaveFrontMat);
  chestCoreOcta.scale.set(1.3, 1.25, 0.42);
  chestCrystalBurst.add(chestCoreOcta);
  const chestPlateRing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.55, 0.14)), hardCrystalBrightMat);
  chestPlateRing.rotation.z = Math.PI * 0.25;
  chestCrystalBurst.add(chestPlateRing);

  // Spiderweb fracture lines spread across torso/shoulders/back (appear & widen during 60s collapse!)
  const crackLinesGroup = new THREE.Group();
  crackLinesGroup.visible = false;
  upperBody.add(crackLinesGroup);
  const crackSpecs = [
    { x: -0.65, y: 3.1, z: -1.16, h: 2.3, rz: 0.48, w: 0.085 },
    { x: 0.55, y: 2.8, z: -1.18, h: 2.6, rz: -0.58, w: 0.09 },
    { x: 0.08, y: 2.3, z: -1.14, h: 1.9, rz: 0.16, w: 0.075 },
    { x: -1.25, y: 3.6, z: -1.08, h: 1.5, rz: 0.95, w: 0.07 },
    { x: 1.32, y: 3.4, z: -1.08, h: 1.65, rz: -0.82, w: 0.07 },
    { x: -0.45, y: 3.0, z: 1.18, h: 2.4, rz: -0.42, w: 0.085 },
    { x: 0.72, y: 3.2, z: 1.16, h: 2.1, rz: 0.62, w: 0.08 },
    { x: 0.05, y: 1.45, z: -0.96, h: 1.6, rz: -0.32, w: 0.075 },
    { x: -0.85, y: 1.55, z: 0.92, h: 1.45, rz: 0.54, w: 0.07 },
    { x: 0.95, y: 1.6, z: 0.92, h: 1.55, rz: -0.48, w: 0.07 },
  ];
  for (let i = 0; i < crackSpecs.length; i++) {
    const cs = crackSpecs[i];
    const bar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(cs.w, cs.h, 0.08)),
      i % 3 === 0 ? crystalCrackEdgeMat : crystalCrackDarkMat
    );
    bar.position.set(cs.x, cs.y, cs.z);
    bar.rotation.z = cs.rz;
    crackLinesGroup.add(bar);
    const branch = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(cs.w * 0.65, cs.h * 0.45, 0.07)),
      crystalCrackEdgeMat
    );
    branch.position.set(cs.x + (i % 2 === 0 ? 0.25 : -0.25), cs.y + 0.2, cs.z + (cs.z < 0 ? -0.02 : 0.02));
    branch.rotation.z = cs.rz + (i % 2 === 0 ? 0.9 : -0.85);
    crackLinesGroup.add(branch);
  }

  // ── 4. ICONIC ANIME SHIFTER COCOON (VISIBLE ONLY IN `inside` CAMERA MODE — matches reference image!) ──
  // Tight organic fiery-crimson flesh surrounding the embedded shifter's face & shoulders with radiating tendons!
  const insideCocoon = new THREE.Group();
  insideCocoon.position.set(0, 3.32, 0.35);
  insideCocoon.visible = false;
  upperBody.add(insideCocoon);

  const cocoonBackdropMat = trackMat(
    new THREE.MeshBasicMaterial({ map: cocoonTex, side: THREE.DoubleSide })
  );
  const cocoonBackDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(5.6, 4.4)),
    cocoonBackdropMat
  );
  cocoonBackDisc.position.set(0, 1.48, 0.65);
  cocoonBackDisc.rotation.y = Math.PI; // Faces -Z directly toward front insideCamSocket!
  insideCocoon.add(cocoonBackDisc);

  // Curved dark-crimson outer vignette tunnel walls framing the edges intimately
  const cocoonWallL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 4.4, 3.2)), chamberDarkMat);
  cocoonWallL.position.set(-2.3, 1.48, -0.35);
  const cocoonWallR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 4.4, 3.2)), chamberDarkMat);
  cocoonWallR.position.set(2.3, 1.48, -0.35);
  const cocoonTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.3, 3.2)), chamberDarkMat);
  cocoonTop.position.set(0, 3.45, -0.35);
  const cocoonBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.3, 3.2)), chamberDarkMat);
  cocoonBot.position.set(0, -0.5, -0.35);
  insideCocoon.add(cocoonWallL, cocoonWallR, cocoonTop, cocoonBot);

  // Radiating crimson/scarlet muscle tendon cords latching directly onto the shifter's cheeks, jaw, neck & shoulders!
  const cocoonTendons: THREE.Mesh[] = [];
  const tendonGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d92f22',
      emissive: '#5e0a06',
      emissiveIntensity: 0.7,
      map: muscleTex,
      roughness: 0.35,
    })
  );
  const tendonDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#6e0e0b',
      map: muscleTex,
      roughness: 0.45,
    })
  );
  for (const s of [-1, 1] as const) {
    const specs = [
      // Cheek & jaw anchor tendons (iconic Attack on Titan shifter marks!)
      { y0: 1.56, y1: 1.66, x0: 0.24, x1: 1.95, z0: -0.05, z1: 0.36, thick: 0.055 },
      { y0: 1.49, y1: 1.44, x0: 0.23, x1: 2.02, z0: -0.06, z1: 0.3, thick: 0.06 },
      { y0: 1.42, y1: 1.18, x0: 0.21, x1: 1.95, z0: -0.04, z1: 0.34, thick: 0.052 },
      // Temple / upper head framing tendons
      { y0: 1.72, y1: 2.38, x0: 0.24, x1: 1.85, z0: 0.06, z1: 0.46, thick: 0.068 },
      { y0: 1.64, y1: 2.05, x0: 0.26, x1: 2.02, z0: 0.04, z1: 0.42, thick: 0.058 },
      // Neck & collar tendons
      { y0: 1.24, y1: 0.85, x0: 0.19, x1: 1.88, z0: 0.0, z1: 0.4, thick: 0.09 },
      { y0: 1.14, y1: 0.42, x0: 0.3, x1: 1.75, z0: 0.04, z1: 0.42, thick: 0.11 },
      // Outer dramatic silhouette muscle strands
      { y0: 1.38, y1: 1.65, x0: 0.46, x1: 2.08, z0: 0.22, z1: 0.56, thick: 0.12 },
      { y0: 1.05, y1: 0.18, x0: 0.48, x1: 1.98, z0: 0.22, z1: 0.56, thick: 0.13 },
    ];
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const dx = (sp.x1 - sp.x0) * s;
      const dy = sp.y1 - sp.y0;
      const dz = sp.z1 - sp.z0;
      const len = Math.hypot(dx, dy, dz);
      const cord = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(len, sp.thick, sp.thick * 0.9)),
        i % 3 === 0 ? tendonDarkMat : tendonGlowMat
      );
      cord.position.set(((sp.x0 + sp.x1) * 0.5) * s, (sp.y0 + sp.y1) * 0.5, (sp.z0 + sp.z1) * 0.5);
      cord.lookAt(
        new THREE.Vector3(sp.x1 * s, sp.y1, sp.z1).applyMatrix4(insideCocoon.matrixWorld)
      );
      // Use direct orientation vector so it radiates accurately in local space!
      const dir = new THREE.Vector3(dx, dy, dz).normalize();
      cord.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
      insideCocoon.add(cord);
      cocoonTendons.push(cord);
    }
  }

  // Intense fiery anime rim light + crisp peach face key light for Inside Person view!
  const cocoonRimLight = new THREE.PointLight('#ff5a2a', 0, 14, 0.7);
  cocoonRimLight.position.set(0, 1.55, 0.35);
  const cocoonFaceKey = new THREE.PointLight('#ffe8d6', 0, 10, 0.9);
  cocoonFaceKey.position.set(0.28, 1.66, -1.25);
  insideCocoon.add(cocoonRimLight, cocoonFaceKey);

  // Seamless sockets: player sits embedded right INSIDE the smooth nape facing -Z (Titan head)!
  const napeSeatSocket = new THREE.Object3D();
  napeSeatSocket.position.set(0, 3.32, 0.35);
  upperBody.add(napeSeatSocket);

  // napePeekSocket = torso & head squeezed halfway out the narrow razor slit!
  const napePeekSocket = new THREE.Object3D();
  napePeekSocket.position.set(0, 3.54, 1.32);
  upperBody.add(napePeekSocket);

  const napeSocket = new THREE.Object3D();
  napeSocket.position.set(0, 4.38, 1.16);
  upperBody.add(napeSocket);

  // exitSocket = completely clear outside behind the Titan!
  const exitSocket = new THREE.Object3D();
  exitSocket.position.set(0, 4.55, 3.18);
  upperBody.add(exitSocket);

  // insideCamSocket = CLOSE-UP right in front of the shifter's FACE & radiating cheek tendons (Image 2 framing!)
  const insideCamSocket = new THREE.Object3D();
  insideCamSocket.position.set(0.08, 4.92, -1.35);
  upperBody.add(insideCamSocket);

  // ── 4. BLOCKY ATTACK TITAN HEAD + MATCHING SCOUT HAIR (HAIR UNTOUCHED!) ──
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 5.65, -0.22);
  upperBody.add(headGroup);

  const headSocket = new THREE.Object3D();
  headSocket.position.set(0, 1.25, 0);
  headGroup.add(headSocket);

  const firstPersonCamSocket = new THREE.Object3D();
  firstPersonCamSocket.position.set(0, 1.52, -1.36);
  headGroup.add(firstPersonCamSocket);

  // Crisp blocky skull (bone layer)
  const skullUpper = makeBox(1.75, 1.45, 1.65, boneMat, 'bone', 0.34, 0.92, 'head');
  skullUpper.position.set(0, 1.22, -0.04);
  headGroup.add(skullUpper);

  const skullJawBone = makeBox(1.38, 0.56, 1.26, boneMat, 'bone', 0.37, 0.87, 'head');
  skullJawBone.position.set(0, 0.32, -0.2);
  headGroup.add(skullJawBone);

  // Muscle face core
  const headMuscle = makeBox(1.94, 1.88, 1.84, muscleMat, 'muscle', 0.35, 0.92, 'head');
  headMuscle.position.set(0, 1.06, -0.02);
  headGroup.add(headMuscle);

  // ── GAUNT CHISELED ATTACK TITAN SKULL (exact match to image_5fc944ad.png!) ──
  const headSkin = makeTapered(
    1.62, 1.72, 1.28, 1.48, 1.62,
    headBoxMats, 'skin', 0.38, 0.93, 'head',
    -0.02, -0.04
  );
  headSkin.position.set(0, 1.46, -0.02);
  headGroup.add(headSkin);

  // Thin tight upper lip rim right above full exposed grinning tooth row
  const upperLipBar = makeTapered(1.32, 0.16, 1.28, 0.14, 0.12, skinShadowMat, 'skin', 0.39, 0.9, 'head');
  upperLipBar.position.set(0, 0.68, -0.78);
  headGroup.add(upperLipBar);

  for (const s of [-1, 1] as const) {
    // High sharp gaunt cheekbones dropping into dark crimson cheek hollows & tendons
    const cheekbone = makeTapered(
      0.3, 0.86, 0.2, 0.64, 0.24,
      skinHighlightMat, 'skin', 0.4, 0.91, 'head'
    );
    cheekbone.position.set(s * 0.68, 0.94, -0.44);
    cheekbone.rotation.z = s * -0.18;
    headGroup.add(cheekbone);

    const cheekHollow = makeBox(0.16, 0.52, 0.72, skinCreviceMat, 'skin', 0.4, 0.88, 'head');
    cheekHollow.position.set(s * 0.58, 0.46, -0.2);
    headGroup.add(cheekHollow);

    // Exposed stretched crimson jaw tendons across open cheek hollows
    const cheekTendonA = makeBox(0.075, 0.58, 0.075, tendonMat, 'skin', 0.4, 0.88, 'head');
    cheekTendonA.position.set(s * 0.64, 0.36, -0.16);
    cheekTendonA.rotation.x = 0.22;
    headGroup.add(cheekTendonA);

    const cheekTendonB = makeBox(0.065, 0.52, 0.065, skinShadowMat, 'skin', 0.4, 0.88, 'head');
    cheekTendonB.position.set(s * 0.63, 0.36, 0.08);
    cheekTendonB.rotation.x = -0.12;
    headGroup.add(cheekTendonB);

    const backCheekBlock = makeTapered(0.28, 0.68, 0.22, 0.56, 0.7, skinShadowMat, 'skin', 0.4, 0.89, 'head');
    backCheekBlock.position.set(s * 0.58, 0.44, 0.44);
    headGroup.add(backCheekBlock);
  }

  const mouthCavity = makeBox(1.28, 0.48, 0.98, mouthCavityMat, 'skin', 0.4, 0.88, 'head');
  mouthCavity.position.set(0, 0.4, -0.34);
  headGroup.add(mouthCavity);

  // Full exposed skeletal upper teeth grin (10 tight crisp teeth across front + 4 wrapping sides!)
  const upperGums = makeBox(1.3, 0.07, 0.18, gumsMat, 'skin', 0.4, 0.89, 'head');
  upperGums.position.set(0, 0.61, -0.78);
  headGroup.add(upperGums);

  for (let i = 0; i < 10; i++) {
    const tx = -0.54 + i * 0.12;
    const isCanine = i === 1 || i === 8;
    const h = isCanine ? 0.21 : 0.18;
    const tooth = makeBox(0.092, h, 0.085, teethMat, 'skin', 0.41, 0.89, 'head');
    tooth.position.set(tx, 0.59 - h * 0.5, -0.84);
    headGroup.add(tooth);
  }

  for (const s of [-1, 1] as const) {
    const sideGumUpper = makeBox(0.08, 0.07, 0.86, gumsMat, 'skin', 0.4, 0.89, 'head');
    sideGumUpper.position.set(s * 0.64, 0.61, -0.32);
    headGroup.add(sideGumUpper);

    for (let i = 0; i < 4; i++) {
      const tz = -0.66 + i * 0.2;
      const h = i === 0 ? 0.19 : 0.17;
      const tooth = makeBox(0.08, h, 0.11, teethMat, 'skin', 0.41, 0.89, 'head');
      tooth.position.set(s * 0.67, 0.59 - h * 0.5, tz);
      headGroup.add(tooth);
    }
  }

  // Hinged jaw with bold flat square-edged chiseled chin plate & full lower skeletal grin (image_5fc944ad.png!)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.36, -0.02);
  headGroup.add(jawPivot);

  const lowerJawBlock = makeTapered(
    1.28, 1.04, 1.08, 0.92, 0.34,
    skinMat, 'skin', 0.41, 0.86, 'head',
    0.0, -0.04
  );
  lowerJawBlock.position.set(0, -0.26, -0.32);
  jawPivot.add(lowerJawBlock);

  // Dark crimson shadow directly beneath lower teeth/gums
  const chinDip = makeBox(1.08, 0.07, 0.2, skinCreviceMat, 'skin', 0.41, 0.86, 'head');
  chinDip.position.set(0, -0.09, -0.79);
  jawPivot.add(chinDip);

  // Signature flat square-edged tan chin plate
  const chinPoint = makeTapered(1.04, 0.24, 0.96, 0.2, 0.28, skinHighlightMat, 'skin', 0.42, 0.85, 'head');
  chinPoint.position.set(0, -0.26, -0.78);
  jawPivot.add(chinPoint);

  // Crisp dark border shadow beneath flat chin edge
  const chinShadow = makeBox(1.0, 0.075, 0.22, socketDarkMat, 'skin', 0.42, 0.85, 'head');
  chinShadow.position.set(0, -0.43, -0.76);
  jawPivot.add(chinShadow);

  const lowerGums = makeBox(1.28, 0.07, 0.18, gumsMat, 'skin', 0.41, 0.87, 'head');
  lowerGums.position.set(0, -0.04, -0.76);
  jawPivot.add(lowerGums);

  for (let i = 0; i < 10; i++) {
    const tx = -0.54 + i * 0.12;
    const isCanine = i === 1 || i === 8;
    const h = isCanine ? 0.2 : 0.175;
    const tooth = makeBox(0.092, h, 0.085, teethMat, 'skin', 0.42, 0.87, 'head');
    tooth.position.set(tx, -0.025 + h * 0.5, -0.82);
    jawPivot.add(tooth);
  }

  for (const s of [-1, 1] as const) {
    const sideGumLower = makeBox(0.08, 0.07, 0.86, gumsMat, 'skin', 0.41, 0.87, 'head');
    sideGumLower.position.set(s * 0.64, -0.04, -0.3);
    jawPivot.add(sideGumLower);

    for (let i = 0; i < 4; i++) {
      const tz = -0.64 + i * 0.2;
      const h = i === 0 ? 0.18 : 0.16;
      const tooth = makeBox(0.08, h, 0.11, teethMat, 'skin', 0.42, 0.87, 'head');
      tooth.position.set(s * 0.67, -0.025 + h * 0.5, tz);
      jawPivot.add(tooth);
    }
  }

  const mouthSocket = new THREE.Object3D();
  mouthSocket.position.set(0, 0.36, -1.08);
  headGroup.add(mouthSocket);

  // Sharp narrow tan nose bridge + dark under-nose shadow (image_5fc944ad.png!)
  const noseBridge = makeTapered(0.15, 0.18, 0.24, 0.28, 0.54, skinHighlightMat, 'skin', 0.4, 0.92, 'head');
  noseBridge.position.set(0, 1.06, -0.9);
  headGroup.add(noseBridge);

  const noseUnder = makeBox(0.24, 0.09, 0.22, socketDarkMat, 'skin', 0.4, 0.91, 'head');
  noseUnder.position.set(0, 0.78, -0.88);
  headGroup.add(noseUnder);

  const upperLids: THREE.Mesh[] = [];
  const lowerLids: THREE.Mesh[] = [];
  const eyeScleras: THREE.Mesh[] = [];
  const eyeIrises: THREE.Mesh[] = [];
  const eyePupils: THREE.Mesh[] = [];
  for (const s of [-1, 1] as const) {
    // Deep jet-black eye pits
    const socket = makeBox(0.56, 0.34, 0.14, socketDarkMat, 'skin', 0.4, 0.94, 'head');
    socket.position.set(s * 0.38, 1.32, -0.86);
    socket.rotation.z = s * 0.16;
    headGroup.add(socket);

    // Narrow fierce glowing white-mint eye slits
    const sclera = makeBox(0.44, 0.13, 0.08, scleraMat, 'skin', 0.4, 0.94, 'head');
    sclera.position.set(s * 0.38, 1.31, -0.91);
    sclera.rotation.z = s * 0.14;
    headGroup.add(sclera);
    eyeScleras.push(sclera);

    const iris = makeBox(0.18, 0.125, 0.06, emeraldEyeMat, 'skin', 0.4, 0.94, 'head');
    iris.position.set(s * 0.36, 1.31, -0.93);
    headGroup.add(iris);
    eyeIrises.push(iris);

    const pupil = makeBox(0.055, 0.075, 0.06, pupilMat, 'skin', 0.4, 0.94, 'head');
    pupil.position.set(s * 0.36, 1.31, -0.94);
    headGroup.add(pupil);
    eyePupils.push(pupil);

    const uLid = makeBox(0.52, 0.17, 0.11, socketDarkMat, 'skin', 0.4, 0.95, 'head');
    uLid.position.set(s * 0.38, 1.39, -0.92);
    uLid.rotation.z = s * 0.22;
    headGroup.add(uLid);
    upperLids.push(uLid);

    const lLid = makeBox(0.5, 0.11, 0.1, socketDarkMat, 'skin', 0.4, 0.93, 'head');
    lLid.position.set(s * 0.38, 1.2, -0.92);
    lLid.rotation.z = s * 0.08;
    headGroup.add(lLid);
    lowerLids.push(lLid);

    const brow = makeBox(0.58, 0.14, 0.14, hairDarkMat, 'skin', 0.41, 0.96, 'head');
    brow.position.set(s * 0.37, 1.5, -0.94);
    brow.rotation.z = s * 0.32;
    headGroup.add(brow);

    // Sculpted pointed Attack Titan elf ear sweeping boldly outward through the hair
    const earShape = new THREE.Shape();
    earShape.moveTo(-0.08, -0.14);
    earShape.lineTo(0.08, -0.22);
    earShape.quadraticCurveTo(0.28, -0.14, 0.44, 0.02);
    earShape.lineTo(0.74, 0.34);
    earShape.quadraticCurveTo(0.4, 0.36, 0.16, 0.24);
    earShape.lineTo(-0.08, 0.18);
    earShape.closePath();

    const earGeo = trackGeo(
      new THREE.ExtrudeGeometry(earShape, {
        depth: 0.13,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.02,
        bevelSegments: 2,
      })
    );
    earGeo.translate(0, 0, -0.065);

    const earGroup = new THREE.Group();
    earGroup.position.set(s * 0.84, 1.18, 0.08);
    earGroup.rotation.order = 'YXZ';
    earGroup.rotation.y = -Math.PI / 2 + s * 0.42;
    earGroup.rotation.z = 0.1;
    headGroup.add(earGroup);

    const earMesh = register(new THREE.Mesh(earGeo, skinMat), 'skin', 0.42, 0.93, 'head');
    earGroup.add(earMesh);

    const earInnerShape = new THREE.Shape();
    earInnerShape.moveTo(0.04, -0.11);
    earInnerShape.lineTo(0.26, 0.01);
    earInnerShape.lineTo(0.48, 0.24);
    earInnerShape.lineTo(0.14, 0.17);
    earInnerShape.closePath();
    const earInnerGeo = trackGeo(
      new THREE.ExtrudeGeometry(earInnerShape, { depth: 0.04, bevelEnabled: false })
    );
    earInnerGeo.translate(0, 0, s > 0 ? -0.105 : 0.065);
    const earInner = register(new THREE.Mesh(earInnerGeo, skinShadowMat), 'skin', 0.42, 0.93, 'head');
    earGroup.add(earInner);
  }

  // ── Ruined Face Overlay (shown when Thunder Spear blasts the face: jaw blown off, tongue exposed, blinded eyes, bleeding!) ──
  const ruinedFaceGroup = new THREE.Group();
  ruinedFaceGroup.visible = false;
  headGroup.add(ruinedFaceGroup);

  const rawMeatMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.72, metalness: 0.06 });
  const bloodWetMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.25, metalness: 0.18 });
  const charredSocketMat = new THREE.MeshStandardMaterial({ color: '#1b0709', roughness: 0.92, metalness: 0.05 });
  const tongueMat = new THREE.MeshStandardMaterial({ color: '#dc4a5a', roughness: 0.36, metalness: 0.08 });
  const shardBoneMat = new THREE.MeshStandardMaterial({ color: '#e5dac8', roughness: 0.78 });
  materials.push(rawMeatMat, bloodWetMat, charredSocketMat, tongueMat, shardBoneMat);

  // Raw shredded flesh slab where the jaw used to connect under upper teeth
  const ruinedMouthSlabGeo = new THREE.BoxGeometry(1.76, 0.46, 0.92);
  geometries.push(ruinedMouthSlabGeo);
  const ruinedMouthSlab = new THREE.Mesh(ruinedMouthSlabGeo, rawMeatMat);
  ruinedMouthSlab.position.set(0, 0.32, -0.45);
  ruinedFaceGroup.add(ruinedMouthSlab);

  // Dripping wet blood rim right under the exposed upper gums
  const upperBloodRimGeo = new THREE.BoxGeometry(1.88, 0.16, 0.26);
  geometries.push(upperBloodRimGeo);
  const upperBloodRim = new THREE.Mesh(upperBloodRimGeo, bloodWetMat);
  upperBloodRim.position.set(0, 0.46, -0.92);
  ruinedFaceGroup.add(upperBloodRim);

  // Prominent fleshy red tongue hanging & swaying down out of the shattered mouth!
  const ruinedTonguePivot = new THREE.Group();
  ruinedTonguePivot.position.set(0, 0.34, -0.82);
  ruinedFaceGroup.add(ruinedTonguePivot);

  const tongueBaseGeo = new THREE.BoxGeometry(0.68, 0.2, 0.62);
  const tongueTipGeo = new THREE.BoxGeometry(0.56, 0.88, 0.22);
  geometries.push(tongueBaseGeo, tongueTipGeo);
  const tongueBase = new THREE.Mesh(tongueBaseGeo, tongueMat);
  tongueBase.position.set(0, -0.05, -0.22);
  tongueBase.rotation.x = 0.22;
  ruinedTonguePivot.add(tongueBase);
  const tongueTip = new THREE.Mesh(tongueTipGeo, tongueMat);
  tongueTip.position.set(0, -0.42, -0.48);
  tongueTip.rotation.x = -0.28;
  ruinedTonguePivot.add(tongueTip);

  // Jagged broken lower jawbone shards hanging off left & right cheeks
  const shardGeo = new THREE.BoxGeometry(0.24, 0.42, 0.22);
  geometries.push(shardGeo);
  for (const s of [-1, 1] as const) {
    const shard = new THREE.Mesh(shardGeo, shardBoneMat);
    shard.position.set(s * 0.82, 0.16, -0.64);
    shard.rotation.z = s * 0.34;
    shard.rotation.x = 0.18;
    ruinedFaceGroup.add(shard);

    // Ruined scorched/bleeding eye craters (eyes completely destroyed until 10s fast regen!)
    const craterGeo = new THREE.BoxGeometry(0.68, 0.4, 0.14);
    geometries.push(craterGeo);
    const crater = new THREE.Mesh(craterGeo, charredSocketMat);
    crater.position.set(s * 0.53, 1.28, -1.07);
    crater.rotation.z = s * 0.14;
    ruinedFaceGroup.add(crater);

    // Thick crimson blood streaks dripping straight down from ruined eyes & mouth
    const eyeBloodGeo = new THREE.BoxGeometry(0.18, 0.86, 0.08);
    const mouthBloodGeo = new THREE.BoxGeometry(0.22, 0.72, 0.08);
    geometries.push(eyeBloodGeo, mouthBloodGeo);
    const eyeBlood = new THREE.Mesh(eyeBloodGeo, bloodWetMat);
    eyeBlood.position.set(s * 0.52, 0.78, -1.08);
    ruinedFaceGroup.add(eyeBlood);

    const mouthBlood = new THREE.Mesh(mouthBloodGeo, bloodWetMat);
    mouthBlood.position.set(s * 0.46, 0.02, -0.96);
    ruinedFaceGroup.add(mouthBlood);
  }

  // ── SCULPTED EREN YEAGER TITAN HAIR (clean seamless scalp, top-pivoted curtains, zero gaps!) ──
  // Helper: creates a tapered hair lock hanging cleanly FROM its top pivot (0, 0, 0) downward (-Y)
  const addHangingLock = (
    parent: THREE.Object3D,
    px: number,
    py: number,
    pz: number,
    wTop: number,
    dTop: number,
    wBot: number,
    dBot: number,
    h: number,
    rx: number,
    rz: number,
    dark = false,
    ry = 0
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    pivot.rotation.set(rx, ry, rz);
    const mesh = makeTapered(
      wTop, dTop, wBot, dBot, h,
      dark ? hairDarkMat : hairMat, 'skin', 0.435, 0.94, 'head'
    );
    mesh.position.set(0, -h * 0.5, 0);
    pivot.add(mesh);
    parent.add(pivot);
    return pivot;
  };

  // Flat squared-top dark crown cap matching image_5fc944ad.png!
  const hairTop = makeTapered(1.56, 1.72, 1.88, 1.9, 0.36, hairDarkMat, 'skin', 0.42, 0.98, 'head');
  hairTop.position.set(0, 2.34, 0.02);
  headGroup.add(hairTop);

  const hairCrownSweep = makeTapered(1.46, 1.58, 1.62, 1.74, 0.12, hairDarkMat, 'skin', 0.42, 0.99, 'head');
  hairCrownSweep.position.set(0, 2.52, 0.04);
  headGroup.add(hairCrownSweep);

  // Clean straight forehead hairline strip flush across the top front edge
  const hairFrontCap = makeTapered(1.68, 0.24, 1.84, 0.18, 0.24, hairDarkMat, 'skin', 0.43, 0.97, 'head');
  hairFrontCap.position.set(0, 2.19, -0.84);
  headGroup.add(hairFrontCap);

  // Cohesive layered back mane cascading cleanly down past the nape (sways dynamically via hairBackGroup!)
  const hairBackGroup = new THREE.Group();
  hairBackGroup.position.set(0, 2.24, 0.84);
  headGroup.add(hairBackGroup);

  // Solid base sheet so zero empty gaps appear between back hair locks from behind
  const hairBackSheet = makeTapered(
    1.88, 0.46, 1.72, 0.24, 2.12,
    hairDarkMat, 'skin', 0.43, 0.93, 'head'
  );
  hairBackSheet.position.set(0, -1.04, 0.02);
  hairBackGroup.add(hairBackSheet);

  // Lower overlapping jagged tips tapering neatly down toward the traps
  const backTips = [
    { x: -0.62, wTop: 0.54, wBot: 0.26, h: 1.05, rz: 0.08, dark: false },
    { x: -0.22, wTop: 0.56, wBot: 0.28, h: 1.24, rz: 0.03, dark: true },
    { x: 0.2, wTop: 0.56, wBot: 0.28, h: 1.2, rz: -0.03, dark: false },
    { x: 0.62, wTop: 0.54, wBot: 0.26, h: 1.02, rz: -0.08, dark: true },
  ];
  for (const bt of backTips) {
    addHangingLock(
      hairBackGroup, bt.x, -1.8, 0.0,
      bt.wTop, 0.26, bt.wBot, 0.12, bt.h,
      0.06, bt.rz, bt.dark
    );
  }

  // Continuous vertical streaky framing hair walls hugging BOTH sides of face down past chin/collarbone
  for (const s of [-1, 1] as const) {
    const sideShell = makeTapered(0.28, 1.72, 0.3, 1.84, 0.72, hairMat, 'skin', 0.43, 0.95, 'head');
    sideShell.position.set(s * 0.84, 1.96, 0.06);
    headGroup.add(sideShell);

    // Front face-framing vertical curtain hugging cheek & jaw down past chin to collarbone!
    addHangingLock(
      headGroup, s * 0.82, 2.24, -0.58,
      0.3, 0.42, 0.18, 0.26, 2.42,
      0.02, s * 0.03, false
    );

    // Mid-side curtain tucked tightly behind front lock (leaves pointed elf ear peeking through from 3/4 & side!)
    addHangingLock(
      headGroup, s * 0.9, 2.2, -0.18,
      0.28, 0.44, 0.18, 0.24, 2.28,
      0.02, s * 0.08, true
    );

    // Subtle outer jagged step-edge strand anchored cleanly at the temple
    addHangingLock(
      headGroup, s * 0.9, 2.02, -0.44,
      0.16, 0.22, 0.09, 0.12, 1.65,
      0.02, s * 0.14, true
    );

    // Rear ear-framing curtain blending smoothly into the back mane
    addHangingLock(
      headGroup, s * 0.88, 2.16, 0.46,
      0.3, 0.62, 0.2, 0.34, 2.18,
      0.05, s * 0.06, false
    );
  }

  // Signature forehead fringe + iconic thick diagonal lock slashing down across viewer's LEFT (+X) inner brow & cheek!
  addHangingLock(headGroup, -0.72, 2.24, -0.84, 0.26, 0.18, 0.16, 0.12, 1.18, 0.04, -0.04, true);
  addHangingLock(headGroup, -0.44, 2.24, -0.88, 0.26, 0.16, 0.12, 0.1, 0.56, 0.05, 0.04, false);
  addHangingLock(headGroup, -0.08, 2.26, -0.9, 0.24, 0.16, 0.14, 0.1, 0.44, 0.05, 0.08, true);
  // Iconic diagonal lock sweeping cleanly forward (rx > 0) & toward viewer's LEFT (+X, rz > 0) beside nose bridge!
  addHangingLock(headGroup, 0.04, 2.24, -0.95, 0.2, 0.14, 0.09, 0.08, 1.56, 0.07, 0.16, true);
  addHangingLock(headGroup, 0.42, 2.24, -0.88, 0.26, 0.16, 0.14, 0.1, 0.58, 0.05, -0.04, false);
  addHangingLock(headGroup, 0.72, 2.24, -0.84, 0.26, 0.18, 0.16, 0.12, 1.22, 0.04, 0.04, true);

  // ── 5. MASSIVE JACKED ARMS (SPLIT INTO 3 PARTS: UpperArm -> LowerArm -> Hand!) ──
  const buildArm = (side: -1 | 1) => {
    const upperPart: TitanPartKey = side === -1 ? 'leftUpperArm' : 'rightUpperArm';
    const lowerPart: TitanPartKey = side === -1 ? 'leftLowerArm' : 'rightLowerArm';
    const handPart: TitanPartKey = side === -1 ? 'leftHand' : 'rightHand';

    const shoulder = new THREE.Group();
    shoulder.position.set(side * 2.94, 4.18, 0);
    upperBody.add(shoulder);

    const upperArmSocket = new THREE.Object3D();
    upperArmSocket.position.set(0, -1.25, 0);
    shoulder.add(upperArmSocket);

    // Massive cannonball capped deltoid shoulder
    const dBone = makeBox(0.94, 1.08, 0.92, boneMat, 'bone', 0.32, 0.78, upperPart);
    dBone.position.set(-side * 0.08, -0.04, 0);
    shoulder.add(dBone);

    const dMuscle = makeBox(1.54, 1.48, 1.58, muscleMat, 'muscle', 0.34, 0.78, upperPart);
    shoulder.add(dMuscle);

    // Iconic flat-topped outward-flaring trapezoidal deltoid cap (images 1, 2, 3!)
    const dSkin = makeTapered(
      1.56, 1.66, 1.98, 1.96, 1.48,
      limbMuscleMat, 'skin', 0.36, 0.78, upperPart,
      0, 0, -side * 0.14, 0
    );
    dSkin.position.set(0, 0.12, 0);
    shoulder.add(dSkin);

    // Crisp flat shoulder cap ridge & deep deltoid under-cut
    const dTopBevel = makeTapered(1.48, 1.58, 1.62, 1.7, 0.16, skinHighlightMat, 'skin', 0.36, 0.8, upperPart);
    dTopBevel.position.set(-side * 0.12, 0.92, 0);
    shoulder.add(dTopBevel);

    const dCut = makeBox(1.94, 0.12, 1.94, skinCreviceMat, 'skin', 0.37, 0.75, upperPart);
    dCut.position.set(0, -0.64, 0);
    shoulder.add(dCut);

    // Lean heroic tapered upper arm (wide bicep tapering down into sharp elbow!)
    const uaBone = makeBox(0.56, 2.74, 0.56, boneMat, 'bone', 0.42, 0.7, upperPart);
    uaBone.position.set(0, -1.42, 0);
    shoulder.add(uaBone);

    const uaMuscle = makeBox(1.24, 2.6, 1.28, muscleMat, 'muscle', 0.45, 0.7, upperPart);
    uaMuscle.position.set(0, -1.42, 0);
    shoulder.add(uaMuscle);

    const uaSkin = makeTapered(1.52, 1.56, 1.18, 1.24, 2.68, limbMuscleMat, 'skin', 0.48, 0.7, upperPart);
    uaSkin.position.set(0, -1.42, 0);
    shoulder.add(uaSkin);

    const bicepPeak = makeTapered(0.94, 0.28, 0.66, 0.16, 1.78, skinHighlightMat, 'skin', 0.49, 0.7, upperPart);
    bicepPeak.position.set(0, -1.36, -0.74);
    shoulder.add(bicepPeak);

    const tricepRidge = makeTapered(0.98, 0.28, 0.68, 0.16, 1.74, limbMuscleMat, 'skin', 0.49, 0.71, upperPart);
    tricepRidge.position.set(0, -1.22, 0.74);
    shoulder.add(tricepRidge);

    // Bloody elbow stump cap (shown when lowerArm severed while upperArm intact!)
    const elbowStump = makeStump(1.52, 0.32, 1.58);
    elbowStump.position.set(0, -2.72, 0);
    shoulder.add(elbowStump);

    // Elbow pivot -> Athletic reverse-taper forearm (flared wide elbow -> sleek tight wrist! Image 3!)
    const elbow = new THREE.Group();
    elbow.position.set(0, -2.75, 0);
    shoulder.add(elbow);

    const lowerArmSocket = new THREE.Object3D();
    lowerArmSocket.position.set(0, -1.25, 0);
    elbow.add(lowerArmSocket);

    const elbowBoneJoint = makeBox(0.78, 0.68, 0.78, boneMat, 'bone', 0.5, 0.61, lowerPart);
    elbow.add(elbowBoneJoint);

    const faBone = makeBox(0.52, 2.68, 0.52, boneMat, 'bone', 0.56, 0.58, lowerPart);
    faBone.position.set(0, -1.28, 0);
    elbow.add(faBone);

    const faMuscle = makeBox(1.18, 2.64, 1.2, muscleMat, 'muscle', 0.6, 0.58, lowerPart);
    faMuscle.position.set(0, -1.22, 0);
    elbow.add(faMuscle);

    const faSkin = makeTapered(1.54, 1.54, 0.98, 1.04, 2.64, limbMuscleMat, 'skin', 0.64, 0.58, lowerPart);
    faSkin.position.set(0, -1.22, 0);
    elbow.add(faSkin);

    const elbowPoint = makeTapered(1.06, 0.3, 0.68, 0.16, 1.12, skinHighlightMat, 'skin', 0.64, 0.61, lowerPart);
    elbowPoint.position.set(0, -0.44, 0.72);
    elbow.add(elbowPoint);

    const faGroove = makeBox(0.12, 2.16, 0.14, skinCreviceMat, 'skin', 0.65, 0.58, lowerPart);
    faGroove.position.set(side * 0.22, -1.18, -0.68);
    elbow.add(faGroove);

    // Bloody wrist stump cap (shown when hand severed while lowerArm intact!)
    const wristStump = makeStump(1.32, 0.28, 1.34);
    wristStump.position.set(0, -2.5, 0);
    elbow.add(wristStump);

    const handBone = makeBox(0.76, 0.92, 0.84, boneMat, 'bone', 0.74, 0.48, handPart);
    handBone.position.set(0, -2.86, -0.04);
    elbow.add(handBone);

    const handMuscle = makeBox(1.14, 1.02, 1.18, muscleMat, 'muscle', 0.78, 0.48, handPart);
    handMuscle.position.set(0, -2.92, -0.04);
    elbow.add(handMuscle);

    // ── ICONIC 3-SEGMENT ARTICULATED BOXING FIST (exact iconic silhouette from image 3!) ──
    const palmSkin = makeTapered(1.02, 1.02, 1.38, 0.78, 0.88, limbMuscleMat, 'skin', 0.82, 0.49, handPart);
    palmSkin.position.set(0, -2.88, 0.04);
    elbow.add(palmSkin);

    // Knuckle bar ridge across back of fist
    const knuckleBar = makeBox(1.38, 0.2, 0.34, skinCreviceMat, 'skin', 0.83, 0.48, handPart);
    knuckleBar.position.set(0, -3.28, -0.22);
    elbow.add(knuckleBar);

    // 4 DISTINCT, SEPARATED, LONG 3-SEGMENT CURLED FINGERS (clear dark gaps between each finger!)
    for (let f = 0; f < 4; f++) {
      const fx = -0.495 + f * 0.33;
      // Proximal phalanx extending forward from knuckle
      const ph1 = makeTapered(0.24, 0.24, 0.22, 0.22, 0.48, skinHighlightMat, 'skin', 0.84, 0.47, handPart);
      ph1.position.set(fx, -3.32, -0.44);
      ph1.rotation.x = 0.52;
      elbow.add(ph1);

      // Middle phalanx curling downward
      const ph2 = makeTapered(0.22, 0.22, 0.2, 0.2, 0.42, limbMuscleMat, 'skin', 0.85, 0.46, handPart);
      ph2.position.set(fx, -3.56, -0.5);
      ph2.rotation.x = -0.35;
      elbow.add(ph2);

      // Distal curled fingertip gripping straight back toward palm!
      const ph3 = makeTapered(0.2, 0.2, 0.17, 0.17, 0.34, skinShadowMat, 'skin', 0.86, 0.45, handPart);
      ph3.position.set(fx, -3.6, -0.22);
      ph3.rotation.x = -1.28;
      elbow.add(ph3);
    }

    // Distinct 2-segment opposing thumb locking across the side of the fist!
    const thumbBase = makeTapered(0.32, 0.32, 0.26, 0.26, 0.46, skinHighlightMat, 'skin', 0.84, 0.48, handPart);
    thumbBase.position.set(-side * 0.72, -3.02, -0.32);
    thumbBase.rotation.x = 0.45;
    thumbBase.rotation.z = side * 0.24;
    elbow.add(thumbBase);

    const thumbTip = makeTapered(0.25, 0.25, 0.21, 0.21, 0.38, skinShadowMat, 'skin', 0.85, 0.47, handPart);
    thumbTip.position.set(-side * 0.56, -3.26, -0.54);
    thumbTip.rotation.z = side * 0.65;
    thumbTip.rotation.x = -0.28;
    elbow.add(thumbTip);

    const handSocket = new THREE.Object3D();
    handSocket.position.set(0, -3.15, -0.2);
    elbow.add(handSocket);

    // Smooth diamond-plated hardening wrapping wrist->forearm upward & clenched fist (NO spikes!)
    // Pivoted at the wrist (y = -2.52) so scale.y creeps smoothly UPWARD from the hand toward the elbow!
    const forearmHardGroup = new THREE.Group();
    forearmHardGroup.position.set(0, -2.52, 0);
    forearmHardGroup.visible = false;
    const faShell = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.58, 2.66, 1.6)), hardCrystalMat);
    faShell.position.set(0, 1.33, 0);
    forearmHardGroup.add(faShell);
    const faChamferF = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 2.54, 0.22)), hardCrystalBrightMat);
    faChamferF.position.set(0, 1.32, -0.78);
    forearmHardGroup.add(faChamferF);
    const faChamferB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 2.54, 0.22)), hardCrystalBrightMat);
    faChamferB.position.set(0, 1.32, 0.78);
    forearmHardGroup.add(faChamferB);
    const faChamferS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 2.52, 1.18)), hardCrystalBrightMat);
    faChamferS.position.set(side * 0.78, 1.32, 0);
    forearmHardGroup.add(faChamferS);
    const faWristCollar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.66, 0.24, 1.66)), hardCrystalBrightMat);
    faWristCollar.position.set(0, 0.14, 0);
    forearmHardGroup.add(faWristCollar);
    const faElbowCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.48, 0.22, 1.48)), hardCrystalBrightMat);
    faElbowCap.position.set(0, 2.6, 0);
    forearmHardGroup.add(faElbowCap);
    elbow.add(forearmHardGroup);

    const handHardGroup = new THREE.Group();
    handHardGroup.position.set(0, -2.92, -0.04);
    handHardGroup.visible = false;
    const hShell = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 1.28, 1.56)), hardCrystalBrightMat);
    handHardGroup.add(hShell);
    const hBevelTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.18, 1.38)), hardCrystalMat);
    hBevelTop.position.set(0, -0.68, 0);
    const hKnuckleGuard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, 0.78, 0.22)), hardCrystalBrightMat);
    hKnuckleGuard.position.set(0, -0.22, -0.76);
    const hThumbGuard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 0.68, 0.62)), hardCrystalMat);
    hThumbGuard.position.set(-side * 0.78, 0.06, -0.44);
    handHardGroup.add(hBevelTop, hKnuckleGuard, hThumbGuard);
    elbow.add(handHardGroup);

    return {
      shoulder,
      elbow,
      upperArmSocket,
      lowerArmSocket,
      handSocket,
      elbowStump,
      wristStump,
      forearmHardGroup,
      handHardGroup,
    };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ── 6. MASSIVE SWEPT MUSCULAR LEGS (SPLIT INTO 3 PARTS: UpperLeg -> LowerLeg -> Foot!) ──
  const buildLeg = (side: -1 | 1) => {
    const upperPart: TitanPartKey = side === -1 ? 'leftUpperLeg' : 'rightUpperLeg';
    const lowerPart: TitanPartKey = side === -1 ? 'leftLowerLeg' : 'rightLowerLeg';
    const footPart: TitanPartKey = side === -1 ? 'leftFoot' : 'rightFoot';

    const hip = new THREE.Group();
    hip.position.set(side * 1.06, 7.1, 0);
    body.add(hip);

    const upperLegSocket = new THREE.Object3D();
    upperLegSocket.position.set(0, -1.65, 0);
    hip.add(upperLegSocket);

    // Massive swept muscular thigh / quad (upperLeg)
    const tBone = makeBox(0.66, 3.18, 0.66, boneMat, 'bone', 0.42, 0.36, upperPart);
    tBone.position.set(0, -1.65, 0);
    hip.add(tBone);

    const tMuscle = makeBox(1.56, 3.38, 1.64, muscleMat, 'muscle', 0.46, 0.36, upperPart);
    tMuscle.position.set(0, -1.65, 0);
    hip.add(tMuscle);

    const tSkin = makeTapered(1.88, 1.92, 1.38, 1.44, 3.44, limbMuscleMat, 'skin', 0.5, 0.36, upperPart);
    tSkin.position.set(0, -1.65, 0);
    hip.add(tSkin);

    const quadFront = makeTapered(1.18, 0.26, 0.78, 0.16, 2.72, skinHighlightMat, 'skin', 0.51, 0.36, upperPart);
    quadFront.position.set(0, -1.52, -0.9);
    hip.add(quadFront);

    const hamstring = makeTapered(1.22, 0.26, 0.82, 0.16, 2.54, limbMuscleMat, 'skin', 0.51, 0.36, upperPart);
    hamstring.position.set(0, -1.66, 0.88);
    hip.add(hamstring);

    // Bloody knee stump cap (shown when lowerLeg severed while upperLeg intact!)
    const kneeStump = makeStump(1.64, 0.32, 1.7);
    kneeStump.position.set(0, -3.35, 0);
    hip.add(kneeStump);

    // Knee pivot -> Athletic tapered calf & shin (lowerLeg)
    const knee = new THREE.Group();
    knee.position.set(0, -3.4, 0);
    hip.add(knee);

    const lowerLegSocket = new THREE.Object3D();
    lowerLegSocket.position.set(0, -1.52, 0);
    knee.add(lowerLegSocket);

    const cBone = makeBox(0.54, 3.08, 0.54, boneMat, 'bone', 0.64, 0.18, lowerPart);
    cBone.position.set(0, -1.52, 0);
    knee.add(cBone);

    const cMuscle = makeBox(1.22, 3.24, 1.32, muscleMat, 'muscle', 0.68, 0.18, lowerPart);
    cMuscle.position.set(0, -1.52, 0);
    knee.add(cMuscle);

    const cSkin = makeTapered(1.48, 1.58, 1.08, 1.16, 3.28, limbMuscleMat, 'skin', 0.72, 0.18, lowerPart);
    cSkin.position.set(0, -1.52, 0);
    knee.add(cSkin);

    const kneeCap = makeTapered(0.96, 0.32, 0.72, 0.2, 0.72, skinHighlightMat, 'skin', 0.72, 0.27, lowerPart);
    kneeCap.position.set(0, -0.14, -0.78);
    knee.add(kneeCap);

    const shinCrest = makeTapered(0.24, 0.16, 0.14, 0.12, 2.38, skinHighlightMat, 'skin', 0.73, 0.17, lowerPart);
    shinCrest.position.set(0, -1.68, -0.74);
    knee.add(shinCrest);

    const calfBulge = makeTapered(1.26, 0.38, 0.76, 0.18, 1.98, limbMuscleMat, 'skin', 0.73, 0.2, lowerPart);
    calfBulge.position.set(0, -1.1, 0.74);
    knee.add(calfBulge);

    // Bloody ankle stump cap (shown when foot severed while lowerLeg intact!)
    const ankleStump = makeStump(1.32, 0.28, 1.4);
    ankleStump.position.set(0, -3.14, 0);
    knee.add(ankleStump);

    // Sloped wedge foot matching kneeling pose in image 4 + 4 separated sculpted toes!
    const fBone = makeBox(1.04, 0.5, 1.88, boneMat, 'bone', 0.88, 0.03, footPart);
    fBone.position.set(0, -3.42, -0.34);
    knee.add(fBone);

    const fMuscle = makeBox(1.34, 0.64, 2.18, muscleMat, 'muscle', 0.92, 0.03, footPart);
    fMuscle.position.set(0, -3.42, -0.36);
    knee.add(fMuscle);

    const fSkin = makeTapered(
      1.18, 1.46, 1.56, 2.48, 0.82,
      limbMuscleMat, 'skin', 0.96, 0.03, footPart,
      0.16, -0.32
    );
    fSkin.position.set(0, -3.4, -0.2);
    knee.add(fSkin);

    for (let t = 0; t < 4; t++) {
      const tx = -0.54 + t * 0.36;
      const toe = makeTapered(0.24, 0.34, 0.28, 0.52, 0.44, skinHighlightMat, 'skin', 0.97, 0.02, footPart);
      toe.position.set(tx, -3.58, -1.62);
      knee.add(toe);
    }

    const footSocket = new THREE.Object3D();
    footSocket.position.set(0, -3.72, -0.4);
    knee.add(footSocket);

    return { hip, knee, upperLegSocket, lowerLegSocket, footSocket, kneeStump, ankleStump };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const partSockets: Record<TitanPartKey, THREE.Object3D> = {
    head: headSocket,
    upperTorso: chestSocket,
    lowerTorso: lowerTorsoSocket,
    leftUpperArm: leftArm.upperArmSocket,
    leftLowerArm: leftArm.lowerArmSocket,
    leftHand: leftArm.handSocket,
    rightUpperArm: rightArm.upperArmSocket,
    rightLowerArm: rightArm.lowerArmSocket,
    rightHand: rightArm.handSocket,
    leftUpperLeg: leftLeg.upperLegSocket,
    leftLowerLeg: leftLeg.lowerLegSocket,
    leftFoot: leftLeg.footSocket,
    rightUpperLeg: rightLeg.upperLegSocket,
    rightLowerLeg: rightLeg.lowerLegSocket,
    rightFoot: rightLeg.footSocket,
  };

  let walkPhase = 0;
  let lastFootSign = 0;
  // Persistent smoothed joint rotations for fluid transitions (grab <-> combat <-> block <-> idle)
  let smBodyY = 0;
  let smBodyZ = 0;
  let smBodyRotX = 0;
  let smBodyRotZ = 0;
  let smTorsoX = -0.08;
  let smTorsoY = 0;
  let smLShX = 0.08;
  let smLShZ = -0.1;
  let smLElbX = 0.22;
  let smRShX = 0.08;
  let smRShZ = 0.1;
  let smRElbX = 0.22;
  let smLHipX = 0.03;
  let smRHipX = -0.03;
  let smLHipZ = 0;
  let smRHipZ = 0;
  let smLKneeX = -0.08;
  let smRKneeX = -0.08;
  let smHeadX = 0.06;
  let smHeadY = 0;
  let smHeadZ = 0;
  let smJawX = -0.04;
  let smHairBackX = -0.06;
  let smPoseInitialized = false;

  const isPartHidden = (part: TitanPartKey, p: TitanPoseParams): boolean => {
    if (
      p.exploded &&
      (part === 'lowerTorso' ||
        part === 'leftUpperLeg' ||
        part === 'leftLowerLeg' ||
        part === 'leftFoot' ||
        part === 'rightUpperLeg' ||
        part === 'rightLowerLeg' ||
        part === 'rightFoot')
    ) {
      return true;
    }
    const states = p.titanPartStates;
    if (!states) return false;
    if (part === 'leftLowerArm' && states.leftUpperArm === 'severed') return true;
    if (part === 'leftHand' && (states.leftUpperArm === 'severed' || states.leftLowerArm === 'severed')) return true;
    if (part === 'rightLowerArm' && states.rightUpperArm === 'severed') return true;
    if (part === 'rightHand' && (states.rightUpperArm === 'severed' || states.rightLowerArm === 'severed')) return true;
    if (part === 'leftLowerLeg' && (states.lowerTorso === 'severed' || states.leftUpperLeg === 'severed')) return true;
    if (part === 'leftFoot' && (states.lowerTorso === 'severed' || states.leftUpperLeg === 'severed' || states.leftLowerLeg === 'severed')) return true;
    if (part === 'rightLowerLeg' && (states.lowerTorso === 'severed' || states.rightUpperLeg === 'severed')) return true;
    if (part === 'rightFoot' && (states.lowerTorso === 'severed' || states.rightUpperLeg === 'severed' || states.rightLowerLeg === 'severed')) return true;
    if ((part === 'leftUpperLeg' || part === 'rightUpperLeg') && states.lowerTorso === 'severed') return true;
    return states[part] === 'severed';
  };

  let wasCrystalFrozen = false;

  const updatePose = (p: TitanPoseParams): { footstepSide: 'left' | 'right' | null } => {
    const f = THREE.MathUtils.clamp(p.formationProgress, 0, 1);
    const d1 = THREE.MathUtils.clamp(p.decomposeProgress, 0, 1);
    const d2 = THREE.MathUtils.clamp(p.boneDecayProgress, 0, 1);
    const states = p.titanPartStates;
    const regens = p.titanRegenProgress;

    // Pre-compute cascaded bone detachment during Stage 2 skeleton collapse so NO lower bone ever floats!
    const bonePartDetached: Partial<Record<TitanPartKey, boolean>> = {};
    if (d2 > 0.001) {
      for (let i = 0; i < layers.length; i++) {
        const e = layers[i];
        if (e.layer !== 'bone' || isPartHidden(e.part, p)) continue;
        const seed01 = Math.sin(e.fallSeed * 3.17) * 0.5 + 0.5;
        const natAt = (1 - e.heightNorm) * 0.28 + seed01 * 0.14;
        if (e.detached || d2 >= natAt) {
          bonePartDetached[e.part] = true;
        }
      }
      if (bonePartDetached.upperTorso) {
        bonePartDetached.head = true;
        bonePartDetached.leftUpperArm = true;
        bonePartDetached.rightUpperArm = true;
      }
      if (bonePartDetached.lowerTorso) {
        bonePartDetached.leftUpperLeg = true;
        bonePartDetached.rightUpperLeg = true;
      }
      if (bonePartDetached.leftUpperArm) bonePartDetached.leftLowerArm = true;
      if (bonePartDetached.leftLowerArm) bonePartDetached.leftHand = true;
      if (bonePartDetached.rightUpperArm) bonePartDetached.rightLowerArm = true;
      if (bonePartDetached.rightLowerArm) bonePartDetached.rightHand = true;
      if (bonePartDetached.leftUpperLeg) bonePartDetached.leftLowerLeg = true;
      if (bonePartDetached.leftLowerLeg) bonePartDetached.leftFoot = true;
      if (bonePartDetached.rightUpperLeg) bonePartDetached.rightLowerLeg = true;
      if (bonePartDetached.rightLowerLeg) bonePartDetached.rightFoot = true;
    }

    const dtPhys = Math.min(0.05, Math.max(0.001, p.dt));
    for (let i = 0; i < layers.length; i++) {
      const item = layers[i];
      if (!item.baseCaptured) {
        item.baseCaptured = true;
        item.basePos.copy(item.obj.position);
        item.baseRot.copy(item.obj.rotation);
      }
      const dist = item.distFromChest;
      const part = item.part;

      if (isPartHidden(part, p)) {
        item.obj.visible = false;
        continue;
      }

      let s = 0;
      if (item.layer === 'bone') {
        const formStart = dist * 0.36;
        const formEnd = formStart + 0.24;
        s = easeOutCubic(smoothRange(f, formStart, formEnd));
      } else if (item.layer === 'muscle') {
        const formStart = 0.16 + dist * 0.36;
        const formEnd = formStart + 0.26;
        s = easeOutCubic(smoothRange(f, formStart, formEnd));
      } else {
        const formStart = 0.42 + dist * 0.34;
        const formEnd = formStart + 0.24;
        s = easeOutCubic(smoothRange(f, formStart, formEnd));
      }

      // Per-part 30-second regeneration: wait until parent BONE reaches the distal tip (0.44), then sprout outward from the stump!
      const pState = states?.[part];
      let partRegenSkinDone = true;
      let regenLen = 1;
      let regenRad = 1;
      let isRegenLimb = false;
      const lowerTorsoBlocked =
        states?.lowerTorso === 'regenerating' && (regens?.lowerTorso ?? 0) < 0.44;
      const parentBlocked =
        (part === 'leftLowerArm' &&
          states?.leftUpperArm === 'regenerating' &&
          (regens?.leftUpperArm ?? 0) < 0.44) ||
        (part === 'leftHand' &&
          ((states?.leftUpperArm === 'regenerating' && (regens?.leftUpperArm ?? 0) < 0.44) ||
            (states?.leftLowerArm === 'regenerating' && (regens?.leftLowerArm ?? 0) < 0.44))) ||
        (part === 'rightLowerArm' &&
          states?.rightUpperArm === 'regenerating' &&
          (regens?.rightUpperArm ?? 0) < 0.44) ||
        (part === 'rightHand' &&
          ((states?.rightUpperArm === 'regenerating' && (regens?.rightUpperArm ?? 0) < 0.44) ||
            (states?.rightLowerArm === 'regenerating' && (regens?.rightLowerArm ?? 0) < 0.44))) ||
        ((part === 'leftUpperLeg' || part === 'rightUpperLeg') && lowerTorsoBlocked) ||
        (part === 'leftLowerLeg' &&
          (lowerTorsoBlocked ||
            (states?.leftUpperLeg === 'regenerating' && (regens?.leftUpperLeg ?? 0) < 0.44))) ||
        (part === 'leftFoot' &&
          (lowerTorsoBlocked ||
            (states?.leftUpperLeg === 'regenerating' && (regens?.leftUpperLeg ?? 0) < 0.44) ||
            (states?.leftLowerLeg === 'regenerating' && (regens?.leftLowerLeg ?? 0) < 0.44))) ||
        (part === 'rightLowerLeg' &&
          (lowerTorsoBlocked ||
            (states?.rightUpperLeg === 'regenerating' && (regens?.rightUpperLeg ?? 0) < 0.44))) ||
        (part === 'rightFoot' &&
          (lowerTorsoBlocked ||
            (states?.rightUpperLeg === 'regenerating' && (regens?.rightUpperLeg ?? 0) < 0.44) ||
            (states?.rightLowerLeg === 'regenerating' && (regens?.rightLowerLeg ?? 0) < 0.44)));
      if (parentBlocked) {
        item.obj.visible = false;
        continue;
      }
      if (pState === 'regenerating') {
        const rp = THREE.MathUtils.clamp(regens?.[part] ?? 0, 0, 1);
        partRegenSkinDone = rp >= 0.98;
        isRegenLimb = true;
        if (item.layer === 'bone') {
          regenLen = easeOutCubic(smoothRange(rp, 0.0, 0.42));
          regenRad = regenLen <= 0.02 ? 0 : Math.max(0.45, Math.min(1, regenLen * 1.3));
        } else if (item.layer === 'muscle') {
          regenLen = easeOutCubic(smoothRange(rp, 0.28, 0.72));
          regenRad = regenLen <= 0.02 ? 0 : THREE.MathUtils.lerp(0.42, 1, regenLen);
        } else {
          regenLen = easeOutCubic(smoothRange(rp, 0.58, 1.0));
          regenRad = regenLen <= 0.02 ? 0 : THREE.MathUtils.lerp(0.55, 1, regenLen);
        }
        s *= regenLen;
      }

      const skinFull = d1 <= 0.001 && f >= 0.99 && partRegenSkinDone;
      if (skinFull && item.layer !== 'skin') {
        item.obj.visible = false;
        continue;
      }

      if (d1 > 0) {
        const heightLag = (1 - item.heightNorm) * 0.38;
        if (item.layer === 'skin') {
          const melt = smoothRange(d1, heightLag, heightLag + 0.32);
          s *= 1 - melt;
        } else if (item.layer === 'muscle') {
          const melt = smoothRange(d1, heightLag + 0.22, heightLag + 0.54);
          s *= 1 - melt;
        }
      }

      // Stage 2: bare skeleton bones detach, tumble under gravity & hit the ground like Armored Titan!
      if (d2 > 0.001 && item.layer === 'bone') {
        const seed01 = Math.sin(item.fallSeed * 3.17) * 0.5 + 0.5;
        const detachAt = (1 - item.heightNorm) * 0.28 + seed01 * 0.14;
        if (d2 >= detachAt || bonePartDetached[part]) {
          if (!item.detached) {
            root.updateMatrixWorld(true);
            item.detached = true;
            item.settled = false;
            item.detachTime = d2;
            item.obj.getWorldPosition(item.physPos);
            item.obj.getWorldQuaternion(item.physQuat);
            item.physVel.set(
              Math.sin(item.fallSeed * 2.31) * (2.6 + seed01 * 3.6),
              0.4 + seed01 * 2.2,
              Math.cos(item.fallSeed * 1.97) * (2.6 + seed01 * 3.6)
            );
            item.physRotVel.set(
              Math.sin(item.fallSeed * 1.7) * 3.6,
              Math.cos(item.fallSeed * 2.9) * 3.0,
              Math.sin(item.fallSeed * 3.4) * 3.6
            );
          }
          if (!item.settled) {
            item.physVel.y -= 38.0 * dtPhys;
            item.physPos.addScaledVector(item.physVel, dtPhys);
            const rLen = item.physRotVel.length();
            if (rLen > 0.001) {
              _tRotAxis.copy(item.physRotVel).multiplyScalar(1 / rLen);
              _tDeltaQ.setFromAxisAngle(_tRotAxis, rLen * dtPhys);
              item.physQuat.premultiply(_tDeltaQ).normalize();
            }
            const floorY = 0.72;
            if (item.physPos.y <= floorY) {
              item.physPos.y = floorY;
              if (Math.abs(item.physVel.y) > 4.2) {
                item.physVel.y *= -0.26;
                item.physVel.x *= 0.52;
                item.physVel.z *= 0.52;
                item.physRotVel.multiplyScalar(0.45);
              } else {
                item.physVel.set(0, 0, 0);
                item.physRotVel.set(0, 0, 0);
                item.settled = true;
              }
            }
          }
          const par = item.obj.parent;
          if (par) {
            _tWPos.copy(item.physPos);
            par.worldToLocal(_tWPos);
            item.obj.position.copy(_tWPos);
            par.getWorldQuaternion(_tParentQ);
            _tWQuat.copy(_tParentQ).invert().multiply(item.physQuat);
            item.obj.quaternion.copy(_tWQuat);
          }
          const dStart = item.detachTime >= 0 ? item.detachTime : detachAt;
          const shrink = smoothRange(d2, dStart + 0.16, Math.min(1, dStart + 0.62));
          s *= 1 - shrink;
        }
      } else if (item.detached) {
        item.detached = false;
        item.settled = false;
        item.detachTime = -1;
        item.obj.position.copy(item.basePos);
        item.obj.rotation.copy(item.baseRot);
      }

      if (s <= 0.02) {
        item.obj.visible = false;
      } else {
        item.obj.visible = true;
        if (isRegenLimb && !item.detached) {
          // Grow strictly OUTWARD from the proximal joint/stump end (NEVER floating from the middle!)
          const isFoot = part === 'leftFoot' || part === 'rightFoot';
          const isHand = part === 'leftHand' || part === 'rightHand';
          const isUpperArm = part === 'leftUpperArm' || part === 'rightUpperArm';
          const isLowerArm = part === 'leftLowerArm' || part === 'rightLowerArm';
          const isUpperLeg = part === 'leftUpperLeg' || part === 'rightUpperLeg';
          const isLowerLeg = part === 'leftLowerLeg' || part === 'rightLowerLeg';
          const isLowerTorso = part === 'lowerTorso';
          const isHead = part === 'head';
          if (isUpperArm || isLowerArm || isUpperLeg || isLowerLeg || isHand || isLowerTorso || isHead) {
            const anchorY = isHand ? -2.5 : isLowerTorso ? 0.56 : 0;
            item.obj.position.set(
              item.basePos.x,
              anchorY + (item.basePos.y - anchorY) * regenLen,
              item.basePos.z
            );
            item.obj.scale.set(
              item.baseScale.x * regenRad,
              item.baseScale.y * regenLen,
              item.baseScale.z * regenRad
            );
          } else if (isFoot) {
            // Foot grows outward forward (-Z) from the ankle stump (-3.14, +0.25)!
            const anchorY = -3.14;
            const anchorZ = 0.25;
            item.obj.position.set(
              item.basePos.x,
              anchorY + (item.basePos.y - anchorY) * regenLen,
              anchorZ + (item.basePos.z - anchorZ) * regenLen
            );
            item.obj.scale.set(
              item.baseScale.x * regenRad,
              item.baseScale.y * regenRad,
              item.baseScale.z * regenLen
            );
          } else {
            item.obj.position.copy(item.basePos);
            item.obj.scale.set(
              item.baseScale.x * s,
              item.baseScale.y * s,
              item.baseScale.z * s
            );
          }
        } else {
          if (!item.detached) {
            item.obj.position.copy(item.basePos);
          }
          item.obj.scale.set(
            item.baseScale.x * s,
            item.baseScale.y * s,
            item.baseScale.z * s
          );
        }
      }
    }

    // Dynamic bone ash darkening during final skeleton collapse
    if (d2 > 0.01) {
      boneMat.color.setRGB(
        THREE.MathUtils.lerp(0.92, 0.40, d2),
        THREE.MathUtils.lerp(0.89, 0.37, d2),
        THREE.MathUtils.lerp(0.83, 0.33, d2)
      );
    } else {
      boneMat.color.setRGB(0.92, 0.89, 0.83);
    }

    // Hide head cleanly when First Person Titan camera is active
    headGroup.visible = !p.hideHead;

    // Bloody stump caps across all 15 split parts!
    const isGoneOrEarly = (part: TitanPartKey) =>
      p.exploded &&
      (part === 'lowerTorso' ||
        part === 'leftUpperLeg' ||
        part === 'leftLowerLeg' ||
        part === 'rightUpperLeg' ||
        part === 'rightLowerLeg')
        ? true
        : states?.[part] === 'severed' ||
          (states?.[part] === 'regenerating' && (regens?.[part] ?? 0) < 0.72);
    const hideStumpsDecomp = d1 > 0.35;

    leftShoulderStump.visible = !hideStumpsDecomp && isGoneOrEarly('leftUpperArm');
    rightShoulderStump.visible = !hideStumpsDecomp && isGoneOrEarly('rightUpperArm');
    leftArm.elbowStump.visible =
      !hideStumpsDecomp && !isGoneOrEarly('leftUpperArm') && isGoneOrEarly('leftLowerArm');
    rightArm.elbowStump.visible =
      !hideStumpsDecomp && !isGoneOrEarly('rightUpperArm') && isGoneOrEarly('rightLowerArm');
    leftArm.wristStump.visible =
      !hideStumpsDecomp &&
      !isGoneOrEarly('leftUpperArm') &&
      !isGoneOrEarly('leftLowerArm') &&
      isGoneOrEarly('leftHand');
    rightArm.wristStump.visible =
      !hideStumpsDecomp &&
      !isGoneOrEarly('rightUpperArm') &&
      !isGoneOrEarly('rightLowerArm') &&
      isGoneOrEarly('rightHand');

    waistSeverStump.visible = !hideStumpsDecomp && (Boolean(p.exploded) || isGoneOrEarly('lowerTorso'));
    waistSpineStump.visible = !hideStumpsDecomp && (Boolean(p.exploded) || isGoneOrEarly('lowerTorso'));

    leftHipStump.visible =
      !hideStumpsDecomp && !p.exploded && !isGoneOrEarly('lowerTorso') && isGoneOrEarly('leftUpperLeg');
    rightHipStump.visible =
      !hideStumpsDecomp && !p.exploded && !isGoneOrEarly('lowerTorso') && isGoneOrEarly('rightUpperLeg');
    leftLeg.kneeStump.visible =
      !hideStumpsDecomp &&
      !p.exploded &&
      !isGoneOrEarly('lowerTorso') &&
      !isGoneOrEarly('leftUpperLeg') &&
      isGoneOrEarly('leftLowerLeg');
    rightLeg.kneeStump.visible =
      !hideStumpsDecomp &&
      !p.exploded &&
      !isGoneOrEarly('lowerTorso') &&
      !isGoneOrEarly('rightUpperLeg') &&
      isGoneOrEarly('rightLowerLeg');
    leftLeg.ankleStump.visible =
      !hideStumpsDecomp &&
      !p.exploded &&
      !isGoneOrEarly('lowerTorso') &&
      !isGoneOrEarly('leftUpperLeg') &&
      !isGoneOrEarly('leftLowerLeg') &&
      isGoneOrEarly('leftFoot');
    rightLeg.ankleStump.visible =
      !hideStumpsDecomp &&
      !p.exploded &&
      !isGoneOrEarly('lowerTorso') &&
      !isGoneOrEarly('rightUpperLeg') &&
      !isGoneOrEarly('rightLowerLeg') &&
      isGoneOrEarly('rightFoot');

    // Narrow razor-cut vertical flesh slit on smooth back (NO boxy chamber!) + iconic anime Inside cocoon!
    const cut = THREE.MathUtils.clamp(p.napeCutAmount, 0, 1);
    const inView = Boolean(p.insideView);
    const pulse = 1 + Math.sin(p.time * 3.4) * 0.04;

    if (inView) {
      // Hide exterior Titan shell meshes so the camera frames ONLY the fiery anime tendon cocoon + shifter's face!
      for (let i = 0; i < layers.length; i++) layers[i].obj.visible = false;
      headGroup.visible = false;
      napeSlitGroup.visible = false;
      insideCocoon.visible = true;
      cocoonRimLight.intensity = 18.0 * pulse;
      cocoonFaceKey.intensity = 12.0;
      for (let i = 0; i < cocoonTendons.length; i++) {
        cocoonTendons[i].scale.y = pulse;
      }
      slitGlowLight.intensity = 0;
    } else {
      insideCocoon.visible = false;
      cocoonRimLight.intensity = 0;
      cocoonFaceKey.intensity = 0;

      const showSlit = cut > 0.02 && d1 < 0.45;
      napeSlitGroup.visible = showSlit;
      if (showSlit) {
        const open = easeOutCubic(cut);
        // Subtle narrow vertical slice (only ~0.76 local wide!) parting cleanly along the center spine
        slitLipL.position.x = -0.14 - open * 0.34;
        slitLipR.position.x = 0.14 + open * 0.34;
        slitBacking.scale.x = 0.45 + open * 0.55;
        slitGlowLight.intensity = 5.5 * open;
        // Hide only the tiny center spine furrow underneath the slit so the raw red slice sits crisp
        spineFurrow.visible = false;
      } else {
        slitGlowLight.intensity = 0;
      }
    }

    const breathe = Math.sin(p.time * 2.1);
    const kneel = THREE.MathUtils.clamp(p.kneelAmount, 0, 1);
    const roar = THREE.MathUtils.clamp(p.roarAmount, 0, 1);
    const buckle = THREE.MathUtils.clamp(p.legBuckle ?? 0, 0, 1);
    const trip = THREE.MathUtils.clamp(p.tripping ?? 0, 0, 1);
    const exploded = Boolean(p.exploded);
    const crawling = Boolean(p.crawling) && !exploded;
    const limping = Boolean(p.limping) && !crawling && !exploded;
    const limpSide = p.limpSide ?? 0;
    const freeFall = Boolean(p.freeFall) && !exploded;
    const freeFallDive = THREE.MathUtils.clamp(p.freeFallDive ?? 0, 0, 1);
    const airborne = Boolean(p.airborne) && !exploded;
    const moving = p.grounded && p.speed > 1.2 && kneel < 0.1 && trip < 0.1 && buckle < 0.1 && !exploded;
    const sprintBlend = moving ? THREE.MathUtils.clamp((p.speed - 20) / 14, 0, 1) : 0;
    let footstepSide: 'left' | 'right' | null = null;

    if (moving) {
      const rate = crawling
        ? THREE.MathUtils.clamp(p.speed * 0.36, 1.8, 5.2)
        : limping
          ? THREE.MathUtils.clamp(p.speed * 0.28, 2.2, 4.6)
          : THREE.MathUtils.clamp(p.speed * 0.225, 2.0, 7.6);
      walkPhase += p.dt * rate;
      if (!crawling) {
        const cosP = Math.cos(walkPhase);
        if (lastFootSign !== 0) {
          if (cosP < 0 && lastFootSign >= 0) footstepSide = 'left';
          else if (cosP >= 0 && lastFootSign < 0) footstepSide = 'right';
        }
        lastFootSign = cosP >= 0 ? 1 : -1;
      } else {
        lastFootSign = 0;
      }
    } else {
      lastFootSign = 0;
    }

    const walkAmp = moving ? THREE.MathUtils.clamp(p.speed / 15, 0.3, 1.0) : 0;
    const sw = Math.sin(walkPhase) * walkAmp;

    const standHold = Boolean(p.standHold);
    // Kneel & bow forward while skin/muscle dissolve; bones physically detach & collapse separately in d2 (no rigid board flop!)
    const slump = standHold ? 0 : d1 > 0 ? smoothRange(d1, 0.1, 0.85) : 0;
    const fall = 0;

    if (exploded) {
      const flatY = THREE.MathUtils.lerp(-7.15, -7.32, fall);
      body.position.y = flatY * SCALE;
      body.rotation.x = THREE.MathUtils.lerp(-1.32, -1.52, fall);
      body.rotation.z = 0.08;

      upperBody.rotation.x = THREE.MathUtils.lerp(-0.14, 0.0, fall);
      upperBody.rotation.y = 0;
      headGroup.rotation.x = THREE.MathUtils.lerp(-0.22, 0.06, fall);
      headGroup.rotation.y = 0.38;
      jawPivot.rotation.x = -0.14;

      leftArm.shoulder.rotation.set(0.32, 0, -0.78);
      rightArm.shoulder.rotation.set(0.24, 0, 0.85);
      leftArm.elbow.rotation.x = 0.35;
      rightArm.elbow.rotation.x = 0.28;
      hairBackGroup.rotation.x = -0.05;

      for (let i = 0; i < upperLids.length; i++) {
        upperLids[i].position.y = 1.29;
        lowerLids[i].position.y = 1.24;
      }
      return { footstepSide: null };
    }

    const combatMode = p.combatMode ?? 'grab';
    const blocking = Boolean(p.blocking) && combatMode === 'combat';
    const attackAction = p.attackAction ?? 'none';
    const ap = THREE.MathUtils.clamp(p.attackProgress ?? 0, 0, 1);
    const holdingSide = p.holdingSide ?? 'none';
    const holdGripActive = Boolean(p.holdGripActive) && holdingSide !== 'none';

    // Heavy punch curve: 0..0.34 pull arm FAR back (coil), 0.34..0.52 explosive punch, 0.52..1.0 recover!
    const punchWind =
      ap < 0.34
        ? easeOutCubic(ap / 0.34)
        : ap < 0.44
          ? 1 - (ap - 0.34) / 0.1
          : 0;
    const punchSnap =
      ap < 0.34
        ? 0
        : ap < 0.52
          ? easeOutCubic((ap - 0.34) / 0.18)
          : Math.max(0, 1 - easeOutCubic((ap - 0.52) / 0.48));

    // Heavy kick curve: 0..0.32 chamber back, 0.32..0.50 explosive heavy kick, 0.50..1.0 recover!
    const kickWind =
      ap < 0.32
        ? easeOutCubic(ap / 0.32)
        : ap < 0.42
          ? 1 - (ap - 0.32) / 0.1
          : 0;
    const kickSnap =
      ap < 0.32
        ? 0
        : ap < 0.5
          ? easeOutCubic((ap - 0.32) / 0.18)
          : Math.max(0, 1 - easeOutCubic((ap - 0.5) / 0.5));

    // Grab crouch & reach curve (Q = grabL, E = grabR): 0..0.44 bend & reach down, 0.44..0.64 grasp hold, 0.64..1.0 lift & stand!
    const isGrabAction = attackAction === 'grabL' || attackAction === 'grabR' || attackAction === 'grab';
    const grabReach = isGrabAction
      ? ap < 0.44
        ? easeOutCubic(ap / 0.44)
        : ap < 0.64
          ? 1.0
          : Math.max(0, 1 - easeOutCubic((ap - 0.64) / 0.36))
      : 0;
    const grabLift =
      isGrabAction && ap >= 0.62
        ? Math.sin(THREE.MathUtils.clamp((ap - 0.62) / 0.38, 0, 1) * Math.PI)
        : 0;

    // Throw curve: 0..0.38 wind back, 0.38..0.58 whip forward, 0.58..1.0 follow-through
    const throwWind =
      attackAction === 'throwL' || attackAction === 'throwR'
        ? ap < 0.38
          ? easeOutCubic(ap / 0.38)
          : ap < 0.48
            ? 1 - (ap - 0.38) / 0.1
            : 0
        : 0;
    const throwWhip =
      attackAction === 'throwL' || attackAction === 'throwR'
        ? ap < 0.38
          ? 0
          : ap < 0.58
            ? easeOutCubic((ap - 0.38) / 0.2)
            : Math.max(0, 1 - easeOutCubic((ap - 0.58) / 0.42))
        : 0;

    // Eat/swallow curve: 0..0.40 bring hand to mouth & open jaw wide, 0.40..0.68 crunch, 0.68..1.0 swallow
    const eatLift =
      attackAction === 'eatL' || attackAction === 'eatR'
        ? ap < 0.4
          ? easeOutCubic(ap / 0.4)
          : ap < 0.72
            ? 1.0
            : Math.max(0, 1 - easeOutCubic((ap - 0.72) / 0.28))
        : 0;
    const eatChomp =
      attackAction === 'eatL' || attackAction === 'eatR'
        ? ap < 0.38
          ? easeOutCubic(ap / 0.38)
          : ap < 0.52
            ? 1 - (ap - 0.38) / 0.14
            : ap < 0.68
              ? Math.sin(((ap - 0.52) / 0.16) * Math.PI) * 0.45
              : 0
        : 0;

    // Progressive limb-loss crawling targets are applied right before damping below so entering crawl AND standing back up are buttery smooth!
    let crawlTargets: ReturnType<typeof computeCrawlTargets> | null = null;
    if (crawling) {
      const hasUpperL = states?.leftUpperArm !== 'severed';
      const hasUpperR = states?.rightUpperArm !== 'severed';
      const hasLowerL = hasUpperL && states?.leftLowerArm !== 'severed';
      const hasLowerR = hasUpperR && states?.rightLowerArm !== 'severed';
      const armLState: CrawlArmState = p.crawlArmStateL ?? (!hasUpperL ? 'none' : hasLowerL ? 'full' : 'stump');
      const armRState: CrawlArmState = p.crawlArmStateR ?? (!hasUpperR ? 'none' : hasLowerR ? 'full' : 'stump');
      const heightStage: CrawlHeightStage = p.crawlHeightStage ?? 'knees';
      crawlTargets = computeCrawlTargets({
        heightStage,
        armL: armLState,
        armR: armRState,
        moving,
        phase: walkPhase,
        time: p.time,
        breathe,
        punchL: attackAction === 'punchL' ? punchSnap : 0,
        punchR: attackAction === 'punchR' ? punchSnap : 0,
        rigType: 'attack',
        crawlMode: p.crawlMode,
      });
    }

    const limpDrop = limping ? Math.max(0, Math.sin(walkPhase + (limpSide < 0 ? Math.PI : 0))) * 0.65 * walkAmp : 0;
    const walkBob = moving
      ? Math.abs(Math.sin(walkPhase)) * (0.36 + sprintBlend * 0.22) * walkAmp - limpDrop
      : breathe * 0.09;
    const kPhaseA = smoothRange(kneel, 0.0, 0.48);
    const kPhaseB = smoothRange(kneel, 0.45, 1.0);
    let baseBodyY = walkBob;
    if (kneel > 0.001) {
      // Drop smoothly straight onto both knees (shins flat behind, knees dead flush on y=0 — NO belly-flop jump!)
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, -3.38, easeOutCubic(kPhaseA));
    }
    if (grabReach > 0 && kneel < 0.1) {
      // Deep athletic bend-down crouch toward the player on the ground!
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, -4.15, grabReach);
    }
    if (buckle > 0) {
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, -2.6, easeOutCubic(buckle));
    }
    if (trip > 0) {
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, 0.95, easeOutCubic(trip));
    }
    const isBullRush = attackAction === 'bullRush';
    const isTackleMount = attackAction === 'tackleMount';
    const isShovedOff = attackAction === 'shovedOff';
    const isPinnedDown = attackAction === 'pinnedDown';
    const isShoveOff = attackAction === 'shoveOff';
    const activeBlock =
      kneel < 0.1 && roar < 0.1 && !airborne && !freeFall && buckle < 0.1 && trip < 0.1 && fall < 0.05 &&
      Boolean(p.blocking) && (p.combatMode ?? 'grab') === 'combat';
    if (isTackleMount) {
      baseBodyY = -2.05;
    } else if (isShovedOff) {
      baseBodyY = THREE.MathUtils.lerp(-0.4, 1.35, Math.sin(ap * Math.PI));
    } else if (isPinnedDown || isShoveOff) {
      baseBodyY = isShoveOff && ap > 0.72
        ? THREE.MathUtils.lerp(1.05, 0.35, easeOutCubic((ap - 0.72) / 0.28))
        : 1.05;
    } else if (activeBlock) {
      baseBodyY -= 0.42;
    }
    const targetBodyY = THREE.MathUtils.lerp(baseBodyY, 0.34, fall) * SCALE;

    const tripRotX = -trip * 1.48;
    const fallRotX = -fall * 1.52;
    const diveRotX = freeFall ? -freeFallDive * 0.42 : 0;
    const specialRotX = isBullRush
      ? -0.52
      : isTackleMount
        ? -0.46
        : isShovedOff
          ? 0.52 * Math.sin(ap * Math.PI)
          : isPinnedDown
            ? 1.52 // flat on BACK facing UP toward attacker!
            : isShoveOff
              ? ap > 0.72
                ? THREE.MathUtils.lerp(1.52, 0.65, easeOutCubic((ap - 0.72) / 0.28))
                : 1.52
              : 0;
    // Stay upright at pelvis on knees (leaning back happens naturally at upper torso + slumped neck!)
    const kneelRotX = kneel > 0.001 ? 0.04 * kPhaseB : 0;
    const targetBodyRotX = fall > 0 ? fallRotX : trip > 0 ? tripRotX : specialRotX !== 0 ? specialRotX : kneel > 0.001 ? kneelRotX : diveRotX;
    const targetBodyRotZ =
      fall * 0.05 +
      (limping ? Math.sin(walkPhase) * 0.16 * walkAmp + limpSide * 0.08 * walkAmp : 0);

    const isBullRushCharge = attackAction === 'bullRush';
    const stride = isBullRushCharge ? 0.88 : 0.56 + sprintBlend * 0.22;
    const kneeFlex = isBullRushCharge ? 1.08 : (0.58 + sprintBlend * 0.42) * walkAmp;
    let lHipX = moving || isBullRushCharge ? sw * stride : 0.03;
    let rHipX = moving || isBullRushCharge ? -sw * stride : -0.03;
    let lKneeX = moving || isBullRushCharge ? -Math.max(0, Math.cos(walkPhase)) * kneeFlex : -0.08;
    let rKneeX = moving || isBullRushCharge ? -Math.max(0, -Math.cos(walkPhase)) * kneeFlex : -0.08;

    if (grabReach > 0 && kneel < 0.1 && !airborne) {
      // Asymmetric one-knee deep crouch matching the reaching side!
      if (attackAction === 'grabR') {
        lHipX = THREE.MathUtils.lerp(lHipX, 1.18, grabReach);
        lKneeX = THREE.MathUtils.lerp(lKneeX, -1.92, grabReach);
        rHipX = THREE.MathUtils.lerp(rHipX, 0.52, grabReach);
        rKneeX = THREE.MathUtils.lerp(rKneeX, -1.42, grabReach);
      } else {
        rHipX = THREE.MathUtils.lerp(rHipX, 1.18, grabReach);
        rKneeX = THREE.MathUtils.lerp(rKneeX, -1.92, grabReach);
        lHipX = THREE.MathUtils.lerp(lHipX, 0.52, grabReach);
        lKneeX = THREE.MathUtils.lerp(lKneeX, -1.42, grabReach);
      }
    }

    if (airborne && !freeFall) {
      const rise = THREE.MathUtils.clamp(p.verticalVel / 18, -1, 1);
      lHipX = 0.42 + rise * 0.22;
      rHipX = -0.22 - rise * 0.1;
      lKneeX = -0.78;
      rKneeX = -0.42;
    } else if (freeFall) {
      lHipX = -0.18 + freeFallDive * 0.28;
      rHipX = 0.12 + freeFallDive * 0.24;
      lKneeX = -0.35;
      rKneeX = -0.28;
    }

    if (limping) {
      if (limpSide < 0) {
        lHipX *= 0.35;
        lKneeX = -0.22;
      } else {
        rHipX *= 0.35;
        rKneeX = -0.22;
      }
    }

    // Heavy Combat Kicks (Q = left leg, E = right leg): chamber wind-up -> explosive snap kick!
    const isKickL = attackAction === 'kickL';
    const isKickR = attackAction === 'kickR';
    if (isKickL) {
      if (kickWind > 0) {
        lHipX = THREE.MathUtils.lerp(lHipX, -0.58, kickWind);
        lKneeX = THREE.MathUtils.lerp(lKneeX, -1.25, kickWind);
        rHipX = THREE.MathUtils.lerp(rHipX, 0.12, kickWind);
      }
      if (kickSnap > 0) {
        lHipX = THREE.MathUtils.lerp(lHipX, 1.62, kickSnap);
        lKneeX = THREE.MathUtils.lerp(lKneeX, -0.02, kickSnap);
        rHipX = THREE.MathUtils.lerp(rHipX, -0.32, kickSnap);
      }
    } else if (isKickR) {
      if (kickWind > 0) {
        rHipX = THREE.MathUtils.lerp(rHipX, -0.58, kickWind);
        rKneeX = THREE.MathUtils.lerp(rKneeX, -1.25, kickWind);
        lHipX = THREE.MathUtils.lerp(lHipX, 0.12, kickWind);
      }
      if (kickSnap > 0) {
        rHipX = THREE.MathUtils.lerp(rHipX, 1.62, kickSnap);
        rKneeX = THREE.MathUtils.lerp(rKneeX, -0.02, kickSnap);
        lHipX = THREE.MathUtils.lerp(lHipX, -0.32, kickSnap);
      }
    }

    if (isTackleMount) {
      lHipX = 1.18;
      rHipX = 1.18;
      lKneeX = -1.95;
      rKneeX = -1.95;
    } else if (isShovedOff) {
      // Defensive tucked knees flying backward while facing enemy!
      const recoil = Math.sin(ap * Math.PI);
      lHipX = THREE.MathUtils.lerp(0.18, 0.72, recoil);
      rHipX = THREE.MathUtils.lerp(0.12, 0.48, recoil);
      lKneeX = THREE.MathUtils.lerp(-0.22, -1.12, recoil);
      rKneeX = THREE.MathUtils.lerp(-0.18, -0.84, recoil);
    } else if (isPinnedDown) {
      // Active writhing & bent knees resisting underneath!
      const squirm = Math.sin(p.time * 9.5) * 0.12;
      const slamJolt = Math.exp(-Math.pow((ap - 0.8) / 0.08, 2));
      lHipX = 0.48 + squirm - slamJolt * 0.25;
      rHipX = 0.56 - squirm - slamJolt * 0.25;
      lKneeX = -0.92 + slamJolt * 0.45;
      rKneeX = -1.04 + slamJolt * 0.45;
    } else if (isShoveOff) {
      // Planted bent-knee drive bracing to bench-press attacker straight UP!
      const drive = ap < 0.28 ? easeOutCubic(ap / 0.28) : ap < 0.68 ? 1.0 : Math.max(0, 1 - (ap - 0.68) / 0.32);
      lHipX = THREE.MathUtils.lerp(0.45, 0.96, drive);
      rHipX = THREE.MathUtils.lerp(0.45, 0.96, drive);
      lKneeX = THREE.MathUtils.lerp(-0.82, -1.82, drive);
      rKneeX = THREE.MathUtils.lerp(-0.82, -1.82, drive);
    } else if (activeBlock) {
      // Firm crouched defensive blocking base
      lHipX = 0.26;
      rHipX = 0.22;
      lKneeX = -0.52;
      rKneeX = -0.46;
    }

    const lHipBuckle = buckle > 0 ? THREE.MathUtils.lerp(lHipX, 1.38, buckle) : lHipX;
    const rHipBuckle = buckle > 0 ? THREE.MathUtils.lerp(rHipX, 1.38, buckle) : rHipX;
    const lKneeBuckle = buckle > 0 ? THREE.MathUtils.lerp(lKneeX, -2.55, buckle) : lKneeX;
    const rKneeBuckle = buckle > 0 ? THREE.MathUtils.lerp(rKneeX, -2.55, buckle) : rKneeX;

    // Kneeling pose: knees slightly forward of hips, shins flat backward along y=0 (0.42 - 1.99 = -1.57 rad!)
    const kHip = THREE.MathUtils.lerp(lHipBuckle, 0.42, easeOutCubic(kPhaseA));
    const kHipR = THREE.MathUtils.lerp(rHipBuckle, 0.42, easeOutCubic(kPhaseA));
    const kKnee = THREE.MathUtils.lerp(lKneeBuckle, -1.99, easeOutCubic(kPhaseA));
    const kKneeR = THREE.MathUtils.lerp(rKneeBuckle, -1.99, easeOutCubic(kPhaseA));
    const targetLHipX = THREE.MathUtils.lerp(kHip, 0.04, fall);
    const targetRHipX = THREE.MathUtils.lerp(kHipR, 0.04, fall);
    const targetLHipZ = freeFall ? -0.22 : buckle * -0.28 - kPhaseA * 0.1;
    const targetRHipZ = freeFall ? 0.22 : buckle * 0.28 + kPhaseA * 0.1;
    const targetLKneeX = THREE.MathUtils.lerp(kKnee, -0.08, fall);
    const targetRKneeX = THREE.MathUtils.lerp(kKneeR, -0.08, fall);

    const activeStance =
      kneel < 0.1 && roar < 0.1 && !airborne && !freeFall && buckle < 0.1 && trip < 0.1 && fall < 0.05;
    const isPunchAction = attackAction === 'punchR' || attackAction === 'punchL';
    // Dedicated explosive 4-phase heavy cross-punch timeline (tight coil -> piston whip -> impact hold -> crisp reset)
    const pCoil = isPunchAction
      ? ap < 0.28
        ? easeOutCubic(ap / 0.28)
        : ap < 0.34
          ? 1 - (ap - 0.28) / 0.06
          : 0
      : 0;
    const pDrive = isPunchAction
      ? ap < 0.28
        ? 0
        : ap < 0.44
          ? easeOutCubic((ap - 0.28) / 0.16)
          : ap < 0.66
            ? 1.0
            : Math.max(0, 1 - easeOutCubic((ap - 0.66) / 0.34))
      : 0;

    const kickLean = (isKickL || isKickR) ? kickSnap * 0.36 - kickWind * 0.14 : 0;
    const punchTwist =
      attackAction === 'punchR'
        ? -pCoil * 0.85 + pDrive * 0.92
        : attackAction === 'punchL'
          ? pCoil * 0.85 - pDrive * 0.92
          : 0;
    const punchTorsoLean = isPunchAction ? pCoil * 0.14 - pDrive * 0.36 : 0;
    const throwTwist =
      attackAction === 'throwR'
        ? -throwWind * 0.56 + throwWhip * 0.64
        : attackAction === 'throwL'
          ? throwWind * 0.56 - throwWhip * 0.64
          : 0;
    const grabTwist =
      attackAction === 'grabL'
        ? -grabReach * 0.32
        : attackAction === 'grabR'
          ? grabReach * 0.32
          : 0;
    const grabLean = -grabReach * 0.82;

    // Victim hit-reaction pulses synced directly to Attack Titan's tackleMount timeline (punch1 @ 0.18, punch2 @ 0.45, slam @ 0.78)
    const pinHit1 = isPinnedDown ? Math.exp(-Math.pow((ap - 0.2) / 0.065, 2)) : 0;
    const pinHit2 = isPinnedDown ? Math.exp(-Math.pow((ap - 0.47) / 0.065, 2)) : 0;
    const pinSlam = isPinnedDown ? Math.exp(-Math.pow((ap - 0.8) / 0.085, 2)) : 0;
    const shoveDrive = isShoveOff
      ? ap < 0.28
        ? 0
        : ap < 0.54
          ? easeOutCubic((ap - 0.28) / 0.26)
          : Math.max(0, 1 - easeOutCubic((ap - 0.54) / 0.46))
      : 0;
    const shoveCoil = isShoveOff ? (ap < 0.28 ? easeOutCubic(ap / 0.28) : 0) : 0;

    const baseTorsoX = THREE.MathUtils.lerp(
      -0.06 -
        walkAmp * 0.1 -
        sprintBlend * 0.14 +
        roar * 0.28 +
        kickLean +
        grabLean +
        punchTorsoLean -
        (isBullRush ? 0.24 : 0) -
        (isShoveOff ? shoveDrive * 0.44 - shoveCoil * 0.08 : 0) -
        (activeStance && blocking ? 0.24 : activeStance && combatMode === 'combat' && !isPunchAction ? 0.1 : 0) +
        (attackAction === 'throwR' || attackAction === 'throwL' ? throwWind * 0.14 - throwWhip * 0.26 : 0) +
        (eatLift > 0 ? eatLift * 0.14 : 0) +
        (freeFall ? 0.18 - freeFallDive * 0.25 : 0) +
        (airborne && !freeFall ? -0.14 : 0),
      0.34,
      kneel
    );
    const buckledTorsoX = buckle > 0 ? THREE.MathUtils.lerp(baseTorsoX, -0.45, buckle) : baseTorsoX;
    // Lean BACK while kneeling & dissolving (never flop face-down into the dirt!)
    const slumpedTorsoX = THREE.MathUtils.lerp(buckledTorsoX, 0.52, slump);
    const targetTorsoX = THREE.MathUtils.lerp(slumpedTorsoX, -0.05, Math.max(fall, trip));
    const targetTorsoY =
      punchTwist +
      throwTwist +
      grabTwist +
      (isPinnedDown ? pinHit1 * 0.22 - pinHit2 * 0.22 + Math.sin(p.time * 7.5) * 0.05 : 0) +
      (isKickL ? kickWind * 0.16 - kickSnap * 0.34 : 0) +
      (isKickR ? kickSnap * 0.34 - kickWind * 0.16 : 0) +
      (moving ? -sw * (0.14 + sprintBlend * 0.06) : 0);

    // ── NATURAL RELAXED GRAB STANCE (arms hanging lowered naturally at sides!) ──
    const armSwing = 0.46 + sprintBlend * 0.32;
    let lShoulderX = 0.06 - sw * armSwing + roar * 0.34;
    let rShoulderX = 0.06 + sw * armSwing + roar * 0.34;
    let lShoulderZ = -0.11 - roar * 0.32;
    let rShoulderZ = 0.11 + roar * 0.32;
    let lElbowX = 0.22 + Math.max(0, -sw) * (0.3 + sprintBlend * 0.34) + sprintBlend * 0.24 + roar * 0.16;
    let rElbowX = 0.22 + Math.max(0, sw) * (0.3 + sprintBlend * 0.34) + sprintBlend * 0.24 + roar * 0.16;

    // Combat guard NEVER interferes while executing a punch or kick!
    const useCombatGuard = activeStance && combatMode === 'combat' && !isPunchAction && !isKickL && !isKickR;
    if (activeStance && blocking) {
      // Bold X-guard blocking high in front of head/face with braced tension tremor (COMBAT mode only!)
      const bTrem = Math.sin(p.time * 5.2) * 0.025;
      lShoulderX = 1.98 + bTrem;
      rShoulderX = 1.98 - bTrem;
      lShoulderZ = 0.44;
      rShoulderZ = -0.44;
      lElbowX = 1.54;
      rElbowX = 1.54;
    } else if (useCombatGuard) {
      // Classic Eren Attack Titan kickboxing guard — fists raised beside chin/head!
      const bob = Math.sin(p.time * 4.2) * 0.04;
      lShoulderX = 1.28 + bob - sw * 0.16;
      rShoulderX = 1.38 - bob + sw * 0.16;
      lShoulderZ = -0.24;
      rShoulderZ = 0.24;
      lElbowX = 1.88;
      rElbowX = 1.78;
    }
    // Note: in `grab` mode, natural relaxed arms lowered at sides are kept as-is!

    // Carry held player clearly in the clenched hand (even while standing-exiting or kneeling!)
    if (holdingSide === 'left') {
      lShoulderX = 0.94 - sw * 0.08;
      lShoulderZ = -0.24;
      lElbowX = 1.05;
    } else if (holdingSide === 'right') {
      rShoulderX = 0.94 + sw * 0.08;
      rShoulderZ = 0.24;
      rElbowX = 1.05;
    }

    // Explosive heavy straight-cross punch overrides (tight coil, forward piston drive, counter-pull guard!)
    if (attackAction === 'punchR') {
      const driveT = ap < 0.28 ? 0 : ap < 0.44 ? easeOutCubic((ap - 0.28) / 0.16) : 1;
      const recT = ap < 0.66 ? 0 : easeOutCubic((ap - 0.66) / 0.34);
      const atkShX =
        ap < 0.28
          ? THREE.MathUtils.lerp(1.25, -0.58, pCoil)
          : ap < 0.44
            ? THREE.MathUtils.lerp(-0.58, 1.66, driveT)
            : ap < 0.66
              ? 1.66
              : THREE.MathUtils.lerp(1.66, 1.25, recT);
      const atkShZ =
        ap < 0.28
          ? THREE.MathUtils.lerp(0.24, 0.72, pCoil)
          : ap < 0.44
            ? THREE.MathUtils.lerp(0.72, -0.18, driveT)
            : ap < 0.66
              ? -0.18
              : THREE.MathUtils.lerp(-0.18, 0.24, recT);
      const atkElbX =
        ap < 0.28
          ? THREE.MathUtils.lerp(1.72, 1.85, pCoil)
          : ap < 0.44
            ? THREE.MathUtils.lerp(1.85, 0.04, driveT)
            : ap < 0.66
              ? 0.04
              : THREE.MathUtils.lerp(0.04, 1.72, recT);
      rShoulderX = atkShX;
      rShoulderZ = atkShZ;
      rElbowX = atkElbX;
      // Opposite lead arm extends forward on wind-up, then whips hard back into ribs for torque!
      lShoulderX =
        ap < 0.28
          ? THREE.MathUtils.lerp(1.28, 1.48, pCoil)
          : ap < 0.44
            ? THREE.MathUtils.lerp(1.48, 0.12, driveT)
            : ap < 0.66
              ? 0.12
              : THREE.MathUtils.lerp(0.12, 1.28, recT);
      lShoulderZ = -0.22 - pDrive * 0.22;
      lElbowX = THREE.MathUtils.lerp(1.45, 2.02, pDrive);
    } else if (attackAction === 'punchL') {
      const driveT = ap < 0.28 ? 0 : ap < 0.44 ? easeOutCubic((ap - 0.28) / 0.16) : 1;
      const recT = ap < 0.66 ? 0 : easeOutCubic((ap - 0.66) / 0.34);
      const atkShX =
        ap < 0.28
          ? THREE.MathUtils.lerp(1.25, -0.58, pCoil)
          : ap < 0.44
            ? THREE.MathUtils.lerp(-0.58, 1.66, driveT)
            : ap < 0.66
              ? 1.66
              : THREE.MathUtils.lerp(1.66, 1.25, recT);
      const atkShZ =
        ap < 0.28
          ? THREE.MathUtils.lerp(-0.24, -0.72, pCoil)
          : ap < 0.44
            ? THREE.MathUtils.lerp(-0.72, 0.18, driveT)
            : ap < 0.66
              ? 0.18
              : THREE.MathUtils.lerp(0.18, -0.24, recT);
      const atkElbX =
        ap < 0.28
          ? THREE.MathUtils.lerp(1.72, 1.85, pCoil)
          : ap < 0.44
            ? THREE.MathUtils.lerp(1.85, 0.04, driveT)
            : ap < 0.66
              ? 0.04
              : THREE.MathUtils.lerp(0.04, 1.72, recT);
      lShoulderX = atkShX;
      lShoulderZ = atkShZ;
      lElbowX = atkElbX;
      // Opposite lead arm extends forward on wind-up, then whips hard back into ribs for torque!
      rShoulderX =
        ap < 0.28
          ? THREE.MathUtils.lerp(1.28, 1.48, pCoil)
          : ap < 0.44
            ? THREE.MathUtils.lerp(1.48, 0.12, driveT)
            : ap < 0.66
              ? 0.12
              : THREE.MathUtils.lerp(0.12, 1.28, recT);
      rShoulderZ = 0.22 + pDrive * 0.22;
      rElbowX = THREE.MathUtils.lerp(1.45, 2.02, pDrive);
    } else if (attackAction === 'grabL') {
      // Crouch deeply & angle LEFT arm straight DOWN toward ground, then scoop & lift cleanly!
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 0.92, grabReach) + grabLift * 0.36;
      lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, -0.14, grabReach);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.1, grabReach) + grabLift * 0.85;
      // Opposite arm sweeps behind for realistic heavy balance
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, -0.46, grabReach);
      rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, 0.42, grabReach);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.72, grabReach);
    } else if (attackAction === 'grabR') {
      // Crouch deeply & angle RIGHT arm straight DOWN toward ground, then scoop & lift cleanly!
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 0.92, grabReach) + grabLift * 0.36;
      rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, 0.14, grabReach);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.1, grabReach) + grabLift * 0.85;
      // Opposite arm sweeps behind for realistic heavy balance
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, -0.46, grabReach);
      lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, -0.42, grabReach);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.72, grabReach);
    } else if (attackAction === 'grab') {
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 1.02, grabReach);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 1.02, grabReach);
      lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, -0.28 + grabReach * 0.16, grabReach);
      rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, 0.28 - grabReach * 0.16, grabReach);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.32, grabReach);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.32, grabReach);
    } else if (attackAction === 'throwL') {
      if (throwWind > 0) {
        lShoulderX = THREE.MathUtils.lerp(lShoulderX, 0.45, throwWind);
        lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, -1.1, throwWind);
        lElbowX = THREE.MathUtils.lerp(lElbowX, 0.9, throwWind);
      }
      if (throwWhip > 0) {
        lShoulderX = THREE.MathUtils.lerp(lShoulderX, 1.85, throwWhip);
        lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, 0.12, throwWhip);
        lElbowX = THREE.MathUtils.lerp(lElbowX, 0.08, throwWhip);
      }
    } else if (attackAction === 'throwR') {
      if (throwWind > 0) {
        rShoulderX = THREE.MathUtils.lerp(rShoulderX, 0.45, throwWind);
        rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, 1.1, throwWind);
        rElbowX = THREE.MathUtils.lerp(rElbowX, 0.9, throwWind);
      }
      if (throwWhip > 0) {
        rShoulderX = THREE.MathUtils.lerp(rShoulderX, 1.85, throwWhip);
        rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, -0.12, throwWhip);
        rElbowX = THREE.MathUtils.lerp(rElbowX, 0.08, throwWhip);
      }
    } else if (attackAction === 'eatL') {
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 1.98, eatLift);
      lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, 0.62, eatLift);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 1.88, eatLift);
    } else if (attackAction === 'eatR') {
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 1.98, eatLift);
      rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, -0.62, eatLift);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 1.88, eatLift);
    } else if (isKickL || isKickR) {
      const k = Math.max(kickSnap, kickWind * 0.65);
      lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, -0.78, k);
      rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, 0.78, k);
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 0.55, k);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 0.55, k);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.85, k);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.85, k);
    } else if (isBullRush) {
      // Dynamic charging sprint: aggressive pumping arms hunched forward ready to tackle!
      lShoulderX = 1.05 - sw * 0.86;
      rShoulderX = 1.05 + sw * 0.86;
      lShoulderZ = -0.34;
      rShoulderZ = 0.34;
      lElbowX = 1.24 + Math.max(0, -sw) * 0.46;
      rElbowX = 1.24 + Math.max(0, sw) * 0.46;
    } else if (isTackleMount) {
      // Mounted astride victim:
      // 0.00..0.30 -> RIGHT heavy punch down
      // 0.30..0.60 -> LEFT heavy punch down
      // 0.60..1.00 -> Massive double-fist overhead SLAMDOWN onto victim's face!
      if (ap < 0.3) {
        const u = ap / 0.3;
        const hit = u < 0.45 ? easeOutCubic(u / 0.45) : 1 - easeOutCubic((u - 0.45) / 0.55);
        rShoulderX = THREE.MathUtils.lerp(0.85, 2.35, hit < 0.5 ? hit * 2 : 0) + (u >= 0.45 ? 0.6 * (1 - hit) : 0);
        if (u >= 0.38 && u < 0.68) {
          rShoulderX = 1.38;
          rElbowX = 0.12;
        } else {
          rShoulderX = 2.4;
          rElbowX = 1.45;
        }
        lShoulderX = 0.52;
        lElbowX = 1.1;
      } else if (ap < 0.6) {
        const u = (ap - 0.3) / 0.3;
        if (u >= 0.38 && u < 0.68) {
          lShoulderX = 1.38;
          lElbowX = 0.12;
        } else {
          lShoulderX = 2.4;
          lElbowX = 1.45;
        }
        rShoulderX = 0.52;
        rElbowX = 1.1;
      } else {
        const u = (ap - 0.6) / 0.4;
        if (u < 0.45) {
          const raise = easeOutCubic(u / 0.45);
          lShoulderX = THREE.MathUtils.lerp(0.9, 2.85, raise);
          rShoulderX = THREE.MathUtils.lerp(0.9, 2.85, raise);
          lElbowX = 0.55;
          rElbowX = 0.55;
        } else {
          const slam = easeOutCubic(Math.min(1, (u - 0.45) / 0.25));
          lShoulderX = THREE.MathUtils.lerp(2.85, 1.12, slam);
          rShoulderX = THREE.MathUtils.lerp(2.85, 1.12, slam);
          lElbowX = THREE.MathUtils.lerp(0.55, 0.1, slam);
          rElbowX = THREE.MathUtils.lerp(0.55, 0.1, slam);
        }
        lShoulderZ = -0.18;
        rShoulderZ = 0.18;
      }
      lHipX = 1.15;
      rHipX = 1.15;
      lKneeX = -1.95;
      rKneeX = -1.95;
    } else if (isShovedOff) {
      // Defensive forearms raised in front of chest while pushed backward facing enemy!
      const recoil = Math.sin(ap * Math.PI);
      lShoulderX = THREE.MathUtils.lerp(1.15, 1.56, recoil);
      rShoulderX = THREE.MathUtils.lerp(1.15, 1.56, recoil);
      lShoulderZ = THREE.MathUtils.lerp(-0.32, -0.58, recoil);
      rShoulderZ = THREE.MathUtils.lerp(0.32, 0.58, recoil);
      lElbowX = THREE.MathUtils.lerp(0.75, 1.05, recoil);
      rElbowX = THREE.MathUtils.lerp(0.75, 1.05, recoil);
    } else if (isPinnedDown) {
      // Actively shielding face & snapping arms wide on punches/slamdown while writhing!
      const wiggle = Math.sin(p.time * 10.5) * 0.08;
      const blastOpen = Math.max(pinHit1 * 0.85, pinHit2 * 0.85, pinSlam * 1.15);
      lShoulderX = THREE.MathUtils.lerp(1.68 + wiggle, 1.18, pinHit2 * 0.65 + pinSlam * 0.85);
      rShoulderX = THREE.MathUtils.lerp(1.68 - wiggle, 1.18, pinHit1 * 0.65 + pinSlam * 0.85);
      lShoulderZ = THREE.MathUtils.lerp(0.28, -0.92, blastOpen);
      rShoulderZ = THREE.MathUtils.lerp(-0.28, 0.92, blastOpen);
      lElbowX = THREE.MathUtils.lerp(1.62, 0.42, blastOpen);
      rElbowX = THREE.MathUtils.lerp(1.62, 0.42, blastOpen);
    } else if (isShoveOff) {
      // True bench-press shove straight UP (+Y) toward attacker! (bodyRotX=+1.52 -> shoulderX=+1.65 points straight UP!)
      if (ap < 0.28) {
        // Coil hands tight against chest preparing explosive push
        lShoulderX = THREE.MathUtils.lerp(1.52, 1.12, shoveCoil);
        rShoulderX = THREE.MathUtils.lerp(1.52, 1.12, shoveCoil);
        lElbowX = THREE.MathUtils.lerp(1.4, 2.12, shoveCoil);
        rElbowX = THREE.MathUtils.lerp(1.4, 2.12, shoveCoil);
        lShoulderZ = -0.22;
        rShoulderZ = 0.22;
      } else {
        // Drive both palms explosively STRAIGHT UP locking elbows out!
        lShoulderX = THREE.MathUtils.lerp(1.12, 1.72, shoveDrive);
        rShoulderX = THREE.MathUtils.lerp(1.12, 1.72, shoveDrive);
        lElbowX = THREE.MathUtils.lerp(2.12, 0.04, shoveDrive);
        rElbowX = THREE.MathUtils.lerp(2.12, 0.04, shoveDrive);
        lShoulderZ = -0.14;
        rShoulderZ = 0.14;
      }
    }

    if (airborne && !freeFall) {
      lShoulderX = 0.55;
      rShoulderX = 0.32;
      lShoulderZ = -0.45;
      rShoulderZ = 0.45;
      lElbowX = 0.55;
      rElbowX = 0.62;
    } else if (freeFall) {
      lShoulderX = 0.22 - freeFallDive * 0.2;
      rShoulderX = 0.22 - freeFallDive * 0.2;
      lShoulderZ = -1.24 - Math.sin(p.time * 10.0) * 0.05;
      rShoulderZ = 1.24 + Math.sin(p.time * 10.0) * 0.05;
      lElbowX = 0.24;
      rElbowX = 0.24;
    }

    // Keep the holding arm raised & clenched even when Titan kneels/exits!
    const holdL = holdGripActive && holdingSide === 'left';
    const holdR = holdGripActive && holdingSide === 'right';
    const lSX = holdL
      ? 0.92
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lShoulderX, -0.26, kneel), -0.44, slump);
    const rSX = holdR
      ? 0.92
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rShoulderX, -0.26, kneel), -0.44, slump);
    const targetLShX = THREE.MathUtils.lerp(lSX, 0.16, holdL ? 0 : fall);
    const targetRShX = THREE.MathUtils.lerp(rSX, 0.16, holdR ? 0 : fall);
    const targetLShZ = holdL
      ? -0.26
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lShoulderZ, -0.22, kneel), -0.44, fall);
    const targetRShZ = holdR
      ? 0.26
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rShoulderZ, 0.22, kneel), 0.44, fall);
    const targetLElbX = holdL
      ? 1.05
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lElbowX, 0.28, kneel), 0.14, fall);
    const targetRElbX = holdR
      ? 1.05
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rElbowX, 0.28, kneel), 0.14, fall);

    const baseHeadX = THREE.MathUtils.lerp(
      0.08 +
        walkAmp * 0.06 +
        sprintBlend * 0.1 +
        roar * 0.36 +
        grabReach * 0.48 +
        eatLift * 0.22 +
        (activeStance && blocking ? -0.18 : 0) +
        (isPinnedDown ? pinSlam * 0.34 : 0) +
        (isShoveOff ? -shoveDrive * 0.28 : 0) +
        (isShovedOff ? 0.18 * Math.sin(ap * Math.PI) : 0) +
        (freeFall ? -0.25 * freeFallDive : 0),
      -0.62,
      kneel
    );
    const slumpedHeadX = THREE.MathUtils.lerp(baseHeadX, -0.82, slump);
    const targetHeadX = THREE.MathUtils.lerp(slumpedHeadX, 0.04, fall);
    const targetHeadY =
      (isPinnedDown ? pinHit1 * 0.72 - pinHit2 * 0.72 + Math.sin(p.time * 8.5) * 0.08 : Math.sin(p.time * 0.9) * 0.04 * (1 - kneel)) -
      punchTwist * 0.55 -
      throwTwist * 0.45 -
      kneel * 0.18 +
      fall * 0.42;
    const targetJawX = THREE.MathUtils.lerp(
      -0.04 -
        roar * 0.58 -
        (isPinnedDown ? Math.max(pinHit1, pinHit2, pinSlam) * 0.55 : 0) -
        (isShoveOff ? shoveDrive * 0.52 : 0) -
        (isShovedOff ? 0.22 * Math.sin(ap * Math.PI) : 0) -
        Math.max(punchSnap, kickSnap) * 0.28 -
        eatChomp * 0.85 -
        (freeFall ? 0.18 : 0),
      -0.02,
      kneel
    );
    const targetHairBackX =
      -0.06 -
      walkAmp * 0.16 -
      sprintBlend * 0.18 -
      roar * 0.22 -
      (freeFall ? 0.28 : 0) -
      Math.sin(p.time * 2.4) * 0.03;

    // Apply progressive limb-loss crawl pose targets before smoothing so dropping down & standing up are silky smooth!
    const effBodyY = crawlTargets ? crawlTargets.bodyY * SCALE : targetBodyY;
    const effBodyZ = crawlTargets ? crawlTargets.bodyZ * SCALE : 0;
    const effBodyRotX = crawlTargets ? crawlTargets.bodyRotX : targetBodyRotX;
    const effBodyRotZ = crawlTargets ? crawlTargets.bodyRotZ : targetBodyRotZ;
    const effTorsoX = crawlTargets ? crawlTargets.torsoX : targetTorsoX;
    const effTorsoY = crawlTargets ? crawlTargets.torsoY : targetTorsoY;
    const effLShX = crawlTargets ? crawlTargets.lShX : targetLShX;
    const effLShZ = crawlTargets ? crawlTargets.lShZ : targetLShZ;
    const effLElbX = crawlTargets ? crawlTargets.lElbX : targetLElbX;
    const effRShX = crawlTargets ? crawlTargets.rShX : targetRShX;
    const effRShZ = crawlTargets ? crawlTargets.rShZ : targetRShZ;
    const effRElbX = crawlTargets ? crawlTargets.rElbX : targetRElbX;
    const effLHipX = crawlTargets ? crawlTargets.lHipX : targetLHipX;
    const effRHipX = crawlTargets ? crawlTargets.rHipX : targetRHipX;
    const effLKneeX = crawlTargets ? crawlTargets.lKneeX : targetLKneeX;
    const effRKneeX = crawlTargets ? crawlTargets.rKneeX : targetRKneeX;
    const effHeadX = crawlTargets ? crawlTargets.headX : targetHeadX;
    const effHeadY = crawlTargets ? crawlTargets.headY : targetHeadY;
    const effHeadZ = crawlTargets ? crawlTargets.headZ : kneel * 0.16;
    const effJawX = crawlTargets ? crawlTargets.jawX - roar * 0.42 : targetJawX;

    // ── SILKY SMOOTH POSE INTERPOLATION (slower push-up when rising from crawl -> standing!) ──
    const isAttacking = attackAction !== 'none';
    const wasDown = smBodyRotX < -0.22 || smBodyY < -1.8 * SCALE;
    const risingFromCrawl = !crawling && kneel < 0.05 && wasDown;
    const stanceDamp = risingFromCrawl ? 3.2 : crawling ? 5.6 : isAttacking ? 18 : blocking ? 14 : 7.5;
    const legDamp = risingFromCrawl ? 3.4 : crawling ? 5.6 : isAttacking ? 16 : 9.5;
    const dtSafe = Math.max(0.001, p.dt);
    if (!smPoseInitialized) {
      smPoseInitialized = true;
      smBodyY = effBodyY;
      smBodyZ = effBodyZ;
      smBodyRotX = effBodyRotX;
      smBodyRotZ = effBodyRotZ;
      smTorsoX = effTorsoX;
      smTorsoY = effTorsoY;
      smLShX = effLShX;
      smLShZ = effLShZ;
      smLElbX = effLElbX;
      smRShX = effRShX;
      smRShZ = effRShZ;
      smRElbX = effRElbX;
      smLHipX = effLHipX;
      smRHipX = effRHipX;
      smLHipZ = targetLHipZ;
      smRHipZ = targetRHipZ;
      smLKneeX = effLKneeX;
      smRKneeX = effRKneeX;
      smHeadX = effHeadX;
      smHeadY = effHeadY;
      smHeadZ = effHeadZ;
      smJawX = effJawX;
      smHairBackX = targetHairBackX;
    } else {
      smBodyY = THREE.MathUtils.damp(smBodyY, effBodyY, legDamp, dtSafe);
      smBodyZ = THREE.MathUtils.damp(smBodyZ, effBodyZ, legDamp, dtSafe);
      smBodyRotX = THREE.MathUtils.damp(smBodyRotX, effBodyRotX, stanceDamp, dtSafe);
      smBodyRotZ = THREE.MathUtils.damp(smBodyRotZ, effBodyRotZ, stanceDamp, dtSafe);
      smTorsoX = THREE.MathUtils.damp(smTorsoX, effTorsoX, stanceDamp, dtSafe);
      smTorsoY = THREE.MathUtils.damp(smTorsoY, effTorsoY, stanceDamp, dtSafe);
      smLShX = THREE.MathUtils.damp(smLShX, effLShX, stanceDamp, dtSafe);
      smLShZ = THREE.MathUtils.damp(smLShZ, effLShZ, stanceDamp, dtSafe);
      smLElbX = THREE.MathUtils.damp(smLElbX, effLElbX, stanceDamp, dtSafe);
      smRShX = THREE.MathUtils.damp(smRShX, effRShX, stanceDamp, dtSafe);
      smRShZ = THREE.MathUtils.damp(smRShZ, effRShZ, stanceDamp, dtSafe);
      smRElbX = THREE.MathUtils.damp(smRElbX, effRElbX, stanceDamp, dtSafe);
      smLHipX = THREE.MathUtils.damp(smLHipX, effLHipX, legDamp, dtSafe);
      smRHipX = THREE.MathUtils.damp(smRHipX, effRHipX, legDamp, dtSafe);
      smLHipZ = THREE.MathUtils.damp(smLHipZ, targetLHipZ, legDamp, dtSafe);
      smRHipZ = THREE.MathUtils.damp(smRHipZ, targetRHipZ, legDamp, dtSafe);
      smLKneeX = THREE.MathUtils.damp(smLKneeX, effLKneeX, legDamp, dtSafe);
      smRKneeX = THREE.MathUtils.damp(smRKneeX, effRKneeX, legDamp, dtSafe);
      smHeadX = THREE.MathUtils.damp(smHeadX, effHeadX, stanceDamp, dtSafe);
      smHeadY = THREE.MathUtils.damp(smHeadY, effHeadY, stanceDamp, dtSafe);
      smHeadZ = THREE.MathUtils.damp(smHeadZ, effHeadZ, stanceDamp, dtSafe);
      smJawX = THREE.MathUtils.damp(smJawX, effJawX, 16, dtSafe);
      smHairBackX = THREE.MathUtils.damp(smHairBackX, targetHairBackX, 10, dtSafe);
    }

    body.position.y = smBodyY;
    body.position.z = smBodyZ;
    body.rotation.x = smBodyRotX;
    body.rotation.z = smBodyRotZ;
    leftLeg.hip.rotation.x = smLHipX;
    rightLeg.hip.rotation.x = smRHipX;
    leftLeg.hip.rotation.z = smLHipZ;
    rightLeg.hip.rotation.z = smRHipZ;
    leftLeg.knee.rotation.x = smLKneeX;
    rightLeg.knee.rotation.x = smRKneeX;
    upperBody.rotation.x = smTorsoX;
    upperBody.rotation.y = smTorsoY;
    leftArm.shoulder.rotation.x = smLShX;
    rightArm.shoulder.rotation.x = smRShX;
    leftArm.shoulder.rotation.z = smLShZ;
    headGroup.rotation.z = smHeadZ;
    rightArm.shoulder.rotation.z = smRShZ;
    leftArm.elbow.rotation.x = smLElbX;
    rightArm.elbow.rotation.x = smRElbX;
    headGroup.rotation.x = smHeadX;
    headGroup.rotation.y = smHeadY;
    jawPivot.rotation.x = smJawX;
    hairBackGroup.rotation.x = smHairBackX;

    const faceDamagedNow = Boolean(p.faceDamaged) && !inView && d1 < 0.35;
    jawPivot.visible = !faceDamagedNow && !isGoneOrEarly('head');
    ruinedFaceGroup.visible = faceDamagedNow && !isGoneOrEarly('head');
    if (faceDamagedNow) {
      ruinedTonguePivot.rotation.x = 0.08 + Math.sin(p.time * 5.2) * 0.1;
      ruinedTonguePivot.rotation.z = Math.sin(p.time * 3.7) * 0.09;
    }
    const showEyesNow = !faceDamagedNow && !isGoneOrEarly('head');
    for (let i = 0; i < eyeScleras.length; i++) {
      eyeScleras[i].visible = showEyesNow;
      eyeIrises[i].visible = showEyesNow;
      eyePupils[i].visible = showEyesNow;
    }

    const lidClose = faceDamagedNow ? 0 : p.eyesOpenOverride ? 0 : p.eyesClosedOverride ? 1 : kneel;
    for (let i = 0; i < upperLids.length; i++) {
      upperLids[i].visible = !faceDamagedNow;
      lowerLids[i].visible = !faceDamagedNow;
      upperLids[i].position.y = THREE.MathUtils.lerp(1.4, 1.29, lidClose);
      lowerLids[i].position.y = THREE.MathUtils.lerp(1.15, 1.24, lidClose);
    }

    // ── Combat Hardening (T): smooth progressive diamond plating (fists -> forearms upward -> nape!) ──
    const hProg = THREE.MathUtils.clamp(p.hardeningProgress ?? (p.hardened ? 1 : 0), 0, 1);
    const showHard = hProg > 0.01 && !inView && d1 < 0.45;
    const handGrow = easeOutCubic(smoothRange(hProg, 0.06, 0.44));
    const forearmGrow = easeOutCubic(smoothRange(hProg, 0.34, 0.82));
    const napeGrow = easeOutCubic(smoothRange(hProg, 0.56, 1.0));

    const lHandOk = !isGoneOrEarly('leftUpperArm') && !isGoneOrEarly('leftLowerArm') && !isGoneOrEarly('leftHand');
    const lForeOk = !isGoneOrEarly('leftUpperArm') && !isGoneOrEarly('leftLowerArm');
    const rHandOk = !isGoneOrEarly('rightUpperArm') && !isGoneOrEarly('rightLowerArm') && !isGoneOrEarly('rightHand');
    const rForeOk = !isGoneOrEarly('rightUpperArm') && !isGoneOrEarly('rightLowerArm');

    leftArm.handHardGroup.visible = showHard && handGrow > 0.02 && lHandOk;
    if (leftArm.handHardGroup.visible) {
      leftArm.handHardGroup.scale.set(
        THREE.MathUtils.lerp(0.65, 1.0, handGrow),
        THREE.MathUtils.lerp(0.15, 1.0, handGrow),
        THREE.MathUtils.lerp(0.65, 1.0, handGrow)
      );
    }
    leftArm.forearmHardGroup.visible = showHard && forearmGrow > 0.02 && lForeOk;
    if (leftArm.forearmHardGroup.visible) {
      // Scale Y strictly from wrist (y = -2.52) upward to elbow!
      leftArm.forearmHardGroup.scale.set(
        THREE.MathUtils.lerp(0.84, 1.0, Math.min(1, forearmGrow * 1.4)),
        Math.max(0.02, forearmGrow),
        THREE.MathUtils.lerp(0.84, 1.0, Math.min(1, forearmGrow * 1.4))
      );
    }

    rightArm.handHardGroup.visible = showHard && handGrow > 0.02 && rHandOk;
    if (rightArm.handHardGroup.visible) {
      rightArm.handHardGroup.scale.set(
        THREE.MathUtils.lerp(0.65, 1.0, handGrow),
        THREE.MathUtils.lerp(0.15, 1.0, handGrow),
        THREE.MathUtils.lerp(0.65, 1.0, handGrow)
      );
    }
    rightArm.forearmHardGroup.visible = showHard && forearmGrow > 0.02 && rForeOk;
    if (rightArm.forearmHardGroup.visible) {
      rightArm.forearmHardGroup.scale.set(
        THREE.MathUtils.lerp(0.84, 1.0, Math.min(1, forearmGrow * 1.4)),
        Math.max(0.02, forearmGrow),
        THREE.MathUtils.lerp(0.84, 1.0, Math.min(1, forearmGrow * 1.4))
      );
    }

    napeHardGroup.visible = showHard && napeGrow > 0.02;
    if (napeHardGroup.visible) {
      napeHardGroup.scale.set(
        THREE.MathUtils.lerp(0.42, 1.0, napeGrow),
        THREE.MathUtils.lerp(0.12, 1.0, napeGrow),
        THREE.MathUtils.lerp(0.5, 1.0, napeGrow)
      );
    }

    // ── Full-Body Crystal Freeze Statue (Z): real outward diamond wave from chest -> body -> 60s crack/collapse! ──
    const cFreeze = THREE.MathUtils.clamp(p.crystalFreeze ?? 0, 0, 1);
    const cCrack = THREE.MathUtils.clamp(p.crystalCrack ?? 0, 0, 1);
    // Expanding translucent sternum crest flashes while wave initiates from the chest
    chestCrystalBurst.visible = cFreeze > 0.01 && cFreeze < 0.78 && cCrack < 0.1;
    if (chestCrystalBurst.visible) {
      const pulse = Math.sin(Math.min(1, cFreeze / 0.65) * Math.PI);
      const bScale = 0.25 + pulse * 1.45;
      chestCrystalBurst.scale.set(bScale * 1.05, bScale, 0.35 + pulse * 0.6);
      chestCrystalBurst.rotation.z = p.time * 0.9;
    }
    crackLinesGroup.visible = cCrack > 0.02;
    if (crackLinesGroup.visible) {
      const crScale = THREE.MathUtils.lerp(0.55, 1.18, Math.min(1, cCrack * 1.8));
      crackLinesGroup.scale.set(crScale, crScale, 1 + cCrack * 0.12);
    }
    if (cFreeze > 0.005) {
      wasCrystalFrozen = true;
      const frontWidth = cFreeze < 0.985 ? 0.075 : 0;
      for (let i = 0; i < layers.length; i++) {
        const item = layers[i];
        const m = item.obj as THREE.Mesh;
        if (!m.isMesh || !item.origMat) continue;
        if (item.distFromChest <= cFreeze) {
          if (frontWidth > 0 && cFreeze - item.distFromChest < frontWidth) {
            m.material = diamondWaveFrontMat;
          } else {
            m.material =
              item.layer === 'bone'
                ? diamondBoneMat
                : item.layer === 'muscle'
                  ? diamondMuscleMat
                  : diamondSkinMat;
          }
        } else {
          m.material = item.origMat;
        }
      }
      // Subtle glossy pulse on crystalized limbs
      diamondSkinMat.emissiveIntensity = 0.22 + (cFreeze < 0.99 ? 0.18 : 0.04) - cCrack * 0.14;
      diamondMuscleMat.emissiveIntensity = 0.28 + (cFreeze < 0.99 ? 0.18 : 0.05) - cCrack * 0.14;
      if (cCrack > 0.02) {
        // Increasing shudder as deep cracks propagate across the statue
        const shakeAmp = cCrack < 0.3 ? cCrack * 0.72 : 0.24 * (1 - cCrack * 0.35);
        body.position.x = Math.sin(p.time * 54) * shakeAmp;
        body.position.z = Math.cos(p.time * 41) * shakeAmp * 0.65;
        if (cCrack > 0.28) {
          const dropT = (cCrack - 0.28) / 0.72;
          body.position.y -= dropT * dropT * 5.2 * SCALE;
        }
      }
      // Progressive top-down shattering (layers crumble from head -> chest -> waist -> feet!)
      if (cCrack > 0.24) {
        const dropFrac = (cCrack - 0.24) / 0.76;
        for (let i = 0; i < layers.length; i++) {
          const item = layers[i];
          const jitter = ((i * 37) % 11) * 0.015;
          if (item.heightNorm + jitter > 1.08 - dropFrac * 1.24) {
            item.obj.visible = false;
          }
        }
      }
    } else if (wasCrystalFrozen) {
      wasCrystalFrozen = false;
      body.position.x = 0;
      body.position.z = 0;
      for (let i = 0; i < layers.length; i++) {
        const item = layers[i];
        const m = item.obj as THREE.Mesh;
        if (m.isMesh && item.origMat) m.material = item.origMat;
      }
    }

    return { footstepSide };
  };

  return {
    root,
    body,
    napeSeatSocket,
    napePeekSocket,
    napeSocket,
    exitSocket,
    insideCamSocket,
    firstPersonCamSocket,
    mouthSocket,
    chestSocket,
    headSocket,
    lowerTorsoSocket,
    partSockets,
    leftFootSocket: leftLeg.footSocket,
    rightFootSocket: rightLeg.footSocket,
    leftHandSocket: leftArm.handSocket,
    rightHandSocket: rightArm.handSocket,
    worldHeight: 16.04 * SCALE,
    animJoints: {
      body,
      torso: upperBody,
      head: headGroup,
      jaw: jawPivot,
      lShoulder: leftArm.shoulder,
      rShoulder: rightArm.shoulder,
      lElbow: leftArm.elbow,
      rElbow: rightArm.elbow,
      lHip: leftLeg.hip,
      rHip: rightLeg.hip,
      lKnee: leftLeg.knee,
      rKnee: rightLeg.knee,
    },
    updatePose,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
