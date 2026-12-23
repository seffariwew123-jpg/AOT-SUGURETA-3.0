import * as THREE from 'three';
import { PartState, TitanPartKey } from './types';
import { TitanPoseParams, TitanRig } from './titan';
import { computeCrawlTargets } from './titanMath';

function mulberry32(seed: number) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sculpted hardened bone/keratin armor texture (color + bump + roughness).
 * Matte ceramic bone finish with subtle organic layering, faint striations, and soft edge depth —
 * NO brick grid seams, NO vertical muscle stripes, NO shiny flat plastic!
 */
function makeArmorPlateTextureSet(
  seed: number,
  baseRGB: [number, number, number],
  darkRGB: [number, number, number],
  hiRGB: [number, number, number]
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 512;
  const rng = mulberry32(seed);

  const cColor = document.createElement('canvas');
  cColor.width = cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const btx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = cRough.height = size;
  const rtx = cRough.getContext('2d')!;

  // Rich warm bone/keratin base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, `rgb(${Math.min(255, baseRGB[0] + 14)},${Math.min(255, baseRGB[1] + 12)},${Math.min(255, baseRGB[2] + 8)})`);
  baseGrad.addColorStop(0.5, `rgb(${baseRGB[0]},${baseRGB[1]},${baseRGB[2]})`);
  baseGrad.addColorStop(1, `rgb(${Math.max(0, baseRGB[0] - 18)},${Math.max(0, baseRGB[1] - 17)},${Math.max(0, baseRGB[2] - 14)})`);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  btx.fillStyle = 'rgb(146,146,146)';
  btx.fillRect(0, 0, size, size);
  // Natural matte bone roughness (~0.72) so armor reads solid & heavy, never plastic
  rtx.fillStyle = 'rgb(184,184,184)';
  rtx.fillRect(0, 0, size, size);

  // Subtle broad organic keratin mottling & contour shading
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 34 + rng() * 96;
    const bright = rng() > 0.46;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = bright ? hiRGB : darkRGB;
    g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${0.07 + rng() * 0.09})`);
    g.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bg = btx.createRadialGradient(x, y, 0, x, y, r);
    const bv = bright ? 168 : 118;
    bg.addColorStop(0, `rgba(${bv},${bv},${bv},0.16)`);
    bg.addColorStop(1, `rgba(${bv},${bv},${bv},0)`);
    btx.fillStyle = bg;
    btx.beginPath();
    btx.arc(x, y, r, 0, Math.PI * 2);
    btx.fill();

    const rg = rtx.createRadialGradient(x, y, 0, x, y, r);
    const rv = bright ? 166 : 206;
    rg.addColorStop(0, `rgba(${rv},${rv},${rv},0.16)`);
    rg.addColorStop(1, `rgba(${rv},${rv},${rv},0)`);
    rtx.fillStyle = rg;
    rtx.beginPath();
    rtx.arc(x, y, r, 0, Math.PI * 2);
    rtx.fill();
  }

  // Soft curved keratin growth sheen (very faint, diagonal, organic — never grid or muscle stripes)
  for (let i = 0; i < 42; i++) {
    const sy = rng() * size;
    const amp = 10 + rng() * 20;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.bezierCurveTo(size * 0.33, sy + amp, size * 0.66, sy - amp, size, sy + (rng() - 0.5) * 16);
    ctx.strokeStyle = i % 2 === 0
      ? `rgba(${hiRGB[0]},${hiRGB[1]},${hiRGB[2]},0.08)`
      : `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},0.09)`;
    ctx.lineWidth = 4 + rng() * 8;
    ctx.stroke();

    btx.beginPath();
    btx.moveTo(0, sy);
    btx.bezierCurveTo(size * 0.33, sy + amp, size * 0.66, sy - amp, size, sy + (rng() - 0.5) * 16);
    btx.strokeStyle = i % 2 === 0 ? 'rgba(164,164,164,0.14)' : 'rgba(124,124,124,0.14)';
    btx.lineWidth = 3 + rng() * 6;
    btx.stroke();
  }

  // Fine matte mineral grain so close-ups feel rugged and sculpted
  for (let i = 0; i < 1600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const sz = 1 + rng() * 2.2;
    const isDark = rng() > 0.48;
    ctx.fillStyle = isDark
      ? `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},${0.05 + rng() * 0.08})`
      : `rgba(${hiRGB[0]},${hiRGB[1]},${hiRGB[2]},${0.04 + rng() * 0.07})`;
    ctx.fillRect(x, y, sz, sz);

    const bval = isDark ? 124 : 162;
    btx.fillStyle = `rgb(${bval},${bval},${bval})`;
    btx.fillRect(x, y, sz, sz);
  }

  // Soft perimeter ambient occlusion framing each sculpted plate (gives crisp silhouette without brick grid!)
  const edgeW = 34;
  const topAO = ctx.createLinearGradient(0, 0, 0, edgeW);
  topAO.addColorStop(0, `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},0.34)`);
  topAO.addColorStop(1, `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},0)`);
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, size, edgeW);
  const botAO = ctx.createLinearGradient(0, size, 0, size - edgeW);
  botAO.addColorStop(0, `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},0.38)`);
  botAO.addColorStop(1, `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},0)`);
  ctx.fillStyle = botAO;
  ctx.fillRect(0, size - edgeW, size, edgeW);
  const leftAO = ctx.createLinearGradient(0, 0, edgeW, 0);
  leftAO.addColorStop(0, `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},0.32)`);
  leftAO.addColorStop(1, `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},0)`);
  ctx.fillStyle = leftAO;
  ctx.fillRect(0, 0, edgeW, size);
  const rightAO = ctx.createLinearGradient(size, 0, size - edgeW, 0);
  rightAO.addColorStop(0, `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},0.32)`);
  rightAO.addColorStop(1, `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},0)`);
  ctx.fillStyle = rightAO;
  ctx.fillRect(size - edgeW, 0, edgeW, size);

  // Subtle chamfer highlight just inside the AO border
  ctx.strokeStyle = `rgba(${hiRGB[0]},${hiRGB[1]},${hiRGB[2]},0.22)`;
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, size - 20, size - 20);
  btx.strokeStyle = 'rgb(178,178,178)';
  btx.lineWidth = 5;
  btx.strokeRect(10, 10, size - 20, size - 20);

  // Light battle scuffs (natural wear, never cracked bricks)
  for (let s = 0; s < 16; s++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const len = 16 + rng() * 44;
    const ang = (rng() - 0.5) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.strokeStyle = s % 3 === 0
      ? `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},0.22)`
      : `rgba(${hiRGB[0]},${hiRGB[1]},${hiRGB[2]},0.22)`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    btx.beginPath();
    btx.moveTo(sx, sy);
    btx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    btx.strokeStyle = 'rgb(106,106,106)';
    btx.lineWidth = 1.2;
    btx.stroke();
  }

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  return { map, bumpMap, roughnessMap };
}

/** Procedural deep crimson exposed striated muscle texture (contrasts sharply against matte bone armor) */
function makeArmoredMuscleTexture(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const rng = mulberry32(9081);

  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const cb = document.createElement('canvas');
  cb.width = cb.height = size;
  const btx = cb.getContext('2d')!;

  ctx.fillStyle = '#6f1116';
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = '#707070';
  btx.fillRect(0, 0, size, size);

  for (let i = 0; i < 84; i++) {
    const x = (i / 84) * size + (rng() - 0.5) * 2;
    const w = 1.5 + rng() * 3.0;
    ctx.fillStyle = i % 2 === 0 ? '#9c1f27' : '#40070b';
    ctx.globalAlpha = 0.42 + (i % 3) * 0.14;
    ctx.fillRect(x, 0, w, size);

    btx.fillStyle = i % 2 === 0 ? '#bcbcbc' : '#2e2e2e';
    btx.globalAlpha = 0.55;
    btx.fillRect(x, 0, w, size);
  }
  ctx.globalAlpha = 0.22;
  for (let j = 0; j < 28; j++) {
    ctx.fillStyle = '#e7b8a8';
    ctx.fillRect(rng() * size, 0, 1.0 + rng() * 0.8, size);
  }
  ctx.globalAlpha = 1;
  btx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(cb);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/** Cropped spiky silver-white hair texture */
function makeSilverHairTexture(): THREE.CanvasTexture {
  const size = 128;
  const rng = mulberry32(4417);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cfc9bc';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#eeebe3' : '#8c8679';
    ctx.globalAlpha = 0.32 + rng() * 0.25;
    ctx.fillRect((i / 64) * size, 0, 1.5 + rng() * 1.5, size);
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
const easeInOutCubic = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};
const easeOutBack = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
};
const smoothRange = (v: number, a: number, b: number) => {
  const t = THREE.MathUtils.clamp((v - a) / Math.max(0.0001, b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Heavy, hulking 30m Armored Titan Rig (Reiner Braun):
 *  - Thick, broad V-taper armored silhouette with massive layered boulder pauldrons
 *  - Hardened polygonal keratin/bone ceramic armor plates (NOT muscle-striped!) over crimson striated muscle
 *  - Full 4-stage Transformation growth animation (skeleton -> muscle -> snapping armor plates)
 *  - Grounded 2-phase Collapse-to-Ground & Lie-Down Exit (NEVER sinks underground!) + smooth ash dissolution
 *  - Breakable rear lower-leg armor plates (T unlocks Shift sprint AND Z Armored Charge!)
 *  - Hand-to-mouth eating kinematics, Z charge pose (right arm raised forward, left arm swept behind back)
 */
export function createArmoredTitanRig(): TitanRig {
  // Exact 30m height matching Attack Titan (16.04 * 2.9 = 46.516 world units!)
  const LOCAL_TOP_HEIGHT = 16.74;
  const SCALE = 46.516 / LOCAL_TOP_HEIGHT; // ~2.779 -> matches Attack Titan 30m height identically!
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const armorLight = makeArmorPlateTextureSet(1031, [206, 190, 148], [118, 102, 72], [236, 224, 190]);
  const armorDark = makeArmorPlateTextureSet(2273, [172, 154, 114], [88, 74, 50], [210, 194, 156]);
  const muscleMaps = makeArmoredMuscleTexture();
  const hairTex = makeSilverHairTexture();
  textures.push(
    armorLight.map,
    armorLight.bumpMap,
    armorLight.roughnessMap,
    armorDark.map,
    armorDark.bumpMap,
    armorDark.roughnessMap,
    muscleMaps.map,
    muscleMaps.bumpMap,
    hairTex
  );

  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#e6dfd0', roughness: 0.78, metalness: 0.04 })
  );
  const armorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: armorLight.map,
      bumpMap: armorLight.bumpMap,
      bumpScale: 0.085,
      roughnessMap: armorLight.roughnessMap,
      roughness: 0.72,
      metalness: 0.05,
    })
  );
  const armorShadowMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: armorDark.map,
      bumpMap: armorDark.bumpMap,
      bumpScale: 0.095,
      roughnessMap: armorDark.roughnessMap,
      roughness: 0.76,
      metalness: 0.06,
    })
  );
  const armorTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f2e8d2',
      map: armorLight.map,
      bumpMap: armorLight.bumpMap,
      bumpScale: 0.065,
      roughnessMap: armorLight.roughnessMap,
      roughness: 0.7,
      metalness: 0.08,
    })
  );
  const armorCreviceMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#3b2e20', roughness: 0.92, metalness: 0.06 })
  );
  const muscleMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: muscleMaps.map,
      bumpMap: muscleMaps.bumpMap,
      bumpScale: 0.08,
      roughness: 0.36,
      metalness: 0.08,
    })
  );
  const muscleBrightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#a31f27',
      map: muscleMaps.map,
      bumpMap: muscleMaps.bumpMap,
      bumpScale: 0.06,
      roughness: 0.32,
      metalness: 0.08,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({ map: hairTex, roughness: 0.82, metalness: 0.02 })
  );
  const socketDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1b0406', roughness: 0.94, metalness: 0.02 })
  );
  const eyeGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fef08a' }));
  const mouthCavityMat = trackMat(new THREE.MeshBasicMaterial({ color: '#170203' }));
  const teethMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#efeae0', roughness: 0.34, metalness: 0.05 })
  );
  const stumpBloodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#8a0f17',
      emissive: '#3b0508',
      emissiveIntensity: 0.38,
      roughness: 0.34,
      metalness: 0.1,
    })
  );
  const rearPlateAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: armorDark.map,
      bumpMap: armorDark.bumpMap,
      bumpScale: 0.09,
      roughnessMap: armorDark.roughnessMap,
      roughness: 0.74,
      metalness: 0.08,
      emissive: '#78350f',
      emissiveIntensity: 0.08,
    })
  );

  interface LayerEntry {
    obj: THREE.Object3D;
    layer: 'bone' | 'muscle' | 'skin';
    part: TitanPartKey;
    distFromChest: number; // 0 = chest core, 1 = head/hands/feet (used for formation wave!)
    heightNorm: number; // 0 = feet, 1 = head (used for dissolution wave!)
    baseScale: THREE.Vector3;
    basePos: THREE.Vector3;
    baseRot: THREE.Euler;
    baseCaptured: boolean;
    fallSeed: number;
    isShellPlate?: boolean;
    // Simple real per-bone world physics state (used ONLY during Stage 2 skeleton decay!)
    detached: boolean;
    settled: boolean;
    detachTime: number;
    physPos: THREE.Vector3;
    physVel: THREE.Vector3;
    physQuat: THREE.Quaternion;
    physRotVel: THREE.Vector3;
  }
  const layers: LayerEntry[] = [];
  const _wPos = new THREE.Vector3();
  const _wQuat = new THREE.Quaternion();
  const _parentQ = new THREE.Quaternion();
  const _deltaQ = new THREE.Quaternion();
  const _rotAxis = new THREE.Vector3();

  const registerLayer = <T extends THREE.Object3D>(
    obj: T,
    layer: 'bone' | 'muscle' | 'skin',
    heightNorm: number,
    part: TitanPartKey,
    distFromChest: number,
    isShellPlate = false
  ): T => {
    layers.push({
      obj,
      layer,
      part,
      distFromChest: THREE.MathUtils.clamp(distFromChest, 0, 1),
      heightNorm: THREE.MathUtils.clamp(heightNorm, 0, 1),
      baseScale: obj.scale.clone(),
      basePos: obj.position.clone(),
      baseRot: obj.rotation.clone(),
      baseCaptured: false,
      fallSeed: layers.length * 1.6180339,
      isShellPlate,
      detached: false,
      settled: false,
      detachTime: -1,
      physPos: new THREE.Vector3(),
      physVel: new THREE.Vector3(),
      physQuat: new THREE.Quaternion(),
      physRotVel: new THREE.Vector3(),
    });
    return obj;
  };

  const makeBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    layer: 'bone' | 'muscle' | 'skin',
    heightNorm: number,
    part: TitanPartKey,
    distFromChest: number,
    isShellPlate = false
  ): THREE.Mesh => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    registerLayer(mesh, layer, heightNorm, part, distFromChest, isShellPlate);
    return mesh;
  };

  // ── PELVIS & WAIST (heavier, wider armored hips!) ──
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 7.4, 0);
  body.add(pelvis);

  // Pelvis iliac bone core + solid hip socket bone bridges connecting femurs seamlessly!
  const pelvisBone = makeBox(3.15, 1.38, 1.65, boneMat, 'bone', 0.48, 'lowerTorso', 0.22);
  pelvis.add(pelvisBone);
  const sacrumBone = makeBox(1.1, 1.15, 0.9, boneMat, 'bone', 0.5, 'lowerTorso', 0.2);
  sacrumBone.position.set(0, 0.55, 0.34);
  pelvis.add(sacrumBone);
  for (const s of [-1, 1] as const) {
    const hipSocketBone = makeBox(0.95, 0.95, 0.95, boneMat, 'bone', 0.45, 'lowerTorso', 0.26);
    hipSocketBone.position.set(s * 1.32, -0.44, 0);
    pelvis.add(hipSocketBone);
  }

  const pelvisMuscle = makeBox(3.45, 1.68, 2.1, muscleMat, 'muscle', 0.48, 'lowerTorso', 0.24);
  pelvisMuscle.position.set(0, 0.05, 0);
  pelvis.add(pelvisMuscle);

  // Sleek armored groin shield exposing crimson hip flexors on both sides
  const groinPlate = makeBox(1.22, 1.88, 2.32, armorMat, 'skin', 0.48, 'lowerTorso', 0.28, true);
  groinPlate.position.set(0, -0.08, -0.04);
  pelvis.add(groinPlate);
  const groinCrest = makeBox(0.72, 1.56, 0.36, armorTrimMat, 'skin', 0.48, 'lowerTorso', 0.3, true);
  groinCrest.position.set(0, -0.1, -1.12);
  pelvis.add(groinCrest);

  for (const s of [-1, 1] as const) {
    const hipPlate = makeBox(1.04, 1.34, 2.2, armorShadowMat, 'skin', 0.48, 'lowerTorso', 0.3, true);
    hipPlate.position.set(s * 1.56, 0.16, 0);
    hipPlate.rotation.z = s * 0.1;
    pelvis.add(hipPlate);

    const hipFlank = makeBox(0.45, 0.95, 1.75, armorTrimMat, 'skin', 0.5, 'lowerTorso', 0.32, true);
    hipFlank.position.set(s * 1.98, 0.24, -0.05);
    hipFlank.rotation.z = s * 0.14;
    pelvis.add(hipFlank);
  }

  // ── UPPER BODY (Massive hulking V-taper armored torso!) ──
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.85, 0);
  pelvis.add(upperBody);

  // ── CONNECTED ANATOMICAL SKELETON (matches Attack & Female Titans — ZERO floating bones!) ──
  // Continuous lumbar -> thoracic -> cervical spine vertebrae bridging pelvis straight into skull base!
  for (let i = 0; i < 6; i++) {
    const hNorm = 0.52 + (i / 5) * 0.2;
    const vert = makeBox(0.68, 0.5, 0.64, boneMat, 'bone', hNorm, 'upperTorso', Math.abs(i - 2) * 0.04);
    vert.position.set(0, -0.25 + i * 0.66, 0.36);
    upperBody.add(vert);
  }
  const neckVertSpecs = [
    { y: 3.68, z: 0.32, w: 0.66, h: 0.54, d: 0.62, hN: 0.75 },
    { y: 4.3, z: 0.24, w: 0.64, h: 0.56, d: 0.6, hN: 0.78 },
    { y: 4.92, z: 0.14, w: 0.62, h: 0.56, d: 0.58, hN: 0.82 },
    { y: 5.54, z: 0.04, w: 0.6, h: 0.58, d: 0.56, hN: 0.85 },
    { y: 6.14, z: -0.04, w: 0.62, h: 0.6, d: 0.58, hN: 0.88 },
    { y: 6.66, z: -0.06, w: 0.68, h: 0.52, d: 0.64, hN: 0.9 },
  ];
  for (const nv of neckVertSpecs) {
    const vert = makeBox(nv.w, nv.h, nv.d, boneMat, 'bone', nv.hN, 'upperTorso', 0.14);
    vert.position.set(0, nv.y, nv.z);
    upperBody.add(vert);
  }

  // Front sternum plate linking ribcage arches
  const sternumBone = makeBox(0.66, 2.72, 0.38, boneMat, 'bone', 0.7, 'upperTorso', 0.02);
  sternumBone.position.set(0, 3.42, -0.92);
  upperBody.add(sternumBone);

  // 6 pairs of proper arched hollow ribs connecting spine -> sternum (like Attack/Female!)
  for (let r = 0; r < 6; r++) {
    const ry = 1.98 + r * 0.52;
    const rw = 1.66 + Math.sin((r / 5) * Math.PI * 0.82) * 0.5;
    const hNorm = 0.59 + (r / 5) * 0.2;
    const ribDist = 0.05 + Math.abs(r - 3) * 0.03;
    for (const s of [-1, 1] as const) {
      const ribFront = makeBox(rw, 0.26, 0.28, boneMat, 'bone', hNorm, 'upperTorso', ribDist);
      ribFront.position.set(s * rw * 0.5, ry, -0.84);
      upperBody.add(ribFront);

      const ribSide = makeBox(0.28, 0.26, 1.38, boneMat, 'bone', hNorm, 'upperTorso', ribDist + 0.03);
      ribSide.position.set(s * rw * 0.94, ry, -0.18);
      upperBody.add(ribSide);

      const ribBack = makeBox(rw * 0.92, 0.26, 0.28, boneMat, 'bone', hNorm, 'upperTorso', ribDist + 0.04);
      ribBack.position.set(s * rw * 0.46, ry, 0.44);
      upperBody.add(ribBack);
    }
  }

  // Wide collarbones, scapulae & shoulder joint bridges connecting torso rigidly to arms!
  for (const s of [-1, 1] as const) {
    const clav = makeBox(3.45, 0.34, 0.34, boneMat, 'bone', 0.82, 'upperTorso', 0.14);
    clav.position.set(s * 1.65, 4.62, -0.44);
    clav.rotation.y = -s * 0.16;
    clav.rotation.z = s * 0.04;
    upperBody.add(clav);

    const scapula = makeBox(1.85, 1.12, 0.3, boneMat, 'bone', 0.78, 'upperTorso', 0.16);
    scapula.position.set(s * 2.1, 4.12, 0.52);
    scapula.rotation.y = s * 0.18;
    upperBody.add(scapula);

    const shoulderBridge = makeBox(1.08, 1.06, 1.08, boneMat, 'bone', 0.8, 'upperTorso', 0.22);
    shoulderBridge.position.set(s * 3.05, 4.55, 0);
    upperBody.add(shoulderBridge);
  }

  // Deep crimson exposed abdominal & massive chest core
  const absCore = makeBox(3.32, 2.55, 2.08, muscleMat, 'muscle', 0.58, 'lowerTorso', 0.14);
  absCore.position.set(0, 1.24, 0);
  upperBody.add(absCore);

  const chestCore = makeBox(4.78, 3.24, 2.68, muscleMat, 'muscle', 0.72, 'upperTorso', 0.05);
  chestCore.position.set(0, 3.82, 0);
  upperBody.add(chestCore);

  // 6 Thick Segmented Armored Abs plates + beveled seam ridges
  for (let row = 0; row < 3; row++) {
    const ry = 0.72 + row * 0.72;
    for (const s of [-1, 1] as const) {
      const abPlate = makeBox(1.16, 0.58, 0.48, armorMat, 'skin', 0.56 + row * 0.04, 'lowerTorso', 0.2 + row * 0.04, true);
      abPlate.position.set(s * 0.66, ry, -1.06);
      abPlate.rotation.z = s * -0.05;
      abPlate.rotation.x = 0.05;
      upperBody.add(abPlate);
    }
  }
  // Rib/oblique armor buttresses flanking waist
  for (const s of [-1, 1] as const) {
    const oblique = makeBox(0.92, 2.28, 1.98, armorShadowMat, 'skin', 0.58, 'lowerTorso', 0.22, true);
    oblique.position.set(s * 1.66, 1.46, 0.1);
    oblique.rotation.z = s * 0.15;
    upperBody.add(oblique);
  }

  // Massive Broad Overlapping Armored Pectoral Slabs + subtle dark crimson sternum muscle seam!
  const sternumPlate = makeBox(0.38, 1.55, 0.36, muscleBrightMat, 'muscle', 0.74, 'upperTorso', 0.1);
  sternumPlate.position.set(0, 3.88, -1.24);
  upperBody.add(sternumPlate);

  for (const s of [-1, 1] as const) {
    const pecMain = makeBox(2.4, 1.62, 0.84, armorMat, 'skin', 0.75, 'upperTorso', 0.14, true);
    pecMain.position.set(s * 1.38, 4.14, -1.32);
    pecMain.rotation.z = s * -0.08;
    pecMain.rotation.x = 0.08;
    upperBody.add(pecMain);

    const pecCrest = makeBox(1.94, 0.42, 0.32, armorTrimMat, 'skin', 0.78, 'upperTorso', 0.16, true);
    pecCrest.position.set(s * 1.42, 4.66, -1.64);
    pecCrest.rotation.z = s * -0.12;
    upperBody.add(pecCrest);

    const pecLower = makeBox(2.2, 0.8, 0.68, armorShadowMat, 'skin', 0.68, 'upperTorso', 0.16, true);
    pecLower.position.set(s * 1.24, 3.08, -1.2);
    pecLower.rotation.z = s * -0.1;
    upperBody.add(pecLower);

    // Massive sloped collarbone / trapezius armor buttresses
    const trapArmor = makeBox(2.12, 1.12, 2.24, armorMat, 'skin', 0.83, 'upperTorso', 0.24, true);
    trapArmor.position.set(s * 1.84, 5.26, 0.08);
    trapArmor.rotation.z = s * -0.28;
    upperBody.add(trapArmor);

    const neckCollar = makeBox(1.22, 0.52, 1.68, armorShadowMat, 'skin', 0.85, 'upperTorso', 0.28, true);
    neckCollar.position.set(s * 1.12, 5.58, 0.16);
    neckCollar.rotation.z = s * -0.34;
    upperBody.add(neckCollar);

    // Heavy red exposed neck tendons framing throat
    const tendon = makeBox(0.32, 1.38, 0.32, muscleBrightMat, 'muscle', 0.83, 'upperTorso', 0.24);
    tendon.position.set(s * 0.68, 5.52, -0.88);
    tendon.rotation.z = s * 0.26;
    upperBody.add(tendon);
  }

  // Heavy Layered Back, Spine & Nape Armor Plates
  const backPlateL = makeBox(2.22, 3.02, 0.82, armorMat, 'skin', 0.74, 'upperTorso', 0.18, true);
  backPlateL.position.set(-1.32, 3.9, 1.34);
  backPlateL.rotation.y = -0.06;
  upperBody.add(backPlateL);
  const backPlateR = makeBox(2.22, 3.02, 0.82, armorMat, 'skin', 0.74, 'upperTorso', 0.18, true);
  backPlateR.position.set(1.32, 3.9, 1.34);
  backPlateR.rotation.y = 0.06;
  upperBody.add(backPlateR);
  const backCenterSeam = makeBox(0.56, 2.95, 0.64, armorCreviceMat, 'muscle', 0.73, 'upperTorso', 0.12);
  backCenterSeam.position.set(0, 3.88, 1.24);
  upperBody.add(backCenterSeam);

  // Armored spinal ridge fins down the center back
  for (let sp = 0; sp < 5; sp++) {
    const fin = makeBox(0.46, 0.44, 0.38, armorTrimMat, 'skin', 0.56 + sp * 0.055, 'upperTorso', 0.2, true);
    fin.position.set(0, 1.1 + sp * 0.84, 1.36 + (sp > 2 ? 0.16 : 0.02));
    fin.rotation.x = 0.18;
    upperBody.add(fin);
  }

  const napePlate = makeBox(1.42, 1.14, 0.68, armorShadowMat, 'skin', 0.84, 'upperTorso', 0.28, true);
  napePlate.position.set(0, 5.36, 1.32);
  upperBody.add(napePlate);

  // Break-open Nape & Spine Exit Cavity (splits armor flaps open cleanly revealing glowing inner flesh/spine!)
  const napeSlitGroup = new THREE.Group();
  napeSlitGroup.position.set(0, 5.34, 1.48);
  napeSlitGroup.visible = false;
  upperBody.add(napeSlitGroup);

  const napeCavityMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#5f090e',
      emissive: '#991b1b',
      emissiveIntensity: 0.72,
      roughness: 0.4,
    })
  );
  const slitBackingGeo = new THREE.BoxGeometry(1.1, 1.38, 0.24);
  geometries.push(slitBackingGeo);
  const slitBacking = new THREE.Mesh(slitBackingGeo, napeCavityMat);
  slitBacking.position.set(0, 0, -0.06);
  napeSlitGroup.add(slitBacking);

  const slitSpineGeo = new THREE.BoxGeometry(0.24, 1.32, 0.22);
  geometries.push(slitSpineGeo);
  const slitSpine = new THREE.Mesh(slitSpineGeo, boneMat);
  slitSpine.position.set(0, 0, -0.01);
  napeSlitGroup.add(slitSpine);

  const slitLipGeo = new THREE.BoxGeometry(0.54, 1.38, 0.34);
  geometries.push(slitLipGeo);
  const slitLipL = new THREE.Mesh(slitLipGeo, armorShadowMat);
  slitLipL.position.set(-0.26, 0, 0.14);
  napeSlitGroup.add(slitLipL);
  const slitLipR = new THREE.Mesh(slitLipGeo, armorShadowMat);
  slitLipR.position.set(0.26, 0, 0.14);
  napeSlitGroup.add(slitLipR);

  const slitGlowLight = new THREE.PointLight('#ff5a36', 0, 14, 1.6);
  slitGlowLight.position.set(0, 0.05, 0.55);
  napeSlitGroup.add(slitGlowLight);

  // Thick Muscular Red Neck Base
  const neckMuscle = makeBox(1.78, 1.26, 1.66, muscleMat, 'muscle', 0.84, 'head', 0.28);
  neckMuscle.position.set(0, 5.6, -0.06);
  upperBody.add(neckMuscle);

  // Sockets matching TitanRig
  const chestSocket = new THREE.Object3D();
  chestSocket.position.set(0, 3.75, -1.1);
  upperBody.add(chestSocket);
  const lowerTorsoSocket = new THREE.Object3D();
  lowerTorsoSocket.position.set(0, 1.2, 0);
  upperBody.add(lowerTorsoSocket);
  const napeSocket = new THREE.Object3D();
  napeSocket.position.set(0, 5.35, 1.62);
  upperBody.add(napeSocket);
  const napeSeatSocket = new THREE.Object3D();
  napeSeatSocket.position.set(0, 5.35, 0.5);
  upperBody.add(napeSeatSocket);
  const napePeekSocket = new THREE.Object3D();
  napePeekSocket.position.set(0, 5.42, 1.24);
  upperBody.add(napePeekSocket);
  const exitSocket = new THREE.Object3D();
  exitSocket.position.set(0, 6.4, 2.4);
  upperBody.add(exitSocket);
  const insideCamSocket = new THREE.Object3D();
  insideCamSocket.position.set(0, 5.3, 0.6);
  upperBody.add(insideCamSocket);

  // ── HEAD (Square imposing Armored Titan head — sculpted bone mask, recessed glowing eyes, spiky silver hair!) ──
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 6.1, -0.08);
  upperBody.add(headGroup);

  // Inner skull bone (kept cleanly above the mouth cavity so the open jaw reveals a dark throat!)
  const skullBone = makeBox(1.76, 1.46, 1.72, boneMat, 'bone', 0.91, 'head', 0.36);
  skullBone.position.set(0, 1.24, 0.08);
  headGroup.add(skullBone);

  // Inner crimson muscle skull core (raised above mouth opening so nothing blocks the gaping throat!)
  const headMuscle = makeBox(2.04, 1.56, 1.98, muscleMat, 'muscle', 0.91, 'head', 0.42);
  headMuscle.position.set(0, 1.28, 0.08);
  headGroup.add(headMuscle);

  // Heavy cranial bone helmet/mask
  const headBackArmor = makeBox(2.24, 1.66, 1.38, armorMat, 'skin', 0.93, 'head', 0.52, true);
  headBackArmor.position.set(0, 1.24, 0.46);
  headGroup.add(headBackArmor);

  const eyeLids: THREE.Mesh[] = [];
  for (const s of [-1, 1] as const) {
    // Angled heavy brow armor plates
    const browPlate = makeBox(0.96, 0.5, 0.66, armorMat, 'skin', 0.95, 'head', 0.54, true);
    browPlate.position.set(s * 0.66, 1.54, -0.84);
    browPlate.rotation.z = s * 0.24;
    headGroup.add(browPlate);

    // Flared cheekbone armor plates
    const cheekPlate = makeBox(0.84, 0.74, 1.34, armorMat, 'skin', 0.9, 'head', 0.54, true);
    cheekPlate.position.set(s * 0.78, 0.9, -0.36);
    cheekPlate.rotation.y = s * -0.16;
    headGroup.add(cheekPlate);

    // Armored jaw-temple ridge accent
    const cheekRidge = makeBox(0.28, 0.58, 0.88, armorTrimMat, 'skin', 0.9, 'head', 0.56, true);
    cheekRidge.position.set(s * 1.12, 0.96, -0.14);
    cheekRidge.rotation.z = s * -0.12;
    headGroup.add(cheekRidge);

    // Deep recessed eye socket + fierce pale-amber glowing eyes + closing armor eyelid!
    const socket = makeBox(0.5, 0.3, 0.16, socketDarkMat, 'skin', 0.91, 'head', 0.52);
    socket.position.set(s * 0.5, 1.28, -1.02);
    headGroup.add(socket);

    const eyeGlow = makeBox(0.36, 0.15, 0.18, eyeGlowMat, 'skin', 0.91, 'head', 0.55);
    eyeGlow.position.set(s * 0.5, 1.28, -1.04);
    eyeGlow.rotation.z = s * 0.15;
    headGroup.add(eyeGlow);

    const lidGeo = new THREE.BoxGeometry(0.46, 0.26, 0.12);
    geometries.push(lidGeo);
    const lid = new THREE.Mesh(lidGeo, armorShadowMat);
    lid.position.set(s * 0.5, 1.28, -1.11);
    lid.visible = false;
    headGroup.add(lid);
    eyeLids.push(lid);

    // Exposed crimson jaw-hinge tendon
    const sideTendon = makeBox(0.22, 0.58, 0.48, muscleBrightMat, 'muscle', 0.88, 'head', 0.46);
    sideTendon.position.set(s * 1.04, 0.52, -0.4);
    headGroup.add(sideTendon);
  }

  // Iconic crimson exposed forehead V-notch between the armored brow plates
  const foreheadNotch = makeBox(0.38, 0.56, 0.24, muscleBrightMat, 'muscle', 0.94, 'head', 0.52);
  foreheadNotch.position.set(0, 1.56, -0.94);
  headGroup.add(foreheadNotch);

  // Prominent Armored Nose Bridge
  const noseArmor = makeBox(0.36, 0.72, 0.42, armorShadowMat, 'skin', 0.91, 'head', 0.55, true);
  noseArmor.position.set(0, 1.02, -1.06);
  headGroup.add(noseArmor);

  // Dark mouth interior cavity + broad clenched upper teeth (clear dark interior when jaw drops!)
  const mouthCavity = makeBox(1.48, 0.72, 1.08, mouthCavityMat, 'skin', 0.88, 'head', 0.48);
  mouthCavity.position.set(0, 0.42, -0.46);
  headGroup.add(mouthCavity);

  const upperTeeth = makeBox(1.24, 0.18, 0.18, teethMat, 'skin', 0.89, 'head', 0.52);
  upperTeeth.position.set(0, 0.62, -0.96);
  headGroup.add(upperTeeth);

  const upperJawRidge = makeBox(1.66, 0.22, 0.34, armorMat, 'skin', 0.89, 'head', 0.54, true);
  upperJawRidge.position.set(0, 0.76, -0.94);
  headGroup.add(upperJawRidge);

  // Heavy Thick Articulated Armored Lower Jaw (hinged cleanly near ear for natural downward drop!)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.44, 0.14);
  headGroup.add(jawPivot);

  const jawBone = makeBox(1.48, 0.3, 1.0, boneMat, 'bone', 0.86, 'head', 0.4);
  jawBone.position.set(0, -0.22, -0.54);
  jawPivot.add(jawBone);

  const lowerJawArmor = makeBox(1.92, 0.52, 1.28, armorMat, 'skin', 0.86, 'head', 0.55, true);
  lowerJawArmor.position.set(0, -0.26, -0.58);
  jawPivot.add(lowerJawArmor);

  const chinShield = makeBox(1.28, 0.5, 0.42, armorTrimMat, 'skin', 0.85, 'head', 0.56, true);
  chinShield.position.set(0, -0.25, -1.14);
  jawPivot.add(chinShield);

  const lowerTeeth = makeBox(1.2, 0.17, 0.18, teethMat, 'skin', 0.87, 'head', 0.53);
  lowerTeeth.position.set(0, 0.04, -1.06);
  jawPivot.add(lowerTeeth);

  // Cropped Spiky Silver-White Hair — seated flush on skull armor (zero floating gaps, zero z-fighting!)
  const hairCap = makeBox(2.32, 0.46, 2.22, hairMat, 'skin', 0.96, 'head', 0.62);
  hairCap.position.set(0, 2.04, 0.06);
  headGroup.add(hairCap);
  for (let sp = -3; sp <= 3; sp++) {
    const h = 0.32 + (Math.abs(sp) % 2 === 0 ? 0.14 : 0.04);
    const spike = makeBox(0.28, h, 0.3, hairMat, 'skin', 0.98, 'head', 0.64);
    // Rooted deeply inside hairCap top (2.27) so no floating gap!
    spike.position.set(sp * 0.3, 2.24 + h * 0.28, -0.7 + Math.abs(sp) * 0.13);
    spike.rotation.x = -0.32;
    spike.rotation.z = sp * 0.07;
    headGroup.add(spike);
  }
  const hairBackGroup = new THREE.Group();
  hairBackGroup.position.set(0, 1.92, 1.06);
  headGroup.add(hairBackGroup);
  const hairBack = makeBox(2.16, 0.88, 0.36, hairMat, 'skin', 0.94, 'head', 0.62);
  hairBack.position.set(0, -0.38, 0.02);
  hairBackGroup.add(hairBack);

  const headSocket = new THREE.Object3D();
  headSocket.position.set(0, 1.2, 0);
  headGroup.add(headSocket);
  const mouthSocket = new THREE.Object3D();
  mouthSocket.position.set(0, 0.44, -1.24);
  headGroup.add(mouthSocket);
  const firstPersonCamSocket = new THREE.Object3D();
  firstPersonCamSocket.position.set(0, 1.38, -1.16);
  headGroup.add(firstPersonCamSocket);

  // ── ARMS (Massive boulder pauldrons, armored elbow caps & heavy gauntlets!) ──
  const buildArm = (side: -1 | 1) => {
    const upperKey: TitanPartKey = side < 0 ? 'leftUpperArm' : 'rightUpperArm';
    const lowerKey: TitanPartKey = side < 0 ? 'leftLowerArm' : 'rightLowerArm';
    const handKey: TitanPartKey = side < 0 ? 'leftHand' : 'rightHand';

    const shoulder = new THREE.Group();
    shoulder.position.set(side * 3.25, 4.55, 0);
    upperBody.add(shoulder);

    // Shoulder bone joint
    const humerus = makeBox(0.75, 2.95, 0.75, boneMat, 'bone', 0.72, upperKey, 0.4);
    humerus.position.set(side * 0.08, -1.45, 0);
    shoulder.add(humerus);

    // Massive layered boulder pauldron
    const pauldronCore = makeBox(1.98, 2.02, 2.1, muscleMat, 'muscle', 0.78, upperKey, 0.46);
    pauldronCore.position.set(0, -0.18, 0);
    shoulder.add(pauldronCore);
    const pauldronArmor = makeBox(2.28, 1.78, 2.38, armorMat, 'skin', 0.81, upperKey, 0.56, true);
    pauldronArmor.position.set(side * 0.22, 0.06, 0);
    pauldronArmor.rotation.z = side * -0.16;
    shoulder.add(pauldronArmor);
    const pauldronCap = makeBox(1.62, 0.52, 1.92, armorTrimMat, 'skin', 0.84, upperKey, 0.6, true);
    pauldronCap.position.set(side * 0.34, 0.92, 0);
    pauldronCap.rotation.z = side * -0.22;
    shoulder.add(pauldronCap);

    // Thick bicep armor plate over crimson muscle
    const bicepCore = makeBox(1.56, 2.52, 1.62, muscleMat, 'muscle', 0.68, upperKey, 0.52);
    bicepCore.position.set(side * 0.1, -1.68, 0);
    shoulder.add(bicepCore);
    const bicepArmor = makeBox(1.78, 2.12, 1.82, armorMat, 'skin', 0.68, upperKey, 0.6, true);
    bicepArmor.position.set(side * 0.16, -1.65, -0.02);
    shoulder.add(bicepArmor);

    const upperArmSocket = new THREE.Object3D();
    upperArmSocket.position.set(side * 0.12, -1.55, 0);
    shoulder.add(upperArmSocket);

    const elbow = new THREE.Group();
    elbow.position.set(side * 0.12, -3.02, 0);
    shoulder.add(elbow);

    const elbowJointBone = makeBox(0.84, 0.8, 0.82, boneMat, 'bone', 0.56, lowerKey, 0.58);
    elbowJointBone.position.set(0, 0, 0);
    elbow.add(elbowJointBone);
    const radiusBone = makeBox(0.68, 3.1, 0.68, boneMat, 'bone', 0.48, lowerKey, 0.62);
    radiusBone.position.set(0, -1.52, 0);
    elbow.add(radiusBone);

    // Red elbow joint tendon + armored elbow guard fin
    const elbowCore = makeBox(1.36, 0.74, 1.4, muscleBrightMat, 'muscle', 0.56, lowerKey, 0.64);
    elbowCore.position.set(0, -0.14, 0);
    elbow.add(elbowCore);
    const elbowGuard = makeBox(1.42, 0.76, 0.58, armorShadowMat, 'skin', 0.56, lowerKey, 0.72, true);
    elbowGuard.position.set(side * 0.08, 0.04, 0.84);
    elbowGuard.rotation.x = 0.22;
    elbow.add(elbowGuard);

    // Thick armored forearm gauntlet
    const forearmCore = makeBox(1.46, 2.62, 1.5, muscleMat, 'muscle', 0.48, lowerKey, 0.68);
    forearmCore.position.set(0, -1.54, 0);
    elbow.add(forearmCore);
    const forearmArmor = makeBox(1.72, 2.38, 1.76, armorMat, 'skin', 0.48, lowerKey, 0.76, true);
    forearmArmor.position.set(side * 0.08, -1.5, -0.05);
    elbow.add(forearmArmor);
    const gauntletRidge = makeBox(0.46, 2.15, 0.48, armorTrimMat, 'skin', 0.48, lowerKey, 0.8, true);
    gauntletRidge.position.set(side * 0.92, -1.48, 0.08);
    elbow.add(gauntletRidge);

    const lowerArmSocket = new THREE.Object3D();
    lowerArmSocket.position.set(0, -1.45, 0);
    elbow.add(lowerArmSocket);

    // Heavy Armored Gauntlet Fist
    const fistGroup = new THREE.Group();
    fistGroup.position.set(0, -3.1, 0);
    elbow.add(fistGroup);
    const handBone = makeBox(0.9, 0.9, 0.85, boneMat, 'bone', 0.36, handKey, 0.82);
    fistGroup.add(handBone);
    const handCore = makeBox(1.38, 1.32, 1.28, muscleMat, 'muscle', 0.36, handKey, 0.86);
    fistGroup.add(handCore);
    const knucklePlate = makeBox(1.56, 1.04, 0.64, armorShadowMat, 'skin', 0.36, handKey, 0.92, true);
    knucklePlate.position.set(0, -0.08, -0.5);
    fistGroup.add(knucklePlate);
    const wristCollar = makeBox(1.58, 0.38, 1.46, armorTrimMat, 'skin', 0.4, handKey, 0.88, true);
    wristCollar.position.set(0, 0.56, 0);
    fistGroup.add(wristCollar);
    const handSocket = new THREE.Object3D();
    handSocket.position.set(0, -0.22, -0.2);
    fistGroup.add(handSocket);

    const upperStump = makeBox(1.35, 0.28, 1.35, stumpBloodMat, 'muscle', 0.72, upperKey, 0.4);
    upperStump.position.set(0, -0.25, 0);
    upperStump.visible = false;
    shoulder.add(upperStump);

    return { shoulder, elbow, fistGroup, upperArmSocket, lowerArmSocket, handSocket, upperStump };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ── LEGS (Massive armored thighs, sculpted knee shields, shin greaves & BREAKABLE REAR LEG ARMOR!) ──
  const buildLeg = (side: -1 | 1) => {
    const upperKey: TitanPartKey = side < 0 ? 'leftUpperLeg' : 'rightUpperLeg';
    const lowerKey: TitanPartKey = side < 0 ? 'leftLowerLeg' : 'rightLowerLeg';
    const footKey: TitanPartKey = side < 0 ? 'leftFoot' : 'rightFoot';

    const hip = new THREE.Group();
    hip.position.set(side * 1.32, -0.44, 0);
    pelvis.add(hip);

    const femur = makeBox(0.84, 3.2, 0.84, boneMat, 'bone', 0.34, upperKey, 0.46);
    femur.position.set(0, -1.62, 0);
    hip.add(femur);

    const thighCore = makeBox(1.88, 3.3, 1.94, muscleMat, 'muscle', 0.34, upperKey, 0.52);
    thighCore.position.set(0, -1.62, 0);
    hip.add(thighCore);
    const thighArmor = makeBox(1.98, 3.0, 2.16, armorMat, 'skin', 0.34, upperKey, 0.62, true);
    thighArmor.position.set(side * 0.29, -1.58, -0.05);
    hip.add(thighArmor);
    const thighSideFin = makeBox(0.44, 2.42, 1.6, armorTrimMat, 'skin', 0.34, upperKey, 0.66, true);
    thighSideFin.position.set(side * 1.22, -1.52, -0.01);
    hip.add(thighSideFin);

    const upperLegSocket = new THREE.Object3D();
    upperLegSocket.position.set(0, -1.6, 0);
    hip.add(upperLegSocket);

    const knee = new THREE.Group();
    knee.position.set(0, -3.28, 0);
    hip.add(knee);

    const kneeJointBone = makeBox(0.92, 0.86, 0.9, boneMat, 'bone', 0.24, lowerKey, 0.64);
    kneeJointBone.position.set(0, 0, 0);
    knee.add(kneeJointBone);
    const tibia = makeBox(0.76, 3.24, 0.76, boneMat, 'bone', 0.14, lowerKey, 0.68);
    tibia.position.set(0, -1.58, 0);
    knee.add(tibia);

    // ── FULL BREAKABLE LOWER-LEG ARMOR (flush sculpted knee + shin + side greaves + rear calf!) ──
    const lowerLegArmor = new THREE.Group();
    knee.add(lowerLegArmor);
    const legArmorPieces: { mesh: THREE.Mesh; baseScale: THREE.Vector3 }[] = [];
    const addLegArmorPiece = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      geometries.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      lowerLegArmor.add(mesh);
      legArmorPieces.push({ mesh, baseScale: mesh.scale.clone() });
      return mesh;
    };

    // Sculpted heavy angular armored knee guard
    addLegArmorPiece(1.66, 1.04, 0.64, armorShadowMat, 0, 0.02, -0.78);
    addLegArmorPiece(1.08, 0.68, 0.28, armorTrimMat, 0, 0.04, -1.12);

    // Lower leg red muscle core (fully exposed when ENTIRE lower-leg armor shatters!)
    const shinCore = makeBox(1.56, 3.08, 1.62, muscleMat, 'muscle', 0.14, lowerKey, 0.72);
    shinCore.position.set(0, -1.52, 0);
    knee.add(shinCore);
    const backKneeMuscle = makeBox(1.38, 1.9, 0.36, muscleBrightMat, 'muscle', 0.18, lowerKey, 0.76);
    backKneeMuscle.position.set(0, -1.12, 0.8);
    knee.add(backKneeMuscle);

    // Sleek flush front shin greave + tightly integrated side guards (no boxy overhang!)
    addLegArmorPiece(1.74, 2.74, 0.76, armorMat, 0, -1.52, -0.5);
    for (const s2 of [-1, 1] as const) {
      addLegArmorPiece(0.24, 2.38, 1.24, armorMat, s2 * 0.84, -1.48, 0.16);
    }

    // Distinct armored rear calf plate with dark straps
    addLegArmorPiece(1.58, 1.98, 0.42, rearPlateAccentMat, 0, -1.12, 0.88);
    addLegArmorPiece(1.26, 0.3, 0.48, armorCreviceMat, 0, -0.64, 0.89);
    addLegArmorPiece(1.26, 0.3, 0.48, armorCreviceMat, 0, -1.52, 0.89);

    const lowerLegSocket = new THREE.Object3D();
    lowerLegSocket.position.set(0, -1.5, 0);
    knee.add(lowerLegSocket);

    // Massive Armored Foot
    const footGroup = new THREE.Group();
    footGroup.position.set(0, -3.18, -0.24);
    knee.add(footGroup);
    const footBone = makeBox(1.18, 0.54, 1.92, boneMat, 'bone', 0.04, footKey, 0.86);
    footGroup.add(footBone);
    const footCore = makeBox(1.56, 0.92, 2.4, muscleMat, 'muscle', 0.04, footKey, 0.9);
    footGroup.add(footCore);
    const footArmor = makeBox(1.68, 0.72, 2.08, armorMat, 'skin', 0.04, footKey, 0.96, true);
    footArmor.position.set(0, 0.2, -0.26);
    footGroup.add(footArmor);
    const footSocket = new THREE.Object3D();
    footSocket.position.set(0, -0.36, -0.45);
    footGroup.add(footSocket);

    return {
      hip,
      knee,
      rearLegArmor: lowerLegArmor,
      legArmorPieces,
      footGroup,
      upperLegSocket,
      lowerLegSocket,
      footSocket,
    };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  root.scale.setScalar(SCALE);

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

  // Smoothed organic animation state
  let smPoseInit = false;
  let walkPhase = 0;
  let prevStepSign = 0;
  let smBodyY = 0;
  let smBodyZ = 0;
  let smBodyRotX = 0;
  let smBodyRotZ = 0;
  let smTorsoX = 0;
  let smTorsoY = 0;
  let smTorsoZ = 0;
  let smLShX = 0;
  let smRShX = 0;
  let smLShY = 0;
  let smRShY = 0;
  let smLShZ = 0;
  let smRShZ = 0;
  let smLElbX = 0;
  let smRElbX = 0;
  let smLHipX = 0;
  let smRHipX = 0;
  let smLHipZ = 0;
  let smRHipZ = 0;
  let smLKneeX = 0;
  let smRKneeX = 0;
  let smHeadX = 0;
  let smHeadY = 0;
  let smJawX = 0;
  let smHairBackX = 0;

  const isPartBlockedByParent = (
    states: Partial<Record<TitanPartKey, PartState>> | undefined,
    regens: Partial<Record<TitanPartKey, number>> | undefined,
    key: TitanPartKey,
    exploded?: boolean
  ): boolean => {
    if (
      exploded &&
      (key === 'lowerTorso' ||
        key === 'leftUpperLeg' ||
        key === 'leftLowerLeg' ||
        key === 'leftFoot' ||
        key === 'rightUpperLeg' ||
        key === 'rightLowerLeg' ||
        key === 'rightFoot')
    ) {
      return true;
    }
    if (!states) return false;
    const isGoneOrUnformed = (pk: TitanPartKey): boolean => {
      const st = states[pk];
      if (st === 'severed' || st === 'bandaged') return true;
      if (st === 'regenerating') return (regens?.[pk] ?? 0) < 0.44;
      return false;
    };
    if (key === 'leftLowerArm') return isGoneOrUnformed('leftUpperArm');
    if (key === 'leftHand') return isGoneOrUnformed('leftUpperArm') || isGoneOrUnformed('leftLowerArm');
    if (key === 'rightLowerArm') return isGoneOrUnformed('rightUpperArm');
    if (key === 'rightHand') return isGoneOrUnformed('rightUpperArm') || isGoneOrUnformed('rightLowerArm');
    if (key === 'leftUpperLeg' || key === 'rightUpperLeg') return isGoneOrUnformed('lowerTorso');
    if (key === 'leftLowerLeg') return isGoneOrUnformed('lowerTorso') || isGoneOrUnformed('leftUpperLeg');
    if (key === 'leftFoot') {
      return (
        isGoneOrUnformed('lowerTorso') ||
        isGoneOrUnformed('leftUpperLeg') ||
        isGoneOrUnformed('leftLowerLeg')
      );
    }
    if (key === 'rightLowerLeg') return isGoneOrUnformed('lowerTorso') || isGoneOrUnformed('rightUpperLeg');
    if (key === 'rightFoot') {
      return (
        isGoneOrUnformed('lowerTorso') ||
        isGoneOrUnformed('rightUpperLeg') ||
        isGoneOrUnformed('rightLowerLeg')
      );
    }
    return false;
  };

  const isPartAlive = (
    states: Partial<Record<TitanPartKey, PartState>> | undefined,
    key: TitanPartKey,
    regens?: Partial<Record<TitanPartKey, number>>,
    exploded?: boolean
  ) => {
    if (isPartBlockedByParent(states, regens, key, exploded)) return false;
    if (!states) return true;
    const s = states[key];
    return s !== 'severed' && s !== 'bandaged';
  };

  const updatePose = (p: TitanPoseParams): { footstepSide: 'left' | 'right' | null } => {
    const dt = Math.min(0.05, Math.max(0.001, p.dt));
    const f = THREE.MathUtils.clamp(p.formationProgress, 0, 1);
    const d1 = THREE.MathUtils.clamp(p.decomposeProgress, 0, 1);
    const d2 = THREE.MathUtils.clamp(p.boneDecayProgress, 0, 1);
    const states = p.titanPartStates;
    const regens = p.titanRegenProgress;
    const shellBroken = Boolean(p.armoredShellBroken);

    // Pre-compute cascaded bone detachment so NO lower bone EVER floats after its parent bone detaches!
    const bonePartDetached: Partial<Record<TitanPartKey, boolean>> = {};
    if (d2 > 0.001) {
      for (let i = 0; i < layers.length; i++) {
        const e = layers[i];
        if (e.layer !== 'bone') continue;
        if (!isPartAlive(states, e.part, regens, p.exploded)) continue;
        const seed01 = Math.sin(e.fallSeed * 3.17) * 0.5 + 0.5;
        const natAt = (1 - e.heightNorm) * 0.28 + seed01 * 0.14;
        if (e.detached || d2 >= natAt) {
          bonePartDetached[e.part] = true;
        }
      }
      // Propagate strictly down the skeleton hierarchy on the EXACT same frame!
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

    // ── 4-STAGE FORMATION GROWTH (bone -> muscle -> armor plates!) + SMOOTH DISSOLUTION ──
    for (let i = 0; i < layers.length; i++) {
      const entry = layers[i];
      if (!entry.baseCaptured) {
        entry.baseCaptured = true;
        entry.basePos.copy(entry.obj.position);
        entry.baseRot.copy(entry.obj.rotation);
        entry.baseScale.copy(entry.obj.scale);
      }
      const part = entry.part;
      const alive = isPartAlive(states, part, regens, p.exploded);

      if (!alive || (part === 'head' && p.hideHead) || (entry.isShellPlate && shellBroken)) {
        entry.obj.visible = false;
        continue;
      }

      // 1) Transformation growth scale (0..1 radiating out from chest core!)
      let s = 1;
      if (f < 0.999) {
        const dist = entry.distFromChest;
        if (entry.layer === 'bone') {
          s = easeOutCubic(smoothRange(f, dist * 0.34, dist * 0.34 + 0.24));
        } else if (entry.layer === 'muscle') {
          s = easeOutCubic(smoothRange(f, 0.16 + dist * 0.34, 0.16 + dist * 0.34 + 0.28));
        } else {
          // Armor plates snap & lock on cleanly with a tactile overshoot!
          s = easeOutBack(smoothRange(f, 0.44 + dist * 0.32, 0.44 + dist * 0.32 + 0.24));
        }
      }

      // 2) Per-part regeneration (bone shoots out from stump -> muscle wraps -> armor locks on top!)
      let isRegenLimb = false;
      let regenLen = 1;
      let regenRad = 1;
      if (states?.[part] === 'regenerating') {
        const rp = THREE.MathUtils.clamp(regens?.[part] ?? 0, 0, 1);
        isRegenLimb = true;
        if (entry.layer === 'bone') {
          regenLen = easeOutCubic(smoothRange(rp, 0.0, 0.42));
          regenRad = regenLen <= 0.02 ? 0 : Math.max(0.45, Math.min(1, regenLen * 1.3));
        } else if (entry.layer === 'muscle') {
          regenLen = easeOutCubic(smoothRange(rp, 0.28, 0.72));
          regenRad = regenLen <= 0.02 ? 0 : THREE.MathUtils.lerp(0.42, 1, regenLen);
        } else {
          regenLen = easeOutCubic(smoothRange(rp, 0.58, 1.0));
          regenRad = regenLen <= 0.02 ? 0 : THREE.MathUtils.lerp(0.55, 1, regenLen);
        }
        s = Math.min(s, regenLen);
      }

      // 3) Smooth dissolution: armor cracks off -> muscle melts -> bones detach & FALL DOWN piece by piece!
      if (d1 > 0.001) {
        const topDownBias = (1 - entry.heightNorm) * 0.32 + entry.distFromChest * 0.12;
        if (entry.layer === 'skin') {
          const vanish = smoothRange(d1, 0.04 + topDownBias * 0.6, 0.48 + topDownBias * 0.6);
          s *= 1 - vanish;
        } else if (entry.layer === 'muscle') {
          const vanish = smoothRange(d1, 0.36 + topDownBias * 0.65, 0.88 + topDownBias * 0.35);
          s *= 1 - vanish;
        }
      }
      if (d2 > 0.001 && entry.layer === 'bone') {
        // Real per-bone physics with parent-child cascade: if upper bone drops, all lower bones drop right with it!
        const seed01 = Math.sin(entry.fallSeed * 3.17) * 0.5 + 0.5;
        const detachAt = (1 - entry.heightNorm) * 0.28 + seed01 * 0.14;
        if (d2 >= detachAt || bonePartDetached[part]) {
          if (!entry.detached) {
            root.updateMatrixWorld(true);
            entry.detached = true;
            entry.settled = false;
            entry.detachTime = d2;
            entry.obj.getWorldPosition(entry.physPos);
            entry.obj.getWorldQuaternion(entry.physQuat);
            entry.physVel.set(
              Math.sin(entry.fallSeed * 2.31) * (2.6 + seed01 * 3.6),
              0.4 + seed01 * 2.2,
              Math.cos(entry.fallSeed * 1.97) * (2.6 + seed01 * 3.6)
            );
            entry.physRotVel.set(
              Math.sin(entry.fallSeed * 1.7) * 3.6,
              Math.cos(entry.fallSeed * 2.9) * 3.0,
              Math.sin(entry.fallSeed * 3.4) * 3.6
            );
          }
          if (!entry.settled) {
            entry.physVel.y -= 38.0 * dt;
            entry.physPos.addScaledVector(entry.physVel, dt);
            const rLen = entry.physRotVel.length();
            if (rLen > 0.001) {
              _rotAxis.copy(entry.physRotVel).multiplyScalar(1 / rLen);
              _deltaQ.setFromAxisAngle(_rotAxis, rLen * dt);
              entry.physQuat.premultiply(_deltaQ).normalize();
            }
            const floorY = 0.72;
            if (entry.physPos.y <= floorY) {
              entry.physPos.y = floorY;
              if (Math.abs(entry.physVel.y) > 4.2) {
                entry.physVel.y *= -0.26;
                entry.physVel.x *= 0.52;
                entry.physVel.z *= 0.52;
                entry.physRotVel.multiplyScalar(0.45);
              } else {
                entry.physVel.set(0, 0, 0);
                entry.physRotVel.set(0, 0, 0);
                entry.settled = true;
              }
            }
          }
          const par = entry.obj.parent;
          if (par) {
            _wPos.copy(entry.physPos);
            par.worldToLocal(_wPos);
            entry.obj.position.copy(_wPos);
            par.getWorldQuaternion(_parentQ);
            _wQuat.copy(_parentQ).invert().multiply(entry.physQuat);
            entry.obj.quaternion.copy(_wQuat);
          }
          // Simply shrink away cleanly starting from actual detach time
          const dStart = entry.detachTime >= 0 ? entry.detachTime : detachAt;
          const shrink = smoothRange(d2, dStart + 0.14, Math.min(1, dStart + 0.58));
          s *= 1 - shrink;
        }
      } else if (entry.detached) {
        entry.detached = false;
        entry.settled = false;
        entry.detachTime = -1;
        entry.obj.position.copy(entry.basePos);
        entry.obj.rotation.copy(entry.baseRot);
      }

      if (s <= 0.025) {
        entry.obj.visible = false;
      } else {
        entry.obj.visible = true;
        if (isRegenLimb && !entry.detached) {
          const isFoot = part === 'leftFoot' || part === 'rightFoot';
          const isHand = part === 'leftHand' || part === 'rightHand';
          const isUpperArm = part === 'leftUpperArm' || part === 'rightUpperArm';
          const isLowerArm = part === 'leftLowerArm' || part === 'rightLowerArm';
          const isUpperLeg = part === 'leftUpperLeg' || part === 'rightUpperLeg';
          const isLowerLeg = part === 'leftLowerLeg' || part === 'rightLowerLeg';
          const isLowerTorso = part === 'lowerTorso';
          const isHead = part === 'head';
          if (isUpperArm || isLowerArm || isUpperLeg || isLowerLeg || isLowerTorso || isHead) {
            const anchorY = isLowerTorso ? 0.56 : 0;
            entry.obj.position.set(
              entry.basePos.x,
              anchorY + (entry.basePos.y - anchorY) * regenLen,
              entry.basePos.z
            );
            entry.obj.scale.set(
              entry.baseScale.x * Math.max(0.05, regenRad),
              entry.baseScale.y * Math.max(0.05, regenLen),
              entry.baseScale.z * Math.max(0.05, regenRad)
            );
          } else if (isHand) {
            // Armored fistGroup sits at wrist pivot -> grow downward from top wrist collar (+0.58)
            const anchorY = 0.58;
            entry.obj.position.set(
              entry.basePos.x,
              anchorY + (entry.basePos.y - anchorY) * regenLen,
              entry.basePos.z
            );
            entry.obj.scale.set(
              entry.baseScale.x * Math.max(0.05, regenRad),
              entry.baseScale.y * Math.max(0.05, regenLen),
              entry.baseScale.z * Math.max(0.05, regenRad)
            );
          } else if (isFoot) {
            // Armored footGroup sits at ankle pivot -> grow forward (-Z) from back of heel (+0.45)
            const anchorZ = 0.45;
            entry.obj.position.set(
              entry.basePos.x,
              entry.basePos.y,
              anchorZ + (entry.basePos.z - anchorZ) * regenLen
            );
            entry.obj.scale.set(
              entry.baseScale.x * Math.max(0.05, regenRad),
              entry.baseScale.y * Math.max(0.05, regenRad),
              entry.baseScale.z * Math.max(0.05, regenLen)
            );
          } else {
            entry.obj.position.copy(entry.basePos);
            entry.obj.scale.set(
              entry.baseScale.x * Math.max(0.05, s),
              entry.baseScale.y * Math.max(0.05, s),
              entry.baseScale.z * Math.max(0.05, s)
            );
          }
        } else {
          if (!entry.detached) {
            entry.obj.position.copy(entry.basePos);
          }
          entry.obj.scale.set(
            entry.baseScale.x * Math.max(0.05, s),
            entry.baseScale.y * Math.max(0.05, s),
            entry.baseScale.z * Math.max(0.05, s)
          );
        }
      }
    }

    // Dynamic bone ash darkening during final skeleton decay
    if (d2 > 0.01) {
      boneMat.color.setRGB(
        THREE.MathUtils.lerp(0.9, 0.42, d2),
        THREE.MathUtils.lerp(0.87, 0.39, d2),
        THREE.MathUtils.lerp(0.81, 0.35, d2)
      );
    } else {
      boneMat.color.setRGB(0.9, 0.87, 0.81);
    }

    // Nape/Spine armor break-open slit when player emerges!
    const napeCut = THREE.MathUtils.clamp(p.napeCutAmount, 0, 1);
    const showSlit = napeCut > 0.02 && d1 < 0.55;
    napeSlitGroup.visible = showSlit;
    if (showSlit) {
      const open = easeOutCubic(napeCut);
      napePlate.visible = false;
      slitLipL.position.x = -0.26 - open * 0.44;
      slitLipR.position.x = 0.26 + open * 0.44;
      slitBacking.scale.x = 0.55 + open * 0.45;
      slitGlowLight.intensity = 6.0 * open;
    } else {
      slitGlowLight.intensity = 0;
    }

    // Eyelids close smoothly during Armored Titan's head-down upright exit!
    const closeEyes = Boolean(p.eyesClosedOverride);
    for (let i = 0; i < eyeLids.length; i++) {
      eyeLids[i].visible = closeEyes && d1 < 0.48 && !p.hideHead;
    }

    // FULL lower-leg armor (front shin + knees + sides + rear calf):
    // Breaks immediately when its lower leg is severed, and only regrows ON TOP of muscle during leg regeneration!
    const legArmorBroken = Boolean(p.rearLegArmorBroken);
    const legArmorRegen = THREE.MathUtils.clamp(p.rearLegArmorRegen ?? 0, 0, 1);
    const formRearPlate = f < 0.999 ? easeOutBack(smoothRange(f, 0.56, 0.92)) : 1;
    const dissRearPlate = d1 > 0.001 ? 1 - smoothRange(d1, 0.02, 0.38) : 1;
    const calcLegArmorScale = (key: TitanPartKey) => {
      if (shellBroken) return 0;
      if (isPartBlockedByParent(states, regens, key, p.exploded)) return 0;
      const st = states?.[key];
      if (st === 'severed' || st === 'bandaged') return 0;
      if (st === 'regenerating') {
        const rp = THREE.MathUtils.clamp(regens?.[key] ?? 0, 0, 1);
        // Wait until bone + muscle finish forming, then plate armor locks on top!
        return smoothRange(rp, 0.68, 1.0) * formRearPlate * dissRearPlate;
      }
      return Math.max(0, (legArmorBroken ? legArmorRegen : 1) * formRearPlate * dissRearPlate);
    };

    const plateScaleL = calcLegArmorScale('leftLowerLeg');
    const plateScaleR = calcLegArmorScale('rightLowerLeg');

    leftLeg.rearLegArmor.visible = plateScaleL > 0.04;
    rightLeg.rearLegArmor.visible = plateScaleR > 0.04;
    if (leftLeg.rearLegArmor.visible) {
      leftLeg.rearLegArmor.scale.set(1, 1, 1);
      for (let i = 0; i < leftLeg.legArmorPieces.length; i++) {
        const piece = leftLeg.legArmorPieces[i];
        piece.mesh.scale.copy(piece.baseScale).multiplyScalar(plateScaleL);
      }
    }
    if (rightLeg.rearLegArmor.visible) {
      rightLeg.rearLegArmor.scale.set(1, 1, 1);
      for (let i = 0; i < rightLeg.legArmorPieces.length; i++) {
        const piece = rightLeg.legArmorPieces[i];
        piece.mesh.scale.copy(piece.baseScale).multiplyScalar(plateScaleR);
      }
    }

    // Subtle pulsing amber glow on intact lower-leg armor so players notice it's breakable!
    if (!legArmorBroken && f > 0.95 && d1 < 0.01) {
      rearPlateAccentMat.emissiveIntensity = 0.08 + Math.sin(p.time * 2.6) * 0.05;
    } else {
      rearPlateAccentMat.emissiveIntensity = 0;
    }

    // Movement & Action state
    const kneel = THREE.MathUtils.clamp(p.kneelAmount, 0, 1);
    // Crawling (both legs or lower torso lost) MUST always override upright exit/hold posture!
    const crawling = Boolean(p.crawling) && f > 0.92;
    const standExit = !crawling && (Boolean(p.standHold) || Boolean(p.eyesClosedOverride));
    const roar = THREE.MathUtils.clamp(p.roarAmount, 0, 1);
    const fall = THREE.MathUtils.clamp(p.legBuckle ?? 0, 0, 1);
    const trip = THREE.MathUtils.clamp(p.tripping ?? 0, 0, 1);
    const airborne = Boolean(p.airborne);
    const freeFall = Boolean(p.freeFall);
    const freeFallDive = THREE.MathUtils.clamp(p.freeFallDive ?? 0, 0, 1);
    const limping = Boolean(p.limping) && !crawling;
    const limpSide = p.limpSide ?? 0;
    const combatMode = p.combatMode ?? 'grab';
    const blocking = Boolean(p.blocking) && combatMode === 'combat';
    const attackAction = p.attackAction ?? 'none';
    const ap = THREE.MathUtils.clamp(p.attackProgress ?? 0, 0, 1);
    const isArmoredCharge = attackAction === 'armoredCharge';
    const isArmoredSlam = attackAction === 'armoredSlam';
    const isArmSlamR = attackAction === 'armoredArmSlamR';
    const isArmSlamL = attackAction === 'armoredArmSlamL';
    const isPunchR = attackAction === 'punchR';
    const isPunchL = attackAction === 'punchL';
    const isKickL = attackAction === 'kickL';
    const isKickR = attackAction === 'kickR';
    const isEatL = attackAction === 'eatL';
    const isEatR = attackAction === 'eatR';
    const isGrabL = attackAction === 'grabL';
    const isGrabR = attackAction === 'grabR';
    const isThrowL = attackAction === 'throwL';
    const isThrowR = attackAction === 'throwR';

    // Armored Titan defaults to heavy stomping walk unless lower-leg armor is broken (Shift) or Z charge!
    const moving =
      p.grounded &&
      p.speed > 1.0 &&
      kneel < 0.08 &&
      !standExit &&
      !crawling &&
      !isArmoredSlam &&
      !isArmSlamR &&
      !isArmSlamL &&
      f > 0.92;
    const movingCrawl = crawling && p.grounded && p.speed > 0.8;
    const sprintBlend = legArmorBroken ? THREE.MathUtils.clamp((p.speed - 17) / 16, 0, 1) : 0;
    if (moving || movingCrawl || isArmoredCharge) {
      const rate = crawling
        ? THREE.MathUtils.clamp(p.speed * 0.36, 1.8, 5.2)
        : isArmoredCharge
          ? 11.2
          : 3.6 + sprintBlend * 4.8;
      walkPhase += dt * rate;
    }

    let footstepSide: 'left' | 'right' | null = null;
    if ((moving || isArmoredCharge) && !crawling && !airborne) {
      const sign = Math.sin(walkPhase) >= 0 ? 1 : -1;
      if (prevStepSign !== 0 && sign !== prevStepSign) {
        footstepSide = sign > 0 ? 'right' : 'left';
      }
      prevStepSign = sign;
    } else {
      prevStepSign = 0;
    }

    const walkAmp = moving || movingCrawl || isArmoredCharge ? THREE.MathUtils.clamp(p.speed / 13.5, 0.4, 1.0) : 0;
    const sw = Math.sin(walkPhase) * walkAmp;
    const cw = Math.cos(walkPhase) * walkAmp;
    const breathe = standExit || p.eyesClosedOverride || d1 > 0.02 ? 0 : Math.sin(p.time * 1.75);

    // ── GROUNDED HEIGHT (simple standing formation — NO crouch-rise complexity!) ──
    let baseBodyY =
      moving || isArmoredCharge
        ? Math.abs(sw) * (isArmoredCharge ? 0.56 : 0.28 + sprintBlend * 0.2) - (isArmoredCharge ? 0.52 : 0.14)
        : breathe * 0.06;

    // Grounded crouch when grabbing (in LOCAL units — root already applies SCALE!) so feet stay flat on y=0!
    const grabCurve = isGrabL || isGrabR ? Math.sin(ap * Math.PI) : 0;
    if (grabCurve > 0.001) {
      baseBodyY -= grabCurve * 1.42;
    }

    if (trip > 0) baseBodyY = THREE.MathUtils.lerp(baseBodyY, 0.95, easeOutCubic(trip));
    if (isArmSlamR || isArmSlamL) {
      const drop =
        ap < 0.35 ? easeOutCubic(ap / 0.35) : ap < 0.65 ? 1 : 1 - easeOutCubic((ap - 0.65) / 0.35);
      baseBodyY -= drop * 1.05;
    }

    // 2-PHASE EXIT COLLAPSE (only used when kneel > 0 — Armored exit stays upright with head lowered & eyes closed!)
    const collapseA = easeInOutCubic(smoothRange(kneel, 0.0, 0.48));
    const collapseB = easeInOutCubic(smoothRange(kneel, 0.45, 1.0));
    if (kneel > 0.001) {
      const kneeY = -1.65;
      const lieY = 1.48;
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, kneeY, collapseA);
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, lieY, collapseB);
    }

    const fallGroundY = 1.45;
    // NOTE: root already has root.scale.setScalar(SCALE) — do NOT multiply body.position.y by SCALE again!
    let targetBodyY = THREE.MathUtils.lerp(baseBodyY, fallGroundY, fall);
    let targetBodyZ = 0;

    // Body tilt (-X leans forward!)
    let targetBodyRotX = 0;
    if (isArmoredCharge) {
      targetBodyRotX = -0.34;
    } else if (isArmSlamR || isArmSlamL) {
      targetBodyRotX = -0.46 * Math.sin(ap * Math.PI);
    } else if (trip > 0) {
      targetBodyRotX = -trip * 1.44;
    } else if (fall > 0) {
      targetBodyRotX = -fall * 1.5;
    } else if (kneel > 0.001) {
      targetBodyRotX = THREE.MathUtils.lerp(-0.22 * collapseA, -1.5, collapseB);
    } else if (freeFall) {
      targetBodyRotX = -freeFallDive * 0.42;
    } else if (grabCurve > 0.001) {
      targetBodyRotX = -grabCurve * 0.24;
    }

    let targetBodyRotZ = limping
      ? Math.sin(walkPhase) * 0.14 * walkAmp + limpSide * 0.08 * walkAmp
      : moving
        ? sw * 0.032 * walkAmp
        : 0;

    // ── LEGS (heavy stomping stride, deep grab crouch, kneeling flexion) ──
    const stride = isArmoredCharge ? 1.06 : 0.48 + sprintBlend * 0.34;
    const kneeFlex = isArmoredCharge ? 1.24 : (0.46 + sprintBlend * 0.44) * walkAmp;
    let lHipX = moving || isArmoredCharge ? sw * stride : 0.04;
    let rHipX = moving || isArmoredCharge ? -sw * stride : -0.04;
    let lKneeX = moving || isArmoredCharge ? -Math.max(0, cw) * kneeFlex : -0.08;
    let rKneeX = moving || isArmoredCharge ? -Math.max(0, -cw) * kneeFlex : -0.08;

    if (grabCurve > 0.001) {
      lHipX = THREE.MathUtils.lerp(lHipX, 0.82, grabCurve);
      rHipX = THREE.MathUtils.lerp(rHipX, 0.82, grabCurve);
      lKneeX = THREE.MathUtils.lerp(lKneeX, -1.36, grabCurve);
      rKneeX = THREE.MathUtils.lerp(rKneeX, -1.36, grabCurve);
    } else if (standExit) {
      lHipX = 0.08;
      rHipX = 0.08;
      lKneeX = -0.14;
      rKneeX = -0.14;
    }

    // C — Heavy Armored Ground-Stomp Quake
    if (isArmoredSlam) {
      if (ap < 0.46) {
        const lift = easeOutCubic(ap / 0.46);
        rHipX = THREE.MathUtils.lerp(0, 1.52, lift);
        rKneeX = THREE.MathUtils.lerp(-0.08, -1.42, lift);
        lHipX = THREE.MathUtils.lerp(0, -0.22, lift);
        lKneeX = THREE.MathUtils.lerp(-0.08, -0.28, lift);
      } else if (ap < 0.68) {
        const slam = easeOutCubic((ap - 0.46) / 0.22);
        rHipX = THREE.MathUtils.lerp(1.52, 0.24, slam);
        rKneeX = THREE.MathUtils.lerp(-1.42, -0.04, slam);
        lKneeX = THREE.MathUtils.lerp(-0.28, -0.38, slam);
      } else {
        const rec = easeOutCubic((ap - 0.68) / 0.32);
        rHipX = THREE.MathUtils.lerp(0.24, 0.04, rec);
        rKneeX = THREE.MathUtils.lerp(-0.04, -0.08, rec);
        lKneeX = THREE.MathUtils.lerp(-0.38, -0.08, rec);
      }
    } else if (isKickL || isKickR) {
      const kWind = ap < 0.3 ? easeOutCubic(ap / 0.3) : 0;
      const kSnap =
        ap < 0.3 ? 0 : ap < 0.55 ? easeOutCubic((ap - 0.3) / 0.25) : Math.max(0, 1 - (ap - 0.55) / 0.45);
      if (isKickL) {
        lHipX = ap < 0.3 ? -0.52 * kWind : THREE.MathUtils.lerp(-0.52, 1.58, kSnap);
        lKneeX = ap < 0.3 ? -1.24 * kWind : THREE.MathUtils.lerp(-1.24, -0.04, kSnap);
      } else {
        rHipX = ap < 0.3 ? -0.52 * kWind : THREE.MathUtils.lerp(-0.52, 1.58, kSnap);
        rKneeX = ap < 0.3 ? -1.24 * kWind : THREE.MathUtils.lerp(-1.24, -0.04, kSnap);
      }
    }

    // 2-phase collapse legs: bend knees during Phase A, straighten slightly splayed flat during Phase B!
    let targetLHipX = lHipX;
    let targetRHipX = rHipX;
    let targetLKneeX = lKneeX;
    let targetRKneeX = rKneeX;
    let targetLHipZ = freeFall ? -0.22 : 0;
    let targetRHipZ = freeFall ? 0.22 : 0;
    if (kneel > 0.001) {
      targetLHipX = THREE.MathUtils.lerp(lHipX, 0.96, collapseA);
      targetRHipX = THREE.MathUtils.lerp(rHipX, 0.96, collapseA);
      targetLKneeX = THREE.MathUtils.lerp(lKneeX, -1.78, collapseA);
      targetRKneeX = THREE.MathUtils.lerp(rKneeX, -1.78, collapseA);

      targetLHipX = THREE.MathUtils.lerp(targetLHipX, -0.08, collapseB);
      targetRHipX = THREE.MathUtils.lerp(targetRHipX, 0.05, collapseB);
      targetLKneeX = THREE.MathUtils.lerp(targetLKneeX, -0.18, collapseB);
      targetRKneeX = THREE.MathUtils.lerp(targetRKneeX, -0.08, collapseB);
      targetLHipZ = THREE.MathUtils.lerp(targetLHipZ, -0.16, collapseB);
      targetRHipZ = THREE.MathUtils.lerp(targetRHipZ, 0.14, collapseB);
    }

    // ── TORSO (weighty twist, aggressive charge lean, breathing expansion) ──
    const activeStance =
      kneel < 0.1 && roar < 0.1 && !airborne && !freeFall && trip < 0.1 && fall < 0.05 && f > 0.85;
    let targetTorsoX =
      -0.06 -
      walkAmp * (0.08 + sprintBlend * 0.12) +
      breathe * 0.025 +
      roar * 0.34 -
      (isArmoredCharge ? 0.28 : 0) -
      (blocking ? 0.24 : 0);
    let targetTorsoY = moving ? -sw * (0.14 + sprintBlend * 0.08) : 0;
    let targetTorsoZ = moving ? -sw * 0.03 : 0;

    if (standExit) {
      targetTorsoX = -0.18;
      targetTorsoY = 0;
      targetTorsoZ = 0;
    } else if (kneel > 0.001) {
      targetTorsoX = THREE.MathUtils.lerp(targetTorsoX, -0.35, collapseA);
      targetTorsoX = THREE.MathUtils.lerp(targetTorsoX, -0.02, collapseB);
      targetTorsoY = THREE.MathUtils.lerp(targetTorsoY, 0.12, collapseB);
    }

    // ── ARMS (Smooth secondary follow-through, exact Z-charge, grounded grab & Eat-to-Mouth poses!) ──
    let lShX = 0.06 - sw * (0.38 + sprintBlend * 0.34) + roar * 0.32;
    let rShX = 0.06 + sw * (0.38 + sprintBlend * 0.34) + roar * 0.32;
    let lShY = 0;
    let rShY = 0;
    let lShZ = -0.18 - roar * 0.44 - breathe * 0.02;
    let rShZ = 0.18 + roar * 0.44 + breathe * 0.02;
    let lElbX = 0.26 + Math.max(0, -sw) * 0.34 + roar * 0.22;
    let rElbX = 0.26 + Math.max(0, sw) * 0.34 + roar * 0.22;

    if (standExit) {
      lShX = 0.14;
      rShX = 0.14;
      lShZ = -0.12;
      rShZ = 0.12;
      lElbX = 0.18;
      rElbX = 0.18;
    }

    if (activeStance && blocking) {
      lShX = 1.98;
      rShX = 1.98;
      lShZ = 0.46;
      rShZ = -0.46;
      lElbX = 1.58;
      rElbX = 1.58;
    } else if (
      activeStance &&
      combatMode === 'combat' &&
      !isPunchR &&
      !isPunchL &&
      !isKickL &&
      !isKickR &&
      !isArmoredCharge
    ) {
      lShX = 1.24 + breathe * 0.04;
      rShX = 1.32 - breathe * 0.04;
      lShZ = -0.24;
      rShZ = 0.24;
      lElbX = 1.72;
      rElbX = 1.65;
    }

    // ── Z ABILITY: ARMORED CHARGE (Right arm RAISED high forward, Left arm swept behind BACK!) ──
    if (isArmoredCharge) {
      // Right arm raised high aggressively ahead/upward shielding & barreling forward
      rShX = 2.26 + Math.sin(walkPhase * 1.0) * 0.1;
      rShY = -0.18;
      rShZ = 0.16;
      rElbX = 0.52 + Math.abs(Math.sin(walkPhase)) * 0.12;

      // Left arm swept dramatically far BACK behind his torso/hip
      lShX = -1.02 - Math.sin(walkPhase * 1.0) * 0.14;
      lShY = 0.26;
      lShZ = -0.34;
      lElbX = 0.48;

      targetTorsoY = -0.24 + sw * 0.12;
      targetTorsoZ = 0.06;
    } else if (isArmoredSlam) {
      const k = Math.sin(ap * Math.PI);
      lShZ = -0.64 * k - 0.18;
      rShZ = 0.64 * k + 0.18;
      lShX = 0.8 * k;
      rShX = 0.8 * k;
    } else if (isArmSlamR || isArmSlamL) {
      const raise = ap < 0.35 ? easeOutCubic(ap / 0.35) : 0;
      const slam =
        ap < 0.35 ? 0 : ap < 0.58 ? easeOutCubic((ap - 0.35) / 0.23) : Math.max(0, 1 - (ap - 0.58) / 0.42);
      if (isArmSlamR) {
        rShX = ap < 0.35 ? THREE.MathUtils.lerp(0.6, 2.75, raise) : THREE.MathUtils.lerp(2.75, 0.92, slam);
        rElbX = ap < 0.35 ? 0.55 : THREE.MathUtils.lerp(0.55, 0.08, slam);
        targetTorsoY = ap < 0.35 ? -0.46 * raise : 0.42 * slam;
        targetTorsoX -= slam * 0.45;
      } else {
        lShX = ap < 0.35 ? THREE.MathUtils.lerp(0.6, 2.75, raise) : THREE.MathUtils.lerp(2.75, 0.92, slam);
        lElbX = ap < 0.35 ? 0.55 : THREE.MathUtils.lerp(0.55, 0.08, slam);
        targetTorsoY = ap < 0.35 ? 0.46 * raise : -0.42 * slam;
        targetTorsoX -= slam * 0.45;
      }
    } else if (isPunchR || isPunchL) {
      const pCoil = ap < 0.28 ? easeOutCubic(ap / 0.28) : 0;
      const pDrive =
        ap < 0.28 ? 0 : ap < 0.48 ? easeOutCubic((ap - 0.28) / 0.2) : Math.max(0, 1 - (ap - 0.48) / 0.52);
      if (isPunchR) {
        rShX = ap < 0.28 ? THREE.MathUtils.lerp(1.2, -0.58, pCoil) : THREE.MathUtils.lerp(-0.58, 1.72, pDrive);
        rElbX = ap < 0.28 ? 1.85 : THREE.MathUtils.lerp(1.85, 0.06, pDrive);
        lShX = ap < 0.28 ? 1.35 : 0.2;
        targetTorsoY = -0.82 * pCoil + 0.92 * pDrive;
      } else {
        lShX = ap < 0.28 ? THREE.MathUtils.lerp(1.2, -0.58, pCoil) : THREE.MathUtils.lerp(-0.58, 1.72, pDrive);
        lElbX = ap < 0.28 ? 1.85 : THREE.MathUtils.lerp(1.85, 0.06, pDrive);
        rShX = ap < 0.28 ? 1.35 : 0.2;
        targetTorsoY = 0.82 * pCoil - 0.92 * pDrive;
      }
    } else if (isGrabL || isGrabR) {
      const g = Math.sin(ap * Math.PI);
      if (isGrabL) {
        lShX = THREE.MathUtils.lerp(lShX, 1.28, g);
        lShZ = THREE.MathUtils.lerp(lShZ, 0.2, g);
        lElbX = THREE.MathUtils.lerp(lElbX, 0.04, g);
      } else {
        rShX = THREE.MathUtils.lerp(rShX, 1.28, g);
        rShZ = THREE.MathUtils.lerp(rShZ, -0.2, g);
        rElbX = THREE.MathUtils.lerp(rElbX, 0.04, g);
      }
      targetTorsoX -= g * 1.15;
    } else if (isEatL || isEatR) {
      // ── REAL HAND-TO-MOUTH EATING: Brings hand all the way IN & UP right to the OPEN mouth! ──
      // Multi-beat: lift swiftly (0..0.34) -> hold & crunch at mouth (0.34..0.72) -> lower smoothly (0.72..1.0)
      const lift =
        ap < 0.34
          ? easeInOutCubic(ap / 0.34)
          : ap < 0.72
            ? 1.0
            : 1.0 - easeInOutCubic((ap - 0.72) / 0.28);
      const chewBob = ap >= 0.38 && ap <= 0.7 ? Math.sin(((ap - 0.38) / 0.32) * Math.PI * 3) * 0.1 : 0;
      if (isEatL) {
        // Left shoulder at (-3.25, 4.55, 0) -> swings forward/up & sharply inward toward mouth (0, 6.54, -1.32)
        lShX = THREE.MathUtils.lerp(lShX, 1.98 + chewBob, lift);
        lShY = THREE.MathUtils.lerp(lShY, 0.52, lift);
        lShZ = THREE.MathUtils.lerp(lShZ, 0.58, lift);
        lElbX = THREE.MathUtils.lerp(lElbX, 1.88 - chewBob * 0.5, lift);
        targetTorsoY = THREE.MathUtils.lerp(targetTorsoY, 0.18, lift);
      } else {
        // Right shoulder at (+3.25, 4.55, 0) -> swings forward/up & sharply inward toward mouth (0, 6.54, -1.32)
        rShX = THREE.MathUtils.lerp(rShX, 1.98 + chewBob, lift);
        rShY = THREE.MathUtils.lerp(rShY, -0.52, lift);
        rShZ = THREE.MathUtils.lerp(rShZ, -0.58, lift);
        rElbX = THREE.MathUtils.lerp(rElbX, 1.88 - chewBob * 0.5, lift);
        targetTorsoY = THREE.MathUtils.lerp(targetTorsoY, -0.18, lift);
      }
      targetTorsoX = THREE.MathUtils.lerp(targetTorsoX, -0.18, lift);
    } else if (isThrowL || isThrowR) {
      const wind = ap < 0.35 ? easeOutCubic(ap / 0.35) : 0;
      const whip = ap < 0.35 ? 0 : easeOutCubic((ap - 0.35) / 0.45);
      if (isThrowL) {
        lShX = ap < 0.35 ? THREE.MathUtils.lerp(0.6, -0.65, wind) : THREE.MathUtils.lerp(-0.65, 1.95, whip);
        lElbX = ap < 0.35 ? 1.15 : 0.14;
        targetTorsoY = -0.55 * wind + 0.65 * whip;
      } else {
        rShX = ap < 0.35 ? THREE.MathUtils.lerp(0.6, -0.65, wind) : THREE.MathUtils.lerp(-0.65, 1.95, whip);
        rElbX = ap < 0.35 ? 1.15 : 0.14;
        targetTorsoY = 0.55 * wind - 0.65 * whip;
      }
    }

    // Collapsing arms sprawl naturally forward/out onto the ground!
    if (kneel > 0.001) {
      lShX = THREE.MathUtils.lerp(lShX, 0.48, collapseA);
      rShX = THREE.MathUtils.lerp(rShX, 0.42, collapseA);
      lShX = THREE.MathUtils.lerp(lShX, 1.38, collapseB);
      rShX = THREE.MathUtils.lerp(rShX, 1.24, collapseB);
      lShZ = THREE.MathUtils.lerp(lShZ, -0.58, collapseB);
      rShZ = THREE.MathUtils.lerp(rShZ, 0.52, collapseB);
      lElbX = THREE.MathUtils.lerp(lElbX, 0.36, collapseB);
      rElbX = THREE.MathUtils.lerp(rElbX, 0.48, collapseB);
    }

    if (p.holdingSide === 'left' && !isEatL && !isThrowL) {
      lShX = 0.96;
      lShZ = -0.18;
      lElbX = 1.08;
    } else if (p.holdingSide === 'right' && !isEatR && !isThrowR) {
      rShX = 0.96;
      rShZ = 0.18;
      rElbX = 1.08;
    }

    // Heavy Armored Head & Articulated Jaw (opens wide before bite, snaps shut at ap=0.46!)
    const isEatingNow = isEatL || isEatR;
    let eatJaw = 0;
    let eatHeadX = 0;
    let eatHeadY = 0;
    if (isEatingNow) {
      const biteSide = isEatL ? -1 : 1;
      if (ap < 0.42) {
        // Opening jaw wide as the hand approaches mouth!
        eatJaw = easeOutCubic(smoothRange(ap, 0.08, 0.38)) * 0.92;
      } else if (ap < 0.52) {
        // CRUNCH! Heavy jaw slams shut on the captive!
        eatJaw = THREE.MathUtils.lerp(0.92, 0.06, easeOutCubic((ap - 0.42) / 0.1));
      } else if (ap < 0.72) {
        // Visceral chewing motions
        eatJaw = 0.08 + Math.abs(Math.sin(((ap - 0.52) / 0.2) * Math.PI * 2)) * 0.42;
      }
      const headCurve =
        ap < 0.36 ? easeOutCubic(ap / 0.36) : ap < 0.74 ? 1 : 1 - easeInOutCubic((ap - 0.74) / 0.26);
      eatHeadX = 0.24 * headCurve; // Tilt head back to open throat
      eatHeadY = biteSide * -0.16 * headCurve;
    }

    let targetHeadX =
      0.04 + roar * 0.38 + eatHeadX - (isArmoredCharge ? 0.12 : 0) - (blocking ? 0.18 : 0);
    let targetHeadY = eatHeadY + Math.sin(p.time * 0.75) * 0.035 * (1 - kneel) * (standExit ? 0 : 1);
    if (standExit) {
      // Lower head deeply onto chest with eyes closed during unique Armored Titan exit!
      targetHeadX = -0.78;
      targetHeadY = 0;
    } else if (kneel > 0.001) {
      targetHeadX = THREE.MathUtils.lerp(targetHeadX, -0.38, collapseA);
      targetHeadX = THREE.MathUtils.lerp(targetHeadX, 0.18, collapseB);
      targetHeadY = THREE.MathUtils.lerp(targetHeadY, 0.28, collapseB);
    }

    const targetJawX = THREE.MathUtils.lerp(-0.02 - roar * 0.52 - eatJaw * 0.85, -0.02, kneel);
    const targetHairBackX = -0.05 - walkAmp * 0.16 - roar * 0.22 - (isArmoredCharge ? 0.22 : 0);

    if (crawling) {
      const hasUpperL = isPartAlive(states, 'leftUpperArm', regens, p.exploded);
      const hasUpperR = isPartAlive(states, 'rightUpperArm', regens, p.exploded);
      const hasLowerL = hasUpperL && isPartAlive(states, 'leftLowerArm', regens, p.exploded);
      const hasLowerR = hasUpperR && isPartAlive(states, 'rightLowerArm', regens, p.exploded);
      const armLState = p.crawlArmStateL ?? (!hasUpperL ? 'none' : hasLowerL ? 'full' : 'stump');
      const armRState = p.crawlArmStateR ?? (!hasUpperR ? 'none' : hasLowerR ? 'full' : 'stump');
      const heightStage = p.crawlHeightStage ?? (p.exploded ? 'chest' : 'knees');
      const ct = computeCrawlTargets({
        heightStage,
        armL: armLState,
        armR: armRState,
        moving: movingCrawl,
        phase: walkPhase,
        time: p.time,
        breathe,
        punchL: isPunchL ? Math.sin(ap * Math.PI) : 0,
        punchR: isPunchR ? Math.sin(ap * Math.PI) : 0,
        rigType: 'armored',
        crawlMode: p.crawlMode,
      });

      targetBodyY = ct.bodyY;
      targetBodyZ = ct.bodyZ;
      targetBodyRotX = ct.bodyRotX;
      targetBodyRotZ = ct.bodyRotZ;
      targetTorsoX = ct.torsoX;
      targetTorsoY = ct.torsoY;
      targetTorsoZ = 0;

      lShX = ct.lShX;
      rShX = ct.rShX;
      lShY = 0;
      rShY = 0;
      lShZ = ct.lShZ;
      rShZ = ct.rShZ;
      lElbX = ct.lElbX;
      rElbX = ct.rElbX;

      targetLHipX = ct.lHipX;
      targetRHipX = ct.rHipX;
      targetLKneeX = ct.lKneeX;
      targetRKneeX = ct.rKneeX;
      targetLHipZ = 0;
      targetRHipZ = 0;

      targetHeadX = ct.headX;
      targetHeadY = ct.headY;
    }

    // Responsive yet weighty exponential damping (slower push-up when rising from crawl -> standing!)
    const wasDown = smBodyRotX < -0.25 || smBodyY < -1.8;
    const risingFromCrawl = !crawling && kneel < 0.05 && wasDown;
    const bodyDamp = risingFromCrawl ? 3.2 : crawling ? 5.6 : kneel > 0.01 ? 7.2 : 9.2;
    const armDamp = risingFromCrawl ? 4.2 : isArmoredCharge ? 12.5 : isEatingNow ? 13.0 : 11.2;
    const jawDamp = isEatingNow && ap >= 0.4 && ap <= 0.56 ? 22.0 : 6.4;

    if (!smPoseInit) {
      smPoseInit = true;
      smBodyY = targetBodyY;
      smBodyZ = targetBodyZ;
      smBodyRotX = targetBodyRotX;
      smBodyRotZ = targetBodyRotZ;
      smTorsoX = targetTorsoX;
      smTorsoY = targetTorsoY;
      smTorsoZ = targetTorsoZ;
      smLShX = lShX;
      smRShX = rShX;
      smLShY = lShY;
      smRShY = rShY;
      smLShZ = lShZ;
      smRShZ = rShZ;
      smLElbX = lElbX;
      smRElbX = rElbX;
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
      smBodyY = THREE.MathUtils.damp(smBodyY, targetBodyY, bodyDamp, dt);
      smBodyZ = THREE.MathUtils.damp(smBodyZ, targetBodyZ, bodyDamp, dt);
      smBodyRotX = THREE.MathUtils.damp(smBodyRotX, targetBodyRotX, bodyDamp, dt);
      smBodyRotZ = THREE.MathUtils.damp(smBodyRotZ, targetBodyRotZ, bodyDamp, dt);
      smTorsoX = THREE.MathUtils.damp(smTorsoX, targetTorsoX, 8.8, dt);
      smTorsoY = THREE.MathUtils.damp(smTorsoY, targetTorsoY, 9.2, dt);
      smTorsoZ = THREE.MathUtils.damp(smTorsoZ, targetTorsoZ, 8.8, dt);
      smLShX = THREE.MathUtils.damp(smLShX, lShX, armDamp, dt);
      smRShX = THREE.MathUtils.damp(smRShX, rShX, armDamp, dt);
      smLShY = THREE.MathUtils.damp(smLShY, lShY, armDamp, dt);
      smRShY = THREE.MathUtils.damp(smRShY, rShY, armDamp, dt);
      smLShZ = THREE.MathUtils.damp(smLShZ, lShZ, armDamp, dt);
      smRShZ = THREE.MathUtils.damp(smRShZ, rShZ, armDamp, dt);
      smLElbX = THREE.MathUtils.damp(smLElbX, lElbX, armDamp, dt);
      smRElbX = THREE.MathUtils.damp(smRElbX, rElbX, armDamp, dt);
      smLHipX = THREE.MathUtils.damp(smLHipX, targetLHipX, 10.5, dt);
      smRHipX = THREE.MathUtils.damp(smRHipX, targetRHipX, 10.5, dt);
      smLHipZ = THREE.MathUtils.damp(smLHipZ, targetLHipZ, 9.5, dt);
      smRHipZ = THREE.MathUtils.damp(smRHipZ, targetRHipZ, 9.5, dt);
      smLKneeX = THREE.MathUtils.damp(smLKneeX, targetLKneeX, 10.5, dt);
      smRKneeX = THREE.MathUtils.damp(smRKneeX, targetRKneeX, 10.5, dt);
      smHeadX = THREE.MathUtils.damp(smHeadX, targetHeadX, 8.8, dt);
      smHeadY = THREE.MathUtils.damp(smHeadY, targetHeadY, 8.8, dt);
      smJawX = THREE.MathUtils.damp(smJawX, targetJawX, jawDamp, dt);
      smHairBackX = THREE.MathUtils.damp(smHairBackX, targetHairBackX, 9.0, dt);
    }

    body.position.set(0, smBodyY, smBodyZ);
    body.rotation.set(smBodyRotX, 0, smBodyRotZ);
    upperBody.rotation.set(smTorsoX, smTorsoY, smTorsoZ);
    leftArm.shoulder.rotation.set(smLShX, smLShY, smLShZ);
    rightArm.shoulder.rotation.set(smRShX, smRShY, smRShZ);
    leftArm.elbow.rotation.set(smLElbX, 0, 0);
    rightArm.elbow.rotation.set(smRElbX, 0, 0);
    leftLeg.hip.rotation.set(smLHipX, 0, smLHipZ);
    rightLeg.hip.rotation.set(smRHipX, 0, smRHipZ);
    leftLeg.knee.rotation.set(smLKneeX, 0, 0);
    rightLeg.knee.rotation.set(smRKneeX, 0, 0);
    headGroup.rotation.set(smHeadX, smHeadY, 0);
    jawPivot.rotation.set(smJawX, 0, 0);
    hairBackGroup.rotation.set(smHairBackX, 0, 0);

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
    worldHeight: LOCAL_TOP_HEIGHT * SCALE,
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
