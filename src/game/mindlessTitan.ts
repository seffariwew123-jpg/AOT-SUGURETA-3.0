import * as THREE from 'three';

export type MindlessBuild =
  | 'normal'
  | 'fat'
  | 'veryFat'
  | 'muscular'
  | 'veryThin'
  | 'bigHead';

export type MindlessExpression = 'happy' | 'angry' | 'smiling' | 'sad' | 'neutral';

export type MindlessHairStyle =
  | 'short'
  | 'long'
  | 'messy'
  | 'spiky'
  | 'bald'
  | 'bowl'
  | 'sidepart';

export type MindlessPartKey =
  | 'leftUpperArm'
  | 'leftLowerArm'
  | 'leftHand'
  | 'rightUpperArm'
  | 'rightLowerArm'
  | 'rightHand'
  | 'leftUpperLeg'
  | 'leftLowerLeg'
  | 'leftFoot'
  | 'rightUpperLeg'
  | 'rightLowerLeg'
  | 'rightFoot';

export type TitanSpecies = 'mindless' | 'abnormal';

export type AbnormalBehavior =
  | 'sprint'
  | 'quadruped'
  | 'jumper'
  | 'selfHug'
  | 'flail';

export type MindlessGrabMode = 'ground' | 'high' | 'nape' | 'mouthJump' | 'mouthGround' | 'mouthDirect';

export type MindlessAIState =
  | 'idle'
  | 'chasing'
  | 'grabWindup'
  | 'grabbing'
  | 'eating'
  | 'jumpLunge'
  | 'titanStrikeWindup'
  | 'titanBiteArm'
  | 'stunned'
  | 'dying'
  | 'dead';

export interface MindlessPartStatus {
  hp: number;
  maxHp: number;
  state: 'ok' | 'severed';
  regenTimer: number; // Counts 0 -> 20s before regenerating
}

export interface MindlessTitanInstance {
  id: number;
  root: THREE.Group;
  hipGroup: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftHandSocket: THREE.Object3D;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightHandSocket: THREE.Object3D;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  napeSocket: THREE.Object3D;
  headSocket: THREE.Object3D;
  faceSocket: THREE.Object3D;
  mouthSocket: THREE.Object3D;
  partMeshes: Record<MindlessPartKey, THREE.Object3D[]>;
  partStumps: Partial<Record<MindlessPartKey, THREE.Object3D>>;
  partSockets: Record<MindlessPartKey, THREE.Object3D>;
  parts: Record<MindlessPartKey, MindlessPartStatus>;
  headMeshGroup: THREE.Group;
  headBoneGroup: THREE.Group;
  bloodyEyeOverlay: THREE.Group;
  neckStump: THREE.Mesh;
  hookMeshes: THREE.Mesh[];
  boneParts: THREE.Object3D[];
  limbBones: Record<MindlessPartKey, THREE.Object3D[]>;
  bodyMaterials: THREE.MeshStandardMaterial[];
  pupilMaterial: THREE.MeshBasicMaterial;
  boneMaterial: THREE.MeshStandardMaterial;
  decompInitialized: boolean;

  // Appearance & stats
  species: TitanSpecies;
  abnormalBehavior: AbnormalBehavior | null;
  heightMeters: number;
  scale: number;
  build: MindlessBuild;
  expression: MindlessExpression;
  hairStyle: MindlessHairStyle;
  detectRange: number;
  turnSpeed: number;
  walkSpeed: number;
  crawlSpeed: number;

  // Simulation state
  pos: THREE.Vector3;
  yaw: number;
  vel: THREE.Vector3;
  aiState: MindlessAIState;
  alerted: boolean;
  isCrawling: boolean;
  grabSide: 'left' | 'right';
  grabMode: MindlessGrabMode;
  grabLocalDir: THREE.Vector3;
  grabTimer: number;
  grabCooldown: number;
  grabFxFired: boolean;
  grabTargetPos: THREE.Vector3;
  grabYawLocked: boolean;
  jumpCooldown: number;
  jumpTimer: number;
  jumpFxFired: boolean;
  selfJumpSafe: boolean;
  flailSeed: number;
  bodyRollCur: number;
  attackTimer: number;
  attackCooldown: number;
  attackFxFired: boolean;
  biteArmSide: 'left' | 'right';
  biteTickTimer: number;
  biteDuration: number;
  grabWarnRing: THREE.Mesh;
  grabWarnMat: THREE.MeshBasicMaterial;
  stunTimer: number;
  blindTimer: number;
  dyingTimer: number;
  deadAge: number;
  headExploded: boolean;
  walkPhase: number;
  idleScanSeed: number;
  hitFlashTimer: number;
  steamTimer: number;
  bodySteamTimer: number;
  fallImpactFired: boolean;
  peakY: number;
  isFalling: boolean;
  headYaw: number;
  headPitch: number;
  torsoPitch: number;
  hipYCur: number;
  hipRotXCur: number;
  jawOpenCur: number;

