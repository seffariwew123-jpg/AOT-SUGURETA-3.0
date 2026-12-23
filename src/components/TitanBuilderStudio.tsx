import {
  Box,
  Circle,
  Copy,
  Cylinder,
  Download,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Focus,
  Hexagon,
  Move,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Scaling,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  Triangle,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { createArmoredTitanRig } from '../game/armoredTitan';
import {
  ACCESSORY_PRESETS,
  BodyPartEdit,
  CUSTOM_COLOR_SWATCHES,
  CUSTOM_PART_PARENTS,
  CustomPartShape,
  CustomTitanDesign,
  CustomTitanPartDef,
  applyBodyEditsToRig,
  clearCustomTitanDesign,
  createFullBodyReplaceTemplate,
  createPartGeometry,
  createStarterTitanDesign,
  getEditableJointForPart,
  loadCustomTitanDesign,
  mirrorParentKey,
  resetBodyEditsOnRig,
  saveCustomTitanDesign,
  uidPart,
} from '../game/customTitanData';
import { createFemaleTitanRig } from '../game/femaleTitan';
import { TitanRig, createTitanRig } from '../game/titan';
import { TitanPartKey, TitanType } from '../game/types';

interface TitanBuilderStudioProps {
  initialTitanType: TitanType;
  onClose: () => void;
  onExport: (design: CustomTitanDesign) => void;
  onClearCustom: (type: TitanType) => void;
}

type GizmoMode = 'translate' | 'rotate' | 'scale';
type StudioPose = 'idle' | 'walk' | 'roar' | 'crawl';
type StudioLightMood = 'studio' | 'day' | 'sunset';
type RefTitanVis = 'solid' | 'ghost' | 'hidden';
type CameraPreset = 'front' | 'back' | 'side' | 'face' | 'full';

const TITAN_TYPE_LABELS: Array<{ id: TitanType; label: string }> = [
  { id: 'attack', label: 'المهاجم' },
  { id: 'female', label: 'الأنثى' },
  { id: 'armored', label: 'المدرّع' },
];

const SHAPE_TOOLS: Array<{ id: CustomPartShape; label: string; icon: typeof Box }> = [
  { id: 'plate', label: 'صفيحة', icon: Shield },
  { id: 'spike', label: 'قرن', icon: Triangle },
  { id: 'box', label: 'مكعب', icon: Box },
  { id: 'sphere', label: 'كرة', icon: Circle },
  { id: 'capsule', label: 'كبسولة', icon: Plus },
  { id: 'cylinder', label: 'أسطوانة', icon: Cylinder },
  { id: 'torus', label: 'طوق', icon: RotateCw },
  { id: 'dodecahedron', label: 'منحوتة', icon: Hexagon },
];

const POSE_OPTIONS: Array<{ id: StudioPose; label: string }> = [
  { id: 'idle', label: 'وقوف' },
  { id: 'walk', label: 'مشي' },
  { id: 'roar', label: 'زئير' },
  { id: 'crawl', label: 'زحف' },
];

const LIGHT_MOOD_OPTIONS: Array<{ id: StudioLightMood; label: string }> = [
  { id: 'studio', label: 'استوديو' },
  { id: 'day', label: 'نهار' },
  { id: 'sunset', label: 'غروب' },
];

const CAMERA_PRESETS: Array<{ id: CameraPreset; label: string; pos: [number, number, number]; target: [number, number, number] }> = [
  { id: 'front', label: 'أمام', pos: [0, 26, -72], target: [0, 22, 0] },
  { id: 'face', label: 'الوجه', pos: [0, 41.5, -18], target: [0, 40.5, 0] },
  { id: 'side', label: 'جانب', pos: [68, 25, -4], target: [0, 22, 0] },
  { id: 'back', label: 'خلف', pos: [0, 28, 72], target: [0, 22, 0] },
  { id: 'full', label: 'شامل', pos: [34, 34, -76], target: [0, 22, 0] },
];

const LAYER_OPTIONS: Array<{ id: 'bone' | 'muscle' | 'skin'; label: string }> = [
  { id: 'bone', label: 'عظم' },
  { id: 'muscle', label: 'عضل' },
  { id: 'skin', label: 'درع/جلد' },
];

const CUSTOM_MARKER = '__studioCustomMesh';

function cloneDesign(d: CustomTitanDesign): CustomTitanDesign {
  let bodyEditsCopy: Partial<Record<TitanPartKey, BodyPartEdit>> | undefined;
  if (d.bodyEdits) {
    bodyEditsCopy = {};
    for (const k of Object.keys(d.bodyEdits) as TitanPartKey[]) {
      const e = d.bodyEdits[k];
      if (!e) continue;
      bodyEditsCopy[k] = {
        pos: e.pos ? ([...e.pos] as [number, number, number]) : undefined,
        rot: e.rot ? ([...e.rot] as [number, number, number]) : undefined,
        scale: e.scale ? ([...e.scale] as [number, number, number]) : undefined,
      };
    }
  }
  return {
    ...d,
    parts: d.parts.map((p) => ({
      ...p,
      pos: [...p.pos] as [number, number, number],
      rot: [...p.rot] as [number, number, number],
      scale: [...p.scale] as [number, number, number],
    })),
    bodyEdits: bodyEditsCopy,
  };
}

function createRigForStudio(type: TitanType): TitanRig {
  if (type === 'female') return createFemaleTitanRig();
  if (type === 'armored') return createArmoredTitanRig();
  return createTitanRig();
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

interface BuiltPartEntry {
  def: CustomTitanPartDef;
  primary: THREE.Mesh;
  primaryGeo: THREE.BufferGeometry;
  primaryMat: THREE.MeshStandardMaterial;
  mirror?: THREE.Mesh;
  mirrorGeo?: THREE.BufferGeometry;
  mirrorMat?: THREE.MeshStandardMaterial;
}

export function TitanBuilderStudio({
  initialTitanType,
  onClose,
  onExport,
  onClearCustom,
}: TitanBuilderStudioProps) {
  const [activeType, setActiveType] = useState<TitanType>(initialTitanType);
  const [design, setDesign] = useState<CustomTitanDesign>(() => {
    const saved = loadCustomTitanDesign(initialTitanType);
    return saved ? cloneDesign(saved) : createStarterTitanDesign(initialTitanType);
  });
  const [history, setHistory] = useState<CustomTitanDesign[]>([]);
  const [future, setFuture] = useState<CustomTitanDesign[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const saved = loadCustomTitanDesign(initialTitanType);
    return saved?.parts[0]?.id ?? null;
  });
  const [inspectorTab, setInspectorTab] = useState<'presets' | 'shape' | 'material' | 'parts'>('shape');
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [gizmoSpace, setGizmoSpace] = useState<'local' | 'world'>('local');
  const [poseMode, setPoseMode] = useState<StudioPose>('idle');
  const [lightMood, setLightMood] = useState<StudioLightMood>('studio');
  const [refTitanVis, setRefTitanVis] = useState<RefTitanVis>('solid');
  const [showRefHuman, setShowRefHuman] = useState(true);
  const [uniformScale, setUniformScale] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [activeParentPart, setActiveParentPart] = useState<TitanPartKey>('upperTorso');
  const [contextLost, setContextLost] = useState(false);
  const [meshBuildTick, setMeshBuildTick] = useState(0);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);
  const tcRef = useRef<TransformControls | null>(null);
  const rigRef = useRef<TitanRig | null>(null);
  const rigTypeRef = useRef<TitanType>(initialTitanType);
  const refHumanRef = useRef<THREE.Group | null>(null);
  const builtPartsRef = useRef<Map<string, BuiltPartEntry>>(new Map());
  const selectableRef = useRef<THREE.Mesh[]>([]);
  const lightRefs = useRef<{
    hemi: THREE.HemisphereLight;
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    floorMat: THREE.MeshStandardMaterial;
    grid: THREE.GridHelper;
  } | null>(null);

  const poseRef = useRef<StudioPose>(poseMode);
  const designRef = useRef<CustomTitanDesign>(design);
  const selectedIdRef = useRef<string | null>(selectedId);
  const activeParentPartRef = useRef<TitanPartKey>(activeParentPart);
  const refTitanVisRef = useRef<RefTitanVis>(refTitanVis);
  const dragPrevDesignRef = useRef<CustomTitanDesign | null>(null);
  const bodyDragStartRef = useRef<{
    part: TitanPartKey;
    startPos: THREE.Vector3;
    startRot: THREE.Euler;
    startScale: THREE.Vector3;
    baseEditPos: [number, number, number];
    baseEditRot: [number, number, number];
    baseEditScale: [number, number, number];
  } | null>(null);
  const isGizmoDraggingRef = useRef(false);
  const camAnimRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
    active: boolean;
  }>({
    pos: new THREE.Vector3(0, 26, -72),
    target: new THREE.Vector3(0, 22, 0),
    active: false,
  });

  useEffect(() => {
    poseRef.current = poseMode;
  }, [poseMode]);
  useEffect(() => {
    designRef.current = design;
  }, [design]);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);
  useEffect(() => {
    activeParentPartRef.current = activeParentPart;
  }, [activeParentPart]);
  useEffect(() => {
    refTitanVisRef.current = refTitanVis;
  }, [refTitanVis]);

  const flashMsg = useCallback((msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((cur) => (cur === msg ? null : cur));
    }, 2400);
  }, []);

  const pushHistorySnapshot = useCallback((prev: CustomTitanDesign) => {
    setHistory((h) => [...h.slice(-29), cloneDesign(prev)]);
    setFuture([]);
  }, []);

  const mutateDesign = useCallback(
    (updater: (d: CustomTitanDesign) => CustomTitanDesign, recordUndo = true) => {
      setDesign((prev) => {
        if (recordUndo) pushHistorySnapshot(prev);
        return updater(cloneDesign(prev));
      });
    },
    [pushHistorySnapshot]
  );

  const selectedPart = useMemo(
    () => design.parts.find((p) => p.id === selectedId) ?? null,
    [design.parts, selectedId]
  );

  // Structural signature so we only recreate geometries/meshes when structure changes (60 FPS smooth sliders/gizmo!)
  const structureSig = useMemo(
    () =>
      design.parts
        .map((p) => `${p.id}|${p.parent}|${p.shape}|${p.mirror ? 1 : 0}|${p.visible ? 1 : 0}`)
        .join(';'),
    [design.parts]
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const last = h[h.length - 1];
      setFuture((f) => [cloneDesign(designRef.current), ...f.slice(0, 29)]);
      setDesign(last);
      return h.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setHistory((h) => [...h.slice(-29), cloneDesign(designRef.current)]);
      setDesign(next);
      return f.slice(1);
    });
  }, []);

  const moveCameraTo = useCallback((presetId: CameraPreset) => {
    const p = CAMERA_PRESETS.find((c) => c.id === presetId);
    if (!p) return;
    camAnimRef.current.pos.set(p.pos[0], p.pos[1], p.pos[2]);
    camAnimRef.current.target.set(p.target[0], p.target[1], p.target[2]);
    camAnimRef.current.active = true;
  }, []);

  const focusSelectedPart = useCallback(() => {
    const id = selectedIdRef.current;
    if (!id) {
      moveCameraTo('front');
      return;
    }
    const entry = builtPartsRef.current.get(id);
    if (!entry) return;
    const wp = new THREE.Vector3();
    entry.primary.getWorldPosition(wp);
    const cam = cameraRef.current;
    const orbit = orbitRef.current;
    if (!cam || !orbit) return;
    const dir = new THREE.Vector3().subVectors(cam.position, orbit.target).normalize();
    if (dir.lengthSq() < 0.01) dir.set(0, 0.2, -1).normalize();
    const box = new THREE.Box3().setFromObject(entry.primary);
    const size = new THREE.Vector3();
    box.getSize(size);
    const dist = Math.max(12, Math.min(48, Math.max(size.x, size.y, size.z) * 3.1));
    camAnimRef.current.target.copy(wp);
    camAnimRef.current.pos.copy(wp).addScaledVector(dir, dist);
    camAnimRef.current.active = true;
  }, [moveCameraTo]);

  const disposeBuiltParts = useCallback(() => {
    const tc = tcRef.current;
    if (tc) tc.detach();
    builtPartsRef.current.forEach((entry) => {
      entry.primary.parent?.remove(entry.primary);
      entry.primaryGeo.dispose();
      entry.primaryMat.dispose();
      if (entry.mirror) {
        entry.mirror.parent?.remove(entry.mirror);
        entry.mirrorGeo?.dispose();
        entry.mirrorMat?.dispose();
      }
    });
    builtPartsRef.current.clear();
    selectableRef.current = [];
  }, []);

  const switchTitanType = useCallback(
    (type: TitanType) => {
      setActiveType(type);
      const saved = loadCustomTitanDesign(type);
      const next = saved ? cloneDesign(saved) : createStarterTitanDesign(type);
      setDesign(next);
      setHistory([]);
      setFuture([]);
      setSelectedId(next.parts[0]?.id ?? null);
      if (next.parts.length > 0) setInspectorTab('shape');
      else setInspectorTab('presets');
      if (next.mode === 'replace') setRefTitanVis('ghost');
      else setRefTitanVis('solid');
    },
    []
  );

  const addShape = useCallback(
    (shape: CustomPartShape) => {
      const parent: TitanPartKey = selectedPart?.parent ?? activeParentPart;
      const defaultColor =
        activeType === 'armored' ? '#cec096' : activeType === 'female' ? '#8bd7f8' : '#272c35';
      const isCentered = parent === 'head' || parent === 'upperTorso' || parent === 'lowerTorso';
      const newPart: CustomTitanPartDef = {
        id: uidPart(),
        name: `${SHAPE_TOOLS.find((s) => s.id === shape)?.label ?? 'قطعة'} ${design.parts.length + 1}`,
        parent,
        layer: 'skin',
        shape,
        pos: isCentered ? [0, 0.3, -1.1] : [-0.45, 0.3, 0],
        rot: [0, 0, 0],
        scale: shape === 'spike' ? [0.55, 1.35, 0.55] : [1.3, 1.3, 0.72],
        color: defaultColor,
        roughness: activeType === 'female' ? 0.25 : 0.42,
        metalness: activeType === 'armored' ? 0.28 : 0.2,
        mirror: !isCentered,
        visible: true,
      };
      mutateDesign((d) => ({ ...d, parts: [...d.parts, newPart] }));
      setSelectedId(newPart.id);
      setInspectorTab('shape');
      setGizmoMode('translate');
    },
    [activeParentPart, activeType, design.parts.length, mutateDesign, selectedPart?.parent]
  );

  const addPreset = useCallback(
    (presetId: string) => {
      const preset = ACCESSORY_PRESETS.find((pr) => pr.id === presetId);
      if (!preset) return;
      const created = preset.build(activeType);
      mutateDesign((d) => ({ ...d, parts: [...d.parts, ...created] }));
      if (created[0]) {
        setSelectedId(created[0].id);
        setInspectorTab('shape');
        setGizmoMode('translate');
      }
      flashMsg(`تمت إضافة «${preset.label}» — اسحب الأسهم لضبط المكان`);
    },
    [activeType, flashMsg, mutateDesign]
  );

  const duplicateSelected = useCallback(() => {
    if (!selectedPart) return;
    const copy: CustomTitanPartDef = {
      ...selectedPart,
      id: uidPart(),
      name: `${selectedPart.name} (نسخة)`,
      pos: [selectedPart.pos[0], round2(selectedPart.pos[1] + 0.55), selectedPart.pos[2]],
      rot: [...selectedPart.rot],
      scale: [...selectedPart.scale],
    };
    mutateDesign((d) => ({ ...d, parts: [...d.parts, copy] }));
    setSelectedId(copy.id);
  }, [mutateDesign, selectedPart]);

  const deleteSelected = useCallback(() => {
    if (!selectedPart) return;
    mutateDesign((d) => ({
      ...d,
      parts: d.parts.filter((p) => p.id !== selectedPart.id),
    }));
    setSelectedId(null);
  }, [mutateDesign, selectedPart]);

  const updateSelected = useCallback(
    (patch: Partial<CustomTitanPartDef>, recordUndo = false) => {
      if (!selectedId) return;
      mutateDesign(
        (d) => ({
          ...d,
          parts: d.parts.map((p) => (p.id === selectedId ? { ...p, ...patch } : p)),
        }),
        recordUndo
      );
    },
    [mutateDesign, selectedId]
  );

  const handleExportToGame = useCallback(() => {
    const out: CustomTitanDesign = { ...design, targetType: activeType, updatedAt: Date.now() };
    saveCustomTitanDesign(out);
    onExport(out);
    flashMsg('تم تصدير وتطبيق تصميمك على العملاق داخل اللعبة');
  }, [activeType, design, flashMsg, onExport]);

  const handleExportAndPlay = useCallback(() => {
    const out: CustomTitanDesign = { ...design, targetType: activeType, updatedAt: Date.now() };
    saveCustomTitanDesign(out);
    onExport(out);
    onClose();
  }, [activeType, design, onClose, onExport]);

  const handleDownloadJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(design, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `titan_${activeType}_design.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashMsg('تم حفظ ملف التصميم JSON');
  }, [activeType, design, flashMsg]);

  const handleImportJson = useCallback(
    (file: File | null) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as CustomTitanDesign;
          if (!parsed || !Array.isArray(parsed.parts)) {
            flashMsg('ملف JSON غير صالح');
            return;
          }
          const imported: CustomTitanDesign = {
            targetType: activeType,
            mode: parsed.mode === 'replace' ? 'replace' : 'overlay',
            parts: parsed.parts,
            updatedAt: Date.now(),
          };
          mutateDesign(() => imported, true);
          setSelectedId(imported.parts[0]?.id ?? null);
          setRefTitanVis(imported.mode === 'replace' ? 'ghost' : 'solid');
          flashMsg('تم استيراد التصميم بنجاح');
        } catch {
          flashMsg('تعذر قراءة ملف JSON');
        }
      };
      reader.readAsText(file);
    },
    [activeType, flashMsg, mutateDesign]
  );

  const handleLoadReplaceTemplate = useCallback(() => {
    const tpl = createFullBodyReplaceTemplate(activeType);
    mutateDesign(() => tpl, true);
    setSelectedId(tpl.parts[0]?.id ?? null);
    setRefTitanVis('ghost');
    setInspectorTab('shape');
    flashMsg('تم تحميل قالب جسم كامل — يمكنك تعديل كل قطعة بالأسهم');
  }, [activeType, flashMsg, mutateDesign]);

  const handleClearParts = useCallback(() => {
    mutateDesign((d) => ({ ...d, parts: [] }), true);
    setSelectedId(null);
    setInspectorTab('presets');
    flashMsg('تم مسح القطع المضافة');
  }, [flashMsg, mutateDesign]);

  const handleRestoreOriginal = useCallback(() => {
    clearCustomTitanDesign(activeType);
    onClearCustom(activeType);
    mutateDesign(() => createStarterTitanDesign(activeType), true);
    setSelectedId(null);
    setRefTitanVis('solid');
    setInspectorTab('presets');
    flashMsg('تمت استعادة شكل العملاق الأصلي داخل اللعبة');
  }, [activeType, flashMsg, mutateDesign, onClearCustom]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'd') {
        e.preventDefault();
        duplicateSelected();
      } else if (key === 'w') {
        setGizmoMode('translate');
      } else if (key === 'e') {
        setGizmoMode('rotate');
      } else if (key === 'r') {
        setGizmoMode('scale');
      } else if (key === 'q') {
        setGizmoSpace((s) => (s === 'local' ? 'world' : 'local'));
      } else if (key === 'f') {
        focusSelectedPart();
      } else if (key === 'delete' || key === 'backspace') {
        deleteSelected();
      } else if (key === 'escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteSelected, duplicateSelected, focusSelectedPart, handleRedo, handleUndo, onClose]);

  // Apply original Titan mesh visibility/ghost mode cleanly
  const applyBaseRigVisibility = useCallback((rig: TitanRig, mode: RefTitanVis) => {
    rig.root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh || m.userData[CUSTOM_MARKER]) return;
      if (mode === 'hidden') {
        if (m.visible) {
          m.visible = false;
          m.userData.__studioRefHidden = true;
        }
      } else {
        if (m.userData.__studioRefHidden) {
          m.visible = true;
          m.userData.__studioRefHidden = false;
        }
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (let i = 0; i < mats.length; i++) {
          const mat = mats[i] as THREE.MeshStandardMaterial;
          if (!mat || !('opacity' in mat)) continue;
          if (mode === 'ghost') {
            if (mat.userData.__origOpacity === undefined) {
              mat.userData.__origOpacity = mat.opacity;
              mat.userData.__origTransparent = mat.transparent;
            }
            mat.transparent = true;
            mat.opacity = 0.24;
            mat.depthWrite = false;
          } else if (mat.userData.__origOpacity !== undefined) {
            mat.opacity = mat.userData.__origOpacity;
            mat.transparent = Boolean(mat.userData.__origTransparent);
            mat.depthWrite = true;
          }
        }
      }
    });
  }, []);

  // Helper to sync live transform from gizmo's primary mesh to React state + mirror mesh
  const syncMirrorFromPrimary = useCallback((entry: BuiltPartEntry) => {
    if (!entry.mirror) return;
    entry.mirror.position.set(
      -entry.primary.position.x,
      entry.primary.position.y,
      entry.primary.position.z
    );
    entry.mirror.rotation.set(
      entry.primary.rotation.x,
      -entry.primary.rotation.y,
      -entry.primary.rotation.z
    );
    entry.mirror.scale.copy(entry.primary.scale);
  }, []);

  // ── 3D Studio Viewport Setup ──
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0d121a');
    scene.fog = new THREE.Fog('#0d121a', 110, 260);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, host.clientWidth / Math.max(1, host.clientHeight), 0.3, 400);
    camera.position.set(0, 26, -72);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    host.appendChild(renderer.domElement);

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.target.set(0, 22, 0);
    orbit.minDistance = 6;
    orbit.maxDistance = 165;
    orbit.maxPolarAngle = Math.PI * 0.495;
    orbit.update();
    orbit.addEventListener('start', () => {
      camAnimRef.current.active = false;
    });
    orbitRef.current = orbit;

    const tc = new TransformControls(camera, renderer.domElement);
    tc.setMode('translate');
    tc.setSpace('local');
    tc.setSize(0.85);
    scene.add(tc.getHelper());
    tcRef.current = tc;

    tc.addEventListener('dragging-changed', (ev) => {
      const dragging = Boolean(ev.value);
      isGizmoDraggingRef.current = dragging;
      orbit.enabled = !dragging;
      if (dragging) {
        dragPrevDesignRef.current = cloneDesign(designRef.current);
        if (!selectedIdRef.current && tc.object) {
          const part = activeParentPartRef.current;
          const prevEdit = designRef.current.bodyEdits?.[part];
          bodyDragStartRef.current = {
            part,
            startPos: tc.object.position.clone(),
            startRot: tc.object.rotation.clone(),
            startScale: tc.object.scale.clone(),
            baseEditPos: prevEdit?.pos ? [...prevEdit.pos] as [number, number, number] : [0, 0, 0],
            baseEditRot: prevEdit?.rot ? [...prevEdit.rot] as [number, number, number] : [0, 0, 0],
            baseEditScale: prevEdit?.scale ? [...prevEdit.scale] as [number, number, number] : [1, 1, 1],
          };
        } else {
          bodyDragStartRef.current = null;
        }
      } else {
        const id = selectedIdRef.current;
        const entry = id ? builtPartsRef.current.get(id) : null;
        const prevSnap = dragPrevDesignRef.current;
        if (entry) {
          const deg = THREE.MathUtils.RAD2DEG;
          const pos: [number, number, number] = [
            round2(entry.primary.position.x),
            round2(entry.primary.position.y),
            round2(entry.primary.position.z),
          ];
          const rot: [number, number, number] = [
            round1(entry.primary.rotation.x * deg),
            round1(entry.primary.rotation.y * deg),
            round1(entry.primary.rotation.z * deg),
          ];
          const scale: [number, number, number] = [
            Math.max(0.08, round2(entry.primary.scale.x)),
            Math.max(0.08, round2(entry.primary.scale.y)),
            Math.max(0.08, round2(entry.primary.scale.z)),
          ];
          if (prevSnap) {
            setHistory((h) => [...h.slice(-29), prevSnap]);
            setFuture([]);
          }
          setDesign((d) => ({
            ...d,
            parts: d.parts.map((p) => (p.id === id ? { ...p, pos, rot, scale } : p)),
          }));
        } else if (bodyDragStartRef.current && tc.object) {
          const bs = bodyDragStartRef.current;
          const deg = THREE.MathUtils.RAD2DEG;
          const nextPos: [number, number, number] = [
            round2(bs.baseEditPos[0] + (tc.object.position.x - bs.startPos.x)),
            round2(bs.baseEditPos[1] + (tc.object.position.y - bs.startPos.y)),
            round2(bs.baseEditPos[2] + (tc.object.position.z - bs.startPos.z)),
          ];
          const nextRot: [number, number, number] = [
            round1(bs.baseEditRot[0] + (tc.object.rotation.x - bs.startRot.x) * deg),
            round1(bs.baseEditRot[1] + (tc.object.rotation.y - bs.startRot.y) * deg),
            round1(bs.baseEditRot[2] + (tc.object.rotation.z - bs.startRot.z) * deg),
          ];
          const nextScale: [number, number, number] = [
            THREE.MathUtils.clamp(round2(bs.baseEditScale[0] * (tc.object.scale.x / Math.max(0.001, bs.startScale.x))), 0.2, 3.0),
            THREE.MathUtils.clamp(round2(bs.baseEditScale[1] * (tc.object.scale.y / Math.max(0.001, bs.startScale.y))), 0.2, 3.0),
            THREE.MathUtils.clamp(round2(bs.baseEditScale[2] * (tc.object.scale.z / Math.max(0.001, bs.startScale.z))), 0.2, 3.0),
          ];
          if (prevSnap) {
            setHistory((h) => [...h.slice(-29), prevSnap]);
            setFuture([]);
          }
          setDesign((d) => ({
            ...d,
            bodyEdits: {
              ...(d.bodyEdits ?? {}),
              [bs.part]: { pos: nextPos, rot: nextRot, scale: nextScale },
            },
          }));
        }
        bodyDragStartRef.current = null;
        dragPrevDesignRef.current = null;
      }
    });

    tc.addEventListener('objectChange', () => {
      const id = selectedIdRef.current;
      const entry = id ? builtPartsRef.current.get(id) : null;
      if (entry) {
        entry.primary.scale.set(
          Math.max(0.08, entry.primary.scale.x),
          Math.max(0.08, entry.primary.scale.y),
          Math.max(0.08, entry.primary.scale.z)
        );
        syncMirrorFromPrimary(entry);
      } else if (bodyDragStartRef.current && tc.object) {
        tc.object.scale.set(
          Math.max(0.18, tc.object.scale.x),
          Math.max(0.18, tc.object.scale.y),
          Math.max(0.18, tc.object.scale.z)
        );
      }
    });

    // Studio Three-Point Lighting
    const hemi = new THREE.HemisphereLight('#cfe2fa', '#262421', 0.72);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#fff2dc', 2.25);
    key.position.set(34, 62, -46);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 10;
    key.shadow.camera.far = 180;
    const d = 38;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = 56;
    key.shadow.camera.bottom = -8;
    key.shadow.bias = -0.0005;
    scene.add(key);
    const fill = new THREE.DirectionalLight('#93b5e6', 0.85);
    fill.position.set(-42, 30, -24);
    scene.add(fill);
    const rim = new THREE.DirectionalLight('#e2e8f0', 0.95);
    rim.position.set(0, 42, 52);
    scene.add(rim);

    // Pedestal floor & scale rings
    const floorGeo = new THREE.CircleGeometry(96, 64);
    const floorMat = new THREE.MeshStandardMaterial({ color: '#151b24', roughness: 0.9, metalness: 0.06 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(84, 28, '#334155', '#1d2633');
    grid.position.y = 0.02;
    scene.add(grid);

    const ringGeo = new THREE.RingGeometry(15.2, 15.65, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.42, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    scene.add(ring);

    const frontGeo = new THREE.ConeGeometry(1.1, 2.8, 4);
    const frontMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
    const frontMarker = new THREE.Mesh(frontGeo, frontMat);
    frontMarker.rotation.x = -Math.PI / 2;
    frontMarker.position.set(0, 0.25, -18.5);
    scene.add(frontMarker);

    lightRefs.current = { hemi, key, fill, rim, floorMat, grid };

    // Reference 1.8m Scout scale figure (~2.79 units tall vs ~46.5 unit Titan!)
    const refHuman = new THREE.Group();
    const refMat = new THREE.MeshStandardMaterial({ color: '#7dd3fc', roughness: 0.65, metalness: 0.1 });
    const refBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.35, 6, 12), refMat);
    refBody.position.set(0, 1.05, 0);
    refBody.castShadow = true;
    const refHead = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), refMat);
    refHead.position.set(0, 2.25, 0);
    refHead.castShadow = true;
    refHuman.add(refBody, refHead);
    refHuman.position.set(-16.5, 0, -6.5);
    scene.add(refHuman);
    refHumanRef.current = refHuman;

    // Initial real Titan rig!
    const initialRig = createRigForStudio(rigTypeRef.current);
    scene.add(initialRig.root);
    rigRef.current = initialRig;

    // Click-to-select raycasting
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (isGizmoDraggingRef.current) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(selectableRef.current, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.__partId as string | undefined;
        if (id) {
          setSelectedId(id);
          setInspectorTab('shape');
          return;
        }
      }
      // Fallback: direct click on the reference Titan's body parts selects the closest anatomical part!
      const rig = rigRef.current;
      if (rig && refTitanVisRef.current !== 'hidden') {
        const rigHits = raycaster.intersectObject(rig.root, true);
        if (rigHits.length > 0) {
          const hitPt = rigHits[0].point;
          const sockPos = new THREE.Vector3();
          let bestKey: TitanPartKey = 'upperTorso';
          let bestDist = Infinity;
          for (let i = 0; i < CUSTOM_PART_PARENTS.length; i++) {
            const pKey = CUSTOM_PART_PARENTS[i].key;
            const sock = rig.partSockets[pKey];
            if (!sock) continue;
            sock.getWorldPosition(sockPos);
            const d = sockPos.distanceTo(hitPt);
            if (d < bestDist) {
              bestDist = d;
              bestKey = pKey;
            }
          }
          setActiveParentPart(bestKey);
          setSelectedId(null);
          setInspectorTab('shape');
          const lbl = CUSTOM_PART_PARENTS.find((p) => p.key === bestKey)?.label ?? bestKey;
          setStatusMsg(`تم تحديد جزء العملاق: ${lbl}`);
          window.setTimeout(() => setStatusMsg((prev) => (prev === `تم تحديد جزء العملاق: ${lbl}` ? null : prev)), 1800);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!host) return;
      const w = host.clientWidth;
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    let lastT = performance.now();
    let simT = 0;
    const render = (now: number) => {
      raf = requestAnimationFrame(render);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastT) * 0.001));
      lastT = now;
      simT += dt;

      if (camAnimRef.current.active) {
        camera.position.lerp(camAnimRef.current.pos, 1 - Math.exp(-8 * dt));
        orbit.target.lerp(camAnimRef.current.target, 1 - Math.exp(-8 * dt));
        if (
          camera.position.distanceTo(camAnimRef.current.pos) < 0.25 &&
          orbit.target.distanceTo(camAnimRef.current.target) < 0.25
        ) {
          camAnimRef.current.active = false;
        }
      }

      const rig = rigRef.current;
      if (rig) {
        const pose = poseRef.current;
        const draggedRealJoint =
          isGizmoDraggingRef.current && !selectedIdRef.current ? tcRef.current?.object ?? null : null;
        resetBodyEditsOnRig(rig, draggedRealJoint);
        if (!draggedRealJoint) {
          rig.updatePose({
            dt,
            time: simT,
            speed: pose === 'walk' ? 14 : pose === 'crawl' ? 8 : 0,
            grounded: true,
            verticalVel: 0,
            formationProgress: 1,
            roarAmount: pose === 'roar' ? 0.55 + Math.sin(simT * 2.2) * 0.35 : 0,
            kneelAmount: 0,
            napeCutAmount: 0,
            decomposeProgress: 0,
            boneDecayProgress: 0,
            crawling: pose === 'crawl',
            crawlArms: 2,
          });
        }
        applyBodyEditsToRig(rig, designRef.current, draggedRealJoint);
        applyBaseRigVisibility(rig, refTitanVisRef.current);
      }

      orbit.update();
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      disposeBuiltParts();
      tc.dispose();
      orbit.dispose();
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        rigRef.current.dispose();
        rigRef.current = null;
      }
      floorGeo.dispose();
      floorMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      frontGeo.dispose();
      frontMat.dispose();
      refBody.geometry.dispose();
      refHead.geometry.dispose();
      refMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
      sceneRef.current = null;
      cameraRef.current = null;
      orbitRef.current = null;
      tcRef.current = null;
      refHumanRef.current = null;
      lightRefs.current = null;
    };
  }, [applyBaseRigVisibility, disposeBuiltParts, syncMirrorFromPrimary]);

  // Swap real Titan rig whenever activeType changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || rigTypeRef.current === activeType) return;
    disposeBuiltParts();
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
    }
    const nextRig = createRigForStudio(activeType);
    scene.add(nextRig.root);
    rigRef.current = nextRig;
    rigTypeRef.current = activeType;
    applyBaseRigVisibility(nextRig, refTitanVisRef.current);
    setMeshBuildTick((t) => t + 1);
  }, [activeType, applyBaseRigVisibility, disposeBuiltParts]);

  // Sync gizmo mode & space
  useEffect(() => {
    const tc = tcRef.current;
    if (!tc) return;
    tc.setMode(gizmoMode);
    tc.setSpace(gizmoSpace);
  }, [gizmoMode, gizmoSpace]);

  // Sync reference human visibility
  useEffect(() => {
    if (refHumanRef.current) refHumanRef.current.visible = showRefHuman;
  }, [showRefHuman]);

  // Sync studio lighting mood
  useEffect(() => {
    const scene = sceneRef.current;
    const lights = lightRefs.current;
    if (!scene || !lights) return;
    if (lightMood === 'day') {
      scene.background = new THREE.Color('#7aa6d6');
      scene.fog = new THREE.Fog('#8fb6e0', 110, 260);
      lights.hemi.color.set('#e8f2ff');
      lights.hemi.groundColor.set('#556b4d');
      lights.hemi.intensity = 0.95;
      lights.key.color.set('#fff9ed');
      lights.key.intensity = 2.15;
      lights.fill.color.set('#b8d4f4');
      lights.fill.intensity = 0.7;
      lights.rim.intensity = 0.5;
      lights.floorMat.color.set('#5b6f50');
    } else if (lightMood === 'sunset') {
      scene.background = new THREE.Color('#2d1e2b');
      scene.fog = new THREE.Fog('#3c242f', 100, 240);
      lights.hemi.color.set('#ffb088');
      lights.hemi.groundColor.set('#281c24');
      lights.hemi.intensity = 0.7;
      lights.key.color.set('#ff9955');
      lights.key.intensity = 2.6;
      lights.fill.color.set('#7a78b8');
      lights.fill.intensity = 0.75;
      lights.rim.color.set('#ffd2a6');
      lights.rim.intensity = 1.15;
      lights.floorMat.color.set('#211b24');
    } else {
      scene.background = new THREE.Color('#0d121a');
      scene.fog = new THREE.Fog('#0d121a', 110, 260);
      lights.hemi.color.set('#cfe2fa');
      lights.hemi.groundColor.set('#262421');
      lights.hemi.intensity = 0.72;
      lights.key.color.set('#fff2dc');
      lights.key.intensity = 2.25;
      lights.fill.color.set('#93b5e6');
      lights.fill.intensity = 0.85;
      lights.rim.color.set('#e2e8f0');
      lights.rim.intensity = 0.95;
      lights.floorMat.color.set('#151b24');
    }
  }, [lightMood]);

  // Rebuild meshes ONLY when structural signature or Titan rig changes
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    disposeBuiltParts();

    const selectable: THREE.Mesh[] = [];
    const deg = THREE.MathUtils.DEG2RAD;
    const parts = designRef.current.parts;

    for (let i = 0; i < parts.length; i++) {
      const pDef = parts[i];
      if (!pDef.visible) continue;
      const socket = rig.partSockets[pDef.parent];
      if (!socket) continue;

      const primaryGeo = createPartGeometry(pDef.shape);
      const primaryMat = new THREE.MeshStandardMaterial({
        color: pDef.color,
        roughness: pDef.roughness,
        metalness: pDef.metalness,
      });
      const primary = new THREE.Mesh(primaryGeo, primaryMat);
      primary.castShadow = true;
      primary.receiveShadow = true;
      primary.userData[CUSTOM_MARKER] = true;
      primary.userData.__partId = pDef.id;
      primary.position.set(pDef.pos[0], pDef.pos[1], pDef.pos[2]);
      primary.rotation.set(pDef.rot[0] * deg, pDef.rot[1] * deg, pDef.rot[2] * deg);
      primary.scale.set(
        Math.max(0.08, pDef.scale[0]),
        Math.max(0.08, pDef.scale[1]),
        Math.max(0.08, pDef.scale[2])
      );
      socket.add(primary);
      selectable.push(primary);

      let mirror: THREE.Mesh | undefined;
      let mirrorGeo: THREE.BufferGeometry | undefined;
      let mirrorMat: THREE.MeshStandardMaterial | undefined;
      if (pDef.mirror) {
        const mKey = mirrorParentKey(pDef.parent);
        if (mKey !== pDef.parent || Math.abs(pDef.pos[0]) > 0.01) {
          const mSocket = rig.partSockets[mKey];
          if (mSocket) {
            mirrorGeo = createPartGeometry(pDef.shape);
            mirrorMat = new THREE.MeshStandardMaterial({
              color: pDef.color,
              roughness: pDef.roughness,
              metalness: pDef.metalness,
            });
            mirror = new THREE.Mesh(mirrorGeo, mirrorMat);
            mirror.castShadow = true;
            mirror.receiveShadow = true;
            mirror.userData[CUSTOM_MARKER] = true;
            mirror.userData.__partId = pDef.id;
            mirror.position.set(-pDef.pos[0], pDef.pos[1], pDef.pos[2]);
            mirror.rotation.set(pDef.rot[0] * deg, -pDef.rot[1] * deg, -pDef.rot[2] * deg);
            mirror.scale.copy(primary.scale);
            mSocket.add(mirror);
            selectable.push(mirror);
          }
        }
      }

      builtPartsRef.current.set(pDef.id, {
        def: pDef,
        primary,
        primaryGeo,
        primaryMat,
        mirror,
        mirrorGeo,
        mirrorMat,
      });
    }

    selectableRef.current = selectable;
    const tc = tcRef.current;
    const selEntry = selectedIdRef.current ? builtPartsRef.current.get(selectedIdRef.current) : null;
    if (tc) {
      if (selEntry) tc.attach(selEntry.primary);
      else tc.detach();
    }
  }, [structureSig, meshBuildTick, disposeBuiltParts]);

  // Smoothly update transforms, colors, materials & selection glow without rebuilding meshes
  useEffect(() => {
    const deg = THREE.MathUtils.DEG2RAD;
    const parts = design.parts;
    for (let i = 0; i < parts.length; i++) {
      const pDef = parts[i];
      const entry = builtPartsRef.current.get(pDef.id);
      if (!entry) continue;
      entry.def = pDef;
      const isSelected = pDef.id === selectedId;
      if (!isGizmoDraggingRef.current) {
        entry.primary.position.set(pDef.pos[0], pDef.pos[1], pDef.pos[2]);
        entry.primary.rotation.set(pDef.rot[0] * deg, pDef.rot[1] * deg, pDef.rot[2] * deg);
        entry.primary.scale.set(
          Math.max(0.08, pDef.scale[0]),
          Math.max(0.08, pDef.scale[1]),
          Math.max(0.08, pDef.scale[2])
        );
      }
      entry.primaryMat.color.set(pDef.color);
      entry.primaryMat.roughness = pDef.roughness;
      entry.primaryMat.metalness = pDef.metalness;
      entry.primaryMat.emissive.set(isSelected ? '#f59e0b' : '#000000');
      entry.primaryMat.emissiveIntensity = isSelected ? 0.14 : 0;

      if (entry.mirror && entry.mirrorMat) {
        if (!isGizmoDraggingRef.current) {
          entry.mirror.position.set(-pDef.pos[0], pDef.pos[1], pDef.pos[2]);
          entry.mirror.rotation.set(pDef.rot[0] * deg, -pDef.rot[1] * deg, -pDef.rot[2] * deg);
          entry.mirror.scale.copy(entry.primary.scale);
        }
        entry.mirrorMat.color.set(pDef.color);
        entry.mirrorMat.roughness = pDef.roughness;
        entry.mirrorMat.metalness = pDef.metalness;
        entry.mirrorMat.emissive.set(isSelected ? '#f59e0b' : '#000000');
        entry.mirrorMat.emissiveIntensity = isSelected ? 0.08 : 0;
      }
    }

    const tc = tcRef.current;
    const selEntry = selectedId ? builtPartsRef.current.get(selectedId) : null;
    if (tc && !isGizmoDraggingRef.current) {
      if (selEntry) {
        tc.attach(selEntry.primary);
      } else if (rigRef.current && refTitanVis !== 'hidden') {
        const joint = getEditableJointForPart(rigRef.current, activeParentPart);
        if (joint) tc.attach(joint);
        else tc.detach();
      } else {
        tc.detach();
      }
    }
  }, [activeParentPart, design, meshBuildTick, refTitanVis, selectedId]);

  const activeBodyEdit = design.bodyEdits?.[activeParentPart] ?? {};
  const bodyPos: [number, number, number] = activeBodyEdit.pos ?? [0, 0, 0];
  const bodyScale: [number, number, number] = activeBodyEdit.scale ?? [1, 1, 1];
  const bodyRot: [number, number, number] = activeBodyEdit.rot ?? [0, 0, 0];

  const updateBodyEditAxis = (
    field: 'pos' | 'scale' | 'rot',
    idx: 0 | 1 | 2,
    val: number
  ) => {
    mutateDesign((d) => {
      const prev = d.bodyEdits?.[activeParentPart] ?? {};
      const basePos: [number, number, number] = prev.pos ? [...prev.pos] as [number, number, number] : [0, 0, 0];
      const baseScale: [number, number, number] = prev.scale ? [...prev.scale] as [number, number, number] : [1, 1, 1];
      const baseRot: [number, number, number] = prev.rot ? [...prev.rot] as [number, number, number] : [0, 0, 0];
      if (field === 'pos') basePos[idx] = val;
      if (field === 'rot') baseRot[idx] = val;
      if (field === 'scale') {
        if (uniformScale) {
          const ratio = val / Math.max(0.2, baseScale[idx]);
          baseScale[0] = THREE.MathUtils.clamp(round2(baseScale[0] * ratio), 0.2, 3.0);
          baseScale[1] = THREE.MathUtils.clamp(round2(baseScale[1] * ratio), 0.2, 3.0);
          baseScale[2] = THREE.MathUtils.clamp(round2(baseScale[2] * ratio), 0.2, 3.0);
        } else {
          baseScale[idx] = THREE.MathUtils.clamp(val, 0.2, 3.0);
        }
      }
      return {
        ...d,
        bodyEdits: {
          ...(d.bodyEdits ?? {}),
          [activeParentPart]: { pos: basePos, scale: baseScale, rot: baseRot },
        },
      };
    }, false);
  };

  const mirrorBodyEditToOpposite = () => {
    const opp = mirrorParentKey(activeParentPart);
    if (opp === activeParentPart) return;
    mutateDesign((d) => {
      const src = d.bodyEdits?.[activeParentPart];
      if (!src) return d;
      return {
        ...d,
        bodyEdits: {
          ...(d.bodyEdits ?? {}),
          [opp]: {
            pos: src.pos ? [-src.pos[0], src.pos[1], src.pos[2]] : undefined,
            rot: src.rot ? [src.rot[0], -src.rot[1], -src.rot[2]] : undefined,
            scale: src.scale ? [...src.scale] as [number, number, number] : undefined,
          },
        },
      };
    }, true);
    flashMsg('تم نسخ التعديل إلى الجهة المقابلة');
  };

  const resetCurrentBodyPart = () => {
    mutateDesign((d) => {
      const next = { ...(d.bodyEdits ?? {}) };
      delete next[activeParentPart];
      return { ...d, bodyEdits: next };
    }, true);
    flashMsg('تم تصفير هذا الجزء');
  };

  const resetAllBodyEdits = () => {
    mutateDesign((d) => ({ ...d, bodyEdits: {} }), true);
    flashMsg('تم تصفير جميع تعديلات الجسم');
  };

  const updateVectorAxis = (
    field: 'pos' | 'scale' | 'rot',
    idx: 0 | 1 | 2,
    val: number
  ) => {
    if (!selectedPart) return;
    if (field === 'scale' && uniformScale) {
      const ratio = val / Math.max(0.08, selectedPart.scale[idx]);
      const next: [number, number, number] = [
        Math.max(0.08, Math.min(6, round2(selectedPart.scale[0] * ratio))),
        Math.max(0.08, Math.min(6, round2(selectedPart.scale[1] * ratio))),
        Math.max(0.08, Math.min(6, round2(selectedPart.scale[2] * ratio))),
      ];
      updateSelected({ scale: next });
      return;
    }
    const next = [...selectedPart[field]] as [number, number, number];
    next[idx] = val;
    updateSelected({ [field]: next });
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex flex-col bg-[#0d121a] text-slate-100 select-none">
      {/* Top Studio Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#121822] px-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            مصنع العمالقة
          </h1>
          <div className="flex items-center gap-1 rounded-lg bg-white/5 p-1">
            {TITAN_TYPE_LABELS.map((t) => (
              <button
                key={t.id}
                onClick={() => switchTitanType(t.id)}
                className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeType === t.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="hidden md:flex items-center gap-1 rounded-lg bg-white/5 p-1">
          <button
            onClick={() => {
              mutateDesign((d) => ({ ...d, mode: 'overlay' }), true);
              setRefTitanVis('solid');
            }}
            className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              design.mode === 'overlay'
                ? 'bg-white/16 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            فوق العملاق الأصلي
          </button>
          <button
            onClick={() => {
              mutateDesign((d) => ({ ...d, mode: 'replace' }), true);
              setRefTitanVis((v) => (v === 'solid' ? 'ghost' : v));
            }}
            className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              design.mode === 'replace'
                ? 'bg-white/16 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            استبدال الجسم كامل
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleExportToGame}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/18 px-3 py-1.5 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-500/30 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>
          <button
            onClick={handleExportAndPlay}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            <span>تطبيق واللعب</span>
          </button>
          <button
            onClick={onClose}
            className="flex cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-white/5 p-1.5 text-slate-200 transition-colors hover:bg-white/12 hover:text-white shrink-0"
            title="إغلاق (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Studio Body */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Right Tool Rail — Transform Gizmo & Add Shapes */}
        <aside className="flex w-[68px] shrink-0 flex-col items-center gap-1 border-l border-white/10 bg-[#121822] py-2.5 overflow-y-auto">
          {(
            [
              { id: 'translate', label: 'تحريك', hint: 'W', icon: Move },
              { id: 'rotate', label: 'تدوير', hint: 'E', icon: RotateCw },
              { id: 'scale', label: 'حجم', hint: 'R', icon: Scaling },
            ] as const
          ).map((g) => {
            const Icon = g.icon;
            return (
              <button
                key={g.id}
                onClick={() => setGizmoMode(g.id)}
                title={`${g.label} (${g.hint})`}
                className={`flex h-11 w-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
                  gizmoMode === g.id
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="text-[9px] leading-none">{g.label}</span>
              </button>
            );
          })}
          <button
            onClick={() => setGizmoSpace((s) => (s === 'local' ? 'world' : 'local'))}
            title="تبديل محور الحركة (Q)"
            className="w-12 cursor-pointer rounded-md bg-white/6 py-1 text-[9px] font-semibold text-slate-300 hover:bg-white/12 hover:text-white"
          >
            {gizmoSpace === 'local' ? 'محلي' : 'عالمي'}
          </button>

          <div className="my-1.5 h-px w-9 bg-white/10" />

          {SHAPE_TOOLS.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                onClick={() => addShape(tool.id)}
                title={`إضافة ${tool.label}`}
                className="flex h-10 w-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="text-[9px] leading-none">{tool.label}</span>
              </button>
            );
          })}

          <div className="my-1.5 h-px w-9 bg-white/10" />

          <button
            onClick={focusSelectedPart}
            title="تركيز الكاميرا (F)"
            className="flex h-8 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <Focus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={duplicateSelected}
            disabled={!selectedPart}
            title="نسخ (Ctrl+D)"
            className="flex h-8 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-30"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={deleteSelected}
            disabled={!selectedPart}
            title="حذف (Delete)"
            className="flex h-8 w-10 cursor-pointer items-center justify-center rounded-lg text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-30"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <div className="flex gap-1">
            <button
              onClick={handleUndo}
              disabled={history.length === 0}
              title="تراجع (Ctrl+Z)"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-30"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handleRedo}
              disabled={future.length === 0}
              title="إعادة (Ctrl+Y)"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-30"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-auto flex gap-1 pt-2">
            <button
              onClick={handleDownloadJson}
              title="حفظ JSON"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              title="استيراد JSON"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                handleImportJson(e.target.files?.[0] ?? null);
                e.currentTarget.value = '';
              }}
            />
          </div>
        </aside>

        {/* Center Full-Bleed Real-Rig 3D Viewport */}
        <main className="relative min-w-0 flex-1">
          <div ref={canvasHostRef} className="h-full w-full" />

          {contextLost && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#0d121a]/95 text-sm text-slate-300">
              تم إيقاف WebGL مؤقتاً — جارٍ استعادة الاستوديو...
            </div>
          )}

          {/* Top-Left Camera & Lighting Quick Floating Strip */}
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#0d121a]/82 p-1 backdrop-blur-sm">
              {CAMERA_PRESETS.map((cam) => (
                <button
                  key={cam.id}
                  onClick={() => moveCameraTo(cam.id)}
                  className="cursor-pointer rounded-md px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/12 hover:text-white whitespace-nowrap"
                >
                  {cam.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#0d121a]/82 p-1 backdrop-blur-sm">
              <Sun className="mx-1 h-3 w-3 text-amber-300" />
              {LIGHT_MOOD_OPTIONS.map((lm) => (
                <button
                  key={lm.id}
                  onClick={() => setLightMood(lm.id)}
                  className={`cursor-pointer rounded-md px-2 py-1 text-[10px] font-semibold whitespace-nowrap ${
                    lightMood === lm.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-white/12'
                  }`}
                >
                  {lm.label}
                </button>
              ))}
            </div>
          </div>

          {/* Top-Right Pose Preview & Base Rig Ghost Toggle */}
          <div className="absolute top-3 right-3 flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#0d121a]/82 p-1 backdrop-blur-sm">
              {POSE_OPTIONS.map((po) => (
                <button
                  key={po.id}
                  onClick={() => setPoseMode(po.id)}
                  className={`cursor-pointer rounded-md px-2 py-1 text-[10px] font-semibold whitespace-nowrap ${
                    poseMode === po.id
                      ? 'bg-white/20 text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {po.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#0d121a]/82 p-1 backdrop-blur-sm">
              {(
                [
                  ['solid', 'العملاق'],
                  ['ghost', 'شفاف'],
                  ['hidden', 'مخفي'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setRefTitanVis(id)}
                  className={`cursor-pointer rounded-md px-2 py-1 text-[10px] font-semibold whitespace-nowrap ${
                    refTitanVis === id
                      ? 'bg-amber-500/25 text-amber-200'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {statusMsg && (
            <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 rounded-lg border border-amber-400/40 bg-[#121822]/95 px-4 py-2 text-xs font-semibold text-amber-200 shadow-lg">
              {statusMsg}
            </div>
          )}

          {/* Bottom Compact Hints */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-lg border border-white/10 bg-[#0d121a]/82 px-3.5 py-1.5 text-[10px] text-slate-300 backdrop-blur-sm whitespace-nowrap">
            <span>اسحب أسهم القطعة للتحريك</span>
            <span className="text-slate-600">·</span>
            <span>W تحريك</span>
            <span className="text-slate-600">·</span>
            <span>E تدوير</span>
            <span className="text-slate-600">·</span>
            <span>R حجم</span>
            <span className="text-slate-600">·</span>
            <span>F تركيز</span>
            <span className="text-slate-600">·</span>
            <button
              onClick={() => setShowRefHuman((v) => !v)}
              className="pointer-events-auto cursor-pointer font-semibold text-sky-300 hover:text-sky-200"
            >
              {showRefHuman ? 'إخفاء الإنسان' : 'إظهار الإنسان'}
            </button>
          </div>
        </main>

        {/* Left Inspector Drawer */}
        <aside className="flex w-72 shrink-0 flex-col border-r border-white/10 bg-[#121822]">
          <div className="flex border-b border-white/10 p-1.5 gap-1">
            {(
              [
                ['presets', 'جاهز'],
                ['shape', 'الشكل'],
                ['material', 'الخامة'],
                ['parts', `القطع (${design.parts.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setInspectorTab(id)}
                className={`flex-1 cursor-pointer rounded-md py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  inspectorTab === id
                    ? 'bg-white/14 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {inspectorTab === 'presets' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>إضافات سريعة فوق العملاق</span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  اختر أي درع أو زينة لتركيبها مباشرة على مفصل العملاق الحقيقي، ثم اسحب الأسهم الثلاثية لتعديل مكانها وحجمها بحرية.
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {ACCESSORY_PRESETS.map((pr) => (
                    <button
                      key={pr.id}
                      onClick={() => addPreset(pr.id)}
                      className="flex cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 px-2.5 py-2.5 text-[11px] font-semibold text-slate-100 transition-colors hover:border-amber-400/50 hover:bg-amber-500/15 hover:text-amber-100"
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
                <div className="border-t border-white/10 pt-3 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-300">بناء جسم كامل مخصص</div>
                  <button
                    onClick={handleLoadReplaceTemplate}
                    className="w-full cursor-pointer rounded-lg border border-white/12 bg-white/6 py-2 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-white/14 hover:text-white"
                  >
                    تحميل قالب جسم كامل (استبدال)
                  </button>
                </div>
              </div>
            )}

            {inspectorTab === 'parts' && (
              <div className="space-y-1">
                {design.parts.length === 0 && (
                  <div className="py-10 text-center text-xs text-slate-400">
                    لا توجد قطع مضافة بعد. أضف من تبويب «جاهز» أو من شريط الأشكال.
                  </div>
                )}
                {design.parts.map((part) => {
                  const active = part.id === selectedId;
                  return (
                    <div
                      key={part.id}
                      onClick={() => {
                        setSelectedId(part.id);
                        setInspectorTab('shape');
                      }}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                        active
                          ? 'bg-amber-500/18 text-amber-100'
                          : 'text-slate-300 hover:bg-white/6'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-sm border border-white/20"
                          style={{ backgroundColor: part.color }}
                        />
                        <span className="truncate font-medium">{part.name}</span>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          mutateDesign((d) => ({
                            ...d,
                            parts: d.parts.map((p) =>
                              p.id === part.id ? { ...p, visible: !p.visible } : p
                            ),
                          }));
                        }}
                        className="cursor-pointer p-0.5 text-slate-400 hover:text-white"
                        title={part.visible ? 'إخفاء' : 'إظهار'}
                      >
                        {part.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {inspectorTab === 'shape' &&
              (selectedPart ? (
                <div className="space-y-3.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-400">اسم القطعة</label>
                    <input
                      value={selectedPart.name}
                      onChange={(e) => updateSelected({ name: e.target.value })}
                      className="w-full rounded-lg border border-white/10 bg-[#0d121a] px-2.5 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-400">مرتبطة بالمفصل</label>
                    <select
                      value={selectedPart.parent}
                      onChange={(e) => updateSelected({ parent: e.target.value as TitanPartKey }, true)}
                      className="w-full rounded-lg border border-white/10 bg-[#0d121a] px-2.5 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                    >
                      {CUSTOM_PART_PARENTS.map((item) => (
                        <option key={item.key} value={item.key}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between border-y border-white/10 py-2">
                    <span className="flex items-center gap-1.5 text-xs text-slate-200">
                      <FlipHorizontal2 className="h-3.5 w-3.5 text-amber-400" />
                      <span>تناسق جانبي</span>
                    </span>
                    <button
                      onClick={() => updateSelected({ mirror: !selectedPart.mirror }, true)}
                      className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        selectedPart.mirror
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-white/8 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      {selectedPart.mirror ? 'مفعّل' : 'مغلق'}
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-300">الموقع</div>
                    {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                      <div key={axis} className="flex items-center gap-2">
                        <span className="w-4 text-[11px] font-bold text-slate-400">{axis}</span>
                        <input
                          type="range"
                          min={-4.5}
                          max={4.5}
                          step={0.05}
                          value={selectedPart.pos[idx]}
                          onChange={(e) => updateVectorAxis('pos', idx as 0 | 1 | 2, Number(e.target.value))}
                          className="h-1 flex-1 cursor-pointer accent-amber-500"
                        />
                        <input
                          type="number"
                          step={0.1}
                          value={round2(selectedPart.pos[idx])}
                          onChange={(e) => updateVectorAxis('pos', idx as 0 | 1 | 2, Number(e.target.value) || 0)}
                          className="w-12 rounded border border-white/10 bg-[#0d121a] px-1 py-0.5 text-left font-mono text-[10px] tabular-nums text-slate-200 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-300">الحجم</span>
                      <button
                        onClick={() => setUniformScale((u) => !u)}
                        className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          uniformScale ? 'bg-amber-500/25 text-amber-200' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {uniformScale ? 'موحد' : 'حر'}
                      </button>
                    </div>
                    {(['W', 'H', 'D'] as const).map((axis, idx) => (
                      <div key={axis} className="flex items-center gap-2">
                        <span className="w-4 text-[11px] font-bold text-slate-400">{axis}</span>
                        <input
                          type="range"
                          min={0.08}
                          max={5.5}
                          step={0.05}
                          value={selectedPart.scale[idx]}
                          onChange={(e) => updateVectorAxis('scale', idx as 0 | 1 | 2, Number(e.target.value))}
                          className="h-1 flex-1 cursor-pointer accent-amber-500"
                        />
                        <input
                          type="number"
                          step={0.1}
                          min={0.08}
                          value={round2(selectedPart.scale[idx])}
                          onChange={(e) =>
                            updateVectorAxis('scale', idx as 0 | 1 | 2, Math.max(0.08, Number(e.target.value) || 0.1))
                          }
                          className="w-12 rounded border border-white/10 bg-[#0d121a] px-1 py-0.5 text-left font-mono text-[10px] tabular-nums text-slate-200 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-300">الدوران (°)</div>
                    {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                      <div key={axis} className="flex items-center gap-2">
                        <span className="w-4 text-[11px] font-bold text-slate-400">{axis}</span>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={1}
                          value={selectedPart.rot[idx]}
                          onChange={(e) => updateVectorAxis('rot', idx as 0 | 1 | 2, Number(e.target.value))}
                          className="h-1 flex-1 cursor-pointer accent-amber-500"
                        />
                        <input
                          type="number"
                          step={5}
                          value={Math.round(selectedPart.rot[idx])}
                          onChange={(e) => updateVectorAxis('rot', idx as 0 | 1 | 2, Number(e.target.value) || 0)}
                          className="w-12 rounded border border-white/10 bg-[#0d121a] px-1 py-0.5 text-left font-mono text-[10px] tabular-nums text-slate-200 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-2.5">
                    <div className="text-[11px] font-bold text-amber-200">
                      تعديل جسم العملاق الحقيقي مباشرة
                    </div>
                    <div className="mt-0.5 text-[10px] leading-relaxed text-amber-100/75">
                      انقر على أي جزء في العملاق (الرأس، الصدر، الذراع، الفخذ، الساق...) واسحب الأسهم ثلاثية الأبعاد أو استخدم الشرائط أدناه.
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-400">الجزء المحدد</label>
                    <select
                      value={activeParentPart}
                      onChange={(e) => setActiveParentPart(e.target.value as TitanPartKey)}
                      className="w-full rounded-lg border border-white/10 bg-[#0d121a] px-2.5 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                    >
                      {CUSTOM_PART_PARENTS.map((item) => (
                        <option key={item.key} value={item.key}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-300">حجم الجزء (Scale)</span>
                      <button
                        onClick={() => setUniformScale((u) => !u)}
                        className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          uniformScale ? 'bg-amber-500/25 text-amber-200' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {uniformScale ? 'موحد' : 'حر'}
                      </button>
                    </div>
                    {(['W', 'H', 'D'] as const).map((axis, idx) => (
                      <div key={axis} className="flex items-center gap-2">
                        <span className="w-4 text-[11px] font-bold text-slate-400">{axis}</span>
                        <input
                          type="range"
                          min={0.2}
                          max={2.8}
                          step={0.02}
                          value={bodyScale[idx]}
                          onChange={(e) => updateBodyEditAxis('scale', idx as 0 | 1 | 2, Number(e.target.value))}
                          className="h-1 flex-1 cursor-pointer accent-amber-500"
                        />
                        <input
                          type="number"
                          step={0.05}
                          min={0.2}
                          max={3}
                          value={round2(bodyScale[idx])}
                          onChange={(e) =>
                            updateBodyEditAxis('scale', idx as 0 | 1 | 2, Math.max(0.2, Number(e.target.value) || 1))
                          }
                          className="w-12 rounded border border-white/10 bg-[#0d121a] px-1 py-0.5 text-left font-mono text-[10px] tabular-nums text-slate-200 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-300">إزاحة الموقع</div>
                    {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                      <div key={axis} className="flex items-center gap-2">
                        <span className="w-4 text-[11px] font-bold text-slate-400">{axis}</span>
                        <input
                          type="range"
                          min={-4.5}
                          max={4.5}
                          step={0.05}
                          value={bodyPos[idx]}
                          onChange={(e) => updateBodyEditAxis('pos', idx as 0 | 1 | 2, Number(e.target.value))}
                          className="h-1 flex-1 cursor-pointer accent-amber-500"
                        />
                        <input
                          type="number"
                          step={0.1}
                          value={round2(bodyPos[idx])}
                          onChange={(e) => updateBodyEditAxis('pos', idx as 0 | 1 | 2, Number(e.target.value) || 0)}
                          className="w-12 rounded border border-white/10 bg-[#0d121a] px-1 py-0.5 text-left font-mono text-[10px] tabular-nums text-slate-200 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-300">زاوية الدوران (°)</div>
                    {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                      <div key={axis} className="flex items-center gap-2">
                        <span className="w-4 text-[11px] font-bold text-slate-400">{axis}</span>
                        <input
                          type="range"
                          min={-120}
                          max={120}
                          step={1}
                          value={bodyRot[idx]}
                          onChange={(e) => updateBodyEditAxis('rot', idx as 0 | 1 | 2, Number(e.target.value))}
                          className="h-1 flex-1 cursor-pointer accent-amber-500"
                        />
                        <input
                          type="number"
                          step={5}
                          value={Math.round(bodyRot[idx])}
                          onChange={(e) => updateBodyEditAxis('rot', idx as 0 | 1 | 2, Number(e.target.value) || 0)}
                          className="w-12 rounded border border-white/10 bg-[#0d121a] px-1 py-0.5 text-left font-mono text-[10px] tabular-nums text-slate-200 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
                    {mirrorParentKey(activeParentPart) !== activeParentPart && (
                      <button
                        onClick={mirrorBodyEditToOpposite}
                        className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                      >
                        <FlipHorizontal2 className="h-3.5 w-3.5" />
                        <span>نسخ التعديل للجهة المقابلة</span>
                      </button>
                    )}
                    <button
                      onClick={resetCurrentBodyPart}
                      className="cursor-pointer rounded-lg border border-white/10 bg-white/5 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-white/12 hover:text-white"
                    >
                      تصفير هذا الجزء
                    </button>
                    <button
                      onClick={resetAllBodyEdits}
                      className="cursor-pointer rounded-lg py-1 text-[10px] font-semibold text-slate-400 hover:text-rose-200"
                    >
                      تصفير كل تعديلات الجسم
                    </button>
                  </div>
                </div>
              ))}

            {inspectorTab === 'material' &&
              (selectedPart ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-400">الطبقة</div>
                    <div className="flex gap-1 rounded-lg bg-[#0d121a] p-1">
                      {LAYER_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          onClick={() => updateSelected({ layer: opt.id }, true)}
                          className={`flex-1 cursor-pointer rounded-md py-1 text-[11px] font-semibold transition-colors ${
                            selectedPart.layer === opt.id
                              ? 'bg-white/15 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-slate-400">اللون</span>
                      <input
                        type="color"
                        value={selectedPart.color}
                        onChange={(e) => updateSelected({ color: e.target.value })}
                        className="h-6 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
                      />
                    </div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {CUSTOM_COLOR_SWATCHES.map((sw) => (
                        <button
                          key={sw.color}
                          title={sw.label}
                          onClick={() => updateSelected({ color: sw.color }, true)}
                          className={`h-7 cursor-pointer rounded-md border transition-transform hover:scale-105 ${
                            selectedPart.color.toLowerCase() === sw.color.toLowerCase()
                              ? 'border-amber-400 ring-1 ring-amber-400'
                              : 'border-white/15'
                          }`}
                          style={{ backgroundColor: sw.color }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">الخشونة</span>
                      <span className="font-mono tabular-nums text-slate-300">
                        {selectedPart.roughness.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.02}
                      value={selectedPart.roughness}
                      onChange={(e) => updateSelected({ roughness: Number(e.target.value) })}
                      className="h-1 w-full cursor-pointer accent-amber-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">المعدنية</span>
                      <span className="font-mono tabular-nums text-slate-300">
                        {selectedPart.metalness.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={selectedPart.metalness}
                      onChange={(e) => updateSelected({ metalness: Number(e.target.value) })}
                      className="h-1 w-full cursor-pointer accent-amber-500"
                    />
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-slate-400">
                  اختر قطعة لتعديل خامتها ولونها.
                </div>
              ))}
          </div>

          <div className="flex flex-col gap-1.5 border-t border-white/10 p-3">
            {design.parts.length > 0 && (
              <button
                onClick={handleClearParts}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/12 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>مسح جميع القطع</span>
              </button>
            )}
            <button
              onClick={handleRestoreOriginal}
              className="cursor-pointer rounded-lg py-1.5 text-[11px] font-medium text-slate-400 transition-colors hover:bg-white/5 hover:text-rose-200"
            >
              استعادة العملاق الأصلي داخل اللعبة
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
