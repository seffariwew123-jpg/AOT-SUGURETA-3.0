/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, ChevronUp, Clapperboard, Cross, Droplets, Eye, Hammer, Hand, Heart, Menu, Package, RotateCcw, Scissors, Shield, Shirt, SlidersHorizontal, Sword, User, UserCheck, Venus, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimationStudio } from './components/AnimationStudio';
import { TitanBuilderStudio } from './components/TitanBuilderStudio';
import { OdmEngine } from './game/engine';
import { BodyPartKey, BodyPartsMap, CameraViewMode, DEFAULT_ODM_TUNING, GrabArrowKey, GRAPHICS_PRESET_CONFIGS, GraphicsPreset, HudSnapshot, OdmTuning, PartState, TitanPartKey, TitanPartsMap, TitanType } from './game/types';

const TUNING_STORAGE_KEY = 'aot_sugureta_tuning_v1';

const PRESET_OPTIONS: Array<{ id: GraphicsPreset; label: string }> = [
  { id: 'potato', label: 'بطاطا' },
  { id: 'low', label: 'منخفض' },
  { id: 'medium', label: 'متوسط' },
  { id: 'high', label: 'عالي' },
  { id: 'ultra', label: 'فائق' },
];

const FPS_CAP_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'مفتوح' },
  { value: 120, label: '120' },
  { value: 60, label: '60' },
  { value: 30, label: '30' },
];

function loadSavedTuning(): { tuning: OdmTuning; hadSaved: boolean } {
  try {
    const raw = window.localStorage.getItem(TUNING_STORAGE_KEY);
    if (!raw) return { tuning: { ...DEFAULT_ODM_TUNING }, hadSaved: false };
    const parsed = JSON.parse(raw) as Partial<OdmTuning>;
    return { tuning: { ...DEFAULT_ODM_TUNING, ...parsed }, hadSaved: true };
  } catch {
    return { tuning: { ...DEFAULT_ODM_TUNING }, hadSaved: false };
  }
}

const INITIAL_BODY_PARTS: BodyPartsMap = {
  head: { hp: 100, maxHp: 100, state: 'ok' },
  upperTorso: { hp: 100, maxHp: 100, state: 'ok' },
  lowerTorso: { hp: 100, maxHp: 100, state: 'ok' },
  leftArm: { hp: 65, maxHp: 65, state: 'ok' },
  rightArm: { hp: 65, maxHp: 65, state: 'ok' },
  leftLeg: { hp: 65, maxHp: 65, state: 'ok' },
  rightLeg: { hp: 65, maxHp: 65, state: 'ok' },
};

const PART_LABELS: Record<BodyPartKey, string> = {
  head: 'الرأس',
  upperTorso: 'الجذع العلوي',
  lowerTorso: 'الجذع السفلي',
  leftArm: 'الذراع اليسرى',
  rightArm: 'الذراع اليمنى',
  leftLeg: 'الساق اليسرى',
  rightLeg: 'الساق اليمنى',
};

const INITIAL_TITAN_PARTS: TitanPartsMap = {
  head: { hp: 100, maxHp: 100, state: 'ok' },
  upperTorso: { hp: 100, maxHp: 100, state: 'ok' },
  lowerTorso: { hp: 100, maxHp: 100, state: 'ok' },
  leftUpperArm: { hp: 60, maxHp: 60, state: 'ok' },
  leftLowerArm: { hp: 50, maxHp: 50, state: 'ok' },
  leftHand: { hp: 35, maxHp: 35, state: 'ok' },
  rightUpperArm: { hp: 60, maxHp: 60, state: 'ok' },
  rightLowerArm: { hp: 50, maxHp: 50, state: 'ok' },
  rightHand: { hp: 35, maxHp: 35, state: 'ok' },
  leftUpperLeg: { hp: 70, maxHp: 70, state: 'ok' },
  leftLowerLeg: { hp: 60, maxHp: 60, state: 'ok' },
  leftFoot: { hp: 40, maxHp: 40, state: 'ok' },
  rightUpperLeg: { hp: 70, maxHp: 70, state: 'ok' },
  rightLowerLeg: { hp: 60, maxHp: 60, state: 'ok' },
  rightFoot: { hp: 40, maxHp: 40, state: 'ok' },
};

const TITAN_PART_LABELS: Record<TitanPartKey, string> = {
  head: 'الرأس',
  upperTorso: 'الجذع العلوي',
  lowerTorso: 'الجذع السفلي',
  leftUpperArm: 'الذراع العلوية اليسرى',
  leftLowerArm: 'الذراع السفلية اليسرى',
  leftHand: 'اليد اليسرى',
  rightUpperArm: 'الذراع العلوية اليمنى',
  rightLowerArm: 'الذراع السفلية اليمنى',
  rightHand: 'اليد اليمنى',
  leftUpperLeg: 'الفخذ الأيسر',
  leftLowerLeg: 'الساق السفلية اليسرى',
  leftFoot: 'القدم اليسرى',
  rightUpperLeg: 'الفخذ الأيمن',
  rightLowerLeg: 'الساق السفلية اليمنى',
  rightFoot: 'القدم اليمنى',
};

function getCameraModeLabel(mode: CameraViewMode): string {
  if (mode === 'inside') return 'داخل العملاق';
  if (mode === 'first') return 'منظور أول';
  return 'منظور ثالث';
}

function getPartFill(state: PartState): string {
  if (state === 'regenerating') return '#38bdf8';
  if (state === 'severed') return '#ef4444';
  if (state === 'bandaged') return '#f1f5f9';
  if (state === 'damaged') return '#f59e0b';
  return '#22c55e';
}

function getPartStroke(state: PartState): string {
  if (state === 'regenerating') return '#e0f2fe';
  if (state === 'severed') return '#fee2e2';
  if (state === 'bandaged') return '#dc2626';
  if (state === 'damaged') return '#fde68a';
  return 'rgba(255,255,255,0.45)';
}

const INITIAL_HUD: HudSnapshot = {
  started: false,
  role: 'human',
  titanType: 'attack',
  titanPhase: 'human',
  titanCooldown: 0,
  titanRegenerating: false,
  titanFreeFalling: false,
  titanNapePeek: false,
  titanTripping: false,
  titanCrawling: false,
  titanLimping: false,
  titanCombatMode: 'grab',
  titanBlocking: false,
  titanWaitForLandJump: false,
  yellowFlash: 0,
  shifterMarksActive: false,
  clothesTorn: false,
  nearClothingStation: false,
  lockEnabled: true,
  pointerLocked: false,
  speed: 0,
  altitude: 0,
  gas: 100,
  leftHooked: false,
  rightHooked: false,
  leftDist: 0,
  rightDist: 0,
  targetInRange: false,
  targetIsGround: false,
  targetDist: 0,
  targetScreenX: 0.5,
  targetScreenY: 0.5,
  crosshairX: 0.5,
  crosshairY: 0.5,
  boosting: false,
  megadashing: false,
  dodging: false,
  sliding: false,
  grounded: true,
  weaponMode: 'swords',
  bladeSegments: 8,
  leftBladeSegments: 8,
  rightBladeSegments: 8,
  bladeBroken: false,
  bladesEjected: false,
  leftBagBlades: 6,
  rightBagBlades: 6,
  leftSpears: 4,
  rightSpears: 4,
  spearsEmpty: false,
  reloadingBlades: false,
  attacking: false,
  nearResupply: false,
  nearMedStation: false,
  dummyHits: 0,
  dummyHitFlash: 0,
  hp: 100,
  bleeding: false,
  bleedingCount: 0,
  unbandagedSeveredCount: 0,
  dead: false,
  deathCause: '',
  crawling: false,
  lowerTorsoFatalCrawl: false,
  hopping: false,
  canLeftHook: true,
  canRightHook: true,
  canLeftWeapon: true,
  canRightWeapon: true,
  camViewMode: 'third',
  titanHp: 10000,
  titanMaxHp: 10000,
  bodyParts: INITIAL_BODY_PARTS,
  titanParts: INITIAL_TITAN_PARTS,
  titanRegenSeconds: {},
  titanRegenProgress: {},
  titanRegenWaiting: {},
  titanKickCooldownL: 0,
  titanKickCooldownR: 0,
  titanHoldingTarget: 'none',
  titanTargetNear: false,
  titanTargetAlive: true,
  titanCarcassHoldTimer: 0,
  playerGrabbed: false,
  playerGrabHasBlade: false,
  playerGrabHasSpear: false,
  playerGrabQteCount: 0,
  playerGrabQteTotal: 10,
  playerGrabQteKey: 'ArrowUp',
  playerGrabQteX: 0.5,
  playerGrabQteY: 0.42,
  playerGrabTrapTimer: 0,
  playerGrabTrapDuration: 40,
  titanFaceDamaged: false,
  titanEyeHealTimer: 0,
  titanEyeHealDuration: 10,
  titanHardened: false,
  titanHardeningTimer: 0,
  titanHardeningDuration: 30,
  titanHardeningBlockMsg: '',
  titanRoarCooldown: 0,
  titanRoarActive: false,
  titanRoarDistort: 0,
  titanCrystalStatueActive: false,
  titanCrystalStatueTimer: 0,
  titanCrystalStatueShattering: false,
  mindlessArenaActive: false,
  mindlessCount: 0,
  pureMindlessCount: 0,
  abnormalCount: 0,
  playerGrabIsMindless: false,
  playerGrabTimeLeft: 0,
  playerGrabTimeLimit: 5,
  armoredLegArmorBroken: false,
  armoredLegArmorRegen: 0,
  fps: 0,
};

function renderGrabArrowIcon(key: GrabArrowKey) {
  if (key === 'ArrowUp') return <ArrowUp className="h-9 w-9" />;
  if (key === 'ArrowDown') return <ArrowDown className="h-9 w-9" />;
  if (key === 'ArrowLeft') return <ArrowLeft className="h-9 w-9" />;
  return <ArrowRight className="h-9 w-9" />;
}

