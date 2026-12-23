import * as THREE from 'three';
import { PartState, TitanPartKey, TitanType } from './types';
import { TitanRig } from './titan';

export type CustomPartShape =
  | 'box'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'capsule'
  | 'octahedron'
  | 'dodecahedron'
  | 'torus'
  | 'plate'
  | 'spike';

export interface CustomTitanPartDef {
  id: string;
  name: string;
  parent: TitanPartKey;
  layer: 'bone' | 'muscle' | 'skin';
  shape: CustomPartShape;
  pos: [number, number, number];
  rot: [number, number, number]; // degrees
  scale: [number, number, number];
  color: string;
  roughness: number;
  metalness: number;
  mirror: boolean;
  visible: boolean;
}

export interface BodyPartEdit {
  pos?: [number, number, number];
  rot?: [number, number, number]; // degrees
  scale?: [number, number, number];
}

export interface CustomTitanDesign {
  targetType: TitanType;
  mode: 'replace' | 'overlay';
  parts: CustomTitanPartDef[];
  bodyEdits?: Partial<Record<TitanPartKey, BodyPartEdit>>;
  updatedAt: number;
}

const STORAGE_PREFIX = 'custom_titan_design_v1_';

export const CUSTOM_PART_PARENTS: Array<{ key: TitanPartKey; label: string }> = [
  { key: 'head', label: 'الرأس' },
  { key: 'upperTorso', label: 'الصدر والظهر' },
  { key: 'lowerTorso', label: 'الخصر والحوض' },
  { key: 'leftUpperArm', label: 'الذراع العلوية اليسرى' },
  { key: 'rightUpperArm', label: 'الذراع العلوية اليمنى' },
  { key: 'leftLowerArm', label: 'الساعد الأيسر' },
  { key: 'rightLowerArm', label: 'الساعد الأيمن' },
  { key: 'leftHand', label: 'اليد اليسرى' },
  { key: 'rightHand', label: 'اليد اليمنى' },
  { key: 'leftUpperLeg', label: 'الفخذ الأيسر' },
  { key: 'rightUpperLeg', label: 'الفخذ الأيمن' },
  { key: 'leftLowerLeg', label: 'الساق السفلية اليسرى' },
  { key: 'rightLowerLeg', label: 'الساق السفلية اليمنى' },
  { key: 'leftFoot', label: 'القدم اليسرى' },
  { key: 'rightFoot', label: 'القدم اليمنى' },
];

export const CUSTOM_COLOR_SWATCHES: Array<{ label: string; color: string }> = [
  { label: 'درع عاجي', color: '#cec096' },
  { label: 'درع داكن', color: '#9c8a62' },
  { label: 'عضل قرمزي', color: '#7c171d' },
  { label: 'عضل فاتح', color: '#a82830' },
  { label: 'عظم طبيعي', color: '#e6dfd0' },
  { label: 'جلد المهاجم', color: '#d7a588' },
  { label: 'جلد الأنثى', color: '#d48f7b' },
  { label: 'شعر داكن', color: '#1b1a1e' },
  { label: 'شعر فضي', color: '#d5d9df' },
  { label: 'كريستال جليدي', color: '#8bd7f8' },
  { label: 'فولاذ أسود', color: '#272c35' },
  { label: 'ذهبي', color: '#cfa14b' },
];

export const STUDIO_PARENT_ANCHORS: Record<TitanPartKey, [number, number, number]> = {
  head: [0, 14.3, -0.1],
  upperTorso: [0, 10.6, 0],
  lowerTorso: [0, 7.3, 0],
  leftUpperArm: [-3.35, 10.7, 0],
  rightUpperArm: [3.35, 10.7, 0],
  leftLowerArm: [-3.47, 7.65, 0],
  rightLowerArm: [3.47, 7.65, 0],
  leftHand: [-3.47, 4.6, -0.18],
  rightHand: [3.47, 4.6, -0.18],
  leftUpperLeg: [-1.32, 5.28, 0],
  rightUpperLeg: [1.32, 5.28, 0],
  leftLowerLeg: [-1.32, 2.08, 0],
  rightLowerLeg: [1.32, 2.08, 0],
  leftFoot: [-1.32, 0.42, -0.35],
  rightFoot: [1.32, 0.42, -0.35],
};

export function mirrorParentKey(key: TitanPartKey): TitanPartKey {
  if (key.startsWith('left')) return key.replace(/^left/, 'right') as TitanPartKey;
  if (key.startsWith('right')) return key.replace(/^right/, 'left') as TitanPartKey;
  return key;
}

