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
      origMat: obj instanceof THREE.Mesh ? obj.material : null,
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
  const eyeScleras: THREE.Mesh[] = [];
  const eyeIrises: THREE.Mesh[] = [];
  const eyePupils: THREE.Mesh[] = [];
  for (const s of [-1, 1] as const) {
    const socket = makeBox(0.7, 0.42, 0.14, socketDarkMat, 'skin', 0.4, 0.94, 'head');
    socket.position.set(s * 0.53, 1.29, -0.99);
    socket.rotation.z = s * 0.14;
    headGroup.add(socket);

    const sclera = makeBox(0.54, 0.17, 0.08, scleraMat, 'skin', 0.4, 0.94, 'head');
    sclera.position.set(s * 0.53, 1.27, -1.04);
    sclera.rotation.z = s * 0.13;
    headGroup.add(sclera);
    eyeScleras.push(sclera);

    const iris = makeBox(0.18, 0.16, 0.06, emeraldEyeMat, 'skin', 0.4, 0.94, 'head');
    iris.position.set(s * 0.49, 1.28, -1.07);
    headGroup.add(iris);
    eyeIrises.push(iris);

    const pupil = makeBox(0.085, 0.085, 0.06, pupilMat, 'skin', 0.4, 0.94, 'head');
    pupil.position.set(s * 0.49, 1.28, -1.08);
    headGroup.add(pupil);
    eyePupils.push(pupil);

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
  // Persistent smoothed joint rotations for fluid transitions (grab <-> combat <-> block <-> idle)
  let smBodyY = 0;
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

    const standHold = Boolean(p.standHold);
    // Bow/sit forward as flesh decays; only stretch forward flat onto the stomach once the skeleton emerges!
    const slump = standHold ? 0 : d1 > 0 ? smoothRange(d1, 0.08, 0.68) : 0;
    const boneFallRaw = THREE.MathUtils.clamp((d1 - 0.78) / 0.22 + d2 * 1.45, 0, 1);
    const fall = standHold ? 0 : d1 >= 0.78 || d2 > 0 ? easeOutCubic(boneFallRaw) : 0;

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
          ? -punchWind * 0.36 + punchSnap * 0.48
          : attackAction === 'punchL'
            ? punchWind * 0.36 - punchSnap * 0.48
            : moving
              ? -pull * (twoArms ? 0.16 : 0.24)
              : 0;

      const lPunchLow = attackAction === 'punchL' ? punchSnap : 0;
      const rPunchLow = attackAction === 'punchR' ? punchSnap : 0;
      leftArm.shoulder.rotation.set(
        hasL ? 1.55 + (twoArms ? pull * 0.72 : pull * 0.85) + lPunchLow * 0.45 - (attackAction === 'punchL' ? punchWind * 0.45 : 0) : 0,
        0,
        -0.38 + lPunchLow * 0.22
      );
      rightArm.shoulder.rotation.set(
        hasR ? 1.55 + (twoArms ? -pull * 0.72 : pull * 0.85) + rPunchLow * 0.45 - (attackAction === 'punchR' ? punchWind * 0.45 : 0) : 0,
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
    if (grabReach > 0 && kneel < 0.1) {
      // Deep athletic bend-down crouch toward the player on the ground!
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, -4.15, grabReach);
    }
    if (buckle > 0) {
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, -5.85, easeOutCubic(buckle));
    }
    if (trip > 0) {
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, 0.72, easeOutCubic(trip));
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
    const targetBodyRotX = fall > 0 ? fallRotX : trip > 0 ? tripRotX : specialRotX !== 0 ? specialRotX : diveRotX;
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

    const targetLHipX = THREE.MathUtils.lerp(THREE.MathUtils.lerp(lHipBuckle, 1.12, kneel), 0.04, fall);
    const targetRHipX = THREE.MathUtils.lerp(THREE.MathUtils.lerp(rHipBuckle, 1.12, kneel), 0.04, fall);
    const targetLHipZ = freeFall ? -0.22 : buckle * -0.28;
    const targetRHipZ = freeFall ? 0.22 : buckle * 0.28;
    const targetLKneeX = THREE.MathUtils.lerp(THREE.MathUtils.lerp(lKneeBuckle, -2.42, kneel), -0.08, fall);
    const targetRKneeX = THREE.MathUtils.lerp(THREE.MathUtils.lerp(rKneeBuckle, -2.42, kneel), -0.08, fall);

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
      -0.56,
      kneel
    );
    const buckledTorsoX = buckle > 0 ? THREE.MathUtils.lerp(baseTorsoX, -0.45, buckle) : baseTorsoX;
    const slumpedTorsoX = THREE.MathUtils.lerp(buckledTorsoX, -1.08, slump);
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
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 2.28, eatLift);
      lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, 0.46, eatLift);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 1.12, eatLift);
    } else if (attackAction === 'eatR') {
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 2.28, eatLift);
      rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, -0.46, eatLift);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 1.12, eatLift);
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
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lShoulderX, 0.26, kneel), 0.85, slump);
    const rSX = holdR
      ? 0.92
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rShoulderX, 0.26, kneel), 0.85, slump);
    const targetLShX = THREE.MathUtils.lerp(lSX, 0.16, holdL ? 0 : fall);
    const targetRShX = THREE.MathUtils.lerp(rSX, 0.16, holdR ? 0 : fall);
    const targetLShZ = holdL
      ? -0.26
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lShoulderZ, -0.1, kneel), -0.44, fall);
    const targetRShZ = holdR
      ? 0.26
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rShoulderZ, 0.1, kneel), 0.44, fall);
    const targetLElbX = holdL
      ? 1.05
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lElbowX, 0.26, kneel), 0.14, fall);
    const targetRElbX = holdR
      ? 1.05
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rElbowX, 0.26, kneel), 0.14, fall);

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
      -0.32,
      kneel
    );
    const slumpedHeadX = THREE.MathUtils.lerp(baseHeadX, -0.68, slump);
    const targetHeadX = THREE.MathUtils.lerp(slumpedHeadX, 0.04, fall);
    const targetHeadY =
      (isPinnedDown ? pinHit1 * 0.72 - pinHit2 * 0.72 + Math.sin(p.time * 8.5) * 0.08 : Math.sin(p.time * 0.9) * 0.04 * (1 - kneel)) -
      punchTwist * 0.55 -
      throwTwist * 0.45 +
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

    // ── SILKY SMOOTH POSE INTERPOLATION (faster during explosive attacks, smooth on stance change!) ──
    const isAttacking = attackAction !== 'none';
    const stanceDamp = isAttacking ? 18 : blocking ? 14 : 7.5;
    const legDamp = isAttacking ? 16 : 9.5;
    const dtSafe = Math.max(0.001, p.dt);
    if (!smPoseInitialized) {
      smPoseInitialized = true;
      smBodyY = targetBodyY;
      smBodyRotX = targetBodyRotX;
      smBodyRotZ = targetBodyRotZ;
      smTorsoX = targetTorsoX;
      smTorsoY = targetTorsoY;
      smLShX = targetLShX;
      smLShZ = targetLShZ;
      smLElbX = targetLElbX;
      smRShX = targetRShX;
      smRShZ = targetRShZ;
      smRElbX = targetRElbX;
      smLHipX = targetLHipX;
      smRHipX = targetRHipX;
      smLHipZ = targetLHipZ;
      smRHipZ = targetRHipZ;
      smLKneeX = targetLKneeX;
      smRKneeX = targetRKneeX;
      smHeadX = targetHeadX;
      smHeadY = targetHeadY;
      smJawX = targetJawX;
      smHairBackX = targetHairBackX;
    } else {
      smBodyY = THREE.MathUtils.damp(smBodyY, targetBodyY, legDamp, dtSafe);
      smBodyRotX = THREE.MathUtils.damp(smBodyRotX, targetBodyRotX, stanceDamp, dtSafe);
      smBodyRotZ = THREE.MathUtils.damp(smBodyRotZ, targetBodyRotZ, stanceDamp, dtSafe);
      smTorsoX = THREE.MathUtils.damp(smTorsoX, targetTorsoX, stanceDamp, dtSafe);
      smTorsoY = THREE.MathUtils.damp(smTorsoY, targetTorsoY, stanceDamp, dtSafe);
      smLShX = THREE.MathUtils.damp(smLShX, targetLShX, stanceDamp, dtSafe);
      smLShZ = THREE.MathUtils.damp(smLShZ, targetLShZ, stanceDamp, dtSafe);
      smLElbX = THREE.MathUtils.damp(smLElbX, targetLElbX, stanceDamp, dtSafe);
      smRShX = THREE.MathUtils.damp(smRShX, targetRShX, stanceDamp, dtSafe);
      smRShZ = THREE.MathUtils.damp(smRShZ, targetRShZ, stanceDamp, dtSafe);
      smRElbX = THREE.MathUtils.damp(smRElbX, targetRElbX, stanceDamp, dtSafe);
      smLHipX = THREE.MathUtils.damp(smLHipX, targetLHipX, legDamp, dtSafe);
      smRHipX = THREE.MathUtils.damp(smRHipX, targetRHipX, legDamp, dtSafe);
      smLHipZ = THREE.MathUtils.damp(smLHipZ, targetLHipZ, legDamp, dtSafe);
      smRHipZ = THREE.MathUtils.damp(smRHipZ, targetRHipZ, legDamp, dtSafe);
      smLKneeX = THREE.MathUtils.damp(smLKneeX, targetLKneeX, legDamp, dtSafe);
      smRKneeX = THREE.MathUtils.damp(smRKneeX, targetRKneeX, legDamp, dtSafe);
      smHeadX = THREE.MathUtils.damp(smHeadX, targetHeadX, stanceDamp, dtSafe);
      smHeadY = THREE.MathUtils.damp(smHeadY, targetHeadY, stanceDamp, dtSafe);
      smJawX = THREE.MathUtils.damp(smJawX, targetJawX, 16, dtSafe);
      smHairBackX = THREE.MathUtils.damp(smHairBackX, targetHairBackX, 10, dtSafe);
    }

    body.position.y = smBodyY;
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
    updatePose,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
