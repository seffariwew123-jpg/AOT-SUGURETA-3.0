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
  | 'bellyRecover'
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
  screamLureTimer?: number;
  screamLurePos?: THREE.Vector3;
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
  fallOnBack?: boolean;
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

  // Cleanup (only resources uniquely owned by this instance!)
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

// ── Shared GPU Resources (cuts 100-titan material count from ~1,000 down to ~3!) ──
let _sharedFleshMat: THREE.MeshStandardMaterial | null = null;
let _sharedBoneMat: THREE.MeshStandardMaterial | null = null;
let _sharedStumpMat: THREE.MeshStandardMaterial | null = null;
let _sharedPupilMat: THREE.MeshBasicMaterial | null = null;
let _sharedWarnRingGeo: THREE.RingGeometry | null = null;
let _sharedStumpGeo: THREE.CylinderGeometry | null = null;
let _sharedNeckStumpGeo: THREE.CylinderGeometry | null = null;
let _unitBoxTemplate: THREE.BufferGeometry | null = null;
let _unitSphereTemplate: THREE.BufferGeometry | null = null;
let _unitConeTemplate: THREE.BufferGeometry | null = null;

function getSharedFleshMat(): THREE.MeshStandardMaterial {
  if (!_sharedFleshMat) {
    _sharedFleshMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.02,
    });
  }
  return _sharedFleshMat;
}

function getSharedBoneMat(): THREE.MeshStandardMaterial {
  if (!_sharedBoneMat) {
    _sharedBoneMat = new THREE.MeshStandardMaterial({
      color: '#ded5bf',
      vertexColors: true,
      emissive: '#1c1917',
      emissiveIntensity: 0.05,
      roughness: 0.86,
      metalness: 0.02,
    });
  }
  return _sharedBoneMat;
}

function getSharedStumpMat(): THREE.MeshStandardMaterial {
  if (!_sharedStumpMat) {
    _sharedStumpMat = new THREE.MeshStandardMaterial({
      color: '#7c1a1a',
      roughness: 0.72,
      metalness: 0.05,
    });
  }
  return _sharedStumpMat;
}

function getSharedPupilMat(): THREE.MeshBasicMaterial {
  if (!_sharedPupilMat) {
    _sharedPupilMat = new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true });
  }
  return _sharedPupilMat;
}

function getSharedWarnRingGeo(): THREE.RingGeometry {
  if (!_sharedWarnRingGeo) {
    _sharedWarnRingGeo = new THREE.RingGeometry(0.72, 1.0, 28);
    _sharedWarnRingGeo.rotateX(-Math.PI / 2);
  }
  return _sharedWarnRingGeo;
}

function getSharedStumpGeo(): THREE.CylinderGeometry {
  if (!_sharedStumpGeo) {
    _sharedStumpGeo = new THREE.CylinderGeometry(0.85, 0.92, 0.24, 8);
  }
  return _sharedStumpGeo;
}

function getSharedNeckStumpGeo(): THREE.CylinderGeometry {
  if (!_sharedNeckStumpGeo) {
    _sharedNeckStumpGeo = new THREE.CylinderGeometry(0.45, 0.52, 0.35, 8);
  }
  return _sharedNeckStumpGeo;
}

function getUnitBoxTemplate(): THREE.BufferGeometry {
  if (!_unitBoxTemplate) {
    const g = new THREE.BoxGeometry(1, 1, 1);
    _unitBoxTemplate = g.index ? g.toNonIndexed() : g;
    if (_unitBoxTemplate !== g) g.dispose();
  }
  return _unitBoxTemplate;
}

function getUnitSphereTemplate(): THREE.BufferGeometry {
  if (!_unitSphereTemplate) {
    const g = new THREE.SphereGeometry(1, 10, 8);
    _unitSphereTemplate = g.index ? g.toNonIndexed() : g;
    if (_unitSphereTemplate !== g) g.dispose();
  }
  return _unitSphereTemplate;
}

function getUnitConeTemplate(): THREE.BufferGeometry {
  if (!_unitConeTemplate) {
    const g = new THREE.ConeGeometry(1, 1, 5);
    _unitConeTemplate = g.index ? g.toNonIndexed() : g;
    if (_unitConeTemplate !== g) g.dispose();
  }
  return _unitConeTemplate;
}

// ── Fast Vertex-Colored Static Geometry Batcher ──
// Combines all boxes/spheres/cones belonging to ONE rigid joint group into a SINGLE draw call
// with 100% identical triangles, normals, positions, and linear vertex colors!
interface BatchEntry {
  template: THREE.BufferGeometry;
  color: THREE.Color;
  px: number;
  py: number;
  pz: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
}

const _tmpMat4 = new THREE.Matrix4();
const _tmpNormMat = new THREE.Matrix3();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpPos = new THREE.Vector3();
const _tmpScale = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();

class GeometryBatcher {
  private entries: BatchEntry[] = [];
  private totalVerts = 0;

