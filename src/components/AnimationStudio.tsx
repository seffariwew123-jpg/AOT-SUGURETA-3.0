import {
  Bone,
  Box,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  FlipHorizontal2,
  Globe,
  KeyRound,
  Layers,
  Move,
  Pause,
  Play,
  Redo2,
  Repeat,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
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
  AnimCharacterType,
  AnimKeyframe,
  BoneTrackKey,
  BoneTransform,
  CopiedKeyframeItem,
  CustomAnimClip,
  ZERO_BONE,
  buildRealScoutPoseParams,
  buildRealTitanPoseParams,
  captureRealKeyframes,
  clearCustomAnimation,
  clipMatchesCategory,
  closeLoopKeyframes,
  copyClipContentToTarget,
  deleteKeyframeBone,
  deleteKeyframesBulk,
  getBonesForCharacter,
  getMergedAnimations,
  loadCustomAnimations,
  mirrorPoseLR,
  moveKeyframesBulk,
  pasteKeyframesAtTime,
  sampleClipPose,
  saveCustomAnimations,
  upsertFullPoseKeyframe,
  upsertKeyframeBone,
} from '../game/customAnimations';
import { createFemaleTitanRig } from '../game/femaleTitan';
import { ScoutRig, createScoutRig } from '../game/scout';
import { TextureSet, createProceduralTextures } from '../game/textures';
import { TitanRig, createTitanRig } from '../game/titan';
import { TitanType } from '../game/types';

interface AnimationStudioProps {
  initialTitanType: TitanType;
  onClose: () => void;
}

const CHAR_TABS: Array<{ id: AnimCharacterType; label: string }> = [
  { id: 'attack', label: 'المهاجم' },
  { id: 'female', label: 'الأنثى' },
  { id: 'armored', label: 'المدرّع' },
  { id: 'human', label: 'البشري' },
];

const CAT_LABELS: Record<CustomAnimClip['category'] | 'all', string> = {
  all: 'الكل',
  move: 'حركة',
  grab: 'إمساك',
  combat: 'قتال',
  ability: 'قدرات',
  crawl: 'زحف',
  state: 'حالات',
};

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2];
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const MAX_HISTORY = 60;
const TRACK_ROW_H = 26;
const makeKfId = (bone: BoneTrackKey, time: number) => `${bone}::${time.toFixed(3)}`;
const parseKfId = (id: string): { bone: BoneTrackKey; time: number } | null => {
  const sep = id.indexOf('::');
  if (sep < 0) return null;
  const bone = id.slice(0, sep) as BoneTrackKey;
  const time = Number(id.slice(sep + 2));
  if (!Number.isFinite(time)) return null;
  return { bone, time };
};
interface HistoryEntry {
  clip: CustomAnimClip;
  wasEdited: boolean;
}
interface MarqueeBox {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  additive: boolean;
  baseSelected: Set<string>;
}
interface BoneDragStart {
  key: BoneTrackKey;
  obj: THREE.Object3D;
  startRot: THREE.Euler;
  startPos: THREE.Vector3;
  startWorldQuat: THREE.Quaternion;
  startWorldPos: THREE.Vector3;
  parentWorldQuatInv: THREE.Quaternion;
  parentWorldMatInv: THREE.Matrix4;
  prevVal: BoneTransform;
}
interface KfDragState {
  startX: number;
  baseClip: CustomAnimClip;
  baseWasEdited: boolean;
  items: Array<{ bone: BoneTrackKey; fromTime: number }>;
  anchorBone: BoneTrackKey;
  anchorTime: number;
  moved: boolean;
  lastDeltaFrames: number;
  additive: boolean;
  isSummary?: boolean;
}

function getCameraPresetForChar(
  char: AnimCharacterType,
  preset: 'front' | 'side' | 'back' | 'full'
): { pos: [number, number, number]; target: [number, number, number] } {
  if (char === 'human') {
    if (preset === 'side') return { pos: [5.4, 2.0, 0], target: [0, 1.45, 0] };
    if (preset === 'back') return { pos: [0, 2.2, 5.4], target: [0, 1.45, 0] };
    if (preset === 'full') return { pos: [3.2, 2.5, -5.2], target: [0, 1.45, 0] };
    return { pos: [0, 2.0, -5.4], target: [0, 1.45, 0] };
  }
  if (preset === 'side') return { pos: [68, 25, 0], target: [0, 22, 0] };
  if (preset === 'back') return { pos: [0, 28, 72], target: [0, 22, 0] };
  if (preset === 'full') return { pos: [38, 34, -76], target: [0, 22, 0] };
  return { pos: [0, 26, -72], target: [0, 22, 0] };
}

