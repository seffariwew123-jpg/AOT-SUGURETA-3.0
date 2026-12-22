import * as THREE from 'three';
import { PartState, TitanPartKey } from './types';
import type { TitanPoseParams, TitanRig } from './titan';

interface LayerItem {
  obj: THREE.Object3D;
  layer: 'bone' | 'muscle' | 'skin';
  part: TitanPartKey;
  distFromChest: number;
  heightNorm: number;
  baseScale: THREE.Vector3;
  origMat?: THREE.Material;
}

function makeMuscleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#78171e');
  grad.addColorStop(0.5, '#9d252d');
  grad.addColorStop(1, '#6e141b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Clean, smooth longitudinal anime muscle fiber bands (no harsh speckles or pale dashes!)
  ctx.lineCap = 'round';
  for (let i = 0; i < 36; i++) {
    const x = ((i + 0.5) / 36) * 256;
    const isHighlight = i % 3 === 0;
    const isGroove = i % 4 === 1;
    ctx.strokeStyle = isHighlight
      ? 'rgba(202, 74, 78, 0.28)'
      : isGroove
        ? 'rgba(58, 9, 13, 0.34)'
        : 'rgba(138, 28, 34, 0.22)';
    ctx.lineWidth = isHighlight ? 5.5 : 4.0;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + (i % 2 === 0 ? 5 : -5), 128, x, 256);
    ctx.stroke();
  }

  // Soft vertical shading across muscle belly for clean volumetric anime look
  const sheen = ctx.createLinearGradient(0, 0, 256, 0);
  sheen.addColorStop(0, 'rgba(38, 4, 8, 0.24)');
  sheen.addColorStop(0.32, 'rgba(235, 118, 116, 0.14)');
  sheen.addColorStop(0.68, 'rgba(155, 36, 42, 0.04)');
  sheen.addColorStop(1, 'rgba(38, 4, 8, 0.24)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeUnderEyeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#5a1a1d');
  grad.addColorStop(0.45, '#8f2d2a');
  grad.addColorStop(1, '#4b1316');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 64);
  // Crisp radiating anime under-eye muscle striations (matching image_95530ead & image_e1a962aa)
  for (let i = 0; i < 8; i++) {
    const x = 10 + i * 15;
    ctx.fillStyle = 'rgba(32, 6, 8, 0.8)';
    ctx.fillRect(x, 6, 3.5, 52);
    ctx.fillStyle = 'rgba(205, 92, 78, 0.35)';
    ctx.fillRect(x + 4, 8, 5, 48);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSkinTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#ecd7cd');
  grad.addColorStop(0.5, '#e2c9be');
  grad.addColorStop(1, '#d4b8ad');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 36; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 18 + Math.random() * 44;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(148, 86, 86, 0.1)' : 'rgba(255, 242, 236, 0.16)');
    g.addColorStop(1, 'rgba(226, 201, 190, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeBlondeHairTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#c4a44f');
  grad.addColorStop(0.45, '#e9d184');
  grad.addColorStop(1, '#d2b460');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 42; i++) {
    const x = (i / 42) * 128;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,244,198,0.44)' : 'rgba(140,110,40,0.3)';
    ctx.fillRect(x, 0, 1.8, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBoneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e7dfd0';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(155, 140, 118, 0.16)' : 'rgba(255, 250, 240, 0.18)';
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 8 + Math.random() * 18, 4 + Math.random() * 10);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheekSplitTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8e1b24';
  ctx.fillRect(0, 0, 256, 64);
  // Crisp alternating dark-crimson & pale-tendon vertical hash fibers along cheek split!
  for (let i = 0; i < 16; i++) {
    const x = i * 16 + 4;
    ctx.fillStyle = i % 2 === 0 ? '#4d0c12' : '#e6cbc0';
    ctx.fillRect(x, 6, 4.5, 52);
  }
  // Sharp center horizontal parting groove
  ctx.fillStyle = '#2d060a';
  ctx.fillRect(0, 29, 256, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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
  ctx.save();
  ctx.translate(s * 0.5, s * 0.48);
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2 + (Math.random() - 0.5) * 0.04;
    ctx.rotate(a);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 130, 75, 0.34)' : 'rgba(42, 4, 5, 0.48)';
    ctx.fillRect(36 + Math.random() * 28, -1.5, 240, 2.2 + Math.random() * 4.2);
    ctx.rotate(-a);
  }
  ctx.restore();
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
 * High-Detail Crisp Blocky Female Titan Rig (Annie Leonhart — Roblox-style matching Attack Titan & Scout!):
 * - 100% crisp BoxGeometry anatomy (ZERO lumpy spheres or cylinders!)
 * - Straight, symmetric hourglass athletic silhouette with rich layered porcelain-ivory skin plates
 *   vs deep crimson striated raw muscle fibers matching all reference images.
 * - Faithful sculpted blocky mouth: muted-rose Cupid's bow lips, crisp parting line,
 *   exposed crimson cheek-split muscle bands with alternating vertical fiber hashes,
 *   under-lip vertical crease blocks, and articulated jaw revealing normal tight teeth on roar!
 * - Layered blocky blonde chin-length bob hair framing deep shadowed icy-blue eyes.
 * - Full 15-part bloody stumps, damage states (limp/crawl/trip/legBuckle/exploded), and dramatic
 *   kneel -> slump prone -> skin melt -> muscle melt -> bone skeleton -> ash decay death!
 */
