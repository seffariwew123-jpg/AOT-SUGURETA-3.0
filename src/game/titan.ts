import * as THREE from 'three';
import { PartState, TitanPartKey } from './types';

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
  crawling?: boolean; // both legs severed -> prone crawl!
  crawlArms?: number; // 0, 1, or 2 intact arms
  limping?: boolean; // 1 leg or 1 foot severed -> limping/swaying hop
  limpSide?: -1 | 0 | 1; // -1 = left injured, +1 = right injured
  eyesOpenOverride?: boolean; // true during G napePeek so eyes stay open!
  hideHead?: boolean; // true in First Person Titan view to avoid clipping
  insideView?: boolean; // true in Inside Person view (shows dark crimson muscular room!)
  titanPartStates?: Partial<Record<TitanPartKey, PartState>>;
  titanRegenProgress?: Partial<Record<TitanPartKey, number>>; // 0..1 over 30s
  combatMode?: 'combat' | 'grab';
  blocking?: boolean; // F hold X-guard!
  attackAction?: 'none' | 'punchR' | 'punchL' | 'kickL' | 'kickR' | 'grab';
  attackProgress?: number; // 0..1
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
  /** World-space scale height (~23.26 units = exact 15m vs 2.79-unit / 1.8m player!) */
  worldHeight: number;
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
}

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

function makeSkinTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;

  // Smooth warm matte Attack Titan flesh base
  const baseGrad = ctx.createLinearGradient(0, 0, 256, 256);
  baseGrad.addColorStop(0, '#d6a882');
  baseGrad.addColorStop(0.5, '#cb9b74');
  baseGrad.addColorStop(1, '#be8d66');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Soft broad organic skin tone & subtle muscle fullness gradients
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 20 + Math.random() * 48;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = i % 2 === 0;
    g.addColorStop(0, dark ? 'rgba(138, 86, 56, 0.14)' : 'rgba(246, 214, 184, 0.14)');
    g.addColorStop(1, 'rgba(203, 155, 116, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle curved organic sinew whispers (smooth flesh shading, NO harsh wood-grain lines!)
  ctx.lineCap = 'round';
  for (let i = 0; i < 38; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 28 + Math.random() * 54;
    const curve = (Math.random() - 0.5) * 18;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(142, 86, 56, 0.11)' : 'rgba(248, 218, 190, 0.09)';
    ctx.lineWidth = 2.0 + Math.random() * 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + curve, y + len * 0.5, x + curve * 0.35, y + len);
    ctx.stroke();
  }

  // Fine subtle skin micro-grain
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(116, 68, 42, 0.07)' : 'rgba(250, 224, 196, 0.07)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Subtle smooth organic heightmap so sunlight softly shapes muscle blocks without wood-bark noise */
function makeMuscleBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  // Soft broad muscle fullness contours
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 18 + Math.random() * 44;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const bright = i % 2 === 0;
    g.addColorStop(0, bright ? 'rgba(168, 168, 168, 0.22)' : 'rgba(92, 92, 92, 0.22)');
    g.addColorStop(1, 'rgba(128, 128, 128, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint skin pores
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(105, 105, 105, 0.14)' : 'rgba(155, 155, 155, 0.14)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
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
 * True-Scale Blocky Roblox-style 15m Attack Titan (Eren Jaeger):
 * - Exact 15m / 1.8m ratio (SCALE = 1.45 -> ~23.26 units vs Scout 2.79 units = 8.34×!)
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
  const skinBumpTex = makeMuscleBumpTexture();
  const boneTex = makeBoneTexture();
  const cocoonTex = makeCocoonBackdropTexture();
  textures.push(muscleTex, skinTex, skinBumpTex, boneTex, cocoonTex);

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#cfa079',
      map: skinTex,
      bumpMap: skinBumpTex,
      bumpScale: 0.03,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const skinHighlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ddb18b',
      map: skinTex,
      bumpMap: skinBumpTex,
      bumpScale: 0.025,
      roughness: 0.8,
      metalness: 0.02,
    })
  );
  const skinShadowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9f6e4b',
      map: skinTex,
      bumpMap: skinBumpTex,
      bumpScale: 0.035,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const skinCreviceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#76492d',
      map: skinTex,
      roughness: 0.92,
      metalness: 0.01,
    })
  );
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
  // EXACT same dark hair color as Scout character (`scout.ts`: `#1d1815` — DO NOT CHANGE!)
  const hairMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: '#1d1815',
    })
  );
  const socketDarkMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#171110' })
  );
  const scleraMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#eef4f0' })
  );
  const emeraldEyeMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#26f59e' })
  );
  const pupilMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#052b1b' })
  );
  const mouthCavityMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#1a0808' })
  );
  const gumsMat = trackMat(
    new THREE.MeshLambertMaterial({ color: '#6b1414' })
  );
  const teethMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f5f2e9',
      roughness: 0.35,
      metalness: 0.05,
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
    });
    return obj;
  };

  const makeBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    layer: 'bone' | 'muscle' | 'skin',
    dist: number,
    heightNorm: number,
    part: TitanPartKey
  ) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    return register(m, layer, dist, heightNorm, part);
  };

  const makeStump = (w: number, h: number, d: number) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), rawFleshMat);
    m.visible = false;
    return m;
  };

  // Exact 15m Titan relative to 2.79-unit / 1.8m Scout player (ratio = 8.333× -> 23.26 units!)
  const SCALE = 1.45;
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

  const pelvisSkin = makeBox(3.12, 1.28, 1.72, skinMat, 'skin', 0.26, 0.48, 'lowerTorso');
  pelvis.add(pelvisSkin);

  // Carved iliac V-cut hip grooves framing the ripped lower core
  for (const s of [-1, 1] as const) {
    const iliacRidge = makeBox(0.32, 0.92, 0.24, skinShadowMat, 'skin', 0.26, 0.49, 'lowerTorso');
    iliacRidge.position.set(s * 1.14, 0.24, -0.82);
    iliacRidge.rotation.z = s * 0.42;
    pelvis.add(iliacRidge);

    const iliacCut = makeBox(0.14, 0.88, 0.22, skinCreviceMat, 'skin', 0.26, 0.49, 'lowerTorso');
    iliacCut.position.set(s * 0.96, 0.16, -0.85);
    iliacCut.rotation.z = s * 0.42;
    pelvis.add(iliacCut);

    const glutePlate = makeBox(1.38, 1.12, 0.34, skinHighlightMat, 'skin', 0.26, 0.48, 'lowerTorso');
    glutePlate.position.set(s * 0.78, -0.02, 0.82);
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

  const chestMuscle = makeBox(4.42, 2.62, 1.82, muscleMat, 'muscle', 0.06, 0.72, 'upperTorso');
  chestMuscle.position.set(0, 3.24, -0.14);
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

  // Skin shell: MASSIVE heroic V-taper Attack Titan barrel chest + ripped narrow waist!
  const waistSkin = makeBox(2.96, 2.18, 1.64, skinMat, 'skin', 0.14, 0.58, 'upperTorso');
  waistSkin.position.set(0, 1.08, -0.04);
  upperBody.add(waistSkin);

  const chestSkin = makeBox(4.86, 2.68, 2.08, skinMat, 'skin', 0.09, 0.72, 'upperTorso');
  chestSkin.position.set(0, 3.28, -0.14);
  upperBody.add(chestSkin);

  // Sculpted thick slab Pecs + deep sternum cleavage & dark lower pec under-cut!
  for (const s of [-1, 1] as const) {
    const pec = makeBox(2.16, 1.42, 0.44, skinHighlightMat, 'skin', 0.08, 0.74, 'upperTorso');
    pec.position.set(s * 1.18, 3.5, -1.24);
    upperBody.add(pec);

    const upperPec = makeBox(1.94, 0.28, 0.28, skinMat, 'skin', 0.08, 0.76, 'upperTorso');
    upperPec.position.set(s * 1.16, 4.18, -1.22);
    upperBody.add(upperPec);

    const pecLine = makeBox(2.08, 0.16, 0.32, skinCreviceMat, 'skin', 0.09, 0.71, 'upperTorso');
    pecLine.position.set(s * 1.16, 2.74, -1.28);
    upperBody.add(pecLine);

    const pecOuter = makeBox(0.22, 1.38, 0.28, skinShadowMat, 'skin', 0.09, 0.74, 'upperTorso');
    pecOuter.position.set(s * 2.26, 3.5, -1.2);
    upperBody.add(pecOuter);

    const collarboneRidge = makeBox(1.96, 0.22, 0.28, skinHighlightMat, 'skin', 0.1, 0.8, 'upperTorso');
    collarboneRidge.position.set(s * 1.18, 4.44, -1.04);
    collarboneRidge.rotation.z = s * 0.07;
    upperBody.add(collarboneRidge);
  }
  const sternumGroove = makeBox(0.22, 2.48, 0.18, skinCreviceMat, 'skin', 0.09, 0.72, 'upperTorso');
  sternumGroove.position.set(0, 3.32, -1.39);
  upperBody.add(sternumGroove);

  // Shredded deeply carved 8-PACK abs + serrated ribcage/oblique muscle armor!
  const lineaAlba = makeBox(0.18, 2.38, 0.18, skinCreviceMat, 'skin', 0.13, 0.58, 'upperTorso');
  lineaAlba.position.set(0, 1.24, -0.92);
  upperBody.add(lineaAlba);

  for (let row = 0; row < 4; row++) {
    const rowY = 0.36 + row * 0.54;
    const hNorm = 0.52 + row * 0.045;
    for (const s of [-1, 1] as const) {
      const ab = makeBox(0.78, 0.42, 0.26, skinHighlightMat, 'skin', 0.13, hNorm, 'upperTorso');
      ab.position.set(s * 0.52, rowY, -0.9);
      upperBody.add(ab);

      const abCut = makeBox(0.84, 0.12, 0.22, skinCreviceMat, 'skin', 0.13, hNorm, 'upperTorso');
      abCut.position.set(s * 0.52, rowY - 0.26, -0.88);
      upperBody.add(abCut);

      const serratus = makeBox(0.36, 0.24, 1.02, skinShadowMat, 'skin', 0.14, hNorm + 0.04, 'upperTorso');
      serratus.position.set(s * 1.56, 1.48 + row * 0.36, -0.18);
      serratus.rotation.x = 0.24;
      upperBody.add(serratus);

      const serratusCut = makeBox(0.38, 0.09, 0.96, skinCreviceMat, 'skin', 0.14, hNorm + 0.04, 'upperTorso');
      serratusCut.position.set(s * 1.57, 1.32 + row * 0.36, -0.18);
      serratusCut.rotation.x = 0.24;
      upperBody.add(serratusCut);
    }
  }
  for (const s of [-1, 1] as const) {
    const oblique = makeBox(0.46, 1.24, 1.08, skinMat, 'skin', 0.15, 0.56, 'upperTorso');
    oblique.position.set(s * 1.48, 0.78, -0.06);
    oblique.rotation.z = s * -0.12;
    upperBody.add(oblique);
  }

  // Massive sculpted BACK anatomy (flaring V-taper lats + raised scapula plates + erector spinae cords!)
  for (const s of [-1, 1] as const) {
    const latPlate = makeBox(1.64, 2.66, 0.44, skinMat, 'skin', 0.16, 0.7, 'upperTorso');
    latPlate.position.set(s * 1.48, 3.04, 0.84);
    latPlate.rotation.z = s * -0.18;
    upperBody.add(latPlate);

    const scapulaRidge = makeBox(1.28, 1.18, 0.34, skinHighlightMat, 'skin', 0.18, 0.76, 'upperTorso');
    scapulaRidge.position.set(s * 1.36, 3.86, 0.98);
    scapulaRidge.rotation.y = s * -0.18;
    upperBody.add(scapulaRidge);

    const scapulaCrease = makeBox(0.18, 1.22, 0.22, skinCreviceMat, 'skin', 0.18, 0.76, 'upperTorso');
    scapulaCrease.position.set(s * 0.72, 3.82, 1.02);
    upperBody.add(scapulaCrease);

    const erectorSpinae = makeBox(0.56, 3.38, 0.3, skinShadowMat, 'skin', 0.15, 0.66, 'upperTorso');
    erectorSpinae.position.set(s * 0.48, 2.52, 0.9);
    upperBody.add(erectorSpinae);
  }
  const spineFurrow = makeBox(0.26, 3.62, 0.2, skinCreviceMat, 'skin', 0.17, 0.68, 'upperTorso');
  spineFurrow.position.set(0, 2.75, 0.88);
  upperBody.add(spineFurrow);

  // Heavy sloping power trapezius shoulders merging seamlessly into thick muscular neck!
  for (const s of [-1, 1] as const) {
    const trap = makeBox(1.78, 1.08, 1.98, skinMat, 'skin', 0.18, 0.81, 'upperTorso');
    trap.position.set(s * 1.56, 4.72, 0.08);
    trap.rotation.z = s * -0.28;
    upperBody.add(trap);
  }
  const trapsCenter = makeBox(2.64, 0.88, 1.98, skinMat, 'skin', 0.18, 0.81, 'upperTorso');
  trapsCenter.position.set(0, 4.72, 0.08);
  upperBody.add(trapsCenter);

  // ── 3. THICK MUSCULAR NECK (tucked back so jaw & roaring mouth sit cleanly clear in front!) ──
  const neckMuscle = makeBox(1.68, 1.44, 1.42, muscleMat, 'muscle', 0.26, 0.84, 'upperTorso');
  neckMuscle.position.set(0, 4.96, 0.28);
  upperBody.add(neckMuscle);

  const neckSkin = makeBox(1.92, 1.44, 1.62, skinMat, 'skin', 0.28, 0.84, 'upperTorso');
  neckSkin.position.set(0, 4.96, 0.26);
  upperBody.add(neckSkin);

  for (const s of [-1, 1] as const) {
    const neckCord = makeBox(0.32, 1.42, 0.34, skinShadowMat, 'skin', 0.27, 0.84, 'upperTorso');
    neckCord.position.set(s * 0.68, 4.92, -0.44);
    neckCord.rotation.z = s * 0.16;
    upperBody.add(neckCord);

    const neckGroove = makeBox(0.12, 1.32, 0.2, skinCreviceMat, 'skin', 0.27, 0.84, 'upperTorso');
    neckGroove.position.set(s * 0.44, 4.9, -0.54);
    neckGroove.rotation.z = s * 0.16;
    upperBody.add(neckGroove);

    const napeCord = makeBox(0.4, 1.38, 0.32, skinShadowMat, 'skin', 0.27, 0.83, 'upperTorso');
    napeCord.position.set(s * 0.56, 4.9, 1.04);
    napeCord.rotation.z = s * -0.14;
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
  napePeekSocket.position.set(0, 3.68, 1.66);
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
  firstPersonCamSocket.position.set(0, 1.28, -1.08);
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

  // Outer crisp blocky Attack Titan upper head (faces -Z!)
  const headSkin = makeBox(2.14, 1.56, 2.02, skinMat, 'skin', 0.38, 0.93, 'head');
  headSkin.position.set(0, 1.35, -0.02);
  headGroup.add(headSkin);

  const upperLipBar = makeBox(2.14, 0.18, 0.34, skinShadowMat, 'skin', 0.39, 0.9, 'head');
  upperLipBar.position.set(0, 0.67, -0.89);
  headGroup.add(upperLipBar);

  for (const s of [-1, 1] as const) {
    const cheekRidge = makeBox(0.28, 0.22, 1.38, skinShadowMat, 'skin', 0.4, 0.9, 'head');
    cheekRidge.position.set(s * 0.93, 0.67, -0.32);
    headGroup.add(cheekRidge);

    const backCheekBlock = makeBox(0.4, 0.66, 0.88, skinMat, 'skin', 0.4, 0.89, 'head');
    backCheekBlock.position.set(s * 0.87, 0.36, 0.56);
    headGroup.add(backCheekBlock);
  }

  const mouthCavity = makeBox(1.82, 0.5, 1.12, mouthCavityMat, 'skin', 0.4, 0.88, 'head');
  mouthCavity.position.set(0, 0.34, -0.43);
  headGroup.add(mouthCavity);

  const upperGums = makeBox(1.86, 0.075, 0.22, gumsMat, 'skin', 0.4, 0.89, 'head');
  upperGums.position.set(0, 0.565, -0.92);
  headGroup.add(upperGums);

  for (let i = 0; i < 8; i++) {
    const tx = -0.84 + i * 0.24;
    const isCanine = i === 1 || i === 6;
    const h = isCanine ? 0.25 : 0.22;
    const tooth = makeBox(0.145, h, 0.11, teethMat, 'skin', 0.41, 0.89, 'head');
    tooth.position.set(tx, 0.555 - h * 0.5, -0.99);
    headGroup.add(tooth);
  }

  for (const s of [-1, 1] as const) {
    const sideGumUpper = makeBox(0.1, 0.075, 1.08, gumsMat, 'skin', 0.4, 0.89, 'head');
    sideGumUpper.position.set(s * 0.91, 0.565, -0.38);
    headGroup.add(sideGumUpper);

    for (let i = 0; i < 5; i++) {
      const tz = -0.8 + i * 0.2;
      const h = i === 0 ? 0.23 : 0.2;
      const tooth = makeBox(0.095, h, 0.135, teethMat, 'skin', 0.41, 0.89, 'head');
      tooth.position.set(s * 0.955, 0.555 - h * 0.5, tz);
      headGroup.add(tooth);
    }
  }

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.36, -0.02);
  headGroup.add(jawPivot);

  const lowerJawBlock = makeBox(1.98, 0.32, 1.18, skinMat, 'skin', 0.41, 0.86, 'head');
  lowerJawBlock.position.set(0, -0.27, -0.37);
  jawPivot.add(lowerJawBlock);

  const chinPoint = makeBox(1.16, 0.32, 0.36, skinMat, 'skin', 0.42, 0.85, 'head');
  chinPoint.position.set(0, -0.25, -0.9);
  jawPivot.add(chinPoint);

  const chinShadow = makeBox(1.04, 0.12, 0.32, skinShadowMat, 'skin', 0.42, 0.85, 'head');
  chinShadow.position.set(0, -0.4, -0.88);
  jawPivot.add(chinShadow);

  const lowerGums = makeBox(1.86, 0.075, 0.22, gumsMat, 'skin', 0.41, 0.87, 'head');
  lowerGums.position.set(0, -0.095, -0.9);
  jawPivot.add(lowerGums);

  for (let i = 0; i < 8; i++) {
    const tx = -0.84 + i * 0.24;
    const isCanine = i === 1 || i === 6;
    const h = isCanine ? 0.22 : 0.19;
    const tooth = makeBox(0.14, h, 0.11, teethMat, 'skin', 0.42, 0.87, 'head');
    tooth.position.set(tx, -0.08 + h * 0.5, -0.96);
    jawPivot.add(tooth);
  }

  for (const s of [-1, 1] as const) {
    const sideGumLower = makeBox(0.1, 0.075, 1.08, gumsMat, 'skin', 0.41, 0.87, 'head');
    sideGumLower.position.set(s * 0.91, -0.095, -0.36);
    jawPivot.add(sideGumLower);

    for (let i = 0; i < 5; i++) {
      const tz = -0.78 + i * 0.2;
      const h = i === 0 ? 0.2 : 0.175;
      const tooth = makeBox(0.095, h, 0.13, teethMat, 'skin', 0.42, 0.87, 'head');
      tooth.position.set(s * 0.945, -0.08 + h * 0.5, tz);
      jawPivot.add(tooth);
    }
  }

  const mouthSocket = new THREE.Object3D();
  mouthSocket.position.set(0, 0.36, -1.25);
  headGroup.add(mouthSocket);

  const noseBridge = makeBox(0.3, 0.58, 0.28, skinMat, 'skin', 0.4, 0.92, 'head');
  noseBridge.position.set(0, 1.02, -1.08);
  headGroup.add(noseBridge);

  const noseUnder = makeBox(0.28, 0.1, 0.24, skinShadowMat, 'skin', 0.4, 0.91, 'head');
  noseUnder.position.set(0, 0.75, -1.04);
  headGroup.add(noseUnder);

  const upperLids: THREE.Mesh[] = [];
  const lowerLids: THREE.Mesh[] = [];
  for (const s of [-1, 1] as const) {
    const socket = makeBox(0.7, 0.42, 0.14, socketDarkMat, 'skin', 0.4, 0.94, 'head');
    socket.position.set(s * 0.53, 1.29, -0.99);
    socket.rotation.z = s * 0.14;
    headGroup.add(socket);

    const sclera = makeBox(0.54, 0.17, 0.08, scleraMat, 'skin', 0.4, 0.94, 'head');
    sclera.position.set(s * 0.53, 1.27, -1.04);
    sclera.rotation.z = s * 0.13;
    headGroup.add(sclera);

    const iris = makeBox(0.18, 0.16, 0.06, emeraldEyeMat, 'skin', 0.4, 0.94, 'head');
    iris.position.set(s * 0.49, 1.28, -1.07);
    headGroup.add(iris);

    const pupil = makeBox(0.085, 0.085, 0.06, pupilMat, 'skin', 0.4, 0.94, 'head');
    pupil.position.set(s * 0.49, 1.28, -1.08);
    headGroup.add(pupil);

    const uLid = makeBox(0.64, 0.2, 0.11, socketDarkMat, 'skin', 0.4, 0.95, 'head');
    uLid.position.set(s * 0.52, 1.4, -1.06);
    uLid.rotation.z = s * 0.22;
    headGroup.add(uLid);
    upperLids.push(uLid);

    const lLid = makeBox(0.62, 0.13, 0.1, socketDarkMat, 'skin', 0.4, 0.93, 'head');
    lLid.position.set(s * 0.52, 1.15, -1.06);
    lLid.rotation.z = s * 0.08;
    headGroup.add(lLid);
    lowerLids.push(lLid);

    const brow = makeBox(0.76, 0.16, 0.15, hairMat, 'skin', 0.41, 0.96, 'head');
    brow.position.set(s * 0.48, 1.5, -1.08);
    brow.rotation.z = s * 0.34;
    headGroup.add(brow);

    const ear = makeBox(0.22, 0.54, 0.44, skinShadowMat, 'skin', 0.42, 0.93, 'head');
    ear.position.set(s * 1.14, 1.2, 0.08);
    ear.rotation.x = -0.35;
    ear.rotation.z = s * -0.22;
    headGroup.add(ear);
  }

  // ── BLOCKY HAIR MATCHING `scout.ts` EXACTLY (`#1d1815` — DO NOT CHANGE!) ──
  const hairTop = makeBox(2.38, 0.66, 2.32, hairMat, 'skin', 0.42, 0.98, 'head');
  hairTop.position.set(0, 2.16, 0.04);
  headGroup.add(hairTop);

  const hairBackGroup = new THREE.Group();
  hairBackGroup.position.set(0, 1.9, 0.94);
  headGroup.add(hairBackGroup);

  const hairBack = makeBox(2.32, 1.88, 0.58, hairMat, 'skin', 0.43, 0.95, 'head');
  hairBack.position.set(0, -0.78, 0.04);
  hairBackGroup.add(hairBack);

  const hairBackTip = makeBox(1.88, 0.72, 0.42, hairMat, 'skin', 0.44, 0.9, 'head');
  hairBackTip.position.set(0, -1.85, 0.1);
  hairBackGroup.add(hairBackTip);

  for (const s of [-1, 1] as const) {
    const hairSide = makeBox(0.42, 1.48, 2.02, hairMat, 'skin', 0.43, 0.95, 'head');
    hairSide.position.set(s * 1.04, 1.56, 0.12);
    headGroup.add(hairSide);

    const sideLock = makeBox(0.28, 0.85, 0.46, hairMat, 'skin', 0.44, 0.92, 'head');
    sideLock.position.set(s * 1.02, 0.96, -0.72);
    headGroup.add(sideLock);
  }

  const hairBangs = makeBox(2.24, 0.44, 0.36, hairMat, 'skin', 0.44, 0.97, 'head');
  hairBangs.position.set(0, 1.96, -0.96);
  headGroup.add(hairBangs);

  const bangSpecs = [
    { x: -0.76, h: 0.52, w: 0.38 },
    { x: -0.26, h: 0.36, w: 0.34 },
    { x: 0.24, h: 0.46, w: 0.36 },
    { x: 0.76, h: 0.5, w: 0.38 },
  ];
  for (const b of bangSpecs) {
    const tuft = makeBox(b.w, b.h, 0.28, hairMat, 'skin', 0.45, 0.96, 'head');
    tuft.position.set(b.x, 1.72, -1.04);
    headGroup.add(tuft);
  }

  // ── 5. MASSIVE JACKED ARMS (SPLIT INTO 3 PARTS: UpperArm -> LowerArm -> Hand!) ──
  const buildArm = (side: -1 | 1) => {
    const upperPart: TitanPartKey = side === -1 ? 'leftUpperArm' : 'rightUpperArm';
    const lowerPart: TitanPartKey = side === -1 ? 'leftLowerArm' : 'rightLowerArm';
    const handPart: TitanPartKey = side === -1 ? 'leftHand' : 'rightHand';

    const shoulder = new THREE.Group();
    shoulder.position.set(side * 3.18, 4.18, 0);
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

    const dSkin = makeBox(1.78, 1.66, 1.82, skinMat, 'skin', 0.36, 0.78, upperPart);
    shoulder.add(dSkin);

    const dCap = makeBox(0.32, 1.18, 1.46, skinHighlightMat, 'skin', 0.36, 0.79, upperPart);
    dCap.position.set(side * 0.86, 0.04, 0);
    shoulder.add(dCap);

    const dCut = makeBox(1.82, 0.14, 1.86, skinCreviceMat, 'skin', 0.37, 0.75, upperPart);
    dCut.position.set(0, -0.78, 0);
    shoulder.add(dCut);

    // Bulging biceps & horseshoe triceps upper arm shaft
    const uaBone = makeBox(0.56, 2.74, 0.56, boneMat, 'bone', 0.42, 0.7, upperPart);
    uaBone.position.set(0, -1.42, 0);
    shoulder.add(uaBone);

    const uaMuscle = makeBox(1.28, 2.6, 1.34, muscleMat, 'muscle', 0.45, 0.7, upperPart);
    uaMuscle.position.set(0, -1.42, 0);
    shoulder.add(uaMuscle);

    const uaSkin = makeBox(1.48, 2.68, 1.54, skinMat, 'skin', 0.48, 0.7, upperPart);
    uaSkin.position.set(0, -1.42, 0);
    shoulder.add(uaSkin);

    const bicepPeak = makeBox(0.98, 1.62, 0.36, skinHighlightMat, 'skin', 0.49, 0.7, upperPart);
    bicepPeak.position.set(0, -1.42, -0.76);
    shoulder.add(bicepPeak);

    const bicepGroove = makeBox(0.16, 2.02, 0.24, skinCreviceMat, 'skin', 0.49, 0.7, upperPart);
    bicepGroove.position.set(side * 0.68, -1.44, -0.58);
    shoulder.add(bicepGroove);

    const tricepRidge = makeBox(1.06, 1.68, 0.32, skinShadowMat, 'skin', 0.49, 0.71, upperPart);
    tricepRidge.position.set(0, -1.24, 0.74);
    shoulder.add(tricepRidge);

    // Bloody elbow stump cap (shown when lowerArm severed while upperArm intact!)
    const elbowStump = makeStump(1.52, 0.32, 1.58);
    elbowStump.position.set(0, -2.72, 0);
    shoulder.add(elbowStump);

    // Elbow pivot -> Thick muscular forearm
    const elbow = new THREE.Group();
    elbow.position.set(0, -2.75, 0);
    shoulder.add(elbow);

    const lowerArmSocket = new THREE.Object3D();
    lowerArmSocket.position.set(0, -1.25, 0);
    elbow.add(lowerArmSocket);

    const elbowBoneJoint = makeBox(0.78, 0.68, 0.78, boneMat, 'bone', 0.5, 0.61, lowerPart);
    elbow.add(elbowBoneJoint);

    const faBone = makeBox(0.54, 2.68, 0.54, boneMat, 'bone', 0.56, 0.58, lowerPart);
    faBone.position.set(0, -1.28, 0);
    elbow.add(faBone);

    const faMuscle = makeBox(1.24, 2.64, 1.26, muscleMat, 'muscle', 0.6, 0.58, lowerPart);
    faMuscle.position.set(0, -1.22, 0);
    elbow.add(faMuscle);

    const faSkin = makeBox(1.44, 2.72, 1.46, skinMat, 'skin', 0.64, 0.58, lowerPart);
    faSkin.position.set(0, -1.22, 0);
    elbow.add(faSkin);

    const faFlexor = makeBox(0.32, 1.84, 0.96, skinHighlightMat, 'skin', 0.65, 0.6, lowerPart);
    faFlexor.position.set(side * 0.66, -0.94, -0.14);
    elbow.add(faFlexor);

    const faGroove = makeBox(0.14, 2.18, 0.16, skinCreviceMat, 'skin', 0.65, 0.58, lowerPart);
    faGroove.position.set(side * 0.24, -1.22, -0.7);
    elbow.add(faGroove);

    // Bloody wrist stump cap (shown when hand severed while lowerArm intact!)
    const wristStump = makeStump(1.32, 0.28, 1.34);
    wristStump.position.set(0, -2.5, 0);
    elbow.add(wristStump);

    const handBone = makeBox(0.78, 0.94, 0.88, boneMat, 'bone', 0.74, 0.48, handPart);
    handBone.position.set(0, -2.86, -0.04);
    elbow.add(handBone);

    const handMuscle = makeBox(1.18, 1.04, 1.24, muscleMat, 'muscle', 0.78, 0.48, handPart);
    handMuscle.position.set(0, -2.92, -0.04);
    elbow.add(handMuscle);

    const handSkin = makeBox(1.36, 1.14, 1.42, skinMat, 'skin', 0.82, 0.48, handPart);
    handSkin.position.set(0, -2.92, -0.04);
    elbow.add(handSkin);

    const thumb = makeBox(0.42, 0.58, 0.52, skinShadowMat, 'skin', 0.84, 0.48, handPart);
    thumb.position.set(-side * 0.76, -2.85, -0.48);
    elbow.add(thumb);

    const handSocket = new THREE.Object3D();
    handSocket.position.set(0, -3.15, -0.2);
    elbow.add(handSocket);

    return { shoulder, elbow, upperArmSocket, lowerArmSocket, handSocket, elbowStump, wristStump };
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

    const tSkin = makeBox(1.78, 3.48, 1.86, skinMat, 'skin', 0.5, 0.36, upperPart);
    tSkin.position.set(0, -1.65, 0);
    hip.add(tSkin);

    const quadFront = makeBox(1.18, 2.54, 0.36, skinHighlightMat, 'skin', 0.51, 0.36, upperPart);
    quadFront.position.set(0, -1.56, -0.9);
    hip.add(quadFront);

    const quadOuter = makeBox(0.34, 2.52, 1.14, skinHighlightMat, 'skin', 0.51, 0.37, upperPart);
    quadOuter.position.set(side * 0.84, -1.52, -0.1);
    hip.add(quadOuter);

    const quadSplitL = makeBox(0.14, 2.66, 0.22, skinCreviceMat, 'skin', 0.51, 0.36, upperPart);
    quadSplitL.position.set(side * 0.58, -1.62, -0.88);
    hip.add(quadSplitL);

    const quadSplitR = makeBox(0.14, 2.48, 0.22, skinCreviceMat, 'skin', 0.51, 0.36, upperPart);
    quadSplitR.position.set(-side * 0.56, -1.72, -0.86);
    hip.add(quadSplitR);

    const hamstring = makeBox(1.26, 2.48, 0.32, skinShadowMat, 'skin', 0.51, 0.36, upperPart);
    hamstring.position.set(0, -1.68, 0.9);
    hip.add(hamstring);

    // Bloody knee stump cap (shown when lowerLeg severed while upperLeg intact!)
    const kneeStump = makeStump(1.64, 0.32, 1.7);
    kneeStump.position.set(0, -3.35, 0);
    hip.add(kneeStump);

    // Knee pivot -> Heavy muscular calf (lowerLeg)
    const knee = new THREE.Group();
    knee.position.set(0, -3.4, 0);
    hip.add(knee);

    const lowerLegSocket = new THREE.Object3D();
    lowerLegSocket.position.set(0, -1.52, 0);
    knee.add(lowerLegSocket);

    const cBone = makeBox(0.54, 3.08, 0.54, boneMat, 'bone', 0.64, 0.18, lowerPart);
    cBone.position.set(0, -1.52, 0);
    knee.add(cBone);

    const cMuscle = makeBox(1.28, 3.24, 1.38, muscleMat, 'muscle', 0.68, 0.18, lowerPart);
    cMuscle.position.set(0, -1.52, 0);
    knee.add(cMuscle);

    const cSkin = makeBox(1.48, 3.34, 1.58, skinMat, 'skin', 0.72, 0.18, lowerPart);
    cSkin.position.set(0, -1.52, 0);
    knee.add(cSkin);

    const kneeCap = makeBox(0.98, 0.72, 0.32, skinHighlightMat, 'skin', 0.72, 0.27, lowerPart);
    kneeCap.position.set(0, -0.18, -0.78);
    knee.add(kneeCap);

    const shinCrest = makeBox(0.2, 2.42, 0.18, skinCreviceMat, 'skin', 0.73, 0.17, lowerPart);
    shinCrest.position.set(0, -1.68, -0.78);
    knee.add(shinCrest);

    const calfBulge = makeBox(1.26, 1.88, 0.42, skinHighlightMat, 'skin', 0.73, 0.2, lowerPart);
    calfBulge.position.set(0, -1.16, 0.76);
    knee.add(calfBulge);

    const calfSplit = makeBox(0.14, 1.82, 0.22, skinCreviceMat, 'skin', 0.73, 0.2, lowerPart);
    calfSplit.position.set(0, -1.16, 0.92);
    knee.add(calfSplit);

    // Bloody ankle stump cap (shown when foot severed while lowerLeg intact!)
    const ankleStump = makeStump(1.32, 0.28, 1.4);
    ankleStump.position.set(0, -3.14, 0);
    knee.add(ankleStump);

    // Sturdy grounded foot block
    const fBone = makeBox(1.04, 0.5, 1.88, boneMat, 'bone', 0.88, 0.03, footPart);
    fBone.position.set(0, -3.42, -0.34);
    knee.add(fBone);

    const fMuscle = makeBox(1.36, 0.66, 2.24, muscleMat, 'muscle', 0.92, 0.03, footPart);
    fMuscle.position.set(0, -3.42, -0.36);
    knee.add(fMuscle);

    const fSkin = makeBox(1.54, 0.78, 2.52, skinMat, 'skin', 0.96, 0.03, footPart);
    fSkin.position.set(0, -3.42, -0.38);
    knee.add(fSkin);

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

  const updatePose = (p: TitanPoseParams): { footstepSide: 'left' | 'right' | null } => {
    const f = THREE.MathUtils.clamp(p.formationProgress, 0, 1);
    const d1 = THREE.MathUtils.clamp(p.decomposeProgress, 0, 1);
    const d2 = THREE.MathUtils.clamp(p.boneDecayProgress, 0, 1);
    const states = p.titanPartStates;
    const regens = p.titanRegenProgress;

    for (let i = 0; i < layers.length; i++) {
      const item = layers[i];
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

      // Per-part 30-second regeneration: bone -> muscle -> skin regrowth!
      const pState = states?.[part];
      let partRegenSkinDone = true;
      if (pState === 'regenerating') {
        const lowerTorsoBlocked =
          states?.lowerTorso === 'regenerating' && (regens?.lowerTorso ?? 0) < 0.35;
        const parentBlocked =
          (part === 'leftLowerArm' &&
            states?.leftUpperArm === 'regenerating' &&
            (regens?.leftUpperArm ?? 0) < 0.35) ||
          (part === 'leftHand' &&
            ((states?.leftUpperArm === 'regenerating' && (regens?.leftUpperArm ?? 0) < 0.35) ||
              (states?.leftLowerArm === 'regenerating' && (regens?.leftLowerArm ?? 0) < 0.35))) ||
          (part === 'rightLowerArm' &&
            states?.rightUpperArm === 'regenerating' &&
            (regens?.rightUpperArm ?? 0) < 0.35) ||
          (part === 'rightHand' &&
            ((states?.rightUpperArm === 'regenerating' && (regens?.rightUpperArm ?? 0) < 0.35) ||
              (states?.rightLowerArm === 'regenerating' && (regens?.rightLowerArm ?? 0) < 0.35))) ||
          ((part === 'leftUpperLeg' || part === 'rightUpperLeg') && lowerTorsoBlocked) ||
          (part === 'leftLowerLeg' &&
            (lowerTorsoBlocked ||
              (states?.leftUpperLeg === 'regenerating' && (regens?.leftUpperLeg ?? 0) < 0.35))) ||
          (part === 'leftFoot' &&
            (lowerTorsoBlocked ||
              (states?.leftUpperLeg === 'regenerating' && (regens?.leftUpperLeg ?? 0) < 0.35) ||
              (states?.leftLowerLeg === 'regenerating' && (regens?.leftLowerLeg ?? 0) < 0.35))) ||
          (part === 'rightLowerLeg' &&
            (lowerTorsoBlocked ||
              (states?.rightUpperLeg === 'regenerating' && (regens?.rightUpperLeg ?? 0) < 0.35))) ||
          (part === 'rightFoot' &&
            (lowerTorsoBlocked ||
              (states?.rightUpperLeg === 'regenerating' && (regens?.rightUpperLeg ?? 0) < 0.35) ||
              (states?.rightLowerLeg === 'regenerating' && (regens?.rightLowerLeg ?? 0) < 0.35)));
        if (parentBlocked) {
          item.obj.visible = false;
          continue;
        }
        const rp = THREE.MathUtils.clamp(regens?.[part] ?? 0, 0, 1);
        partRegenSkinDone = rp >= 0.98;
        if (item.layer === 'bone') {
          s *= easeOutCubic(smoothRange(rp, 0.0, 0.38));
        } else if (item.layer === 'muscle') {
          s *= easeOutCubic(smoothRange(rp, 0.26, 0.68));
        } else {
          s *= easeOutCubic(smoothRange(rp, 0.56, 1.0));
        }
      }

      const skinFull = d1 <= 0.001 && f >= 0.99 && partRegenSkinDone;
      if (skinFull && item.layer !== 'skin') {
        item.obj.visible = false;
        continue;
      }

      if (d1 > 0) {
        const heightLag = (1 - item.heightNorm) * 0.48;
        if (item.layer === 'skin') {
          const melt = smoothRange(d1, heightLag, heightLag + 0.34);
          s *= 1 - melt;
        } else if (item.layer === 'muscle') {
          const melt = smoothRange(d1, heightLag + 0.18, heightLag + 0.5);
          s *= 1 - melt;
        }
      }

      if (d2 > 0 && item.layer === 'bone') {
        const heightLag = (1 - item.heightNorm) * 0.45;
        const decay = smoothRange(d2, heightLag, heightLag + 0.52);
        s *= 1 - decay;
      }

      if (s <= 0.015) {
        item.obj.visible = false;
      } else {
        item.obj.visible = true;
        item.obj.scale.set(
          item.baseScale.x * s,
          item.baseScale.y * s,
          item.baseScale.z * s
        );
      }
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

    const slump = d1 > 0 ? smoothRange(d1, 0.06, 0.52) : 0;
    const fall = d1 > 0 ? easeOutCubic(smoothRange(d1, 0.44, 0.94)) : 0;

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

    const combatMode = p.combatMode ?? 'combat';
    const blocking = Boolean(p.blocking);
    const attackAction = p.attackAction ?? 'none';
    const ap = THREE.MathUtils.clamp(p.attackProgress ?? 0, 0, 1);
    const strike = ap < 0.26 ? ap / 0.26 : Math.max(0, 1 - (ap - 0.26) / 0.74);

    if (crawling) {
      const cArms = p.crawlArms ?? 2;
      const pull = moving ? Math.sin(walkPhase) : 0;
      const hasL = states?.leftUpperArm !== 'severed';
      const hasR = states?.rightUpperArm !== 'severed';
      const twoArms = cArms >= 2 && hasL && hasR;
      const bodyRock = moving ? Math.sin(walkPhase) * (twoArms ? 0.14 : 0.22) : 0;

      body.position.y = (0.95 + (moving ? Math.abs(Math.sin(walkPhase)) * 0.18 : breathe * 0.04)) * SCALE;
      body.rotation.x = -1.38;
      body.rotation.z = bodyRock;

      upperBody.rotation.x = 0.12;
      upperBody.rotation.y =
        attackAction === 'punchR'
          ? -strike * 0.42
          : attackAction === 'punchL'
            ? strike * 0.42
            : moving
              ? -pull * (twoArms ? 0.16 : 0.24)
              : 0;

      const lPunchLow = attackAction === 'punchL' ? strike : 0;
      const rPunchLow = attackAction === 'punchR' ? strike : 0;
      leftArm.shoulder.rotation.set(
        hasL ? 1.55 + (twoArms ? pull * 0.72 : pull * 0.85) + lPunchLow * 0.45 : 0,
        0,
        -0.38 + lPunchLow * 0.22
      );
      rightArm.shoulder.rotation.set(
        hasR ? 1.55 + (twoArms ? -pull * 0.72 : pull * 0.85) + rPunchLow * 0.45 : 0,
        0,
        0.38 - rPunchLow * 0.22
      );
      leftArm.elbow.rotation.x = hasL ? 0.45 + Math.max(0, -pull) * 0.55 - lPunchLow * 0.35 : 0;
      rightArm.elbow.rotation.x = hasR ? 0.45 + Math.max(0, pull) * 0.55 - rPunchLow * 0.35 : 0;

      headGroup.rotation.x = 1.15;
      headGroup.rotation.y = Math.sin(p.time * 1.1) * 0.05;
      jawPivot.rotation.x = -0.1 - (lPunchLow + rPunchLow) * 0.25;
      hairBackGroup.rotation.x = -0.1;

      leftLeg.hip.rotation.x = 0.12;
      rightLeg.hip.rotation.x = 0.12;
      leftLeg.knee.rotation.x = -0.15;
      rightLeg.knee.rotation.x = -0.15;

      for (let i = 0; i < upperLids.length; i++) {
        upperLids[i].position.y = 1.4;
        lowerLids[i].position.y = 1.15;
      }
      return { footstepSide: null };
    }

    const limpDrop = limping ? Math.max(0, Math.sin(walkPhase + (limpSide < 0 ? Math.PI : 0))) * 0.65 * walkAmp : 0;
    const walkBob = moving
      ? Math.abs(Math.sin(walkPhase)) * (0.36 + sprintBlend * 0.22) * walkAmp - limpDrop
      : breathe * 0.09;
    let baseBodyY = THREE.MathUtils.lerp(walkBob, -4.62, kneel);
    if (buckle > 0) {
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, -5.85, easeOutCubic(buckle));
    }
    if (trip > 0) {
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, 0.72, easeOutCubic(trip));
    }
    body.position.y = THREE.MathUtils.lerp(baseBodyY, 0.34, fall) * SCALE;

    const tripRotX = -trip * 1.48;
    const fallRotX = -fall * 1.52;
    const diveRotX = freeFall ? -freeFallDive * 0.42 : 0;
    body.rotation.x = fall > 0 ? fallRotX : trip > 0 ? tripRotX : diveRotX;
    body.rotation.z =
      fall * 0.05 +
      (limping ? Math.sin(walkPhase) * 0.16 * walkAmp + limpSide * 0.08 * walkAmp : 0);

    const stride = 0.56 + sprintBlend * 0.22;
    const kneeFlex = (0.58 + sprintBlend * 0.42) * walkAmp;
    let lHipX = moving ? sw * stride : 0.03;
    let rHipX = moving ? -sw * stride : -0.03;
    let lKneeX = moving ? -Math.max(0, Math.cos(walkPhase)) * kneeFlex : -0.08;
    let rKneeX = moving ? -Math.max(0, -Math.cos(walkPhase)) * kneeFlex : -0.08;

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

    // Combat kicks (Q = left leg, E = right leg)
    const lKick = attackAction === 'kickL' ? strike : 0;
    const rKick = attackAction === 'kickR' ? strike : 0;
    if (lKick > 0) {
      lHipX = THREE.MathUtils.lerp(lHipX, 1.42, lKick);
      lKneeX = THREE.MathUtils.lerp(lKneeX, -0.04, lKick);
      rHipX = THREE.MathUtils.lerp(rHipX, -0.22, lKick);
    } else if (rKick > 0) {
      rHipX = THREE.MathUtils.lerp(rHipX, 1.42, rKick);
      rKneeX = THREE.MathUtils.lerp(rKneeX, -0.04, rKick);
      lHipX = THREE.MathUtils.lerp(lHipX, -0.22, rKick);
    }

    const lHipBuckle = buckle > 0 ? THREE.MathUtils.lerp(lHipX, 1.38, buckle) : lHipX;
    const rHipBuckle = buckle > 0 ? THREE.MathUtils.lerp(rHipX, 1.38, buckle) : rHipX;
    const lKneeBuckle = buckle > 0 ? THREE.MathUtils.lerp(lKneeX, -2.55, buckle) : lKneeX;
    const rKneeBuckle = buckle > 0 ? THREE.MathUtils.lerp(rKneeX, -2.55, buckle) : rKneeX;

    leftLeg.hip.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(lHipBuckle, 1.12, kneel), 0.04, fall);
    rightLeg.hip.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(rHipBuckle, 1.12, kneel), 0.04, fall);
    leftLeg.hip.rotation.z = freeFall ? -0.22 : buckle * -0.28;
    rightLeg.hip.rotation.z = freeFall ? 0.22 : buckle * 0.28;
    leftLeg.knee.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(lKneeBuckle, -2.42, kneel), -0.08, fall);
    rightLeg.knee.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(rKneeBuckle, -2.42, kneel), -0.08, fall);

    const activeStance =
      kneel < 0.1 && roar < 0.1 && !airborne && !freeFall && buckle < 0.1 && trip < 0.1 && fall < 0.05;
    const kickLean = (lKick + rKick) * 0.24;
    const punchTwist =
      attackAction === 'punchR' ? -strike * 0.56 : attackAction === 'punchL' ? strike * 0.56 : 0;

    const baseTorsoX = THREE.MathUtils.lerp(
      -0.08 -
        walkAmp * 0.1 -
        sprintBlend * 0.14 +
        roar * 0.28 +
        kickLean -
        (activeStance && blocking ? 0.2 : activeStance && combatMode === 'combat' ? 0.12 : 0) +
        (freeFall ? 0.18 - freeFallDive * 0.25 : 0) +
        (airborne && !freeFall ? -0.14 : 0),
      -0.56,
      kneel
    );
    const buckledTorsoX = buckle > 0 ? THREE.MathUtils.lerp(baseTorsoX, -0.45, buckle) : baseTorsoX;
    const slumpedTorsoX = THREE.MathUtils.lerp(buckledTorsoX, -1.08, slump);
    upperBody.rotation.x = THREE.MathUtils.lerp(slumpedTorsoX, -0.05, Math.max(fall, trip));
    upperBody.rotation.y =
      punchTwist + (lKick * 0.28 - rKick * 0.28) + (moving ? -sw * (0.14 + sprintBlend * 0.06) : 0);

    const armSwing = 0.56 + sprintBlend * 0.28;
    let lShoulderX = 0.14 - sw * armSwing + roar * 0.34;
    let rShoulderX = 0.14 + sw * armSwing + roar * 0.34;
    let lShoulderZ = -0.14 - roar * 0.32;
    let rShoulderZ = 0.14 + roar * 0.32;
    let lElbowX = 0.42 + Math.max(0, -sw) * (0.38 + sprintBlend * 0.32) + sprintBlend * 0.26 + roar * 0.16;
    let rElbowX = 0.42 + Math.max(0, sw) * (0.38 + sprintBlend * 0.32) + sprintBlend * 0.26 + roar * 0.16;

    if (activeStance && blocking) {
      // Bold X-guard blocking high in front of head/face!
      lShoulderX = 1.92;
      rShoulderX = 1.92;
      lShoulderZ = 0.42;
      rShoulderZ = -0.42;
      lElbowX = 1.48;
      rElbowX = 1.48;
    } else if (activeStance && combatMode === 'combat') {
      // Classic Eren Attack Titan kickboxing guard — fists raised beside chin/head!
      const bob = Math.sin(p.time * 4.2) * 0.04;
      lShoulderX = 1.28 + bob - sw * 0.16;
      rShoulderX = 1.38 - bob + sw * 0.16;
      lShoulderZ = -0.24;
      rShoulderZ = 0.24;
      lElbowX = 1.88;
      rElbowX = 1.78;
    } else if (activeStance && combatMode === 'grab') {
      // Menacing open-arms grapple stance
      lShoulderX = 0.68 - sw * 0.2;
      rShoulderX = 0.68 + sw * 0.2;
      lShoulderZ = -0.34;
      rShoulderZ = 0.34;
      lElbowX = 0.88;
      rElbowX = 0.88;
    }

    // Explosive attack arm overrides!
    if (attackAction === 'punchR') {
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 1.62, strike);
      rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, 0.04, strike);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.08, strike);
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 1.35, strike);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 2.0, strike);
    } else if (attackAction === 'punchL') {
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 1.62, strike);
      lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, -0.04, strike);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.08, strike);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 1.35, strike);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 2.0, strike);
    } else if (attackAction === 'grab') {
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 1.48, strike);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 1.48, strike);
      lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, -0.45 + strike * 0.4, strike);
      rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, 0.45 - strike * 0.4, strike);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.62, strike);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.62, strike);
    } else if (lKick > 0 || rKick > 0) {
      const k = Math.max(lKick, rKick);
      lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, -0.58, k);
      rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, 0.58, k);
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

    const lSX = THREE.MathUtils.lerp(THREE.MathUtils.lerp(lShoulderX, 0.26, kneel), 0.85, slump);
    const rSX = THREE.MathUtils.lerp(THREE.MathUtils.lerp(rShoulderX, 0.26, kneel), 0.85, slump);
    leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(lSX, 0.16, fall);
    rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(rSX, 0.16, fall);
    leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(THREE.MathUtils.lerp(lShoulderZ, -0.1, kneel), -0.44, fall);
    rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(THREE.MathUtils.lerp(rShoulderZ, 0.1, kneel), 0.44, fall);
    leftArm.elbow.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(lElbowX, 0.26, kneel), 0.14, fall);
    rightArm.elbow.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(rElbowX, 0.26, kneel), 0.14, fall);

    const baseHeadX = THREE.MathUtils.lerp(
      0.08 +
        walkAmp * 0.06 +
        sprintBlend * 0.1 +
        roar * 0.36 +
        (activeStance && blocking ? -0.12 : 0) +
        (freeFall ? -0.25 * freeFallDive : 0),
      -0.32,
      kneel
    );
    const slumpedHeadX = THREE.MathUtils.lerp(baseHeadX, -0.68, slump);
    headGroup.rotation.x = THREE.MathUtils.lerp(slumpedHeadX, 0.04, fall);
    headGroup.rotation.y =
      Math.sin(p.time * 0.9) * 0.04 * (1 - kneel) - punchTwist * 0.65 + fall * 0.42;
    jawPivot.rotation.x = THREE.MathUtils.lerp(
      -0.04 - roar * 0.58 - strike * 0.22 - (freeFall ? 0.18 : 0),
      -0.02,
      kneel
    );
    hairBackGroup.rotation.x =
      -0.06 - walkAmp * 0.16 - sprintBlend * 0.18 - roar * 0.22 - (freeFall ? 0.28 : 0) - Math.sin(p.time * 2.4) * 0.03;

    const lidClose = p.eyesOpenOverride ? 0 : kneel;
    for (let i = 0; i < upperLids.length; i++) {
      upperLids[i].position.y = THREE.MathUtils.lerp(1.4, 1.29, lidClose);
      lowerLids[i].position.y = THREE.MathUtils.lerp(1.15, 1.24, lidClose);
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
    updatePose,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
