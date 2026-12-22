export type GrappleMode = 'hold' | 'toggle';
export type WeaponMode = 'swords' | 'spears';
export type CharacterRole = 'human' | 'shifter';
export type TitanType = 'attack' | 'female' | 'armored';
export type CameraViewMode = 'third' | 'first' | 'inside';
export type TitanCombatMode = 'combat' | 'grab';
export type GrabArrowKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';
export type TitanAttackAction =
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

export type TitanPhase =
  | 'human'
  | 'biting'
  | 'charging'
  | 'strike'
  | 'forming'
  | 'roaring'
  | 'titan'
  | 'napePeek'
  | 'fallingExit'
  | 'explodeExit'
  | 'kneeling'
  | 'emerging'
  | 'cooldown';

export type GraphicsPreset = 'potato' | 'low' | 'medium' | 'high' | 'ultra';

export interface OdmTuning {
  /** Maximum grapple hook firing range in meters */
  maxRange: number;
  /** Winch pull acceleration when reeling in (m/s^2) */
  reelForce: number;
  /** Gas burst thrust acceleration (m/s^2) */
  gasThrust: number;
  /** Gravity acceleration (m/s^2) */
  gravity: number;
  /** Top airspeed soft cap (m/s) */
  maxSpeed: number;
  /** Mouse look sensitivity multiplier */
  mouseSensitivity: number;
  /** Hold button to stay latched, or click to toggle */
  grappleMode: GrappleMode;
  /** Automatically reel in while hooked (even without holding Shift) */
  autoReel: boolean;
  /** Enable procedural Web Audio sound effects */
  soundEnabled: boolean;
  /** Master audio volume (0..1) */
  masterVolume: number;
  /** Overall graphics quality preset */
  graphicsPreset: GraphicsPreset;
  /** WebGL pixel ratio multiplier (0.5..1.5) */
  resolutionScale: number;
  /** Particle & steam spawn density / active cap (0.15..1.0) */
  particleDensity: number;
  /** Camera far plane & fog draw distance in meters (260..2600) */
  drawDistance: number;
  /** Camera vertical field of view in degrees (55..90) */
  fov: number;
  /** Target frame-rate cap (0 = unlimited, 30, 60, 120) */
  fpsCap: number;
  /** Show compact numeric FPS counter when enabled */
  showFps: boolean;
  /** Enable RoomEnvironment PBR IBL reflection map */
  envReflections: boolean;
  /** Throttle pose animation updates for distant Mindless Titans */
  titanAnimLod: boolean;
  /** Maximum simultaneous Titans allowed in the arena */
  titanLimit: number;
}

export const GRAPHICS_PRESET_CONFIGS: Record<
  GraphicsPreset,
  Pick<
    OdmTuning,
    'resolutionScale' | 'particleDensity' | 'drawDistance' | 'envReflections' | 'titanAnimLod' | 'fpsCap'
  > & { anisotropy: number }
> = {
  potato: {
    resolutionScale: 0.65,
    particleDensity: 0.25,
    drawDistance: 420,
    envReflections: false,
    titanAnimLod: true,
    fpsCap: 60,
    anisotropy: 1,
  },
  low: {
    resolutionScale: 0.8,
    particleDensity: 0.45,
    drawDistance: 720,
    envReflections: false,
    titanAnimLod: true,
    fpsCap: 60,
    anisotropy: 2,
  },
  medium: {
    resolutionScale: 1.0,
    particleDensity: 0.72,
    drawDistance: 1200,
    envReflections: true,
    titanAnimLod: true,
    fpsCap: 0,
    anisotropy: 4,
  },
  high: {
    resolutionScale: 1.25,
    particleDensity: 0.9,
    drawDistance: 1900,
    envReflections: true,
    titanAnimLod: true,
    fpsCap: 0,
    anisotropy: 6,
  },
  ultra: {
    resolutionScale: 1.5,
    particleDensity: 1.0,
    drawDistance: 2600,
    envReflections: true,
    titanAnimLod: false,
    fpsCap: 0,
    anisotropy: 8,
  },
};

export const DEFAULT_ODM_TUNING: OdmTuning = {
  maxRange: 280,
  reelForce: 108,
  gasThrust: 126,
  gravity: 38,
  maxSpeed: 180,
  mouseSensitivity: 1.0,
  grappleMode: 'hold',
  autoReel: true,
  soundEnabled: true,
  masterVolume: 0.85,
  graphicsPreset: 'medium',
  resolutionScale: 1.0,
  particleDensity: 0.72,
  drawDistance: 1200,
  fov: 68,
  fpsCap: 0,
  showFps: false,
  envReflections: true,
  titanAnimLod: true,
  titanLimit: 120,
};

export interface TowerCollider {
  id: string;
  x: number;
  z: number;
  /** Half-width on X for clean rectangular block collisions */
  halfW: number;
  /** Half-depth on Z for clean rectangular block collisions */
  halfD: number;
  /** Height of walkable flat block top */
  height: number;
}

