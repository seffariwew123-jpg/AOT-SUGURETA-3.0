export type GrappleMode = 'hold' | 'toggle';
export type WeaponMode = 'swords' | 'spears';
export type CharacterRole = 'human' | 'shifter';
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
  | 'throwR';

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
}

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
  camViewMode: CameraViewMode;
  titanPhase: TitanPhase;
  titanHp: number; // 0..100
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
}