export function AnimationStudio({ initialTitanType, onClose }: AnimationStudioProps) {
  const [overrides, setOverrides] = useState<Record<string, CustomAnimClip>>(() => loadCustomAnimations());
  const [activeChar, setActiveChar] = useState<AnimCharacterType>(initialTitanType);
  const [catFilter, setCatFilter] = useState<CustomAnimClip['category'] | 'all'>('all');
  const [clipSearch, setClipSearch] = useState('');
  const [selectedClipId, setSelectedClipId] = useState<string>(`${initialTitanType}_idle`);
  const [selectedBone, setSelectedBone] = useState<BoneTrackKey>('rShoulder');
  const [selectedBones, setSelectedBones] = useState<BoneTrackKey[]>(['rShoulder']);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showBones, setShowBones] = useState(true);
  const [gizmoMode, setGizmoMode] = useState<'rotate' | 'translate'>('rotate');
  const [gizmoSpace, setGizmoSpace] = useState<'local' | 'world'>('local');
  const [copiedPose, setCopiedPose] = useState<Record<BoneTrackKey, BoneTransform> | null>(null);
  const [copiedKeyframes, setCopiedKeyframes] = useState<CopiedKeyframeItem[]>([]);
  const [fullCopiedClip, setFullCopiedClip] = useState<CustomAnimClip | null>(null);
  const [showFullCopyMenu, setShowFullCopyMenu] = useState(false);
  const [kfDragBadge, setKfDragBadge] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [autoKey, setAutoKey] = useState(true);
  // Real captured keyframes baked directly from the active rig's live updatePose()!
  const [bakedKeyframes, setBakedKeyframes] = useState<Record<string, AnimKeyframe[]>>({});
  const [rigTick, setRigTick] = useState(0);
  // Undo / Redo per clip
  const [undoStacks, setUndoStacks] = useState<Record<string, HistoryEntry[]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<string, HistoryEntry[]>>({});
  // Roblox-style multi-select keyframes
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [marquee, setMarquee] = useState<MarqueeBox | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const tracksScrollRef = useRef<HTMLDivElement | null>(null);
  const tracksGridRef = useRef<HTMLDivElement | null>(null);
  const isScrubbingRef = useRef(false);
  const isGizmoDraggingRef = useRef(false);
  const gizmoDidChangeRef = useRef(false);
  const gizmoDragSnapshotRef = useRef<HistoryEntry | null>(null);
  const gizmoBoneStartsRef = useRef<BoneDragStart[]>([]);
  const kfDragRef = useRef<KfDragState | null>(null);
  const copiedKeyframesRef = useRef<CopiedKeyframeItem[]>([]);
  const selectedKeysRef = useRef<Set<string>>(new Set());
  const lastSliderUndoAtRef = useRef(0);
  const marqueeRef = useRef<MarqueeBox | null>(null);
  const overridesRef = useRef(overrides);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const texRef = useRef<TextureSet | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);
  const tcRef = useRef<TransformControls | null>(null);
  const titanRigRef = useRef<TitanRig | null>(null);
  const scoutRigRef = useRef<ScoutRig | null>(null);
  const boneGroupRef = useRef<THREE.Group | null>(null);
  const boneMeshesRef = useRef<Map<BoneTrackKey, THREE.Mesh>>(new Map());
  const boneRestPosRef = useRef<Map<BoneTrackKey, [number, number, number]>>(new Map());
  const floorGridRef = useRef<THREE.GridHelper | null>(null);
  const axesRef = useRef<THREE.AxesHelper | null>(null);

  const playingRef = useRef(playing);
  const speedRef = useRef(speed);
  const timeRef = useRef(currentTime);
  const charRef = useRef(activeChar);
  const selectedBoneRef = useRef(selectedBone);
  const selectedBonesRef = useRef<BoneTrackKey[]>(selectedBones);
  const showBonesRef = useRef(showBones);
  const gizmoModeRef = useRef(gizmoMode);
  const gizmoSpaceRef = useRef(gizmoSpace);
  const autoKeyRef = useRef(autoKey);
  const livePoseRef = useRef<Record<BoneTrackKey, BoneTransform>>({} as Record<BoneTrackKey, BoneTransform>);
  const wasPlayingRef = useRef(false);
  const rigTickRef = useRef(0);
  const appliedStateRef = useRef<{
    clipId: string;
    char: AnimCharacterType;
    time: number;
    edited: boolean;
    rigTick: number;
  } | null>(null);

  const toast = useCallback((msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((prev) => (prev === msg ? null : prev));
    }, 1800);
  }, []);

  const allClips = useMemo(() => getMergedAnimations(overrides), [overrides]);
  const charClips = useMemo(
    () => allClips.filter((c) => c.character === activeChar),
    [allClips, activeChar]
  );
  const filteredClips = useMemo(() => {
    const q = clipSearch.trim().toLowerCase();
    return charClips.filter((c) => {
      if (!clipMatchesCategory(c, catFilter)) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.actionId.toLowerCase().includes(q);
    });
  }, [charClips, catFilter, clipSearch]);

  // Merge live-baked real keyframes into unedited clips so the Dope Sheet always shows the REAL game curves!
  const activeClip = useMemo<CustomAnimClip>(() => {
    const base = allClips.find((c) => c.id === selectedClipId) ?? charClips[0] ?? allClips[0];
    if (base.isUserEdited) return base;
    const baked = bakedKeyframes[base.id];
    return baked ? { ...base, keyframes: baked } : base;
  }, [allClips, bakedKeyframes, charClips, selectedClipId]);

  const activeClipRef = useRef<CustomAnimClip>(activeClip);
  const bonesMeta = useMemo(() => getBonesForCharacter(activeChar), [activeChar]);

  const currentPose = useMemo(
    () => sampleClipPose(activeClip, currentTime, activeChar),
    [activeClip, currentTime, activeChar]
  );

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);
  useEffect(() => {
    timeRef.current = currentTime;
  }, [currentTime]);
  useEffect(() => {
    charRef.current = activeChar;
  }, [activeChar]);
  useEffect(() => {
    selectedBoneRef.current = selectedBone;
  }, [selectedBone]);
  useEffect(() => {
    selectedBonesRef.current = selectedBones;
  }, [selectedBones]);
  useEffect(() => {
    showBonesRef.current = showBones;
  }, [showBones]);
  useEffect(() => {
    gizmoModeRef.current = gizmoMode;
  }, [gizmoMode]);
  useEffect(() => {
    gizmoSpaceRef.current = gizmoSpace;
  }, [gizmoSpace]);
  useEffect(() => {
    autoKeyRef.current = autoKey;
  }, [autoKey]);
  useEffect(() => {
    activeClipRef.current = activeClip;
  }, [activeClip]);
  useEffect(() => {
    livePoseRef.current = currentPose;
  }, [currentPose]);
  useEffect(() => {
    overridesRef.current = overrides;
  }, [overrides]);
  useEffect(() => {
    marqueeRef.current = marquee;
  }, [marquee]);
  useEffect(() => {
    copiedKeyframesRef.current = copiedKeyframes;
  }, [copiedKeyframes]);
  useEffect(() => {
    selectedKeysRef.current = selectedKeys;
  }, [selectedKeys]);
  useEffect(() => {
    rigTickRef.current = rigTick;
    appliedStateRef.current = null;
  }, [rigTick]);

  // Whenever activeChar or activeClip changes (and it's unedited), capture REAL live keyframes from the rig!
  useEffect(() => {
    if (activeClip.isUserEdited) return;
    if (bakedKeyframes[activeClip.id]) return;
    const tRig = titanRigRef.current;
    const sRig = scoutRigRef.current;
    if (activeChar === 'human' ? !sRig : !tRig) return;

    const isFastSpin =
      activeChar === 'human' &&
      (activeClip.actionId.startsWith('airHoriz') ||
        activeClip.actionId === 'airVert' ||
        activeClip.actionId.startsWith('slideSpin'));
    const sampleCount = isFastSpin ? 33 : activeClip.loop ? 17 : 13;

    const captured = captureRealKeyframes(activeChar, activeClip, tRig, sRig, sampleCount);
    if (captured.length > 0) {
      setBakedKeyframes((prev) => ({ ...prev, [activeClip.id]: captured }));
    }
    if (activeChar === 'human' && sRig) {
      sRig.resetPoseState?.();
    }
    appliedStateRef.current = null;
  }, [activeChar, activeClip, bakedKeyframes, rigTick]);

  const cloneClip = (c: CustomAnimClip): CustomAnimClip => ({
    ...c,
    keyframes: c.keyframes.map((k) => ({ time: k.time, bones: { ...k.bones } })),
  });

  const pushUndoEntry = useCallback((clipId: string, entry: HistoryEntry) => {
    setUndoStacks((prev) => {
      const list = prev[clipId] ?? [];
      const next = [...list, entry].slice(-MAX_HISTORY);
      return { ...prev, [clipId]: next };
    });
    setRedoStacks((prev) => ({ ...prev, [clipId]: [] }));
  }, []);

  const updateClip = useCallback(
    (next: CustomAnimClip, opts?: { skipUndo?: boolean; coalesceSlider?: boolean }) => {
      const curClip = activeClipRef.current;
      const curWasEdited = Boolean(overridesRef.current[curClip.id]);
      if (!opts?.skipUndo) {
        const now = performance.now();
        const shouldCoalesce = Boolean(opts?.coalesceSlider && now - lastSliderUndoAtRef.current < 450);
        if (!shouldCoalesce) {
          pushUndoEntry(curClip.id, { clip: cloneClip(curClip), wasEdited: curWasEdited });
        }
        if (opts?.coalesceSlider) {
          lastSliderUndoAtRef.current = now;
        } else {
          lastSliderUndoAtRef.current = 0;
        }
      }
      const updated = {
        ...overridesRef.current,
        [next.id]: { ...next, isUserEdited: true, updatedAt: Date.now() },
      };
      overridesRef.current = updated;
      saveCustomAnimations(updated);
      setOverrides(updated);
      appliedStateRef.current = null;
    },
    [pushUndoEntry]
  );

  const canUndo = (undoStacks[activeClip.id]?.length ?? 0) > 0;
  const canRedo = (redoStacks[activeClip.id]?.length ?? 0) > 0;

  const handleUndo = useCallback(() => {
    const id = activeClipRef.current.id;
    const stack = undoStacks[id] ?? [];
    if (stack.length === 0) return;
    const entry = stack[stack.length - 1];
    const currentSnapshot: HistoryEntry = {
      clip: cloneClip(activeClipRef.current),
      wasEdited: Boolean(overridesRef.current[id]),
    };
    setUndoStacks((prev) => ({ ...prev, [id]: stack.slice(0, -1) }));
    setRedoStacks((prev) => ({ ...prev, [id]: [...(prev[id] ?? []), currentSnapshot].slice(-MAX_HISTORY) }));
    const updated = { ...overridesRef.current };
    if (entry.wasEdited) {
      updated[id] = { ...entry.clip, isUserEdited: true };
    } else {
      delete updated[id];
    }
    overridesRef.current = updated;
    saveCustomAnimations(updated);
    setOverrides(updated);
    setSelectedKeys(new Set());
    appliedStateRef.current = null;
    toast('تم التراجع (Undo)');
  }, [toast, undoStacks]);

  const handleRedo = useCallback(() => {
    const id = activeClipRef.current.id;
    const stack = redoStacks[id] ?? [];
    if (stack.length === 0) return;
    const entry = stack[stack.length - 1];
    const currentSnapshot: HistoryEntry = {
      clip: cloneClip(activeClipRef.current),
      wasEdited: Boolean(overridesRef.current[id]),
    };
    setRedoStacks((prev) => ({ ...prev, [id]: stack.slice(0, -1) }));
    setUndoStacks((prev) => ({ ...prev, [id]: [...(prev[id] ?? []), currentSnapshot].slice(-MAX_HISTORY) }));
    const updated = { ...overridesRef.current };
    if (entry.wasEdited) {
      updated[id] = { ...entry.clip, isUserEdited: true };
    } else {
      delete updated[id];
    }
    overridesRef.current = updated;
    saveCustomAnimations(updated);
    setOverrides(updated);
    setSelectedKeys(new Set());
    appliedStateRef.current = null;
    toast('تمت الإعادة (Redo)');
  }, [redoStacks, toast]);

  const jumpCamera = useCallback(
    (preset: 'front' | 'side' | 'back' | 'full', targetChar: AnimCharacterType = activeChar) => {
      const cam = cameraRef.current;
      const orb = orbitRef.current;
      if (!cam || !orb) return;
      const cfg = getCameraPresetForChar(targetChar, preset);
      cam.position.set(...cfg.pos);
      orb.target.set(...cfg.target);
      orb.update();
    },
    [activeChar]
  );

  const handleSelectChar = useCallback(
    (char: AnimCharacterType) => {
      setPlaying(false);
      setActiveChar(char);
      setCatFilter('all');
      setSelectedClipId(`${char}_idle`);
      setCurrentTime(0);
      timeRef.current = 0;
      appliedStateRef.current = null;
      const validBones = getBonesForCharacter(char);
      const validSet = new Set(validBones.map((b) => b.key));
      const nextList = selectedBonesRef.current.filter((k) => validSet.has(k));
      if (nextList.length > 0) {
        setSelectedBones(nextList);
        if (!validSet.has(selectedBone)) setSelectedBone(nextList[nextList.length - 1]);
      } else {
        setSelectedBone('rShoulder');
        setSelectedBones(['rShoulder']);
      }
      setSelectedKeys(new Set());
      jumpCamera('front', char);
    },
    [jumpCamera, selectedBone]
  );

  const selectBone = useCallback((bone: BoneTrackKey, additive = false) => {
    if (!additive) {
      setSelectedBone(bone);
      setSelectedBones([bone]);
      selectedBoneRef.current = bone;
      selectedBonesRef.current = [bone];
      return;
    }
    const prev = selectedBonesRef.current;
    if (prev.includes(bone)) {
      if (prev.length <= 1) return;
      const next = prev.filter((k) => k !== bone);
      const nextPrimary = selectedBoneRef.current === bone ? next[next.length - 1] : selectedBoneRef.current;
      selectedBonesRef.current = next;
      selectedBoneRef.current = nextPrimary;
      setSelectedBones(next);
      setSelectedBone(nextPrimary);
    } else {
      const next = [...prev, bone];
      selectedBonesRef.current = next;
      selectedBoneRef.current = bone;
      setSelectedBones(next);
      setSelectedBone(bone);
    }
  }, []);

  const handleSelectClip = useCallback((clip: CustomAnimClip) => {
    setSelectedClipId(clip.id);
    setSelectedKeys(new Set());
    setCurrentTime(0);
    timeRef.current = 0;
    setPlaying(false);
    appliedStateRef.current = null;
  }, []);

  const handleBoneSlider = useCallback(
    (axis: 'rx' | 'ry' | 'rz' | 'px' | 'py' | 'pz', value: number) => {
      setPlaying(false);
      const targets = selectedBones.length > 0 ? selectedBones : [selectedBone];
      const primaryCur = currentPose[selectedBone] ?? ZERO_BONE;
      const isPos = axis === 'px' || axis === 'py' || axis === 'pz';
      const pIdx = axis === 'px' ? 0 : axis === 'py' ? 1 : 2;
      const primaryBase = isPos
        ? (primaryCur[axis] ?? boneRestPosRef.current.get(selectedBone)?.[pIdx] ?? 0)
        : primaryCur[axis];
      const delta = value - primaryBase;

      const nextLive = { ...livePoseRef.current };
      let nextClip = activeClip;
      for (const bk of targets) {
        const cur = currentPose[bk] ?? ZERO_BONE;
        const base = isPos
          ? (cur[axis] ?? boneRestPosRef.current.get(bk)?.[pIdx] ?? 0)
          : cur[axis];
        const rawNext = bk === selectedBone ? value : base + delta;
        const nextAxisVal = isPos ? round2(rawNext) : THREE.MathUtils.clamp(round1(rawNext), -180, 180);
        const nextVal: BoneTransform = { ...cur, [axis]: nextAxisVal };
        nextLive[bk] = nextVal;
        nextClip = upsertKeyframeBone(nextClip, currentTime, bk, nextVal);
      }
      livePoseRef.current = nextLive;
      updateClip(nextClip, { coalesceSlider: true });
    },
    [activeClip, currentPose, currentTime, selectedBone, selectedBones, updateClip]
  );

  const handleInsertKey = useCallback(() => {
    const targets = selectedBones.length > 0 ? selectedBones : [selectedBone];
    let nextClip = activeClip;
    for (const bk of targets) {
      const val = livePoseRef.current[bk] ?? currentPose[bk] ?? ZERO_BONE;
      nextClip = upsertKeyframeBone(nextClip, currentTime, bk, val);
    }
    updateClip(nextClip);
    if (targets.length > 1) {
      toast(`تم حفظ مفتاح لـ ${targets.length} عظام`);
    } else {
      toast(`تم حفظ مفتاح ${bonesMeta.find((b) => b.key === selectedBone)?.label ?? selectedBone}`);
    }
  }, [activeClip, bonesMeta, currentPose, currentTime, selectedBone, selectedBones, toast, updateClip]);

  const handleKeyAllBones = useCallback(() => {
    updateClip(upsertFullPoseKeyframe(activeClip, currentTime, livePoseRef.current));
    toast('تم تثبيت جميع العظام في هذا الإطار');
  }, [activeClip, currentTime, toast, updateClip]);

  const handleDeleteSelectedKeys = useCallback(() => {
    if (selectedKeys.size === 0) return;
    const targets: Array<{ bone: BoneTrackKey; time: number }> = [];
    selectedKeys.forEach((id) => {
      const parsed = parseKfId(id);
      if (parsed) targets.push(parsed);
    });
    if (targets.length === 0) return;
    const next = deleteKeyframesBulk(activeClip, targets);
    updateClip(next);
    setSelectedKeys(new Set());
    toast(`تم حذف ${targets.length} مفتاح`);
  }, [activeClip, selectedKeys, toast, updateClip]);

  const handleSelectAllKeys = useCallback(() => {
    const next = new Set<string>();
    for (const kf of activeClip.keyframes) {
      for (const bm of bonesMeta) {
        if (kf.bones[bm.key]) next.add(makeKfId(bm.key, kf.time));
      }
    }
    setSelectedKeys(next);
  }, [activeClip.keyframes, bonesMeta]);

  const handleDeleteKey = useCallback(() => {
    if (selectedKeys.size > 0) {
      handleDeleteSelectedKeys();
      return;
    }
    const targets = selectedBones.length > 0 ? selectedBones : [selectedBone];
    let next = activeClip;
    for (const bk of targets) {
      next = deleteKeyframeBone(next, currentTime, bk);
    }
    updateClip(next);
    toast(targets.length > 1 ? `تم حذف مفاتيح ${targets.length} عظام` : 'تم حذف المفتاح من هذا الإطار');
  }, [activeClip, currentTime, handleDeleteSelectedKeys, selectedBone, selectedBones, selectedKeys.size, toast, updateClip]);

  const handleResetBone = useCallback(() => {
    setPlaying(false);
    const targets = selectedBones.length > 0 ? selectedBones : [selectedBone];
    const nextLive = { ...livePoseRef.current };
    let nextClip = activeClip;
    for (const bk of targets) {
      const rest = boneRestPosRef.current.get(bk);
      const z: BoneTransform = rest
        ? { rx: 0, ry: 0, rz: 0, px: rest[0], py: rest[1], pz: rest[2] }
        : { rx: 0, ry: 0, rz: 0, py: 0 };
      nextLive[bk] = z;
      nextClip = upsertKeyframeBone(nextClip, currentTime, bk, z);
    }
    livePoseRef.current = nextLive;
    updateClip(nextClip);
  }, [activeClip, currentTime, selectedBone, selectedBones, updateClip]);

  const handleMirrorPose = useCallback(() => {
    setPlaying(false);
    const mirrored = mirrorPoseLR(livePoseRef.current, activeChar);
    livePoseRef.current = mirrored;
    updateClip(upsertFullPoseKeyframe(activeClip, currentTime, mirrored));
    toast('تم عكس الوضعية (يسار ⇄ يمين)');
  }, [activeChar, activeClip, currentTime, toast, updateClip]);

  const handleCopyPose = useCallback(() => {
    const snap = {} as Record<BoneTrackKey, BoneTransform>;
    for (const k of Object.keys(currentPose) as BoneTrackKey[]) {
      snap[k] = { ...currentPose[k] };
    }
    setCopiedPose(snap);
    toast('تم نسخ الوضعية الحالية');
  }, [currentPose, toast]);

  const handlePastePose = useCallback(() => {
    if (!copiedPose) return;
    setPlaying(false);
    livePoseRef.current = copiedPose;
    updateClip(upsertFullPoseKeyframe(activeClip, currentTime, copiedPose));
    toast('تم لصق الوضعية');
  }, [activeClip, copiedPose, currentTime, toast, updateClip]);

  const handleResetClip = useCallback(() => {
    const curWasEdited = Boolean(overridesRef.current[activeClip.id]);
    if (curWasEdited) {
      pushUndoEntry(activeClip.id, { clip: cloneClip(activeClip), wasEdited: true });
    }
    const nextOv = clearCustomAnimation(activeClip.id);
    overridesRef.current = nextOv;
    setOverrides(nextOv);
    setBakedKeyframes((prev) => {
      const copy = { ...prev };
      delete copy[activeClip.id];
      return copy;
    });
    setSelectedKeys(new Set());
    setCurrentTime(0);
    timeRef.current = 0;
    setPlaying(false);
    appliedStateRef.current = null;
    toast('تمت استعادة الحركة الحقيقية من اللعبة');
  }, [activeClip, pushUndoEntry, toast]);

  const handleCopyKeyframes = useCallback(() => {
    const clip = activeClipRef.current;
    const sel = selectedKeysRef.current;
    const eps = 0.015;
    const gathered: Array<{ bone: BoneTrackKey; time: number; value: BoneTransform }> = [];

    if (sel.size > 0) {
      sel.forEach((id) => {
        const parsed = parseKfId(id);
        if (!parsed) return;
        const kf = clip.keyframes.find((k) => Math.abs(k.time - parsed.time) <= eps);
        const val = kf?.bones[parsed.bone];
        if (kf && val) {
          gathered.push({ bone: parsed.bone, time: kf.time, value: { ...val } });
        }
      });
    } else {
      // Fallback: copy current frame's keys (or full live pose at current playhead)
      const kfAtHead = clip.keyframes.find((k) => Math.abs(k.time - timeRef.current) <= 0.025);
      if (kfAtHead) {
        for (const bk of Object.keys(kfAtHead.bones) as BoneTrackKey[]) {
          const val = kfAtHead.bones[bk];
          if (val) gathered.push({ bone: bk, time: kfAtHead.time, value: { ...val } });
        }
      } else {
        for (const bm of getBonesForCharacter(charRef.current)) {
          const val = livePoseRef.current[bm.key] ?? ZERO_BONE;
          gathered.push({ bone: bm.key, time: timeRef.current, value: { ...val } });
        }
      }
    }

    if (gathered.length === 0) {
      toast('لا توجد مفاتيح للنسخ');
      return;
    }
    const minT = Math.min(...gathered.map((g) => g.time));
    const items: CopiedKeyframeItem[] = gathered.map((g) => ({
      bone: g.bone,
      dt: Math.max(0, Math.round((g.time - minT) * 30) / 30),
      value: g.value,
    }));
    setCopiedKeyframes(items);
    copiedKeyframesRef.current = items;
    toast(`تم نسخ ${items.length} مفتاح (Ctrl+V للصق)`);
  }, [toast]);

  const handlePasteKeyframes = useCallback(() => {
    const items = copiedKeyframesRef.current;
    if (items.length === 0) {
      toast('انسخ مفاتيح أولاً بـ Ctrl+C');
      return;
    }
    setPlaying(false);
    const clip = activeClipRef.current;
    const { clip: nextClip, pastedIds } = pasteKeyframesAtTime(
      clip,
      items,
      timeRef.current,
      charRef.current
    );
    updateClip(nextClip);
    const newSel = new Set(pastedIds.map((p) => makeKfId(p.bone, p.time)));
    setSelectedKeys(newSel);
    toast(`تم لصق ${pastedIds.length} مفتاح عند إطار ${Math.round(timeRef.current * 30)}`);
  }, [toast, updateClip]);

  const handleNudgeSelectedKeyframes = useCallback(
    (deltaFrames: number) => {
      setPlaying(false);
      const sel = selectedKeysRef.current;
      if (sel.size === 0) {
        const nextT = THREE.MathUtils.clamp(
          Math.round((timeRef.current + deltaFrames / 30) * 30) / 30,
          0,
          activeClipRef.current.duration
        );
        setCurrentTime(nextT);
        timeRef.current = nextT;
        return;
      }
      const moves: Array<{ bone: BoneTrackKey; fromTime: number; toTime: number }> = [];
      sel.forEach((id) => {
        const parsed = parseKfId(id);
        if (parsed) {
          moves.push({
            bone: parsed.bone,
            fromTime: parsed.time,
            toTime: parsed.time + deltaFrames / 30,
          });
        }
      });
      if (moves.length === 0) return;
      const { clip: nextClip, newIds } = moveKeyframesBulk(activeClipRef.current, moves);
      updateClip(nextClip);
      setSelectedKeys(new Set(newIds.map((n) => makeKfId(n.bone, n.time))));
    },
    [updateClip]
  );

  const handleFullCopyClip = useCallback(() => {
    const snap = cloneClip(activeClipRef.current);
    setFullCopiedClip(snap);
    toast(`تم النسخ الكامل لـ: ${snap.name}`);
  }, [toast]);

  const handleFullPasteToActive = useCallback(() => {
    if (!fullCopiedClip) {
      toast('انسخ أنيميشن بالكامل أولاً');
      return;
    }
    setPlaying(false);
    const merged = copyClipContentToTarget(fullCopiedClip, activeClipRef.current);
    updateClip(merged);
    setCurrentTime(0);
    timeRef.current = 0;
    setSelectedKeys(new Set());
    setShowFullCopyMenu(false);
    toast(`تم لصق "${fullCopiedClip.name}" على "${merged.name}"`);
  }, [fullCopiedClip, toast, updateClip]);

  const handleApplyFullCopyToTitans = useCallback(
    (targets: Array<'attack' | 'female' | 'armored'>) => {
      const source = fullCopiedClip ?? cloneClip(activeClipRef.current);
      if (!fullCopiedClip) setFullCopiedClip(source);
      const mergedAll = getMergedAnimations(overridesRef.current);
      const nextOv = { ...overridesRef.current };
      let appliedCount = 0;
      for (const tChar of targets) {
        const targetClip = mergedAll.find(
          (c) => c.character === tChar && c.actionId === source.actionId
        );
        if (!targetClip) continue;
        const prevWasEdited = Boolean(nextOv[targetClip.id]);
        pushUndoEntry(targetClip.id, { clip: cloneClip(targetClip), wasEdited: prevWasEdited });
        nextOv[targetClip.id] = copyClipContentToTarget(source, targetClip);
        appliedCount++;
      }
      if (appliedCount === 0) {
        toast('لا يوجد نفس اسم الحركة لدى العمالقة المختارين — افتح الحركة المطلوبة واضغط لصق كامل');
        return;
      }
      overridesRef.current = nextOv;
      saveCustomAnimations(nextOv);
      setOverrides(nextOv);
      appliedStateRef.current = null;
      setShowFullCopyMenu(false);
      toast(`تم تطبيق "${source.name}" على ${appliedCount} من العمالقة مباشرة!`);
    },
    [fullCopiedClip, pushUndoEntry, toast]
  );

  const handleSaveAll = useCallback(() => {
    const clip = activeClipRef.current;
    const latest: Record<string, CustomAnimClip> = { ...overridesRef.current };
    // Always persist the active clip if it is edited or has keyframes so Save never drops work
    if (clip && (clip.isUserEdited || latest[clip.id] || clip.keyframes.length > 0)) {
      latest[clip.id] = {
        ...cloneClip(clip),
        isUserEdited: true,
        updatedAt: Date.now(),
      };
    }
    overridesRef.current = latest;
    const ok = saveCustomAnimations(latest);
    setOverrides(latest);
    appliedStateRef.current = null;
    if (ok) {
      toast('تم حفظ الأنيميشن وتطبيقه على الشخصية ✓');
    } else {
      toast('تعذر الحفظ — مساحة التخزين ممتلئة أو محظورة');
    }
  }, [toast]);

  const handleImportJson = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (parsed && typeof parsed === 'object') {
            const curId = activeClipRef.current.id;
            if (parsed[curId]) {
              pushUndoEntry(curId, {
                clip: cloneClip(activeClipRef.current),
                wasEdited: Boolean(overridesRef.current[curId]),
              });
            }
            const normalized: Record<string, CustomAnimClip> = {};
            for (const [k, v] of Object.entries(parsed)) {
              if (v && typeof v === 'object') {
                normalized[k] = { ...(v as CustomAnimClip), isUserEdited: true };
              }
            }
            const merged = { ...overridesRef.current, ...normalized };
            overridesRef.current = merged;
            saveCustomAnimations(merged);
            setOverrides(merged);
            setPlaying(false);
            setCurrentTime(0);
            timeRef.current = 0;
            appliedStateRef.current = null;
            toast('تم استيراد الأنيميشنز وتحديث الشخصيات');
          }
        } catch {
          toast('ملف JSON غير صالح');
        }
      };
      reader.readAsText(f);
      e.target.value = '';
    },
    [pushUndoEntry, toast]
  );

  const jumpKeyframe = useCallback(
    (dir: -1 | 1) => {
      const times = [...new Set(activeClip.keyframes.map((k) => k.time))].sort((a, b) => a - b);
      if (times.length === 0) return;
      setPlaying(false);
      if (dir > 0) {
        const next = times.find((t) => t > currentTime + 0.02);
        const target = next ?? times[0];
        setCurrentTime(target);
        timeRef.current = target;
      } else {
        const prevs = times.filter((t) => t < currentTime - 0.02);
        const target = prevs.length > 0 ? prevs[prevs.length - 1] : times[times.length - 1];
        setCurrentTime(target);
        timeRef.current = target;
      }
    },
    [activeClip.keyframes, currentTime]
  );

  const togglePlay = useCallback(() => {
    setPlaying((prev) => {
      if (prev) return false;
      const dur = activeClipRef.current.duration;
      if (dur > 0.01 && timeRef.current >= dur - 0.02) {
        timeRef.current = 0;
        setCurrentTime(0);
      }
      return true;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        handleSelectAllKeys();
        return;
      }
      if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopyKeyframes();
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handlePasteKeyframes();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedKeys.size > 0) {
          e.preventDefault();
          handleDeleteSelectedKeys();
        }
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        handleInsertKey();
      } else if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        setGizmoSpace((s) => {
          const next = s === 'local' ? 'world' : 'local';
          toast(next === 'local' ? 'محور التعديل: محلي (Local)' : 'محور التعديل: عام (World)');
          return next;
        });
      } else if (e.key === 'Escape') {
        if (showFullCopyMenu) {
          setShowFullCopyMenu(false);
        } else if (selectedKeys.size > 0) {
          setSelectedKeys(new Set());
        } else if (selectedBonesRef.current.length > 1) {
          setSelectedBones([selectedBoneRef.current]);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleCopyKeyframes,
    handleDeleteSelectedKeys,
    handleInsertKey,
    handlePasteKeyframes,
    handleRedo,
    handleSelectAllKeys,
    handleUndo,
    onClose,
    selectedKeys.size,
    showFullCopyMenu,
    toast,
    togglePlay,
  ]);

  const scrubAtClientX = useCallback(
    (clientX: number) => {
      const el = rulerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const frac = THREE.MathUtils.clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const t = frac * activeClip.duration;
      setCurrentTime(t);
      timeRef.current = t;
    },
    [activeClip.duration]
  );

  // Update marquee selection hits while dragging box across Roblox-style timeline
  const applyMarqueeSelection = useCallback(
    (box: MarqueeBox) => {
      const grid = tracksGridRef.current;
      if (!grid) return;
      const w = Math.max(1, grid.clientWidth);
      const dur = Math.max(0.001, activeClip.duration);
      const minX = Math.min(box.startX, box.curX);
      const maxX = Math.max(box.startX, box.curX);
      const minY = Math.min(box.startY, box.curY);
      const maxY = Math.max(box.startY, box.curY);

      const next = box.additive ? new Set(box.baseSelected) : new Set<string>();
      bonesMeta.forEach((bm, rowIdx) => {
        const rowCenterY = rowIdx * TRACK_ROW_H + TRACK_ROW_H * 0.5;
        if (rowCenterY < minY - 6 || rowCenterY > maxY + 6) return;
        for (const kf of activeClip.keyframes) {
          if (!kf.bones[bm.key]) continue;
          const x = THREE.MathUtils.clamp(kf.time / dur, 0, 1) * w;
          if (x >= minX - 6 && x <= maxX + 6) {
            next.add(makeKfId(bm.key, kf.time));
          }
        }
      });
      setSelectedKeys(next);
    },
    [activeClip.duration, activeClip.keyframes, bonesMeta]
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (isScrubbingRef.current) {
        scrubAtClientX(e.clientX);
        return;
      }
      const kd = kfDragRef.current;
      if (kd && tracksGridRef.current) {
        const dx = e.clientX - kd.startX;
        if (Math.abs(dx) >= 4 || kd.moved) {
          kd.moved = true;
          const w = Math.max(1, tracksGridRef.current.clientWidth);
          const dur = Math.max(0.05, kd.baseClip.duration);
          const rawDeltaT = (dx / w) * dur;
          const deltaFrames = Math.round(rawDeltaT * 30);
          if (deltaFrames !== kd.lastDeltaFrames) {
            kd.lastDeltaFrames = deltaFrames;
            const deltaT = deltaFrames / 30;
            const moves = kd.items.map((it) => ({
              bone: it.bone,
              fromTime: it.fromTime,
              toTime: it.fromTime + deltaT,
            }));
            const { clip: movedClip, newIds } = moveKeyframesBulk(kd.baseClip, moves);
            const updated = {
              ...overridesRef.current,
              [movedClip.id]: { ...movedClip, isUserEdited: true, updatedAt: Date.now() },
            };
            overridesRef.current = updated;
            saveCustomAnimations(updated);
            setOverrides(updated);
            setSelectedKeys(new Set(newIds.map((n) => makeKfId(n.bone, n.time))));
            appliedStateRef.current = null;
            setKfDragBadge(`${deltaFrames >= 0 ? '+' : ''}${deltaFrames}f`);
          }
        }
        return;
      }
      const m = marqueeRef.current;
      if (m && tracksGridRef.current) {
        const rect = tracksGridRef.current.getBoundingClientRect();
        const curX = e.clientX - rect.left;
        const curY = e.clientY - rect.top;
        const updated: MarqueeBox = { ...m, curX, curY };
        setMarquee(updated);
        marqueeRef.current = updated;
        if (Math.hypot(curX - m.startX, curY - m.startY) > 4) {
          applyMarqueeSelection(updated);
        }
      }
    };
    const onUp = () => {
      isScrubbingRef.current = false;
      const kd = kfDragRef.current;
      if (kd) {
        kfDragRef.current = null;
        setKfDragBadge(null);
        if (kd.moved && kd.lastDeltaFrames !== 0) {
          pushUndoEntry(kd.baseClip.id, { clip: cloneClip(kd.baseClip), wasEdited: kd.baseWasEdited });
          toast(`تم تحريك ${kd.items.length} مفتاح (${kd.lastDeltaFrames > 0 ? '+' : ''}${kd.lastDeltaFrames} إطار)`);
        } else if (!kd.moved && !kd.isSummary) {
          // Was a plain click on a single diamond!
          const id = makeKfId(kd.anchorBone, kd.anchorTime);
          setCurrentTime(kd.anchorTime);
          timeRef.current = kd.anchorTime;
          if (kd.additive) {
            setSelectedKeys((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          } else {
            setSelectedKeys(new Set([id]));
          }
        }
      }
      const m = marqueeRef.current;
      if (m) {
        if (Math.hypot(m.curX - m.startX, m.curY - m.startY) <= 4 && !m.additive) {
          setSelectedKeys(new Set());
        }
        setMarquee(null);
        marqueeRef.current = null;
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [applyMarqueeSelection, pushUndoEntry, scrubAtClientX, toast]);

  // Initialize Three.js Viewport ONCE
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1d1e22');
    scene.fog = new THREE.Fog('#1d1e22', 110, 260);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 450);
    const initCam = getCameraPresetForChar(charRef.current, 'front');
    camera.position.set(...initCam.pos);
    cameraRef.current = camera;

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.target.set(...initCam.target);
    orbit.minDistance = 2.0;
    orbit.maxDistance = 180;
    orbit.update();
    orbitRef.current = orbit;

    const tc = new TransformControls(camera, renderer.domElement);
    tc.setMode(gizmoModeRef.current);
    tc.setSpace(gizmoSpaceRef.current);
    tc.setSize(charRef.current === 'human' ? 0.65 : 0.78);
    scene.add(tc.getHelper());
    tcRef.current = tc;

    const tmpCurWQ = new THREE.Quaternion();
    const tmpDeltaWQ = new THREE.Quaternion();
    const tmpTargetWQ = new THREE.Quaternion();
    const tmpLocalQ = new THREE.Quaternion();
    const tmpCurWP = new THREE.Vector3();
    const tmpDeltaWP = new THREE.Vector3();
    const tmpTargetWP = new THREE.Vector3();

    const applyMultiBoneDelta = () => {
      const starts = gizmoBoneStartsRef.current;
      const primaryKey = selectedBoneRef.current;
      const primaryStart = starts.find((s) => s.key === primaryKey);
      if (!primaryStart || starts.length <= 1) return;

      const pObj = primaryStart.obj;
      const mode = gizmoModeRef.current;
      const space = gizmoSpaceRef.current;

      if (mode === 'rotate') {
        if (space === 'world') {
          pObj.updateWorldMatrix(true, false);
          pObj.getWorldQuaternion(tmpCurWQ);
          tmpDeltaWQ.copy(tmpCurWQ).multiply(primaryStart.startWorldQuat.clone().invert());
          for (const entry of starts) {
            if (entry.key === primaryKey) continue;
            tmpTargetWQ.copy(tmpDeltaWQ).multiply(entry.startWorldQuat);
            tmpLocalQ.copy(entry.parentWorldQuatInv).multiply(tmpTargetWQ);
            entry.obj.quaternion.copy(tmpLocalQ);
          }
        } else {
          const dxR = pObj.rotation.x - primaryStart.startRot.x;
          const dyR = pObj.rotation.y - primaryStart.startRot.y;
          const dzR = pObj.rotation.z - primaryStart.startRot.z;
          for (const entry of starts) {
            if (entry.key === primaryKey) continue;
            entry.obj.rotation.set(
              entry.startRot.x + dxR,
              entry.startRot.y + dyR,
              entry.startRot.z + dzR
            );
          }
        }
      } else {
        if (space === 'world') {
          pObj.updateWorldMatrix(true, false);
          pObj.getWorldPosition(tmpCurWP);
          tmpDeltaWP.copy(tmpCurWP).sub(primaryStart.startWorldPos);
          for (const entry of starts) {
            if (entry.key === primaryKey) continue;
            tmpTargetWP.copy(entry.startWorldPos).add(tmpDeltaWP);
            tmpTargetWP.applyMatrix4(entry.parentWorldMatInv);
            entry.obj.position.copy(tmpTargetWP);
          }
        } else {
          const dxP = pObj.position.x - primaryStart.startPos.x;
          const dyP = pObj.position.y - primaryStart.startPos.y;
          const dzP = pObj.position.z - primaryStart.startPos.z;
          for (const entry of starts) {
            if (entry.key === primaryKey) continue;
            entry.obj.position.set(
              entry.startPos.x + dxP,
              entry.startPos.y + dyP,
              entry.startPos.z + dzP
            );
          }
        }
      }
    };

    const commitGizmoBone = (insertKey: boolean) => {
      const obj = tc.object;
      if (!obj) return;
      const starts = gizmoBoneStartsRef.current;
      const targets: Array<{ key: BoneTrackKey; obj: THREE.Object3D; prev: BoneTransform }> =
        starts.length > 0
          ? starts.map((s) => ({ key: s.key, obj: s.obj, prev: s.prevVal }))
          : [{ key: selectedBoneRef.current, obj, prev: livePoseRef.current[selectedBoneRef.current] ?? ZERO_BONE }];

      const nextLive = { ...livePoseRef.current };
      const updates: Array<{ bone: BoneTrackKey; val: BoneTransform }> = [];
      for (const t of targets) {
        const nextVal: BoneTransform = {
          rx: round1(t.obj.rotation.x * RAD2DEG),
          ry: round1(t.obj.rotation.y * RAD2DEG),
          rz: round1(t.obj.rotation.z * RAD2DEG),
          px: gizmoModeRef.current === 'translate' ? round2(t.obj.position.x) : t.prev.px,
          py: gizmoModeRef.current === 'translate' ? round2(t.obj.position.y) : t.prev.py,
          pz: gizmoModeRef.current === 'translate' ? round2(t.obj.position.z) : t.prev.pz,
        };
        nextLive[t.key] = nextVal;
        updates.push({ bone: t.key, val: nextVal });
      }
      livePoseRef.current = nextLive;
      if (insertKey) {
        const clipNow = activeClipRef.current;
        const snap = gizmoDragSnapshotRef.current;
        if (snap) {
          pushUndoEntry(clipNow.id, snap);
          gizmoDragSnapshotRef.current = null;
        }
        let nextClip = clipNow;
        for (const u of updates) {
          nextClip = upsertKeyframeBone(nextClip, timeRef.current, u.bone, u.val);
        }
        const updated = {
          ...overridesRef.current,
          [nextClip.id]: { ...nextClip, isUserEdited: true, updatedAt: Date.now() },
        };
        overridesRef.current = updated;
        saveCustomAnimations(updated);
        setOverrides(updated);
        appliedStateRef.current = null;
      }
    };

    tc.addEventListener('dragging-changed', (ev) => {
      const dragging = Boolean(ev.value);
      isGizmoDraggingRef.current = dragging;
      orbit.enabled = !dragging;
      if (dragging) {
        setPlaying(false);
        gizmoDidChangeRef.current = false;
        const clipNow = activeClipRef.current;
        gizmoDragSnapshotRef.current = {
          clip: cloneClip(clipNow),
          wasEdited: Boolean(overridesRef.current[clipNow.id]),
        };
        const rigRoot = charRef.current === 'human' ? scoutRigRef.current?.root : titanRigRef.current?.root;
        rigRoot?.updateMatrixWorld(true);
        const jointsMap = (
          charRef.current === 'human' ? scoutRigRef.current?.animJoints : titanRigRef.current?.animJoints
        ) as Record<string, THREE.Object3D | undefined> | undefined;
        const selKeys = selectedBonesRef.current.length > 0 ? selectedBonesRef.current : [selectedBoneRef.current];
        const captured: BoneDragStart[] = [];
        for (const bk of selKeys) {
          const bObj = jointsMap?.[bk];
          if (!bObj) continue;
          const startWorldQuat = new THREE.Quaternion();
          const startWorldPos = new THREE.Vector3();
          bObj.getWorldQuaternion(startWorldQuat);
          bObj.getWorldPosition(startWorldPos);
          const parentWorldQuatInv = new THREE.Quaternion();
          const parentWorldMatInv = new THREE.Matrix4();
          if (bObj.parent) {
            bObj.parent.getWorldQuaternion(parentWorldQuatInv).invert();
            parentWorldMatInv.copy(bObj.parent.matrixWorld).invert();
          }
          captured.push({
            key: bk,
            obj: bObj,
            startRot: bObj.rotation.clone(),
            startPos: bObj.position.clone(),
            startWorldQuat,
            startWorldPos,
            parentWorldQuatInv,
            parentWorldMatInv,
            prevVal: { ...(livePoseRef.current[bk] ?? ZERO_BONE) },
          });
        }
        gizmoBoneStartsRef.current = captured;
      } else {
        applyMultiBoneDelta();
        // Always record every 3D gizmo edit as updated & undoable even if autoKey is off!
        const shouldCommit = gizmoDidChangeRef.current || autoKeyRef.current;
        commitGizmoBone(shouldCommit);
        gizmoBoneStartsRef.current = [];
        gizmoDidChangeRef.current = false;
      }
    });

    tc.addEventListener('objectChange', () => {
      if (!isGizmoDraggingRef.current) return;
      gizmoDidChangeRef.current = true;
      applyMultiBoneDelta();
      commitGizmoBone(false);
    });

    const hemi = new THREE.HemisphereLight('#dce6f5', '#2a282c', 1.25);
    const key = new THREE.DirectionalLight('#fff5e6', 2.0);
    key.position.set(28, 52, -40);
    key.castShadow = true;
    const fill = new THREE.DirectionalLight('#93b4e0', 0.85);
    fill.position.set(-34, 24, 30);
    const rim = new THREE.DirectionalLight('#f59e0b', 0.65);
    rim.position.set(0, 32, 48);
    scene.add(hemi, key, fill, rim);

    const floorGeo = new THREE.PlaneGeometry(320, 320);
    const floorMat = new THREE.MeshStandardMaterial({ color: '#18191d', roughness: 0.92, metalness: 0.04 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(120, 40, '#3a3b42', '#26272c');
    grid.position.y = 0.02;
    scene.add(grid);
    floorGridRef.current = grid;

    const axes = new THREE.AxesHelper(12);
    axes.position.y = 0.05;
    scene.add(axes);
    axesRef.current = axes;

    const boneGroup = new THREE.Group();
    scene.add(boneGroup);
    boneGroupRef.current = boneGroup;

    // Click-to-select bone proxy spheres or body limbs directly
    const raycaster = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    let dx = 0;
    let dy = 0;
    const onDown = (e: PointerEvent) => {
      dx = e.clientX;
      dy = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (isGizmoDraggingRef.current) return;
      if (Math.hypot(e.clientX - dx, e.clientY - dy) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ptr, camera);

      const additive = e.ctrlKey || e.metaKey;
      const proxyList = Array.from(boneMeshesRef.current.values()).filter((m) => m.visible);
      const hits = raycaster.intersectObjects(proxyList, false);
      if (hits.length > 0) {
        const bk = hits[0].object.userData.__boneKey as BoneTrackKey | undefined;
        if (bk) {
          selectBone(bk, additive);
          return;
        }
      }
      const rigRoot = charRef.current === 'human' ? scoutRigRef.current?.root : titanRigRef.current?.root;
      if (rigRoot) {
        const rh = raycaster.intersectObject(rigRoot, true);
        if (rh.length > 0) {
          const pt = rh[0].point;
          let bestKey: BoneTrackKey = 'torso';
          let bestD = Infinity;
          boneMeshesRef.current.forEach((mesh, key) => {
            if (!mesh.visible) return;
            const d = mesh.position.distanceTo(pt);
            if (d < bestD) {
              bestD = d;
              bestKey = key;
            }
          });
          selectBone(bestKey, additive);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!host) return;
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const tmpWorldPos = new THREE.Vector3();
    let raf = 0;
    let last = performance.now();
    let uiSyncAccum = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) * 0.001));
      last = now;
      orbit.update();

      const clip = activeClipRef.current;
      const char = charRef.current;
      const isPlaying = playingRef.current;
      const justPaused = wasPlayingRef.current && !isPlaying;
      const justStarted = !wasPlayingRef.current && isPlaying;
      wasPlayingRef.current = isPlaying;

      const tRig = titanRigRef.current;
      const sRig = scoutRigRef.current;
      const joints = char === 'human' ? sRig?.animJoints : tRig?.animJoints;

      const applySampledToJoints = (pose: Record<BoneTrackKey, BoneTransform>) => {
        if (!joints) return;
        const bMeta = getBonesForCharacter(char);
        for (const bm of bMeta) {
          if (isGizmoDraggingRef.current && selectedBonesRef.current.includes(bm.key)) continue;
          const obj = (joints as Record<string, THREE.Object3D | undefined>)[bm.key];
          if (!obj) continue;
          const tr = pose[bm.key] ?? ZERO_BONE;
          obj.rotation.set(tr.rx * DEG2RAD, tr.ry * DEG2RAD, tr.rz * DEG2RAD);
          if (tr.px !== undefined) obj.position.x = tr.px;
          if (tr.py !== undefined) obj.position.y = tr.py;
          if (tr.pz !== undefined) obj.position.z = tr.pz;
        }
      };

      if (isPlaying && clip && clip.duration > 0.01) {
        let nextT = timeRef.current + dt * speedRef.current;
        if (clip.loop) {
          nextT = nextT % clip.duration;
        } else if (nextT >= clip.duration) {
          nextT = clip.duration;
          setPlaying(false);
        }
        timeRef.current = nextT;
        uiSyncAccum += dt;
        if (uiSyncAccum >= 0.032) {
          uiSyncAccum = 0;
          setCurrentTime(nextT);
        }

        const stepDt = dt * speedRef.current;
        if (!clip.isUserEdited) {
          if (!isGizmoDraggingRef.current) {
            if (char === 'human' && sRig) {
              if (justStarted && nextT <= 0.04) sRig.resetPoseState?.();
              sRig.updatePose(buildRealScoutPoseParams(clip.actionId, timeRef.current, clip.duration, Math.max(0.008, stepDt)));
            } else if (tRig && char !== 'human') {
              tRig.updatePose(buildRealTitanPoseParams(clip.actionId, char, timeRef.current, clip.duration, Math.max(0.008, stepDt)));
            }
          }
        } else {
          applySampledToJoints(sampleClipPose(clip, timeRef.current, char));
        }

        appliedStateRef.current = {
          clipId: clip.id,
          char,
          time: timeRef.current,
          edited: Boolean(clip.isUserEdited),
          rigTick: rigTickRef.current,
        };
      } else if (justPaused && clip) {
        // Freeze INSTANTLY on the exact frame where playback paused!
        setCurrentTime(timeRef.current);
        appliedStateRef.current = {
          clipId: clip.id,
          char,
          time: timeRef.current,
          edited: Boolean(clip.isUserEdited),
          rigTick: rigTickRef.current,
        };
      } else if (clip && !isGizmoDraggingRef.current) {
        // STRICTLY PAUSED (even for loop clips!): NEVER call updatePose() continuously on every frame!
        // Only apply pose once when clip/char/time changes (open, switch, scrub, keyframe click, slider).
        const prev = appliedStateRef.current;
        const clipChanged = !prev || prev.clipId !== clip.id || prev.char !== char || prev.rigTick !== rigTickRef.current;
        const timeChanged = !prev || Math.abs(timeRef.current - prev.time) > 0.0005;
        const editedChanged = !prev || prev.edited !== Boolean(clip.isUserEdited);

        if (clipChanged || timeChanged || editedChanged) {
          if (clip.isUserEdited) {
            applySampledToJoints(sampleClipPose(clip, timeRef.current, char));
          } else {
            // Update visibility / limb states / gear once cleanly, then snap joints to exact frozen keyframe!
            if (char === 'human' && sRig) {
              sRig.resetPoseState?.();
              sRig.updatePose(buildRealScoutPoseParams(clip.actionId, timeRef.current, clip.duration, 0.0001));
              if (clip.keyframes.length > 0) {
                applySampledToJoints(sampleClipPose(clip, timeRef.current, 'human'));
              } else if (timeRef.current > 0.001) {
                const steps = Math.min(24, Math.max(6, Math.ceil(timeRef.current / 0.04)));
                const subDt = timeRef.current / steps;
                for (let s = 1; s <= steps; s++) {
                  sRig.updatePose(buildRealScoutPoseParams(clip.actionId, s * subDt, clip.duration, subDt));
                }
              }
            } else if (tRig && char !== 'human') {
              tRig.updatePose(buildRealTitanPoseParams(clip.actionId, char, timeRef.current, clip.duration, clipChanged ? 0.016 : 0.0001));
              if (clip.keyframes.length > 0) {
                applySampledToJoints(sampleClipPose(clip, timeRef.current, char));
              }
            }
          }

          appliedStateRef.current = {
            clipId: clip.id,
            char,
            time: timeRef.current,
            edited: Boolean(clip.isUserEdited),
            rigTick: rigTickRef.current,
          };
        }
      }

      const rootObj = char === 'human' ? sRig?.root : tRig?.root;
      rootObj?.updateMatrixWorld(true);

      // Update clickable glowing bone proxy spheres
      if (joints) {
        const showB = showBonesRef.current;
        boneMeshesRef.current.forEach((mesh, key) => {
          const obj = (joints as Record<string, THREE.Object3D | undefined>)[key];
          if (!obj || !showB) {
            mesh.visible = false;
            return;
          }
          mesh.visible = true;
          obj.getWorldPosition(tmpWorldPos);
          mesh.position.copy(tmpWorldPos);
          const isPrimary = key === selectedBoneRef.current;
          const isMultiSel = selectedBonesRef.current.includes(key);
          mesh.scale.setScalar(isPrimary ? 1.45 : isMultiSel ? 1.28 : 1.0);
          const mat = mesh.material as THREE.MeshBasicMaterial;
          mat.color.set(isPrimary ? '#f97316' : isMultiSel ? '#fbbf24' : '#38bdf8');
          mat.opacity = isPrimary ? 0.95 : isMultiSel ? 0.88 : 0.58;
        });
      }

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      tc.dispose();
      tcRef.current = null;
      orbit.dispose();
      titanRigRef.current?.dispose();
      scoutRigRef.current?.dispose();
      texRef.current = null;
      floorGeo.dispose();
      floorMat.dispose();
      boneMeshesRef.current.forEach((m) => {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
      boneMeshesRef.current.clear();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild active 3D character rig + bone proxy spheres whenever activeChar changes
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const boneGroup = boneGroupRef.current;
    if (!scene || !renderer || !boneGroup) return;

    if (titanRigRef.current) {
      scene.remove(titanRigRef.current.root);
      titanRigRef.current.dispose();
      titanRigRef.current = null;
    }
    if (scoutRigRef.current) {
      scene.remove(scoutRigRef.current.root);
      scoutRigRef.current.dispose();
      scoutRigRef.current = null;
    }

    boneMeshesRef.current.forEach((m) => {
      boneGroup.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
    boneMeshesRef.current.clear();

    const isHuman = activeChar === 'human';
    if (isHuman) {
      if (!texRef.current) {
        texRef.current = createProceduralTextures(renderer);
      }
      const sr = createScoutRig(texRef.current);
      sr.updatePose(buildRealScoutPoseParams('idle', 0, 2.0, 0.016));
      scene.add(sr.root);
      scoutRigRef.current = sr;
      if (floorGridRef.current) floorGridRef.current.scale.setScalar(0.18);
      if (axesRef.current) axesRef.current.scale.setScalar(0.18);
      scene.fog = new THREE.Fog('#1d1e22', 18, 55);
    } else {
      const tr =
        activeChar === 'female'
          ? createFemaleTitanRig()
          : activeChar === 'armored'
            ? createArmoredTitanRig()
            : createTitanRig();
      tr.updatePose(buildRealTitanPoseParams('idle', activeChar, 0, 2.4, 0.016));
      scene.add(tr.root);
      titanRigRef.current = tr;
      if (floorGridRef.current) floorGridRef.current.scale.setScalar(1.0);
      if (axesRef.current) axesRef.current.scale.setScalar(1.0);
      scene.fog = new THREE.Fog('#1d1e22', 110, 260);
    }

    boneRestPosRef.current.clear();
    const activeJoints = isHuman ? scoutRigRef.current?.animJoints : titanRigRef.current?.animJoints;
    const r = isHuman ? 0.14 : 1.75;
    const bones = getBonesForCharacter(activeChar);
    for (const bm of bones) {
      const jointObj = (activeJoints as Record<string, THREE.Object3D | undefined> | undefined)?.[bm.key];
      if (jointObj) {
        boneRestPosRef.current.set(bm.key, [
          round2(jointObj.position.x),
          round2(jointObj.position.y),
          round2(jointObj.position.z),
        ]);
      }
      const geo = new THREE.SphereGeometry(r, 12, 10);
      const mat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.65,
        depthTest: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 999;
      mesh.userData.__boneKey = bm.key;
      boneGroup.add(mesh);
      boneMeshesRef.current.set(bm.key, mesh);
    }
    setRigTick((n) => n + 1);
  }, [activeChar]);

  // Attach 3D TransformControls gizmo directly onto the selected bone!
  useEffect(() => {
    const tc = tcRef.current;
    if (!tc) return;
    tc.setMode(gizmoMode);
    tc.setSpace(gizmoSpace);
    tc.setSize(activeChar === 'human' ? 0.65 : 0.78);
    if (!showBones) {
      tc.detach();
      return;
    }
    const joints = activeChar === 'human' ? scoutRigRef.current?.animJoints : titanRigRef.current?.animJoints;
    const targetObj = (joints as Record<string, THREE.Object3D | undefined> | undefined)?.[selectedBone];
    if (targetObj) tc.attach(targetObj);
    else tc.detach();
  }, [activeChar, gizmoMode, gizmoSpace, rigTick, selectedBone, showBones]);

  const activeBoneVal = currentPose[selectedBone] ?? ZERO_BONE;
  const activeBoneMeta = bonesMeta.find((b) => b.key === selectedBone) ?? bonesMeta[0];
  const progressPct = activeClip.duration > 0 ? THREE.MathUtils.clamp((currentTime / activeClip.duration) * 100, 0, 100) : 0;
  const frameNow = Math.round(currentTime * 30);
  const frameTotal = Math.round(activeClip.duration * 30);

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex flex-col bg-[#121418] text-zinc-100 select-none overflow-hidden">
      {/* Calm Studio Header */}
      <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] bg-[#171a20] px-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <KeyRound className="h-4 w-4 text-amber-400/90" />
            <span className="text-[13px] font-bold tracking-tight text-zinc-100 whitespace-nowrap">
              استوديو الأنيميشن
            </span>
          </div>

          <div className="h-4 w-px bg-white/[0.08]" />

          <div className="flex items-center gap-0.5 rounded-lg bg-[#101216] p-1">
            {CHAR_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectChar(t.id)}
                className={`cursor-pointer rounded-md px-3 py-1 text-[12px] font-semibold transition-colors whitespace-nowrap ${
                  activeChar === t.id
                    ? 'bg-white/[0.12] text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Center Undo/Redo + Gizmo Switcher */}
        <div className="flex items-center gap-2 shrink-0">
          {statusMsg && (
            <span className="rounded-md bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-amber-200 whitespace-nowrap">
              {statusMsg}
            </span>
          )}

          <div className="flex items-center gap-0.5 rounded-lg bg-[#101216] p-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              title="تراجع (Ctrl+Z)"
              className="cursor-pointer flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-zinc-200 transition-colors hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-30"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">تراجع</span>
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              title="إعادة (Ctrl+Y)"
              className="cursor-pointer flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-zinc-200 transition-colors hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-30"
            >
              <Redo2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">إعادة</span>
            </button>
          </div>

          <div className="flex items-center gap-0.5 rounded-lg bg-[#101216] p-1">
            <button
              type="button"
              onClick={() => setGizmoMode('rotate')}
              title="أداة التدوير ثلاثية الأبعاد"
              className={`cursor-pointer flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                gizmoMode === 'rotate'
                  ? 'bg-[#00a2ff] text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>تدوير</span>
            </button>
            <button
              type="button"
              onClick={() => setGizmoMode('translate')}
              title="أداة التحريك ثلاثية الأبعاد"
              className={`cursor-pointer flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                gizmoMode === 'translate'
                  ? 'bg-[#00a2ff] text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Move className="h-3.5 w-3.5" />
              <span>تحريك</span>
            </button>
          </div>

          <div className="flex items-center gap-0.5 rounded-lg bg-[#101216] p-1" title="تبديل نوع التدوير والحركة (Q)">
            <button
              type="button"
              onClick={() => setGizmoSpace('local')}
              title="محور محلي - Local (Q)"
              className={`cursor-pointer flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                gizmoSpace === 'local'
                  ? 'bg-amber-500/90 text-slate-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Box className="h-3 w-3" />
              <span>محلي</span>
            </button>
            <button
              type="button"
              onClick={() => setGizmoSpace('world')}
              title="محور عام - World (Q)"
              className={`cursor-pointer flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                gizmoSpace === 'world'
                  ? 'bg-amber-500/90 text-slate-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Globe className="h-3 w-3" />
              <span>عام</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowBones((v) => !v)}
            title="إظهار/إخفاء نقاط العظام"
            className={`cursor-pointer flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
              showBones
                ? 'bg-white/[0.1] text-zinc-100'
                : 'bg-white/[0.03] text-zinc-500 hover:text-zinc-200'
            }`}
          >
            <Bone className="h-3.5 w-3.5" />
            <span>العظام</span>
          </button>
        </div>

        {/* Left Calm Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleMirrorPose}
            title="عكس الوضعية L ⇄ R"
            className="cursor-pointer flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.04] px-2.5 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-white/[0.09] hover:text-white"
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">عكس</span>
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowFullCopyMenu((v) => !v)}
              title="نسخ كامل للأنيميشن ونقله بين العمالقة"
              className={`cursor-pointer flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                fullCopiedClip
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                  : 'bg-white/[0.04] text-zinc-200 hover:bg-white/[0.1]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>FullCopy</span>
            </button>
            {showFullCopyMenu && (
              <div className="absolute left-0 top-10 z-50 w-60 rounded-xl border border-white/[0.12] bg-[#191d24] p-2.5 shadow-2xl space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold text-zinc-200">نسخ كامل للأنيميشن</span>
                  <button
                    type="button"
                    onClick={() => setShowFullCopyMenu(false)}
                    className="cursor-pointer text-zinc-500 hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleFullCopyClip}
                  className="cursor-pointer flex w-full items-center gap-2 rounded-lg bg-white/[0.06] px-2.5 py-2 text-[11px] font-semibold text-zinc-100 hover:bg-white/[0.12]"
                >
                  <Copy className="h-3.5 w-3.5 text-sky-400" />
                  <span>نسخ "{activeClip.name}" كاملاً</span>
                </button>
                <button
                  type="button"
                  disabled={!fullCopiedClip}
                  onClick={handleFullPasteToActive}
                  className="cursor-pointer flex w-full items-center gap-2 rounded-lg bg-sky-500/20 px-2.5 py-2 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/35 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span className="truncate">
                    {fullCopiedClip ? `لصق "${fullCopiedClip.name}" هنا` : 'لا يوجد نسخ كامل بعد'}
                  </span>
                </button>
                {(fullCopiedClip?.character !== 'human' || activeChar !== 'human') && (
                  <div className="space-y-1 border-t border-white/[0.08] pt-2">
                    <span className="block px-1 text-[10px] text-zinc-400">
                      تطبيق فوري على نفس الحركة في:
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {([
                        ['attack', 'المهاجم'],
                        ['female', 'الأنثى'],
                        ['armored', 'المدرّع'],
                      ] as const).map(([cid, label]) => (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => handleApplyFullCopyToTitans([cid])}
                          className="cursor-pointer rounded-md bg-white/[0.05] py-1.5 text-[10px] font-semibold text-zinc-200 hover:bg-amber-500/25 hover:text-amber-200"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplyFullCopyToTitans(['attack', 'female', 'armored'])}
                      className="cursor-pointer w-full rounded-md bg-amber-500/20 py-1.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/35"
                    >
                      تطبيق على كل العمالقة
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleSaveAll}
            title="حفظ الأنيميشن وتطبيقه مباشرة على الشخصيات"
            className="cursor-pointer flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/35 px-3 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/32"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="استيراد JSON"
            className="cursor-pointer flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.09] hover:text-white"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetClip}
            title="استعادة الحركة الأصلية من اللعبة"
            className="cursor-pointer flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.09] hover:text-amber-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <div className="mx-1 h-4 w-px bg-white/[0.08]" />
          <button
            type="button"
            onClick={onClose}
            title="إغلاق (Esc)"
            className="cursor-pointer flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-rose-500/20 hover:text-rose-200"
          >
            <X className="h-4 w-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleImportJson}
          />
        </div>
      </header>

      {/* Main Middle Row */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Right (RTL start) Animation Library */}
        <aside className="flex w-[280px] shrink-0 flex-col border-l border-white/[0.07] bg-[#15181e]">
          {/* Quiet search bar */}
          <div className="p-3 pb-2">
            <div className="flex items-center gap-2 rounded-lg bg-[#0f1116] px-2.5 py-1.5 border border-white/[0.06] focus-within:border-white/[0.18] transition-colors">
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <input
                value={clipSearch}
                onChange={(e) => setClipSearch(e.target.value)}
                placeholder="ابحث عن حركة..."
                className="w-full bg-transparent text-[12px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
              />
              {clipSearch && (
                <button
                  type="button"
                  onClick={() => setClipSearch('')}
                  className="cursor-pointer text-zinc-500 hover:text-zinc-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {/* Clean single-row scrollable underline tabs */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.07] px-2.5 pb-1">
            {(Object.keys(CAT_LABELS) as Array<keyof typeof CAT_LABELS>).map((cat) => {
              const active = catFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`relative cursor-pointer shrink-0 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    active ? 'text-amber-300' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {CAT_LABELS[cat]}
                  {active && (
                    <span className="absolute right-1.5 left-1.5 -bottom-[5px] h-[2px] rounded-full bg-[#e5a33c]" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Clean count caption */}
          <div className="flex items-center justify-between px-3.5 pt-2.5 pb-1 text-[10px] font-medium text-zinc-500">
            <span>{CAT_LABELS[catFilter]}</span>
            <span className="font-mono">{filteredClips.length}</span>
          </div>

          {/* Borderless calm list rows */}
          <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
            {filteredClips.map((clip) => {
              const isSel = clip.id === activeClip.id;
              const isMod = Boolean(overrides[clip.id]);
              return (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => handleSelectClip(clip)}
                  className={`relative w-full cursor-pointer rounded-md px-3 py-2 text-right transition-colors flex items-center justify-between gap-2 ${
                    isSel
                      ? 'bg-white/[0.09] text-white'
                      : 'text-zinc-300/90 hover:bg-white/[0.045] hover:text-white'
                  }`}
                >
                  {isSel && (
                    <span className="absolute right-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[#e5a33c]" />
                  )}
                  <div className="flex items-center gap-2 min-w-0">
                    {isMod && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#e5a33c]" />}
                    <span className="truncate text-[12px] font-medium">{clip.name}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                    {clip.duration.toFixed(1)}s
                  </span>
                </button>
              );
            })}
            {filteredClips.length === 0 && (
              <div className="py-10 text-center text-[11px] text-zinc-500">
                لا توجد حركات مطابقة
              </div>
            )}
          </div>
        </aside>

        {/* Center 3D Viewport */}
        <div className="relative flex-1 min-w-0 bg-[#1a1c22]">
          <div ref={canvasHostRef} className="absolute inset-0" />
          <div className="absolute top-3 right-3 flex items-center gap-0.5 rounded-lg bg-[#121418]/75 p-1 backdrop-blur-md border border-white/[0.07]">
            {([
              ['front', 'أمام'],
              ['side', 'جانب'],
              ['back', 'خلف'],
              ['full', 'شامل'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => jumpCamera(id)}
                className="cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-white/[0.1] hover:text-white"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-lg bg-[#121418]/70 px-3 py-1.5 backdrop-blur-md border border-white/[0.06]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                activeClip.isUserEdited ? 'bg-[#e5a33c]' : 'bg-emerald-400/90'
              }`}
            />
            <span className="text-[11px] font-medium text-zinc-300">
              {activeClip.name}
            </span>
          </div>
        </div>

        {/* Left (RTL end) Bone Inspector */}
        <aside className="flex w-[276px] shrink-0 flex-col border-r border-white/[0.07] bg-[#15181e] overflow-y-auto p-3.5 gap-4">
          {/* Bones selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-400">
                العظام <span className="text-[10px] font-normal text-zinc-500">(Ctrl+M1)</span>
              </span>
              <span className="text-[11px] font-medium text-amber-300/90 truncate">
                {selectedBones.length > 1 ? `${selectedBones.length} محدد` : activeBoneMeta.label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {bonesMeta.map((bm) => {
                const isPrimary = selectedBone === bm.key;
                const isMulti = selectedBones.includes(bm.key);
                return (
                  <button
                    key={bm.key}
                    type="button"
                    onClick={(e) => selectBone(bm.key, e.ctrlKey || e.metaKey)}
                    title="M1 للتحديد • Ctrl+M1 لتحديد متعدد"
                    className={`cursor-pointer truncate rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors text-right border ${
                      isPrimary
                        ? 'bg-[#e5a33c]/22 text-amber-200 border-amber-400/50'
                        : isMulti
                          ? 'bg-amber-400/12 text-amber-100 border-amber-300/35'
                          : 'bg-white/[0.03] text-zinc-400 border-transparent hover:bg-white/[0.07] hover:text-zinc-200'
                    }`}
                  >
                    {bm.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-white/[0.06]" />

          {/* Calm Hairline Rotation Sliders */}
          <div className="space-y-3 rounded-lg bg-white/[0.025] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-300">الدوران (°)</span>
              <button
                type="button"
                onClick={handleResetBone}
                className="cursor-pointer text-[10px] font-medium text-zinc-500 transition-colors hover:text-amber-300"
              >
                تصفير
              </button>
            </div>
            {([
              ['rx', 'X', 'studio-slider-x', 'bg-rose-400'],
              ['ry', 'Y', 'studio-slider-y', 'bg-emerald-400'],
              ['rz', 'Z', 'studio-slider-z', 'bg-sky-400'],
            ] as const).map(([axis, label, sliderCls, dotCls]) => (
              <div key={axis} className="flex items-center gap-2.5">
                <span className="flex w-6 items-center gap-1 text-[11px] font-semibold text-zinc-400">
                  <span className={`h-1.5 w-1.5 rounded-full ${dotCls}`} />
                  {label}
                </span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={activeBoneVal[axis]}
                  onChange={(e) => handleBoneSlider(axis, Number(e.target.value))}
                  className={`studio-slider ${sliderCls} flex-1`}
                />
                <input
                  type="number"
                  min={-180}
                  max={180}
                  step={1}
                  value={Math.round(activeBoneVal[axis])}
                  onChange={(e) => handleBoneSlider(axis, THREE.MathUtils.clamp(Number(e.target.value) || 0, -180, 180))}
                  className="w-12 rounded-md bg-[#0f1116] px-1 py-1 text-center font-mono text-[11px] text-zinc-200 border border-white/[0.06] focus:border-white/[0.2] focus:outline-none"
                />
              </div>
            ))}
          </div>

          {/* Position sliders when translating or on body */}
          {(gizmoMode === 'translate' || selectedBone === 'body') && (
            <div className="space-y-3 rounded-lg bg-white/[0.025] p-3">
              <span className="block text-[11px] font-semibold text-zinc-300">الموضع</span>
              {([
                ['px', 'X', 'studio-slider-x', 'bg-rose-400'],
                ['py', 'Y', 'studio-slider-y', 'bg-emerald-400'],
                ['pz', 'Z', 'studio-slider-z', 'bg-sky-400'],
              ] as const).map(([axis, label, sliderCls, dotCls], idx) => {
                const rest = boneRestPosRef.current.get(selectedBone)?.[idx] ?? 0;
                const val = activeBoneVal[axis] ?? rest;
                const span = activeChar === 'human' ? 3 : 22;
                return (
                  <div key={axis} className="flex items-center gap-2.5">
                    <span className="flex w-6 items-center gap-1 text-[11px] font-semibold text-zinc-400">
                      <span className={`h-1.5 w-1.5 rounded-full ${dotCls}`} />
                      {label}
                    </span>
                    <input
                      type="range"
                      min={rest - span}
                      max={rest + span}
                      step={0.05}
                      value={val}
                      onChange={(e) => handleBoneSlider(axis, Number(e.target.value))}
                      className={`studio-slider ${sliderCls} flex-1`}
                    />
                    <input
                      type="number"
                      step={0.1}
                      value={round2(val)}
                      onChange={(e) => handleBoneSlider(axis, Number(e.target.value) || 0)}
                      className="w-12 rounded-md bg-[#0f1116] px-1 py-1 text-center font-mono text-[11px] text-zinc-200 border border-white/[0.06] focus:border-white/[0.2] focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* Keyframe Actions */}
          <div className="space-y-2 rounded-lg bg-white/[0.025] p-3">
            <label className="flex items-center justify-between text-[11px] font-medium text-zinc-300 cursor-pointer pb-1">
              <span>حفظ مفتاح تلقائي</span>
              <input
                type="checkbox"
                checked={autoKey}
                onChange={(e) => setAutoKey(e.target.checked)}
                className="accent-amber-500 cursor-pointer h-3.5 w-3.5"
              />
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleInsertKey}
                className="cursor-pointer flex items-center justify-center gap-1.5 rounded-md bg-[#e5a33c]/16 py-1.5 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-[#e5a33c]/28"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>مفتاح (I)</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteKey}
                className="cursor-pointer flex items-center justify-center gap-1.5 rounded-md bg-white/[0.05] py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-rose-500/20 hover:text-rose-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>حذف</span>
              </button>
            </div>
            <button
              type="button"
              onClick={handleKeyAllBones}
              className="w-full cursor-pointer rounded-md bg-white/[0.05] py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-white/[0.1] hover:text-white"
            >
              تثبيت كل العظام
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleCopyPose}
                className="cursor-pointer flex items-center justify-center gap-1 rounded-md bg-white/[0.04] py-1.5 text-[11px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-zinc-200"
              >
                <ClipboardCopy className="h-3 w-3" />
                <span>نسخ</span>
              </button>
              <button
                type="button"
                onClick={handlePastePose}
                disabled={!copiedPose}
                className="cursor-pointer flex items-center justify-center gap-1 rounded-md bg-white/[0.04] py-1.5 text-[11px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-zinc-200 disabled:opacity-35"
              >
                <ClipboardPaste className="h-3 w-3" />
                <span>لصق</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between px-1 text-[11px] font-medium text-zinc-400">
            <span>المدة (ث)</span>
            <input
              type="number"
              min={0.2}
              max={10}
              step={0.1}
              value={Number(activeClip.duration.toFixed(2))}
              onChange={(e) => {
                const d = THREE.MathUtils.clamp(Number(e.target.value) || 1, 0.2, 10);
                updateClip({ ...activeClip, duration: d, updatedAt: Date.now() });
              }}
              className="w-16 rounded-md bg-[#0f1116] px-2 py-1 text-center font-mono text-[11px] text-zinc-200 border border-white/[0.06] focus:border-white/[0.2] focus:outline-none"
            />
          </div>
        </aside>
      </div>

      {/* Bottom Roblox Studio Animation Editor Timeline */}
      <section className="flex h-60 shrink-0 flex-col border-t border-[#32363f] bg-[#1e2024]">
        {/* Roblox Studio Timeline Toolbar */}
        <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[#32363f] bg-[#25282e] px-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setCurrentTime(0);
                timeRef.current = 0;
              }}
              title="البداية"
              className="cursor-pointer flex h-7 w-7 items-center justify-center rounded bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.12] hover:text-white"
            >
              <Square className="h-3 w-3 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => jumpKeyframe(-1)}
              title="المفتاح السابق"
              className="cursor-pointer flex h-7 w-7 items-center justify-center rounded bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.12] hover:text-white"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              title="تشغيل / إيقاف / إعادة (Space)"
              className="cursor-pointer flex h-7 items-center gap-1.5 rounded bg-[#00a2ff] px-3.5 text-[11px] font-bold text-white transition-colors hover:bg-[#1ab0ff]"
            >
              {playing ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              <span>{playing ? 'إيقاف' : currentTime >= activeClip.duration - 0.02 && activeClip.duration > 0.01 ? 'إعادة' : 'تشغيل'}</span>
            </button>
            <button
              type="button"
              onClick={() => jumpKeyframe(1)}
              title="المفتاح التالي"
              className="cursor-pointer flex h-7 w-7 items-center justify-center rounded bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.12] hover:text-white"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateClip({ ...activeClip, loop: !activeClip.loop, updatedAt: Date.now() })}
              title="تكرار الحلقة"
              className={`cursor-pointer flex h-7 w-7 items-center justify-center rounded transition-colors ${
                activeClip.loop
                  ? 'bg-[#00a2ff]/25 text-[#4dc0ff]'
                  : 'bg-white/[0.04] text-zinc-500 hover:text-zinc-200'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
            </button>

            <div className="mx-1.5 h-4 w-px bg-white/[0.1]" />

            <button
              type="button"
              onClick={handleSelectAllKeys}
              title="تحديد كل المفاتيح (Ctrl+A)"
              className="cursor-pointer flex h-7 items-center gap-1 rounded bg-white/[0.05] px-2 text-[10px] font-medium text-zinc-300 transition-colors hover:bg-white/[0.12] hover:text-white whitespace-nowrap"
            >
              <CheckSquare className="h-3 w-3" />
              <span>الكل</span>
            </button>

            <button
              type="button"
              onClick={handleCopyKeyframes}
              title="نسخ المفاتيح المحددة أو الإطار الحالي (Ctrl+C)"
              className="cursor-pointer flex h-7 items-center gap-1 rounded bg-white/[0.05] px-2 text-[10px] font-medium text-zinc-200 transition-colors hover:bg-sky-500/25 hover:text-sky-200 whitespace-nowrap"
            >
              <Copy className="h-3 w-3" />
              <span>نسخ</span>
            </button>
            <button
              type="button"
              onClick={handlePasteKeyframes}
              disabled={copiedKeyframes.length === 0}
              title="لصق المفاتيح عند المؤشر الحالي (Ctrl+V)"
              className="cursor-pointer flex h-7 items-center gap-1 rounded bg-white/[0.05] px-2 text-[10px] font-medium text-zinc-200 transition-colors hover:bg-sky-500/25 hover:text-sky-200 disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <ClipboardPaste className="h-3 w-3" />
              <span>لصق{copiedKeyframes.length > 0 ? ` (${copiedKeyframes.length})` : ''}</span>
            </button>

            <div dir="ltr" className="flex items-center rounded bg-[#16181c] p-0.5">
              <button
                type="button"
                onClick={() => handleNudgeSelectedKeyframes(-1)}
                title={selectedKeys.size > 0 ? 'تأخير المحدد إطاراً واحداً (-1f)' : 'إطار سابق (-1f)'}
                className="cursor-pointer flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-white/[0.1] hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleNudgeSelectedKeyframes(1)}
                title={selectedKeys.size > 0 ? 'تقديم المحدد إطاراً واحداً (+1f)' : 'إطار تالٍ (+1f)'}
                className="cursor-pointer flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-white/[0.1] hover:text-white"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {selectedKeys.size > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleDeleteSelectedKeys}
                  title="حذف المفاتيح المحددة (Delete)"
                  className="cursor-pointer flex h-7 items-center gap-1 rounded bg-rose-500/20 border border-rose-500/40 px-2.5 text-[10px] font-bold text-rose-200 transition-colors hover:bg-rose-500/35 whitespace-nowrap"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>حذف ({selectedKeys.size})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedKeys(new Set())}
                  className="cursor-pointer flex h-7 items-center rounded bg-white/[0.04] px-2 text-[10px] text-zinc-400 hover:bg-white/[0.1] hover:text-zinc-100 whitespace-nowrap"
                >
                  إلغاء
                </button>
              </>
            )}

            {activeClip.loop && (
              <button
                type="button"
                onClick={() => {
                  const closed = closeLoopKeyframes(activeClip.keyframes, activeClip.duration, bonesMeta);
                  updateClip({ ...activeClip, keyframes: closed, updatedAt: Date.now() });
                  toast('تمت مطابقة البداية مع النهاية');
                }}
                title="مطابقة الإطار الأول مع الأخير"
                className="cursor-pointer rounded bg-white/[0.04] px-2 h-7 text-[10px] font-medium text-zinc-300 transition-colors hover:bg-white/[0.1] hover:text-[#4dc0ff] whitespace-nowrap"
              >
                مطابقة الحلقة
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {kfDragBadge && (
              <span className="rounded bg-sky-500/25 border border-sky-400/50 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                {kfDragBadge}
              </span>
            )}
            <span className="hidden xl:inline text-[10px] text-zinc-500 whitespace-nowrap">
              اسحب المفتاح لتحريكه • Ctrl+C/V • Delete
            </span>
            <span dir="ltr" className="font-mono text-[11px] font-semibold text-zinc-100 bg-[#16181c] border border-white/[0.07] rounded px-2 py-0.5 whitespace-nowrap">
              <span className="text-[#4dc0ff]">{String(frameNow).padStart(2, '0')}</span>
              <span className="text-zinc-500">:{String(frameTotal).padStart(2, '0')}</span>
              <span className="ml-2 text-zinc-400 font-normal">{currentTime.toFixed(2)}s</span>
            </span>
            <div className="flex items-center gap-0.5 rounded bg-[#16181c] p-0.5">
              {SPEED_OPTIONS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeed(sp)}
                  className={`cursor-pointer rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                    speed === sp ? 'bg-[#00a2ff]/25 text-[#4dc0ff]' : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Roblox Studio AnimationClipEditor Grid */}
        <div dir="ltr" className="flex flex-1 min-h-0 flex-col overflow-hidden bg-[#1b1d21]">
          {/* Numbered Frame Ruler */}
          <div className="flex h-6 shrink-0 border-b border-[#32363f] bg-[#22252a]">
            <div className="w-48 shrink-0 border-r border-[#32363f] px-3 flex items-center justify-between text-[10px] font-semibold text-zinc-300">
              <span className="truncate">{activeClip.name}</span>
              <span className="font-mono text-[9px] text-zinc-500">30fps</span>
            </div>
            <div className="flex-1 px-2.5">
              <div
                ref={rulerRef}
                onPointerDown={(e) => {
                  isScrubbingRef.current = true;
                  setPlaying(false);
                  scrubAtClientX(e.clientX);
                }}
                className="relative h-full w-full cursor-ew-resize select-none"
              >
                {/* Frame ticks */}
                {Array.from({ length: Math.max(1, frameTotal + 1) }).map((_, fIdx) => {
                  const frac = frameTotal > 0 ? fIdx / frameTotal : 0;
                  const major = fIdx % 5 === 0 || fIdx === frameTotal;
                  const labelEvery = frameTotal > 75 ? 10 : 5;
                  const showLabel = fIdx % labelEvery === 0 || fIdx === frameTotal;
                  return (
                    <div
                      key={fIdx}
                      style={{ left: `${frac * 100}%` }}
                      className="pointer-events-none absolute top-0 bottom-0"
                    >
                      <div
                        className={`absolute bottom-0 w-px ${
                          major ? 'h-2.5 bg-zinc-400/70' : 'h-1.5 bg-zinc-600/50'
                        }`}
                      />
                      {showLabel && (
                        <span className="absolute top-0.5 -translate-x-1/2 font-mono text-[9px] text-zinc-400">
                          {fIdx}
                        </span>
                      )}
                    </div>
                  );
                })}

                {/* Iconic Roblox Studio Blue Playhead Cap */}
                <div
                  style={{ left: `${progressPct}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 -translate-x-1/2 z-30 flex flex-col items-center"
                >
                  <div
                    className="h-3.5 w-3 bg-[#00a2ff] shadow-[0_0_8px_rgba(0,162,255,0.65)]"
                    style={{ clipPath: 'polygon(0 0, 100% 0, 100% 62%, 50% 100%, 0 62%)' }}
                  />
                  <div className="w-[1.5px] flex-1 bg-[#00a2ff]" />
                </div>
              </div>
            </div>
          </div>

          {/* Summary / Master Keyframes Row (Roblox Studio Top Bar) */}
          <div className="flex h-6 shrink-0 border-b border-[#32363f] bg-[#202329]">
            <div className="w-48 shrink-0 border-r border-[#32363f] px-3 flex items-center justify-between text-[10px] font-semibold text-zinc-400">
              <span>All Keyframes</span>
              <span className="font-mono text-[9px] text-zinc-500">
                {[...new Set(activeClip.keyframes.map((k) => k.time.toFixed(2)))].length}
              </span>
            </div>
            <div className="flex-1 px-2.5">
              <div className="relative h-full w-full">
                {[...new Set(activeClip.keyframes.map((k) => k.time))].sort((a, b) => a - b).map((tVal) => {
                  const pct = activeClip.duration > 0 ? THREE.MathUtils.clamp((tVal / activeClip.duration) * 100, 0, 100) : 0;
                  const keysAtT = bonesMeta
                    .filter((bm) => activeClip.keyframes.some((k) => Math.abs(k.time - tVal) < 0.015 && Boolean(k.bones[bm.key])))
                    .map((bm) => makeKfId(bm.key, tVal));
                  const allSel = keysAtT.length > 0 && keysAtT.every((id) => selectedKeys.has(id));
                  const someSel = !allSel && keysAtT.some((id) => selectedKeys.has(id));
                  return (
                    <button
                      key={`sum_${tVal.toFixed(3)}`}
                      type="button"
                      title={`إطار ${Math.round(tVal * 30)} (${tVal.toFixed(2)}s) • اضغط لتحديد العمود • اسحب لتحريك كل عظام الإطار`}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        setPlaying(false);
                        setCurrentTime(tVal);
                        timeRef.current = tVal;
                        const mod = e.ctrlKey || e.metaKey || e.shiftKey;
                        const colBones = bonesMeta.filter((bm) =>
                          activeClip.keyframes.some((k) => Math.abs(k.time - tVal) < 0.015 && Boolean(k.bones[bm.key]))
                        );
                        setSelectedKeys((prev) => {
                          const next = mod ? new Set(prev) : new Set<string>();
                          if (allSel && mod) {
                            keysAtT.forEach((id) => next.delete(id));
                          } else {
                            keysAtT.forEach((id) => next.add(id));
                          }
                          return next;
                        });
                        if (colBones.length > 0) {
                          kfDragRef.current = {
                            startX: e.clientX,
                            baseClip: cloneClip(activeClipRef.current),
                            baseWasEdited: Boolean(overridesRef.current[activeClipRef.current.id]),
                            items: colBones.map((bm) => ({ bone: bm.key, fromTime: tVal })),
                            anchorBone: colBones[0].key,
                            anchorTime: tVal,
                            moved: false,
                            lastDeltaFrames: 0,
                            additive: mod,
                            isSummary: true,
                          };
                        }
                      }}
                      style={{ left: `${pct}%` }}
                      className="group absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center cursor-grab active:cursor-grabbing z-20"
                    >
                      <span
                        className={`block h-[9px] w-[9px] rotate-45 border transition-transform group-hover:scale-125 ${
                          allSel
                            ? 'bg-[#00a2ff] border-white shadow-[0_0_8px_rgba(0,162,255,0.85)]'
                            : someSel
                              ? 'bg-[#00a2ff]/55 border-[#7dd3fc]'
                              : 'bg-[#cfd6e0] border-[#1b1d21]'
                        }`}
                      />
                    </button>
                  );
                })}
                <div
                  style={{ left: `${progressPct}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-[1.5px] -translate-x-1/2 bg-[#00a2ff]/85 z-10"
                />
              </div>
            </div>
          </div>

          {/* Scrollable Bone Tracks with Marquee Box Multi-Select */}
          <div ref={tracksScrollRef} className="relative flex-1 overflow-y-auto overflow-x-hidden">
            <div className="flex relative min-h-full">
              {/* Left Bone Hierarchy Column */}
              <div className="w-48 shrink-0 border-r border-[#32363f] bg-[#1e2126]">
                {bonesMeta.map((bm, rIdx) => {
                  const isPrimary = bm.key === selectedBone;
                  const isMulti = selectedBones.includes(bm.key);
                  const boneKeys = activeClip.keyframes.filter((k) => Boolean(k.bones[bm.key]));
                  return (
                    <div
                      key={bm.key}
                      style={{ height: TRACK_ROW_H }}
                      onClick={(e) => {
                        if (e.ctrlKey || e.metaKey) {
                          selectBone(bm.key, true);
                        } else {
                          selectBone(bm.key, false);
                        }
                        if (e.shiftKey) {
                          const ids = boneKeys.map((kf) => makeKfId(bm.key, kf.time));
                          setSelectedKeys(new Set(ids));
                        }
                      }}
                      title="اضغط لاختيار العظم • Ctrl+M1 تحديد متعدد • Shift+Click لتحديد مفاتيح الصف"
                      className={`px-2.5 border-b border-white/[0.045] flex items-center justify-between text-[11px] font-medium cursor-pointer transition-colors ${
                        isPrimary
                          ? 'bg-[#2a3b4e] text-[#7dd3fc]'
                          : isMulti
                            ? 'bg-[#2e2b20] text-amber-200'
                            : rIdx % 2 === 0
                              ? 'bg-[#1f2228] text-zinc-300 hover:bg-[#272b33]'
                              : 'bg-[#1b1e23] text-zinc-300 hover:bg-[#272b33]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ChevronLeft className={`h-3 w-3 rotate-180 shrink-0 ${isPrimary ? 'text-[#00a2ff]' : isMulti ? 'text-amber-400' : 'text-zinc-500'}`} />
                        <span className="truncate">{bm.label}</span>
                      </div>
                      <span className="font-mono text-[9px] text-zinc-500 shrink-0">{boneKeys.length}</span>
                    </div>
                  );
                })}
              </div>

              {/* Right Keyframe Grid Canvas (supports Marquee box drag!) */}
              <div className="flex-1 px-2.5 bg-[#1a1d22]">
                <div
                  ref={tracksGridRef}
                  onPointerDown={(e) => {
                    if ((e.target as HTMLElement).closest('button')) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const sx = e.clientX - rect.left;
                    const sy = e.clientY - rect.top;
                    const additive = e.ctrlKey || e.metaKey || e.shiftKey;
                    const box: MarqueeBox = {
                      startX: sx,
                      startY: sy,
                      curX: sx,
                      curY: sy,
                      additive,
                      baseSelected: new Set(selectedKeys),
                    };
                    setMarquee(box);
                    marqueeRef.current = box;
                  }}
                  className="relative w-full h-full select-none"
                >
                  {/* Vertical subtle frame grid lines (matches ruler major marks) */}
                  <div className="pointer-events-none absolute inset-0">
                    {Array.from({ length: Math.max(1, Math.floor(frameTotal / 5) + 1) }).map((_, i) => {
                      const f = i * 5;
                      const frac = frameTotal > 0 ? f / frameTotal : 0;
                      return (
                        <div
                          key={`vg_${f}`}
                          style={{ left: `${frac * 100}%` }}
                          className="absolute top-0 bottom-0 w-px bg-white/[0.05]"
                        />
                      );
                    })}
                  </div>

                  {bonesMeta.map((bm, rIdx) => {
                    const isPrimary = bm.key === selectedBone;
                    const isMulti = selectedBones.includes(bm.key);
                    const boneKeys = activeClip.keyframes.filter((k) => Boolean(k.bones[bm.key]));
                    return (
                      <div
                        key={bm.key}
                        style={{ height: TRACK_ROW_H }}
                        className={`relative border-b border-white/[0.045] -mx-2.5 px-2.5 ${
                          isPrimary
                            ? 'bg-[#223042]/75'
                            : isMulti
                              ? 'bg-[#2c281c]/70'
                              : rIdx % 2 === 0
                                ? 'bg-[#1c1f24]'
                                : 'bg-[#181b20]'
                        }`}
                      >
                        <div className="relative h-full w-full">
                          {boneKeys.map((kfItem, idx) => {
                            const id = makeKfId(bm.key, kfItem.time);
                            const isKeySelected = selectedKeys.has(id);
                            const pct =
                              activeClip.duration > 0
                                ? THREE.MathUtils.clamp((kfItem.time / activeClip.duration) * 100, 0, 100)
                                : 0;
                            const nearHead = Math.abs(kfItem.time - currentTime) < 0.025;
                            return (
                              <button
                                key={`${bm.key}_${idx}`}
                                type="button"
                                title={`${bm.label} • إطار ${Math.round(kfItem.time * 30)} (${kfItem.time.toFixed(2)}s) • اسحب للتحريك`}
                                onPointerDown={(e) => {
                                  if (e.button !== 0) return;
                                  e.stopPropagation();
                                  setPlaying(false);
                                  const additive = e.ctrlKey || e.metaKey || e.shiftKey;
                                  selectBone(bm.key, e.ctrlKey || e.metaKey);
                                  const alreadySel = selectedKeysRef.current.has(id);
                                  const dragItems: Array<{ bone: BoneTrackKey; fromTime: number }> = [];
                                  if (alreadySel && selectedKeysRef.current.size > 0) {
                                    selectedKeysRef.current.forEach((kid) => {
                                      const parsed = parseKfId(kid);
                                      if (parsed) dragItems.push({ bone: parsed.bone, fromTime: parsed.time });
                                    });
                                  } else {
                                    dragItems.push({ bone: bm.key, fromTime: kfItem.time });
                                  }
                                  kfDragRef.current = {
                                    startX: e.clientX,
                                    baseClip: cloneClip(activeClipRef.current),
                                    baseWasEdited: Boolean(overridesRef.current[activeClipRef.current.id]),
                                    items: dragItems,
                                    anchorBone: bm.key,
                                    anchorTime: kfItem.time,
                                    moved: false,
                                    lastDeltaFrames: 0,
                                    additive,
                                  };
                                }}
                                style={{ left: `${pct}%` }}
                                className="group absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center cursor-grab active:cursor-grabbing z-20"
                              >
                                <span
                                  className={`block h-[10px] w-[10px] rotate-45 border-[1.5px] transition-transform group-hover:scale-125 ${
                                    isKeySelected
                                      ? 'bg-[#00a2ff] border-white scale-115 shadow-[0_0_9px_rgba(0,162,255,0.95)]'
                                      : nearHead
                                        ? 'bg-[#e6f4ff] border-[#00a2ff]'
                                        : isPrimary
                                          ? 'bg-[#2a313b] border-[#7dd3fc]'
                                          : isMulti
                                            ? 'bg-[#2e2b20] border-amber-400/90'
                                            : 'bg-[#23262c] border-[#cfd6e0]'
                                  }`}
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {/* Roblox Studio Blue Playhead Line */}
                  <div
                    style={{ left: `${progressPct}%` }}
                    className="pointer-events-none absolute top-0 bottom-0 w-[1.5px] -translate-x-1/2 bg-[#00a2ff]/90 z-10"
                  />

                  {/* Marquee Box Selection Overlay */}
                  {marquee && Math.hypot(marquee.curX - marquee.startX, marquee.curY - marquee.startY) > 4 && (
                    <div
                      style={{
                        left: Math.min(marquee.startX, marquee.curX),
                        top: Math.min(marquee.startY, marquee.curY),
                        width: Math.abs(marquee.curX - marquee.startX),
                        height: Math.abs(marquee.curY - marquee.startY),
                      }}
                      className="pointer-events-none absolute border border-[#00a2ff] bg-[#00a2ff]/20 z-30"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