export type BodyPartKey =
  | 'head'
  | 'upperTorso'
  | 'lowerTorso'
  | 'leftArm'
  | 'rightArm'
  | 'leftLeg'
  | 'rightLeg';

export type TitanPartKey =
  | 'head'
  | 'upperTorso'
  | 'lowerTorso'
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

export type PartState = 'ok' | 'damaged' | 'severed' | 'bandaged' | 'regenerating';

export interface BodyPartStatus {
  hp: number;
  maxHp: number;
  state: PartState;
}

export type BodyPartsMap = Record<BodyPartKey, BodyPartStatus>;
export type TitanPartsMap = Record<TitanPartKey, BodyPartStatus>;

export interface HudSnapshot {
  started: boolean;
  role: CharacterRole;
  titanType: TitanType;
  camViewMode: CameraViewMode;
  titanPhase: TitanPhase;
  titanHp: number; // 0..titanMaxHp (Attack: 10000, Female: 8000, Armored: 15000)
  titanMaxHp: number;
  titanCooldown: number; // seconds left in 20s recovery window
  titanRegenerating: boolean;
  titanFreeFalling: boolean;
  titanNapePeek: boolean;
  titanTripping: boolean;
  titanCrawling: boolean;
  titanLimping: boolean;
  titanCombatMode: TitanCombatMode;
  titanBlocking: boolean;
  titanWaitForLandJump: boolean;
  yellowFlash: number; // 0..1 golden lightning strike screen glow
  shifterMarksActive: boolean;
  armoredLegArmorBroken?: boolean;
  armoredLegArmorRegen?: number; // 0..1
  clothesTorn: boolean;
  nearClothingStation: boolean;
  lockEnabled: boolean;
  pointerLocked: boolean;
  speed: number;
  altitude: number;
  gas: number; // 0..100
  leftHooked: boolean;
  rightHooked: boolean;
  leftDist: number;
  rightDist: number;
  targetInRange: boolean;
  targetIsGround: boolean;
  targetDist: number;
  targetScreenX: number;
  targetScreenY: number;
  crosshairX: number;
  crosshairY: number;
  boosting: boolean;
  megadashing: boolean;
  dodging: boolean;
  sliding: boolean;
  grounded: boolean;
  weaponMode: WeaponMode;
  bladeSegments: number; // 0..8 visible segments on held blades
  leftBladeSegments: number; // 0..8
  rightBladeSegments: number; // 0..8
  bladeBroken: boolean;
  bladesEjected: boolean;
  leftBagBlades: number; // 0..6
  rightBagBlades: number; // 0..6
  leftSpears: number; // 0..4
  rightSpears: number; // 0..4
  spearsEmpty: boolean;
  reloadingBlades: boolean;
  attacking: boolean;
  nearResupply: boolean;
  nearMedStation: boolean;
  dummyHits: number;
  dummyHitFlash: number; // 0..1
  hp: number; // 0..100
  bleeding: boolean;
  bleedingCount: number;
  unbandagedSeveredCount: number;
  dead: boolean;
  deathCause: string;
  crawling: boolean;
  lowerTorsoFatalCrawl: boolean;
  hopping: boolean;
  canLeftHook: boolean;
  canRightHook: boolean;
  canLeftWeapon: boolean;
  canRightWeapon: boolean;
  bodyParts: BodyPartsMap;
  titanParts: TitanPartsMap;
  titanRegenSeconds: Partial<Record<TitanPartKey, number>>;
  titanRegenProgress: Partial<Record<TitanPartKey, number>>;
  titanRegenWaiting: Partial<Record<TitanPartKey, boolean>>;
  titanKickCooldownL: number;
  titanKickCooldownR: number;
  titanHoldingTarget: 'none' | 'left' | 'right';
  titanTargetNear: boolean;
  titanTargetAlive: boolean;
  titanCarcassHoldTimer: number;
  playerGrabbed: boolean;
  playerGrabHasBlade: boolean;
  playerGrabHasSpear: boolean;
  playerGrabQteCount: number;
  playerGrabQteTotal: number;
  playerGrabQteKey: GrabArrowKey;
  playerGrabQteX: number;
  playerGrabQteY: number;
  playerGrabTrapTimer: number;
  playerGrabTrapDuration: number;
  titanFaceDamaged: boolean;
  titanEyeHealTimer: number;
  titanEyeHealDuration: number;
  titanHardened: boolean;
  titanHardeningTimer: number;
  titanHardeningDuration: number;
  titanHardeningBlockMsg: string;
  titanRoarCooldown: number;
  titanRoarActive: boolean;
  titanRoarDistort: number;
  titanCrystalStatueActive: boolean;
  titanCrystalStatueTimer: number;
  titanCrystalStatueShattering: boolean;
  mindlessArenaActive: boolean;
  mindlessCount: number;
  pureMindlessCount: number;
  abnormalCount: number;
  playerGrabIsMindless: boolean;
  playerGrabTimeLeft: number;
  playerGrabTimeLimit: number;
  fps: number;
}