export function createFemaleTitanRig(): TitanRig {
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
  const underEyeTex = makeUnderEyeTexture();
  const skinTex = makeSkinTexture();
  const hairTex = makeBlondeHairTexture();
  const boneTex = makeBoneTexture();
  const cheekSplitTex = makeCheekSplitTexture();
  const cocoonTex = makeCocoonBackdropTexture();
  textures.push(muscleTex, underEyeTex, skinTex, hairTex, boneTex, cheekSplitTex, cocoonTex);

  // Materials — high contrast porcelain-ivory skin armor vs deep crimson smooth muscle!
  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ece3d2', map: boneTex, roughness: 0.72, metalness: 0.04 })
  );
  const muscleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#9c2028', map: muscleTex, roughness: 0.52, metalness: 0.05 })
  );
  const muscleBrightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#b42b33', map: muscleTex, roughness: 0.48, metalness: 0.05 })
  );
  const underEyeMuscleMat = trackMat(
    new THREE.MeshStandardMaterial({ map: underEyeTex, roughness: 0.56, metalness: 0.03 })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#e6cfc6', map: skinTex, roughness: 0.62, metalness: 0.03 })
  );
  const skinLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f2e1da', map: skinTex, roughness: 0.58, metalness: 0.03 })
  );
  const skinShadowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#d0b4a9', map: skinTex, roughness: 0.68, metalness: 0.03 })
  );
  const skinCreviceMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#7a1f26', roughness: 0.7, metalness: 0.02 })
  );
  const knuckleWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f3ebe7', roughness: 0.5, metalness: 0.06 })
  );
  const blondeHairMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#e6cc7c', map: hairTex, roughness: 0.72, metalness: 0.04 })
  );
  const blondeLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f2dc98', map: hairTex, roughness: 0.68, metalness: 0.04 })
  );
  const blondeDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#c2a24d', map: hairTex, roughness: 0.76, metalness: 0.04 })
  );
  const socketDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#3b0e12', roughness: 0.85, metalness: 0.02 })
  );
  const scleraMat = trackMat(new THREE.MeshBasicMaterial({ color: '#f7f9fb' }));
  const irisRingMat = trackMat(new THREE.MeshBasicMaterial({ color: '#2b3a47' }));
  const icyIrisMat = trackMat(new THREE.MeshBasicMaterial({ color: '#b8d7ea' }));
  const pupilMat = trackMat(new THREE.MeshBasicMaterial({ color: '#141c24' }));
  const lipUpperMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#7d2f36', roughness: 0.36, metalness: 0.05 })
  );
  const lipLowerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#a84f56', roughness: 0.34, metalness: 0.05 })
  );
  const lipCreaseMat = trackMat(new THREE.MeshBasicMaterial({ color: '#2d080b' }));
  const cheekSplitMat = trackMat(
    new THREE.MeshStandardMaterial({ map: cheekSplitTex, roughness: 0.44, metalness: 0.05 })
  );
  const mouthCavityMat = trackMat(new THREE.MeshBasicMaterial({ color: '#240408' }));
  const teethMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f0ece2', roughness: 0.3, metalness: 0.04 })
  );
  const stumpBloodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#8f131b', emissive: '#3f0609', emissiveIntensity: 0.35, roughness: 0.36, metalness: 0.1 })
  );
  const chamberDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#4a0b0e', map: muscleTex, roughness: 0.55, side: THREE.BackSide })
  );

  const registerLayer = <T extends THREE.Object3D>(
    obj: T,
    layer: 'bone' | 'muscle' | 'skin',
    distFromChest: number,
    heightNorm: number,
    part: TitanPartKey
  ): T => {
    const origMat = obj instanceof THREE.Mesh ? (obj.material as THREE.Material) : undefined;
    layers.push({
      obj,
      layer,
      part,
      distFromChest: THREE.MathUtils.clamp(distFromChest, 0, 1),
      heightNorm: THREE.MathUtils.clamp(heightNorm, 0, 1),
      baseScale: obj.scale.clone(),
      origMat,
    });
    return obj;
  };

  const makeBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    layer: 'bone' | 'muscle' | 'skin',
    distFromChest: number,
    heightNorm: number,
    part: TitanPartKey
  ) =>
    registerLayer(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat),
      layer,
      distFromChest,
      heightNorm,
      part
    );

  const makeStump = (w: number, h: number, d: number) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), stumpBloodMat);
    m.visible = false;
    return m;
  };

  // Straight symmetric ~14m height matching Attack Titan's scale language (2.74 vs 2.90)
  const SCALE = 2.74;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(SCALE);
  root.add(body);

  // ── 1. PELVIS / HIPS (y = 7.4) -> crisp sculpted hourglass hips! ──
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 7.4, 0);
  body.add(pelvis);

  const lowerTorsoSocket = new THREE.Object3D();
  pelvis.add(lowerTorsoSocket);

  pelvis.add(makeBox(2.42, 0.88, 1.18, boneMat, 'bone', 0.22, 0.49, 'lowerTorso'));
  for (const s of [-1, 1] as const) {
    const hipSocketBone = makeBox(0.68, 0.68, 0.72, boneMat, 'bone', 0.26, 0.46, 'lowerTorso');
    hipSocketBone.position.set(s * 0.94, -0.32, 0);
    pelvis.add(hipSocketBone);
  }
  pelvis.add(makeBox(2.82, 1.18, 1.48, muscleMat, 'muscle', 0.24, 0.49, 'lowerTorso'));

  // Wide sleek pale ivory pelvis & outer hip armor plates
  const pelvisPlate = makeBox(3.04, 1.24, 1.64, skinMat, 'skin', 0.26, 0.49, 'lowerTorso');
  pelvis.add(pelvisPlate);

  const frontShield = makeBox(1.32, 1.38, 0.26, skinLightMat, 'skin', 0.26, 0.48, 'lowerTorso');
  frontShield.position.set(0, -0.06, -0.82);
  pelvis.add(frontShield);

  for (const s of [-1, 1] as const) {
    // Wider sculpted blocky hip side flares
    const hipFlare = makeBox(0.46, 1.22, 1.56, skinMat, 'skin', 0.27, 0.49, 'lowerTorso');
    hipFlare.position.set(s * 1.56, -0.1, 0.04);
    pelvis.add(hipFlare);

    // Crisp crimson iliac V-cut strip framing lower abs/pelvis
    const iliacCut = makeBox(0.24, 1.06, 0.22, muscleMat, 'skin', 0.27, 0.5, 'lowerTorso');
    iliacCut.position.set(s * 0.88, 0.14, -0.84);
    iliacCut.rotation.z = s * 0.34;
    pelvis.add(iliacCut);

    // Clean hip-crevice dark edge line
    const iliacLine = makeBox(0.08, 1.02, 0.24, skinCreviceMat, 'skin', 0.27, 0.5, 'lowerTorso');
    iliacLine.position.set(s * 0.72, 0.12, -0.86);
    iliacLine.rotation.z = s * 0.34;
    pelvis.add(iliacLine);

    // Blocky glute plates on back (+Z)
    const glutePlate = makeBox(1.32, 1.26, 0.34, skinLightMat, 'skin', 0.27, 0.49, 'lowerTorso');
    glutePlate.position.set(s * 0.72, -0.06, 0.86);
    pelvis.add(glutePlate);
  }
  const gluteSplit = makeBox(0.14, 1.24, 0.2, skinCreviceMat, 'skin', 0.28, 0.49, 'lowerTorso');
  gluteSplit.position.set(0, -0.08, 0.96);
  pelvis.add(gluteSplit);

  const leftHipStump = makeStump(1.36, 0.34, 1.46);
  leftHipStump.position.set(-0.98, -0.58, 0);
  pelvis.add(leftHipStump);
  const rightHipStump = makeStump(1.36, 0.34, 1.46);
  rightHipStump.position.set(0.98, -0.58, 0);
  pelvis.add(rightHipStump);

  // ── 2. UPPER TORSO (pivot y = 7.9, shoulders ~12.0) -> crisp hourglass anatomy! ──
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 7.9, 0);
  body.add(upperBody);

  const chestSocket = new THREE.Object3D();
  chestSocket.position.set(0, 2.75, 0);
  upperBody.add(chestSocket);

  const waistSeverStump = makeStump(2.68, 0.48, 1.62);
  waistSeverStump.position.set(0, 0.08, 0);
  upperBody.add(waistSeverStump);
  const waistSpineStump = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.54, 0.58)), boneMat);
  waistSpineStump.position.set(0, -0.16, 0.32);
  waistSpineStump.visible = false;
  upperBody.add(waistSpineStump);

  // Internal skeleton (visible during lightning formation & bone-only death decomposition!)
  for (let i = 0; i < 6; i++) {
    const vert = makeBox(0.46, 0.42, 0.46, boneMat, 'bone', Math.abs(i - 2) * 0.05, 0.51 + i * 0.055, 'upperTorso');
    vert.position.set(0, 0.25 + i * 0.64, 0.28);
    upperBody.add(vert);
  }
  for (const ny of [4.15, 4.72, 5.26, 5.75]) {
    const nv = makeBox(0.44, 0.46, 0.44, boneMat, 'bone', 0.24, 0.82, 'upperTorso');
    nv.position.set(0, ny, 0.14);
    upperBody.add(nv);
  }
  const sternumBone = makeBox(0.44, 2.18, 0.26, boneMat, 'bone', 0.03, 0.68, 'upperTorso');
  sternumBone.position.set(0, 2.95, -0.66);
  upperBody.add(sternumBone);

  for (let r = 0; r < 6; r++) {
    const ry = 1.56 + r * 0.43;
    const rw = 1.18 + Math.sin((r / 5) * Math.PI * 0.85) * 0.34;
    for (const s of [-1, 1] as const) {
      const ribF = makeBox(rw, 0.2, 0.22, boneMat, 'bone', 0.05 + Math.abs(r - 3) * 0.03, 0.59 + r * 0.035, 'upperTorso');
      ribF.position.set(s * rw * 0.52, ry, -0.62);
      upperBody.add(ribF);
      const ribS = makeBox(0.22, 0.2, 1.05, boneMat, 'bone', 0.09, 0.59 + r * 0.035, 'upperTorso');
      ribS.position.set(s * rw * 0.94, ry, -0.06);
      upperBody.add(ribS);
      const ribB = makeBox(rw * 0.86, 0.2, 0.22, boneMat, 'bone', 0.1, 0.59 + r * 0.035, 'upperTorso');
      ribB.position.set(s * rw * 0.44, ry, 0.4);
      upperBody.add(ribB);
    }
  }
  for (const s of [-1, 1] as const) {
    const clav = makeBox(2.26, 0.24, 0.26, boneMat, 'bone', 0.14, 0.8, 'upperTorso');
    clav.position.set(s * 1.14, 4.18, -0.38);
    upperBody.add(clav);
    const scapula = makeBox(1.24, 0.86, 0.24, boneMat, 'bone', 0.16, 0.77, 'upperTorso');
    scapula.position.set(s * 1.48, 3.74, 0.42);
    upperBody.add(scapula);
    const sBridge = makeBox(0.76, 0.78, 0.78, boneMat, 'bone', 0.22, 0.78, 'upperTorso');
    sBridge.position.set(s * 2.1, 4.04, 0);
    upperBody.add(sBridge);
  }

  // Bloody shoulder stumps (when upper arm severed)
  const leftShoulderStump = makeStump(0.32, 1.24, 1.32);
  leftShoulderStump.position.set(-1.92, 4.04, 0);
  upperBody.add(leftShoulderStump);
  const rightShoulderStump = makeStump(0.32, 1.24, 1.32);
  rightShoulderStump.position.set(1.92, 4.04, 0);
  upperBody.add(rightShoulderStump);

  // Muscle core (exposed deep crimson striated muscle!)
  const abMuscle = makeBox(2.28, 2.22, 1.44, muscleMat, 'muscle', 0.12, 0.57, 'upperTorso');
  abMuscle.position.set(0, 1.12, -0.02);
  upperBody.add(abMuscle);
  const chestMuscle = makeBox(3.68, 2.42, 1.66, muscleMat, 'muscle', 0.06, 0.72, 'upperTorso');
  chestMuscle.position.set(0, 3.16, -0.06);
  upperBody.add(chestMuscle);

  // Outer waist skin layer = deep crimson exposed obliques framing pale segmented abs!
  const waistCore = makeBox(2.34, 2.16, 1.48, muscleMat, 'skin', 0.13, 0.57, 'upperTorso');
  waistCore.position.set(0, 1.08, -0.02);
  upperBody.add(waistCore);

  // Upper ribcage crimson shell (shows under sides of bust!)
  const chestCore = makeBox(3.64, 2.38, 1.68, muscleMat, 'skin', 0.08, 0.72, 'upperTorso');
  chestCore.position.set(0, 3.18, -0.06);
  upperBody.add(chestCore);

  // Pale ivory upper chest / collarbone armor plate + diagonal crimson sternum slits!
  const collarPlate = makeBox(3.76, 1.06, 1.82, skinLightMat, 'skin', 0.1, 0.79, 'upperTorso');
  collarPlate.position.set(0, 4.02, -0.06);
  upperBody.add(collarPlate);

  // Crisp blocky feminine bust plates (raised higher onto upper pectoral line!)
  for (const s of [-1, 1] as const) {
    const bustMain = makeBox(1.52, 1.2, 0.64, skinLightMat, 'skin', 0.08, 0.75, 'upperTorso');
    bustMain.position.set(s * 0.88, 3.44, -1.06);
    upperBody.add(bustMain);

    const bustFront = makeBox(1.26, 0.92, 0.24, skinLightMat, 'skin', 0.08, 0.75, 'upperTorso');
    bustFront.position.set(s * 0.88, 3.42, -1.4);
    upperBody.add(bustFront);

    const underBustCut = makeBox(1.48, 0.12, 0.34, skinCreviceMat, 'skin', 0.09, 0.71, 'upperTorso');
    underBustCut.position.set(s * 0.88, 2.8, -1.16);
    upperBody.add(underBustCut);

    // Iconic diagonal crimson muscle slits across upper chest / sternum!
    for (let k = 0; k < 3; k++) {
      const slit = makeBox(0.92 - k * 0.12, 0.1, 0.14, muscleBrightMat, 'skin', 0.09, 0.78, 'upperTorso');
      slit.position.set(s * (0.64 + k * 0.06), 4.1 - k * 0.22, -0.96);
      slit.rotation.z = s * -0.22;
      upperBody.add(slit);
    }

    // Crisp collarbone highlight bar
    const clavBar = makeBox(1.48, 0.16, 0.2, skinMat, 'skin', 0.1, 0.8, 'upperTorso');
    clavBar.position.set(s * 0.92, 4.38, -0.92);
    upperBody.add(clavBar);

    // Serratus crimson rib fingers along side waist
    for (let r = 0; r < 4; r++) {
      const rib = makeBox(0.22, 0.18, 0.96, muscleBrightMat, 'skin', 0.14, 0.56 + r * 0.04, 'upperTorso');
      rib.position.set(s * 1.24, 1.88 - r * 0.36, -0.14);
      rib.rotation.x = 0.22;
      upperBody.add(rib);
    }
  }
  const sternumLine = makeBox(0.18, 1.98, 0.16, skinCreviceMat, 'skin', 0.09, 0.74, 'upperTorso');
  sternumLine.position.set(0, 3.24, -1.14);
  upperBody.add(sternumLine);

  // Iconic segmented pale ivory 6-pack abs column (contrasts sharply against crimson obliques!)
  const lineaAlba = makeBox(0.16, 2.18, 0.18, skinCreviceMat, 'skin', 0.13, 0.57, 'upperTorso');
  lineaAlba.position.set(0, 1.18, -0.82);
  upperBody.add(lineaAlba);
  for (let row = 0; row < 4; row++) {
    const ry = 0.42 + row * 0.5;
    const hNorm = 0.52 + row * 0.04;
    for (const s of [-1, 1] as const) {
      const ab = makeBox(0.62, 0.38, 0.22, skinMat, 'skin', 0.13, hNorm, 'upperTorso');
      ab.position.set(s * 0.42, ry, -0.82);
      upperBody.add(ab);
      const abCut = makeBox(0.66, 0.09, 0.22, skinCreviceMat, 'skin', 0.13, hNorm, 'upperTorso');
      abCut.position.set(s * 0.42, ry - 0.24, -0.81);
      upperBody.add(abCut);
    }
  }

  // High-detail back anatomy: pale scapula plates + crimson lats + pale spine strip!
  for (const s of [-1, 1] as const) {
    const scapPlate = makeBox(1.24, 1.38, 0.26, skinMat, 'skin', 0.17, 0.76, 'upperTorso');
    scapPlate.position.set(s * 1.06, 3.68, 0.84);
    upperBody.add(scapPlate);
    const latStrip = makeBox(0.92, 2.38, 0.22, muscleBrightMat, 'skin', 0.16, 0.68, 'upperTorso');
    latStrip.position.set(s * 1.02, 1.98, 0.76);
    upperBody.add(latStrip);
    // Clean sloping shoulder trapezius block
    const trap = makeBox(1.24, 0.68, 1.56, skinLightMat, 'skin', 0.18, 0.81, 'upperTorso');
    trap.position.set(s * 1.18, 4.52, 0.04);
    trap.rotation.z = s * -0.22;
    upperBody.add(trap);
  }
  const spineStrip = makeBox(0.28, 3.85, 0.24, skinMat, 'skin', 0.17, 0.68, 'upperTorso');
  spineStrip.position.set(0, 2.38, 0.82);
  upperBody.add(spineStrip);
  const spineLine = makeBox(0.08, 3.82, 0.26, skinCreviceMat, 'skin', 0.17, 0.68, 'upperTorso');
  spineLine.position.set(0, 2.38, 0.83);
  upperBody.add(spineLine);

  // Slender athletic crimson neck with pale vertical front tendon cords!
  const neckMuscle = makeBox(1.18, 1.36, 1.12, muscleMat, 'muscle', 0.26, 0.84, 'upperTorso');
  neckMuscle.position.set(0, 4.88, 0.14);
  upperBody.add(neckMuscle);
  const neckSkin = makeBox(1.28, 1.36, 1.18, muscleMat, 'skin', 0.28, 0.84, 'upperTorso');
  neckSkin.position.set(0, 4.88, 0.14);
  upperBody.add(neckSkin);
  for (const s of [-1, 1] as const) {
    const neckCord = makeBox(0.22, 1.34, 0.22, skinLightMat, 'skin', 0.28, 0.84, 'upperTorso');
    neckCord.position.set(s * 0.42, 4.86, -0.4);
    neckCord.rotation.z = s * 0.12;
    upperBody.add(neckCord);
    const napeCord = makeBox(0.26, 1.28, 0.22, skinMat, 'skin', 0.28, 0.83, 'upperTorso');
    napeCord.position.set(s * 0.36, 4.84, 0.72);
    upperBody.add(napeCord);
  }

  // Razor-cut vertical nape slit (opens cleanly when peeking/exiting via G or F!)
  const napeSlitGroup = new THREE.Group();
  napeSlitGroup.position.set(0, 4.25, 0.86);
  napeSlitGroup.visible = false;
  upperBody.add(napeSlitGroup);
  const slitBacking = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 1.88, 0.22)), chamberDarkMat);
  slitBacking.position.set(0, 0, -0.06);
  napeSlitGroup.add(slitBacking);
  const slitLeftDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 1.88, 0.2)), skinMat);
  slitLeftDoor.position.set(-0.22, 0, 0.04);
  napeSlitGroup.add(slitLeftDoor);
  const slitRightDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 1.88, 0.2)), skinMat);
  slitRightDoor.position.set(0.22, 0, 0.04);
  napeSlitGroup.add(slitRightDoor);

  // ── Sleek Glossy Diamond Hardening & Full-Body Crystal Materials (T & Z!) ──
  const hardCrystalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.3,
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
      emissiveIntensity: 0.44,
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

  // Smooth diamond spine armor plate sealing the Female Titan nape (T ability)
  const napeHardGroup = new THREE.Group();
  napeHardGroup.position.set(0, 4.25, 0.98);
  napeHardGroup.visible = false;
  upperBody.add(napeHardGroup);
  const napeOuterPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 2.16, 0.3)), hardCrystalMat);
  const napeInnerCore = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.98, 1.82, 0.38)), hardCrystalBrightMat);
  napeInnerCore.position.set(0, 0, 0.04);
  napeHardGroup.add(napeOuterPlate, napeInnerCore);

  // Expanding diamond crest radiating from chest center when Z crystal freeze begins
  const chestCrystalBurst = new THREE.Group();
  chestCrystalBurst.position.set(0, 2.75, -0.96);
  chestCrystalBurst.visible = false;
  upperBody.add(chestCrystalBurst);
  const chestCoreOcta = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.64, 0)), diamondWaveFrontMat);
  chestCoreOcta.scale.set(1.25, 1.2, 0.4);
  chestCrystalBurst.add(chestCoreOcta);
  const chestPlateRing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 1.42, 0.14)), hardCrystalBrightMat);
  chestCrystalBurst.add(chestPlateRing);

  // Spiderweb fracture lines spread across torso/shoulders/back during 60s crystal shatter collapse!
  const crystalCrackDarkMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#03253a', transparent: true, opacity: 0.92 })
  );
  const crystalCrackEdgeMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.85 })
  );
  const crackLinesGroup = new THREE.Group();
  crackLinesGroup.visible = false;
  upperBody.add(crackLinesGroup);
  const crackSpecs = [
    { x: -0.58, y: 2.95, z: -1.04, h: 2.1, rz: 0.48, w: 0.08 },
    { x: 0.52, y: 2.75, z: -1.06, h: 2.3, rz: -0.56, w: 0.085 },
    { x: 0.06, y: 2.25, z: -1.02, h: 1.75, rz: 0.16, w: 0.07 },
    { x: -1.12, y: 3.45, z: -0.96, h: 1.4, rz: 0.92, w: 0.065 },
    { x: 1.18, y: 3.3, z: -0.96, h: 1.5, rz: -0.82, w: 0.065 },
    { x: -0.4, y: 2.9, z: 1.06, h: 2.2, rz: -0.42, w: 0.08 },
    { x: 0.65, y: 3.05, z: 1.04, h: 1.95, rz: 0.62, w: 0.075 },
    { x: 0.05, y: 1.45, z: -0.88, h: 1.45, rz: -0.32, w: 0.07 },
    { x: -0.78, y: 1.5, z: 0.84, h: 1.35, rz: 0.54, w: 0.065 },
    { x: 0.86, y: 1.55, z: 0.84, h: 1.45, rz: -0.48, w: 0.065 },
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
    branch.position.set(cs.x + (i % 2 === 0 ? 0.22 : -0.22), cs.y + 0.18, cs.z + (cs.z < 0 ? -0.02 : 0.02));
    branch.rotation.z = cs.rz + (i % 2 === 0 ? 0.9 : -0.85);
    crackLinesGroup.add(branch);
  }

  // Inside Person fiery crimson cocoon backdrop
  const insideCocoon = new THREE.Group();
  insideCocoon.position.set(0, 3.3, 0.32);
  insideCocoon.visible = false;
  upperBody.add(insideCocoon);
  const cocoonBackDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(5.6, 4.4)),
    trackMat(new THREE.MeshBasicMaterial({ map: cocoonTex, side: THREE.DoubleSide }))
  );
  cocoonBackDisc.position.set(0, 1.48, 0.65);
  cocoonBackDisc.rotation.y = Math.PI;
  insideCocoon.add(cocoonBackDisc);
  const cocoonWallL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 4.4, 3.2)), chamberDarkMat);
  cocoonWallL.position.set(-2.3, 1.48, -0.35);
  const cocoonWallR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 4.4, 3.2)), chamberDarkMat);
  cocoonWallR.position.set(2.3, 1.48, -0.35);
  const cocoonTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.3, 3.2)), chamberDarkMat);
  cocoonTop.position.set(0, 3.45, -0.35);
  const cocoonBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.3, 3.2)), chamberDarkMat);
  cocoonBot.position.set(0, -0.5, -0.35);
  insideCocoon.add(cocoonWallL, cocoonWallR, cocoonTop, cocoonBot);
  const cocoonRimLight = new THREE.PointLight('#ff5a2a', 0, 14, 0.7);
  cocoonRimLight.position.set(0, 1.55, 0.35);
  const cocoonFaceKey = new THREE.PointLight('#ffe8d6', 0, 10, 0.9);
  cocoonFaceKey.position.set(0.28, 1.66, -1.25);
  insideCocoon.add(cocoonRimLight, cocoonFaceKey);

  // Shifter sockets matching Attack Titan conventions
  const napeSeatSocket = new THREE.Object3D();
  napeSeatSocket.position.set(0, 3.3, 0.32);
  upperBody.add(napeSeatSocket);
  const napePeekSocket = new THREE.Object3D();
  napePeekSocket.position.set(0, 3.65, 1.58);
  upperBody.add(napePeekSocket);
  const napeSocket = new THREE.Object3D();
  napeSocket.position.set(0, 4.25, 1.0);
  upperBody.add(napeSocket);
  const exitSocket = new THREE.Object3D();
  exitSocket.position.set(0, 4.45, 3.0);
  upperBody.add(exitSocket);
  const insideCamSocket = new THREE.Object3D();
  insideCamSocket.position.set(0.08, 4.85, -1.35);
  upperBody.add(insideCamSocket);

  // ── 3. CRISP BLOCKY FEMALE TITAN HEAD, BLONDE BOB HAIR & ICONIC MOUTH (100% BoxGeometry!) ──
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 5.45, -0.14);
  upperBody.add(headGroup);

  const headSocket = new THREE.Object3D();
  headSocket.position.set(0, 1.25, 0);
  headGroup.add(headSocket);

  const firstPersonCamSocket = new THREE.Object3D();
  firstPersonCamSocket.position.set(0, 1.48, -1.28);
  headGroup.add(firstPersonCamSocket);

  // Inner skull bone & muscle layers
  const skullUpper = makeBox(1.56, 1.38, 1.52, boneMat, 'bone', 0.34, 0.92, 'head');
  skullUpper.position.set(0, 1.24, -0.02);
  headGroup.add(skullUpper);
  const skullJawBone = makeBox(1.18, 0.5, 1.12, boneMat, 'bone', 0.37, 0.87, 'head');
  skullJawBone.position.set(0, 0.36, -0.16);
  headGroup.add(skullJawBone);

  const headMuscle = makeBox(1.74, 1.72, 1.68, muscleMat, 'muscle', 0.35, 0.92, 'head');
  headMuscle.position.set(0, 1.1, 0);
  headGroup.add(headMuscle);

  // Crisp blocky pale ivory outer head (slightly slimmer & sharper than Attack Titan!)
  const headSkin = makeBox(1.88, 1.46, 1.84, skinMat, 'skin', 0.38, 0.93, 'head');
  headSkin.position.set(0, 1.34, -0.02);
  headGroup.add(headSkin);

  // Cheek blocks flanking mouth opening (with crisp angled anime cheek-gash slits!)
  for (const s of [-1, 1] as const) {
    const backCheek = makeBox(0.36, 0.76, 0.88, skinMat, 'skin', 0.4, 0.89, 'head');
    backCheek.position.set(s * 0.76, 0.38, 0.46);
    headGroup.add(backCheek);

    const upperCheek = makeBox(0.38, 0.32, 1.06, skinMat, 'skin', 0.4, 0.9, 'head');
    upperCheek.position.set(s * 0.75, 0.68, -0.4);
    headGroup.add(upperCheek);

    // Subtle crisp diagonal crimson cheek-split gashes extending outward/upward like image_95530ead & image_e1a962aa
    const cheekGashMain = makeBox(0.1, 0.14, 0.98, cheekSplitMat, 'skin', 0.41, 0.89, 'head');
    cheekGashMain.position.set(s * 0.92, 0.56, -0.34);
    cheekGashMain.rotation.x = 0.24;
    headGroup.add(cheekGashMain);

    for (let g = 0; g < 3; g++) {
      const dash = makeBox(0.08, 0.075, 0.18 - g * 0.02, lipCreaseMat, 'skin', 0.41, 0.89, 'head');
      dash.position.set(s * 0.95, 0.52 + g * 0.09, -0.64 + g * 0.26);
      dash.rotation.x = 0.42;
      headGroup.add(dash);
    }

    // Crisp ear blocks
    const ear = makeBox(0.16, 0.46, 0.32, skinShadowMat, 'skin', 0.42, 0.93, 'head');
    ear.position.set(s * 0.97, 1.12, 0.08);
    headGroup.add(ear);
  }

  // Dark mouth interior cavity + clean normal tight teeth row (ONLY visible when jaw opens downward!)
  const mouthCavity = makeBox(1.28, 0.44, 0.98, mouthCavityMat, 'skin', 0.4, 0.88, 'head');
  mouthCavity.position.set(0, 0.34, -0.36);
  headGroup.add(mouthCavity);

  // Ripped-cheek / unhinged-jaw muscle tear overlays (hidden during idle & normal roar; peel open during eating & torn-jaw roar!)
  interface CheekTearRig {
    side: -1 | 1;
    group: THREE.Group;
    rawMuscle: THREE.Mesh;
    bloodRim: THREE.Mesh;
    flapUpper: THREE.Mesh;
    flapLower: THREE.Mesh;
    strands: THREE.Mesh[];
  }
  const cheekTearRigs: CheekTearRig[] = [];
  for (const s of [-1, 1] as const) {
    const tearGroup = new THREE.Group();
    tearGroup.position.set(s * 0.88, 0.44, -0.52);
    tearGroup.visible = false;
    headGroup.add(tearGroup);

    // Raw torn red cheek muscle backing exposed deep inside the ripped corner
    const rawMuscleGeo = new THREE.BoxGeometry(0.18, 0.54, 0.72);
    geometries.push(rawMuscleGeo);
    const rawMuscle = new THREE.Mesh(rawMuscleGeo, muscleMat);
    rawMuscle.position.set(s * -0.06, -0.08, 0.08);
    tearGroup.add(rawMuscle);

    // Wet glistening dark-blood ripped border along the split
    const bloodRimGeo = new THREE.BoxGeometry(0.14, 0.16, 0.78);
    geometries.push(bloodRimGeo);
    const bloodRim = new THREE.Mesh(bloodRimGeo, stumpBloodMat);
    bloodRim.position.set(s * 0.03, 0.12, 0.02);
    tearGroup.add(bloodRim);

    // Peeling skin flaps (upper & lower cheek edges ripping outward/backward!)
    const flapUpperGeo = new THREE.BoxGeometry(0.11, 0.22, 0.58);
    geometries.push(flapUpperGeo);
    const flapUpper = new THREE.Mesh(flapUpperGeo, skinMat);
    flapUpper.position.set(s * 0.09, 0.16, -0.02);
    tearGroup.add(flapUpper);

    const flapLowerGeo = new THREE.BoxGeometry(0.11, 0.24, 0.56);
    geometries.push(flapLowerGeo);
    const flapLower = new THREE.Mesh(flapLowerGeo, skinShadowMat);
    flapLower.position.set(s * 0.11, -0.22, 0.04);
    tearGroup.add(flapLower);

    // Stretched bloody muscle/tendon fibers bridging upper cheek to dropped lower jaw
    const strands: THREE.Mesh[] = [];
    for (let st = 0; st < 3; st++) {
      const sGeo = new THREE.BoxGeometry(0.055, 0.56, 0.065);
      geometries.push(sGeo);
      const strand = new THREE.Mesh(sGeo, st === 1 ? stumpBloodMat : muscleBrightMat);
      strand.position.set(s * 0.04, -0.14, -0.2 + st * 0.18);
      tearGroup.add(strand);
      strands.push(strand);
    }

    cheekTearRigs.push({ side: s, group: tearGroup, rawMuscle, bloodRim, flapUpper, flapLower, strands });
  }

  const upperTeethBar = makeBox(1.08, 0.12, 0.12, teethMat, 'skin', 0.41, 0.89, 'head');
  upperTeethBar.position.set(0, 0.45, -0.84);
  headGroup.add(upperTeethBar);
  for (let i = 0; i < 6; i++) {
    const gap = makeBox(0.018, 0.12, 0.13, mouthCavityMat, 'skin', 0.41, 0.89, 'head');
    gap.position.set(-0.44 + i * 0.176, 0.45, -0.845);
    headGroup.add(gap);
  }

  // ── ICONIC UPPER LIP (sculpted blocky muted-rose with sharp dark outline & Cupid's bow!) ──
  const upperFaceBand = makeBox(1.88, 0.26, 0.28, skinMat, 'skin', 0.39, 0.9, 'head');
  upperFaceBand.position.set(0, 0.62, -0.8);
  headGroup.add(upperFaceBand);

  const uLipCenter = makeBox(0.24, 0.08, 0.14, lipUpperMat, 'skin', 0.4, 0.9, 'head');
  uLipCenter.position.set(0, 0.52, -0.94);
  headGroup.add(uLipCenter);
  for (const s of [-1, 1] as const) {
    const uLipSide = makeBox(0.38, 0.085, 0.14, lipUpperMat, 'skin', 0.4, 0.9, 'head');
    uLipSide.position.set(s * 0.28, 0.535, -0.92);
    uLipSide.rotation.z = s * -0.1;
    headGroup.add(uLipSide);
    // Crisp dark-crimson corner slit extending cleanly outward from lips toward cheek
    const cornerSplit = makeBox(0.32, 0.075, 0.12, lipCreaseMat, 'skin', 0.4, 0.89, 'head');
    cornerSplit.position.set(s * 0.66, 0.535, -0.89);
    cornerSplit.rotation.z = s * 0.26;
    headGroup.add(cornerSplit);
  }

  // Articulated clean blocky lower jaw & tapered chin (pivots DOWNWARD smoothly on scream/roar!)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.4, -0.02);
  headGroup.add(jawPivot);

  const lowerJawBlock = makeBox(1.56, 0.3, 1.04, skinMat, 'skin', 0.41, 0.86, 'head');
  lowerJawBlock.position.set(0, -0.2, -0.34);
  jawPivot.add(lowerJawBlock);

  const chinBlock = makeBox(0.92, 0.28, 0.34, skinLightMat, 'skin', 0.42, 0.85, 'head');
  chinBlock.position.set(0, -0.21, -0.82);
  jawPivot.add(chinBlock);

  const chinTip = makeBox(0.58, 0.14, 0.28, skinLightMat, 'skin', 0.42, 0.84, 'head');
  chinTip.position.set(0, -0.36, -0.81);
  jawPivot.add(chinTip);

  // Normal tight lower teeth bar
  const lowerTeethBar = makeBox(1.04, 0.12, 0.12, teethMat, 'skin', 0.42, 0.87, 'head');
  lowerTeethBar.position.set(0, -0.02, -0.81);
  jawPivot.add(lowerTeethBar);
  for (let i = 0; i < 6; i++) {
    const gap = makeBox(0.018, 0.12, 0.13, mouthCavityMat, 'skin', 0.42, 0.87, 'head');
    gap.position.set(-0.42 + i * 0.168, -0.02, -0.815);
    jawPivot.add(gap);
  }

  // Sculpted blocky fuller lower lip + sharp parting line
  const lowerLipMid = makeBox(0.72, 0.095, 0.14, lipLowerMat, 'skin', 0.42, 0.87, 'head');
  lowerLipMid.position.set(0, 0.015, -0.92);
  jawPivot.add(lowerLipMid);
  const lipPartLine = makeBox(0.96, 0.036, 0.12, lipCreaseMat, 'skin', 0.42, 0.87, 'head');
  lipPartLine.position.set(0, 0.068, -0.93);
  jawPivot.add(lipPartLine);

  // Subtle vertical crease strokes directly below lower lip on chin (seen clearly in image_95530ead)
  for (const i of [-1.5, -0.5, 0.5, 1.5]) {
    const crease = makeBox(0.035, 0.16 - Math.abs(i) * 0.02, 0.05, lipCreaseMat, 'skin', 0.42, 0.86, 'head');
    crease.position.set(i * 0.14, -0.15, -0.98);
    jawPivot.add(crease);
  }

  const mouthSocket = new THREE.Object3D();
  mouthSocket.position.set(0, 0.36, -1.16);
  headGroup.add(mouthSocket);

  // Crisp blocky nose bridge & under-shadow (matching image_e1a962aa clean anime nose!)
  const noseBridge = makeBox(0.2, 0.44, 0.22, skinLightMat, 'skin', 0.4, 0.91, 'head');
  noseBridge.position.set(0, 0.92, -0.98);
  headGroup.add(noseBridge);
  const noseUnder = makeBox(0.22, 0.08, 0.2, skinShadowMat, 'skin', 0.4, 0.9, 'head');
  noseUnder.position.set(0, 0.7, -0.96);
  headGroup.add(noseUnder);

  // ── LOWERED, CLEARLY VISIBLE INTENSE EYES + CURVED STRIATED UNDER-EYE MUSCLE POUCHES ──
  const upperLids: THREE.Mesh[] = [];
  const lowerLids: THREE.Mesh[] = [];
  for (const s of [-1, 1] as const) {
    // Upper shadowed lash/socket rim
    const socket = makeBox(0.66, 0.32, 0.1, socketDarkMat, 'skin', 0.4, 0.93, 'head');
    socket.position.set(s * 0.46, 1.15, -0.92);
    socket.rotation.z = s * 0.14;
    headGroup.add(socket);

    // Striated rust-crimson under-eye muscle pouch (iconic Female Titan look from image_95530ead & image_e1a962aa!)
    const underPouch = makeBox(0.62, 0.24, 0.11, underEyeMuscleMat, 'skin', 0.4, 0.92, 'head');
    underPouch.position.set(s * 0.46, 0.96, -0.925);
    underPouch.rotation.z = s * 0.16;
    headGroup.add(underPouch);

    // Large crisp bright white sclera so eyes pop sharply even below bangs!
    const sclera = makeBox(0.48, 0.2, 0.08, scleraMat, 'skin', 0.4, 0.93, 'head');
    sclera.position.set(s * 0.46, 1.12, -0.965);
    sclera.rotation.z = s * 0.1;
    headGroup.add(sclera);

    // Dark outer iris ring + icy pale-blue/gray iris + sharp tiny pupil
    const irisRing = makeBox(0.22, 0.18, 0.06, irisRingMat, 'skin', 0.4, 0.93, 'head');
    irisRing.position.set(s * 0.43, 1.12, -0.99);
    headGroup.add(irisRing);

    const iris = makeBox(0.16, 0.14, 0.06, icyIrisMat, 'skin', 0.4, 0.93, 'head');
    iris.position.set(s * 0.43, 1.12, -1.0);
    headGroup.add(iris);

    const pupil = makeBox(0.065, 0.065, 0.06, pupilMat, 'skin', 0.4, 0.93, 'head');
    pupil.position.set(s * 0.43, 1.12, -1.012);
    headGroup.add(pupil);

    const uLid = makeBox(0.58, 0.14, 0.1, socketDarkMat, 'skin', 0.4, 0.94, 'head');
    uLid.position.set(s * 0.46, 1.24, -0.985);
    uLid.rotation.z = s * 0.18;
    headGroup.add(uLid);
    upperLids.push(uLid);

    const lLid = makeBox(0.54, 0.08, 0.09, socketDarkMat, 'skin', 0.4, 0.92, 'head');
    lLid.position.set(s * 0.46, 1.01, -0.975);
    lLid.rotation.z = s * 0.12;
    headGroup.add(lLid);
    lowerLids.push(lLid);

    const brow = makeBox(0.68, 0.11, 0.12, blondeDarkMat, 'skin', 0.41, 0.95, 'head');
    brow.position.set(s * 0.42, 1.36, -0.99);
    brow.rotation.z = s * 0.28;
    headGroup.add(brow);
  }

  // ── CRISP BLOCKY BLONDE CHIN-LENGTH BOB HAIR (parted cleanly above the eyes so BOTH eyes shine!) ──
  const hairTop = makeBox(2.14, 0.56, 2.1, blondeHairMat, 'skin', 0.42, 0.98, 'head');
  hairTop.position.set(0, 2.08, 0.04);
  headGroup.add(hairTop);

  const hairCrownHi = makeBox(1.86, 0.18, 1.82, blondeLightMat, 'skin', 0.42, 0.99, 'head');
  hairCrownHi.position.set(0, 2.38, 0.04);
  headGroup.add(hairCrownHi);

  const hairBackGroup = new THREE.Group();
  hairBackGroup.position.set(0, 1.86, 0.9);
  headGroup.add(hairBackGroup);

  const hairBack = makeBox(2.12, 1.66, 0.5, blondeHairMat, 'skin', 0.43, 0.94, 'head');
  hairBack.position.set(0, -0.68, 0.02);
  hairBackGroup.add(hairBack);

  const hairBackTip = makeBox(1.78, 0.64, 0.36, blondeDarkMat, 'skin', 0.44, 0.9, 'head');
  hairBackTip.position.set(0, -1.62, 0.08);
  hairBackGroup.add(hairBackTip);

  for (const s of [-1, 1] as const) {
    const hairSide = makeBox(0.36, 1.62, 1.84, blondeHairMat, 'skin', 0.43, 0.94, 'head');
    hairSide.position.set(s * 1.0, 1.38, 0.1);
    headGroup.add(hairSide);

    const sideLock = makeBox(0.28, 1.24, 0.36, blondeLightMat, 'skin', 0.44, 0.92, 'head');
    sideLock.position.set(s * 0.96, 0.88, -0.74);
    headGroup.add(sideLock);

    const sideTip = makeBox(0.2, 0.64, 0.28, blondeDarkMat, 'skin', 0.44, 0.89, 'head');
    sideTip.position.set(s * 0.88, 0.38, -0.76);
    headGroup.add(sideTip);
  }

  // High hairline crown band — keeps BOTH eyes 100% uncovered!
  const hairBangs = makeBox(2.04, 0.32, 0.28, blondeHairMat, 'skin', 0.44, 0.97, 'head');
  hairBangs.position.set(0, 1.94, -0.92);
  headGroup.add(hairBangs);

  // Iconic parted bangs framing OUTER temples + thin center lock down nose bridge (just like image_95530ead & image_e1a962aa!)
  const bangSpecs = [
    { x: -0.82, y: 1.62, h: 0.66, w: 0.28, rz: 0.08, mat: blondeHairMat },
    { x: -0.58, y: 1.72, h: 0.42, w: 0.24, rz: 0.14, mat: blondeLightMat },
    { x: 0.0, y: 1.54, h: 0.66, w: 0.16, rz: -0.06, mat: blondeLightMat },
    { x: 0.56, y: 1.72, h: 0.42, w: 0.24, rz: -0.14, mat: blondeLightMat },
    { x: 0.82, y: 1.62, h: 0.66, w: 0.28, rz: -0.08, mat: blondeDarkMat },
  ];
  for (const b of bangSpecs) {
    const tuft = makeBox(b.w, b.h, 0.2, b.mat, 'skin', 0.45, 0.96, 'head');
    tuft.position.set(b.x, b.y, -0.98);
    tuft.rotation.z = b.rz;
    headGroup.add(tuft);
  }

  // ── 4. SLENDER ATHLETIC BLOCKY ARMS (pale deltoid caps + crimson muscles + white knuckles!) ──
  const buildArm = (side: -1 | 1) => {
    const upperPart: TitanPartKey = side === -1 ? 'leftUpperArm' : 'rightUpperArm';
    const lowerPart: TitanPartKey = side === -1 ? 'leftLowerArm' : 'rightLowerArm';
    const handPart: TitanPartKey = side === -1 ? 'leftHand' : 'rightHand';

    const shoulder = new THREE.Group();
    shoulder.position.set(side * 2.48, 3.96, 0);
    upperBody.add(shoulder);

    const upperArmSocket = new THREE.Object3D();
    upperArmSocket.position.set(0, -1.25, 0);
    shoulder.add(upperArmSocket);

    // Crisp blocky pale ivory deltoid shoulder cap
    shoulder.add(makeBox(0.76, 0.92, 0.76, boneMat, 'bone', 0.32, 0.78, upperPart));
    shoulder.add(makeBox(1.18, 1.18, 1.22, muscleMat, 'muscle', 0.34, 0.78, upperPart));
    shoulder.add(makeBox(1.36, 1.28, 1.38, skinLightMat, 'skin', 0.36, 0.78, upperPart));

    const dSeam = makeBox(1.4, 0.12, 1.42, skinCreviceMat, 'skin', 0.37, 0.76, upperPart);
    dSeam.position.set(0, -0.62, 0);
    shoulder.add(dSeam);

    // Slender athletic blocky crimson upper arm
    const uaBone = makeBox(0.44, 2.66, 0.44, boneMat, 'bone', 0.42, 0.7, upperPart);
    uaBone.position.set(0, -1.42, 0);
    shoulder.add(uaBone);
    const uaMuscle = makeBox(0.98, 2.58, 1.04, muscleMat, 'muscle', 0.45, 0.7, upperPart);
    uaMuscle.position.set(0, -1.42, 0);
    shoulder.add(uaMuscle);
    const uaSkin = makeBox(1.1, 2.62, 1.14, muscleBrightMat, 'skin', 0.48, 0.7, upperPart);
    uaSkin.position.set(0, -1.42, 0);
    shoulder.add(uaSkin);

    // Outer pale fascia/armor strip down bicep
    const uaStripe = makeBox(0.22, 2.02, 0.62, skinMat, 'skin', 0.49, 0.7, upperPart);
    uaStripe.position.set(side * 0.56, -1.42, -0.02);
    shoulder.add(uaStripe);

    const elbowStump = makeStump(1.16, 0.28, 1.2);
    elbowStump.position.set(0, -2.72, 0);
    shoulder.add(elbowStump);

    // Elbow pivot + pale ivory blocky elbow cap
    const elbow = new THREE.Group();
    elbow.position.set(0, -2.74, 0);
    shoulder.add(elbow);

    const lowerArmSocket = new THREE.Object3D();
    lowerArmSocket.position.set(0, -1.22, 0);
    elbow.add(lowerArmSocket);

    elbow.add(makeBox(0.6, 0.56, 0.6, boneMat, 'bone', 0.5, 0.61, lowerPart));
    const elbowCap = makeBox(0.84, 0.62, 0.26, skinLightMat, 'skin', 0.52, 0.6, lowerPart);
    elbowCap.position.set(0, 0, 0.5);
    elbow.add(elbowCap);

    const faBone = makeBox(0.4, 2.58, 0.4, boneMat, 'bone', 0.56, 0.57, lowerPart);
    faBone.position.set(0, -1.26, 0);
    elbow.add(faBone);
    const faMuscle = makeBox(0.92, 2.54, 0.94, muscleMat, 'muscle', 0.6, 0.57, lowerPart);
    faMuscle.position.set(0, -1.22, 0);
    elbow.add(faMuscle);
    const faSkin = makeBox(1.04, 2.58, 1.06, muscleBrightMat, 'skin', 0.64, 0.57, lowerPart);
    faSkin.position.set(0, -1.22, 0);
    elbow.add(faSkin);
    const faStripe = makeBox(0.18, 2.02, 0.5, skinMat, 'skin', 0.65, 0.57, lowerPart);
    faStripe.position.set(side * 0.52, -1.22, -0.06);
    elbow.add(faStripe);

    const wristStump = makeStump(1.0, 0.26, 1.02);
    wristStump.position.set(0, -2.48, 0);
    elbow.add(wristStump);

    // Iconic pale white knuckles/hands (seen in images 1, 2, 6, 8!)
    const wristCuff = makeBox(0.98, 0.22, 1.0, skinLightMat, 'skin', 0.74, 0.49, handPart);
    wristCuff.position.set(0, -2.54, 0);
    elbow.add(wristCuff);
    const handBone = makeBox(0.58, 0.84, 0.7, boneMat, 'bone', 0.76, 0.47, handPart);
    handBone.position.set(0, -2.84, -0.04);
    elbow.add(handBone);
    const handMuscle = makeBox(0.88, 0.92, 0.96, muscleMat, 'muscle', 0.79, 0.47, handPart);
    handMuscle.position.set(0, -2.9, -0.04);
    elbow.add(handMuscle);
    const handSkin = makeBox(1.02, 1.0, 1.08, muscleBrightMat, 'skin', 0.82, 0.47, handPart);
    handSkin.position.set(0, -2.9, -0.04);
    elbow.add(handSkin);
    // White knuckle armor caps on outer back of fist!
    const knucklePlate = makeBox(0.28, 0.56, 1.02, knuckleWhiteMat, 'skin', 0.84, 0.47, handPart);
    knucklePlate.position.set(side * 0.46, -2.96, -0.04);
    elbow.add(knucklePlate);
    const thumb = makeBox(0.32, 0.48, 0.38, knuckleWhiteMat, 'skin', 0.84, 0.47, handPart);
    thumb.position.set(-side * 0.54, -2.86, -0.4);
    elbow.add(thumb);

    const handSocket = new THREE.Object3D();
    handSocket.position.set(0, -3.14, -0.16);
    elbow.add(handSocket);

    // Diamond-plated hardening wrapping fist + wrist->forearm upward (Female T!)
    const handHardGroup = new THREE.Group();
    handHardGroup.position.set(0, -2.9, -0.04);
    handHardGroup.visible = false;
    const hPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 1.16, 1.28)), hardCrystalMat);
    const hKnuck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.72, 1.16)), hardCrystalBrightMat);
    hKnuck.position.set(side * 0.56, -0.06, 0);
    handHardGroup.add(hPlate, hKnuck);
    elbow.add(handHardGroup);

    const forearmHardGroup = new THREE.Group();
    forearmHardGroup.position.set(0, -2.48, 0);
    forearmHardGroup.visible = false;
    const faPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 2.58, 1.22)), hardCrystalMat);
    faPlate.position.set(0, 1.26, 0);
    const faFacet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 2.24, 0.72)), hardCrystalBrightMat);
    faFacet.position.set(side * 0.56, 1.24, -0.04);
    forearmHardGroup.add(faPlate, faFacet);
    elbow.add(forearmHardGroup);

    return {
      shoulder,
      elbow,
      upperArmSocket,
      lowerArmSocket,
      handSocket,
      elbowStump,
      wristStump,
      handHardGroup,
      forearmHardGroup,
    };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ── 5. LONG SHAPELY ATHLETIC BLOCKY LEGS (crimson striated muscle + bold ivory stripes!) ──
  const buildLeg = (side: -1 | 1) => {
    const upperPart: TitanPartKey = side === -1 ? 'leftUpperLeg' : 'rightUpperLeg';
    const lowerPart: TitanPartKey = side === -1 ? 'leftLowerLeg' : 'rightLowerLeg';
    const footPart: TitanPartKey = side === -1 ? 'leftFoot' : 'rightFoot';

    const hip = new THREE.Group();
    hip.position.set(side * 1.04, 7.1, 0);
    body.add(hip);

    const upperLegSocket = new THREE.Object3D();
    upperLegSocket.position.set(0, -1.65, 0);
    hip.add(upperLegSocket);

    const tBone = makeBox(0.56, 3.16, 0.56, boneMat, 'bone', 0.42, 0.36, upperPart);
    tBone.position.set(0, -1.65, 0);
    hip.add(tBone);
    const tMuscle = makeBox(1.36, 3.38, 1.44, muscleMat, 'muscle', 0.46, 0.36, upperPart);
    tMuscle.position.set(0, -1.65, 0);
    hip.add(tMuscle);
    const tSkin = makeBox(1.54, 3.46, 1.62, muscleBrightMat, 'skin', 0.5, 0.36, upperPart);
    tSkin.position.set(0, -1.65, 0);
    hip.add(tSkin);

    // Bold pale ivory outer armor band + front quad stripe (matches images 3, 4, 6, 8!)
    const thighOuter = makeBox(0.32, 3.12, 1.18, skinLightMat, 'skin', 0.51, 0.36, upperPart);
    thighOuter.position.set(side * 0.72, -1.6, -0.04);
    hip.add(thighOuter);
    const thighFrontStripe = makeBox(0.56, 2.98, 0.28, skinMat, 'skin', 0.51, 0.36, upperPart);
    thighFrontStripe.position.set(side * 0.26, -1.62, -0.78);
    hip.add(thighFrontStripe);
    const thighSeam = makeBox(0.1, 2.92, 0.3, skinCreviceMat, 'skin', 0.51, 0.36, upperPart);
    thighSeam.position.set(-side * 0.08, -1.64, -0.78);
    hip.add(thighSeam);

    const kneeStump = makeStump(1.42, 0.3, 1.48);
    kneeStump.position.set(0, -3.34, 0);
    hip.add(kneeStump);

    // Knee pivot -> slender blocky calf & shin
    const knee = new THREE.Group();
    knee.position.set(0, -3.4, 0);
    hip.add(knee);

    const lowerLegSocket = new THREE.Object3D();
    lowerLegSocket.position.set(0, -1.52, 0);
    knee.add(lowerLegSocket);

    const cBone = makeBox(0.46, 3.06, 0.46, boneMat, 'bone', 0.64, 0.18, lowerPart);
    cBone.position.set(0, -1.52, 0);
    knee.add(cBone);
    const cMuscle = makeBox(1.1, 3.24, 1.18, muscleMat, 'muscle', 0.68, 0.18, lowerPart);
    cMuscle.position.set(0, -1.52, 0);
    knee.add(cMuscle);
    const cSkin = makeBox(1.24, 3.32, 1.32, muscleBrightMat, 'skin', 0.72, 0.18, lowerPart);
    cSkin.position.set(0, -1.52, 0);
    knee.add(cSkin);

    // Crisp pale ivory knee cap + vertical shin tendon strip + ankle cuff band!
    const kneeCap = makeBox(0.92, 0.72, 0.3, skinLightMat, 'skin', 0.72, 0.27, lowerPart);
    kneeCap.position.set(0, -0.18, -0.68);
    knee.add(kneeCap);
    const shinStripe = makeBox(0.36, 2.74, 0.22, skinLightMat, 'skin', 0.73, 0.17, lowerPart);
    shinStripe.position.set(0, -1.82, -0.64);
    knee.add(shinStripe);
    const calfOuterStripe = makeBox(0.24, 2.58, 0.74, skinMat, 'skin', 0.73, 0.18, lowerPart);
    calfOuterStripe.position.set(side * 0.58, -1.66, 0.04);
    knee.add(calfOuterStripe);
    const ankleCuff = makeBox(1.28, 0.3, 1.36, skinLightMat, 'skin', 0.78, 0.07, lowerPart);
    ankleCuff.position.set(0, -3.02, 0);
    knee.add(ankleCuff);

    const ankleStump = makeStump(1.16, 0.26, 1.24);
    ankleStump.position.set(0, -3.14, 0);
    knee.add(ankleStump);

    // Slender blocky crimson foot with pale ivory toe-bar cap
    const fBone = makeBox(0.86, 0.44, 1.72, boneMat, 'bone', 0.88, 0.03, footPart);
    fBone.position.set(0, -3.42, -0.34);
    knee.add(fBone);
    const fMuscle = makeBox(1.06, 0.56, 2.02, muscleMat, 'muscle', 0.92, 0.03, footPart);
    fMuscle.position.set(0, -3.42, -0.36);
    knee.add(fMuscle);
    const fSkin = makeBox(1.18, 0.64, 2.26, muscleBrightMat, 'skin', 0.96, 0.03, footPart);
    fSkin.position.set(0, -3.42, -0.38);
    knee.add(fSkin);
    const toeBar = makeBox(1.18, 0.34, 0.38, skinLightMat, 'skin', 0.97, 0.02, footPart);
    toeBar.position.set(0, -3.52, -1.36);
    knee.add(toeBar);

    const footSocket = new THREE.Object3D();
    footSocket.position.set(0, -3.72, -0.4);
    knee.add(footSocket);

    // Diamond-plated hardening wrapping BOTH foot AND shin/lower leg upward (Female T special!)
    const footHardGroup = new THREE.Group();
    footHardGroup.position.set(0, -3.44, -0.38);
    footHardGroup.visible = false;
    const ftPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, 0.84, 2.54)), hardCrystalMat);
    const ftToe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.52, 0.58)), hardCrystalBrightMat);
    ftToe.position.set(0, -0.08, -1.08);
    footHardGroup.add(ftPlate, ftToe);
    knee.add(footHardGroup);

    const shinHardGroup = new THREE.Group();
    shinHardGroup.position.set(0, -3.1, 0);
    shinHardGroup.visible = false;
    const shPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 3.24, 1.5)), hardCrystalMat);
    shPlate.position.set(0, 1.6, 0);
    const shCrest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 2.98, 0.32)), hardCrystalBrightMat);
    shCrest.position.set(0, 1.54, -0.74);
    const shKnee = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.16, 0.86, 0.42)), hardCrystalBrightMat);
    shKnee.position.set(0, 2.92, -0.76);
    shinHardGroup.add(shPlate, shCrest, shKnee);
    knee.add(shinHardGroup);

    return {
      hip,
      knee,
      upperLegSocket,
      lowerLegSocket,
      footSocket,
      kneeStump,
      ankleStump,
      footHardGroup,
      shinHardGroup,
    };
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

  let runCycle = 0;
  let lastStepHalf = 0;

  // Smoothed pose channels matching Attack Titan heavy realistic motion & death collapse
  let smPoseInit = false;
  let smBodyY = 0;
  let smBodyRotX = 0;
  let smBodyRotY = 0;
  let smBodyRotZ = 0;
  let smTorsoX = 0;
  let smTorsoY = 0;
  let smTorsoZ = 0;
  let smLShX = 0;
  let smRShX = 0;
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
  let smHeadZ = 0;
  let smJawX = 0;
  let smJawTear = 0;
  let smHairBackX = 0;
  let wasCrystalFrozen = false;

  // Reusable math scratch objects for quaternion Muay Thai roundhouse kick solver (zero per-frame allocs)
  const _mtInvBodyQ = new THREE.Quaternion();
  const _mtTargetQ = new THREE.Quaternion();
  const _mtRestQ = new THREE.Quaternion();
  const _mtMat = new THREE.Matrix4();
  const _mtThighW = new THREE.Vector3();
  const _mtBackW = new THREE.Vector3();
  const _mtThighL = new THREE.Vector3();
  const _mtBackL = new THREE.Vector3();
  const _mtX = new THREE.Vector3();
  const _mtY = new THREE.Vector3();
  const _mtZ = new THREE.Vector3();
  const _mtEul = new THREE.Euler(0, 0, 0, 'XYZ');
  const setLimbDirQuat = (
    hipObj: THREE.Object3D,
    invBodyQ: THREE.Quaternion,
    worldDir: THREE.Vector3,
    worldBackDir: THREE.Vector3,
    blend: number,
    restX: number,
    restZ: number
  ) => {
    _mtThighL.copy(worldDir).applyQuaternion(invBodyQ).normalize();
    _mtBackL.copy(worldBackDir).applyQuaternion(invBodyQ);
    _mtY.copy(_mtThighL).negate().normalize(); // local -Y points down the leg
    _mtZ.copy(_mtBackL).addScaledVector(_mtY, -_mtBackL.dot(_mtY));
    if (_mtZ.lengthSq() < 1e-5) {
      _mtZ.set(0, 0, 1).addScaledVector(_mtY, -_mtY.z);
      if (_mtZ.lengthSq() < 1e-5) _mtZ.set(1, 0, 0);
    }
    _mtZ.normalize();
    _mtX.crossVectors(_mtY, _mtZ).normalize();
    _mtMat.makeBasis(_mtX, _mtY, _mtZ);
    _mtTargetQ.setFromRotationMatrix(_mtMat);
    if (blend >= 0.999) {
      hipObj.quaternion.copy(_mtTargetQ);
    } else {
      _mtEul.set(restX, 0, restZ, 'XYZ');
      _mtRestQ.setFromEuler(_mtEul);
      hipObj.quaternion.copy(_mtRestQ).slerp(_mtTargetQ, THREE.MathUtils.clamp(blend, 0, 1));
    }
  };

  const isPartVisible = (part: TitanPartKey, states?: Partial<Record<TitanPartKey, PartState>>) => {
    if (!states) return true;
    const st = states[part];
    return st !== 'severed' && st !== 'bandaged';
  };

  const updatePose = (p: TitanPoseParams): { footstepSide: 'left' | 'right' | null } => {
    const dt = p.dt;
    let footstepSide: 'left' | 'right' | null = null;

    const fp = THREE.MathUtils.clamp(p.formationProgress, 0, 1);
    const decomp = THREE.MathUtils.clamp(p.decomposeProgress, 0, 1);
    const bDecay = THREE.MathUtils.clamp(p.boneDecayProgress, 0, 1);
    const states = p.titanPartStates;
    const regens = p.titanRegenProgress;

    const hasUpperL = isPartVisible('leftUpperArm', states);
    const hasLowerL = hasUpperL && isPartVisible('leftLowerArm', states);
    const hasHandL = hasLowerL && isPartVisible('leftHand', states);
    const hasUpperR = isPartVisible('rightUpperArm', states);
    const hasLowerR = hasUpperR && isPartVisible('rightLowerArm', states);
    const hasHandR = hasLowerR && isPartVisible('rightHand', states);
    const hasLowerTorso = !p.exploded && isPartVisible('lowerTorso', states);
    const hasUpperLegL = hasLowerTorso && isPartVisible('leftUpperLeg', states);
    const hasLowerLegL = hasUpperLegL && isPartVisible('leftLowerLeg', states);
    const hasFootL = hasLowerLegL && isPartVisible('leftFoot', states);
    const hasUpperLegR = hasLowerTorso && isPartVisible('rightUpperLeg', states);
    const hasLowerLegR = hasUpperLegR && isPartVisible('rightLowerLeg', states);
    const hasFootR = hasLowerLegR && isPartVisible('rightFoot', states);

    // Update bloody stumps cleanly when parts are severed
    waistSeverStump.visible = !hasLowerTorso;
    waistSpineStump.visible = !hasLowerTorso;
    leftShoulderStump.visible = !hasUpperL && decomp < 0.8;
    rightShoulderStump.visible = !hasUpperR && decomp < 0.8;
    leftArm.elbowStump.visible = hasUpperL && !hasLowerL && decomp < 0.8;
    rightArm.elbowStump.visible = hasUpperR && !hasLowerR && decomp < 0.8;
    leftArm.wristStump.visible = hasLowerL && !hasHandL && decomp < 0.8;
    rightArm.wristStump.visible = hasLowerR && !hasHandR && decomp < 0.8;
    leftHipStump.visible = hasLowerTorso && !hasUpperLegL && decomp < 0.8;
    rightHipStump.visible = hasLowerTorso && !hasUpperLegR && decomp < 0.8;
    leftLeg.kneeStump.visible = hasUpperLegL && !hasLowerLegL && decomp < 0.8;
    rightLeg.kneeStump.visible = hasUpperLegR && !hasLowerLegR && decomp < 0.8;
    leftLeg.ankleStump.visible = hasLowerLegL && !hasFootL && decomp < 0.8;
    rightLeg.ankleStump.visible = hasLowerLegR && !hasFootR && decomp < 0.8;

    // Layer reveal (bone -> muscle -> skin on lightning formation, top-down skin->muscle->bone decay on death!)
    for (let i = 0; i < layers.length; i++) {
      const it = layers[i];
      if (it.part === 'head' && p.hideHead) {
        it.obj.visible = false;
        continue;
      }
      if (p.exploded && it.part !== 'head' && it.part !== 'upperTorso' && !it.part.includes('Arm') && !it.part.includes('Hand')) {
        it.obj.visible = false;
        continue;
      }
      // Check active part regeneration (if regenerating 0..1 -> bone -> muscle -> skin!)
      const pState = states?.[it.part];
      let partVis = true;
      let regenScale = 1;
      if (pState === 'severed' || pState === 'bandaged') {
        partVis = false;
      } else if (pState === 'regenerating') {
        const rp = regens?.[it.part] ?? 0;
        const start = it.layer === 'bone' ? 0.0 : it.layer === 'muscle' ? 0.35 : 0.65;
        const t = smoothRange(rp, start, start + 0.32);
        partVis = t > 0.02;
        regenScale = easeOutCubic(t);
      }

      // Formation animation
      let formVis = true;
      let formScale = 1;
      if (fp < 0.999) {
        const delay = it.layer === 'bone' ? 0 : it.layer === 'muscle' ? 0.24 : 0.44;
        const start = delay + it.distFromChest * 0.34;
        const t = smoothRange(fp, start, start + 0.22);
        formVis = t > 0.01;
        formScale = easeOutCubic(t);
      }

      // Smooth top-down organic death decomposition matching Attack Titan:
      // Stage 1 (0..1 decomp): skin melts smoothly to zero -> muscle melts to zero -> pure white skeleton left!
      // Stage 2 (0..1 bDecay): bone skeleton shrinks & crumbles smoothly to ash!
      let s = formScale * regenScale;
      let partVisible = partVis && formVis;
      if (partVisible && decomp > 0.001) {
        const heightLag = (1 - it.heightNorm) * 0.48;
        if (it.layer === 'skin') {
          const melt = smoothRange(decomp, heightLag, heightLag + 0.34);
          s *= 1 - melt;
        } else if (it.layer === 'muscle') {
          const melt = smoothRange(decomp, heightLag + 0.18, heightLag + 0.5);
          s *= 1 - melt;
        }
      }
      if (partVisible && bDecay > 0.001 && it.layer === 'bone') {
        const heightLag = (1 - it.heightNorm) * 0.45;
        const decay = smoothRange(bDecay, heightLag, heightLag + 0.52);
        s *= 1 - decay;
      }

      if (!partVisible || s <= 0.015) {
        it.obj.visible = false;
      } else {
        it.obj.visible = true;
        if (s < 0.999) {
          it.obj.scale.set(it.baseScale.x * s, it.baseScale.y * s, it.baseScale.z * s);
        } else {
          it.obj.scale.copy(it.baseScale);
        }
      }
    }

    // Nape slit opening when peeking/exiting
    const napeOpen = THREE.MathUtils.clamp(p.napeCutAmount, 0, 1);
    napeSlitGroup.visible = napeOpen > 0.02 && decomp < 0.6;
    slitLeftDoor.position.x = -0.22 - napeOpen * 0.34;
    slitRightDoor.position.x = 0.22 + napeOpen * 0.34;

    // Inside cockpit cocoon mode
    insideCocoon.visible = Boolean(p.insideView);
    cocoonRimLight.intensity = p.insideView ? 5.2 : 0;
    cocoonFaceKey.intensity = p.insideView ? 2.6 : 0;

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

    // Eyes shut cleanly over the lowered eyes during kneel/death collapse (unless peeking!)
    const eyesShut =
      p.eyesClosedOverride || (!p.eyesOpenOverride && (kneel > 0.5 || decomp > 0.05))
        ? 1
        : 0;
    for (let i = 0; i < upperLids.length; i++) {
      upperLids[i].scale.y = 1 + eyesShut * 1.3;
      upperLids[i].position.y = 1.24 - eyesShut * 0.08;
      lowerLids[i].position.y = 1.01 + eyesShut * 0.06;
    }

    // Exact Attack Titan slump & boneFall timings:
    // Kneel & sit forward as flesh melts; stretch flat forward onto stomach as skeleton emerges!
    const standHold = Boolean(p.standHold);
    const slump = standHold ? 0 : decomp > 0 ? smoothRange(decomp, 0.08, 0.68) : 0;
    const boneFallRaw = THREE.MathUtils.clamp((decomp - 0.78) / 0.22 + bDecay * 1.45, 0, 1);
    const fall = standHold ? 0 : decomp >= 0.78 || bDecay > 0 ? easeOutCubic(boneFallRaw) : 0;

    const applyHardeningAndCrystalFX = () => {
      const hProg = THREE.MathUtils.clamp(p.hardeningProgress ?? (p.hardened ? 1 : 0), 0, 1);
      const showHard = hProg > 0.01 && !p.insideView && decomp < 0.45;
      const limbGrow = easeOutCubic(smoothRange(hProg, 0.05, 0.46));
      const upperGrow = easeOutCubic(smoothRange(hProg, 0.34, 0.84));
      const napeGrow = easeOutCubic(smoothRange(hProg, 0.56, 1.0));

      leftArm.handHardGroup.visible = showHard && limbGrow > 0.02 && hasHandL;
      if (leftArm.handHardGroup.visible) leftArm.handHardGroup.scale.set(THREE.MathUtils.lerp(0.65, 1, limbGrow), THREE.MathUtils.lerp(0.15, 1, limbGrow), THREE.MathUtils.lerp(0.65, 1, limbGrow));
      leftArm.forearmHardGroup.visible = showHard && upperGrow > 0.02 && hasLowerL;
      if (leftArm.forearmHardGroup.visible) leftArm.forearmHardGroup.scale.set(THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)), Math.max(0.02, upperGrow), THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)));

      rightArm.handHardGroup.visible = showHard && limbGrow > 0.02 && hasHandR;
      if (rightArm.handHardGroup.visible) rightArm.handHardGroup.scale.set(THREE.MathUtils.lerp(0.65, 1, limbGrow), THREE.MathUtils.lerp(0.15, 1, limbGrow), THREE.MathUtils.lerp(0.65, 1, limbGrow));
      rightArm.forearmHardGroup.visible = showHard && upperGrow > 0.02 && hasLowerR;
      if (rightArm.forearmHardGroup.visible) rightArm.forearmHardGroup.scale.set(THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)), Math.max(0.02, upperGrow), THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)));

      leftLeg.footHardGroup.visible = showHard && limbGrow > 0.02 && hasFootL;
      if (leftLeg.footHardGroup.visible) leftLeg.footHardGroup.scale.set(THREE.MathUtils.lerp(0.65, 1, limbGrow), THREE.MathUtils.lerp(0.18, 1, limbGrow), THREE.MathUtils.lerp(0.65, 1, limbGrow));
      leftLeg.shinHardGroup.visible = showHard && upperGrow > 0.02 && hasLowerLegL;
      if (leftLeg.shinHardGroup.visible) leftLeg.shinHardGroup.scale.set(THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)), Math.max(0.02, upperGrow), THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)));

      rightLeg.footHardGroup.visible = showHard && limbGrow > 0.02 && hasFootR;
      if (rightLeg.footHardGroup.visible) rightLeg.footHardGroup.scale.set(THREE.MathUtils.lerp(0.65, 1, limbGrow), THREE.MathUtils.lerp(0.18, 1, limbGrow), THREE.MathUtils.lerp(0.65, 1, limbGrow));
      rightLeg.shinHardGroup.visible = showHard && upperGrow > 0.02 && hasLowerLegR;
      if (rightLeg.shinHardGroup.visible) rightLeg.shinHardGroup.scale.set(THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)), Math.max(0.02, upperGrow), THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)));

      napeHardGroup.visible = showHard && napeGrow > 0.02;
      if (napeHardGroup.visible) {
        napeHardGroup.scale.set(THREE.MathUtils.lerp(0.42, 1, napeGrow), THREE.MathUtils.lerp(0.12, 1, napeGrow), THREE.MathUtils.lerp(0.5, 1, napeGrow));
      }

      // Full-Body Crystal Freeze Statue (Z): exact Attack Titan smooth outward diamond wave, pulse & crack collapse!
      const cFreeze = THREE.MathUtils.clamp(p.crystalFreeze ?? 0, 0, 1);
      const cCrack = THREE.MathUtils.clamp(p.crystalCrack ?? 0, 0, 1);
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
        const frontWidth = cFreeze < 0.985 ? 0.085 : 0;
        for (let i = 0; i < layers.length; i++) {
          const item = layers[i];
          const m = item.obj as THREE.Mesh;
          if (!m.isMesh || !item.origMat) continue;
          if (item.distFromChest <= cFreeze) {
            if (frontWidth > 0 && cFreeze - item.distFromChest < frontWidth) {
              m.material = diamondWaveFrontMat;
            } else {
              m.material =
                item.layer === 'bone' ? diamondBoneMat : item.layer === 'muscle' ? diamondMuscleMat : diamondSkinMat;
            }
          } else {
            m.material = item.origMat;
          }
        }
        diamondSkinMat.emissiveIntensity = 0.22 + (cFreeze < 0.99 ? 0.18 : 0.04) - cCrack * 0.14;
        diamondMuscleMat.emissiveIntensity = 0.28 + (cFreeze < 0.99 ? 0.18 : 0.05) - cCrack * 0.14;
        if (cCrack > 0.02) {
          const shakeAmp = cCrack < 0.3 ? cCrack * 0.72 : 0.24 * (1 - cCrack * 0.35);
          body.position.x = Math.sin(p.time * 54) * shakeAmp;
          body.position.z = Math.cos(p.time * 41) * shakeAmp * 0.65;
          if (cCrack > 0.28) {
            const dropT = (cCrack - 0.28) / 0.72;
            body.position.y -= dropT * dropT * 5.2 * SCALE;
          }
        }
        if (cCrack > 0.24) {
          const dropFrac = (cCrack - 0.24) / 0.76;
          for (let i = 0; i < layers.length; i++) {
            const item = layers[i];
            const jitter = ((i * 37) % 11) * 0.015;
            if (item.heightNorm + jitter > 1.08 - dropFrac * 1.24) item.obj.visible = false;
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
    };

    if (exploded) {
      // Catastrophic slam: matches Attack Titan forward prone collapse (-Z forward!)
      const flatY = THREE.MathUtils.lerp(-7.15, -7.32, fall);
      body.position.set(0, flatY * SCALE, 0);
      body.rotation.set(THREE.MathUtils.lerp(-1.32, -1.52, fall), 0, 0.08);
      pelvis.rotation.set(0, 0, 0);
      upperBody.rotation.set(THREE.MathUtils.lerp(-0.14, 0.0, fall), 0, 0);
      headGroup.rotation.set(THREE.MathUtils.lerp(-0.22, 0.06, fall), 0.38, 0);
      jawPivot.rotation.set(-0.14, 0, 0);
      leftArm.shoulder.rotation.set(0.32, 0, -0.78);
      rightArm.shoulder.rotation.set(0.24, 0, 0.85);
      leftArm.elbow.rotation.set(0.35, 0, 0);
      rightArm.elbow.rotation.set(0.28, 0, 0);
      hairBackGroup.rotation.set(-0.05, 0, 0);
      applyHardeningAndCrystalFX();
      return { footstepSide: null };
    }

    const moving = p.grounded && p.speed > 1.2 && kneel < 0.1 && trip < 0.1 && buckle < 0.1 && !exploded;
    const sprintBlend = moving ? THREE.MathUtils.clamp((p.speed - 20) / 14, 0, 1) : 0;
    if (moving) {
      const rate = crawling
        ? THREE.MathUtils.clamp(p.speed * 0.36, 1.8, 5.2)
        : limping
          ? THREE.MathUtils.clamp(p.speed * 0.28, 2.2, 4.6)
          : THREE.MathUtils.clamp(p.speed * 0.24, 2.0, 8.0);
      runCycle += dt * rate;
      if (!crawling) {
        const cosP = Math.cos(runCycle);
        if (lastStepHalf !== 0) {
          if (cosP < 0 && lastStepHalf >= 0) footstepSide = 'left';
          else if (cosP >= 0 && lastStepHalf < 0) footstepSide = 'right';
        }
        lastStepHalf = cosP >= 0 ? 1 : -1;
      } else {
        lastStepHalf = 0;
      }
    } else {
      lastStepHalf = 0;
    }

    if (crawling) {
      // Exact Attack Titan prone belly crawl (-1.38 forward onto stomach, +X arms pulling ahead!)
      const pull = moving ? Math.sin(runCycle) : 0;
      const twoArms = hasUpperL && hasUpperR;
      const bodyRock = moving ? Math.sin(runCycle) * (twoArms ? 0.14 : 0.22) : 0;

      body.position.set(0, (0.95 + (moving ? Math.abs(Math.sin(runCycle)) * 0.18 : breathe * 0.04)) * SCALE, 0);
      body.rotation.set(-1.38, 0, bodyRock);
      pelvis.position.set(0, 7.4, 0);
      pelvis.rotation.set(0, 0, 0);
      upperBody.rotation.set(0.12, moving ? -pull * (twoArms ? 0.16 : 0.24) : 0, 0);
      leftArm.shoulder.rotation.set(hasUpperL ? 1.55 + (twoArms ? pull * 0.72 : pull * 0.85) : 0, 0, -0.38);
      rightArm.shoulder.rotation.set(hasUpperR ? 1.55 + (twoArms ? -pull * 0.72 : pull * 0.85) : 0, 0, 0.38);
      leftArm.elbow.rotation.set(hasUpperL ? 0.45 + Math.max(0, -pull) * 0.55 : 0, 0, 0);
      rightArm.elbow.rotation.set(hasUpperR ? 0.45 + Math.max(0, pull) * 0.55 : 0, 0, 0);
      headGroup.rotation.set(1.15, Math.sin(p.time * 1.1) * 0.05, 0);
      jawPivot.rotation.set(-0.08, 0, 0);
      hairBackGroup.rotation.set(-0.1, 0, 0);
      leftLeg.hip.rotation.set(0.12, 0, 0);
      rightLeg.hip.rotation.set(0.12, 0, 0);
      leftLeg.knee.rotation.set(-0.15, 0, 0);
      rightLeg.knee.rotation.set(-0.15, 0, 0);
      applyHardeningAndCrystalFX();
      return { footstepSide: null };
    }

    const walkAmp = moving ? THREE.MathUtils.clamp(p.speed / 15, 0.3, 1.0) : 0;
    const sw = Math.sin(runCycle) * walkAmp;

    const limpDrop = limping ? Math.max(0, Math.sin(runCycle + (limpSide < 0 ? Math.PI : 0))) * 0.65 * walkAmp : 0;
    const walkBob = moving
      ? Math.abs(Math.sin(runCycle)) * (0.36 + sprintBlend * 0.2) * walkAmp - limpDrop
      : breathe * 0.07;

    let baseBodyY = THREE.MathUtils.lerp(walkBob, -4.62, kneel);
    if (buckle > 0) baseBodyY = THREE.MathUtils.lerp(baseBodyY, -5.85, easeOutCubic(buckle));
    if (trip > 0) baseBodyY = THREE.MathUtils.lerp(baseBodyY, 0.72, easeOutCubic(trip));
    const targetBodyY = THREE.MathUtils.lerp(baseBodyY, 0.34, fall) * SCALE;

    // -Z forward: negative body.rotation.x pitches FORWARD onto chest/stomach!
    const tripRotX = -trip * 1.48;
    const fallRotX = -fall * 1.52;
    const diveRotX = freeFall ? -freeFallDive * 0.42 : 0;
    const targetBodyRotX = fall > 0 ? fallRotX : trip > 0 ? tripRotX : diveRotX;
    const targetBodyRotZ =
      fall * 0.05 +
      (limping ? Math.sin(runCycle) * 0.16 * walkAmp + limpSide * 0.08 * walkAmp : 0);

    // Legs: +X swings leg FORWARD, -X bends knee BACKWARD (matches titan.ts!)
    const stride = 0.62 + sprintBlend * 0.22;
    const kneeFlex = (0.64 + sprintBlend * 0.42) * walkAmp;
    let lHipX = moving ? sw * stride : 0.03;
    let rHipX = moving ? -sw * stride : -0.03;
    let lKneeX = moving ? -Math.max(0, Math.cos(runCycle)) * kneeFlex : -0.06;
    let rKneeX = moving ? -Math.max(0, -Math.cos(runCycle)) * kneeFlex : -0.06;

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

    // Torso: negative X bows FORWARD, positive X arches BACK (roar!)
    const baseTorsoX = THREE.MathUtils.lerp(
      -0.04 -
        walkAmp * 0.14 -
        sprintBlend * 0.08 +
        roar * 0.34 +
        (freeFall ? 0.18 - freeFallDive * 0.25 : 0) +
        (airborne && !freeFall ? -0.14 : 0),
      -0.56,
      kneel
    );
    const buckledTorsoX = buckle > 0 ? THREE.MathUtils.lerp(baseTorsoX, -0.45, buckle) : baseTorsoX;
    const slumpedTorsoX = THREE.MathUtils.lerp(buckledTorsoX, -1.08, slump);
    const targetTorsoX = THREE.MathUtils.lerp(slumpedTorsoX, -0.05, Math.max(fall, trip));
    const targetTorsoY = moving ? -sw * (0.14 + sprintBlend * 0.06) : 0;

    // Arms: +X swings FORWARD, +elbowX bends FORWARD/UP (matches titan.ts!)
    let lShoulderX = moving ? -sw * 0.72 + sprintBlend * 0.08 : 0.06 + breathe * 0.02;
    let rShoulderX = moving ? sw * 0.72 + sprintBlend * 0.08 : 0.06 + breathe * 0.02;
    let lShoulderZ = -0.08 - moveZOffset(roar) - (roar * 0.42);
    let rShoulderZ = 0.08 + moveZOffset(roar) + (roar * 0.42);
    let lElbowX = moving ? 0.72 + Math.max(0, -sw) * 0.35 + sprintBlend * 0.25 : 0.18;
    let rElbowX = moving ? 0.72 + Math.max(0, sw) * 0.35 + sprintBlend * 0.25 : 0.18;

    function moveZOffset(r: number) {
      return (1 - r) * (moving ? 0.04 : 0);
    }

    if (roar > 0.05) {
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 0.56, roar);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 0.56, roar);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.88, roar);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.88, roar);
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

    // ── Full Combat / Grab / High Neck Kick / Leg-Caught Spin Animation System ──
    const combatMode = p.combatMode ?? 'grab';
    const blocking = Boolean(p.blocking) && combatMode === 'combat';
    const attackAction = p.attackAction ?? 'none';
    const ap = THREE.MathUtils.clamp(p.attackProgress ?? 0, 0, 1);
    const holdingSide = p.holdingSide ?? 'none';
    const holdGripActive = Boolean(p.holdGripActive);
    const activeStance =
      kneel < 0.1 && roar < 0.1 && !airborne && !freeFall && buckle < 0.1 && trip < 0.1 && fall < 0.05;

    const isKickL = attackAction === 'kickL';
    const isKickR = attackAction === 'kickR';
    const isHighKick = attackAction === 'highKick';
    const isLegCaught = attackAction === 'legCaught';
    const isPunchAction = attackAction === 'punchR' || attackAction === 'punchL';
    const isGrabAction = attackAction === 'grabL' || attackAction === 'grabR' || attackAction === 'grab';

    const kickWind = (isKickL || isKickR) ? (ap < 0.28 ? easeOutCubic(ap / 0.28) : ap < 0.4 ? 1 - (ap - 0.28) / 0.12 : 0) : 0;
    const kickSnap = (isKickL || isKickR) ? (ap < 0.28 ? 0 : ap < 0.46 ? easeOutCubic((ap - 0.28) / 0.18) : Math.max(0, 1 - (ap - 0.46) / 0.54)) : 0;
    const grabReach = isGrabAction
      ? ap < 0.38
        ? easeOutCubic(ap / 0.38)
        : ap < 0.62
          ? 1
          : Math.max(0, 1 - easeOutCubic((ap - 0.62) / 0.38))
      : 0;
    const throwWind = (attackAction === 'throwL' || attackAction === 'throwR') ? (ap < 0.36 ? easeOutCubic(ap / 0.36) : Math.max(0, 1 - (ap - 0.36) / 0.16)) : 0;
    const throwWhip = (attackAction === 'throwL' || attackAction === 'throwR') ? (ap < 0.36 ? 0 : ap < 0.56 ? easeOutCubic((ap - 0.36) / 0.2) : Math.max(0, 1 - (ap - 0.56) / 0.44)) : 0;
    const eatLift = (attackAction === 'eatL' || attackAction === 'eatR') ? (ap < 0.4 ? easeOutCubic(ap / 0.4) : ap < 0.72 ? 1 : Math.max(0, 1 - (ap - 0.72) / 0.28)) : 0;

    // Legs override for kick / grab crouch / high neck kick / caught leg!
    let effLHipX = targetLHipX;
    let effRHipX = targetRHipX;
    let effLKneeX = targetLKneeX;
    let effRKneeX = targetRKneeX;
    let effLHipZ = targetLHipZ;
    let effRHipZ = targetRHipZ;
    let effTorsoX = targetTorsoX;
    let effTorsoY = targetTorsoY;
    let effTorsoZ = 0;
    let effBodyY = targetBodyY;
    let effBodyRotX = targetBodyRotX;
    let effBodyRotY = 0;
    let effBodyRotZ = targetBodyRotZ;
    let kickHeadYawOffset = 0;
    let kickHeadRollOffset = 0;
    let mtKickBlend = 0;
    let mtStandBlend = 0;
    let mtKickKneeX = 0;
    let mtStandKneeX = 0;

    if (grabReach > 0 && kneel < 0.1 && !airborne) {
      effBodyY = THREE.MathUtils.lerp(effBodyY, -4.05 * SCALE, grabReach);
      effTorsoX -= grabReach * 0.76;
      if (attackAction === 'grabR') {
        effLHipX = THREE.MathUtils.lerp(effLHipX, 1.15, grabReach);
        effLKneeX = THREE.MathUtils.lerp(effLKneeX, -1.88, grabReach);
        effRHipX = THREE.MathUtils.lerp(effRHipX, 0.5, grabReach);
        effRKneeX = THREE.MathUtils.lerp(effRKneeX, -1.35, grabReach);
      } else {
        effRHipX = THREE.MathUtils.lerp(effRHipX, 1.15, grabReach);
        effRKneeX = THREE.MathUtils.lerp(effRKneeX, -1.88, grabReach);
        effLHipX = THREE.MathUtils.lerp(effLHipX, 0.5, grabReach);
        effLKneeX = THREE.MathUtils.lerp(effLKneeX, -1.35, grabReach);
      }
    }
    if (isKickL) {
      effLHipX = THREE.MathUtils.lerp(effLHipX, -0.58, kickWind);
      effLKneeX = THREE.MathUtils.lerp(effLKneeX, -1.25, kickWind);
      effLHipX = THREE.MathUtils.lerp(effLHipX, 1.62, kickSnap);
      effLKneeX = THREE.MathUtils.lerp(effLKneeX, -0.02, kickSnap);
      effRHipX = THREE.MathUtils.lerp(effRHipX, -0.28, kickSnap);
      effTorsoX += kickSnap * 0.34 - kickWind * 0.12;
      effTorsoY += kickWind * 0.16 - kickSnap * 0.32;
    } else if (isKickR) {
      effRHipX = THREE.MathUtils.lerp(effRHipX, -0.58, kickWind);
      effRKneeX = THREE.MathUtils.lerp(effRKneeX, -1.25, kickWind);
      effRHipX = THREE.MathUtils.lerp(effRHipX, 1.62, kickSnap);
      effRKneeX = THREE.MathUtils.lerp(effRKneeX, -0.02, kickSnap);
      effLHipX = THREE.MathUtils.lerp(effLHipX, -0.28, kickSnap);
      effTorsoX += kickSnap * 0.34 - kickWind * 0.12;
      effTorsoY += kickSnap * 0.32 - kickWind * 0.16;
    } else if (isHighKick) {
      // Authentic 5-phase Muay Thai Right Roundhouse Kick (Te Kaa / Neck High Kick):
      // 0.00..0.20: Step out left, load knees, tight Muay Thai jaw guard
      // 0.20..0.42: Pivot on ball of left foot, swing right leg wide OUT-right with horizontal trailing shin
      // 0.42..0.58: Full hip turnover (~95°), whip shin lightning-straight high to neck height + chop right arm back
      // 0.58..0.74: Slice follow-through across target's neck with diagonal left torso counterbalance
      // 0.74..1.00: Recoil bend & smooth athletic untwist back to stance
      const easeInOut = (t: number) => t * t * (3 - 2 * t);
      const tIn = easeOutCubic(THREE.MathUtils.clamp(ap / 0.16, 0, 1));
      const tOut = ap > 0.76 ? Math.max(0, 1 - easeInOut((ap - 0.76) / 0.24)) : 1.0;
      const env = Math.min(tIn, tOut);
      mtKickBlend = env;
      mtStandBlend = env;

      // Keyframe helper over ap in [0..1]
      const sample = (pts: ReadonlyArray<[number, number]>) => {
        if (ap <= pts[0][0]) return pts[0][1];
        for (let i = 0; i < pts.length - 1; i++) {
          const [t0, v0] = pts[i];
          const [t1, v1] = pts[i + 1];
          if (ap <= t1) {
            const u = easeInOut((ap - t0) / Math.max(0.0001, t1 - t0));
            return THREE.MathUtils.lerp(v0, v1, u);
          }
        }
        return pts[pts.length - 1][1];
      };

      // Body yaw pivots LEFT (positive Y drives RIGHT hip straight FORWARD toward target -Z!)
      effBodyRotY = sample([
        [0.0, 0.0],
        [0.18, 0.32],
        [0.36, 0.96],
        [0.54, 1.48],
        [0.64, 1.62],
        [0.76, 1.68],
        [1.0, 0.0],
      ]);
      // POSITIVE Z tilts right hip UP and leans upper body AWAY to her LEFT (-X)!
      effBodyRotZ = sample([
        [0.0, 0.0],
        [0.18, 0.04],
        [0.36, 0.18],
        [0.56, 0.26],
        [0.74, 0.24],
        [1.0, 0.0],
      ]);
      effBodyRotX = sample([
        [0.0, 0.0],
        [0.2, -0.05],
        [0.56, 0.04],
        [0.74, 0.02],
        [1.0, 0.0],
      ]);

      // Exact ground-lock on standing left hip so left foot NEVER sinks or floats!
      const crouchDip = sample([
        [0.0, 0.0],
        [0.18, -0.34],
        [0.38, -0.14],
        [0.58, 0.12],
        [0.76, 0.08],
        [1.0, 0.0],
      ]);
      effBodyY = (7.1 * (1 - Math.cos(effBodyRotZ)) + 1.04 * Math.sin(effBodyRotZ) + crouchDip) * SCALE;

      // Exact world-space kicking thigh direction (sweeps WIDE right -> HIGH straight across neck!)
      _mtThighW.set(
        sample([
          [0.0, 0.08],
          [0.18, 0.46],
          [0.36, 0.94],
          [0.50, 0.56],
          [0.60, 0.04],
          [0.74, -0.44],
          [0.86, 0.28],
          [1.0, 0.06],
        ]),
        sample([
          [0.0, -0.99],
          [0.18, -0.76],
          [0.36, 0.16],
          [0.50, 0.42],
          [0.60, 0.52],
          [0.74, 0.44],
          [0.86, -0.26],
          [1.0, -0.99],
        ]),
        sample([
          [0.0, -0.06],
          [0.18, 0.45],
          [0.36, -0.30],
          [0.50, -0.72],
          [0.60, -0.85],
          [0.74, -0.78],
          [0.86, -0.42],
          [1.0, -0.04],
        ])
      ).normalize();

      // Back-of-calf direction: trails HORIZONTALLY behind swing arc (true Muay Thai whip lag!)
      _mtBackW.set(
        sample([
          [0.0, 0.0],
          [0.18, 0.22],
          [0.36, 0.28],
          [0.52, 0.58],
          [0.62, 0.46],
          [0.76, 0.34],
          [1.0, 0.0],
        ]),
        sample([
          [0.0, 0.0],
          [0.18, -0.18],
          [0.36, -0.24],
          [0.52, -0.68],
          [0.62, -0.78],
          [0.76, -0.72],
          [1.0, 0.0],
        ]),
        sample([
          [0.0, 1.0],
          [0.18, 0.96],
          [0.36, 0.93],
          [0.52, 0.45],
          [0.62, 0.42],
          [0.76, 0.60],
          [1.0, 1.0],
        ])
      ).normalize();

      // Coiled horizontal knee bend during wide windup -> razor-straight snap at neck impact!
      mtKickKneeX = sample([
        [0.0, -0.08],
        [0.18, -0.78],
        [0.36, -1.26],
        [0.48, -0.68],
        [0.58, -0.03],
        [0.74, -0.02],
        [0.86, -0.72],
        [1.0, -0.06],
      ]);
      // Standing left leg braced athletic spring (pivoted outward on ball of foot!)
      mtStandKneeX = sample([
        [0.0, -0.08],
        [0.18, -0.32],
        [0.38, -0.18],
        [0.60, -0.04],
        [0.76, -0.06],
        [1.0, -0.06],
      ]);

      // Dramatic diagonal torso counterbalance leaning AWAY toward her left hip (+Z)!
      effTorsoZ = sample([
        [0.0, 0.0],
        [0.18, 0.06],
        [0.36, 0.28],
        [0.56, 0.44],
        [0.74, 0.40],
        [1.0, 0.0],
      ]);
      effTorsoX = sample([
        [0.0, 0.0],
        [0.18, -0.12],
        [0.36, 0.08],
        [0.56, 0.14],
        [0.74, 0.10],
        [1.0, 0.0],
      ]);
      effTorsoY = sample([
        [0.0, 0.0],
        [0.18, -0.14],
        [0.36, -0.18],
        [0.56, 0.16],
        [0.74, 0.12],
        [1.0, 0.0],
      ]);

      // Keep head locked upright staring STRAIGHT forward at target (-Z) over her right shoulder!
      kickHeadYawOffset = THREE.MathUtils.clamp(-(effBodyRotY + effTorsoY), -1.32, 1.32) * env;
      kickHeadRollOffset = -(effBodyRotZ + effTorsoZ) * 0.72 * env;

      // Iconic Muay Thai arms: RIGHT (kicking-side) arm chops HARD down-back; LEFT arm guards jaw & balances!
      rShoulderX = sample([
        [0.0, 1.52],
        [0.18, 1.82],
        [0.36, 0.28],
        [0.56, -0.48],
        [0.74, -0.58],
        [1.0, 1.48],
      ]);
      rShoulderZ = sample([
        [0.0, 0.24],
        [0.18, 0.22],
        [0.36, 0.92],
        [0.56, 0.86],
        [0.74, 0.72],
        [1.0, 0.24],
      ]);
      rElbowX = sample([
        [0.0, 1.65],
        [0.18, 1.88],
        [0.36, 0.88],
        [0.56, 0.44],
        [0.74, 0.36],
        [1.0, 1.65],
      ]);

      lShoulderX = sample([
        [0.0, 1.52],
        [0.18, 1.84],
        [0.36, 1.48],
        [0.56, 1.18],
        [0.74, 1.02],
        [1.0, 1.48],
      ]);
      lShoulderZ = sample([
        [0.0, -0.24],
        [0.18, -0.20],
        [0.36, -0.68],
        [0.56, -0.96],
        [0.74, -0.88],
        [1.0, -0.24],
      ]);
      lElbowX = sample([
        [0.0, 1.65],
        [0.18, 1.92],
        [0.36, 1.32],
        [0.56, 0.82],
        [0.74, 0.76],
        [1.0, 1.65],
      ]);
    } else if (isLegCaught) {
      // Leg caught by armored Titan -> spun sideways -> flung through air!
      effRHipX = 1.65;
      effRKneeX = -0.08;
      effLHipX = -0.32;
      effBodyRotX = ap < 0.65 ? -0.38 : -1.05;
      effBodyRotZ = 0.45;
      lShoulderZ = -1.25;
      rShoulderZ = 1.25;
      lElbowX = 0.4;
      rElbowX = 0.4;
    } else if (attackAction === 'pinnedDown' || attackAction === 'shoveOff') {
      effBodyY = 1.05 * SCALE;
      effBodyRotX = 1.52;
      effLHipX = 0.14;
      effRHipX = 0.14;
      effLKneeX = -0.22;
      effRKneeX = -0.22;
    }

    // Combat guard stance & blocking X-guard!
    const useCombatGuard =
      activeStance && combatMode === 'combat' && !isPunchAction && !isKickL && !isKickR && !isHighKick && !isLegCaught;
    if (activeStance && blocking) {
      lShoulderX = 1.92;
      rShoulderX = 1.92;
      lShoulderZ = 0.42;
      rShoulderZ = -0.42;
      lElbowX = 1.48;
      rElbowX = 1.48;
      effTorsoX -= 0.18;
    } else if (useCombatGuard) {
      const bob = Math.sin(p.time * 4.4) * 0.04;
      lShoulderX = 1.28 + bob - sw * 0.16;
      rShoulderX = 1.38 - bob + sw * 0.16;
      lShoulderZ = -0.24;
      rShoulderZ = 0.24;
      lElbowX = 1.88;
      rElbowX = 1.78;
      effTorsoX -= 0.1;
    }

    // Carry held captive in clenched hand
    if (holdingSide === 'left') {
      lShoulderX = 0.94 - sw * 0.08;
      lShoulderZ = -0.24;
      lElbowX = 1.05;
    } else if (holdingSide === 'right') {
      rShoulderX = 0.94 + sw * 0.08;
      rShoulderZ = 0.24;
      rElbowX = 1.05;
    }

    // Explosive punches, grabs, throws & eats matching Attack Titan!
    if (isPunchAction) {
      const pCoil = ap < 0.28 ? easeOutCubic(ap / 0.28) : ap < 0.34 ? 1 - (ap - 0.28) / 0.06 : 0;
      const pDrive = ap < 0.28 ? 0 : ap < 0.44 ? easeOutCubic((ap - 0.28) / 0.16) : ap < 0.66 ? 1 : Math.max(0, 1 - easeOutCubic((ap - 0.66) / 0.34));
      const driveT = ap < 0.28 ? 0 : ap < 0.44 ? easeOutCubic((ap - 0.28) / 0.16) : 1;
      const recT = ap < 0.66 ? 0 : easeOutCubic((ap - 0.66) / 0.34);
      const atkShX = ap < 0.28 ? THREE.MathUtils.lerp(1.25, -0.58, pCoil) : ap < 0.44 ? THREE.MathUtils.lerp(-0.58, 1.66, driveT) : ap < 0.66 ? 1.66 : THREE.MathUtils.lerp(1.66, 1.25, recT);
      const atkElbX = ap < 0.28 ? THREE.MathUtils.lerp(1.72, 1.85, pCoil) : ap < 0.44 ? THREE.MathUtils.lerp(1.85, 0.04, driveT) : ap < 0.66 ? 0.04 : THREE.MathUtils.lerp(0.04, 1.72, recT);
      if (attackAction === 'punchR') {
        rShoulderX = atkShX;
        rShoulderZ = ap < 0.28 ? THREE.MathUtils.lerp(0.24, 0.72, pCoil) : -0.14;
        rElbowX = atkElbX;
        lShoulderX = ap < 0.28 ? 1.44 : THREE.MathUtils.lerp(1.44, 0.14, driveT);
        lElbowX = THREE.MathUtils.lerp(1.45, 2.0, pDrive);
        effTorsoY += -pCoil * 0.8 + pDrive * 0.88;
      } else {
        lShoulderX = atkShX;
        lShoulderZ = ap < 0.28 ? THREE.MathUtils.lerp(-0.24, -0.72, pCoil) : 0.14;
        lElbowX = atkElbX;
        rShoulderX = ap < 0.28 ? 1.44 : THREE.MathUtils.lerp(1.44, 0.14, driveT);
        rElbowX = THREE.MathUtils.lerp(1.45, 2.0, pDrive);
        effTorsoY += pCoil * 0.8 - pDrive * 0.88;
      }
      effTorsoX += pCoil * 0.14 - pDrive * 0.34;
    } else if (attackAction === 'grabL') {
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 0.92, grabReach);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.1, grabReach);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, -0.42, grabReach);
    } else if (attackAction === 'grabR') {
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 0.92, grabReach);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.1, grabReach);
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, -0.42, grabReach);
    } else if (attackAction === 'throwL') {
      lShoulderX = throwWhip > 0 ? THREE.MathUtils.lerp(lShoulderX, 1.85, throwWhip) : THREE.MathUtils.lerp(lShoulderX, 0.45, throwWind);
      lShoulderZ = throwWhip > 0 ? 0.12 : -1.05 * throwWind;
      lElbowX = throwWhip > 0 ? 0.08 : 0.9;
      effTorsoY += throwWind * 0.56 - throwWhip * 0.64;
    } else if (attackAction === 'throwR') {
      rShoulderX = throwWhip > 0 ? THREE.MathUtils.lerp(rShoulderX, 1.85, throwWhip) : THREE.MathUtils.lerp(rShoulderX, 0.45, throwWind);
      rShoulderZ = throwWhip > 0 ? -0.12 : 1.05 * throwWind;
      rElbowX = throwWhip > 0 ? 0.08 : 0.9;
      effTorsoY += -throwWind * 0.56 + throwWhip * 0.64;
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
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 0.52, k);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 0.52, k);
    } else if (attackAction === 'pinnedDown') {
      lShoulderX = 1.45;
      rShoulderX = 1.45;
      lElbowX = 1.1;
      rElbowX = 1.1;
    } else if (attackAction === 'shoveOff') {
      const shove = Math.sin(Math.min(1, ap * 1.4) * Math.PI);
      lShoulderX = THREE.MathUtils.lerp(1.4, 2.95, shove);
      rShoulderX = THREE.MathUtils.lerp(1.4, 2.95, shove);
      lElbowX = THREE.MathUtils.lerp(1.2, 0.08, shove);
      rElbowX = THREE.MathUtils.lerp(1.2, 0.08, shove);
    }

    const holdL = holdGripActive && holdingSide === 'left';
    const holdR = holdGripActive && holdingSide === 'right';
    const targetLShX = THREE.MathUtils.lerp(
      holdL ? 0.92 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lShoulderX, 0.26, kneel), 0.85, slump),
      0.16,
      holdL ? 0 : fall
    );
    const targetRShX = THREE.MathUtils.lerp(
      holdR ? 0.92 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rShoulderX, 0.26, kneel), 0.85, slump),
      0.16,
      holdR ? 0 : fall
    );
    const targetLShZ = holdL ? -0.26 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lShoulderZ, -0.1, kneel), -0.44, fall);
    const targetRShZ = holdR ? 0.26 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rShoulderZ, 0.1, kneel), 0.44, fall);
    const targetLElbX = holdL ? 1.05 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lElbowX, 0.26, kneel), 0.14, fall);
    const targetRElbX = holdR ? 1.05 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rElbowX, 0.26, kneel), 0.14, fall);

    // Head: negative X looks DOWN, positive X tilts UP (roar!)
    const baseHeadX = THREE.MathUtils.lerp(
      0.04 + walkAmp * 0.06 + sprintBlend * 0.08 + roar * 0.36 + (freeFall ? -0.25 * freeFallDive : 0),
      -0.32,
      kneel
    );
    const slumpedHeadX = THREE.MathUtils.lerp(baseHeadX, -0.68, slump);
    const targetHeadX = THREE.MathUtils.lerp(slumpedHeadX, 0.04, fall);
    const targetHeadY = isHighKick
      ? kickHeadYawOffset
      : Math.sin(p.time * 0.9) * 0.04 * (1 - kneel) + fall * 0.42;
    const targetHeadZ = isHighKick ? kickHeadRollOffset : 0;

    // Jaw: negative X opens jaw DOWNWARD (never upward into her nose!)
    //  - Normal roar (X): opens only a normal mouth amount (~-0.27), cheek skin stays intact!
    //  - Eating (eatL/eatR) or roaring while cheeks are torn open: unhinges WIDE open (~-0.78)!
    const isEatingNow = attackAction === 'eatL' || attackAction === 'eatR';
    const eatJawOpen = isEatingNow
      ? THREE.MathUtils.clamp((ap - 0.12) / 0.24, 0, 1) * (ap > 0.72 ? THREE.MathUtils.clamp((1 - ap) / 0.28, 0, 1) : 1)
      : 0;
    const tearTarget = THREE.MathUtils.clamp(Math.max(p.jawTear ?? 0, eatJawOpen), 0, 1);
    const roarWideOpen = roar * tearTarget;
    const targetJawX = THREE.MathUtils.lerp(
      -0.02 - roar * 0.25 - (freeFall ? 0.14 : 0) - Math.max(eatJawOpen * 0.74, roarWideOpen * 0.51),
      -0.02,
      kneel
    );
    // Keep wide-jaw opening active during active eating OR while torn-jaw roaring
    const activeCheekRip = THREE.MathUtils.clamp(Math.max(eatJawOpen, roar > 0.05 ? tearTarget : tearTarget * 0.88), 0, 1);

    // Back hair trails behind (-X) while running / roaring / falling / whipping kick!
    const targetHairBackX =
      -0.06 - walkAmp * 0.16 - sprintBlend * 0.18 - roar * 0.2 - (freeFall ? 0.28 : 0) - mtKickBlend * 0.18 - Math.sin(p.time * 2.4) * 0.03;

    // Silky damped interpolation (ultra-crisp direct drive during Muay Thai whip!)
    const damp = isHighKick ? 22.0 : 7.5;
    const legDamp = isHighKick ? 26.0 : 9.5;
    const dtSafe = Math.max(0.001, dt);
    if (!smPoseInit) {
      smPoseInit = true;
      smBodyY = targetBodyY;
      smBodyRotX = targetBodyRotX;
      smBodyRotY = effBodyRotY;
      smBodyRotZ = targetBodyRotZ;
      smTorsoX = targetTorsoX;
      smTorsoY = targetTorsoY;
      smTorsoZ = effTorsoZ;
      smLShX = targetLShX;
      smRShX = targetRShX;
      smLShZ = targetLShZ;
      smRShZ = targetRShZ;
      smLElbX = targetLElbX;
      smRElbX = targetRElbX;
      smLHipX = targetLHipX;
      smRHipX = targetRHipX;
      smLHipZ = targetLHipZ;
      smRHipZ = targetRHipZ;
      smLKneeX = targetLKneeX;
      smRKneeX = targetRKneeX;
      smHeadX = targetHeadX;
      smHeadY = targetHeadY;
      smHeadZ = targetHeadZ;
      smJawX = targetJawX;
      smJawTear = activeCheekRip;
      smHairBackX = targetHairBackX;
    } else {
      smBodyY = THREE.MathUtils.damp(smBodyY, effBodyY, legDamp, dtSafe);
      smBodyRotX = THREE.MathUtils.damp(smBodyRotX, effBodyRotX, damp, dtSafe);
      smBodyRotY = THREE.MathUtils.damp(smBodyRotY, effBodyRotY, damp, dtSafe);
      smBodyRotZ = THREE.MathUtils.damp(smBodyRotZ, effBodyRotZ, damp, dtSafe);
      smTorsoX = THREE.MathUtils.damp(smTorsoX, effTorsoX, damp, dtSafe);
      smTorsoY = THREE.MathUtils.damp(smTorsoY, effTorsoY, damp, dtSafe);
      smTorsoZ = THREE.MathUtils.damp(smTorsoZ, effTorsoZ, damp, dtSafe);
      smLShX = THREE.MathUtils.damp(smLShX, targetLShX, damp, dtSafe);
      smRShX = THREE.MathUtils.damp(smRShX, targetRShX, damp, dtSafe);
      smLShZ = THREE.MathUtils.damp(smLShZ, targetLShZ, damp, dtSafe);
      smRShZ = THREE.MathUtils.damp(smRShZ, targetRShZ, damp, dtSafe);
      smLElbX = THREE.MathUtils.damp(smLElbX, targetLElbX, damp, dtSafe);
      smRElbX = THREE.MathUtils.damp(smRElbX, targetRElbX, damp, dtSafe);
      smLHipX = THREE.MathUtils.damp(smLHipX, effLHipX, legDamp, dtSafe);
      smRHipX = THREE.MathUtils.damp(smRHipX, effRHipX, legDamp, dtSafe);
      smLHipZ = THREE.MathUtils.damp(smLHipZ, effLHipZ, legDamp, dtSafe);
      smRHipZ = THREE.MathUtils.damp(smRHipZ, effRHipZ, legDamp, dtSafe);
      smLKneeX = THREE.MathUtils.damp(smLKneeX, isHighKick ? mtStandKneeX : effLKneeX, legDamp, dtSafe);
      smRKneeX = THREE.MathUtils.damp(smRKneeX, isHighKick ? mtKickKneeX : effRKneeX, legDamp, dtSafe);
      smHeadX = THREE.MathUtils.damp(smHeadX, targetHeadX, damp, dtSafe);
      smHeadY = THREE.MathUtils.damp(smHeadY, targetHeadY, damp, dtSafe);
      smHeadZ = THREE.MathUtils.damp(smHeadZ, targetHeadZ, damp, dtSafe);
      smJawX = THREE.MathUtils.damp(smJawX, targetJawX, 16, dtSafe);
      smJawTear = THREE.MathUtils.damp(smJawTear, activeCheekRip, 12, dtSafe);
      smHairBackX = THREE.MathUtils.damp(smHairBackX, targetHairBackX, 10, dtSafe);
    }

    body.position.set(0, smBodyY, 0);
    body.rotation.set(smBodyRotX, smBodyRotY, smBodyRotZ);
    pelvis.position.set(0, 7.4, 0);
    pelvis.rotation.set(0, 0, 0);
    upperBody.rotation.set(smTorsoX, smTorsoY, smTorsoZ);
    leftArm.shoulder.rotation.set(smLShX, 0, smLShZ);
    rightArm.shoulder.rotation.set(smRShX, 0, smRShZ);
    leftArm.elbow.rotation.set(smLElbX, 0, 0);
    rightArm.elbow.rotation.set(smRElbX, 0, 0);
    if (isHighKick && mtKickBlend > 0.001) {
      _mtInvBodyQ.copy(body.quaternion).invert();
      // Planted standing LEFT leg strictly vertical on y=0, toes pivoted out left ~32°!
      const sDx = 0.0, sDy = -0.996, sDz = -0.085;
      const sBx = 0.52, sBy = 0.0, sBz = 0.854;
      setLimbDirQuat(rightLeg.hip, _mtInvBodyQ, _mtThighW, _mtBackW, mtKickBlend, smRHipX, smRHipZ);
      _mtThighW.set(sDx, sDy, sDz).normalize();
      _mtBackW.set(sBx, sBy, sBz).normalize();
      setLimbDirQuat(leftLeg.hip, _mtInvBodyQ, _mtThighW, _mtBackW, mtStandBlend, smLHipX, smLHipZ);
    } else {
      leftLeg.hip.rotation.set(smLHipX, 0, smLHipZ);
      rightLeg.hip.rotation.set(smRHipX, 0, smRHipZ);
    }
    leftLeg.knee.rotation.set(smLKneeX, 0, 0);
    rightLeg.knee.rotation.set(smRKneeX, 0, 0);
    headGroup.rotation.set(smHeadX, smHeadY, smHeadZ);
    jawPivot.rotation.set(smJawX, 0, 0);
    hairBackGroup.rotation.set(smHairBackX, 0, 0);

    applyHardeningAndCrystalFX();

    // Update ripped cheek muscle & peeled skin flap overlays (hidden during normal idle/roar, crystal freeze, or destroyed head)
    const jawGapFactor = THREE.MathUtils.clamp((-smJawX - 0.14) / 0.62, 0, 1);
    const tearVis = headSkin.visible && (p.crystalFreeze ?? 0) < 0.08 && smJawTear > 0.025;
    mouthCavity.scale.set(1 + smJawTear * 0.24, 1 + smJawTear * 0.72 * jawGapFactor + smJawTear * 0.18, 1);
    mouthCavity.position.y = 0.34 - smJawTear * 0.16 * jawGapFactor;
    for (let i = 0; i < cheekTearRigs.length; i++) {
      const r = cheekTearRigs[i];
      r.group.visible = tearVis;
      if (!tearVis) continue;
      const s = r.side;
      const rip = smJawTear;
      const stretch = 0.35 + jawGapFactor * 0.95;
      r.rawMuscle.scale.set(0.55 + rip * 0.55, 0.38 + rip * stretch, 0.5 + rip * 0.55);
      r.rawMuscle.position.set(s * (-0.06 + rip * 0.04), -0.05 - jawGapFactor * 0.14, 0.06 + rip * 0.04);
      r.bloodRim.scale.set(1, 0.5 + rip * 0.8, 0.6 + rip * 0.55);
      r.bloodRim.position.set(s * (0.04 + rip * 0.07), 0.14 + rip * 0.04, 0.04 + rip * 0.08);
      // Peel upper & lower cheek skin flaps dramatically outward and backward
      r.flapUpper.position.set(s * (0.08 + rip * 0.14), 0.15 + rip * 0.11, -0.04 + rip * 0.14);
      r.flapUpper.rotation.set(0.18 * rip, s * -0.34 * rip, s * 0.48 * rip);
      r.flapLower.position.set(s * (0.09 + rip * 0.17), -0.14 - jawGapFactor * 0.24, 0.02 + rip * 0.14);
      r.flapLower.rotation.set(-0.24 * rip, s * -0.38 * rip, s * -0.52 * rip);
      // Stretch wet crimson tendons diagonally between upper cheek & unhinged lower jaw
      for (let st = 0; st < r.strands.length; st++) {
        const strand = r.strands[st];
        const yOff = -0.08 - jawGapFactor * (0.16 + st * 0.04);
        strand.scale.set(0.85 - jawGapFactor * 0.22, 0.25 + rip * (0.6 + jawGapFactor * 0.95), 0.9);
        strand.position.set(s * (0.06 + rip * (0.05 + st * 0.01)), yOff, -0.22 + st * 0.19 + rip * 0.05);
        strand.rotation.set(0.14 * (st - 1), 0, s * (0.18 * rip));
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
    worldHeight: 15.1 * SCALE,
    updatePose,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