  addBox(
    w: number,
    h: number,
    d: number,
    color: THREE.Color,
    px = 0,
    py = 0,
    pz = 0,
    rx = 0,
    ry = 0,
    rz = 0
  ) {
    const tmpl = getUnitBoxTemplate();
    this.entries.push({ template: tmpl, color, px, py, pz, rx, ry, rz, sx: w, sy: h, sz: d });
    this.totalVerts += tmpl.attributes.position.count;
  }

  addSphere(
    rxScale: number,
    ryScale: number,
    rzScale: number,
    color: THREE.Color,
    px = 0,
    py = 0,
    pz = 0
  ) {
    const tmpl = getUnitSphereTemplate();
    this.entries.push({
      template: tmpl,
      color,
      px,
      py,
      pz,
      rx: 0,
      ry: 0,
      rz: 0,
      sx: rxScale,
      sy: ryScale,
      sz: rzScale,
    });
    this.totalVerts += tmpl.attributes.position.count;
  }

  addCone(
    radius: number,
    height: number,
    color: THREE.Color,
    px = 0,
    py = 0,
    pz = 0,
    rx = 0,
    ry = 0,
    rz = 0
  ) {
    const tmpl = getUnitConeTemplate();
    this.entries.push({
      template: tmpl,
      color,
      px,
      py,
      pz,
      rx,
      ry,
      rz,
      sx: radius,
      sy: height,
      sz: radius,
    });
    this.totalVerts += tmpl.attributes.position.count;
  }

  build(): THREE.BufferGeometry {
    const positions = new Float32Array(this.totalVerts * 3);
    const normals = new Float32Array(this.totalVerts * 3);
    const colors = new Float32Array(this.totalVerts * 3);

    let offset = 0;
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      _tmpPos.set(e.px, e.py, e.pz);
      _tmpEuler.set(e.rx, e.ry, e.rz);
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.set(e.sx, e.sy, e.sz);
      _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
      _tmpNormMat.getNormalMatrix(_tmpMat4);

      const posAttr = e.template.attributes.position;
      const normAttr = e.template.attributes.normal;
      const vCount = posAttr.count;
      const cr = e.color.r;
      const cg = e.color.g;
      const cb = e.color.b;

      for (let v = 0; v < vCount; v++) {
        _tmpVec.set(posAttr.getX(v), posAttr.getY(v), posAttr.getZ(v)).applyMatrix4(_tmpMat4);
        positions[offset] = _tmpVec.x;
        positions[offset + 1] = _tmpVec.y;
        positions[offset + 2] = _tmpVec.z;

        _tmpVec.set(normAttr.getX(v), normAttr.getY(v), normAttr.getZ(v)).applyMatrix3(_tmpNormMat).normalize();
        normals[offset] = _tmpVec.x;
        normals[offset + 1] = _tmpVec.y;
        normals[offset + 2] = _tmpVec.z;

        colors[offset] = cr;
        colors[offset + 1] = cg;
        colors[offset + 2] = cb;
        offset += 3;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeBoundingSphere();
    return geo;
  }
}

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
  return (
    isMindlessLegFullyLost(t, 'left') ||
    isMindlessLegFullyLost(t, 'right') ||
    (isMindlessLegSevered(t, 'left') && isMindlessLegSevered(t, 'right'))
  );
}

