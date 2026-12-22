export type GrappleMode = 'hold' | 'toggle';
export type WeaponMode = 'swords' | 'spears';
export type CharacterRole = 'human' | 'shifter';

export type TitanPhase =
  | 'human'
  | 'biting'
  | 'charging'
  | 'strike'
  | 'forming'
  | 'roaring'
  | 'titan'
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

export type PartState = 'ok' | 'damaged' | 'severed' | 'bandaged' | 'regenerating';

export interface BodyPartStatus {
  hp: number;
  maxHp: number;
  state: PartState;
}

export type BodyPartsMap = Record<BodyPartKey, BodyPartStatus>;

export interface HudSnapshot {
  started: boolean;
  role: CharacterRole;
  titanPhase: TitanPhase;
  titanCooldown: number; // seconds left in 10s recovery window
  titanRegenerating: boolean;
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
}
