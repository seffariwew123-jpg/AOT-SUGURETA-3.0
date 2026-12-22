import * as THREE from 'three';
import { PartState, TitanPartKey } from './types';
import { TitanPoseParams, TitanRig } from './titan';

/** Procedural carved bony armor-plate texture (tan/khaki slabs with dark fibrous fissures) */
function makeArmorPlateTexture(baseHex: string, grooveHex: string, hiHex: string): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Broad directional bony keratin striations (matching Reiner's Armored Titan reference!)
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * size;
    const w = 1.2 + Math.random() * 2.8;
    ctx.fillStyle = i % 3 === 0 ? hiHex : grooveHex;
    ctx.globalAlpha = i % 3 === 0 ? 0.24 : 0.28 + Math.random() * 0.22;
    ctx.fillRect(x, 0, w, size);
  }
  // Subtle cross-carved plate seam lines & battle scuffing
  ctx.globalAlpha = 0.34;
  ctx.strokeStyle = grooveHex;
  ctx.lineWidth = 2.0;
  for (let s = 0; s < 5; s++) {
    const y = 16 + s * 24 + (Math.random() - 0.5) * 6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size * 0.5, y + (Math.random() - 0.5) * 8);
    ctx.lineTo(size, y + (Math.random() - 0.5) * 4);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Procedural deep crimson exposed striated muscle texture */
function makeArmoredMuscleTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7a171c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 48; i++) {
    const x = (i / 48) * size;
    ctx.fillStyle = i % 2 === 0 ? '#a1252b' : '#4a0b0e';
    ctx.globalAlpha = 0.35 + (i % 3) * 0.14;
    ctx.fillRect(x, 0, 2.2, size);
  }
  ctx.globalAlpha = 0.18;
  for (let j = 0; j < 18; j++) {
    ctx.fillStyle = '#f2d3c4';
    ctx.fillRect(Math.random() * size, 0, 1.0, size);
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Cropped spiky silver-white hair texture */
function makeSilverHairTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d4d0c5';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 28; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#eceae4' : '#9c9688';
    ctx.globalAlpha = 0.38;
    ctx.fillRect((i / 28) * size, 0, 2, size);
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

/**
 * Heavy, hulking 30m Armored Titan Rig (Reiner Braun):
 *  - Broad V-taper armored silhouette with massive boulder pauldrons
 *  - Segmented tan/khaki bony armor plates over deep striated crimson muscle
 *  - Short cropped spiky silver-white hair, glowing pale-yellow fierce eyes
 *  - Heavy thick slow-opening jaw
 *  - Breakable rear lower-leg armor plates (T key unlocks Sprint, visibly regenerates!)
 *  - Outer shell plate tracking so enemy Armored Titan visibly sheds armor on first break hit!
 */
export function createArmoredTitanRig(): TitanRig {
  // Exact 30m height matching Attack Titan (slightly wider/bulkier shoulders & armor!)
  const SCALE = 2.79 / 1.8 * 2.0; // ~3.10 -> 15.0 * 3.10 = 46.5 world units (30m)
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

  const armorTex = makeArmorPlateTexture('#c3b18a', '#5a4a32', '#dfd2b2');
  const armorDarkTex = makeArmorPlateTexture('#a8946f', '#473925', '#cbb992');
  const muscleTex = makeArmoredMuscleTexture();
  const hairTex = makeSilverHairTexture();
  textures.push(armorTex, armorDarkTex, muscleTex, hairTex);

  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#e8e0cf', roughness: 0.72, metalness: 0.05 })
  );
  const armorMat = trackMat(
    new THREE.MeshStandardMaterial({ map: armorTex, roughness: 0.62, metalness: 0.14 })
  );
  const armorShadowMat = trackMat(
    new THREE.MeshStandardMaterial({ map: armorDarkTex, roughness: 0.66, metalness: 0.16 })
  );
  const armorCreviceMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#4d3e2a', roughness: 0.78, metalness: 0.08 })
  );
  const muscleMat = trackMat(
    new THREE.MeshStandardMaterial({ map: muscleTex, roughness: 0.44, metalness: 0.08 })
  );
  const muscleBrightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#9f242b', map: muscleTex, roughness: 0.4, metalness: 0.08 })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({ map: hairTex, roughness: 0.78, metalness: 0.04 })
  );
  const socketDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#2b090b', roughness: 0.9, metalness: 0.02 })
  );
  const eyeGlowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#fef08a' })
  );
  const mouthCavityMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#1f0406' })
  );
  const teethMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#eee9dd', roughness: 0.32, metalness: 0.05 })
  );
  const stumpBloodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#8f131b', emissive: '#3f0609', emissiveIntensity: 0.35, roughness: 0.38, metalness: 0.1 })
  );

  interface LayerEntry {
    obj: THREE.Object3D;
    layer: 'bone' | 'muscle' | 'skin';
    part: TitanPartKey;
    heightNorm: number;
    baseScale: THREE.Vector3;
    isShellPlate?: boolean;
  }
  const layers: LayerEntry[] = [];

  const registerLayer = <T extends THREE.Object3D>(
    obj: T,
    layer: 'bone' | 'muscle' | 'skin',
    heightNorm: number,
    part: TitanPartKey,
    isShellPlate = false
  ): T => {
    layers.push({
      obj,
      layer,
      part,
      heightNorm: THREE.MathUtils.clamp(heightNorm, 0, 1),
      baseScale: obj.scale.clone(),
      isShellPlate,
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
    isShellPlate = false
  ): THREE.Mesh => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    registerLayer(mesh, layer, heightNorm, part, isShellPlate);
    return mesh;
  };

  // ── PELVIS & WAIST (wide thick armored hips!) ──
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 7.4, 0);
  body.add(pelvis);

  const pelvisMuscle = makeBox(3.1, 1.55, 1.9, muscleMat, 'muscle', 0.48, 'lowerTorso');
  pelvisMuscle.position.set(0, 0.05, 0);
  pelvis.add(pelvisMuscle);

  // Iconic tan armored pelvis groin plate & side hip plates
  const groinPlate = makeBox(1.38, 1.72, 2.08, armorMat, 'skin', 0.48, 'lowerTorso', true);
  groinPlate.position.set(0, -0.05, -0.02);
  pelvis.add(groinPlate);
  for (const s of [-1, 1] as const) {
    const hipPlate = makeBox(0.95, 1.25, 1.98, armorShadowMat, 'skin', 0.48, 'lowerTorso', true);
    hipPlate.position.set(s * 1.32, 0.14, 0);
    pelvis.add(hipPlate);
  }

  // ── UPPER BODY (Massive broad hulking armored torso!) ──
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.8, 0);
  pelvis.add(upperBody);

  // Deep crimson exposed abdominal & torso muscle core
  const absCore = makeBox(2.95, 2.45, 1.85, muscleMat, 'muscle', 0.58, 'lowerTorso');
  absCore.position.set(0, 1.22, 0);
  upperBody.add(absCore);

  const chestCore = makeBox(4.25, 3.0, 2.38, muscleMat, 'muscle', 0.72, 'upperTorso');
  chestCore.position.set(0, 3.75, 0);
  upperBody.add(chestCore);

  // Spine bone column for decomposition
  const spineBone = makeBox(0.62, 4.9, 0.58, boneMat, 'bone', 0.65, 'upperTorso');
  spineBone.position.set(0, 2.6, 0.45);
  upperBody.add(spineBone);

  // 6 Segmented Armored Abs plates (tan keratin blocks with dark horizontal seams!)
  for (let row = 0; row < 3; row++) {
    const ry = 0.72 + row * 0.68;
    for (const s of [-1, 1] as const) {
      const abPlate = makeBox(0.98, 0.54, 0.42, armorMat, 'skin', 0.56 + row * 0.04, 'lowerTorso', true);
      abPlate.position.set(s * 0.56, ry, -0.92);
      abPlate.rotation.z = s * -0.05;
      upperBody.add(abPlate);
    }
  }
  // Rib/oblique armor straps flanking waist
  for (const s of [-1, 1] as const) {
    const oblique = makeBox(0.76, 2.15, 1.72, armorShadowMat, 'skin', 0.58, 'lowerTorso', true);
    oblique.position.set(s * 1.44, 1.42, 0.14);
    oblique.rotation.z = s * 0.14;
    upperBody.add(oblique);
  }

  // Massive Broad Armored Pectoral Slabs (iconically layered like overlapping plates!)
  for (const s of [-1, 1] as const) {
    const pecMain = makeBox(2.22, 1.55, 0.72, armorMat, 'skin', 0.74, 'upperTorso', true);
    pecMain.position.set(s * 1.16, 4.02, -1.16);
    pecMain.rotation.z = s * -0.09;
    pecMain.rotation.x = 0.08;
    upperBody.add(pecMain);

    const pecLower = makeBox(1.98, 0.78, 0.62, armorShadowMat, 'skin', 0.68, 'upperTorso', true);
    pecLower.position.set(s * 1.06, 3.06, -1.08);
    pecLower.rotation.z = s * -0.1;
    upperBody.add(pecLower);

    // Collarbone armor ridge running into neck/shoulder
    const trapArmor = makeBox(1.85, 0.92, 1.88, armorMat, 'skin', 0.82, 'upperTorso', true);
    trapArmor.position.set(s * 1.62, 5.12, 0.06);
    trapArmor.rotation.z = s * -0.26;
    upperBody.add(trapArmor);

    // Heavy red exposed neck tendons framing throat
    const tendon = makeBox(0.28, 1.28, 0.28, muscleBrightMat, 'muscle', 0.82, 'upperTorso');
    tendon.position.set(s * 0.62, 5.38, -0.78);
    tendon.rotation.z = s * 0.28;
    upperBody.add(tendon);
  }

  // Heavy Layered Back & Nape Armor Plates (dark crevice groove along center spine!)
  const backPlateL = makeBox(1.92, 2.78, 0.68, armorMat, 'skin', 0.73, 'upperTorso', true);
  backPlateL.position.set(-1.12, 3.85, 1.16);
  upperBody.add(backPlateL);
  const backPlateR = makeBox(1.92, 2.78, 0.68, armorMat, 'skin', 0.73, 'upperTorso', true);
  backPlateR.position.set(1.12, 3.85, 1.16);
  upperBody.add(backPlateR);
  const backCenterSeam = makeBox(0.46, 2.65, 0.56, armorCreviceMat, 'muscle', 0.73, 'upperTorso');
  backCenterSeam.position.set(0, 3.82, 1.1);
  upperBody.add(backCenterSeam);
  const napePlate = makeBox(1.22, 1.05, 0.56, armorShadowMat, 'skin', 0.82, 'upperTorso', true);
  napePlate.position.set(0, 5.2, 1.14);
  upperBody.add(napePlate);

  // Thick Muscular Red Neck Base
  const neckMuscle = makeBox(1.56, 1.15, 1.48, muscleMat, 'muscle', 0.83, 'head');
  neckMuscle.position.set(0, 5.45, -0.04);
  upperBody.add(neckMuscle);

  // Sockets matching TitanRig
  const chestSocket = new THREE.Object3D();
  chestSocket.position.set(0, 3.7, -1.0);
  upperBody.add(chestSocket);
  const lowerTorsoSocket = new THREE.Object3D();
  lowerTorsoSocket.position.set(0, 1.2, 0);
  upperBody.add(lowerTorsoSocket);
  const napeSocket = new THREE.Object3D();
  napeSocket.position.set(0, 5.2, 1.45);
  upperBody.add(napeSocket);
  const napeSeatSocket = new THREE.Object3D();
  napeSeatSocket.position.set(0, 5.25, 0.45);
  upperBody.add(napeSeatSocket);
  const napePeekSocket = new THREE.Object3D();
  napePeekSocket.position.set(0, 5.45, 1.35);
  upperBody.add(napePeekSocket);
  const exitSocket = new THREE.Object3D();
  exitSocket.position.set(0, 6.2, 2.2);
  upperBody.add(exitSocket);
  const insideCamSocket = new THREE.Object3D();
  insideCamSocket.position.set(0, 5.15, 0.55);
  upperBody.add(insideCamSocket);

  // ── HEAD (Iconic Armored Titan Head — angular mask, forehead V-muscle, spiky silver hair, glowing pale yellow eyes!) ──
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 5.9, -0.08);
  upperBody.add(headGroup);

  // Inner red muscle skull core
  const headMuscle = makeBox(1.94, 2.02, 1.98, muscleMat, 'muscle', 0.9, 'head');
  headMuscle.position.set(0, 0.98, 0.04);
  headGroup.add(headMuscle);

  // Armored cranial mask (leaves dramatic exposed crimson V-triangle on forehead!)
  const headBackArmor = makeBox(2.06, 1.54, 1.28, armorMat, 'skin', 0.92, 'head', true);
  headBackArmor.position.set(0, 1.22, 0.42);
  headGroup.add(headBackArmor);

  for (const s of [-1, 1] as const) {
    // Fierce angled brow plates framing dark recessed eye sockets
    const browPlate = makeBox(0.86, 0.46, 0.58, armorMat, 'skin', 0.94, 'head', true);
    browPlate.position.set(s * 0.62, 1.48, -0.78);
    browPlate.rotation.z = s * 0.22;
    headGroup.add(browPlate);

    // Armored cheekbone plates extending down along jaw
    const cheekPlate = makeBox(0.76, 0.66, 1.22, armorMat, 'skin', 0.9, 'head', true);
    cheekPlate.position.set(s * 0.72, 0.88, -0.34);
    cheekPlate.rotation.y = s * -0.14;
    headGroup.add(cheekPlate);

    // Deep dark eye socket + fierce glowing pale-yellow eye slit!
    const socket = makeBox(0.46, 0.28, 0.14, socketDarkMat, 'skin', 0.91, 'head');
    socket.position.set(s * 0.48, 1.24, -0.96);
    headGroup.add(socket);

    const eyeGlow = makeBox(0.32, 0.14, 0.16, eyeGlowMat, 'skin', 0.91, 'head');
    eyeGlow.position.set(s * 0.48, 1.24, -0.98);
    eyeGlow.rotation.z = s * 0.14;
    headGroup.add(eyeGlow);

    // Side jaw hinge red exposed tendon band
    const sideTendon = makeBox(0.18, 0.52, 0.42, muscleBrightMat, 'muscle', 0.88, 'head');
    sideTendon.position.set(s * 0.96, 0.52, -0.38);
    headGroup.add(sideTendon);
  }

  // Prominent Armored Nose Bridge
  const noseArmor = makeBox(0.32, 0.64, 0.36, armorShadowMat, 'skin', 0.9, 'head', true);
  noseArmor.position.set(0, 1.0, -0.98);
  headGroup.add(noseArmor);

  // Dark mouth interior cavity + broad clenched upper teeth
  const mouthCavity = makeBox(1.42, 0.52, 1.08, mouthCavityMat, 'skin', 0.88, 'head');
  mouthCavity.position.set(0, 0.42, -0.36);
  headGroup.add(mouthCavity);

  const upperTeeth = makeBox(1.16, 0.16, 0.16, teethMat, 'skin', 0.89, 'head');
  upperTeeth.position.set(0, 0.58, -0.88);
  headGroup.add(upperTeeth);

  // Upper armored face lip ridge
  const upperJawRidge = makeBox(1.52, 0.18, 0.28, armorMat, 'skin', 0.89, 'head', true);
  upperJawRidge.position.set(0, 0.72, -0.86);
  headGroup.add(upperJawRidge);

  // Heavy Thick Articulated Armored Lower Jaw (opens slowly & heavily!)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.46, -0.02);
  headGroup.add(jawPivot);

  const lowerJawArmor = makeBox(1.78, 0.46, 1.18, armorMat, 'skin', 0.86, 'head', true);
  lowerJawArmor.position.set(0, -0.24, -0.36);
  jawPivot.add(lowerJawArmor);

  const chinShield = makeBox(1.14, 0.44, 0.42, armorShadowMat, 'skin', 0.85, 'head', true);
  chinShield.position.set(0, -0.22, -0.88);
  jawPivot.add(chinShield);

  const lowerTeeth = makeBox(1.12, 0.15, 0.16, teethMat, 'skin', 0.87, 'head');
  lowerTeeth.position.set(0, 0.01, -0.84);
  jawPivot.add(lowerTeeth);

  // Cropped Spiky Silver-White Hair (matching Reiner reference images!)
  const hairCap = makeBox(2.08, 0.62, 2.02, hairMat, 'skin', 0.96, 'head');
  hairCap.position.set(0, 1.98, 0.06);
  headGroup.add(hairCap);
  for (let sp = -3; sp <= 3; sp++) {
    const spike = makeBox(0.32, 0.36 + (sp % 2 === 0 ? 0.1 : 0), 0.34, hairMat, 'skin', 0.98, 'head');
    spike.position.set(sp * 0.27, 2.22, -0.68 + Math.abs(sp) * 0.1);
    spike.rotation.x = -0.34;
    spike.rotation.z = sp * 0.08;
    headGroup.add(spike);
  }
  const hairBackGroup = new THREE.Group();
  hairBackGroup.position.set(0, 1.72, 0.95);
  headGroup.add(hairBackGroup);
  const hairBack = makeBox(2.02, 0.82, 0.36, hairMat, 'skin', 0.94, 'head');
  hairBack.position.set(0, -0.18, 0.06);
  hairBackGroup.add(hairBack);

  const headSocket = new THREE.Object3D();
  headSocket.position.set(0, 1.15, 0);
  headGroup.add(headSocket);
  const mouthSocket = new THREE.Object3D();
  mouthSocket.position.set(0, 0.42, -1.16);
  headGroup.add(mouthSocket);
  const firstPersonCamSocket = new THREE.Object3D();
  firstPersonCamSocket.position.set(0, 1.32, -1.08);
  headGroup.add(firstPersonCamSocket);

  // ── ARMS (Massive boulder shoulders & thick armored gauntlets!) ──
  const buildArm = (side: -1 | 1) => {
    const upperKey: TitanPartKey = side < 0 ? 'leftUpperArm' : 'rightUpperArm';
    const lowerKey: TitanPartKey = side < 0 ? 'leftLowerArm' : 'rightLowerArm';
    const handKey: TitanPartKey = side < 0 ? 'leftHand' : 'rightHand';

    const shoulder = new THREE.Group();
    shoulder.position.set(side * 2.95, 4.45, 0);
    upperBody.add(shoulder);

    // Massive armored boulder pauldron
    const pauldronCore = makeBox(1.75, 1.82, 1.86, muscleMat, 'muscle', 0.78, upperKey);
    pauldronCore.position.set(0, -0.18, 0);
    shoulder.add(pauldronCore);
    const pauldronArmor = makeBox(1.98, 1.62, 2.08, armorMat, 'skin', 0.8, upperKey, true);
    pauldronArmor.position.set(side * 0.16, 0.02, 0);
    pauldronArmor.rotation.z = side * -0.14;
    shoulder.add(pauldronArmor);

    // Thick bicep armor plate over red muscle
    const bicepCore = makeBox(1.38, 2.45, 1.42, muscleMat, 'muscle', 0.68, upperKey);
    bicepCore.position.set(side * 0.08, -1.65, 0);
    shoulder.add(bicepCore);
    const bicepArmor = makeBox(1.56, 2.02, 1.6, armorMat, 'skin', 0.68, upperKey, true);
    bicepArmor.position.set(side * 0.12, -1.62, -0.02);
    shoulder.add(bicepArmor);

    const upperArmSocket = new THREE.Object3D();
    upperArmSocket.position.set(side * 0.1, -1.5, 0);
    shoulder.add(upperArmSocket);

    const elbow = new THREE.Group();
    elbow.position.set(side * 0.1, -2.95, 0);
    shoulder.add(elbow);

    // Red elbow joint tendon + thick armored forearm gauntlet
    const elbowCore = makeBox(1.18, 0.68, 1.22, muscleBrightMat, 'muscle', 0.56, lowerKey);
    elbowCore.position.set(0, -0.14, 0);
    elbow.add(elbowCore);
    const forearmCore = makeBox(1.26, 2.55, 1.28, muscleMat, 'muscle', 0.48, lowerKey);
    forearmCore.position.set(0, -1.52, 0);
    elbow.add(forearmCore);
    const forearmArmor = makeBox(1.48, 2.28, 1.5, armorMat, 'skin', 0.48, lowerKey, true);
    forearmArmor.position.set(side * 0.06, -1.48, -0.04);
    elbow.add(forearmArmor);

    const lowerArmSocket = new THREE.Object3D();
    lowerArmSocket.position.set(0, -1.4, 0);
    elbow.add(lowerArmSocket);

    // Heavy Armored Gauntlet Fist
    const fistGroup = new THREE.Group();
    fistGroup.position.set(0, -3.05, 0);
    elbow.add(fistGroup);
    const handCore = makeBox(1.18, 1.18, 1.12, muscleMat, 'muscle', 0.36, handKey);
    fistGroup.add(handCore);
    const knucklePlate = makeBox(1.36, 0.92, 0.56, armorShadowMat, 'skin', 0.36, handKey, true);
    knucklePlate.position.set(0, -0.08, -0.42);
    fistGroup.add(knucklePlate);
    const handSocket = new THREE.Object3D();
    handSocket.position.set(0, -0.2, 0);
    fistGroup.add(handSocket);

    const upperStump = makeBox(1.2, 0.25, 1.2, stumpBloodMat, 'muscle', 0.72, upperKey);
    upperStump.position.set(0, -0.25, 0);
    upperStump.visible = false;
    shoulder.add(upperStump);

    return { shoulder, elbow, fistGroup, upperArmSocket, lowerArmSocket, handSocket, upperStump };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ── LEGS (Massive armored thighs, knee shields, shin greaves & BREAKABLE REAR LOWER-LEG ARMOR!) ──
  const buildLeg = (side: -1 | 1) => {
    const upperKey: TitanPartKey = side < 0 ? 'leftUpperLeg' : 'rightUpperLeg';
    const lowerKey: TitanPartKey = side < 0 ? 'leftLowerLeg' : 'rightLowerLeg';
    const footKey: TitanPartKey = side < 0 ? 'leftFoot' : 'rightFoot';

    const hip = new THREE.Group();
    hip.position.set(side * 1.18, -0.42, 0);
    pelvis.add(hip);

    const thighCore = makeBox(1.66, 3.25, 1.72, muscleMat, 'muscle', 0.34, upperKey);
    thighCore.position.set(0, -1.62, 0);
    hip.add(thighCore);
    const thighArmor = makeBox(1.86, 2.86, 1.88, armorMat, 'skin', 0.34, upperKey, true);
    thighArmor.position.set(side * 0.08, -1.58, -0.08);
    hip.add(thighArmor);

    const upperLegSocket = new THREE.Object3D();
    upperLegSocket.position.set(0, -1.6, 0);
    hip.add(upperLegSocket);

    const knee = new THREE.Group();
    knee.position.set(0, -3.28, 0);
    hip.add(knee);

    // Angular armored knee guard
    const kneeShield = makeBox(1.52, 0.96, 0.62, armorShadowMat, 'skin', 0.22, lowerKey, true);
    kneeShield.position.set(0, 0.04, -0.82);
    knee.add(kneeShield);

    // Lower leg red muscle core (exposed clearly behind knee when T shatters rear leg armor!)
    const shinCore = makeBox(1.38, 3.05, 1.44, muscleMat, 'muscle', 0.14, lowerKey);
    shinCore.position.set(0, -1.52, 0);
    knee.add(shinCore);
    const backKneeMuscle = makeBox(1.26, 1.75, 0.36, muscleBrightMat, 'muscle', 0.18, lowerKey);
    backKneeMuscle.position.set(0, -1.12, 0.72);
    knee.add(backKneeMuscle);

    // Front armored shin greave
    const shinFrontArmor = makeBox(1.56, 2.75, 0.78, armorMat, 'skin', 0.14, lowerKey, true);
    shinFrontArmor.position.set(0, -1.48, -0.46);
    knee.add(shinFrontArmor);

    // ── BREAKABLE REAR LOWER-LEG ARMOR PLATE (shattered by pressing T to unlock Sprint!) ──
    const rearLegArmor = new THREE.Group();
    rearLegArmor.position.set(0, -1.08, 0.86);
    knee.add(rearLegArmor);
    const rearPlateGeo = new THREE.BoxGeometry(1.44, 1.82, 0.42);
    geometries.push(rearPlateGeo);
    const rearPlate = new THREE.Mesh(rearPlateGeo, armorShadowMat);
    rearPlate.castShadow = true;
    rearLegArmor.add(rearPlate);
    const rearStrapGeo = new THREE.BoxGeometry(1.54, 0.28, 0.5);
    geometries.push(rearStrapGeo);
    const rearStrap = new THREE.Mesh(rearStrapGeo, armorCreviceMat);
    rearStrap.position.set(0, 0.4, 0);
    rearLegArmor.add(rearStrap);

    const lowerLegSocket = new THREE.Object3D();
    lowerLegSocket.position.set(0, -1.5, 0);
    knee.add(lowerLegSocket);

    // Armored Foot
    const footGroup = new THREE.Group();
    footGroup.position.set(0, -3.18, -0.22);
    knee.add(footGroup);
    const footCore = makeBox(1.38, 0.86, 2.18, muscleMat, 'muscle', 0.04, footKey);
    footGroup.add(footCore);
    const footArmor = makeBox(1.48, 0.62, 1.86, armorMat, 'skin', 0.04, footKey, true);
    footArmor.position.set(0, 0.18, -0.24);
    footGroup.add(footArmor);
    const footSocket = new THREE.Object3D();
    footSocket.position.set(0, -0.35, -0.4);
    footGroup.add(footSocket);

    return { hip, knee, rearLegArmor, footGroup, upperLegSocket, lowerLegSocket, footSocket };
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

  // Smoothed animation state
  let smPoseInit = false;
  let walkPhase = 0;
  let prevStepSign = 0;
  let smBodyY = 0;
  let smBodyRotX = 0;
  let smBodyRotZ = 0;
  let smTorsoX = 0;
  let smTorsoY = 0;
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
  let smJawX = 0;
  let smHairBackX = 0;

  const isPartAlive = (states: Partial<Record<TitanPartKey, PartState>> | undefined, key: TitanPartKey) => {
    if (!states) return true;
    const s = states[key];
    return s !== 'severed';
  };

  const updatePose = (p: TitanPoseParams): { footstepSide: 'left' | 'right' | null } => {
    const dt = Math.min(0.05, Math.max(0.001, p.dt));
    const states = p.titanPartStates;
    const shellBroken = Boolean(p.armoredShellBroken);

    // Apply structural dismemberment & outer shell armor visibility
    for (let i = 0; i < layers.length; i++) {
      const entry = layers[i];
      const alive = isPartAlive(states, entry.part);
      let vis = alive;
      if (entry.part === 'head' && p.hideHead) vis = false;
      if (entry.isShellPlate && shellBroken) vis = false;
      if (p.decomposeProgress > 0.01) {
        if (entry.layer === 'skin' && p.decomposeProgress > 0.25 + (1 - entry.heightNorm) * 0.45) vis = false;
        if (entry.layer === 'muscle' && p.decomposeProgress > 0.55 + (1 - entry.heightNorm) * 0.4) vis = false;
      }
      entry.obj.visible = vis;
    }

    // Rear lower-leg armor plates (T shatters them -> visibly regrow back over ~14s!)
    const legArmorBroken = Boolean(p.rearLegArmorBroken);
    const legArmorRegen = THREE.MathUtils.clamp(p.rearLegArmorRegen ?? 0, 0, 1);
    const showRearPlateL = isPartAlive(states, 'leftLowerLeg') && !shellBroken;
    const showRearPlateR = isPartAlive(states, 'rightLowerLeg') && !shellBroken;
    const plateScale = legArmorBroken ? legArmorRegen : 1;
    leftLeg.rearLegArmor.visible = showRearPlateL && plateScale > 0.04;
    rightLeg.rearLegArmor.visible = showRearPlateR && plateScale > 0.04;
    if (leftLeg.rearLegArmor.visible) leftLeg.rearLegArmor.scale.set(0.75 + plateScale * 0.25, plateScale, plateScale);
    if (rightLeg.rearLegArmor.visible) rightLeg.rearLegArmor.scale.set(0.75 + plateScale * 0.25, plateScale, plateScale);

    // Movement & Action state
    const kneel = THREE.MathUtils.clamp(p.kneelAmount, 0, 1);
    const roar = THREE.MathUtils.clamp(p.roarAmount, 0, 1);
    const fall = THREE.MathUtils.clamp(p.legBuckle ?? 0, 0, 1);
    const trip = THREE.MathUtils.clamp(p.tripping ?? 0, 0, 1);
    const airborne = Boolean(p.airborne);
    const freeFall = Boolean(p.freeFall);
    const freeFallDive = THREE.MathUtils.clamp(p.freeFallDive ?? 0, 0, 1);
    const limping = Boolean(p.limping);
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

    const moving = p.grounded && p.speed > 1.2 && kneel < 0.1 && !p.crawling && !isArmoredSlam && !isArmSlamR && !isArmSlamL;
    const sprintBlend = THREE.MathUtils.clamp((p.speed - 19) / 14, 0, 1);
    if (moving || isArmoredCharge) {
      const rate = isArmoredCharge ? 9.8 : 4.2 + sprintBlend * 4.2;
      walkPhase += dt * rate;
    }

    let footstepSide: 'left' | 'right' | null = null;
    if ((moving || isArmoredCharge) && !airborne) {
      const sign = Math.sin(walkPhase) >= 0 ? 1 : -1;
      if (prevStepSign !== 0 && sign !== prevStepSign) {
        footstepSide = sign > 0 ? 'right' : 'left';
      }
      prevStepSign = sign;
    } else {
      prevStepSign = 0;
    }

    const walkAmp = moving || isArmoredCharge ? THREE.MathUtils.clamp(p.speed / 16, 0.35, 1.0) : 0;
    const sw = Math.sin(walkPhase) * walkAmp;
    const breathe = Math.sin(p.time * 1.9);

    let baseBodyY = moving || isArmoredCharge
      ? Math.abs(Math.sin(walkPhase)) * (0.34 + sprintBlend * 0.18) * walkAmp
      : breathe * 0.06;
    baseBodyY = THREE.MathUtils.lerp(baseBodyY, -4.6, kneel);
    if (trip > 0) baseBodyY = THREE.MathUtils.lerp(baseBodyY, 0.72, easeOutCubic(trip));
    if (isArmSlamR || isArmSlamL) {
      const drop = ap < 0.35 ? easeOutCubic(ap / 0.35) : ap < 0.65 ? 1 : 1 - easeOutCubic((ap - 0.65) / 0.35);
      baseBodyY -= drop * 1.65;
    }
    const targetBodyY = THREE.MathUtils.lerp(baseBodyY, 0.34, fall) * SCALE;

    // Body tilt (-X leans forward!)
    const targetBodyRotX =
      isArmoredCharge
        ? -0.56
        : isArmSlamR || isArmSlamL
          ? -0.52 * Math.sin(ap * Math.PI)
          : trip > 0
            ? -trip * 1.48
            : fall > 0
              ? -fall * 1.52
              : freeFall
                ? -freeFallDive * 0.4
                : 0;
    const targetBodyRotZ = limping ? Math.sin(walkPhase) * 0.14 * walkAmp + limpSide * 0.08 * walkAmp : 0;

    // Legs
    const stride = isArmoredCharge ? 0.92 : 0.56 + sprintBlend * 0.22;
    const kneeFlex = isArmoredCharge ? 1.05 : (0.52 + sprintBlend * 0.38) * walkAmp;
    let lHipX = moving || isArmoredCharge ? sw * stride : 0.04;
    let rHipX = moving || isArmoredCharge ? -sw * stride : -0.04;
    let lKneeX = moving || isArmoredCharge ? -Math.max(0, Math.cos(walkPhase)) * kneeFlex : -0.08;
    let rKneeX = moving || isArmoredCharge ? -Math.max(0, -Math.cos(walkPhase)) * kneeFlex : -0.08;

    // C — Heavy Armored Ground-Stomp Quake (foot stomp!)
    if (isArmoredSlam) {
      if (ap < 0.46) {
        // High heavy chamber lift
        const lift = easeOutCubic(ap / 0.46);
        rHipX = THREE.MathUtils.lerp(0, 1.45, lift);
        rKneeX = THREE.MathUtils.lerp(-0.08, -1.35, lift);
        lHipX = THREE.MathUtils.lerp(0, -0.18, lift);
        lKneeX = THREE.MathUtils.lerp(-0.08, -0.25, lift);
      } else if (ap < 0.68) {
        // Thunderous stomp crashing DOWN!
        const slam = easeOutCubic((ap - 0.46) / 0.22);
        rHipX = THREE.MathUtils.lerp(1.45, 0.22, slam);
        rKneeX = THREE.MathUtils.lerp(-1.35, -0.04, slam);
        lKneeX = THREE.MathUtils.lerp(-0.25, -0.35, slam);
      } else {
        const rec = easeOutCubic((ap - 0.68) / 0.32);
        rHipX = THREE.MathUtils.lerp(0.22, 0.04, rec);
        rKneeX = THREE.MathUtils.lerp(-0.04, -0.08, rec);
        lKneeX = THREE.MathUtils.lerp(-0.35, -0.08, rec);
      }
    } else if (isKickL || isKickR) {
      const kWind = ap < 0.3 ? easeOutCubic(ap / 0.3) : 0;
      const kSnap = ap < 0.3 ? 0 : ap < 0.55 ? easeOutCubic((ap - 0.3) / 0.25) : Math.max(0, 1 - (ap - 0.55) / 0.45);
      if (isKickL) {
        lHipX = ap < 0.3 ? -0.5 * kWind : THREE.MathUtils.lerp(-0.5, 1.55, kSnap);
        lKneeX = ap < 0.3 ? -1.2 * kWind : THREE.MathUtils.lerp(-1.2, -0.04, kSnap);
      } else {
        rHipX = ap < 0.3 ? -0.5 * kWind : THREE.MathUtils.lerp(-0.5, 1.55, kSnap);
        rKneeX = ap < 0.3 ? -1.2 * kWind : THREE.MathUtils.lerp(-1.2, -0.04, kSnap);
      }
    }

    const targetLHipX = THREE.MathUtils.lerp(lHipX, 1.12, kneel);
    const targetRHipX = THREE.MathUtils.lerp(rHipX, 1.12, kneel);
    const targetLKneeX = THREE.MathUtils.lerp(lKneeX, -2.4, kneel);
    const targetRKneeX = THREE.MathUtils.lerp(rKneeX, -2.4, kneel);

    // Torso
    const activeStance = kneel < 0.1 && roar < 0.1 && !airborne && !freeFall && trip < 0.1 && fall < 0.05;
    let targetTorsoX = THREE.MathUtils.lerp(
      -0.08 - walkAmp * 0.1 - sprintBlend * 0.12 + roar * 0.26 - (isArmoredCharge ? 0.32 : 0) - (blocking ? 0.22 : 0),
      -0.5,
      kneel
    );
    let targetTorsoY = moving ? -sw * 0.14 : 0;

    // Arms
    let lShX = 0.08 - sw * (0.44 + sprintBlend * 0.28) + roar * 0.28;
    let rShX = 0.08 + sw * (0.44 + sprintBlend * 0.28) + roar * 0.28;
    let lShZ = -0.14 - roar * 0.35;
    let rShZ = 0.14 + roar * 0.35;
    let lElbX = 0.28 + Math.max(0, -sw) * 0.32 + roar * 0.18;
    let rElbX = 0.28 + Math.max(0, sw) * 0.32 + roar * 0.18;

    if (activeStance && blocking) {
      lShX = 1.96;
      rShX = 1.96;
      lShZ = 0.44;
      rShZ = -0.44;
      lElbX = 1.56;
      rElbX = 1.56;
    } else if (activeStance && combatMode === 'combat' && !isPunchR && !isPunchL && !isKickL && !isKickR && !isArmoredCharge) {
      lShX = 1.24;
      rShX = 1.32;
      lShZ = -0.26;
      rShZ = 0.26;
      lElbX = 1.72;
      rElbX = 1.65;
    }

    if (isArmoredCharge) {
      // Battering-ram shoulder tuck! Head tucked behind massive armored forearms!
      lShX = 1.36 - sw * 0.45;
      rShX = 1.36 + sw * 0.45;
      lShZ = 0.22;
      rShZ = -0.22;
      lElbX = 1.48;
      rElbX = 1.48;
    } else if (isArmoredSlam) {
      const k = Math.sin(ap * Math.PI);
      lShZ = -0.58 * k - 0.14;
      rShZ = 0.58 * k + 0.14;
      lShX = 0.72 * k;
      rShX = 0.72 * k;
    } else if (isArmSlamR || isArmSlamL) {
      // Fallback heavy single-arm ground-smash punch when a leg is lost!
      const raise = ap < 0.35 ? easeOutCubic(ap / 0.35) : 0;
      const slam = ap < 0.35 ? 0 : ap < 0.58 ? easeOutCubic((ap - 0.35) / 0.23) : Math.max(0, 1 - (ap - 0.58) / 0.42);
      if (isArmSlamR) {
        rShX = ap < 0.35 ? THREE.MathUtils.lerp(0.6, 2.75, raise) : THREE.MathUtils.lerp(2.75, 0.92, slam);
        rElbX = ap < 0.35 ? 0.55 : THREE.MathUtils.lerp(0.55, 0.08, slam);
        targetTorsoY = ap < 0.35 ? -0.42 * raise : 0.38 * slam;
        targetTorsoX -= slam * 0.45;
      } else {
        lShX = ap < 0.35 ? THREE.MathUtils.lerp(0.6, 2.75, raise) : THREE.MathUtils.lerp(2.75, 0.92, slam);
        lElbX = ap < 0.35 ? 0.55 : THREE.MathUtils.lerp(0.55, 0.08, slam);
        targetTorsoY = ap < 0.35 ? 0.42 * raise : -0.38 * slam;
        targetTorsoX -= slam * 0.45;
      }
    } else if (isPunchR || isPunchL) {
      const pCoil = ap < 0.28 ? easeOutCubic(ap / 0.28) : 0;
      const pDrive = ap < 0.28 ? 0 : ap < 0.48 ? easeOutCubic((ap - 0.28) / 0.2) : Math.max(0, 1 - (ap - 0.48) / 0.52);
      if (isPunchR) {
        rShX = ap < 0.28 ? THREE.MathUtils.lerp(1.2, -0.5, pCoil) : THREE.MathUtils.lerp(-0.5, 1.68, pDrive);
        rElbX = ap < 0.28 ? 1.8 : THREE.MathUtils.lerp(1.8, 0.05, pDrive);
        targetTorsoY = -0.78 * pCoil + 0.88 * pDrive;
      } else {
        lShX = ap < 0.28 ? THREE.MathUtils.lerp(1.2, -0.5, pCoil) : THREE.MathUtils.lerp(-0.5, 1.68, pDrive);
        lElbX = ap < 0.28 ? 1.8 : THREE.MathUtils.lerp(1.8, 0.05, pDrive);
        targetTorsoY = 0.78 * pCoil - 0.88 * pDrive;
      }
    } else if (isGrabL || isGrabR) {
      const g = Math.sin(ap * Math.PI);
      if (isGrabL) {
        lShX = THREE.MathUtils.lerp(lShX, 1.05, g);
        lElbX = THREE.MathUtils.lerp(lElbX, 0.2, g);
      } else {
        rShX = THREE.MathUtils.lerp(rShX, 1.05, g);
        rElbX = THREE.MathUtils.lerp(rElbX, 0.2, g);
      }
      targetTorsoX -= g * 0.55;
    } else if (isEatL || isEatR) {
      const lift = Math.sin(Math.min(1, ap * 1.2) * Math.PI);
      if (isEatL) {
        lShX = THREE.MathUtils.lerp(lShX, 2.24, lift);
        lShZ = 0.44;
        lElbX = 1.15;
      } else {
        rShX = THREE.MathUtils.lerp(rShX, 2.24, lift);
        rShZ = -0.44;
        rElbX = 1.15;
      }
    } else if (isThrowL || isThrowR) {
      const whip = ap < 0.45 ? 0 : easeOutCubic((ap - 0.45) / 0.55);
      if (isThrowL) {
        lShX = THREE.MathUtils.lerp(0.5, 1.85, whip);
        lElbX = 0.14;
      } else {
        rShX = THREE.MathUtils.lerp(0.5, 1.85, whip);
        rElbX = 0.14;
      }
    }

    if (p.holdingSide === 'left') {
      lShX = 0.94;
      lShZ = -0.22;
      lElbX = 1.05;
    } else if (p.holdingSide === 'right') {
      rShX = 0.94;
      rShZ = 0.22;
      rElbX = 1.05;
    }

    // Heavy Armored head & VERY slow, heavy jaw!
    const isEatingNow = isEatL || isEatR;
    const eatOpen = isEatingNow ? Math.sin(THREE.MathUtils.clamp((ap - 0.1) / 0.85, 0, 1) * Math.PI) : 0;
    const targetHeadX = THREE.MathUtils.lerp(
      0.04 + roar * 0.34 - (isArmoredCharge ? 0.36 : 0) - (blocking ? 0.16 : 0),
      -0.32,
      kneel
    );
    const targetJawX = THREE.MathUtils.lerp(-0.02 - roar * 0.58 - eatOpen * 0.72, -0.02, kneel);
    const targetHairBackX = -0.05 - walkAmp * 0.14 - roar * 0.18;

    const damp = 8.5;
    const jawDamp = 5.6; // Deliberately HEAVY, slow opening & closing jaw for Armored Titan!
    if (!smPoseInit) {
      smPoseInit = true;
      smBodyY = targetBodyY;
      smBodyRotX = targetBodyRotX;
      smBodyRotZ = targetBodyRotZ;
      smTorsoX = targetTorsoX;
      smTorsoY = targetTorsoY;
      smLShX = lShX;
      smRShX = rShX;
      smLShZ = lShZ;
      smRShZ = rShZ;
      smLElbX = lElbX;
      smRElbX = rElbX;
      smLHipX = targetLHipX;
      smRHipX = targetRHipX;
      smLHipZ = 0;
      smRHipZ = 0;
      smLKneeX = targetLKneeX;
      smRKneeX = targetRKneeX;
      smHeadX = targetHeadX;
      smHeadY = 0;
      smJawX = targetJawX;
      smHairBackX = targetHairBackX;
    } else {
      smBodyY = THREE.MathUtils.damp(smBodyY, targetBodyY, 9.0, dt);
      smBodyRotX = THREE.MathUtils.damp(smBodyRotX, targetBodyRotX, damp, dt);
      smBodyRotZ = THREE.MathUtils.damp(smBodyRotZ, targetBodyRotZ, damp, dt);
      smTorsoX = THREE.MathUtils.damp(smTorsoX, targetTorsoX, damp, dt);
      smTorsoY = THREE.MathUtils.damp(smTorsoY, targetTorsoY, damp, dt);
      smLShX = THREE.MathUtils.damp(smLShX, lShX, 11.5, dt);
      smRShX = THREE.MathUtils.damp(smRShX, rShX, 11.5, dt);
      smLShZ = THREE.MathUtils.damp(smLShZ, lShZ, 11.5, dt);
      smRShZ = THREE.MathUtils.damp(smRShZ, rShZ, 11.5, dt);
      smLElbX = THREE.MathUtils.damp(smLElbX, lElbX, 11.5, dt);
      smRElbX = THREE.MathUtils.damp(smRElbX, rElbX, 11.5, dt);
      smLHipX = THREE.MathUtils.damp(smLHipX, targetLHipX, 10.5, dt);
      smRHipX = THREE.MathUtils.damp(smRHipX, targetRHipX, 10.5, dt);
      smLHipZ = THREE.MathUtils.damp(smLHipZ, freeFall ? -0.22 : 0, 9.5, dt);
      smRHipZ = THREE.MathUtils.damp(smRHipZ, freeFall ? 0.22 : 0, 9.5, dt);
      smLKneeX = THREE.MathUtils.damp(smLKneeX, targetLKneeX, 10.5, dt);
      smRKneeX = THREE.MathUtils.damp(smRKneeX, targetRKneeX, 10.5, dt);
      smHeadX = THREE.MathUtils.damp(smHeadX, targetHeadX, damp, dt);
      smHeadY = THREE.MathUtils.damp(smHeadY, Math.sin(p.time * 0.8) * 0.03 * (1 - kneel), damp, dt);
      smJawX = THREE.MathUtils.damp(smJawX, targetJawX, jawDamp, dt);
      smHairBackX = THREE.MathUtils.damp(smHairBackX, targetHairBackX, 9.0, dt);
    }

    body.position.set(0, smBodyY, 0);
    body.rotation.set(smBodyRotX, 0, smBodyRotZ);
    upperBody.rotation.set(smTorsoX, smTorsoY, 0);
    leftArm.shoulder.rotation.set(smLShX, 0, smLShZ);
    rightArm.shoulder.rotation.set(smRShX, 0, smRShZ);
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
    worldHeight: 15.0 * SCALE,
    updatePose,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