function getGrabArrowLabel(key: GrabArrowKey): string {
  if (key === 'ArrowUp') return 'سهم علوي';
  if (key === 'ArrowDown') return 'سهم سفلي';
  if (key === 'ArrowLeft') return 'سهم أيسر';
  return 'سهم أيمن';
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OdmEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [tuning, setTuning] = useState<OdmTuning>(() => loadSavedTuning().tuning);
  const [dockOpen, setDockOpen] = useState(true);
  const [systemOpen, setSystemOpen] = useState(false);
  const [systemTab, setSystemTab] = useState<'perf' | 'controls' | 'tools'>('perf');
  const [arenaPanelOpen, setArenaPanelOpen] = useState(true);
  const [studioOpen, setStudioOpen] = useState(false);
  const [animStudioOpen, setAnimStudioOpen] = useState(false);

  const updateTuning = useCallback((patch: Partial<OdmTuning>) => {
    setTuning((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.setTuning(next);
      try {
        window.localStorage.setItem(TUNING_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const applyGraphicsPreset = useCallback(
    (preset: GraphicsPreset) => {
      const cfg = GRAPHICS_PRESET_CONFIGS[preset];
      updateTuning({
        graphicsPreset: preset,
        resolutionScale: cfg.resolutionScale,
        particleDensity: cfg.particleDensity,
        drawDistance: cfg.drawDistance,
        envReflections: cfg.envReflections,
        titanAnimLod: cfg.titanAnimLod,
        fpsCap: cfg.fpsCap,
      });
    },
    [updateTuning]
  );

  const resetAllSettings = useCallback(() => {
    updateTuning({ ...DEFAULT_ODM_TUNING });
  }, [updateTuning]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new OdmEngine(el, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;

    const saved = loadSavedTuning();
    if (!saved.hadSaved && engine.isRunningSoftwareGl()) {
      const cfg = GRAPHICS_PRESET_CONFIGS.low;
      const autoTuning: OdmTuning = {
        ...DEFAULT_ODM_TUNING,
        graphicsPreset: 'low',
        resolutionScale: cfg.resolutionScale,
        particleDensity: cfg.particleDensity,
        drawDistance: cfg.drawDistance,
        envReflections: cfg.envReflections,
        titanAnimLod: cfg.titanAnimLod,
        fpsCap: cfg.fpsCap,
      };
      setTuning(autoTuning);
      engine.setTuning(autoTuning);
    } else {
      engine.setTuning(saved.tuning);
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const toggleSound = () => {
    updateTuning({ soundEnabled: !tuning.soundEnabled });
  };

  const handleStart = () => {
    engineRef.current?.start();
  };

  const handleReset = () => {
    engineRef.current?.resetPlayer();
  };

  const isTitanForm =
    hud.titanPhase === 'forming' ||
    hud.titanPhase === 'roaring' ||
    hud.titanPhase === 'titan' ||
    hud.titanPhase === 'napePeek' ||
    hud.titanPhase === 'kneeling' ||
    hud.titanPhase === 'fallingExit' ||
    hud.titanPhase === 'explodeExit';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#cfd7dc]">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Golden Titan Lightning Flash Overlay */}
      {hud.started && hud.yellowFlash > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 bg-amber-200"
          style={{ opacity: Math.min(0.75, hud.yellowFlash * 0.65) }}
        />
      )}

      {/* Optional Compact Numeric FPS Counter (only when toggled ON in Settings) */}
      {hud.started && tuning.showFps && (
        <div
          dir="ltr"
          className="font-hud pointer-events-none fixed top-4 left-4 z-20 rounded-md border border-white/15 bg-[rgba(15,20,26,0.9)] px-2.5 py-1 text-xs font-bold text-amber-300 shadow-[0_4px_12px_rgba(0,0,0,0.4)]"
        >
          {hud.fps} FPS
        </div>
      )}

      {/* Top-Center Role Switcher: Human | Attack | Female | Armored */}
      {hud.started && (
        <div
          dir="ltr"
          className="fixed top-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-white/15 bg-[rgba(15,20,26,0.88)] p-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
        >
          <button
            onClick={() => engineRef.current?.setRole('human')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-bold tracking-wide transition-colors ${
              hud.role === 'human'
                ? 'bg-white text-stone-950 shadow'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>Human</span>
          </button>
          <button
            onClick={() => engineRef.current?.setRole('shifter', 'attack')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-bold tracking-wide transition-colors ${
              hud.role === 'shifter' && hud.titanType === 'attack'
                ? 'bg-red-600 text-white shadow'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Sword className="h-3.5 w-3.5" />
            <span>Attack</span>
          </button>
          <button
            onClick={() => engineRef.current?.setRole('shifter', 'female')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-bold tracking-wide transition-colors ${
              hud.role === 'shifter' && hud.titanType === 'female'
                ? 'bg-pink-500 text-white shadow'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Venus className="h-3.5 w-3.5" />
            <span>Female</span>
          </button>
          <button
            onClick={() => engineRef.current?.setRole('shifter', 'armored')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-bold tracking-wide transition-colors ${
              hud.role === 'shifter' && hud.titanType === 'armored'
                ? 'bg-[#d6c59f] text-stone-950 shadow'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            <span>Armored</span>
          </button>
        </div>
      )}

      {/* Minimal Top-Left Numeric HUD (active once started) */}
      {hud.started && (
        <div
          dir="ltr"
          className="pointer-events-none fixed top-5 left-5 z-10 flex flex-col gap-3 text-white"
        >
          <div className="flex items-baseline gap-5">
            <div>
              <div className="font-hud text-4xl font-bold leading-none tracking-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
                {hud.speed}
              </div>
              <div className="mt-1 text-[11px] font-semibold text-white/80 drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)]">
                م/ث · السرعة
              </div>
            </div>
            <div className="h-8 w-px bg-white/25" />
            <div>
              <div className="font-hud text-2xl font-semibold leading-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
                {hud.altitude}m
              </div>
              <div className="mt-1 text-[11px] font-semibold text-white/80 drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)]">
                الارتفاع
              </div>
            </div>
          </div>

          {hud.role === 'human' ? (
            <>
              {/* Infinite gas pressure bar */}
              <div className="w-44">
                <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                  <span>ضغط الغاز</span>
                  <span className="font-hud text-sm leading-none">∞</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[rgba(15,20,26,0.65)]">
                  <div
                    className="h-full"
                    style={{ width: '100%', backgroundColor: '#f59e0b' }}
                  />
                </div>
              </div>

              {/* Active weapon status: Swords (8 segments + 2-step R) OR Thunder Spears (4+4 = 8), keeping hip bags ALWAYS visible! */}
              <div className="w-60">
                <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                  <span className="flex items-center gap-1.5">
                    <span className={hud.weaponMode === 'spears' ? 'text-emerald-300' : 'text-sky-200'}>
                      {hud.weaponMode === 'spears'
                        ? `رماح الرعد (${hud.leftSpears + hud.rightSpears}/8)`
                        : `السيوف (${hud.leftBagBlades + hud.rightBagBlades})`}
                    </span>
                    <span className="rounded bg-white/15 px-1 text-[9px] font-bold text-white/80">T</span>
                  </span>
                  <span
                    className={`font-hud text-xs leading-none ${
                      hud.weaponMode === 'spears'
                        ? hud.spearsEmpty
                          ? 'text-red-400'
                          : 'text-emerald-300'
                        : hud.bladeBroken
                          ? 'text-red-400'
                          : 'text-sky-200'
                    }`}
                  >
                    {hud.weaponMode === 'spears'
                      ? hud.spearsEmpty
                        ? 'اذهب للتعبئة'
                        : `${hud.leftSpears} | ${hud.rightSpears}`
                      : hud.reloadingBlades
                        ? 'تبديل...'
                        : hud.bladeBroken
                          ? hud.leftBagBlades > 0 && hud.rightBagBlades > 0
                            ? 'اضغط R للتركيب'
                            : 'اذهب للتعبئة'
                          : `${hud.bladeSegments}/8`}
                  </span>
                </div>

                {hud.weaponMode === 'swords' ? (
                  <div className="grid grid-cols-8 gap-0.5">
                    {Array.from({ length: 8 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-1.5 rounded-[1px] transition-colors"
                        style={{
                          backgroundColor:
                            idx < hud.bladeSegments
                              ? hud.bladeSegments <= 2
                                ? '#f87171'
                                : '#7dd3fc'
                              : 'rgba(15,20,26,0.6)',
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="grid flex-1 grid-cols-4 gap-1">
                      {Array.from({ length: 4 }).map((_, idx) => (
                        <div
                          key={`l-${idx}`}
                          className="h-2 rounded-[2px] transition-colors"
                          style={{
                            backgroundColor: idx < hud.leftSpears ? '#34d399' : 'rgba(15,20,26,0.6)',
                          }}
                        />
                      ))}
                    </div>
                    <span className="h-2.5 w-[1px] bg-white/30" />
                    <div className="grid flex-1 grid-cols-4 gap-1">
                      {Array.from({ length: 4 }).map((_, idx) => (
                        <div
                          key={`r-${idx}`}
                          className="h-2 rounded-[2px] transition-colors"
                          style={{
                            backgroundColor: idx < hud.rightSpears ? '#22d3ee' : 'rgba(15,20,26,0.6)',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-1 flex items-center justify-between text-[10px] font-semibold text-white/75 drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                  <span>شنطة يسار: {hud.leftBagBlades}/6</span>
                  <span>شنطة يمين: {hud.rightBagBlades}/6</span>
                </div>
              </div>

              {/* Static Left / Right hook engagement + Lock + Slide indicators */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                <span
                  className={
                    !hud.canLeftHook
                      ? 'text-red-400 line-through'
                      : hud.leftHooked
                        ? 'text-amber-300'
                        : 'text-white/60'
                  }
                >
                  L · {!hud.canLeftHook ? 'مفقود' : hud.leftHooked ? `${hud.leftDist}m` : 'جاهز'}
                </span>
                <span className="text-white/30">|</span>
                <span
                  className={
                    !hud.canRightHook
                      ? 'text-red-400 line-through'
                      : hud.rightHooked
                        ? 'text-amber-300'
                        : 'text-white/60'
                  }
                >
                  R · {!hud.canRightHook ? 'مفقود' : hud.rightHooked ? `${hud.rightDist}m` : 'جاهز'}
                </span>
                <span className="text-white/30">|</span>
                <span className={hud.lockEnabled ? 'text-white/90' : 'text-sky-300'}>
                  {hud.lockEnabled ? '² قفل مفعل' : '² تصويب بالماوس'}
                </span>
                <span className="text-white/30">|</span>
                <span className="flex items-center gap-1 text-sky-200/95">
                  <Eye className="h-3 w-3" />
                  <span>I · {getCameraModeLabel(hud.camViewMode)}</span>
                </span>
                {hud.sliding && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-amber-200">انزلاق</span>
                  </>
                )}
                {hud.boosting && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-amber-300">غاز</span>
                  </>
                )}
                {hud.megadashing && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-orange-300">ميغاداش</span>
                  </>
                )}
                {hud.dodging && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-sky-200">دودج</span>
                  </>
                )}
                {hud.nearResupply && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-sky-300">محطة التعبئة</span>
                  </>
                )}
              </div>
            </>
          ) : (
            <div dir="rtl" className="flex flex-col items-start gap-2">
              <div className="flex items-center gap-2 rounded-md border border-amber-400/40 bg-[rgba(18,16,12,0.85)] px-3 py-1.5 text-xs font-bold text-amber-200 shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
                <Zap className="h-3.5 w-3.5 text-amber-400" />
                <span>
                  {hud.titanPhase === 'human' && (hud.titanType === 'female' ? 'اضغط F للتحول إلى العملاق الأنثى' : hud.titanType === 'armored' ? 'اضغط F للتحول إلى العملاق المدرّع' : 'اضغط F للتحول إلى العملاق')}
                  {hud.titanPhase === 'biting' && 'عض اليد...'}
                  {hud.titanPhase === 'charging' && 'تدفق الكهرباء...'}
                  {hud.titanPhase === 'strike' && 'الصاعقة!'}
                  {hud.titanPhase === 'forming' && (hud.titanType === 'female' ? 'يتشكل جسم العملاق الأنثى...' : hud.titanType === 'armored' ? 'يتشكل درع العملاق المدرّع...' : 'يتشكل جسم العملاق...')}
                  {hud.titanPhase === 'roaring' && (hud.titanType === 'female' ? 'صرخة العملاق الأنثى!' : hud.titanType === 'armored' ? 'زئير المدرّع الثقيل!' : 'زئير العملاق!')}
                  {hud.titanPhase === 'titan' && (
                    hud.titanFreeFalling
                      ? 'سقوط حر متسارع! انظر للأسفل لتسريع الهبوط · G خروج في الهواء'
                      : hud.titanBlocking
                        ? 'دفاع X (F)'
                        : hud.titanCombatMode === 'combat'
                          ? hud.titanType === 'female'
                            ? 'نمط القتال (الأنثى) · M1 لكمة · Q/E ركلة · C ركلة الرقبة · T تصلب · Z تجمد · X صراخ · R إمساك'
                            : hud.titanType === 'armored'
                              ? 'نمط القتال (المدرّع) · M1 لكمة · Q/E ركلة · C خبطة الأرض · Z اندفاع الاختراق · T كسر درع الساق · X صراخ · R إمساك'
                              : 'نمط القتال · M1 لكمة · Q/E ركلة · C هجمة الاندفاع · T تصلب · Z تجمد · X صراخ · R إمساك'
                          : hud.titanHoldingTarget !== 'none'
                            ? hud.titanType === 'armored'
                              ? 'ممسك باللاعب · Q/E إنزال · M1 رمي · Y أكل · F تثبيت (40ث) · X صراخ'
                              : 'ممسك باللاعب · Q/E إنزال · M1 رمي · Y أكل · F تثبيت (40ث) · Z تجمد · X صراخ'
                            : hud.titanType === 'armored'
                              ? 'نمط الإمساك (المدرّع) · Q/E إمساك · C خبطة الأرض · Z اندفاع الاختراق · T كسر درع الساق · R قتال · X صراخ'
                              : 'نمط الإمساك · Q/E إمساك يسار/يمين · C قدرة خاصة · R قتال · F تثبيت (40ث) · Z تجمد · X صراخ'
                  )}
                  {hud.titanPhase === 'napePeek' && (
                    hud.titanHoldingTarget !== 'none'
                      ? 'خروج جزئي (اللاعب لا يزال ممسوكاً) · G دخول · F نزع وتثبيت 40ث'
                      : 'خروج جزئي من مؤخرة العنق · G دخول · F نزع التحول'
                  )}
                  {hud.titanPhase === 'fallingExit' && (
                    hud.titanWaitForLandJump
                      ? 'بانتظار الاصطدام بالأرض للقفز فوراً...'
                      : 'خروج جوي (G) · اضغط F للقفز عند الاصطدام أو G للدخول مجدداً'
                  )}
                  {hud.titanPhase === 'explodeExit' && 'انفجر العملاق! جاري الخروج للنجاة من الرأس والجذع...'}
                  {hud.titanPhase === 'kneeling' && 'ينزل العملاق على ركبتيه...'}
                  {hud.titanPhase === 'emerging' && 'شق مؤخرة العنق والخروج...'}
                  {hud.titanPhase === 'cooldown' && `تجدد وتبريد: ${hud.titanCooldown.toFixed(1)}ث`}
                </span>
              </div>
              {hud.titanHardened && (
                <div className="flex items-center gap-2 rounded-md border border-sky-300/70 bg-sky-950/90 px-3 py-1 text-[11px] font-bold text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.4)]">
                  <span>تصلب مفعّل (ضرر اللكمة ×2 · محمي ضد السيوف)</span>
                  <span className="font-hud text-sky-300">{hud.titanHardeningTimer.toFixed(1)}s</span>
                </div>
              )}
              {hud.titanType === 'armored' && hud.titanPhase === 'titan' && (
                <div className={`flex items-center gap-2 rounded-md border px-3 py-1 text-[11px] font-bold shadow ${
                  hud.armoredLegArmorBroken
                    ? 'border-amber-300/70 bg-amber-950/90 text-amber-100'
                    : 'border-stone-400/50 bg-stone-900/85 text-stone-200'
                }`}>
                  <Shield className="h-3.5 w-3.5 text-[#d6c59f]" />
                  <span>
                    {hud.armoredLegArmorBroken
                      ? `درع الساق مكسور — الركض (Shift) واندفاع (Z) متاحان · إعادة التشكّل: ${Math.round((hud.armoredLegArmorRegen ?? 0) * 100)}%`
                      : 'درع الساق سليم — اضغط T لكسره وفتح الركض (Shift) واندفاع (Z)'}
                  </span>
                </div>
              )}
              {hud.titanHardeningBlockMsg && (
                <div className="rounded-md border border-sky-300/60 bg-[rgba(8,28,44,0.92)] px-3 py-1 text-[11px] font-bold text-sky-200 shadow">
                  {hud.titanHardeningBlockMsg}
                </div>
              )}
              {hud.titanCrystalStatueActive && (
                <div className={`flex items-center gap-2 rounded-md border px-3 py-1 text-[11px] font-bold shadow ${
                  hud.titanCrystalStatueShattering
                    ? 'border-sky-200 bg-sky-900/95 text-white'
                    : 'border-sky-400/55 bg-sky-950/85 text-sky-200'
                }`}>
                  <span>
                    {hud.titanCrystalStatueShattering
                      ? 'يتشقق تمثال الكريستال وينهار الآن!'
                      : `تمثال الكريستال متجمد (جدار صلب): ${hud.titanCrystalStatueTimer.toFixed(1)}s`}
                  </span>
                </div>
              )}
              {hud.titanRoarCooldown > 0 && hud.titanPhase === 'titan' && (
                <div className="rounded border border-amber-400/40 bg-black/70 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  تبريد الصراخ (X): {hud.titanRoarCooldown.toFixed(1)}s
                </div>
              )}
              {hud.titanCarcassHoldTimer > 0 && (
                <div className={`flex items-center gap-2 rounded-md border px-3 py-1 text-[11px] font-bold shadow ${
                  hud.titanCarcassHoldTimer <= 10
                    ? 'border-red-400/70 bg-red-950/92 text-red-200'
                    : 'border-cyan-400/45 bg-cyan-950/85 text-cyan-200'
                }`}>
                  <Hand className="h-3.5 w-3.5" />
                  <span>
                    {hud.titanCarcassHoldTimer <= 10
                      ? `بدأ تحلل الجسد (${hud.titanCarcassHoldTimer.toFixed(1)}ث حتى انكسار الذراع)`
                      : `جسد العملاق متماسك ومثبت: ${hud.titanCarcassHoldTimer.toFixed(1)}ث`}
                  </span>
                </div>
              )}
              {hud.titanPhase === 'titan' && hud.titanCombatMode === 'combat' && (hud.titanKickCooldownL > 0 || hud.titanKickCooldownR > 0) && (
                <div className="flex items-center gap-2 text-[10px] font-bold">
                  {hud.titanKickCooldownL > 0 && (
                    <span className="rounded border border-sky-400/40 bg-black/70 px-2 py-0.5 text-sky-200">
                      ركلة يسار (Q): {hud.titanKickCooldownL.toFixed(1)}ث
                    </span>
                  )}
                  {hud.titanKickCooldownR > 0 && (
                    <span className="rounded border border-sky-400/40 bg-black/70 px-2 py-0.5 text-sky-200">
                      ركلة يمين (E): {hud.titanKickCooldownR.toFixed(1)}ث
                    </span>
                  )}
                </div>
              )}
              {hud.titanPhase === 'titan' && hud.titanCombatMode === 'grab' && hud.titanTargetNear && hud.titanHoldingTarget === 'none' && (
                <div className="rounded border border-cyan-400/40 bg-black/70 px-2.5 py-0.5 text-[10px] font-bold text-cyan-200">
                  اللاعب قريب! اضغط Q أو E للإمساك به
                </div>
              )}
              {hud.titanPhase === 'cooldown' && (
                <div className="h-1.5 w-48 overflow-hidden rounded-[2px] bg-[rgba(15,20,26,0.75)]">
                  <div
                    className="h-full transition-all duration-100"
                    style={{
                      width: `${Math.max(0, Math.min(100, (1 - hud.titanCooldown / 20) * 100))}%`,
                      backgroundColor: hud.titanRegenerating ? '#38bdf8' : '#f59e0b',
                    }}
                  />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                <span className={hud.lockEnabled ? 'text-white/90' : 'text-sky-300'}>
                  {hud.lockEnabled ? '² قفل مفعل' : '² تصويب بالماوس'}
                </span>
                <span className="text-white/30">|</span>
                <span className="flex items-center gap-1 text-amber-200/95">
                  <Eye className="h-3 w-3" />
                  <span>I · {getCameraModeLabel(hud.camViewMode)}</span>
                </span>
                {hud.titanFreeFalling && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-red-300">سقوط حر</span>
                  </>
                )}
                {hud.titanTripping && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-orange-300">فقدان التوازن</span>
                  </>
                )}
                {hud.titanCrawling && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-amber-300">زحف</span>
                  </>
                )}
                {hud.titanLimping && !hud.titanCrawling && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-yellow-300">عرج</span>
                  </>
                )}
                {hud.titanPhase === 'titan' && hud.titanType === 'attack' && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className={hud.titanCombatMode === 'combat' ? 'text-rose-300' : 'text-cyan-300'}>
                      {hud.titanCombatMode === 'combat' ? 'قتال' : 'إمساك'}
                    </span>
                  </>
                )}
                {hud.titanBlocking && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-sky-300">دفاع X</span>
                  </>
                )}
                {hud.sliding && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-amber-200">انزلاق</span>
                  </>
                )}
                {hud.clothesTorn && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="flex items-center gap-1 text-orange-300">
                      <Shirt className="h-3.5 w-3.5" />
                      <span>الملابس ممزقة</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Side Body Damage & Health Panel (Switches immediately on forming to clean 15-part Titan Diagram) */}
      {hud.started && isTitanForm ? (
        <div
          dir="rtl"
          className="pointer-events-auto fixed top-20 right-4 z-10 w-48 rounded-lg border border-amber-400/35 bg-[rgba(18,16,14,0.92)] p-2.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
        >
          <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
            <span className="flex items-center gap-1 text-amber-200">
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              <span>جسد العملاق</span>
            </span>
            <span className="font-hud text-[11px] text-amber-300">
              {Math.max(0, Math.round(hud.titanHp)).toLocaleString()}/{hud.titanMaxHp.toLocaleString()}
            </span>
          </div>

          {/* Titan HP Bar */}
          {(() => {
            const hpPct = Math.max(0, Math.min(100, (hud.titanHp / Math.max(1, hud.titanMaxHp)) * 100));
            return (
              <div className="mb-2 h-2 w-full overflow-hidden rounded-sm bg-black/55">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${hpPct}%`,
                    backgroundColor: hpPct <= 30 ? '#ef4444' : hpPct <= 65 ? '#f59e0b' : '#22c55e',
                  }}
                />
              </div>
            );
          })()}

          {/* Clean Solid 15-Part Clickable Titan SVG Silhouette (no dashed lines, no hover tooltips) */}
          <div className="flex justify-center py-0.5">
            <svg viewBox="0 0 124 198" className="h-44 w-28 overflow-visible">
              {/* Head */}
              <rect
                x="46"
                y="4"
                width="32"
                height="26"
                rx="4"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.head.state)}
                fillOpacity={hud.titanParts.head.state === 'ok' ? 0.92 : 0.7}
                stroke={getPartStroke(hud.titanParts.head.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('head')}
              />

              {/* Upper Torso */}
              <rect
                x="35"
                y="33"
                width="54"
                height="36"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.upperTorso.state)}
                fillOpacity={hud.titanParts.upperTorso.state === 'ok' ? 0.92 : 0.7}
                stroke={getPartStroke(hud.titanParts.upperTorso.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('upperTorso')}
              />

              {/* Lower Torso */}
              <rect
                x="38"
                y="72"
                width="48"
                height="25"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.lowerTorso.state)}
                fillOpacity={hud.titanParts.lowerTorso.state === 'ok' ? 0.92 : 0.7}
                stroke={getPartStroke(hud.titanParts.lowerTorso.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('lowerTorso')}
              />

              {/* Right Upper Arm (screen-left) */}
              <rect
                x="11"
                y="34"
                width="20"
                height="24"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.rightUpperArm.state)}
                fillOpacity={hud.titanParts.rightUpperArm.state === 'ok' ? 0.92 : 0.68}
                stroke={getPartStroke(hud.titanParts.rightUpperArm.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('rightUpperArm')}
              />

              {/* Right Lower Arm (screen-left) */}
              <rect
                x="11"
                y="61"
                width="20"
                height="24"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.rightLowerArm.state)}
                fillOpacity={hud.titanParts.rightLowerArm.state === 'ok' ? 0.92 : 0.68}
                stroke={getPartStroke(hud.titanParts.rightLowerArm.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('rightLowerArm')}
              />

              {/* Right Hand (screen-left) */}
              <rect
                x="10"
                y="88"
                width="22"
                height="18"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.rightHand.state)}
                fillOpacity={hud.titanParts.rightHand.state === 'ok' ? 0.94 : 0.68}
                stroke={getPartStroke(hud.titanParts.rightHand.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('rightHand')}
              />

              {/* Left Upper Arm (screen-right) */}
              <rect
                x="93"
                y="34"
                width="20"
                height="24"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.leftUpperArm.state)}
                fillOpacity={hud.titanParts.leftUpperArm.state === 'ok' ? 0.92 : 0.68}
                stroke={getPartStroke(hud.titanParts.leftUpperArm.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('leftUpperArm')}
              />

              {/* Left Lower Arm (screen-right) */}
              <rect
                x="93"
                y="61"
                width="20"
                height="24"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.leftLowerArm.state)}
                fillOpacity={hud.titanParts.leftLowerArm.state === 'ok' ? 0.92 : 0.68}
                stroke={getPartStroke(hud.titanParts.leftLowerArm.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('leftLowerArm')}
              />

              {/* Left Hand (screen-right) */}
              <rect
                x="92"
                y="88"
                width="22"
                height="18"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.leftHand.state)}
                fillOpacity={hud.titanParts.leftHand.state === 'ok' ? 0.94 : 0.68}
                stroke={getPartStroke(hud.titanParts.leftHand.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('leftHand')}
              />

              {/* Right Upper Leg (screen-left) */}
              <rect
                x="39"
                y="101"
                width="21"
                height="32"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.rightUpperLeg.state)}
                fillOpacity={hud.titanParts.rightUpperLeg.state === 'ok' ? 0.92 : 0.68}
                stroke={getPartStroke(hud.titanParts.rightUpperLeg.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('rightUpperLeg')}
              />

              {/* Right Lower Leg (screen-left) */}
              <rect
                x="39"
                y="136"
                width="21"
                height="32"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.rightLowerLeg.state)}
                fillOpacity={hud.titanParts.rightLowerLeg.state === 'ok' ? 0.92 : 0.68}
                stroke={getPartStroke(hud.titanParts.rightLowerLeg.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('rightLowerLeg')}
              />

              {/* Right Foot (screen-left) */}
              <rect
                x="37"
                y="171"
                width="23"
                height="19"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.rightFoot.state)}
                fillOpacity={hud.titanParts.rightFoot.state === 'ok' ? 0.94 : 0.68}
                stroke={getPartStroke(hud.titanParts.rightFoot.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('rightFoot')}
              />

              {/* Left Upper Leg (screen-right) */}
              <rect
                x="64"
                y="101"
                width="21"
                height="32"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.leftUpperLeg.state)}
                fillOpacity={hud.titanParts.leftUpperLeg.state === 'ok' ? 0.92 : 0.68}
                stroke={getPartStroke(hud.titanParts.leftUpperLeg.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('leftUpperLeg')}
              />

              {/* Left Lower Leg (screen-right) */}
              <rect
                x="64"
                y="136"
                width="21"
                height="32"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.leftLowerLeg.state)}
                fillOpacity={hud.titanParts.leftLowerLeg.state === 'ok' ? 0.92 : 0.68}
                stroke={getPartStroke(hud.titanParts.leftLowerLeg.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('leftLowerLeg')}
              />

              {/* Left Foot (screen-right) */}
              <rect
                x="64"
                y="171"
                width="23"
                height="19"
                rx="3"
                className="cursor-pointer transition-opacity hover:opacity-80"
                fill={getPartFill(hud.titanParts.leftFoot.state)}
                fillOpacity={hud.titanParts.leftFoot.state === 'ok' ? 0.94 : 0.68}
                stroke={getPartStroke(hud.titanParts.leftFoot.state)}
                strokeWidth={1.3}
                onClick={() => engineRef.current?.debugDamageTitanPart('leftFoot')}
              />
            </svg>
          </div>

          {/* Movement penalty badges */}
          {(hud.titanTripping || hud.titanCrawling || hud.titanLimping) && (
            <div className="mb-1.5 flex flex-wrap gap-1 text-[9px] font-bold">
              {hud.titanTripping && (
                <span className="rounded bg-orange-500/30 px-1.5 py-0.5 text-orange-200">فقدان التوازن</span>
              )}
              {hud.titanCrawling && (
                <span className="rounded bg-amber-500/30 px-1.5 py-0.5 text-amber-200">زحف</span>
              )}
              {hud.titanLimping && !hud.titanCrawling && (
                <span className="rounded bg-yellow-500/25 px-1.5 py-0.5 text-yellow-200">عرج</span>
              )}
            </div>
          )}

          {/* Regenerating parts countdown list */}
          {(() => {
            const damagedKeys = (Object.keys(TITAN_PART_LABELS) as TitanPartKey[]).filter(
              (k) => hud.titanParts[k].state !== 'ok'
            );
            if (damagedKeys.length === 0) {
              return (
                <div className="mt-1.5 border-t border-white/10 pt-2 text-center text-[10px] font-semibold text-emerald-300/90">
                  جسد العملاق مكتمل
                </div>
              );
            }
            return (
              <div className="mt-1.5 border-t border-white/10 pt-2">
                <div className="mb-1.5 flex items-center justify-between text-[9.5px] font-bold text-white/65">
                  <span>الأطراف المتضررة</span>
                  <span className="font-hud rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-amber-200">
                    {damagedKeys.length}
                  </span>
                </div>
                <div className="titan-scroll flex max-h-36 flex-col gap-1.5 overflow-y-auto pl-1">
                  {damagedKeys.map((k) => {
                    const waiting = Boolean(hud.titanRegenWaiting[k]);
                    const prog = Math.max(0, Math.min(1, hud.titanRegenProgress[k] ?? 0));
                    const pct = Math.round(prog * 100);
                    const secs = hud.titanRegenSeconds[k];
                    const phaseLabel = waiting
                      ? 'بالانتظار'
                      : prog < 0.35
                        ? 'عظم'
                        : prog < 0.68
                          ? 'عضل'
                          : 'جلد';
                    const barColor = waiting
                      ? '#64748b'
                      : prog < 0.35
                        ? '#f59e0b'
                        : prog < 0.68
                          ? '#f43f5e'
                          : '#38bdf8';
                    return (
                      <div
                        key={k}
                        className="rounded border border-white/10 bg-white/[0.045] px-2 py-1.5"
                      >
                        <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
                          <span className="truncate font-semibold text-white/90">
                            {TITAN_PART_LABELS[k]}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            <span
                              className="rounded px-1 py-0.5 text-[8.5px] font-bold leading-none"
                              style={{
                                backgroundColor: waiting
                                  ? 'rgba(100,116,139,0.28)'
                                  : `${barColor}28`,
                                color: waiting ? '#cbd5e1' : barColor,
                              }}
                            >
                              {phaseLabel}
                            </span>
                            {!waiting && secs !== undefined && (
                              <span className="font-hud text-[9.5px] font-bold text-white/85">
                                {Math.ceil(secs)}ث
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-black/50">
                          <div
                            className="h-full rounded-full transition-[width] duration-150"
                            style={{
                              width: `${waiting ? 0 : Math.max(4, pct)}%`,
                              backgroundColor: barColor,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      ) : hud.started ? (
        <div
          dir="rtl"
          className="pointer-events-none fixed top-20 right-4 z-10 w-44 rounded-lg border border-white/15 bg-[rgba(15,20,26,0.92)] p-2.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
        >
          {/* Overall Health Bar */}
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
            <span className="flex items-center gap-1 text-white/90">
              <span>الدم</span>
              {hud.bleeding && <Droplets className="h-3.5 w-3.5 text-red-400" />}
            </span>
            <span className={`font-hud ${hud.hp <= 30 ? 'text-red-400' : hud.hp <= 65 ? 'text-amber-300' : 'text-emerald-300'}`}>
              {hud.hp}/100
            </span>
          </div>
          <div className="mb-2.5 h-2 w-full overflow-hidden rounded-sm bg-black/50">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${Math.max(0, Math.min(100, hud.hp))}%`,
                backgroundColor: hud.hp <= 30 ? '#ef4444' : hud.hp <= 65 ? '#f59e0b' : '#22c55e',
              }}
            />
          </div>

          {/* Stylized Body Silhouette SVG (all 7 parts!) */}
          <div className="flex justify-center py-0.5">
            <svg viewBox="0 0 120 176" className="h-36 w-24 overflow-visible">
              {/* Head */}
              <g>
                <rect
                  x="44"
                  y="6"
                  width="32"
                  height="30"
                  rx="6"
                  fill={getPartFill(hud.bodyParts.head.state)}
                  fillOpacity={hud.bodyParts.head.state === 'severed' ? 0.55 : 0.9}
                  stroke={getPartStroke(hud.bodyParts.head.state)}
                  strokeWidth={hud.bodyParts.head.state === 'severed' ? 2 : 1.5}
                  strokeDasharray={hud.bodyParts.head.state === 'severed' ? '4 2' : undefined}
                />
                {hud.bodyParts.head.state === 'bandaged' && (
                  <path d="M60 15v12M54 21h12" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />
                )}
              </g>

              {/* Upper Torso */}
              <g>
                <rect
                  x="36"
                  y="40"
                  width="48"
                  height="36"
                  rx="4"
                  fill={getPartFill(hud.bodyParts.upperTorso.state)}
                  fillOpacity={hud.bodyParts.upperTorso.state === 'severed' ? 0.5 : 0.9}
                  stroke={getPartStroke(hud.bodyParts.upperTorso.state)}
                  strokeWidth={hud.bodyParts.upperTorso.state === 'severed' ? 2 : 1.5}
                  strokeDasharray={hud.bodyParts.upperTorso.state === 'severed' ? '4 2' : undefined}
                />
              </g>

              {/* Lower Torso / Waist */}
              <g>
                <rect
                  x="38"
                  y="78"
                  width="44"
                  height="24"
                  rx="3"
                  fill={getPartFill(hud.bodyParts.lowerTorso.state)}
                  fillOpacity={hud.bodyParts.lowerTorso.state === 'severed' ? 0.5 : 0.9}
                  stroke={getPartStroke(hud.bodyParts.lowerTorso.state)}
                  strokeWidth={hud.bodyParts.lowerTorso.state === 'severed' ? 2 : 1.5}
                  strokeDasharray={hud.bodyParts.lowerTorso.state === 'severed' ? '4 2' : undefined}
                />
              </g>

              {/* Left Arm (viewer left = player's right visually in front-view or label clearly — use anatomical screen-left = rightArm, screen-right = leftArm matching character front) */}
              <g>
                <rect
                  x="13"
                  y="42"
                  width="19"
                  height="56"
                  rx="5"
                  fill={getPartFill(hud.bodyParts.rightArm.state)}
                  fillOpacity={hud.bodyParts.rightArm.state === 'severed' ? 0.45 : 0.9}
                  stroke={getPartStroke(hud.bodyParts.rightArm.state)}
                  strokeWidth={hud.bodyParts.rightArm.state === 'severed' ? 2 : 1.5}
                  strokeDasharray={hud.bodyParts.rightArm.state === 'severed' ? '4 2' : undefined}
                />
                {hud.bodyParts.rightArm.state === 'bandaged' && (
                  <path d="M22.5 64v12M16.5 70h12" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />
                )}
              </g>

              {/* Right Arm (screen-right = leftArm) */}
              <g>
                <rect
                  x="88"
                  y="42"
                  width="19"
                  height="56"
                  rx="5"
                  fill={getPartFill(hud.bodyParts.leftArm.state)}
                  fillOpacity={hud.bodyParts.leftArm.state === 'severed' ? 0.45 : 0.9}
                  stroke={getPartStroke(hud.bodyParts.leftArm.state)}
                  strokeWidth={hud.bodyParts.leftArm.state === 'severed' ? 2 : 1.5}
                  strokeDasharray={hud.bodyParts.leftArm.state === 'severed' ? '4 2' : undefined}
                />
                {hud.bodyParts.leftArm.state === 'bandaged' && (
                  <path d="M97.5 64v12M91.5 70h12" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />
                )}
              </g>

              {/* Right Leg (screen-left) */}
              <g>
                <rect
                  x="38"
                  y="105"
                  width="20"
                  height="64"
                  rx="5"
                  fill={getPartFill(hud.bodyParts.rightLeg.state)}
                  fillOpacity={hud.bodyParts.rightLeg.state === 'severed' ? 0.45 : 0.9}
                  stroke={getPartStroke(hud.bodyParts.rightLeg.state)}
                  strokeWidth={hud.bodyParts.rightLeg.state === 'severed' ? 2 : 1.5}
                  strokeDasharray={hud.bodyParts.rightLeg.state === 'severed' ? '4 2' : undefined}
                />
                {hud.bodyParts.rightLeg.state === 'bandaged' && (
                  <path d="M48 131v12M42 137h12" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />
                )}
              </g>

              {/* Left Leg (screen-right) */}
              <g>
                <rect
                  x="62"
                  y="105"
                  width="20"
                  height="64"
                  rx="5"
                  fill={getPartFill(hud.bodyParts.leftLeg.state)}
                  fillOpacity={hud.bodyParts.leftLeg.state === 'severed' ? 0.45 : 0.9}
                  stroke={getPartStroke(hud.bodyParts.leftLeg.state)}
                  strokeWidth={hud.bodyParts.leftLeg.state === 'severed' ? 2 : 1.5}
                  strokeDasharray={hud.bodyParts.leftLeg.state === 'severed' ? '4 2' : undefined}
                />
                {hud.bodyParts.leftLeg.state === 'bandaged' && (
                  <path d="M72 131v12M66 137h12" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />
                )}
              </g>
            </svg>
          </div>

          {/* Part Status Summary List (only shows injured/severed/bandaged parts cleanly) */}
          <div className="mt-1.5 flex flex-col gap-1 border-t border-white/10 pt-1.5 text-[10px]">
            {(
              ['head', 'upperTorso', 'lowerTorso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'] as BodyPartKey[]
            )
              .filter((k) => hud.bodyParts[k].state !== 'ok')
              .map((k) => {
                const st = hud.bodyParts[k].state;
                return (
                  <div key={k} className="flex items-center justify-between gap-1">
                    <span className="text-white/85">{PART_LABELS[k]}</span>
                    <span
                      className={
                        st === 'regenerating'
                          ? 'font-bold text-sky-300'
                          : st === 'severed'
                            ? 'font-bold text-red-400'
                            : st === 'bandaged'
                              ? 'font-semibold text-slate-100'
                              : 'font-semibold text-amber-300'
                      }
                    >
                      {st === 'regenerating'
                        ? 'يتجدد...'
                        : st === 'severed'
                          ? 'مقطوع · ينزف'
                          : st === 'bandaged'
                            ? 'مضمّد (مفقود)'
                            : `${hud.bodyParts[k].hp}%`}
                    </span>
                  </div>
                );
              })}

            {!hud.bleeding &&
              !hud.hopping &&
              !hud.crawling &&
              !hud.lowerTorsoFatalCrawl &&
              Object.values(hud.bodyParts).every((p) => p.state === 'ok') && (
                <div className="text-center text-emerald-300/90">الجسم سليم</div>
              )}

            {hud.clothesTorn && (
              <div className="mt-0.5 rounded bg-orange-500/20 px-1.5 py-0.5 text-center font-semibold text-orange-200">
                الملابس ممزقة · توجه لمحطة الملابس
              </div>
            )}

            {hud.lowerTorsoFatalCrawl && (
              <div
                className={`mt-0.5 rounded px-1.5 py-0.5 text-center font-bold ${
                  hud.bodyParts.lowerTorso.state === 'regenerating'
                    ? 'bg-sky-500/30 text-sky-100'
                    : hud.bodyParts.lowerTorso.state === 'bandaged'
                      ? 'bg-amber-500/30 text-amber-100'
                      : 'bg-red-600/35 text-red-200'
                }`}
              >
                {hud.bodyParts.lowerTorso.state === 'regenerating'
                  ? 'السفلي يتجدد (20ث) · الدم يرتفع'
                  : hud.role === 'shifter'
                    ? 'انقطاع السفلي · يتجدد'
                    : hud.bodyParts.lowerTorso.state === 'bandaged'
                      ? 'السفلي مضمّد · نزيف بطيء'
                      : 'انقطاع السفلي · نزيف حاد'}
              </div>
            )}
            {hud.crawling && !hud.lowerTorsoFatalCrawl && (
              <div className="mt-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-center font-semibold text-amber-200">
                {hud.role === 'shifter' ? 'زحف' : 'زحف (اليسار خطاف فقط)'}
              </div>
            )}
            {hud.hopping && (
              <div className="mt-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-center font-semibold text-amber-200">
                القفز برجل واحدة
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Medical Station Bandage Prompt (Human only) */}
      {hud.started && hud.role === 'human' && hud.nearMedStation && !hud.dead && (
        <div
          dir="rtl"
          className="pointer-events-none fixed top-16 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-lg border border-red-400/50 bg-[rgba(20,16,20,0.9)] px-4 py-2 text-white shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
        >
          <Cross className="h-4 w-4 text-red-400" />
          <div className="text-xs font-semibold">
            {hud.unbandagedSeveredCount > 0 ? (
              <span>
                اضغط <kbd className="font-hud mx-1 rounded bg-white/15 px-1.5 py-0.5 text-[11px]">F</kbd> لتضميد الجروح (يوقف نزيف الأطراف ويبطئ نزيف السفلي)
              </span>
            ) : (
              <span className="text-white/80">محطة العلاج — لا توجد جروح مفتوحة بحاجة لتضميد</span>
            )}
          </div>
        </div>
      )}

      {/* Clothing Station Prompt */}
      {hud.started && hud.nearClothingStation && !hud.dead && (
        <div
          dir="rtl"
          className="pointer-events-none fixed top-16 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-lg border border-amber-400/50 bg-[rgba(20,18,12,0.92)] px-4 py-2 text-white shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
        >
          <Shirt className="h-4 w-4 text-amber-300" />
          <span className="text-xs font-semibold text-amber-100">
            {hud.clothesTorn ? 'جاري تبديل الملابس...' : 'محطة الملابس — الملابس جديدة ونظيفة'}
          </span>
        </div>
      )}

      {/* Roar Sonic Wave Screen Distortion Pulse (X Ability) */}
      {hud.started && hud.titanRoarDistort > 0.02 && (
        <div
          className="pointer-events-none fixed inset-0 z-20"
          style={{
            backdropFilter: `blur(${(hud.titanRoarDistort * 4.5).toFixed(1)}px) contrast(${(1 + hud.titanRoarDistort * 0.28).toFixed(2)})`,
            boxShadow: `inset 0 0 ${Math.round(hud.titanRoarDistort * 120)}px rgba(250, 204, 21, ${(hud.titanRoarDistort * 0.55).toFixed(2)})`,
          }}
        />
      )}

      {/* Titan Blinded / Blurred Vision Overlay while eyes are destroyed (fast 10s recovery!) */}
      {hud.started && isTitanForm && hud.titanEyeHealTimer > 0 && (
        <div
          className="pointer-events-none fixed inset-0 z-20"
          style={{
            backdropFilter: `blur(${Math.min(10, 2.5 + (hud.titanEyeHealTimer / Math.max(1, hud.titanEyeHealDuration)) * 7.5).toFixed(1)}px) brightness(${(0.42 + (1 - hud.titanEyeHealTimer / Math.max(1, hud.titanEyeHealDuration)) * 0.38).toFixed(2)}) saturate(0.7)`,
            background:
              'radial-gradient(circle at center, rgba(60, 4, 8, 0.28) 10%, rgba(30, 0, 4, 0.72) 68%, rgba(8, 0, 2, 0.92) 100%)',
          }}
        >
          <div
            dir="rtl"
            className="fixed top-20 left-1/2 -translate-x-1/2 rounded-xl border border-red-500/65 bg-[rgba(34,8,10,0.9)] px-5 py-2.5 text-center text-white shadow-[0_12px_34px_rgba(0,0,0,0.65)]"
          >
            <div className="text-xs font-extrabold text-red-300">
              فُقدت العينان وتشوه الوجه — الرؤية مشوشة وصعبة!
            </div>
            <div className="mt-1 flex items-center justify-center gap-2 text-[11px] text-white/90">
              <span>تعافي العينين السريع:</span>
              <span className="font-hud text-sm font-bold text-amber-300">
                {hud.titanEyeHealTimer.toFixed(1)}s
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-56 overflow-hidden rounded-full bg-black/60">
              <div
                className="h-full bg-red-500 transition-all duration-100"
                style={{
                  width: `${Math.min(100, ((hud.titanEyeHealDuration - hud.titanEyeHealTimer) / Math.max(1, hud.titanEyeHealDuration)) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Grabbed by Titan: Thunder Spear Instant Space Blast OR Blade Escape Random QTE Arrow OR Blade-less 40s Trap */}
      {hud.started && hud.playerGrabbed && !hud.dead && (
        hud.playerGrabHasSpear ? (
          <div
            dir="rtl"
            className="pointer-events-none fixed top-24 left-1/2 z-30 -translate-x-1/2 rounded-xl border border-amber-400/70 bg-[rgba(34,16,8,0.94)] px-6 py-4 text-center text-white shadow-[0_14px_40px_rgba(0,0,0,0.65)]"
          >
            <div className="flex items-center justify-center gap-2 text-sm font-extrabold text-amber-300">
              <Zap className="h-4 w-4" />
              <span>تمسك بك العملاق ولديك رمح الرعد!</span>
            </div>
            <p className="mt-1.5 text-xs font-semibold text-amber-100/90">
              اضغط <span className="font-hud mx-1 rounded border border-amber-300/70 bg-amber-500/25 px-2 py-0.5 text-sm font-bold text-amber-200">Space</span> فوراً لإطلاق رمح الرعد على وجهه وتفجيره
            </p>
            <p className="mt-1 text-[11px] text-white/70">
              {hud.playerGrabIsMindless
                ? 'رمح الرعد يفجّر وجه العملاق بلا عقل ويقتله فوراً!'
                : 'لن يموت العملاق بل سيتشوه وجهه وتفقد عينيه الرؤية'}
            </p>
          </div>
        ) : hud.playerGrabHasBlade ? (
          <div className="pointer-events-none fixed inset-0 z-30">
            <div
              dir="rtl"
              className="fixed top-24 left-1/2 -translate-x-1/2 rounded-lg border border-amber-400/60 bg-[rgba(24,18,12,0.92)] px-4 py-2 text-center text-xs font-bold text-amber-200 shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
            >
              <div>
                {hud.playerGrabIsMindless
                  ? 'أمسك بك عملاق بلا عقل! اضغط 5 أسهم متتالية خلال 5 ثوانٍ للنجاة!'
                  : 'أمسك بك العملاق! اضغط السهم الظاهر بسرعة لقطع يده والنجاة'}
              </div>
              <div className="mt-1 flex items-center justify-center gap-3 text-[11px] text-white/90">
                <span>
                  التقدم:{' '}
                  <span className="font-hud text-sm text-amber-300">
                    {hud.playerGrabQteCount} / {hud.playerGrabQteTotal}
                  </span>
                </span>
                {hud.playerGrabIsMindless && (
                  <span className="font-hud text-sm font-bold text-red-300">
                    {Math.max(0, hud.playerGrabTimeLeft).toFixed(1)}s
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-1.5 w-56 overflow-hidden rounded-full bg-black/60">
                <div
                  className="h-full bg-amber-400 transition-all duration-100"
                  style={{ width: `${Math.min(100, (hud.playerGrabQteCount / Math.max(1, hud.playerGrabQteTotal)) * 100)}%` }}
                />
              </div>
              {hud.playerGrabIsMindless && (
                <div className="mt-1 h-1.5 w-56 overflow-hidden rounded-full bg-black/60">
                  <div
                    className="h-full bg-red-500 transition-all duration-75"
                    style={{
                      width: `${Math.min(100, (Math.max(0, hud.playerGrabTimeLeft) / Math.max(0.1, hud.playerGrabTimeLimit)) * 100)}%`,
                    }}
                  />
                </div>
              )}
            </div>

            <div
              className="fixed -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5"
              style={{
                left: `${hud.playerGrabQteX * 100}%`,
                top: `${hud.playerGrabQteY * 100}%`,
              }}
            >
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-amber-300 bg-[rgba(28,16,10,0.92)] text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.45)]">
                {renderGrabArrowIcon(hud.playerGrabQteKey)}
              </div>
              <span className="rounded bg-black/80 px-2 py-0.5 text-[11px] font-bold text-white shadow">
                {getGrabArrowLabel(hud.playerGrabQteKey)}
              </span>
            </div>
          </div>
        ) : (
          <div
            dir="rtl"
            className="pointer-events-none fixed top-24 left-1/2 z-30 -translate-x-1/2 rounded-xl border border-red-500/60 bg-[rgba(26,12,14,0.92)] px-6 py-4 text-center text-white shadow-[0_14px_38px_rgba(0,0,0,0.6)]"
          >
            <div className="flex items-center justify-center gap-2 text-sm font-extrabold text-red-300">
              <Hand className="h-4 w-4" />
              <span>
                {hud.playerGrabIsMindless ? 'أمسك بك عملاق بلا عقل بدون سلاح!' : 'أنت عالق بدون شفرة!'}
              </span>
            </div>
            <p className="mt-1 text-xs font-semibold text-white/80">
              {hud.playerGrabIsMindless
                ? 'سيقوم بالتهامك خلال لحظات!'
                : 'لا يمكنك الحركة أو تبديل السلاح أو التعبئة أو التضميد أو تغيير الملابس'}
            </p>
            <div className="mt-3 font-hud text-2xl font-bold text-amber-300">
              {hud.playerGrabIsMindless
                ? `${Math.max(0, hud.playerGrabTimeLeft).toFixed(1)}s`
                : `${Math.max(0, hud.playerGrabTrapDuration - hud.playerGrabTrapTimer).toFixed(1)}s`}
            </div>
            <div className={`mt-0.5 text-[11px] font-bold ${hud.playerGrabIsMindless || hud.playerGrabTrapTimer >= 30 ? 'text-red-300' : 'text-white/70'}`}>
              {hud.playerGrabIsMindless
                ? 'لا توجد طريقة للإفلات بدون شفرة أو رمح الرعد!'
                : hud.playerGrabTrapTimer >= 30
                  ? 'بدأ جسم العملاق بالتحلل... انتظر انكسار عظم الذراع!'
                  : 'جسد العملاق متماسك (سيبدأ بالتحلل في آخر 10 ثوانٍ)'}
            </div>
            <div className="mt-2 h-1.5 w-64 overflow-hidden rounded-full bg-black/60">
              <div
                className={`h-full transition-all duration-100 ${hud.playerGrabIsMindless || hud.playerGrabTrapTimer >= 30 ? 'bg-red-500' : 'bg-amber-400'}`}
                style={{
                  width: hud.playerGrabIsMindless
                    ? `${Math.min(100, (Math.max(0, hud.playerGrabTimeLeft) / Math.max(0.1, hud.playerGrabTimeLimit)) * 100)}%`
                    : `${Math.min(100, (hud.playerGrabTrapTimer / Math.max(1, hud.playerGrabTrapDuration)) * 100)}%`,
                }}
              />
            </div>
          </div>
        )
      )}

      {/* Death Overlay */}
      {hud.started && hud.dead && (
        <div
          dir="rtl"
          className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-black/68 px-6 text-center"
        >
          <div className="rounded-xl border border-red-500/40 bg-[rgba(18,12,14,0.92)] px-8 py-6 text-white shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
            <h2 className="text-3xl font-extrabold text-red-400">لقد مت</h2>
            <p className="mt-2 text-sm font-semibold text-white/85">{hud.deathCause || 'إصابة قاتلة'}</p>
            <p className="mt-1 text-xs text-white/60">لإرجاع الأطراف والبدء من جديد اضغط إعادة المحاولة</p>
            <button
              onClick={handleReset}
              className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-md bg-red-600 px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-red-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <RotateCcw className="h-4 w-4" />
              <span>إعادة المحاولة (O)</span>
            </button>
          </div>
        </div>
      )}

      {/* Compact Top-Right Dummy Hit Counter (appears once dummy is hit!) */}
      {hud.started && hud.dummyHits > 0 && (
        <div
          dir="ltr"
          className="pointer-events-none fixed bottom-24 right-5 z-10 text-right transition-transform"
          style={{ transform: `scale(${1 + hud.dummyHitFlash * 0.16})` }}
        >
          <div className="font-hud text-2xl font-bold leading-none text-sky-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
            {hud.dummyHits}
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-white/80 drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
            ضربة على الدمية
          </div>
        </div>
      )}

      {/* Subtle Top-Right Brand Mark */}
      <div className="pointer-events-none fixed top-5 right-5 z-10 text-right">
        <div className="text-sm font-bold tracking-wide text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
          تجربة ODM
        </div>
      </div>

      {/* Aim Crosshair (Human mode only) + Projected Target Diamond */}
      {hud.started && hud.role === 'human' && (
        <div className="pointer-events-none fixed inset-0 z-10">
          {/* Active crosshair */}
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${hud.crosshairX * 100}%`,
              top: `${hud.crosshairY * 100}%`,
            }}
          >
            <div className="relative h-6 w-6">
              <div
                className={`absolute left-1/2 top-0 h-1.5 w-[2px] -translate-x-1/2 ${
                  hud.targetInRange
                    ? hud.targetIsGround
                      ? 'bg-sky-300'
                      : 'bg-amber-400'
                    : 'bg-white/85'
                } shadow-[0_0_4px_rgba(0,0,0,0.85)]`}
              />
              <div
                className={`absolute bottom-0 left-1/2 h-1.5 w-[2px] -translate-x-1/2 ${
                  hud.targetInRange
                    ? hud.targetIsGround
                      ? 'bg-sky-300'
                      : 'bg-amber-400'
                    : 'bg-white/85'
                } shadow-[0_0_4px_rgba(0,0,0,0.85)]`}
              />
              <div
                className={`absolute left-0 top-1/2 h-[2px] w-1.5 -translate-y-1/2 ${
                  hud.targetInRange
                    ? hud.targetIsGround
                      ? 'bg-sky-300'
                      : 'bg-amber-400'
                    : 'bg-white/85'
                } shadow-[0_0_4px_rgba(0,0,0,0.85)]`}
              />
              <div
                className={`absolute right-0 top-1/2 h-[2px] w-1.5 -translate-y-1/2 ${
                  hud.targetInRange
                    ? hud.targetIsGround
                      ? 'bg-sky-300'
                      : 'bg-amber-400'
                    : 'bg-white/85'
                } shadow-[0_0_4px_rgba(0,0,0,0.85)]`}
              />
              <div className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
            </div>
          </div>

          {/* Projected hook snap diamond on tower/ground surface */}
          {hud.targetInRange && (
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${hud.targetScreenX * 100}%`,
                top: `${hud.targetScreenY * 100}%`,
              }}
            >
              <div
                className={`h-5 w-5 rotate-45 border-2 ${
                  hud.targetIsGround
                    ? 'border-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.5)]'
                    : 'border-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.55)]'
                }`}
              />
              <div
                className={`font-hud mt-1.5 text-center text-[11px] font-bold drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] ${
                  hud.targetIsGround ? 'text-sky-200' : 'text-amber-300'
                }`}
              >
                {hud.targetDist}m
              </div>
            </div>
          )}
        </div>
      )}

      {/* Clean Opening Title Overlay (leaves towers & scout brightly visible) */}
      {!hud.started && (
        <div className="fixed inset-x-0 bottom-14 z-20 flex flex-col items-center gap-3 px-6 text-center">
          <img
            src="/assets/aistudio/___1___1__a8da4a53.png"
            alt="AOT SUGURETA"
            className="h-24 w-auto object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)] sm:h-32"
          />
          <h1
            dir="ltr"
            className="font-hud text-3xl font-extrabold tracking-widest text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.75)] sm:text-5xl"
          >
            AOT SUGURETA
          </h1>
          <div className="flex items-center gap-2 text-xs font-semibold text-white/90 drop-shadow-[0_1px_5px_rgba(0,0,0,0.75)]">
            <span>خطاف مزدوج</span>
            <span aria-hidden="true">·</span>
            <span>سيوف ورماح الرعد</span>
            <span aria-hidden="true">·</span>
            <span>تحول العمالقة</span>
            <span aria-hidden="true">·</span>
            <span>ساحة القتال</span>
          </div>
          <button
            onClick={handleStart}
            className="mt-1 cursor-pointer rounded-xl bg-amber-500 px-8 py-3 text-base font-bold text-stone-950 shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            ابدأ اللعب
          </button>
        </div>
      )}

      {/* Organized Left-Side Titan Arena Panel */}
      {hud.started && hud.mindlessArenaActive && (
        <aside
          dir="rtl"
          className="fixed left-4 top-20 z-30 flex max-h-[calc(100vh-11rem)] w-64 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[rgba(9,13,22,0.94)] text-slate-100 shadow-[0_20px_50px_rgba(0,0,0,0.5)]"
        >
          <div className="flex items-center justify-between border-b border-white/8 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <img
                src="/assets/aistudio/___1___1__a8da4a53.png"
                alt=""
                className="h-4 w-4 object-contain"
              />
              <span className="text-xs font-bold text-white/95">ساحة العمالقة</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setArenaPanelOpen((v) => !v)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                title={arenaPanelOpen ? 'تصغير' : 'توسيع'}
              >
                {arenaPanelOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
              <button
                onClick={() => engineRef.current?.exitMindlessArena()}
                className="cursor-pointer rounded-lg px-2 py-0.5 text-[10px] font-semibold text-rose-200 transition-colors hover:bg-rose-500/25"
                title="خروج من الساحة"
              >
                خروج
              </button>
            </div>
          </div>

          {arenaPanelOpen && (
            <div className="titan-scroll flex flex-1 flex-col gap-3 overflow-y-auto p-3 text-xs">
              {/* Live Species Counters */}
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-xl bg-white/6 px-2 py-1.5">
                  <div className="font-hud text-sm font-bold text-white">{hud.mindlessCount}</div>
                  <div className="text-[10px] text-slate-400">المجموع</div>
                </div>
                <div className="rounded-xl bg-amber-500/10 px-2 py-1.5">
                  <div className="font-hud text-sm font-bold text-amber-200">{hud.pureMindlessCount}</div>
                  <div className="text-[10px] text-amber-200/80">بلا عقل</div>
                </div>
                <div className="rounded-xl bg-rose-500/12 px-2 py-1.5">
                  <div className="font-hud text-sm font-bold text-rose-200">{hud.abnormalCount}</div>
                  <div className="text-[10px] text-rose-200/80">شاذ</div>
                </div>
              </div>

              {/* Player Role Switcher */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] font-semibold text-slate-400">نوع التجربة</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => engineRef.current?.setRole('human')}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                      hud.role === 'human'
                        ? 'bg-white text-stone-950 ring-1 ring-white'
                        : 'bg-white/6 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>إنسان</span>
                  </button>
                  <button
                    onClick={() => engineRef.current?.setRole('shifter', 'attack')}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                      hud.role === 'shifter' && hud.titanType === 'attack'
                        ? 'bg-red-600/90 text-white ring-1 ring-red-400/60'
                        : 'bg-white/6 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    <Sword className="h-3.5 w-3.5" />
                    <span>عملاق هجوم</span>
                  </button>
                  <button
                    onClick={() => engineRef.current?.setRole('shifter', 'female')}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                      hud.role === 'shifter' && hud.titanType === 'female'
                        ? 'bg-pink-500/90 text-white ring-1 ring-pink-300/60'
                        : 'bg-white/6 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    <Venus className="h-3.5 w-3.5" />
                    <span>عملاق أنثى</span>
                  </button>
                  <button
                    onClick={() => engineRef.current?.setRole('shifter', 'armored')}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                      hud.role === 'shifter' && hud.titanType === 'armored'
                        ? 'bg-[#d6c59f]/30 text-[#efe5cf] ring-1 ring-[#d6c59f]/50'
                        : 'bg-white/6 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5" />
                    <span>عملاق مدرّع</span>
                  </button>
                </div>
              </div>

              {/* Mindless Titans */}
              <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-amber-200">بلا عقل (Mindless)</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => engineRef.current?.spawnMindlessTitan()}
                    className="cursor-pointer rounded-xl bg-amber-500/18 px-2.5 py-2 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/32"
                  >
                    +1 عملاق
                  </button>
                  <button
                    onClick={() => engineRef.current?.spawnMindlessBatch(3)}
                    className="cursor-pointer rounded-xl bg-amber-500/12 px-2.5 py-2 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/26"
                  >
                    +3 عمالقة
                  </button>
                </div>
              </div>

              {/* Abnormal Titans */}
              <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-rose-200">شاذون (Abnormal)</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => engineRef.current?.spawnAbnormalTitan()}
                    className="cursor-pointer rounded-xl bg-rose-500/24 px-2.5 py-2 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/38"
                  >
                    +1 عشوائي
                  </button>
                  <button
                    onClick={() => engineRef.current?.spawnAbnormalBatch(3)}
                    className="cursor-pointer rounded-xl bg-rose-500/16 px-2.5 py-2 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/30"
                  >
                    +3 شاذون
                  </button>
                </div>
                <span className="mt-1 text-[10px] font-semibold text-slate-400">ترسبين حسب السلوك</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => engineRef.current?.spawnAbnormalTitan('sprint')}
                    className="cursor-pointer rounded-lg bg-white/6 px-2 py-1.5 text-[10px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/25"
                  >
                    يركض بسرعة
                  </button>
                  <button
                    onClick={() => engineRef.current?.spawnAbnormalTitan('quadruped')}
                    className="cursor-pointer rounded-lg bg-white/6 px-2 py-1.5 text-[10px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/25"
                  >
                    على أربع يقفز بالفم
                  </button>
                  <button
                    onClick={() => engineRef.current?.spawnAbnormalTitan('jumper')}
                    className="cursor-pointer rounded-lg bg-white/6 px-2 py-1.5 text-[10px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/25"
                  >
                    يقفز على بطنه
                  </button>
                  <button
                    onClick={() => engineRef.current?.spawnAbnormalTitan('selfHug')}
                    className="cursor-pointer rounded-lg bg-white/6 px-2 py-1.5 text-[10px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/25"
                  >
                    يحضن نفسه
                  </button>
                  <button
                    onClick={() => engineRef.current?.spawnAbnormalTitan('flail')}
                    className="col-span-2 cursor-pointer rounded-lg bg-white/6 px-2 py-1.5 text-[10px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/25"
                  >
                    أيدٍ عشوائية غريبة
                  </button>
                </div>
              </div>

              {/* Arena Utility */}
              <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2.5">
                <button
                  onClick={() => engineRef.current?.clearLivingMindlessTitans()}
                  className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-white/12"
                >
                  مسح العمالقة
                </button>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* Complete Performance, Controls, Audio & Tools Side Menu (zero backdrop-blur for peak FPS) */}
      {hud.started && systemOpen && (
        <aside
          dir="rtl"
          className="fixed bottom-20 right-4 z-30 flex max-h-[min(560px,74vh)] w-72 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[rgba(9,13,22,0.95)] text-slate-100 shadow-[0_20px_50px_rgba(0,0,0,0.55)]"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <img
                src="/assets/aistudio/___1___1__a8da4a53.png"
                alt=""
                className="h-5 w-5 object-contain"
              />
              <span className="text-sm font-bold text-white/95">الإعدادات والقائمة</span>
            </div>
            <button
              onClick={() => setSystemOpen(false)}
              className="cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              title="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 3 Clean Tabs */}
          <div className="grid grid-cols-3 gap-1 border-b border-white/8 bg-white/[0.02] p-1.5 text-[11px] font-bold">
            <button
              onClick={() => setSystemTab('perf')}
              className={`cursor-pointer rounded-lg py-1.5 transition-colors ${
                systemTab === 'perf' ? 'bg-amber-500 text-stone-950' : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              الأداء
            </button>
            <button
              onClick={() => setSystemTab('controls')}
              className={`cursor-pointer rounded-lg py-1.5 transition-colors ${
                systemTab === 'controls' ? 'bg-amber-500 text-stone-950' : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              التحكم
            </button>
            <button
              onClick={() => setSystemTab('tools')}
              className={`cursor-pointer rounded-lg py-1.5 transition-colors ${
                systemTab === 'tools' ? 'bg-amber-500 text-stone-950' : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              الأدوات
            </button>
          </div>

          <div className="titan-scroll flex-1 overflow-y-auto p-3 text-xs">
            {systemTab === 'perf' ? (
              <div className="flex flex-col gap-3">
                {/* Quality Presets */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold text-slate-300">جودة الرسوم</span>
                  <div className="grid grid-cols-5 gap-1">
                    {PRESET_OPTIONS.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => applyGraphicsPreset(p.id)}
                        className={`cursor-pointer rounded-lg px-1 py-1.5 text-[10px] font-bold transition-colors ${
                          tuning.graphicsPreset === p.id
                            ? 'bg-amber-500 text-stone-950'
                            : 'bg-white/8 text-slate-200 hover:bg-white/15'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Resolution Scale */}
                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">دقة العرض</span>
                    <span className="font-hud font-bold text-amber-300">{Math.round(tuning.resolutionScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.5}
                    step={0.05}
                    value={tuning.resolutionScale}
                    onChange={(e) => updateTuning({ resolutionScale: Number(e.target.value) })}
                    className="odm-slider w-full"
                  />
                </label>

                {/* Particle Density */}
                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">كثافة البخار والجزيئات</span>
                    <span className="font-hud font-bold text-amber-300">{Math.round(tuning.particleDensity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={1.0}
                    step={0.05}
                    value={tuning.particleDensity}
                    onChange={(e) => updateTuning({ particleDensity: Number(e.target.value) })}
                    className="odm-slider w-full"
                  />
                </label>

                {/* Draw Distance */}
                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">مسافة الرؤية</span>
                    <span className="font-hud font-bold text-amber-300">{Math.round(tuning.drawDistance)}m</span>
                  </div>
                  <input
                    type="range"
                    min={260}
                    max={2600}
                    step={40}
                    value={tuning.drawDistance}
                    onChange={(e) => updateTuning({ drawDistance: Number(e.target.value) })}
                    className="odm-slider w-full"
                  />
                </label>

                {/* Camera FOV */}
                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">مجال الرؤية (FOV)</span>
                    <span className="font-hud font-bold text-amber-300">{Math.round(tuning.fov)}°</span>
                  </div>
                  <input
                    type="range"
                    min={55}
                    max={90}
                    step={1}
                    value={tuning.fov}
                    onChange={(e) => updateTuning({ fov: Number(e.target.value) })}
                    className="odm-slider w-full"
                  />
                </label>

                {/* Max Titans Limit */}
                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">أقصى عدد للعمالقة</span>
                    <span className="font-hud font-bold text-amber-300">{tuning.titanLimit}</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={200}
                    step={5}
                    value={tuning.titanLimit}
                    onChange={(e) => updateTuning({ titanLimit: Number(e.target.value) })}
                    className="odm-slider w-full"
                  />
                </label>

                {/* FPS Limit */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold text-slate-300">حد الإطارات (FPS)</span>
                  <div className="grid grid-cols-4 gap-1">
                    {FPS_CAP_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => updateTuning({ fpsCap: opt.value })}
                        className={`cursor-pointer rounded-lg py-1.5 text-[10px] font-bold transition-colors ${
                          tuning.fpsCap === opt.value
                            ? 'bg-sky-500 text-stone-950'
                            : 'bg-white/8 text-slate-200 hover:bg-white/15'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Performance Toggles */}
                <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2">
                  <label className="flex cursor-pointer items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 hover:bg-white/10">
                    <span className="text-[11px] text-slate-200">انعكاسات الإضاءة (IBL)</span>
                    <input
                      type="checkbox"
                      checked={tuning.envReflections}
                      onChange={(e) => updateTuning({ envReflections: e.target.checked })}
                      className="h-3.5 w-3.5 accent-amber-500"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 hover:bg-white/10">
                    <span className="text-[11px] text-slate-200">تحسين أنميشن البعيدين</span>
                    <input
                      type="checkbox"
                      checked={tuning.titanAnimLod}
                      onChange={(e) => updateTuning({ titanAnimLod: e.target.checked })}
                      className="h-3.5 w-3.5 accent-amber-500"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 hover:bg-white/10">
                    <span className="text-[11px] text-slate-200">إظهار عداد FPS</span>
                    <input
                      type="checkbox"
                      checked={tuning.showFps}
                      onChange={(e) => updateTuning({ showFps: e.target.checked })}
                      className="h-3.5 w-3.5 accent-amber-500"
                    />
                  </label>
                </div>

                <button
                  onClick={resetAllSettings}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/6 px-3 py-2 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-white/14"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>إعادة الإعدادات الافتراضية</span>
                </button>
              </div>
            ) : systemTab === 'controls' ? (
              <div className="flex flex-col gap-3">
                {/* Audio */}
                <div className="flex flex-col gap-2 rounded-xl bg-white/[0.04] p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-200">الصوت</span>
                    <button
                      onClick={toggleSound}
                      className={`cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-bold transition-colors ${
                        tuning.soundEnabled ? 'bg-emerald-500/25 text-emerald-200' : 'bg-rose-500/25 text-rose-200'
                      }`}
                    >
                      {tuning.soundEnabled ? 'مفعل' : 'مكتوم'}
                    </button>
                  </div>
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">مستوى الصوت</span>
                      <span className="font-hud font-bold text-amber-300">{Math.round(tuning.masterVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={tuning.masterVolume}
                      onChange={(e) => updateTuning({ masterVolume: Number(e.target.value) })}
                      className="odm-slider w-full"
                    />
                  </label>
                </div>

                {/* Mouse & Grapple */}
                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">حساسية الماوس</span>
                    <span className="font-hud font-bold text-amber-300">{tuning.mouseSensitivity.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.05}
                    value={tuning.mouseSensitivity}
                    onChange={(e) => updateTuning({ mouseSensitivity: Number(e.target.value) })}
                    className="odm-slider w-full"
                  />
                </label>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => updateTuning({ grappleMode: 'hold' })}
                    className={`cursor-pointer rounded-lg py-1.5 text-[11px] font-bold transition-colors ${
                      tuning.grappleMode === 'hold' ? 'bg-amber-500 text-stone-950' : 'bg-white/8 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    ضغط مستمر
                  </button>
                  <button
                    onClick={() => updateTuning({ grappleMode: 'toggle' })}
                    className={`cursor-pointer rounded-lg py-1.5 text-[11px] font-bold transition-colors ${
                      tuning.grappleMode === 'toggle' ? 'bg-amber-500 text-stone-950' : 'bg-white/8 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    تبديل الخطاف
                  </button>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 hover:bg-white/10">
                  <span className="text-[11px] text-slate-200">سحب تلقائي بالخطاف</span>
                  <input
                    type="checkbox"
                    checked={tuning.autoReel}
                    onChange={(e) => updateTuning({ autoReel: e.target.checked })}
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                </label>

                {/* Physics Tuning */}
                <div className="flex flex-col gap-2.5 border-t border-white/8 pt-2">
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">مدى الخطاف</span>
                      <span className="font-hud font-bold text-amber-300">{Math.round(tuning.maxRange)}m</span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={400}
                      step={10}
                      value={tuning.maxRange}
                      onChange={(e) => updateTuning({ maxRange: Number(e.target.value) })}
                      className="odm-slider w-full"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">قوة السحب</span>
                      <span className="font-hud font-bold text-amber-300">{Math.round(tuning.reelForce)}</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={200}
                      step={2}
                      value={tuning.reelForce}
                      onChange={(e) => updateTuning({ reelForce: Number(e.target.value) })}
                      className="odm-slider w-full"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">دفع الغاز</span>
                      <span className="font-hud font-bold text-amber-300">{Math.round(tuning.gasThrust)}</span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={220}
                      step={2}
                      value={tuning.gasThrust}
                      onChange={(e) => updateTuning({ gasThrust: Number(e.target.value) })}
                      className="odm-slider w-full"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">الجاذبية</span>
                      <span className="font-hud font-bold text-amber-300">{Math.round(tuning.gravity)}</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={70}
                      step={1}
                      value={tuning.gravity}
                      onChange={(e) => updateTuning({ gravity: Number(e.target.value) })}
                      className="odm-slider w-full"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">أقصى سرعة</span>
                      <span className="font-hud font-bold text-amber-300">{Math.round(tuning.maxSpeed)}</span>
                    </div>
                    <input
                      type="range"
                      min={80}
                      max={280}
                      step={5}
                      value={tuning.maxSpeed}
                      onChange={(e) => updateTuning({ maxSpeed: Number(e.target.value) })}
                      className="odm-slider w-full"
                    />
                  </label>
                </div>

                <button
                  onClick={resetAllSettings}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/6 px-3 py-2 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-white/14"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>استعادة القيم الافتراضية</span>
                </button>
              </div>
            ) : isTitanForm ? (
              <div className="flex flex-col gap-2 text-xs">
                <button
                  onClick={() => engineRef.current?.fillTitanHp()}
                  className="flex cursor-pointer items-center justify-start gap-2.5 rounded-xl bg-white/6 px-3.5 py-2.5 font-semibold text-slate-100 transition-colors hover:bg-emerald-500/20 hover:text-emerald-200"
                >
                  <Heart className="h-4 w-4 text-emerald-400" />
                  <span>استعادة دم العملاق</span>
                </button>
                <button
                  onClick={() => engineRef.current?.debugHealAllTitanParts()}
                  className="flex cursor-pointer items-center justify-start gap-2.5 rounded-xl bg-white/6 px-3.5 py-2.5 font-semibold text-slate-100 transition-colors hover:bg-sky-500/20 hover:text-sky-200"
                >
                  <Cross className="h-4 w-4 text-sky-400" />
                  <span>علاج كل الأجزاء</span>
                </button>
                <button
                  onClick={() => engineRef.current?.debugTeleportToSky()}
                  className="flex cursor-pointer items-center justify-start gap-2.5 rounded-xl bg-white/6 px-3.5 py-2.5 font-semibold text-slate-100 transition-colors hover:bg-amber-500/20 hover:text-amber-200"
                >
                  <ArrowUp className="h-4 w-4 text-amber-300" />
                  <span>رفع للسماء</span>
                </button>
                <button
                  onClick={() => engineRef.current?.respawnTargetScout()}
                  className="flex cursor-pointer items-center justify-start gap-2.5 rounded-xl bg-white/6 px-3.5 py-2.5 font-semibold text-slate-100 transition-colors hover:bg-cyan-500/20 hover:text-cyan-200"
                >
                  <UserCheck className="h-4 w-4 text-cyan-300" />
                  <span>إعادة إحياء الهدف</span>
                </button>

                <details open className="mt-1 rounded-xl border border-white/10 bg-white/[0.03]">
                  <summary className="cursor-pointer select-none px-3.5 py-2.5 text-[11px] font-bold text-slate-200 hover:text-white">
                    {hud.titanType === 'female'
                      ? 'تجارب العملاقة الأنثى'
                      : hud.titanType === 'armored'
                        ? 'تجارب العملاق المدرّع'
                        : 'تجارب العملاق المهاجم'}
                  </summary>
                  <div className="flex flex-col gap-2.5 px-2.5 pb-3 pt-1">
                    <button
                      onClick={() => engineRef.current?.debugBlastTitanFace()}
                      className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-red-400/20 bg-red-500/15 px-2.5 py-2 text-[11px] font-semibold text-red-100 transition-colors hover:bg-red-500/28"
                    >
                      <Zap className="h-3.5 w-3.5 text-amber-300" />
                      <span>تفجير الوجه برمح الرعد</span>
                    </button>

                    {hud.titanType === 'female' && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          onClick={() => engineRef.current?.debugTestFemaleKick(false, false)}
                          className="cursor-pointer rounded-lg bg-pink-500/18 px-2 py-2 text-[10px] font-semibold text-pink-100 transition-colors hover:bg-pink-500/30"
                        >
                          ركلة C (عادي)
                        </button>
                        <button
                          onClick={() => engineRef.current?.debugTestFemaleKick(true, false)}
                          className="cursor-pointer rounded-lg bg-sky-500/18 px-2 py-2 text-[10px] font-semibold text-sky-100 transition-colors hover:bg-sky-500/30"
                        >
                          ركلة C (ضد F)
                        </button>
                        <button
                          onClick={() => engineRef.current?.debugTestFemaleKick(true, true)}
                          className="col-span-2 cursor-pointer rounded-lg bg-indigo-500/20 px-2 py-2 text-[10px] font-semibold text-indigo-100 transition-colors hover:bg-indigo-500/35"
                        >
                          ركلة C (ضد F مع تصلّب T)
                        </button>
                        <button
                          onClick={() => engineRef.current?.debugTestFemaleKickVsArmored()}
                          className="col-span-2 cursor-pointer rounded-lg bg-rose-500/20 px-2 py-2 text-[10px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/35"
                        >
                          ركلة C ضد العملاق المدرّع
                        </button>
                      </div>
                    )}

                    {hud.titanType === 'attack' && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          onClick={() => engineRef.current?.debugTestAttackTackle(false)}
                          className="cursor-pointer rounded-lg bg-amber-500/18 px-2 py-2 text-[10px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/30"
                        >
                          هجمة C (عادي)
                        </button>
                        <button
                          onClick={() => engineRef.current?.debugTestAttackTackle(true)}
                          className="cursor-pointer rounded-lg bg-cyan-500/18 px-2 py-2 text-[10px] font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/30"
                        >
                          هجمة C (مع تصلّب T)
                        </button>
                      </div>
                    )}

                    {hud.titanType === 'armored' && (
                      <div className="grid grid-cols-1 gap-1.5">
                        <button
                          onClick={() => engineRef.current?.debugTestArmoredChargeWall()}
                          className="cursor-pointer rounded-lg border border-[#c3b18a]/25 bg-[#c3b18a]/20 px-2.5 py-2 text-[10px] font-semibold text-[#f3ead6] transition-colors hover:bg-[#c3b18a]/35"
                        >
                          اختراق الجدار (اندفاع Z)
                        </button>
                        <button
                          onClick={() => engineRef.current?.debugTestArmoredSlam()}
                          className="cursor-pointer rounded-lg border border-stone-400/20 bg-stone-500/25 px-2.5 py-2 text-[10px] font-semibold text-stone-100 transition-colors hover:bg-stone-500/40"
                        >
                          زلزال الأرض (خبطة C)
                        </button>
                      </div>
                    )}

                    <details className="rounded-lg border border-white/8 bg-black/20">
                      <summary className="cursor-pointer select-none px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:text-white">
                        تجربة تلف الأجزاء
                      </summary>
                      <div className="grid grid-cols-2 gap-1.5 p-2 pt-1">
                        {(
                          [
                            ['head', 'الرأس'],
                            ['upperTorso', 'الجذع العلوي'],
                            ['lowerTorso', 'الجذع السفلي'],
                            ['rightUpperArm', 'عضد أيمن'],
                            ['leftUpperArm', 'عضد أيسر'],
                            ['rightLowerArm', 'ساعد أيمن'],
                            ['leftLowerArm', 'ساعد أيسر'],
                            ['rightHand', 'يد يمنى'],
                            ['leftHand', 'يد يسرى'],
                            ['rightUpperLeg', 'فخذ أيمن'],
                            ['leftUpperLeg', 'فخذ أيسر'],
                            ['rightLowerLeg', 'ساق يمنى'],
                            ['leftLowerLeg', 'ساق يسرى'],
                            ['rightFoot', 'قدم يمنى'],
                            ['leftFoot', 'قدم يسرى'],
                          ] as Array<[TitanPartKey, string]>
                        ).map(([key, label]) => {
                          const isLost = hud.titanParts[key].state !== 'ok';
                          return (
                            <button
                              key={key}
                              onClick={() => engineRef.current?.debugDamageTitanPart(key)}
                              className={`cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                                key === 'lowerTorso'
                                  ? 'col-span-2 bg-white/8 text-amber-200 hover:bg-amber-500/25'
                                  : isLost
                                    ? 'bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                                    : 'bg-white/6 text-slate-200 hover:bg-red-500/25'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </details>
                  </div>
                </details>

                <button
                  onClick={handleReset}
                  className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 font-semibold text-slate-200 transition-colors hover:bg-white/12"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>إعادة ضبط</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2 text-xs">
                <button
                  onClick={() => engineRef.current?.fillHp()}
                  disabled={hud.dead}
                  className="flex cursor-pointer items-center justify-start gap-2.5 rounded-xl bg-white/6 px-3.5 py-2.5 font-semibold text-slate-100 transition-colors hover:bg-emerald-500/20 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Heart className="h-4 w-4 text-emerald-400" />
                  <span>ملء الدم</span>
                </button>
                <button
                  onClick={() => engineRef.current?.refillAmmo()}
                  disabled={hud.dead}
                  className="flex cursor-pointer items-center justify-start gap-2.5 rounded-xl bg-white/6 px-3.5 py-2.5 font-semibold text-slate-100 transition-colors hover:bg-sky-500/20 hover:text-sky-200 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Package className="h-4 w-4 text-sky-400" />
                  <span>تعبئة السيوف والرماح</span>
                </button>
                <button
                  onClick={() => engineRef.current?.bandageAllWounds()}
                  disabled={hud.dead}
                  className="flex cursor-pointer items-center justify-start gap-2.5 rounded-xl bg-white/6 px-3.5 py-2.5 font-semibold text-slate-100 transition-colors hover:bg-rose-500/20 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Cross className="h-4 w-4 text-rose-400" />
                  <span>تضميد الإصابات</span>
                </button>
                <button
                  onClick={() => engineRef.current?.debugTeleportToSky()}
                  className="flex cursor-pointer items-center justify-start gap-2.5 rounded-xl bg-white/6 px-3.5 py-2.5 font-semibold text-slate-100 transition-colors hover:bg-amber-500/20 hover:text-amber-200"
                >
                  <ArrowUp className="h-4 w-4 text-amber-300" />
                  <span>رفع للسماء</span>
                </button>

                <details className="mt-1 rounded-xl border border-white/8 bg-white/[0.03]">
                  <summary className="cursor-pointer select-none px-3.5 py-2.5 text-[11px] font-semibold text-slate-300 hover:text-white">
                    أدوات تجربة الضرر والإمساك
                  </summary>
                  <div className="flex flex-col gap-2 px-2.5 pb-3 pt-1">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => engineRef.current?.debugTriggerGrabbed(true)}
                        disabled={hud.dead}
                        className="flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-white/8 px-2 py-2 text-[10px] font-semibold text-slate-200 transition-colors hover:bg-amber-500/25 disabled:opacity-40"
                      >
                        <Hand className="h-3 w-3 text-amber-300" />
                        <span>إمساك (سيف)</span>
                      </button>
                      <button
                        onClick={() => engineRef.current?.debugTriggerGrabbed(false)}
                        disabled={hud.dead}
                        className="flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-white/8 px-2 py-2 text-[10px] font-semibold text-slate-200 transition-colors hover:bg-red-500/25 disabled:opacity-40"
                      >
                        <Hand className="h-3 w-3 text-red-300" />
                        <span>إمساك (أعزل)</span>
                      </button>
                      <button
                        onClick={() => engineRef.current?.debugTriggerGrabbedSpear()}
                        disabled={hud.dead}
                        className="cursor-pointer flex items-center justify-center gap-1 rounded-lg bg-white/8 px-2 py-2 text-[10px] font-semibold text-slate-200 transition-colors hover:bg-orange-500/25 disabled:opacity-40"
                      >
                        <Zap className="h-3 w-3 text-amber-300" />
                        <span>إمساك (رمح رعد)</span>
                      </button>
                      <button
                        onClick={() => engineRef.current?.debugTriggerArmoredGrabSpear()}
                        disabled={hud.dead}
                        className="cursor-pointer flex items-center justify-center gap-1 rounded-lg border border-[#c3b18a]/25 bg-[#c3b18a]/15 px-2 py-2 text-[10px] font-semibold text-[#f3ead6] transition-colors hover:bg-[#c3b18a]/30 disabled:opacity-40"
                      >
                        <Shield className="h-3 w-3 text-[#dfd0ad]" />
                        <span>إمساك مدرّع (رمح)</span>
                      </button>
                      <button
                        onClick={() => engineRef.current?.debugSpawnArmoredDummy()}
                        disabled={hud.dead}
                        className="col-span-2 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#c3b18a]/20 bg-[#c3b18a]/12 px-2 py-2 text-[10px] font-semibold text-[#e9dcc0] transition-colors hover:bg-[#c3b18a]/28 disabled:opacity-40"
                      >
                        <Shield className="h-3 w-3 text-[#d5c39c]" />
                        <span>استدعاء هدف عملاق مدرّع</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-1 pt-1 text-[10px] font-semibold text-slate-400">
                      <Scissors className="h-3 w-3" />
                      <span>فصل الأعضاء</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['head', 'الرأس'],
                          ['upperTorso', 'الصدر'],
                          ['lowerTorso', 'الجذع السفلي'],
                          ['rightArm', 'ذراع يمنى'],
                          ['leftArm', 'ذراع يسرى'],
                          ['rightLeg', 'ساق يمنى'],
                          ['leftLeg', 'ساق يسرى'],
                        ] as Array<[BodyPartKey, string]>
                      ).map(([key, label]) => {
                        const alreadyGone =
                          hud.bodyParts[key].state === 'severed' ||
                          hud.bodyParts[key].state === 'bandaged' ||
                          hud.bodyParts[key].state === 'regenerating';
                        return (
                          <button
                            key={key}
                            onClick={() => engineRef.current?.debugSeverPart(key)}
                            disabled={hud.dead || alreadyGone}
                            className={`cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                              key === 'lowerTorso'
                                ? 'col-span-2 bg-white/8 text-amber-200 hover:bg-amber-500/25'
                                : 'bg-white/6 text-slate-200 hover:bg-red-500/25'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </details>

                <button
                  onClick={handleReset}
                  className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 font-semibold text-slate-200 transition-colors hover:bg-white/12"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>إعادة ضبط</span>
                </button>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Calm, Minimal Collapsible Bottom Control Dock */}
      {hud.started && (
        <div className="fixed bottom-3.5 left-1/2 z-20 flex w-fit max-w-[96vw] -translate-x-1/2 flex-col items-center">
          <button
            onClick={() => setDockOpen((v) => !v)}
            className="mb-1 flex cursor-pointer items-center gap-1 rounded-full border border-white/12 bg-[rgba(9,13,22,0.88)] px-3 py-0.5 text-[10px] font-medium text-slate-200/95 transition-colors hover:bg-slate-900 whitespace-nowrap"
            title="H"
          >
            {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            <span>{dockOpen ? 'إخفاء (H)' : 'التحكم (H)'}</span>
          </button>

          {dockOpen && (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl border border-white/12 bg-[rgba(9,13,22,0.92)] px-4 py-2 text-slate-100 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
              {/* Essential Keycaps Only */}
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-300">
                <span className="whitespace-nowrap">
                  <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">WASD</kbd>
                  حركة
                </span>
                {hud.role === 'human' ? (
                  <>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">Q/E</kbd>
                      خطاف
                    </span>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">LMB</kbd>
                      {hud.weaponMode === 'spears' ? 'رمح' : 'ضرب'}
                    </span>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">T</kbd>
                      سلاح
                    </span>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">R</kbd>
                      تعبئة
                    </span>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">Space</kbd>
                      قفز / غاز
                    </span>
                  </>
                ) : (
                  <>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">R</kbd>
                      قتال / إمساك
                    </span>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">Q/E</kbd>
                      {hud.titanCombatMode === 'grab' ? 'إمساك' : 'ركل'}
                    </span>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">M1</kbd>
                      هجوم
                    </span>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">C</kbd>
                      {hud.titanType === 'female' ? 'ركلة الرقبة' : hud.titanType === 'armored' ? 'خبطة الأرض' : 'هجمة الاندفاع'}
                    </span>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">T</kbd>
                      {hud.titanType === 'armored' ? 'كسر درع الساق' : 'تصلب'}
                    </span>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">X</kbd>
                      صراخ
                    </span>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">Z</kbd>
                      {hud.titanType === 'armored'
                        ? hud.armoredLegArmorBroken
                          ? 'اندفاع الاختراق'
                          : 'اندفاع (مقفل - T)'
                        : 'تجمد'}
                    </span>
                    <span className="whitespace-nowrap">
                      <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">G</kbd>
                      دخول / خروج
                    </span>
                  </>
                )}
                <span className="whitespace-nowrap">
                  <kbd className="font-hud ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90">I</kbd>
                  {getCameraModeLabel(hud.camViewMode)}
                </span>
              </div>

              <div className="hidden h-5 w-px bg-white/12 sm:block" />

              {/* Quiet Action Buttons */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    setSystemOpen((v) => {
                      const next = !v || systemTab !== 'perf';
                      if (next) {
                        setSystemTab('perf');
                        engineRef.current?.unlockCursor();
                      }
                      return next;
                    });
                  }}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    systemOpen && systemTab === 'perf'
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-white/8 text-slate-200 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>الإعدادات</span>
                </button>

                <button
                  onClick={() => {
                    setSystemOpen((v) => {
                      const next = !v || systemTab !== 'tools';
                      if (next) {
                        setSystemTab('tools');
                        engineRef.current?.unlockCursor();
                      }
                      return next;
                    });
                  }}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    systemOpen && systemTab === 'tools'
                      ? 'bg-white/20 text-white'
                      : 'bg-white/8 text-slate-200 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  <Menu className="h-3.5 w-3.5" />
                  <span>القائمة</span>
                </button>

                <button
                  onClick={toggleSound}
                  className="flex cursor-pointer items-center justify-center rounded-xl bg-white/8 p-1.5 text-slate-200 transition-colors hover:bg-white/15 hover:text-white"
                  title={tuning.soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
                >
                  {tuning.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                </button>

                <button
                  onClick={handleReset}
                  className="flex cursor-pointer items-center gap-1 rounded-xl bg-white/8 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-white/15 hover:text-white whitespace-nowrap shrink-0"
                  title="O"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>إعادة</span>
                </button>

                {!hud.mindlessArenaActive ? (
                  <button
                    onClick={() => {
                      setArenaPanelOpen(true);
                      engineRef.current?.enterMindlessArena();
                    }}
                    className="flex cursor-pointer items-center gap-1 rounded-xl bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/35 whitespace-nowrap shrink-0"
                    title="ساحة تجربة العمالقة"
                  >
                    <span>ساحة العمالقة</span>
                  </button>
                ) : (
                  <button
                    onClick={() => engineRef.current?.exitMindlessArena()}
                    className="flex cursor-pointer items-center gap-1 rounded-xl bg-rose-500/28 px-2.5 py-1.5 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/42 whitespace-nowrap shrink-0"
                    title="خروج من ساحة العمالقة"
                  >
                    <span>خروج من الساحة</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {!studioOpen && !animStudioOpen && (
        <div className="fixed bottom-4 left-4 z-30 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (document.pointerLockElement) {
                document.exitPointerLock?.();
              }
              setStudioOpen(true);
              engineRef.current?.setStudioPaused(true);
            }}
            title="مصنع العمالقة"
            aria-label="مصنع العمالقة"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl border border-amber-400/35 bg-[rgba(12,17,26,0.92)] text-amber-300 shadow-[0_12px_32px_rgba(0,0,0,0.48)] transition-colors hover:border-amber-300/60 hover:bg-[rgba(22,29,42,0.96)] hover:text-amber-100"
          >
            <Hammer className="h-4 w-4 text-amber-400" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (document.pointerLockElement) {
                document.exitPointerLock?.();
              }
              setAnimStudioOpen(true);
              engineRef.current?.setStudioPaused(true);
            }}
            title="استوديو الأنيميشن"
            aria-label="استوديو الأنيميشن"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl border border-sky-400/35 bg-[rgba(12,17,26,0.92)] text-sky-300 shadow-[0_12px_32px_rgba(0,0,0,0.48)] transition-colors hover:border-sky-300/60 hover:bg-[rgba(22,29,42,0.96)] hover:text-sky-100"
          >
            <Clapperboard className="h-4 w-4 text-sky-400" />
          </button>
        </div>
      )}

      {studioOpen && (
        <TitanBuilderStudio
          initialTitanType={hud.titanType}
          onClose={() => {
            setStudioOpen(false);
            engineRef.current?.setStudioPaused(false);
          }}
          onExport={(design) => {
            engineRef.current?.applyCustomTitanDesign(design);
          }}
          onClearCustom={(type: TitanType) => {
            engineRef.current?.clearCustomTitanDesign(type);
          }}
        />
      )}

      {animStudioOpen && (
        <AnimationStudio
          initialTitanType={hud.titanType}
          onClose={() => {
            setAnimStudioOpen(false);
            engineRef.current?.setStudioPaused(false);
          }}
        />
      )}
    </div>
  );
}