/**
 * Builds a complete, composite, procedural Mindless Titan with normal skin (no exposed muscle!),
 * varied height (10–30m), varied body build, distinct non-clipping facial expression, and random hair.
 *
 * Performance architecture: all static geometry inside each articulated joint group is merged into
 * a single vertex-colored BufferGeometry using shared materials — reducing ~85 draw calls per Titan
 * down to ~18 draw calls with 100% identical visuals, shapes, colors, and hitbox precision!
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

  // Exact linear colors baked into vertex colors
  const skinCol = isAbnormal
    ? new THREE.Color(skinColor).lerp(new THREE.Color('#c79f8b'), 0.25)
    : new THREE.Color(skinColor);
  const skinShadeCol = skinCol.clone().multiplyScalar(0.84);
  const fleshCol = new THREE.Color('#7c1a1a');
  const mouthDarkCol = new THREE.Color('#2d0c0e');
  const teethCol = new THREE.Color('#ede7d6');
  const eyeWhiteCol = new THREE.Color(isAbnormal ? '#f8f2e4' : '#f1eee6');
  const pupilCol = new THREE.Color(isAbnormal ? '#7f1d1d' : '#141312');
  const hairCol = new THREE.Color(hairColor);
  const boneCol = new THREE.Color('#ffffff'); // Multiplied by boneMaterial.color (#ded5bf -> #4f4a44)!
  const eyeSockCol = new THREE.Color('#1c1917');

  // Shared materials across all living Titans (cloned lazily only when decomposing on death!)
  const fleshMat = getSharedFleshMat();
  const boneMaterial = getSharedBoneMat();
  const stumpMat = getSharedStumpMat();
  const pupilMat = getSharedPupilMat();
  const bodyMaterials: THREE.MeshStandardMaterial[] = [fleshMat];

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

  const makeMergedMesh = (batch: GeometryBatcher, mat: THREE.Material) => {
    const geo = trackGeo(batch.build());
    const mesh = new THREE.Mesh(geo, mat);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  };

  const root = new THREE.Group();
  root.scale.setScalar(scale);
  root.position.copy(spawnPos);

  const hipGroup = new THREE.Group();
  hipGroup.position.set(0, 7.2, 0);
  root.add(hipGroup);

  // ── Pelvis / Lower Torso (1 merged mesh + 1 bone mesh) ──
  const pelvisBatch = new GeometryBatcher();
  pelvisBatch.addBox(hipW, 1.55, torsoD * 0.94, skinShadeCol, 0, 0.25, 0);
  const pelvis = regHookMesh(makeMergedMesh(pelvisBatch, fleshMat));
  hipGroup.add(pelvis);

  const pelvisBoneBatch = new GeometryBatcher();
  pelvisBoneBatch.addBox(hipW * 0.86, 0.85, torsoD * 0.62, boneCol, 0, 0.25, 0);
  const pelvisBone = regBone(makeMergedMesh(pelvisBoneBatch, boneMaterial));
  hipGroup.add(pelvisBone);

  // ── Torso (ALL ~20 chest/ab/clavicle/scapula/belly/rib/neck/nape boxes -> 1 SINGLE draw call!) ──
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.95, 0);
  hipGroup.add(torsoGroup);

  const torsoBatch = new GeometryBatcher();
  torsoBatch.addBox(torsoW, 4.15, torsoD, skinCol, 0, 2.1, 0);

  const abCount = build === 'veryThin' ? 0 : build === 'veryFat' ? 0 : 3;
  if (abCount > 0 && build !== 'fat') {
    for (let ai = 0; ai < abCount; ai++) {
      const abW = torsoW * (build === 'muscular' ? 0.34 : 0.28);
      for (const s of [-1, 1]) {
        torsoBatch.addBox(abW, 0.44, 0.16, skinShadeCol, s * (abW * 0.62), 0.72 + ai * 0.56, -torsoD * 0.5 - 0.04);
      }
    }
  }
  for (const s of [-1, 1]) {
    torsoBatch.addBox(torsoW * 0.38, 0.16, 0.18, skinShadeCol, s * torsoW * 0.24, 3.86, -torsoD * 0.5 - 0.05, 0, 0, s * 0.08);
    torsoBatch.addBox(torsoW * 0.34, 1.35, 0.22, skinShadeCol, s * torsoW * 0.24, 2.95, torsoD * 0.5 + 0.04);
  }
  torsoBatch.addBox(0.28, 3.2, 0.12, skinShadeCol, 0, 2.1, torsoD * 0.5 + 0.02);

  if (build === 'muscular') {
    torsoBatch.addBox(torsoW * 0.43, 1.38, 0.44, skinCol, -torsoW * 0.22, 3.05, -torsoD * 0.5 - 0.12);
    torsoBatch.addBox(torsoW * 0.43, 1.38, 0.44, skinCol, torsoW * 0.22, 3.05, -torsoD * 0.5 - 0.12);
    torsoBatch.addBox(torsoW * 1.18, 0.88, torsoD * 0.86, skinShadeCol, 0, 4.08, 0);
  } else if (bellyScale > 0) {
    torsoBatch.addBox(
      torsoW * (0.94 + bellyScale * 0.14),
      2.55,
      torsoD * (0.72 + bellyScale * 0.35),
      skinCol,
      0,
      1.35,
      -torsoD * 0.4 - bellyScale * 0.24
    );
    if (build === 'veryFat') {
      const r = torsoW * 0.54;
      torsoBatch.addSphere(r * 1.05, r * 0.82, r * 0.88, skinCol, 0, 1.15, -torsoD * 0.55);
    }
  } else if (build === 'veryThin') {
    for (let r = 0; r < 4; r++) {
      torsoBatch.addBox(torsoW * 0.94, 0.14, torsoD + 0.16, skinShadeCol, 0, 2.05 + r * 0.44, -0.04);
    }
  } else {
    for (const s of [-1, 1]) {
      torsoBatch.addBox(torsoW * 0.38, 1.05, 0.22, skinCol, s * torsoW * 0.22, 3.02, -torsoD * 0.5 - 0.06);
    }
  }

  // Neck, tendons & nape strip
  torsoBatch.addBox(0.95 * (build === 'veryThin' ? 0.78 : 1.0), 1.05, 0.95, skinShadeCol, 0, 4.45, 0.04);
  for (const s of [-1, 1]) {
    torsoBatch.addBox(0.18, 0.96, 0.2, skinCol, s * 0.34, 4.38, -0.36, 0, 0, s * 0.16);
  }
  torsoBatch.addBox(0.76, 1.18, 0.24, skinShadeCol, 0, 4.25, torsoD * 0.5 + 0.08);

  const torsoMesh = regHookMesh(makeMergedMesh(torsoBatch, fleshMat));
  torsoGroup.add(torsoMesh);

  // Internal Torso Skeleton (all 8 bones merged into 1 draw call!)
  const torsoBoneBatch = new GeometryBatcher();
  torsoBoneBatch.addBox(0.54, 4.8, 0.54, boneCol, 0, 2.15, torsoD * 0.24);
  torsoBoneBatch.addBox(0.52, 2.15, 0.26, boneCol, 0, 2.65, -torsoD * 0.24);
  for (let ri = 0; ri < 5; ri++) {
    const ry = 1.4 + ri * 0.54;
    const rw = torsoW * (ri === 0 || ri === 4 ? 0.68 : 0.78);
    torsoBoneBatch.addBox(rw, 0.2, torsoD * 0.58, boneCol, 0, ry, 0);
  }
  torsoBoneBatch.addBox(torsoW * 0.94 * shoulderMul, 0.26, 0.28, boneCol, 0, 3.72, -0.04);
  const torsoBones = regBone(makeMergedMesh(torsoBoneBatch, boneMaterial));
  torsoGroup.add(torsoBones);

  const napeSocket = new THREE.Object3D();
  napeSocket.position.set(0, 4.3, torsoD * 0.5 + 0.28);
  torsoGroup.add(napeSocket);

  // Neck stump revealed when Attack Titan punches head off
  const neckStump = new THREE.Mesh(getSharedNeckStumpGeo(), stumpMat);
  neckStump.position.set(0, 4.78, 0.04);
  neckStump.matrixAutoUpdate = false;
  neckStump.updateMatrix();
  neckStump.visible = false;
  torsoGroup.add(neckStump);

  // ── Head Group (faces -Z!): ALL ~26–30 skull/ears/nose/eyes/brows/hair meshes -> 1 SINGLE draw call! ──
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 4.95, -0.06);
  headGroup.scale.setScalar(headScale);
  torsoGroup.add(headGroup);

  const headSocket = new THREE.Object3D();
  headSocket.position.set(0, 1.15, 0);
  headGroup.add(headSocket);

  const headMeshGroup = new THREE.Group();
  headGroup.add(headMeshGroup);

  const headW = 1.92;
  const headH = 2.08;
  const headD = 1.88;
  const faceZ = -headD * 0.5;

  // Internal skull & jawbone group (1 merged mesh!)
  const headBoneGroup = new THREE.Group();
  headBoneGroup.visible = false;
  headGroup.add(headBoneGroup);

  const headBoneBatch = new GeometryBatcher();
  headBoneBatch.addBox(headW * 0.82, headH * 0.68, headD * 0.82, boneCol, 0, headH * 0.6, 0.06);
  headBoneBatch.addBox(headW * 0.62, headH * 0.26, headD * 0.62, boneCol, 0, headH * 0.2, -0.08);
  for (const s of [-1, 1]) {
    headBoneBatch.addBox(0.34, 0.3, 0.14, eyeSockCol, s * 0.36, headH * 0.58, -headD * 0.4);
  }
  headBoneGroup.add(makeMergedMesh(headBoneBatch, boneMaterial));

  const headBatch = new GeometryBatcher();
  headBatch.addBox(headW, headH, headD, skinCol, 0, headH * 0.5, 0);
  // Ears
  headBatch.addBox(0.2, 0.56, 0.36, skinShadeCol, -headW * 0.5 - 0.09, 1.08, 0.08);
  headBatch.addBox(0.2, 0.56, 0.36, skinShadeCol, headW * 0.5 + 0.09, 1.08, 0.08);
  // Brow ridge, cheekbones, chin, nose
  headBatch.addBox(headW * 0.92, 0.2, 0.16, skinCol, 0, 1.56, faceZ - 0.06);
  for (const s of [-1, 1]) {
    headBatch.addBox(0.46, 0.34, 0.12, skinCol, s * 0.62, 0.96, faceZ - 0.045);
  }
  headBatch.addBox(headW * 0.62, 0.24, 0.18, skinShadeCol, 0, 0.18, faceZ - 0.05);
  headBatch.addBox(0.24, 0.38, 0.18, skinShadeCol, 0, 1.12, faceZ - 0.08);
  headBatch.addBox(0.32, 0.24, 0.28, skinShadeCol, 0, 0.92, faceZ - 0.13);

  // Eyes (strictly layered outside faceZ!)
  const eyeSocketH =
    expression === 'angry'
      ? 0.26
      : expression === 'smiling'
        ? 0.38
        : expression === 'sad'
          ? 0.26
          : expression === 'happy'
            ? 0.28
            : 0.3;
  const eyeW = expression === 'smiling' ? 0.44 : 0.38;
  const eyeY = 1.34;
  const pupilSz = expression === 'smiling' ? 0.12 : 0.18;
  const pupilBatch = new GeometryBatcher();

  for (const side of [-1, 1]) {
    headBatch.addBox(eyeW + 0.08, eyeSocketH + 0.08, 0.05, skinShadeCol, side * 0.44, eyeY, faceZ - 0.025);
    headBatch.addBox(eyeW, eyeSocketH, 0.06, eyeWhiteCol, side * 0.44, eyeY, faceZ - 0.06);
    pupilBatch.addBox(
      pupilSz,
      pupilSz,
      0.04,
      pupilCol,
      side * 0.44,
      eyeY + (expression === 'sad' ? -0.02 : 0),
      faceZ - 0.095
    );

    let browRotZ = 0;
    let browY = eyeY + 0.28;
    if (expression === 'angry') {
      browRotZ = side * -0.38;
      browY = eyeY + 0.22;
    } else if (expression === 'sad') {
      browRotZ = side * 0.36;
      browY = eyeY + 0.25;
    } else if (expression === 'happy') {
      browRotZ = side * 0.14;
      browY = eyeY + 0.34;
    } else if (expression === 'smiling') {
      browRotZ = side * 0.18;
      browY = eyeY + 0.36;
    }
    headBatch.addBox(0.5, 0.12, 0.12, hairCol, side * 0.44, browY, faceZ - 0.09, 0, 0, browRotZ);
  }

  // Hair styles (baked directly into headBatch!)
  if (hairStyle !== 'bald') {
    headBatch.addBox(headW + 0.14, 0.46, headD + 0.14, hairCol, 0, headH + 0.08, 0.02);

    const backLen =
      hairStyle === 'long'
        ? 1.95 * hairLength
        : hairStyle === 'messy'
          ? 1.25 * hairLength
          : hairStyle === 'bowl'
            ? 0.72 * hairLength
            : 0.9 * hairLength;
    headBatch.addBox(headW + 0.18, backLen, 0.34, hairCol, 0, headH - backLen * 0.5 + 0.2, headD * 0.5 + 0.06);

    if (hairStyle === 'long' || hairStyle === 'bowl' || hairStyle === 'messy') {
      const sideH = hairStyle === 'long' ? 1.85 * hairLength : 0.86 * hairLength;
      for (const side of [-1, 1]) {
        headBatch.addBox(0.26, sideH, headD * 0.82, hairCol, side * (headW * 0.5 + 0.08), headH - sideH * 0.5 + 0.12, 0.12);
      }
    }
    if (hairStyle === 'spiky') {
      for (let sp = 0; sp < 7; sp++) {
        const ang = (sp / 7) * Math.PI * 2;
        headBatch.addCone(
          0.28,
          0.85 * hairLength,
          hairCol,
          Math.cos(ang) * 0.56,
          headH + 0.42,
          Math.sin(ang) * 0.52,
          Math.sin(ang) * 0.55,
          0,
          -Math.cos(ang) * 0.55
        );
      }
    } else if (hairStyle === 'messy') {
      for (let m = 0; m < 6; m++) {
        headBatch.addBox(0.36, 0.55 * hairLength, 0.32, hairCol, -0.7 + m * 0.28, headH + 0.04, faceZ - 0.08, 0, 0, (m % 2 === 0 ? 1 : -1) * 0.24);
      }
    } else if (hairStyle === 'sidepart') {
      headBatch.addBox(1.55, 0.36, 0.26, hairCol, 0.18, headH - 0.06, faceZ - 0.06, 0, 0, -0.22);
    } else if (hairStyle === 'bowl') {
      headBatch.addBox(headW + 0.12, 0.38, 0.22, hairCol, 0, headH - 0.12, faceZ - 0.05);
    }
  }

  const headMesh = regHookMesh(makeMergedMesh(headBatch, fleshMat));
  headMeshGroup.add(headMesh);
  headMeshGroup.add(makeMergedMesh(pupilBatch, pupilMat));

  const faceSocket = new THREE.Object3D();
  faceSocket.position.set(0, eyeY, faceZ - 0.24);
  headGroup.add(faceSocket);

  // Bloody eye slash overlay (1 merged mesh!)
  const bloodyEyeOverlay = new THREE.Group();
  bloodyEyeOverlay.visible = false;
  const eyeSlashBatch = new GeometryBatcher();
  for (const side of [-1, 1]) {
    eyeSlashBatch.addBox(eyeW + 0.16, eyeSocketH + 0.1, 0.045, fleshCol, side * 0.44, eyeY, faceZ - 0.115);
    eyeSlashBatch.addBox(0.14, 0.48, 0.035, fleshCol, side * 0.44, eyeY - 0.28, faceZ - 0.11);
  }
  eyeSlashBatch.addBox(1.52, 0.085, 0.04, mouthDarkCol, 0, eyeY, faceZ - 0.125, 0, 0, 0.09);
  bloodyEyeOverlay.add(makeMergedMesh(eyeSlashBatch, fleshMat));
  headMeshGroup.add(bloodyEyeOverlay);

  // ── Articulated Lower Jaw & Mouth (ALL ~16–20 teeth/lips/corners -> 1 SINGLE draw call!) ──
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

  const jawBatch = new GeometryBatcher();
  jawBatch.addBox(mouthW, mouthH, 0.05, mouthDarkCol, 0, -0.02, -0.03);
  const showTeeth = expression === 'smiling' || expression === 'happy' || expression === 'angry';
  if (showTeeth) {
    const toothCount = expression === 'smiling' ? 8 : 6;
    const tSpan = mouthW - 0.14;
    const tW = tSpan / toothCount - 0.02;
    for (let ti = 0; ti < toothCount; ti++) {
      const tx = -tSpan * 0.5 + (ti + 0.5) * (tSpan / toothCount);
      jawBatch.addBox(tW, 0.1, 0.04, teethCol, tx, mouthH * 0.26, -0.065);
      jawBatch.addBox(tW, 0.09, 0.04, teethCol, tx, -mouthH * 0.28, -0.065);
    }
    if (expression === 'smiling' || expression === 'happy') {
      for (const side of [-1, 1]) {
        jawBatch.addBox(0.24, 0.22, 0.055, mouthDarkCol, side * (mouthW * 0.5 + 0.04), 0.12, -0.035, 0, 0, side * 0.55);
        jawBatch.addBox(0.26, 0.07, 0.065, skinShadeCol, side * (mouthW * 0.5 + 0.04), 0.01, -0.048, 0, 0, side * 0.55);
      }
    }
  } else if (expression === 'sad') {
    for (const side of [-1, 1]) {
      jawBatch.addBox(0.26, 0.1, 0.055, mouthDarkCol, side * (mouthW * 0.48), -0.1, -0.035, 0, 0, side * -0.45);
    }
  }
  jawBatch.addBox(mouthW + 0.08, 0.075, 0.09, skinShadeCol, 0, mouthH * 0.5 + 0.02, -0.055);
  jawBatch.addBox(mouthW + 0.06, 0.075, 0.09, skinShadeCol, 0, -mouthH * 0.5 - 0.04, -0.055);
  jawGroup.add(makeMergedMesh(jawBatch, fleshMat));

  // ── Severable Limbs Construction (each severable part merged into 1 single draw call!) ──
  const partMeshes = {} as Record<MindlessPartKey, THREE.Object3D[]>;
  const partStumps: Partial<Record<MindlessPartKey, THREE.Object3D>> = {};
  const partSockets = {} as Record<MindlessPartKey, THREE.Object3D>;
  for (const k of ALL_MINDLESS_PARTS) partMeshes[k] = [];

  const stumpGeo = getSharedStumpGeo();
  const makeStump = (r: number) => {
    const s = new THREE.Mesh(stumpGeo, stumpMat);
    s.scale.set(r, 1, r);
    s.visible = false;
    s.matrixAutoUpdate = false;
    return s;
  };

  const makeArm = (side: -1 | 1) => {
    const upKey: MindlessPartKey = side === -1 ? 'leftUpperArm' : 'rightUpperArm';
    const loKey: MindlessPartKey = side === -1 ? 'leftLowerArm' : 'rightLowerArm';
    const haKey: MindlessPartKey = side === -1 ? 'leftHand' : 'rightHand';

    const shoulder = new THREE.Group();
    shoulder.position.set(side * (torsoW * 0.5 + 0.55 * armThick) * shoulderMul, 3.65, 0);
    torsoGroup.add(shoulder);

    // Upper Arm (shoulder cap + upper arm -> 1 draw call!)
    const upBatch = new GeometryBatcher();
    upBatch.addBox(1.18 * armThick, 0.85 * armThick, 1.14 * armThick, skinCol, 0, -0.18, 0);
    upBatch.addBox(0.95 * armThick, 2.75, 0.95 * armThick, skinCol, 0, -1.3, 0);
    const upMesh = regHookMesh(makeMergedMesh(upBatch, fleshMat));
    shoulder.add(upMesh);
    partMeshes[upKey].push(upMesh);

    const upBoneBatch = new GeometryBatcher();
    upBoneBatch.addBox(0.34, 2.58, 0.34, boneCol, 0, -1.3, 0);
    const upBone = makeMergedMesh(upBoneBatch, boneMaterial);
    upBone.visible = false;
    shoulder.add(upBone);
    limbBones[upKey].push(upBone);

    const upStump = makeStump(0.46 * armThick);
    upStump.position.set(0, -0.05, 0);
    upStump.updateMatrix();
    shoulder.add(upStump);
    partStumps[upKey] = upStump;

    const upSock = new THREE.Object3D();
    upSock.position.set(0, -1.3, 0);
    shoulder.add(upSock);
    partSockets[upKey] = upSock;

    const elbow = new THREE.Group();
    elbow.position.set(0, -2.65, 0);
    shoulder.add(elbow);

    // Lower Arm (elbow joint + forearm -> 1 draw call!)
    const loBatch = new GeometryBatcher();
    loBatch.addBox(0.86 * armThick, 0.48, 0.86 * armThick, skinCol, 0, 0.05, 0.06);
    loBatch.addBox(0.84 * armThick, 2.55, 0.84 * armThick, skinShadeCol, 0, -1.25, 0);
    const loMesh = regHookMesh(makeMergedMesh(loBatch, fleshMat));
    elbow.add(loMesh);
    partMeshes[loKey].push(loMesh);

    const loBoneBatch = new GeometryBatcher();
    loBoneBatch.addBox(0.28, 2.4, 0.28, boneCol, 0, -1.25, 0);
    const loBone = makeMergedMesh(loBoneBatch, boneMaterial);
    loBone.visible = false;
    elbow.add(loBone);
    limbBones[loKey].push(loBone);

    const loStump = makeStump(0.4 * armThick);
    loStump.position.set(0, -0.05, 0);
    loStump.updateMatrix();
    elbow.add(loStump);
    partStumps[loKey] = loStump;

    const loSock = new THREE.Object3D();
    loSock.position.set(0, -1.25, 0);
    elbow.add(loSock);
    partSockets[loKey] = loSock;

    // Hand (palm + 4 fingers + thumb -> 1 draw call instead of 6!)
    const haBatch = new GeometryBatcher();
    haBatch.addBox(0.98 * armThick, 0.86, 0.68 * armThick, skinCol, 0, -2.86, 0);
    for (let fi = 0; fi < 4; fi++) {
      const fx = (-0.34 + fi * 0.225) * armThick;
      const fLen = fi === 1 || fi === 2 ? 0.56 : 0.46;
      haBatch.addBox(0.18 * armThick, fLen, 0.22 * armThick, skinShadeCol, fx, -3.45, -0.08 * armThick);
    }
    haBatch.addBox(0.22 * armThick, 0.46, 0.24 * armThick, skinShadeCol, -side * 0.54 * armThick, -2.98, -0.22 * armThick, 0, 0, side * 0.55);
    const handMesh = regHookMesh(makeMergedMesh(haBatch, fleshMat));
    elbow.add(handMesh);
    partMeshes[haKey].push(handMesh);

    const haBoneBatch = new GeometryBatcher();
    haBoneBatch.addBox(0.56, 0.72, 0.24, boneCol, 0, -2.92, 0);
    const haBone = makeMergedMesh(haBoneBatch, boneMaterial);
    haBone.visible = false;
    elbow.add(haBone);
    limbBones[haKey].push(haBone);

    const haStump = makeStump(0.36 * armThick);
    haStump.position.set(0, -2.5, 0);
    haStump.updateMatrix();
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

  const makeLeg = (side: -1 | 1) => {
    const upKey: MindlessPartKey = side === -1 ? 'leftUpperLeg' : 'rightUpperLeg';
    const loKey: MindlessPartKey = side === -1 ? 'leftLowerLeg' : 'rightLowerLeg';
    const ftKey: MindlessPartKey = side === -1 ? 'leftFoot' : 'rightFoot';

    const hip = new THREE.Group();
    hip.position.set(side * (hipW * 0.34), -0.35, 0);
    hipGroup.add(hip);

    // Upper Leg (1 draw call)
    const upBatch = new GeometryBatcher();
    upBatch.addBox(1.18 * legThick, 3.45, 1.2 * legThick, skinCol, 0, -1.68, 0);
    const upMesh = regHookMesh(makeMergedMesh(upBatch, fleshMat));
    hip.add(upMesh);
    partMeshes[upKey].push(upMesh);

    const upBoneBatch = new GeometryBatcher();
    upBoneBatch.addBox(0.4, 3.25, 0.4, boneCol, 0, -1.68, 0);
    const upBone = makeMergedMesh(upBoneBatch, boneMaterial);
    upBone.visible = false;
    hip.add(upBone);
    limbBones[upKey].push(upBone);

    const upStump = makeStump(0.56 * legThick);
    upStump.position.set(0, -0.06, 0);
    upStump.updateMatrix();
    hip.add(upStump);
    partStumps[upKey] = upStump;

    const upSock = new THREE.Object3D();
    upSock.position.set(0, -1.7, 0);
    hip.add(upSock);
    partSockets[upKey] = upSock;

    const knee = new THREE.Group();
    knee.position.set(0, -3.4, 0);
    hip.add(knee);

    // Lower Leg (kneecap + shin -> 1 draw call!)
    const loBatch = new GeometryBatcher();
    loBatch.addBox(1.04 * legThick, 0.62, 0.42, skinCol, 0, 0.02, -0.44 * legThick);
    loBatch.addBox(1.0 * legThick, 3.05, 1.04 * legThick, skinShadeCol, 0, -1.52, 0);
    const loMesh = regHookMesh(makeMergedMesh(loBatch, fleshMat));
    knee.add(loMesh);
    partMeshes[loKey].push(loMesh);

    const loBoneBatch = new GeometryBatcher();
    loBoneBatch.addBox(0.32, 2.9, 0.32, boneCol, 0, -1.52, 0);
    const loBone = makeMergedMesh(loBoneBatch, boneMaterial);
    loBone.visible = false;
    knee.add(loBone);
    limbBones[loKey].push(loBone);

    const loStump = makeStump(0.48 * legThick);
    loStump.position.set(0, -0.05, 0);
    loStump.updateMatrix();
    knee.add(loStump);
    partStumps[loKey] = loStump;

    const loSock = new THREE.Object3D();
    loSock.position.set(0, -1.5, 0);
    knee.add(loSock);
    partSockets[loKey] = loSock;

    // Foot (foot + 4 toes -> 1 draw call instead of 5!)
    const ftBatch = new GeometryBatcher();
    ftBatch.addBox(1.08 * legThick, 0.56, 1.75, skinCol, 0, -3.22, -0.28);
    for (let ti = 0; ti < 4; ti++) {
      const tx = (-0.36 + ti * 0.24) * legThick;
      ftBatch.addBox(0.2 * legThick, 0.32, 0.38, skinShadeCol, tx, -3.32, -1.25);
    }
    const footMesh = regHookMesh(makeMergedMesh(ftBatch, fleshMat));
    knee.add(footMesh);
    partMeshes[ftKey].push(footMesh);

    const ftBoneBatch = new GeometryBatcher();
    ftBoneBatch.addBox(0.58, 0.24, 1.35, boneCol, 0, -3.2, -0.28);
    const ftBone = makeMergedMesh(ftBoneBatch, boneMaterial);
    ftBone.visible = false;
    knee.add(ftBone);
    limbBones[ftKey].push(ftBone);

    const ftStump = makeStump(0.42 * legThick);
    ftStump.position.set(0, -2.98, 0);
    ftStump.updateMatrix();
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

  // Subtle flat telegraph warning ring (shared geometry, lightweight per-instance mat)
  const grabWarnMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const grabWarnRing = new THREE.Mesh(getSharedWarnRingGeo(), grabWarnMat);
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
    detectRange: (isAbnormal ? 78 : 52) + heightMeters * 1.15,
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
      return base * 1.65;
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
    fallOnBack: false,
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
 * Lazily clones shared materials ONLY when a Titan dies so 100+ living Titans stay batched
 * on shared GPU materials with zero visual change!
 */