export function uidPart(): string {
  return `p_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

let cachedPlateGeo: THREE.BufferGeometry | null = null;
function buildBeveledPlateGeo(): THREE.BufferGeometry {
  if (!cachedPlateGeo) {
    const s = new THREE.Shape();
    s.moveTo(-0.42, -0.46);
    s.lineTo(0.42, -0.46);
    s.lineTo(0.5, 0.25);
    s.lineTo(0.28, 0.5);
    s.lineTo(-0.28, 0.5);
    s.lineTo(-0.5, 0.25);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    g.center();
    cachedPlateGeo = g;
  }
  return cachedPlateGeo.clone();
}

export function createPartGeometry(shape: CustomPartShape): THREE.BufferGeometry {
  switch (shape) {
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 24, 20);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 22);
    case 'cone':
      return new THREE.ConeGeometry(0.5, 1, 22);
    case 'capsule':
      return new THREE.CapsuleGeometry(0.35, 0.5, 10, 18);
    case 'octahedron':
      return new THREE.OctahedronGeometry(0.55, 0);
    case 'dodecahedron':
      return new THREE.DodecahedronGeometry(0.55, 0);
    case 'torus':
      return new THREE.TorusGeometry(0.42, 0.14, 14, 28);
    case 'plate':
      return buildBeveledPlateGeo();
    case 'spike': {
      const geo = new THREE.ConeGeometry(0.36, 1.35, 8);
      geo.translate(0, 0.15, 0);
      return geo;
    }
    case 'box':
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

export interface AccessoryPresetDef {
  id: string;
  label: string;
  build: (type: TitanType) => CustomTitanPartDef[];
}

function defaultAccentForType(type: TitanType): { armor: string; trim: string; glow: string } {
  if (type === 'armored') return { armor: '#cec096', trim: '#7f6e49', glow: '#cfa14b' };
  if (type === 'female') return { armor: '#8bd7f8', trim: '#4b5563', glow: '#e8c474' };
  return { armor: '#272c35', trim: '#8b1e24', glow: '#8bd7f8' };
}

export const ACCESSORY_PRESETS: AccessoryPresetDef[] = [
  {
    id: 'horns',
    label: 'قرون حربية',
    build: (type) => {
      const c = defaultAccentForType(type);
      return [
        {
          id: uidPart(),
          name: 'قرن حربي',
          parent: 'head',
          layer: 'skin',
          shape: 'spike',
          pos: [-0.72, 1.05, -0.18],
          rot: [-22, 10, 32],
          scale: [0.58, 1.25, 0.58],
          color: c.armor,
          roughness: 0.42,
          metalness: 0.25,
          mirror: true,
          visible: true,
        },
      ];
    },
  },
  {
    id: 'pauldron',
    label: 'درع كتف',
    build: (type) => {
      const c = defaultAccentForType(type);
      return [
        {
          id: uidPart(),
          name: 'درع الكتف',
          parent: 'leftUpperArm',
          layer: 'skin',
          shape: 'plate',
          pos: [-0.55, 0.85, 0],
          rot: [0, 90, -18],
          scale: [1.95, 1.65, 0.85],
          color: c.armor,
          roughness: 0.38,
          metalness: 0.32,
          mirror: true,
          visible: true,
        },
      ];
    },
  },
  {
    id: 'mask',
    label: 'قناع وجه',
    build: (type) => {
      const c = defaultAccentForType(type);
      return [
        {
          id: uidPart(),
          name: 'قناع الفك',
          parent: 'head',
          layer: 'skin',
          shape: 'plate',
          pos: [0, -0.25, -0.92],
          rot: [18, 0, 0],
          scale: [1.62, 0.95, 0.45],
          color: c.trim,
          roughness: 0.32,
          metalness: 0.48,
          mirror: false,
          visible: true,
        },
      ];
    },
  },
  {
    id: 'chestPlate',
    label: 'درع صدر',
    build: (type) => {
      const c = defaultAccentForType(type);
      return [
        {
          id: uidPart(),
          name: 'صفيحة الصدر',
          parent: 'upperTorso',
          layer: 'skin',
          shape: 'plate',
          pos: [0, 0.35, -1.25],
          rot: [-6, 0, 0],
          scale: [3.25, 2.25, 0.62],
          color: c.armor,
          roughness: 0.36,
          metalness: 0.3,
          mirror: false,
          visible: true,
        },
      ];
    },
  },
  {
    id: 'spineSpikes',
    label: 'أشواك ظهر',
    build: (type) => {
      const c = defaultAccentForType(type);
      return [0.95, 0.1, -0.75].map((y, idx) => ({
        id: uidPart(),
        name: `شوكة ظهر ${idx + 1}`,
        parent: 'upperTorso' as TitanPartKey,
        layer: 'skin' as const,
        shape: 'spike' as CustomPartShape,
        pos: [0, y, 1.32 - idx * 0.08] as [number, number, number],
        rot: [68, 0, 0] as [number, number, number],
        scale: [0.68 - idx * 0.08, 1.4 - idx * 0.18, 0.55] as [number, number, number],
        color: c.trim,
        roughness: 0.4,
        metalness: 0.28,
        mirror: false,
        visible: true,
      }));
    },
  },
  {
    id: 'gauntlet',
    label: 'سوار ساعد',
    build: (type) => {
      const c = defaultAccentForType(type);
      return [
        {
          id: uidPart(),
          name: 'سوار الساعد',
          parent: 'leftLowerArm',
          layer: 'skin',
          shape: 'plate',
          pos: [-0.28, -0.1, -0.35],
          rot: [0, -35, 0],
          scale: [1.35, 1.85, 0.72],
          color: type === 'female' ? '#8bd7f8' : c.armor,
          roughness: type === 'female' ? 0.18 : 0.36,
          metalness: type === 'female' ? 0.15 : 0.35,
          mirror: true,
          visible: true,
        },
      ];
    },
  },
  {
    id: 'kneeGuard',
    label: 'واقي ركبة',
    build: (type) => {
      const c = defaultAccentForType(type);
      return [
        {
          id: uidPart(),
          name: 'واقي الركبة',
          parent: 'leftLowerLeg',
          layer: 'skin',
          shape: 'plate',
          pos: [0, 1.15, -0.82],
          rot: [12, 0, 0],
          scale: [1.28, 1.12, 0.58],
          color: c.armor,
          roughness: 0.38,
          metalness: 0.34,
          mirror: true,
          visible: true,
        },
      ];
    },
  },
  {
    id: 'crown',
    label: 'طوق / هالة',
    build: (type) => {
      const c = defaultAccentForType(type);
      return [
        {
          id: uidPart(),
          name: 'طوق الرأس',
          parent: 'head',
          layer: 'skin',
          shape: 'torus',
          pos: [0, 0.85, 0],
          rot: [76, 0, 0],
          scale: [1.85, 1.85, 0.8],
          color: c.glow,
          roughness: 0.25,
          metalness: 0.75,
          mirror: false,
          visible: true,
        },
      ];
    },
  },
];

/** Default clean studio session: mounts straight on top of the REAL Titan rig! */
export function createStarterTitanDesign(type: TitanType): CustomTitanDesign {
  return {
    targetType: type,
    mode: 'overlay',
    parts: [],
    updatedAt: Date.now(),
  };
}

/** Optional full-body custom blockout template for 'replace' mode. */
export function createFullBodyReplaceTemplate(type: TitanType): CustomTitanDesign {
  const isArmored = type === 'armored';
  const isFemale = type === 'female';
  const primary = isArmored ? '#cec096' : isFemale ? '#d48f7b' : '#d7a588';
  const secondary = isArmored ? '#7c171d' : isFemale ? '#b95a50' : '#c49276';
  const trim = isArmored ? '#9c8a62' : isFemale ? '#e5c17d' : '#2a2220';
  const hair = isArmored ? '#d5d9df' : isFemale ? '#e8c474' : '#1b1a1e';
  const wScale = isArmored ? 1.12 : isFemale ? 0.86 : 1.0;

  const p = (
    name: string,
    parent: TitanPartKey,
    layer: 'bone' | 'muscle' | 'skin',
    shape: CustomPartShape,
    pos: [number, number, number],
    rot: [number, number, number],
    scale: [number, number, number],
    color: string,
    mirror = false
  ): CustomTitanPartDef => ({
    id: uidPart(),
    name,
    parent,
    layer,
    shape,
    pos,
    rot,
    scale,
    color,
    roughness: isArmored && layer === 'skin' ? 0.55 : 0.76,
    metalness: isArmored && layer === 'skin' ? 0.14 : 0.02,
    mirror,
    visible: true,
  });

  return {
    targetType: type,
    mode: 'replace',
    updatedAt: Date.now(),
    parts: [
      p('الرأس', 'head', 'skin', 'capsule', [0, 0.25, 0], [0, 0, 0], [1.75, 1.95, 1.85], primary),
      p('الفك', 'head', 'skin', 'plate', [0, -0.7, -0.35], [10, 0, 0], [1.35, 0.75, 1.2], primary),
      p('الشعر', 'head', 'skin', 'sphere', [0, 0.85, 0.15], [0, 0, 0], [2.05, 1.45, 2.15], hair),
      p('أذن مدببة', 'head', 'skin', 'spike', [-1.05, 0.22, 0.12], [-16, 0, 74], [0.42, 0.9, 0.35], primary, true),
      p('الصدر العضلي', 'upperTorso', 'muscle', 'capsule', [0, 0.2, 0], [0, 0, 0], [4.1 * wScale, 3.6, 2.3], secondary),
      p('درع الصدر', 'upperTorso', 'skin', 'plate', [-1.1 * wScale, 0.8, -0.95], [0, -10, -4], [2.05 * wScale, 1.65, 0.65], primary, true),
      p('البطن', 'upperTorso', 'skin', 'plate', [0, -0.95, -0.58], [0, 0, 0], [3.1 * wScale, 1.65, 1.4], primary),
      p('الظهر', 'upperTorso', 'skin', 'plate', [0, 0.45, 1.05], [0, 0, 0], [3.5 * wScale, 3.0, 0.65], trim),
      p('الحوض', 'lowerTorso', 'skin', 'capsule', [0, 0, 0], [0, 0, 90], [2.1, 3.4 * wScale, 2.15], primary),
      p('الكتف', 'leftUpperArm', 'skin', 'sphere', [0, 1.2, 0], [0, 0, 0], [2.15 * wScale, 1.85, 2.15], primary, true),
      p('أعلى الذراع', 'leftUpperArm', 'muscle', 'capsule', [0, 0.0, 0], [0, 0, 0], [1.65 * wScale, 2.75, 1.65], secondary, true),
      p('درع الذراع', 'leftUpperArm', 'skin', 'plate', [-0.25, 0, 0], [0, 90, 0], [1.65 * wScale, 2.0, 0.85], primary, true),
      p('الساعد', 'leftLowerArm', 'skin', 'capsule', [0, 0, 0], [0, 0, 0], [1.45 * wScale, 2.5, 1.45], primary, true),
      p('القبضة', 'leftHand', 'skin', 'dodecahedron', [0, 0, 0], [0, 0, 0], [1.35, 1.35, 1.25], primary, true),
      p('الفخذ', 'leftUpperLeg', 'skin', 'capsule', [0, 0, 0], [0, 0, 0], [1.95 * wScale, 3.25, 1.95], primary, true),
      p('الركبة', 'leftLowerLeg', 'skin', 'plate', [0, 1.35, -0.78], [0, 0, 0], [1.45 * wScale, 0.96, 0.52], trim, true),
      p('الساق السفلية', 'leftLowerLeg', 'skin', 'capsule', [0, 0, 0], [0, 0, 0], [1.55 * wScale, 3.05, 1.55], primary, true),
      p('القدم', 'leftFoot', 'skin', 'plate', [0, 0, -0.25], [90, 0, 0], [1.6, 2.35, 0.8], primary, true),
    ],
  };
}

export function loadCustomTitanDesign(type: TitanType): CustomTitanDesign | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + type);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CustomTitanDesign;
    if (!parsed || !Array.isArray(parsed.parts)) return null;
    return {
      targetType: type,
      mode: parsed.mode === 'replace' ? 'replace' : 'overlay',
      parts: parsed.parts,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveCustomTitanDesign(design: CustomTitanDesign): void {
  try {
    window.localStorage.setItem(
      STORAGE_PREFIX + design.targetType,
      JSON.stringify({ ...design, updatedAt: Date.now() })
    );
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function clearCustomTitanDesign(type: TitanType): void {
  try {
    window.localStorage.removeItem(STORAGE_PREFIX + type);
  } catch {
    // ignore
  }
}

export function loadAllCustomTitanDesigns(): Partial<Record<TitanType, CustomTitanDesign>> {
  const out: Partial<Record<TitanType, CustomTitanDesign>> = {};
  for (const t of ['attack', 'female', 'armored'] as const) {
    const d = loadCustomTitanDesign(t);
    if (d) out[t] = d;
  }
  return out;
}

const CUSTOM_MARKER = '__customTitanNode';

interface RigCustomEntry {
  part: TitanPartKey;
  holder: THREE.Group;
  geos: THREE.BufferGeometry[];
  mats: THREE.Material[];
}

const rigCustomEntries = new WeakMap<TitanRig, RigCustomEntry[]>();

export function detachCustomDesignFromRig(rig: TitanRig): void {
  const existing = rigCustomEntries.get(rig);
  if (existing) {
    for (let i = 0; i < existing.length; i++) {
      const e = existing[i];
      e.holder.parent?.remove(e.holder);
      for (const g of e.geos) g.dispose();
      for (const m of e.mats) m.dispose();
    }
    rigCustomEntries.delete(rig);
  }
  rig.root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.userData.__studioOrigHidden) {
      m.visible = true;
      m.userData.__studioOrigHidden = false;
    }
  });
}

export function attachCustomDesignToRig(rig: TitanRig, design: CustomTitanDesign | null): void {
  detachCustomDesignFromRig(rig);
  if (!design || design.parts.length === 0) return;

  const entries: RigCustomEntry[] = [];
  const deg = THREE.MathUtils.DEG2RAD;

  const addMeshToSocket = (
    partDef: CustomTitanPartDef,
    targetKey: TitanPartKey,
    mirrorSign: 1 | -1
  ) => {
    const socket = rig.partSockets[targetKey];
    if (!socket) return;
    const holder = new THREE.Group();
    holder.userData[CUSTOM_MARKER] = true;
    const geo = createPartGeometry(partDef.shape);
    const mat = new THREE.MeshStandardMaterial({
      color: partDef.color,
      roughness: THREE.MathUtils.clamp(partDef.roughness, 0.05, 1),
      metalness: THREE.MathUtils.clamp(partDef.metalness, 0, 1),
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData[CUSTOM_MARKER] = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(partDef.pos[0] * mirrorSign, partDef.pos[1], partDef.pos[2]);
    mesh.rotation.set(
      partDef.rot[0] * deg,
      partDef.rot[1] * deg * mirrorSign,
      partDef.rot[2] * deg * mirrorSign
    );
    mesh.scale.set(
      Math.max(0.05, partDef.scale[0]),
      Math.max(0.05, partDef.scale[1]),
      Math.max(0.05, partDef.scale[2])
    );
    holder.add(mesh);
    socket.add(holder);
    entries.push({ part: targetKey, holder, geos: [geo], mats: [mat] });
  };

  for (let i = 0; i < design.parts.length; i++) {
    const partDef = design.parts[i];
    if (!partDef.visible) continue;
    addMeshToSocket(partDef, partDef.parent, 1);
    if (partDef.mirror) {
      const mKey = mirrorParentKey(partDef.parent);
      if (mKey !== partDef.parent || Math.abs(partDef.pos[0]) > 0.01) {
        addMeshToSocket(partDef, mKey, -1);
      }
    }
  }

  rigCustomEntries.set(rig, entries);
}

function isPartChainAlive(
  key: TitanPartKey,
  states?: Partial<Record<TitanPartKey, PartState>>,
  exploded?: boolean
): boolean {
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
    return false;
  }
  if (!states) return true;
  const dead = (pk: TitanPartKey) => states[pk] === 'severed' || states[pk] === 'bandaged';
  if (dead(key)) return false;
  if (key === 'leftLowerArm') return !dead('leftUpperArm');
  if (key === 'leftHand') return !dead('leftUpperArm') && !dead('leftLowerArm');
  if (key === 'rightLowerArm') return !dead('rightUpperArm');
  if (key === 'rightHand') return !dead('rightUpperArm') && !dead('rightLowerArm');
  if (key === 'leftUpperLeg' || key === 'rightUpperLeg') return !dead('lowerTorso');
  if (key === 'leftLowerLeg') return !dead('lowerTorso') && !dead('leftUpperLeg');
  if (key === 'leftFoot') return !dead('lowerTorso') && !dead('leftUpperLeg') && !dead('leftLowerLeg');
  if (key === 'rightLowerLeg') return !dead('lowerTorso') && !dead('rightUpperLeg');
  if (key === 'rightFoot') return !dead('lowerTorso') && !dead('rightUpperLeg') && !dead('rightLowerLeg');
  return true;
}

export function syncCustomDesignOnRig(
  rig: TitanRig,
  design: CustomTitanDesign | null,
  states?: Partial<Record<TitanPartKey, PartState>>,
  exploded?: boolean
): void {
  const entries = rigCustomEntries.get(rig);
  if (!design || !entries || entries.length === 0) return;

  if (design.mode === 'replace') {
    rig.root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && !m.userData[CUSTOM_MARKER]) {
        if (m.visible) {
          m.visible = false;
          m.userData.__studioOrigHidden = true;
        }
      }
    });
  }

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    e.holder.visible = isPartChainAlive(e.part, states, exploded);
  }
}

export function getEditableJointForPart(
  rig: TitanRig,
  part: TitanPartKey
): THREE.Object3D | null {
  const j = rig.animJoints;
  if (!j) return rig.partSockets[part] ?? null;
  switch (part) {
    case 'head':
      return j.head;
    case 'upperTorso':
      return j.torso;
    case 'lowerTorso':
      return j.body;
    case 'leftUpperArm':
      return j.lShoulder;
    case 'rightUpperArm':
      return j.rShoulder;
    case 'leftLowerArm':
    case 'leftHand':
      return j.lElbow;
    case 'rightLowerArm':
    case 'rightHand':
      return j.rElbow;
    case 'leftUpperLeg':
      return j.lHip;
    case 'rightUpperLeg':
      return j.rHip;
    case 'leftLowerLeg':
    case 'leftFoot':
      return j.lKnee;
    case 'rightLowerLeg':
    case 'rightFoot':
      return j.rKnee;
    default:
      return j.torso;
  }
}

interface JointEditState {
  baseScale: THREE.Vector3;
  lastPos: THREE.Vector3;
  lastRot: THREE.Vector3;
}

const _jointEditStates = new WeakMap<THREE.Object3D, JointEditState>();

function getOrCreateJointState(obj: THREE.Object3D): JointEditState {
  let st = _jointEditStates.get(obj);
  if (!st) {
    st = {
      baseScale: obj.scale.clone(),
      lastPos: new THREE.Vector3(),
      lastRot: new THREE.Vector3(),
    };
    _jointEditStates.set(obj, st);
  }
  return st;
}

export function resetBodyEditsOnRig(
  rig: TitanRig,
  skipJoint?: THREE.Object3D | null
): void {
  const j = rig.animJoints;
  if (!j) return;
  const list = Object.values(j);
  for (let i = 0; i < list.length; i++) {
    const obj = list[i];
    if (!obj || obj === skipJoint) continue;
    const st = _jointEditStates.get(obj);
    if (!st) continue;
    obj.scale.copy(st.baseScale);
    if (st.lastPos.lengthSq() > 0) {
      obj.position.sub(st.lastPos);
      st.lastPos.set(0, 0, 0);
    }
    if (st.lastRot.lengthSq() > 0) {
      obj.rotation.x -= st.lastRot.x;
      obj.rotation.y -= st.lastRot.y;
      obj.rotation.z -= st.lastRot.z;
      st.lastRot.set(0, 0, 0);
    }
  }
}

export function applyBodyEditsToRig(
  rig: TitanRig,
  design: CustomTitanDesign | null,
  skipJoint?: THREE.Object3D | null
): void {
  resetBodyEditsOnRig(rig, skipJoint);
  if (!design?.bodyEdits || !rig.animJoints) return;
  const deg = THREE.MathUtils.DEG2RAD;
  const keys = Object.keys(design.bodyEdits) as TitanPartKey[];
  // Merge edits targeting the same underlying joint (e.g., lowerArm & hand -> elbow)
  const applied = new Set<THREE.Object3D>();
  for (let i = 0; i < keys.length; i++) {
    const pk = keys[i];
    const edit = design.bodyEdits[pk];
    if (!edit) continue;
    const obj = getEditableJointForPart(rig, pk);
    if (!obj || obj === skipJoint || applied.has(obj)) continue;
    applied.add(obj);
    const st = getOrCreateJointState(obj);
    if (edit.scale) {
      obj.scale.set(
        st.baseScale.x * Math.max(0.15, edit.scale[0]),
        st.baseScale.y * Math.max(0.15, edit.scale[1]),
        st.baseScale.z * Math.max(0.15, edit.scale[2])
      );
    }
    if (edit.rot) {
      const rx = edit.rot[0] * deg;
      const ry = edit.rot[1] * deg;
      const rz = edit.rot[2] * deg;
      obj.rotation.x += rx;
      obj.rotation.y += ry;
      obj.rotation.z += rz;
      st.lastRot.set(rx, ry, rz);
    }
    if (edit.pos) {
      obj.position.x += edit.pos[0];
      obj.position.y += edit.pos[1];
      obj.position.z += edit.pos[2];
      st.lastPos.set(edit.pos[0], edit.pos[1], edit.pos[2]);
    }
  }
}