  // Cleanup
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

export const MINDLESS_REGEN_DURATION = 20.0;
export const MINDLESS_DECOMP_DURATION = 16.0;
export const MINDLESS_DYING_DURATION = 1.05;

const SKIN_TONES = ['#e2bea0', '#d5a887', '#e8ccb3', '#c89676', '#dbb496', '#cfa07e', '#e5c5aa', '#bc8a6a'];
const HAIR_COLORS = ['#1d1815', '#3d281a', '#593b23', '#8a623c', '#b79256', '#d6be82', '#7a3b20', '#585654', '#2c221b'];
const BUILDS: MindlessBuild[] = ['normal', 'fat', 'veryFat', 'muscular', 'veryThin', 'bigHead'];
const EXPRESSIONS: MindlessExpression[] = ['happy', 'angry', 'smiling', 'sad', 'neutral'];
const HAIR_STYLES: MindlessHairStyle[] = ['short', 'long', 'messy', 'spiky', 'bald', 'bowl', 'sidepart'];
export const ABNORMAL_BEHAVIORS: AbnormalBehavior[] = [
  'sprint',
  'quadruped',
  'jumper',
  'selfHug',
  'flail',
];
const ABNORMAL_EXPRESSIONS: MindlessExpression[] = ['smiling', 'happy', 'angry'];
const ABNORMAL_HAIR_STYLES: MindlessHairStyle[] = ['messy', 'spiky', 'long', 'bald', 'bowl'];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export const ALL_MINDLESS_PARTS: MindlessPartKey[] = [
  'leftUpperArm',
  'leftLowerArm',
  'leftHand',
  'rightUpperArm',
  'rightLowerArm',
  'rightHand',
  'leftUpperLeg',
  'leftLowerLeg',
  'leftFoot',
  'rightUpperLeg',
  'rightLowerLeg',
  'rightFoot',
];

function makeInitialParts(): Record<MindlessPartKey, MindlessPartStatus> {
  const out = {} as Record<MindlessPartKey, MindlessPartStatus>;
  for (const k of ALL_MINDLESS_PARTS) {
    out[k] = { hp: 30, maxHp: 30, state: 'ok', regenTimer: 0 };
  }
  return out;
}

export function isMindlessLegSevered(t: MindlessTitanInstance, side: 'left' | 'right'): boolean {
  const up = side === 'left' ? t.parts.leftUpperLeg.state : t.parts.rightUpperLeg.state;
  const lo = side === 'left' ? t.parts.leftLowerLeg.state : t.parts.rightLowerLeg.state;
  const ft = side === 'left' ? t.parts.leftFoot.state : t.parts.rightFoot.state;
  return up === 'severed' || lo === 'severed' || ft === 'severed';
}

export function isMindlessLegFullyLost(t: MindlessTitanInstance, side: 'left' | 'right'): boolean {
  const up = side === 'left' ? t.parts.leftUpperLeg.state : t.parts.rightUpperLeg.state;
  const lo = side === 'left' ? t.parts.leftLowerLeg.state : t.parts.rightLowerLeg.state;
  return up === 'severed' && lo === 'severed';
}

export function canMindlessCrawl(t: MindlessTitanInstance): boolean {
  const leftOk = t.parts.leftUpperArm.state === 'ok' && t.parts.leftLowerArm.state === 'ok';
  const rightOk = t.parts.rightUpperArm.state === 'ok' && t.parts.rightLowerArm.state === 'ok';
  return leftOk || rightOk;
}

export function shouldMindlessCrawl(t: MindlessTitanInstance): boolean {
  // Collapses to the ground immediately when upper+lower leg on either side is severed, or both lower legs gone!
  return (
    isMindlessLegFullyLost(t, 'left') ||
    isMindlessLegFullyLost(t, 'right') ||
    (isMindlessLegSevered(t, 'left') && isMindlessLegSevered(t, 'right'))
  );
}

/**
 * Builds a complete, composite, procedural Mindless Titan with normal skin (no exposed muscle!),
 * varied height (10–30m), varied body build, distinct non-clipping facial expression, and random hair.
 */
export function createMindlessTitan(
  id: number,
  spawnPos: THREE.Vector3,
  forcedBuild?: MindlessBuild,
  species: TitanSpecies = 'mindless',
  forcedBehavior?: AbnormalBehavior
): MindlessTitanInstance {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const isAbnormal = species === 'abnormal';
  const abnormalBehavior: AbnormalBehavior | null = isAbnormal
    ? (forcedBehavior ?? pick(ABNORMAL_BEHAVIORS))
    : null;

  const build = forcedBuild ?? pick(BUILDS);
  const expression = isAbnormal ? pick(ABNORMAL_EXPRESSIONS) : pick(EXPRESSIONS);
  const hairStyle = isAbnormal ? pick(ABNORMAL_HAIR_STYLES) : pick(HAIR_STYLES);
  const hairColor = pick(HAIR_COLORS);
  const hairLength = 0.72 + Math.random() * 0.78;
  const skinColor = pick(SKIN_TONES);

  // Height strictly 10m – 30m (smaller range for bigHead build so it looks extra creepy & distinct!)
  const heightMeters =
    build === 'bigHead'
      ? 10 + Math.random() * 6
      : 10 + Math.random() * 20;
  // Match world scale (1m = 1.55 world units, base rig height ~ 15.0 local units)
  const BASE_LOCAL_HEIGHT = 15.0;
  const scale = (heightMeters * 1.55) / BASE_LOCAL_HEIGHT;

  // Body proportion multipliers per build
  let torsoW = 2.65;
  let torsoD = 1.6;
  let bellyScale = 0.0;
  let shoulderMul = 1.0;
  let armThick = 1.0;
  let legThick = 1.0;
  let headScale = 1.0;
  let hipW = 2.35;

  if (build === 'fat') {
    torsoW = 3.2;
    torsoD = 2.1;
    bellyScale = 0.85;
    armThick = 1.18;
    legThick = 1.22;
    hipW = 3.0;
    headScale = 0.96;
  } else if (build === 'veryFat') {
    torsoW = 3.8;
    torsoD = 2.65;
    bellyScale = 1.55;
    armThick = 1.32;
    legThick = 1.36;
    hipW = 3.6;
    headScale = 0.9;
  } else if (build === 'muscular') {
    torsoW = 3.25;
    torsoD = 1.85;
    shoulderMul = 1.25;
    armThick = 1.28;
    legThick = 1.2;
    hipW = 2.25;
    headScale = 0.96;
  } else if (build === 'veryThin') {
    torsoW = 1.95;
    torsoD = 1.15;
    shoulderMul = 0.85;
    armThick = 0.62;
    legThick = 0.66;
    hipW = 1.75;
    headScale = 0.95;
  } else if (build === 'bigHead') {
    torsoW = 2.35;
    torsoD = 1.45;
    armThick = 0.85;
    legThick = 0.9;
    hipW = 2.1;
    headScale = 1.68;
  }

  // Materials (normal matte skin — NO exposed muscle!)
  const skinBaseColor = isAbnormal
    ? new THREE.Color(skinColor).lerp(new THREE.Color('#c79f8b'), 0.25)
    : new THREE.Color(skinColor);
  const skinMat = trackMat(new THREE.MeshStandardMaterial({
    color: skinBaseColor,
    roughness: 0.82,
    metalness: 0.02,
  }));
  const skinShadeMat = trackMat(new THREE.MeshStandardMaterial({
    color: skinBaseColor.clone().multiplyScalar(0.84),
    roughness: 0.88,
    metalness: 0.02,
  }));
  const fleshMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#7c1a1a',
    roughness: 0.72,
    metalness: 0.05,
  }));
  const mouthDarkMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#2d0c0e',
    roughness: 0.95,
    metalness: 0.0,
  }));
  const teethMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#ede7d6',
    roughness: 0.42,
    metalness: 0.05,
  }));
  const eyeWhiteMat = trackMat(new THREE.MeshStandardMaterial({
    color: isAbnormal ? '#f8f2e4' : '#f1eee6',
    roughness: 0.25,
    metalness: 0.02,
  }));
  const pupilMat = trackMat(new THREE.MeshBasicMaterial({ color: isAbnormal ? '#7f1d1d' : '#141312' }));
  const hairMat = trackMat(new THREE.MeshStandardMaterial({
    color: hairColor,
    roughness: 0.9,
    metalness: 0.02,
  }));
  const napeMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#b84238',
    emissive: '#450a0a',
    emissiveIntensity: 0.18,
    roughness: 0.65,
    metalness: 0.05,
  }));
  const boneMaterial = trackMat(new THREE.MeshStandardMaterial({
    color: '#ded5bf',
    emissive: '#1c1917',
    emissiveIntensity: 0.05,
    roughness: 0.86,
    metalness: 0.02,
    transparent: true,
    opacity: 1,
  }));

  const bodyMaterials: THREE.MeshStandardMaterial[] = [
    skinMat,
    skinShadeMat,
    fleshMat,
    mouthDarkMat,
    teethMat,
    eyeWhiteMat,
    hairMat,
    napeMat,
  ];
  const hookMeshes: THREE.Mesh[] = [];
  const boneParts: THREE.Object3D[] = [];
  const limbBones = {} as Record<MindlessPartKey, THREE.Object3D[]>;
  for (const k of ALL_MINDLESS_PARTS) limbBones[k] = [];

  const regHookMesh = (m: THREE.Mesh) => {
    m.layers.enable(1);
    m.userData.mindlessTitanId = id;
    hookMeshes.push(m);
    return m;
  };
  const regBone = (m: THREE.Object3D) => {
    m.visible = false;
    boneParts.push(m);
    return m;
  };

  const root = new THREE.Group();
  root.scale.setScalar(scale);
  root.position.copy(spawnPos);

  const hipGroup = new THREE.Group();
  hipGroup.position.set(0, 7.2, 0);
  root.add(hipGroup);

  const makeBox = (w: number, h: number, d: number, mat: THREE.Material) =>
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);

  // Pelvis / Lower Torso (NOT severable)
  const pelvis = regHookMesh(makeBox(hipW, 1.55, torsoD * 0.94, skinShadeMat));
  pelvis.position.set(0, 0.25, 0);
  hipGroup.add(pelvis);

  // Pelvis internal bone
  const pelvisBone = regBone(makeBox(hipW * 0.86, 0.85, torsoD * 0.62, boneMaterial));
  pelvisBone.position.set(0, 0.25, 0);
  hipGroup.add(pelvisBone);

  // Torso (NOT severable)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.95, 0);
  hipGroup.add(torsoGroup);

  const chest = regHookMesh(makeBox(torsoW, 4.15, torsoD, skinMat));
  chest.position.set(0, 2.1, 0);
  torsoGroup.add(chest);

  // Internal Torso Skeleton (spine, sternum, ribcage, collarbones) — revealed as flesh evaporates!
  const spineCol = regBone(makeBox(0.54, 4.8, 0.54, boneMaterial));
  spineCol.position.set(0, 2.15, torsoD * 0.24);
  torsoGroup.add(spineCol);

  const sternumBone = regBone(makeBox(0.52, 2.15, 0.26, boneMaterial));
  sternumBone.position.set(0, 2.65, -torsoD * 0.24);
  torsoGroup.add(sternumBone);

  for (let ri = 0; ri < 5; ri++) {
    const ry = 1.4 + ri * 0.54;
    const rw = torsoW * (ri === 0 || ri === 4 ? 0.68 : 0.78);
    const rib = regBone(makeBox(rw, 0.2, torsoD * 0.58, boneMaterial));
    rib.position.set(0, ry, 0);
    torsoGroup.add(rib);
  }
  const clavBone = regBone(makeBox(torsoW * 0.94 * shoulderMul, 0.26, 0.28, boneMaterial));
  clavBone.position.set(0, 3.72, -0.04);
  torsoGroup.add(clavBone);

  // Subtle chest, abs, shoulder, & anatomical silhouette variations (normal matte skin — NO exposed muscle!)
  const abCount = build === 'veryThin' ? 0 : build === 'veryFat' ? 0 : 3;
  if (abCount > 0 && build !== 'fat') {
    for (let ai = 0; ai < abCount; ai++) {
      const abW = torsoW * (build === 'muscular' ? 0.34 : 0.28);
      for (const s of [-1, 1]) {
        const ab = regHookMesh(makeBox(abW, 0.44, 0.16, skinShadeMat));
        ab.position.set(s * (abW * 0.62), 0.72 + ai * 0.56, -torsoD * 0.5 - 0.04);
        torsoGroup.add(ab);
      }
    }
  }
  // Collarbone ridges & upper back shoulder blades for convincing silhouette
  for (const s of [-1, 1]) {
    const clavRidge = makeBox(torsoW * 0.38, 0.16, 0.18, skinShadeMat);
    clavRidge.position.set(s * torsoW * 0.24, 3.86, -torsoD * 0.5 - 0.05);
    clavRidge.rotation.z = s * 0.08;
    torsoGroup.add(clavRidge);
    const scapula = makeBox(torsoW * 0.34, 1.35, 0.22, skinShadeMat);
    scapula.position.set(s * torsoW * 0.24, 2.95, torsoD * 0.5 + 0.04);
    torsoGroup.add(scapula);
  }
  // Subtle lumbar spine indentation down back
  const backGroove = makeBox(0.28, 3.2, 0.12, skinShadeMat);
  backGroove.position.set(0, 2.1, torsoD * 0.5 + 0.02);
  torsoGroup.add(backGroove);

  if (build === 'muscular') {
    const pecL = regHookMesh(makeBox(torsoW * 0.43, 1.38, 0.44, skinMat));
    pecL.position.set(-torsoW * 0.22, 3.05, -torsoD * 0.5 - 0.12);
    const pecR = regHookMesh(makeBox(torsoW * 0.43, 1.38, 0.44, skinMat));
    pecR.position.set(torsoW * 0.22, 3.05, -torsoD * 0.5 - 0.12);
    const trapBar = regHookMesh(makeBox(torsoW * 1.18, 0.88, torsoD * 0.86, skinShadeMat));
    trapBar.position.set(0, 4.08, 0);
    torsoGroup.add(pecL, pecR, trapBar);
  } else if (bellyScale > 0) {
    const belly = regHookMesh(makeBox(torsoW * (0.94 + bellyScale * 0.14), 2.55, torsoD * (0.72 + bellyScale * 0.35), skinMat));
    belly.position.set(0, 1.35, -torsoD * 0.4 - bellyScale * 0.24);
    torsoGroup.add(belly);
    if (build === 'veryFat') {
      const gutFold = regHookMesh(new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(torsoW * 0.54, 10, 8)),
        skinMat
      ));
      gutFold.scale.set(1.05, 0.82, 0.88);
      gutFold.position.set(0, 1.15, -torsoD * 0.55);
      torsoGroup.add(gutFold);
    }
  } else if (build === 'veryThin') {
    // Visible rib ridges for gaunt look
    for (let r = 0; r < 4; r++) {
      const rib = makeBox(torsoW * 0.94, 0.14, torsoD + 0.16, skinShadeMat);
      rib.position.set(0, 2.05 + r * 0.44, -0.04);
      torsoGroup.add(rib);
    }
  } else {
    // Normal build gentle pec contouring
    for (const s of [-1, 1]) {
      const pec = makeBox(torsoW * 0.38, 1.05, 0.22, skinMat);
      pec.position.set(s * torsoW * 0.22, 3.02, -torsoD * 0.5 - 0.06);
      torsoGroup.add(pec);
    }
  }

  // Neck + sternocleidomastoid tendons
  const neck = regHookMesh(makeBox(0.95 * (build === 'veryThin' ? 0.78 : 1.0), 1.05, 0.95, skinShadeMat));
  neck.position.set(0, 4.45, 0.04);
  torsoGroup.add(neck);
  for (const s of [-1, 1]) {
    const tendon = makeBox(0.18, 0.96, 0.2, skinMat);
    tendon.position.set(s * 0.34, 4.38, -0.36);
    tendon.rotation.z = s * 0.16;
    torsoGroup.add(tendon);
  }

  // Nape / Spinal Cord Weak-Point (EXACT same skin color as body — blends naturally!)
  const napeStrip = regHookMesh(makeBox(0.76, 1.18, 0.24, skinShadeMat));
  napeStrip.position.set(0, 4.25, torsoD * 0.5 + 0.08);
  torsoGroup.add(napeStrip);

  const napeSocket = new THREE.Object3D();
  napeSocket.position.set(0, 4.3, torsoD * 0.5 + 0.28);
  torsoGroup.add(napeSocket);

  // Neck stump revealed when Attack Titan punches head off
  const neckStump = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.45, 0.52, 0.35, 8)),
    fleshMat
  );
  neckStump.position.set(0, 4.78, 0.04);
  neckStump.visible = false;
  torsoGroup.add(neckStump);

  // ── Head Group (faces -Z!) with CLEAN, NON-CLIPPING facial expressions & varied hair ──
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 4.95, -0.06);
  headGroup.scale.setScalar(headScale);
  torsoGroup.add(headGroup);

  const headSocket = new THREE.Object3D();
  headSocket.position.set(0, 1.15, 0);
  headGroup.add(headSocket);

  const headMeshGroup = new THREE.Group();
  headGroup.add(headMeshGroup);

  // Internal skull & jawbone group (revealed when flesh decomposes, hidden if head exploded!)
  const headBoneGroup = new THREE.Group();
  headBoneGroup.visible = false;
  headGroup.add(headBoneGroup);

  const headW = 1.92;
  const headH = 2.08;
  const headD = 1.88;
  const faceZ = -headD * 0.5; // Front plane of the head box (-0.94)

  const skullBone = makeBox(headW * 0.82, headH * 0.68, headD * 0.82, boneMaterial);
  skullBone.position.set(0, headH * 0.6, 0.06);
  headBoneGroup.add(skullBone);
  const jawBone = makeBox(headW * 0.62, headH * 0.26, headD * 0.62, boneMaterial);
  jawBone.position.set(0, headH * 0.2, -0.08);
  headBoneGroup.add(jawBone);
  const eyeSockMat = trackMat(new THREE.MeshBasicMaterial({ color: '#1c1917' }));
  for (const s of [-1, 1]) {
    const orb = makeBox(0.34, 0.3, 0.14, eyeSockMat);
    orb.position.set(s * 0.36, headH * 0.58, -headD * 0.4);
    headBoneGroup.add(orb);
  }

  const skull = regHookMesh(makeBox(headW, headH, headD, skinMat));
  skull.position.set(0, headH * 0.5, 0);
  headMeshGroup.add(skull);

  // Ears with inner shadow recess
  const earGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.56, 0.36));
  const earL = new THREE.Mesh(earGeo, skinShadeMat);
  earL.position.set(-headW * 0.5 - 0.09, 1.08, 0.08);
  const earR = new THREE.Mesh(earGeo, skinShadeMat);
  earR.position.set(headW * 0.5 + 0.09, 1.08, 0.08);
  headMeshGroup.add(earL, earR);

  // Sculpted Brow Ridge, Cheekbones, & Chin (clean facial depth without clipping faceZ!)
  const browRidge = makeBox(headW * 0.92, 0.2, 0.16, skinMat);
  browRidge.position.set(0, 1.56, faceZ - 0.06);
  headMeshGroup.add(browRidge);
  for (const s of [-1, 1]) {
    const cheek = makeBox(0.46, 0.34, 0.12, skinMat);
    cheek.position.set(s * 0.62, 0.96, faceZ - 0.045);
    headMeshGroup.add(cheek);
  }
  const chin = makeBox(headW * 0.62, 0.24, 0.18, skinShadeMat);
  chin.position.set(0, 0.18, faceZ - 0.05);
  headMeshGroup.add(chin);

  // Nose with bridge & tip (sits cleanly outside faceZ!)
  const noseBridge = makeBox(0.24, 0.38, 0.18, skinShadeMat);
  noseBridge.position.set(0, 1.12, faceZ - 0.08);
  const nose = makeBox(0.32, 0.24, 0.28, skinShadeMat);
  nose.position.set(0, 0.92, faceZ - 0.13);
  headMeshGroup.add(noseBridge, nose);

  // Eyes (strictly layered OUTSIDE faceZ so zero clipping/z-fighting!)
  const eyeSocketH = expression === 'angry' ? 0.26 : expression === 'smiling' ? 0.38 : expression === 'sad' ? 0.26 : expression === 'happy' ? 0.28 : 0.3;
  const eyeW = expression === 'smiling' ? 0.44 : 0.38;
  const eyeY = 1.34;
  for (const side of [-1, 1]) {
    // Subtle dark eyelid backing
    const rim = makeBox(eyeW + 0.08, eyeSocketH + 0.08, 0.05, skinShadeMat);
    rim.position.set(side * 0.44, eyeY, faceZ - 0.025);
    headMeshGroup.add(rim);

    const sclera = makeBox(eyeW, eyeSocketH, 0.06, eyeWhiteMat);
    sclera.position.set(side * 0.44, eyeY, faceZ - 0.06);
    headMeshGroup.add(sclera);

    const pupilSz = expression === 'smiling' ? 0.12 : 0.18;
    const pupil = makeBox(pupilSz, pupilSz, 0.04, pupilMat);
    pupil.position.set(side * 0.44, eyeY + (expression === 'sad' ? -0.02 : 0), faceZ - 0.095);
    headMeshGroup.add(pupil);

    // Expressive eyebrows
    const brow = makeBox(0.5, 0.12, 0.12, hairMat);
    let browRotZ = 0;
    let browY = eyeY + 0.28;
    if (expression === 'angry') {
      browRotZ = side * -0.38; // Slanted inward down!
      browY = eyeY + 0.22;
    } else if (expression === 'sad') {
      browRotZ = side * 0.36; // Droopy outer corners!
      browY = eyeY + 0.25;
    } else if (expression === 'happy') {
      browRotZ = side * 0.14;
      browY = eyeY + 0.34;
    } else if (expression === 'smiling') {
      browRotZ = side * 0.18;
      browY = eyeY + 0.36;
    }
    brow.position.set(side * 0.44, browY, faceZ - 0.09);
    brow.rotation.z = browRotZ;
    headMeshGroup.add(brow);
  }

  // Face/Eye target socket for sword blinding hits & Thunder Spear face blasts
  const faceSocket = new THREE.Object3D();
  faceSocket.position.set(0, eyeY, faceZ - 0.24);
  headGroup.add(faceSocket);

  // Bloody eye slash overlay (hidden while seeing, revealed when blinded by sword!)
  const bloodyEyeOverlay = new THREE.Group();
  bloodyEyeOverlay.visible = false;
  for (const side of [-1, 1]) {
    const gash = makeBox(eyeW + 0.16, eyeSocketH + 0.1, 0.045, fleshMat);
    gash.position.set(side * 0.44, eyeY, faceZ - 0.115);
    bloodyEyeOverlay.add(gash);
    const tear = makeBox(0.14, 0.48, 0.035, fleshMat);
    tear.position.set(side * 0.44, eyeY - 0.28, faceZ - 0.11);
    bloodyEyeOverlay.add(tear);
  }
  const slashStreak = makeBox(1.52, 0.085, 0.04, mouthDarkMat);
  slashStreak.position.set(0, eyeY, faceZ - 0.125);
  slashStreak.rotation.z = 0.09;
  bloodyEyeOverlay.add(slashStreak);
  headMeshGroup.add(bloodyEyeOverlay);

  // Articulated Lower Jaw & Non-Clipping Mouth Cavity (opens wide on dying/eating!)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, 0.56, faceZ - 0.01);
  headMeshGroup.add(jawGroup);

  const mouthSocket = new THREE.Object3D();
  mouthSocket.position.set(0, -0.04, -0.2);
  jawGroup.add(mouthSocket);

  const mouthW =
    expression === 'smiling' ? 1.56 : expression === 'happy' ? 1.32 : expression === 'angry' ? 1.12 : 0.86;
  const mouthH =
    expression === 'smiling' ? 0.36 : expression === 'happy' ? 0.34 : expression === 'angry' ? 0.32 : 0.22;

  // Dark mouth interior plate cleanly in front of skull front plane (faceZ - 0.03)
  const mouthBg = makeBox(mouthW, mouthH, 0.05, mouthDarkMat);
  mouthBg.position.set(0, -0.02, -0.03);
  jawGroup.add(mouthBg);

  // Upper teeth row sitting cleanly in front of mouth backing (faceZ - 0.065)
  const showTeeth = expression === 'smiling' || expression === 'happy' || expression === 'angry';
  if (showTeeth) {
    const toothCount = expression === 'smiling' ? 8 : 6;
    const tSpan = mouthW - 0.14;
    const tW = tSpan / toothCount - 0.02;
    for (let ti = 0; ti < toothCount; ti++) {
      const tx = -tSpan * 0.5 + (ti + 0.5) * (tSpan / toothCount);
      const uTooth = makeBox(tW, 0.1, 0.04, teethMat);
      uTooth.position.set(tx, mouthH * 0.26, -0.065);
      jawGroup.add(uTooth);
      const lTooth = makeBox(tW, 0.09, 0.04, teethMat);
      lTooth.position.set(tx, -mouthH * 0.28, -0.065);
      jawGroup.add(lTooth);
    }
    // Curved upward creepy cheek corners for smiling/happy!
    if (expression === 'smiling' || expression === 'happy') {
      for (const side of [-1, 1]) {
        const corner = makeBox(0.24, 0.22, 0.055, mouthDarkMat);
        corner.position.set(side * (mouthW * 0.5 + 0.04), 0.12, -0.035);
        corner.rotation.z = side * 0.55;
        jawGroup.add(corner);
        const cornerLip = makeBox(0.26, 0.07, 0.065, skinShadeMat);
        cornerLip.position.set(side * (mouthW * 0.5 + 0.04), 0.01, -0.048);
        cornerLip.rotation.z = side * 0.55;
        jawGroup.add(cornerLip);
      }
    }
  } else if (expression === 'sad') {
    for (const side of [-1, 1]) {
      const frown = makeBox(0.26, 0.1, 0.055, mouthDarkMat);
      frown.position.set(side * (mouthW * 0.48), -0.1, -0.035);
      frown.rotation.z = side * -0.45;
      jawGroup.add(frown);
    }
  }

  // Clean framing lips slightly proud of the teeth so mouth reads cleanly from any angle
  const upperLip = makeBox(mouthW + 0.08, 0.075, 0.09, skinShadeMat);
  upperLip.position.set(0, mouthH * 0.5 + 0.02, -0.055);
  jawGroup.add(upperLip);

  const lowerLip = makeBox(mouthW + 0.06, 0.075, 0.09, skinShadeMat);
  lowerLip.position.set(0, -mouthH * 0.5 - 0.04, -0.055);
  jawGroup.add(lowerLip);

  // ── Varied Hair Styles ──
  if (hairStyle !== 'bald') {
    const cap = makeBox(headW + 0.14, 0.46, headD + 0.14, hairMat);
    cap.position.set(0, headH + 0.08, 0.02);
    headMeshGroup.add(cap);

    const backLen =
      hairStyle === 'long'
        ? 1.95 * hairLength
        : hairStyle === 'messy'
          ? 1.25 * hairLength
          : hairStyle === 'bowl'
            ? 0.72 * hairLength
            : 0.9 * hairLength;
    const backHair = makeBox(headW + 0.18, backLen, 0.34, hairMat);
    backHair.position.set(0, headH - backLen * 0.5 + 0.2, headD * 0.5 + 0.06);
    headMeshGroup.add(backHair);

    if (hairStyle === 'long' || hairStyle === 'bowl' || hairStyle === 'messy') {
      const sideH = hairStyle === 'long' ? 1.85 * hairLength : 0.86 * hairLength;
      for (const side of [-1, 1]) {
        const sHair = makeBox(0.26, sideH, headD * 0.82, hairMat);
        sHair.position.set(side * (headW * 0.5 + 0.08), headH - sideH * 0.5 + 0.12, 0.12);
        headMeshGroup.add(sHair);
      }
    }
    if (hairStyle === 'spiky') {
      for (let sp = 0; sp < 7; sp++) {
        const ang = (sp / 7) * Math.PI * 2;
        const cone = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(0.28, 0.85 * hairLength, 5)),
          hairMat
        );
        cone.position.set(Math.cos(ang) * 0.56, headH + 0.42, Math.sin(ang) * 0.52);
        cone.rotation.z = -Math.cos(ang) * 0.55;
        cone.rotation.x = Math.sin(ang) * 0.55;
        headMeshGroup.add(cone);
      }
    } else if (hairStyle === 'messy') {
      for (let m = 0; m < 6; m++) {
        const clump = makeBox(0.36, 0.55 * hairLength, 0.32, hairMat);
        clump.position.set(-0.7 + m * 0.28, headH + 0.04, faceZ - 0.08);
        clump.rotation.z = (m % 2 === 0 ? 1 : -1) * 0.24;
        headMeshGroup.add(clump);
      }
    } else if (hairStyle === 'sidepart') {
      const sweep = makeBox(1.55, 0.36, 0.26, hairMat);
      sweep.position.set(0.18, headH - 0.06, faceZ - 0.06);
      sweep.rotation.z = -0.22;
      headMeshGroup.add(sweep);
    } else if (hairStyle === 'bowl') {
      const bangs = makeBox(headW + 0.12, 0.38, 0.22, hairMat);
      bangs.position.set(0, headH - 0.12, faceZ - 0.05);
      headMeshGroup.add(bangs);
    }
  }

  // ── Severable Limbs Construction ──
  const partMeshes = {} as Record<MindlessPartKey, THREE.Object3D[]>;
  const partStumps: Partial<Record<MindlessPartKey, THREE.Object3D>> = {};
  const partSockets = {} as Record<MindlessPartKey, THREE.Object3D>;
  for (const k of ALL_MINDLESS_PARTS) {
    partMeshes[k] = [];
  }

  const makeStump = (r: number) => {
    const s = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r * 0.85, r * 0.92, 0.24, 8)), fleshMat);
    s.visible = false;
    return s;
  };

  // Arms
  const makeArm = (side: -1 | 1) => {
    const upKey: MindlessPartKey = side === -1 ? 'leftUpperArm' : 'rightUpperArm';
    const loKey: MindlessPartKey = side === -1 ? 'leftLowerArm' : 'rightLowerArm';
    const haKey: MindlessPartKey = side === -1 ? 'leftHand' : 'rightHand';

    const shoulder = new THREE.Group();
    shoulder.position.set(side * (torsoW * 0.5 + 0.55 * armThick) * shoulderMul, 3.65, 0);
    torsoGroup.add(shoulder);

    const shoulderCap = makeBox(1.18 * armThick, 0.85 * armThick, 1.14 * armThick, skinMat);
    shoulderCap.position.set(0, -0.18, 0);
    shoulder.add(shoulderCap);
    partMeshes[upKey].push(shoulderCap);

    const upMesh = regHookMesh(makeBox(0.95 * armThick, 2.75, 0.95 * armThick, skinMat));
    upMesh.position.set(0, -1.3, 0);
    shoulder.add(upMesh);
    partMeshes[upKey].push(upMesh);

    const upBone = makeBox(0.34, 2.58, 0.34, boneMaterial);
    upBone.position.set(0, -1.3, 0);
    upBone.visible = false;
    shoulder.add(upBone);
    limbBones[upKey].push(upBone);

    const upStump = makeStump(0.46 * armThick);
    upStump.position.set(0, -0.05, 0);
    shoulder.add(upStump);
    partStumps[upKey] = upStump;

    const upSock = new THREE.Object3D();
    upSock.position.set(0, -1.3, 0);
    shoulder.add(upSock);
    partSockets[upKey] = upSock;

    const elbow = new THREE.Group();
    elbow.position.set(0, -2.65, 0);
    shoulder.add(elbow);

    const elbowJoint = makeBox(0.86 * armThick, 0.48, 0.86 * armThick, skinMat);
    elbowJoint.position.set(0, 0.05, 0.06);
    elbow.add(elbowJoint);
    partMeshes[loKey].push(elbowJoint);

    const loMesh = regHookMesh(makeBox(0.84 * armThick, 2.55, 0.84 * armThick, skinShadeMat));
    loMesh.position.set(0, -1.25, 0);
    elbow.add(loMesh);
    partMeshes[loKey].push(loMesh);

    const loBone = makeBox(0.28, 2.4, 0.28, boneMaterial);
    loBone.position.set(0, -1.25, 0);
    loBone.visible = false;
    elbow.add(loBone);
    limbBones[loKey].push(loBone);

    const loStump = makeStump(0.4 * armThick);
    loStump.position.set(0, -0.05, 0);
    elbow.add(loStump);
    partStumps[loKey] = loStump;

    const loSock = new THREE.Object3D();
    loSock.position.set(0, -1.25, 0);
    elbow.add(loSock);
    partSockets[loKey] = loSock;

    const handMesh = regHookMesh(makeBox(0.98 * armThick, 0.86, 0.68 * armThick, skinMat));
    handMesh.position.set(0, -2.86, 0);
    elbow.add(handMesh);
    partMeshes[haKey].push(handMesh);

    // 4 sculpted fingers + opposable thumb on each hand!
    for (let fi = 0; fi < 4; fi++) {
      const fx = (-0.34 + fi * 0.225) * armThick;
      const fLen = fi === 1 || fi === 2 ? 0.56 : 0.46;
      const finger = makeBox(0.18 * armThick, fLen, 0.22 * armThick, skinShadeMat);
      finger.position.set(fx, -3.45, -0.08 * armThick);
      elbow.add(finger);
      partMeshes[haKey].push(finger);
    }
    const thumb = makeBox(0.22 * armThick, 0.46, 0.24 * armThick, skinShadeMat);
    thumb.position.set(-side * 0.54 * armThick, -2.98, -0.22 * armThick);
    thumb.rotation.z = side * 0.55;
    elbow.add(thumb);
    partMeshes[haKey].push(thumb);

    const haBone = makeBox(0.56, 0.72, 0.24, boneMaterial);
    haBone.position.set(0, -2.92, 0);
    haBone.visible = false;
    elbow.add(haBone);
    limbBones[haKey].push(haBone);

    const haStump = makeStump(0.36 * armThick);
    haStump.position.set(0, -2.5, 0);
    elbow.add(haStump);
    partStumps[haKey] = haStump;

    const handSock = new THREE.Object3D();
    handSock.position.set(0, -3.05, -0.15);
    elbow.add(handSock);
    partSockets[haKey] = handSock;

    return { shoulder, elbow, handSock };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs
  const makeLeg = (side: -1 | 1) => {
    const upKey: MindlessPartKey = side === -1 ? 'leftUpperLeg' : 'rightUpperLeg';
    const loKey: MindlessPartKey = side === -1 ? 'leftLowerLeg' : 'rightLowerLeg';
    const ftKey: MindlessPartKey = side === -1 ? 'leftFoot' : 'rightFoot';

    const hip = new THREE.Group();
    hip.position.set(side * (hipW * 0.34), -0.35, 0);
    hipGroup.add(hip);

    const upMesh = regHookMesh(makeBox(1.18 * legThick, 3.45, 1.2 * legThick, skinMat));
    upMesh.position.set(0, -1.68, 0);
    hip.add(upMesh);
    partMeshes[upKey].push(upMesh);

    const upBone = makeBox(0.4, 3.25, 0.4, boneMaterial);
    upBone.position.set(0, -1.68, 0);
    upBone.visible = false;
    hip.add(upBone);
    limbBones[upKey].push(upBone);

    const upStump = makeStump(0.56 * legThick);
    upStump.position.set(0, -0.06, 0);
    hip.add(upStump);
    partStumps[upKey] = upStump;

    const upSock = new THREE.Object3D();
    upSock.position.set(0, -1.7, 0);
    hip.add(upSock);
    partSockets[upKey] = upSock;

    const knee = new THREE.Group();
    knee.position.set(0, -3.4, 0);
    hip.add(knee);

    const kneeCap = makeBox(1.04 * legThick, 0.62, 0.42, skinMat);
    kneeCap.position.set(0, 0.02, -0.44 * legThick);
    knee.add(kneeCap);
    partMeshes[loKey].push(kneeCap);

    const loMesh = regHookMesh(makeBox(1.0 * legThick, 3.05, 1.04 * legThick, skinShadeMat));
    loMesh.position.set(0, -1.52, 0);
    knee.add(loMesh);
    partMeshes[loKey].push(loMesh);

    const loBone = makeBox(0.32, 2.9, 0.32, boneMaterial);
    loBone.position.set(0, -1.52, 0);
    loBone.visible = false;
    knee.add(loBone);
    limbBones[loKey].push(loBone);

    const loStump = makeStump(0.48 * legThick);
    loStump.position.set(0, -0.05, 0);
    knee.add(loStump);
    partStumps[loKey] = loStump;

    const loSock = new THREE.Object3D();
    loSock.position.set(0, -1.5, 0);
    knee.add(loSock);
    partSockets[loKey] = loSock;

    const footMesh = regHookMesh(makeBox(1.08 * legThick, 0.56, 1.75, skinMat));
    footMesh.position.set(0, -3.22, -0.28);
    knee.add(footMesh);
    partMeshes[ftKey].push(footMesh);

    // Sculpted toes on each foot!
    for (let ti = 0; ti < 4; ti++) {
      const tx = (-0.36 + ti * 0.24) * legThick;
      const toe = makeBox(0.2 * legThick, 0.32, 0.38, skinShadeMat);
      toe.position.set(tx, -3.32, -1.25);
      knee.add(toe);
      partMeshes[ftKey].push(toe);
    }

    const ftBone = makeBox(0.58, 0.24, 1.35, boneMaterial);
    ftBone.position.set(0, -3.2, -0.28);
    ftBone.visible = false;
    knee.add(ftBone);
    limbBones[ftKey].push(ftBone);

    const ftStump = makeStump(0.42 * legThick);
    ftStump.position.set(0, -2.98, 0);
    knee.add(ftStump);
    partStumps[ftKey] = ftStump;

    const ftSock = new THREE.Object3D();
    ftSock.position.set(0, -3.22, -0.34);
    knee.add(ftSock);
    partSockets[ftKey] = ftSock;

    return { hip, knee };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Subtle flat telegraph warning ring (shown ONLY during grab/strike windup so player can clearly read & dodge!)
  const warnGeo = new THREE.RingGeometry(0.72, 1.0, 28);
  warnGeo.rotateX(-Math.PI / 2);
  geometries.push(warnGeo);
  const grabWarnMat = new THREE.MeshBasicMaterial({
    color: '#f59e0b',
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  materials.push(grabWarnMat);
  const grabWarnRing = new THREE.Mesh(warnGeo, grabWarnMat);
  grabWarnRing.position.set(0, 0.08, -7.8);
  grabWarnRing.visible = false;
  root.add(grabWarnRing);

  return {
    id,
    root,
    hipGroup,
    torsoGroup,
    headGroup,
    jawGroup,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    leftHandSocket: leftArm.handSock,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    rightHandSocket: rightArm.handSock,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    napeSocket,
    headSocket,
    faceSocket,
    mouthSocket,
    partMeshes,
    partStumps,
    partSockets,
    parts: makeInitialParts(),
    headMeshGroup,
    headBoneGroup,
    bloodyEyeOverlay,
    neckStump,
    hookMeshes,
    boneParts,
    limbBones,
    bodyMaterials,
    pupilMaterial: pupilMat,
    boneMaterial,
    decompInitialized: false,

    species,
    abnormalBehavior,
    heightMeters,
    scale,
    build,
    expression,
    hairStyle,
    // Logical detection distance (Abnormals notice you from further away!)
    detectRange: (isAbnormal ? 78 : 52) + heightMeters * 1.15,
    // Deliberately slow & heavy turning for Mindless; noticeably snappier for Abnormals
    turnSpeed: isAbnormal
      ? THREE.MathUtils.clamp(1.65 - (heightMeters - 10) * 0.018, 1.15, 1.95)
      : THREE.MathUtils.clamp(0.95 - (heightMeters - 10) * 0.018, 0.52, 0.92),
    walkSpeed: (() => {
      const base = THREE.MathUtils.clamp(8.5 + (heightMeters - 10) * 0.42, 8.5, 17.5);
      if (!isAbnormal) return base;
      if (abnormalBehavior === 'sprint') return base * 2.2;
      if (abnormalBehavior === 'quadruped') return base * 1.95;
      if (abnormalBehavior === 'selfHug') return base * 1.85;
      if (abnormalBehavior === 'flail') return base * 1.75;
      return base * 1.65; // jumper
    })(),
    crawlSpeed: (() => {
      const base = THREE.MathUtils.clamp(4.2 + (heightMeters - 10) * 0.16, 4.2, 7.6);
      return isAbnormal ? base * 1.55 : base;
    })(),

    pos: spawnPos.clone(),
    yaw: Math.random() * Math.PI * 2,
    vel: new THREE.Vector3(),
    aiState: 'idle',
    alerted: false,
    isCrawling: false,
    grabSide: 'right',
    grabMode: 'ground',
    grabLocalDir: new THREE.Vector3(0, 0, -1),
    grabTimer: 0,
    grabCooldown: isAbnormal ? 0.9 : 1.5,
    grabFxFired: false,
    grabTargetPos: new THREE.Vector3(),
    grabYawLocked: false,
    jumpCooldown: 1.5 + Math.random() * 1.5,
    jumpTimer: 0,
    jumpFxFired: false,
    selfJumpSafe: false,
    flailSeed: Math.random() * 100,
    bodyRollCur: 0,
    attackTimer: 0,
    attackCooldown: (isAbnormal ? 0.85 : 1.2) + Math.random() * 0.65,
    attackFxFired: false,
    biteArmSide: Math.random() > 0.5 ? 'right' : 'left',
    biteTickTimer: 0,
    biteDuration: 0,
    grabWarnRing,
    grabWarnMat,
    stunTimer: 0,
    blindTimer: 0,
    dyingTimer: 0,
    deadAge: 0,
    headExploded: false,
    walkPhase: Math.random() * Math.PI * 2,
    idleScanSeed: Math.random() * 100,
    hitFlashTimer: 0,
    steamTimer: 0,
    bodySteamTimer: Math.random() * 0.25,
    fallImpactFired: false,
    peakY: spawnPos.y,
    isFalling: spawnPos.y > 0.5,
    headYaw: 0,
    headPitch: 0,
    torsoPitch: 0,
    hipYCur: 7.2,
    hipRotXCur: 0,
    jawOpenCur: 0,

    geometries,
    materials,
  };
}

export function syncMindlessPartVisuals(t: MindlessTitanInstance) {
  const show = (k: MindlessPartKey, vis: boolean) => {
    for (const m of t.partMeshes[k]) m.visible = vis;
  };
  const setStump = (k: MindlessPartKey, vis: boolean) => {
    const s = t.partStumps[k];
    if (s) s.visible = vis;
  };

  // Left arm hierarchy
  const lUp = t.parts.leftUpperArm.state === 'ok';
  const lLo = lUp && t.parts.leftLowerArm.state === 'ok';
  const lHa = lLo && t.parts.leftHand.state === 'ok';
  show('leftUpperArm', lUp);
  show('leftLowerArm', lLo);
  show('leftHand', lHa);
  setStump('leftUpperArm', !lUp);
  setStump('leftLowerArm', lUp && !lLo);
  setStump('leftHand', lLo && !lHa);

  // Right arm hierarchy
  const rUp = t.parts.rightUpperArm.state === 'ok';
  const rLo = rUp && t.parts.rightLowerArm.state === 'ok';
  const rHa = rLo && t.parts.rightHand.state === 'ok';
  show('rightUpperArm', rUp);
  show('rightLowerArm', rLo);
  show('rightHand', rHa);
  setStump('rightUpperArm', !rUp);
  setStump('rightLowerArm', rUp && !rLo);
  setStump('rightHand', rLo && !rHa);

  // Left leg hierarchy
  const llUp = t.parts.leftUpperLeg.state === 'ok';
  const llLo = llUp && t.parts.leftLowerLeg.state === 'ok';
  const llFt = llLo && t.parts.leftFoot.state === 'ok';
  show('leftUpperLeg', llUp);
  show('leftLowerLeg', llLo);
  show('leftFoot', llFt);
  setStump('leftUpperLeg', !llUp);
  setStump('leftLowerLeg', llUp && !llLo);
  setStump('leftFoot', llLo && !llFt);

  // Right leg hierarchy
  const rlUp = t.parts.rightUpperLeg.state === 'ok';
  const rlLo = rlUp && t.parts.rightLowerLeg.state === 'ok';
  const rlFt = rlLo && t.parts.rightFoot.state === 'ok';
  show('rightUpperLeg', rlUp);
  show('rightLowerLeg', rlLo);
  show('rightFoot', rlFt);
  setStump('rightUpperLeg', !rlUp);
  setStump('rightLowerLeg', rlUp && !rlLo);
  setStump('rightFoot', rlLo && !rlFt);

  t.headMeshGroup.visible = !t.headExploded && !(t.decompInitialized && t.deadAge > 8.2);
  t.neckStump.visible = t.headExploded && !(t.decompInitialized && t.deadAge > 8.2);
  if (t.decompInitialized) {
    t.headBoneGroup.visible = !t.headExploded;
    const setBone = (k: MindlessPartKey, vis: boolean) => {
      for (const b of t.limbBones[k]) b.visible = vis;
    };
    setBone('leftUpperArm', lUp);
    setBone('leftLowerArm', lLo);
    setBone('leftHand', lHa);
    setBone('rightUpperArm', rUp);
    setBone('rightLowerArm', rLo);
    setBone('rightHand', rHa);
    setBone('leftUpperLeg', llUp);
    setBone('leftLowerLeg', llLo);
    setBone('leftFoot', llFt);
    setBone('rightUpperLeg', rlUp);
    setBone('rightLowerLeg', rlLo);
    setBone('rightFoot', rlFt);
  }
}

const _boneFreshColor = new THREE.Color('#ded5bf');
const _boneAshColor = new THREE.Color('#4f4a44');
const _fleshEmberColor = new THREE.Color('#991b1b');
const _fleshDarkEmber = new THREE.Color('#1a0808');

/**
 * Authentic Attack-on-Titan decomposition:
 * - Stage 1 (fleshEvap 0..1): Flesh turns ember-red & evaporates to 0% opacity, revealing full-scale white skeleton!
 * - Stage 2 (boneDecay 0..1): Full-scale skeleton chars to ash & fades smoothly away into steam (NO shrinking!).
 */
export function applyMindlessDecompVisuals(
  t: MindlessTitanInstance,
  fleshEvap: number,
  boneDecay: number
) {
  if (!t.decompInitialized) {
    t.decompInitialized = true;
    for (const m of t.bodyMaterials) {
      m.transparent = true;
      m.depthWrite = false;
      m.needsUpdate = true;
    }
    t.pupilMaterial.transparent = true;
    t.pupilMaterial.depthWrite = false;
    t.pupilMaterial.needsUpdate = true;
    for (const b of t.boneParts) b.visible = true;
    syncMindlessPartVisuals(t);
  }

  const fleshOpacity = THREE.MathUtils.clamp(1 - fleshEvap, 0, 1);
  const emberHeat = Math.sin(Math.min(1, fleshEvap) * Math.PI);
  for (const m of t.bodyMaterials) {
    m.opacity = fleshOpacity;
    m.emissive.copy(_fleshDarkEmber).lerp(_fleshEmberColor, emberHeat);
    m.emissiveIntensity = 0.05 + emberHeat * 0.65;
  }
  t.pupilMaterial.opacity = fleshOpacity;

  // Hide outer skin meshes cleanly once evaporated so skeleton shines clearly
  const showSkin = fleshOpacity > 0.03;
  if (!showSkin) {
    t.headMeshGroup.visible = false;
    t.bloodyEyeOverlay.visible = false;
    t.neckStump.visible = false;
    for (const k of ALL_MINDLESS_PARTS) {
      for (const m of t.partMeshes[k]) m.visible = false;
      const st = t.partStumps[k];
      if (st) st.visible = false;
    }
    // Also hide non-severable torso/pelvis/neck skin meshes
    for (const hm of t.hookMeshes) hm.visible = false;
  }

  // Stage 2: Skeleton chars from ivory bone -> ash grey and dissolves smoothly
  t.boneMaterial.color.copy(_boneFreshColor).lerp(_boneAshColor, boneDecay);
  t.boneMaterial.opacity = THREE.MathUtils.clamp(1 - boneDecay, 0, 1);
  t.boneMaterial.depthWrite = boneDecay < 0.08;
  t.boneMaterial.emissiveIntensity = 0.05 + (1 - boneDecay) * emberHeat * 0.25;
}

export function disposeMindlessTitan(t: MindlessTitanInstance) {
  for (const g of t.geometries) g.dispose();
  for (const m of t.materials) m.dispose();
}