export function applyMindlessDecompVisuals(
  t: MindlessTitanInstance,
  fleshEvap: number,
  boneDecay: number
) {
  if (!t.decompInitialized) {
    t.decompInitialized = true;

    const sharedFlesh = getSharedFleshMat();
    const sharedBone = getSharedBoneMat();
    const sharedPupil = getSharedPupilMat();
    const sharedStump = getSharedStumpMat();

    const localFlesh = sharedFlesh.clone();
    localFlesh.transparent = true;
    localFlesh.depthWrite = false;
    const localStump = sharedStump.clone();
    localStump.transparent = true;
    localStump.depthWrite = false;
    const localPupil = sharedPupil.clone();
    localPupil.transparent = true;
    localPupil.depthWrite = false;
    const localBone = sharedBone.clone();
    localBone.transparent = true;

    t.materials.push(localFlesh, localStump, localPupil, localBone);
    t.bodyMaterials = [localFlesh, localStump];
    t.pupilMaterial = localPupil;
    t.boneMaterial = localBone;

    // Remap this dying Titan's meshes from shared materials to its private decomposition clones
    t.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.material === sharedFlesh) mesh.material = localFlesh;
        else if (mesh.material === sharedBone) mesh.material = localBone;
        else if (mesh.material === sharedPupil) mesh.material = localPupil;
        else if (mesh.material === sharedStump) mesh.material = localStump;
      }
    });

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
    for (const hm of t.hookMeshes) hm.visible = false;
  }

  t.boneMaterial.color.copy(_boneFreshColor).lerp(_boneAshColor, boneDecay);
  t.boneMaterial.opacity = THREE.MathUtils.clamp(1 - boneDecay, 0, 1);
  t.boneMaterial.depthWrite = boneDecay < 0.08;
  t.boneMaterial.emissiveIntensity = 0.05 + (1 - boneDecay) * emberHeat * 0.25;
}

export function disposeMindlessTitan(t: MindlessTitanInstance) {
  for (const g of t.geometries) g.dispose();
  for (const m of t.materials) m.dispose();
}
