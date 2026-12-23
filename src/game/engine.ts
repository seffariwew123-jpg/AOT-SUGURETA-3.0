import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OdmAudio } from './audio';
import { TitanLightningSystem } from './lightning';
import { createScoutRig, AttackType, ScoutRig } from './scout';
import { createProceduralTextures, TextureSet } from './textures';
import { createArmoredTitanRig } from './armoredTitan';
import { createFemaleTitanRig } from './femaleTitan';
import { createTitanRig, TitanRig } from './titan';
import {
  CustomTitanDesign,
  applyBodyEditsToRig,
  attachCustomDesignToRig,
  detachCustomDesignFromRig,
  loadAllCustomTitanDesigns,
  resetBodyEditsOnRig,
  syncCustomDesignOnRig,
} from './customTitanData';
import {
  CUSTOM_ANIMS_UPDATED_EVENT,
  applyClipPoseToRigSmooth,
  getCustomAnimationOverride,
  reloadCustomAnimationsCache,
} from './customAnimations';
import {
  BladeArcTrail,
  createBlueFlameTexture,
  createElectricSparkTexture,
  createFlamePlumeMaterial,
  createRealFireTexture,
  createRealSmokeTexture,
  createShockDomeMaterial,
  createShockRingMaterial,
  createSoftSmokeTexture,
  createSoftSparkTexture,
  RibbonTrail,
} from './trails';
import {
  BodyPartKey,
  BodyPartsMap,
  CameraViewMode,
  CharacterRole,
  DEFAULT_ODM_TUNING,
  GrabArrowKey,
  GRAPHICS_PRESET_CONFIGS,
  HudSnapshot,
  OdmTuning,
  PartState,
  TitanAttackAction,
  TitanCombatMode,
  TitanPartKey,
  TitanPartsMap,
  TitanType,
  TitanPhase,
  TowerCollider,
  WeaponMode,
} from './types';
import { buildWorld, WorldBuildResult } from './world';
import {
  AbnormalBehavior,
  ALL_MINDLESS_PARTS,
  applyMindlessDecompVisuals,
  canMindlessCrawl,
  createMindlessTitan,
  disposeMindlessTitan,
  MINDLESS_DECOMP_DURATION,
  MINDLESS_DYING_DURATION,
  MINDLESS_REGEN_DURATION,
  MindlessPartKey,
  MindlessTitanInstance,
  shouldMindlessCrawl,
  syncMindlessPartVisuals,
  TitanSpecies,
} from './mindlessTitan';
import {
  ActiveSpear,
  BloodDrop,
  EjectedBlade,
  HookState,
  LimbDebris,
  LOCK_SNAP_OFFSETS,
  ShockwaveRing,
  SoftPuff,
  SPAWN_POS,
} from './engineTypes';
import {
  computeTitanCombatCaps,
  computeTitanMovePenalty,
  createInitialBodyParts,
  createInitialTitanParts,
  hasSegmentLineOfSight2D,
  isTitanPartIntact,
  isTitanPartWaitingForParent,
  resolveTitanLandingOutcome,
} from './titanMath';
import { computeContinuousTitanSteam } from './titanSteam';

// Pre-allocated math helpers (zero GC per frame)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _lookTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _ndcProbe = new THREE.Vector2();
const _proj = new THREE.Vector3();
const _fireHot = new THREE.Color('#fff9dc');
const _fireMid = new THREE.Color('#ff8e1e');
const _fireCool = new THREE.Color('#d62e0a');
const _plasmaHot = new THREE.Color('#f0fdff');
const _plasmaMid = new THREE.Color('#38bdf8');
const _plasmaTip = new THREE.Color('#10b981');
const _smokeEmber = new THREE.Color('#5a3d2d');
const _smokeSoot = new THREE.Color('#1d2028');
const _smokeAsh = new THREE.Color('#4a4e57');

export class OdmEngine {
  private container: HTMLElement;
  private onHud: (snap: HudSnapshot) => void;
  private tuning: OdmTuning = { ...DEFAULT_ODM_TUNING };

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: TextureSet;
  private smokeTex: THREE.CanvasTexture;
  private sparkTex: THREE.CanvasTexture;
  private electricSparkTex: THREE.CanvasTexture;
  private realFireTex: THREE.CanvasTexture;
  private realSmokeTex: THREE.CanvasTexture;
  private blueFlameTex: THREE.CanvasTexture;
  private world: WorldBuildResult;
  private scout: ScoutRig;
  private attackTitan!: TitanRig;
  private femaleTitan!: TitanRig;
  private armoredTitan!: TitanRig;
  private titan!: TitanRig;
  private lightning!: TitanLightningSystem;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private audio = new OdmAudio();

  private isSoftwareGl: boolean;
  private envMapTexture: THREE.Texture | null = null;
  private baseFogDensity = 0.0011;
  private frameId = 0;
  private frameCounter = 0;
  private lastTs = 0;
  private lastRenderTs = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private hudDirty = false;
  private fpsAccumTime = 0;
  private fpsFrameCount = 0;
  private measuredFps = 0;
  private disposed = false;

  // Player physics state
  private started = false;
  private lockEnabled = true; // toggled by ²
  private pointerLocked = false;
  private pos = SPAWN_POS.clone();
  private vel = new THREE.Vector3();
  private grounded = true;
  private sliding = false;
  private momentumSlideActive = false;
  private camFollowDist = 9.0;
  private camArmDist = 9.0;
  private humanZoomDist = 9.0;
  private titanZoomDist = 76.0;
  private insideOrbitYaw = 0;
  private insideOrbitPitch = 0.04;
  private insideZoomDist = 2.55;
  private camViewMode: CameraViewMode = 'third';
  private megadashTimer = 0;
  private megadashCooldown = 0;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private dodgeTilt = 0;
  private boostWaveTimer = 0;
  private hookLatchBlend = 1;
  private hookMomentumBoost = 0;
  private airBoostBaseSpeed = 0;
  private wasAirBoosting = false;

  // Double-tap timers
  private lastSpaceTap = 0;
  private lastKeyTap: Record<string, number> = {};

  private playerYaw = 0;
  private camYaw = 0;
  private camPitch = 0.04;

  // Free cursor coords (0..1) when lock is OFF
  private mouseScreenX = 0.5;
  private mouseScreenY = 0.5;
  private middleDrag = false;
  private freeCamDrag = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private keys: Record<string, boolean> = {};

  // Hooks (ONLY Q and E!)
  private raycaster = new THREE.Raycaster();
  private leftHook: HookState;
  private rightHook: HookState;
  private aimHitPoint = new THREE.Vector3();
  private aimHitNormal = new THREE.Vector3(0, 1, 0);
  private aimIsGround = false;
  private aimTargetId = '';
  private aimTargetObject: THREE.Object3D | null = null;
  private aimMindlessTitanId: number | null = null;
  private hookTargetScratch: THREE.Object3D[] = [];
  private aimHasTarget = false;
  private aimDist = 0;
  private aimScreenX = 0.5;
  private aimScreenY = 0.5;
  private orbitRadius = 0;
  private wasOrbiting = false;

  // 3-nozzle directional ribbon trails (ONLY emitted on Space gas boost / Megadash / Dodge!)
  private centerTrail: RibbonTrail;
  private leftDrumTrail: RibbonTrail;
  private rightDrumTrail: RibbonTrail;
  private leftSlideTrail: RibbonTrail;
  private rightSlideTrail: RibbonTrail;
  private ffLeftHandTrail: RibbonTrail;
  private ffRightHandTrail: RibbonTrail;
  private ffLeftFootTrail: RibbonTrail;
  private ffRightFootTrail: RibbonTrail;
  private leftBladeTrail: BladeArcTrail;
  private rightBladeTrail: BladeArcTrail;
  private titanKickTrail: BladeArcTrail;

  // Dual 8-segment ODM Sword & Thunder Spear combat state (independent left/right blades!)
  private weaponMode: WeaponMode = 'swords';
  private bladeMaxDurability = 12;
  private leftBladeDurability = 12;
  private rightBladeDurability = 12;
  private leftBagBlades = 6;
  private rightBagBlades = 6;
  private leftSpears = 4;
  private rightSpears = 4;
  private nextSpearSide: -1 | 1 = 1; // Click 1 = Right arm, Click 2 = Left arm
  private spearCooldown = 0;
  private spearAimTimer = 0;
  private spearAimSide: -1 | 1 = 1;
  private spearAimElev = 0;
  private spearRecoil = 0;
  private attackType: AttackType = 'none';
  private attackTimer = 0;
  private attackDuration = 0.34;
  private attackHitCooldown = 0;
  private attackHasHitOnce = false;
  private groundComboStep = 0;
  private comboResetTimer = 0;
  private jumpedUnhooked = false;
  private spaceFreshInAir = false;
  private reloadingBlades = false;
  private reloadLeftPending = false;
  private reloadRightPending = false;
  private reloadTimer = 0;
  private readonly reloadDuration = 0.56;
  private ejectAnimTimer = 0;
  private camShake = 0;

  // Training Dummy spring recoil, Resupply & Medical Station state
  private dummyTiltX = 0;
  private dummyTiltZ = 0;
  private dummyVelX = 0;
  private dummyVelZ = 0;
  private dummyHits = 0;
  private dummyHitFlash = 0;
  private nearResupply = false;
  private resupplyCooldown = 0;
  private nearMedStation = false;

  // Titan Shifter & Clothing Station state
  private role: CharacterRole = 'human';
  private titanType: TitanType = 'attack';
  private titanPhase: TitanPhase = 'human';
  private titanPhaseTimer = 0;
  private readonly SHIFTER_REGEN_DURATION = 20.0;
  private readonly TITAN_REGEN_DURATION = 30.0;
  private readonly ARMORED_PART_REGEN_DURATION = 42.0; // Longer: bone -> muscle -> armor plates!
  private titanCooldown = 0;
  private titanHp = 10000;
  private titanSkyDark = 0;
  private yellowFlash = 0;
  private roarWaveTimer = 0;
  private titanLightningTimer = 0;
  private titanSteamTimer = 0;
  private titanMarkSteamTimer = 0;
  private clothesTorn = false;
  private tornParts: Partial<Record<'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg' | 'lowerTorso', boolean>> = {};
  private nearClothingStation = false;
  private shifterMarksOpacity = 0;
  private regenTimers: Partial<Record<BodyPartKey, number>> = {};
  private titanParts: TitanPartsMap = this.createInitialTitanParts();
  private titanRegenTimers: Partial<Record<TitanPartKey, number>> = {};
  private titanPeakY = 0;
  private titanFreeFalling = false;
  private titanFreeFallDive = 0;
  private titanFallImpacted = false;
  private titanFallImpactTimer = 0;
  private titanLegBuckle = 0;
  private titanCarcassExploded = false;
  private titanNapeOpen = 0;
  private titanTripTimer = 0;
  private titanTripBuild = 0;
  private titanDamageSteamTimer = 0;
  private titanHandBloodTimer = 0;
  private titanCombatMode: TitanCombatMode = 'grab';
  private titanNextPunchSide: 'right' | 'left' = 'right';
  private titanAttackAction: TitanAttackAction = 'none';
  private titanAttackTimer = 0;
  private titanAttackDur = 0.78;
  private titanAttackFxFired = false;
  private titanKickCooldownL = 0;
  private titanKickCooldownR = 0;
  private titanBlocking = false;
  private titanAirFrozen = false;
  private titanPendingLandRoar = false;
  private titanWaitForLandJump = false;
  private leftClickDownTime = 0;
  private leftClickDownX = 0;
  private leftClickDownY = 0;
  private scoutPilotMode: 'none' | 'inside' | 'peek' | 'emerge' | 'emergeLegs' = 'none';
  private scoutPilotPull = 0;
  private lastAnimDt = 0.016;
  private wasHumanRunning = false;
  private titanCarcassPos = new THREE.Vector3();
  private titanCarcassYaw = 0;
  private carcassActive = false;
  private carcassAge = 0;
  private carcassNapeCut = 1;
  private carcassHoldMode = false; // true = F hold-exit (stays solid 30s, decays last 10s -> snaps arm bone at 40s!)
  private carcassHoldSide: 'none' | 'left' | 'right' = 'none';
  private carcassArmSnapped = false;
  private carcassPartStates: Partial<Record<TitanPartKey, PartState>> = {};
  private carcassCrawling = false;
  private carcassCrawlArms = 2;
  private carcassRearLegArmorBroken = false;
  private carcassRearLegArmorRegen = 0;
  private archivedCarcasses: {
    rig: TitanRig;
    titanType: TitanType;
    pos: THREE.Vector3;
    yaw: number;
    age: number;
    napeCut: number;
    holdMode: boolean;
    holdSide: 'none' | 'left' | 'right';
    armSnapped: boolean;
    exploded: boolean;
    legBuckle: number;
    faceDamaged: boolean;
    holdsTarget: boolean;
    partStates: Partial<Record<TitanPartKey, PartState>>;
    crawling: boolean;
    crawlArms: number;
    rearLegArmorBroken: boolean;
    rearLegArmorRegen: number;
  }[] = [];
  private readonly MAX_ARCHIVED_CARCASSES = 4;
  private studioPaused = false;
  private customTitanDesigns: Partial<Record<TitanType, CustomTitanDesign>> = {};
  private readonly CARCASS_HOLD_DURATION = 40.0;
  private readonly CARCASS_HOLD_DECAY_START = 30.0;

  // Live Target Scout NPC (for Shifter/Titan grab, lift, lower, throw, eat & heavy punch/kick tests!)
  private targetScout!: ScoutRig;
  private targetPos = new THREE.Vector3(0, 0, 26);
  private targetVel = new THREE.Vector3();
  private targetYaw = 0;
  private targetState: 'idle' | 'grabbed' | 'thrown' | 'eaten' = 'idle';
  private targetHeldSide: 'none' | 'left' | 'right' = 'none';
  private targetRespawnTimer = 0;
  private targetStunTimer = 0;

  // Human-player Grabbed-by-Titan Escape & Blade-less 40s Trap System
  private grabberTitan!: TitanRig;
  private grabberArmoredTitan!: TitanRig;
  private grabberIsArmored = false;
  private grabberFaceArmorBroken = false;
  private grabberNapeArmorBroken = false;
  private grabberTitanPos = new THREE.Vector3();
  private grabberTitanYaw = 0;
  private grabberHandSevered = false;
  private grabberArmSnapped = false;
  private playerGrabbed = false;
  private playerGrabHasBlade = false;
  private playerGrabHasSpear = false;
  private playerGrabQteCount = 0;
  private readonly PLAYER_GRAB_QTE_TOTAL = 10;
  private readonly MINDLESS_GRAB_QTE_TOTAL = 5;
  private readonly MINDLESS_GRAB_TIME_LIMIT = 5.0;
  private playerGrabIsMindless = false;
  private mindlessGrabberId: number | null = null;
  private mindlessGrabTimer = 0;
  private mindlessDamageLockTimer = 0;
  private playerGrabQteKey: GrabArrowKey = 'ArrowUp';
  private playerGrabQteX = 0.5;
  private playerGrabQteY = 0.42;
  private playerGrabTrapTimer = 0;
  private readonly PLAYER_GRAB_TRAP_DURATION = 40.0;
  // Dedicated Mindless Titan Testing Arena state
  private mindlessTitans: MindlessTitanInstance[] = [];
  private mindlessStaticColliders: { col: TowerCollider; isCrystal: boolean }[] | null = null;
  private spritePoolCursors = new WeakMap<SoftPuff[], number>();
  private spritePoolCounts = new WeakMap<SoftPuff[], number>();
  private nextMindlessId = 1;
  private mindlessArenaActive = false;
  // Smooth First-Person Camera helpers
  private fpHeadBobPhase = 0;
  private fpEyeHeightCur = 2.38;
  private fpRollCur = 0;
  // Brief anime impact freeze-frame (hitstop) on heavy Titan blade slashes
  private hitstopTimer = 0;

  private getCurrentGrabQteTotal(): number {
    return this.playerGrabIsMindless ? this.MINDLESS_GRAB_QTE_TOTAL : this.PLAYER_GRAB_QTE_TOTAL;
  }
  private playerGrabSpinEscapeTimer = 0;
  private grabberDecompActive = false;
  private grabberDecompAge = 0;
  private grabberFaceDamaged = false;
  private grabberFaceRecoveryTimer = 0;
  private grabberFaceBloodTimer = 0;
  // Player Titan ruined-face & 10s blinded eye regeneration
  private titanFaceDamaged = false;
  private titanEyeHealTimer = 0;
  private readonly TITAN_EYE_HEAL_DURATION = 10.0;
  private titanFaceBloodTimer = 0;
  // Attack Titan Hardening (T in Combat), Crystal Freeze Statue (Z), and Sonic Roar (X)
  private titanHardened = false;
  private titanHardeningTimer = 0;
  private titanHardeningAnim = 0; // 0..1 progressive spark-fed diamond plating growth
  private titanHardeningSparkTimer = 0;
  private readonly TITAN_HARDENING_DURATION = 30.0;
  private titanHardeningBlockMsg = '';
  private titanHardeningMsgTimer = 0;
  private titanRoarCooldown = 0;
  private readonly TITAN_ROAR_COOLDOWN = 12.0;
  private titanRoarAbilityTimer = 0;
  private readonly TITAN_ROAR_DURATION = 3.45;
  private titanRoarDistort = 0;
  private titanRoarWavePulse = 0;
  private titanRoarIntense = false;
  private femaleJawTear = 0;
  private femaleJawTearHoldTimer = 0;
  private femaleJawTearSteamTimer = 0;
  private femaleJawTearBloodFired = false;
  private titanWasCrawling = false;
  private titanStandUpTimer = 0;
  private frozenTitan!: TitanRig;
  private frozenFemaleTitan!: TitanRig;
  private crystalStatueTitanType: TitanType = 'attack';
  // Sparring test Titan & C-special ability states
  private sparringTitan!: TitanRig;
  private sparringArmoredTitan!: TitanRig;
  private sparringIceMask!: THREE.Mesh;
  private sparringIceMaskMat!: THREE.MeshPhysicalMaterial;
  private sparringActive = false;
  private sparringMode: 'normal' | 'blocking' | 'iceFace' | 'armored' = 'normal';
  private sparringState: 'idle' | 'dead' | 'pinned' | 'shoving' | 'catchingLeg' | 'iceBroken' = 'idle';
  private sparringFaceDamaged = false;
  private sparringArmorBroken = false;
  private sparringPartStates: Partial<Record<TitanPartKey, PartState>> = {};
  private sparringPos = new THREE.Vector3(0, 0, 28);
  private sparringYaw = Math.PI;
  private sparringTimer = 0;
  private sparringDecomp = 0;
  // Armored Titan states (T sheds rear-leg armor to unlock sprint; Z charges & breaches walls; C ground-slam quake)
  private armoredLegArmorBroken = false;
  private armoredLegArmorRegen = 0;
  private readonly ARMORED_LEG_ARMOR_REGEN_DUR = 20.0;
  private armoredChargeTimer = 0;
  private armoredChargeDir = new THREE.Vector3(0, 0, -1);
  private armoredChargeTrailTimer = 0;
  private armoredChargeStepTimer = 0;
  private armoredWallGroup!: THREE.Group;
  private armoredWallIntact = false;
  private armoredWallPos = new THREE.Vector3(0, 0, -48);
  private armoredWallHalfW = 24;
  private armoredWallHalfD = 3.2;
  private armoredWallHeight = 44;
  private readonly ARMORED_WALL_COLLIDER_ID = 'breakable-armored-wall';
  private armoredMouthSmokeTimer = 0;
  private collapseImpactFired = false;
  private titanBullRushTimer = 0;
  private titanBullRushDir = new THREE.Vector3(0, 0, -1);
  private titanBullRushTrailTimer = 0;
  private titanBullRushStepTimer = 0;
  private titanKickFxTimer = 0;
  private titanKickPrevFootValid = false;
  private titanKickPrevFootPos = new THREE.Vector3();
  private titanTackleVictimType: 'none' | 'sparring' | 'mindless' = 'none';
  private titanTackleMindlessId: number | null = null;
  private titanTacklePunch1Fired = false;
  private titanTacklePunch2Fired = false;
  private titanTackleSlamFired = false;
  private titanTacklePos = new THREE.Vector3();
  private titanLegCatchCenter = new THREE.Vector3();
  private titanLegCatchStartYaw = 0;
  private titanLegCatchThrown = false;
  private crystalEnvGroup!: THREE.Group;
  private crystalFreezeSeqActive = false;
  private crystalFreezeSeqTimer = 0;
  private crystalFreezeSparkTimer = 0;
  private readonly CRYSTAL_FREEZE_SEQ_DUR = 1.75; // Ejects player at freeze=0.23 BEFORE nape (0.26+)!
  private readonly CRYSTAL_EJECT_WAVE = 0.23;
  private crystalStatueActive = false;
  private crystalStatueAge = 0;
  private crystalStatueFreezeWave = 0; // Continues smoothly 0.23 -> 1.0 after player ejects
  private crystalStatueExpandAge = 0;
  private readonly CRYSTAL_STATUE_SOLID_TIME = 60.0;
  private readonly CRYSTAL_STATUE_SHATTER_TIME = 6.5;
  private readonly CRYSTAL_COLLIDER_ID = 'titan-crystal-statue';
  private readonly CRYSTAL_BRIDGE_COLLIDER_ID = 'titan-crystal-bridge';
  private crystalStatuePos = new THREE.Vector3();
  private crystalStatueYaw = 0;
  private crystalStatuePartStates: Partial<Record<TitanPartKey, PartState>> = {};
  private crystalStatueKneel = 1;
  private crystalStatueCrawling = false;
  private crystalStatueFaceDamaged = false;
  private crystalStatueExploded = false;
  private crystalShatterFxTimer = 0;
  private crystalShatterChunkTimer = 0;
  private sharedDiamondChunkGeo: THREE.OctahedronGeometry | null = null;
  private sharedDiamondChunkPrismGeo: THREE.BoxGeometry | null = null;
  private sharedDiamondChunkMat: THREE.MeshPhysicalMaterial | null = null;
  private sharedDiamondChunkBrightMat: THREE.MeshPhysicalMaterial | null = null;
  private titanFallCrystalState: 'none' | 'encased' | 'cracking' | 'thawing' = 'none';
  private titanFallCrystalTimer = 0;
  private titanFallCrystalProgress = 0;
  private titanFallCrystalFullFired = false;
  private titanFallCrystalFxTimer = 0;
  private titanFallCrystalGroup!: THREE.Group;
  private titanFallCrystalOuterMat!: THREE.MeshPhysicalMaterial;
  private titanFallCrystalInnerMat!: THREE.MeshPhysicalMaterial;
  private titanFallCrystalShards: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; outDir: THREE.Vector3 }> = [];
  private crystalAnimState: {
    basePlates: { mesh: THREE.Mesh; delay: number; maxScale: number; maxY: number }[];
    groundSlabs: { mesh: THREE.Mesh; delay: number; maxScale: number; baseY: number; dist: number; angle: number }[];
    bridgeBeams: { mesh: THREE.Mesh; targetLen: number; baseY: number; delay: number; duration: number }[];
    curtainPillars: { mesh: THREE.Mesh; delay: number; targetH: number; worldPos: THREE.Vector3; collapseOrder: number }[];
    anchorHits: { pos: THREE.Vector3; triggerDelay: number; fired: boolean }[];
    meetEvents: { pos: THREE.Vector3; triggerDelay: number; fired: boolean }[];
    wallHitPos: THREE.Vector3 | null;
    wallHitFired: boolean;
    dustBurstFinalFired: boolean;
  } = {
    basePlates: [],
    groundSlabs: [],
    bridgeBeams: [],
    curtainPillars: [],
    anchorHits: [],
    meetEvents: [],
    wallHitPos: null,
    wallHitFired: false,
    dustBurstFinalFired: false,
  };
  private biteBloodFired = false;
  private strikeFired = false;
  private formingSoundFired = false;
  private roarFired = false;
  private exitEmergeFired = false;
  private titanFootprints: {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
    life: number;
  }[] = [];
  private footprintCursor = 0;
  private footprintGeo!: THREE.BoxGeometry;
  private readonly dayBgColor = new THREE.Color('#b8ccd9');
  private readonly dayFogColor = new THREE.Color('#cfd7dc');
  private readonly stormColor = new THREE.Color('#05060a');
  private readonly skyBlendColor = new THREE.Color();
  private readonly shifterFlashColor = new THREE.Color('#ffd166');
  private readonly _biteHandPos = new THREE.Vector3();
  private readonly _arcStart = new THREE.Vector3();
  private readonly _arcEnd = new THREE.Vector3();
  private readonly _titanFootPos = new THREE.Vector3();
  private readonly _titanMouthPos = new THREE.Vector3();
  private readonly _titanNapePos = new THREE.Vector3();
  private readonly _titanChestPos = new THREE.Vector3();
  private readonly _titanHeadPos = new THREE.Vector3();
  private readonly _titanHandLPos = new THREE.Vector3();
  private readonly _titanHandRPos = new THREE.Vector3();
  private readonly _titanFootLPos = new THREE.Vector3();
  private readonly _titanFootRPos = new THREE.Vector3();
  private readonly _steamEmitPos = new THREE.Vector3();
  private readonly _cheekPos = new THREE.Vector3();

  // Body Damage, Dismemberment & Bleeding State
  private hp = 100;
  private dead = false;
  private deathCause = '';
  private deathFallProgress = 0;
  private lowerTorsoFatalCrawl = false;
  private lowerTorsoCrawlTimer = 0;
  private legsToppleAngle = 0;
  private legsToppleVel = 0;
  private legsToppleDelay = 0;
  private legsToppleDirX = 0;
  private legsToppleDirZ = 1;
  private legsToppleTarget = 0;
  private bloodDripTimer = 0;
  private bloodPoolCooldown = 0;
  private bodyParts: BodyPartsMap = this.createInitialBodyParts();

  private bloodDropGeo!: THREE.BoxGeometry;
  private bloodPoolGeo!: THREE.CircleGeometry;
  private debrisGeo!: THREE.BoxGeometry;
  private bloodDropMat!: THREE.MeshBasicMaterial;
  private bloodPoolMat!: THREE.MeshBasicMaterial;
  private debrisDarkMat!: THREE.MeshLambertMaterial;
  private debrisBrightMat!: THREE.MeshLambertMaterial;
  private bloodDrops: BloodDrop[] = [];
  private bloodPools: THREE.Mesh[] = [];
  private bloodPoolCursor = 0;
  private limbDebris: LimbDebris[] = [];

  private smokeSprites: SoftPuff[] = [];
  private titanSteamSprites: SoftPuff[] = [];
  private dustSprites: SoftPuff[] = [];
  private sparkSprites: SoftPuff[] = [];
  private blueSparkSprites: SoftPuff[] = [];
  private blackSmokeSprites: SoftPuff[] = [];
  private fireSprites: SoftPuff[] = [];
  private cyanFlameSprites: SoftPuff[] = [];
  private waves: ShockwaveRing[] = [];
  private activeSpears: ActiveSpear[] = [];
  private ejectedBlades: EjectedBlade[] = [];
  private spearTubeGeo!: THREE.CylinderGeometry;
  private spearRingGeo!: THREE.CylinderGeometry;
  private spearTipGeo!: THREE.ConeGeometry;
  private spearBellGeo!: THREE.CylinderGeometry;
  private spearFlameGeo!: THREE.CylinderGeometry;
  private spearTubeMat!: THREE.MeshStandardMaterial;
  private spearTipMat!: THREE.MeshStandardMaterial;
  private spearBandMat!: THREE.MeshStandardMaterial;
  private cyanFlameMat!: THREE.ShaderMaterial;
  private greenFlameMat!: THREE.ShaderMaterial;
  private ejectedBladeGeo!: THREE.BoxGeometry;
  private ejectedBladeMat!: THREE.MeshStandardMaterial;
  private blastLight!: THREE.PointLight;
  private blastLightIntensity = 0;
  private flashSphere!: THREE.Mesh;
  private flashSphereMat!: THREE.ShaderMaterial;
  private flashSphereAge = 0;
  private flashSphereActive = false;
  private chargeCoreSprite!: THREE.Sprite;
  private chargeCoreMat!: THREE.SpriteMaterial;
  private chargeRingA!: THREE.Mesh;
  private chargeRingB!: THREE.Mesh;
  private chargeRingMat!: THREE.MeshBasicMaterial;
  private smokeTimer = 0;
  private slideFxTimer = 0;
  private footstepTimer = 0;

  private fxGeos: THREE.BufferGeometry[] = [];
  private fxMats: THREE.Material[] = [];

  constructor(container: HTMLElement, onHud: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHud = onHud;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = false;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.textures = createProceduralTextures(this.renderer);
    this.smokeTex = createSoftSmokeTexture();
    this.sparkTex = createSoftSparkTexture();
    this.electricSparkTex = createElectricSparkTexture();
    this.realFireTex = createRealFireTexture();
    this.realSmokeTex = createRealSmokeTexture();
    this.blueFlameTex = createBlueFlameTexture();

    this.scene.background = this.textures.skyEquirect;
    this.scene.fog = new THREE.FogExp2('#cfd7dc', 0.0011);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMapTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMapTexture;
    pmrem.dispose();

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(this.tuning.fov, aspect, 0.2, this.tuning.drawDistance);

    this.hemiLight = new THREE.HemisphereLight('#d4e4f5', '#87917e', 1.15);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight('#fff6df', 1.6);
    this.sunLight.position.set(70, 120, 65);
    this.sunLight.castShadow = false;
    this.scene.add(this.sunLight);

    this.world = buildWorld(this.textures);
    this.scene.add(this.world.group);

    this.scout = createScoutRig(this.textures);
    this.scout.root.position.copy(this.pos);
    this.scene.add(this.scout.root);

    this.attackTitan = createTitanRig();
    this.attackTitan.root.visible = false;
    this.scene.add(this.attackTitan.root);

    this.femaleTitan = createFemaleTitanRig();
    this.femaleTitan.root.visible = false;
    this.scene.add(this.femaleTitan.root);

    this.armoredTitan = createArmoredTitanRig();
    this.armoredTitan.root.visible = false;
    this.scene.add(this.armoredTitan.root);

    // Load any custom sculpted Titan designs previously exported from the Titan Builder Studio
    this.customTitanDesigns = loadAllCustomTitanDesigns();
    if (this.customTitanDesigns.attack) attachCustomDesignToRig(this.attackTitan, this.customTitanDesigns.attack);
    if (this.customTitanDesigns.female) attachCustomDesignToRig(this.femaleTitan, this.customTitanDesigns.female);
    if (this.customTitanDesigns.armored) attachCustomDesignToRig(this.armoredTitan, this.customTitanDesigns.armored);

    this.titan = this.attackTitan;

    this.targetScout = createScoutRig(this.textures);
    this.targetScout.root.visible = false;
    this.targetScout.root.position.copy(this.targetPos);
    this.scene.add(this.targetScout.root);

    this.grabberTitan = createTitanRig();
    this.grabberTitan.root.visible = false;
    this.scene.add(this.grabberTitan.root);

    this.grabberArmoredTitan = createArmoredTitanRig();
    this.grabberArmoredTitan.root.visible = false;
    this.scene.add(this.grabberArmoredTitan.root);

    this.frozenTitan = createTitanRig();
    this.frozenTitan.root.visible = false;
    this.scene.add(this.frozenTitan.root);

    this.frozenFemaleTitan = createFemaleTitanRig();
    this.frozenFemaleTitan.root.visible = false;
    this.scene.add(this.frozenFemaleTitan.root);

    this.sparringTitan = createTitanRig();
    this.sparringTitan.root.visible = false;
    this.sparringArmoredTitan = createArmoredTitanRig();
    this.sparringArmoredTitan.root.visible = false;
    this.scene.add(this.sparringArmoredTitan.root);

    // Breakable masonry wall for Armored Titan Z-charge testing (visible in Armored mode!)
    this.armoredWallGroup = new THREE.Group();
    const wStoneMat = new THREE.MeshStandardMaterial({ color: '#b7ac9a', roughness: 0.9, metalness: 0.04 });
    const wDarkMat = new THREE.MeshStandardMaterial({ color: '#8f8472', roughness: 0.92, metalness: 0.04 });
    for (let row = 0; row < 5; row++) {
      for (let col = -3; col <= 3; col++) {
        const b = new THREE.Mesh(
          new THREE.BoxGeometry(6.9, 8.6, 6.2),
          (row + col) % 2 === 0 ? wStoneMat : wDarkMat
        );
        b.position.set(col * 7.0, 4.3 + row * 8.7, 0);
        b.castShadow = true;
        b.receiveShadow = true;
        this.armoredWallGroup.add(b);
      }
    }
    this.armoredWallGroup.visible = false;
    this.scene.add(this.armoredWallGroup);
    this.sparringIceMaskMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.32,
      roughness: 0.08,
      metalness: 0.12,
      transmission: 0.65,
      transparent: true,
      opacity: 0.86,
      thickness: 0.8,
      ior: 1.52,
      flatShading: true,
    });
    const iceMaskGeo = new THREE.DodecahedronGeometry(1.42, 0);
    iceMaskGeo.scale(1.06, 1.18, 0.72);
    this.sparringIceMask = new THREE.Mesh(iceMaskGeo, this.sparringIceMaskMat);
    this.sparringIceMask.position.set(0, 0.15, -0.78);
    this.sparringIceMask.visible = false;
    this.sparringTitan.headSocket.add(this.sparringIceMask);
    this.scene.add(this.sparringTitan.root);

    this.crystalEnvGroup = new THREE.Group();
    this.crystalEnvGroup.visible = false;
    this.scene.add(this.crystalEnvGroup);

    this.buildTitanFallCrystalCocoon();

    this.lightning = new TitanLightningSystem(64);
    this.scene.add(this.lightning.group);

    this.raycaster.layers.set(1);

    this.leftHook = this.createHookVisual();
    this.rightHook = this.createHookVisual();

    // True tapered inner jet ribbons (paired with rich billowing smoke particles!)
    this.centerTrail = new RibbonTrail({
      maxPoints: 26,
      width: 0.36,
      maxAge: 0.28,
      color: '#ffffff',
      opacity: 0.54,
    });
    this.leftDrumTrail = new RibbonTrail({
      maxPoints: 22,
      width: 0.22,
      maxAge: 0.26,
      color: '#f1f5f9',
      opacity: 0.46,
    });
    this.rightDrumTrail = new RibbonTrail({
      maxPoints: 22,
      width: 0.22,
      maxAge: 0.26,
      color: '#f1f5f9',
      opacity: 0.46,
    });
    this.leftSlideTrail = new RibbonTrail({
      maxPoints: 18,
      width: 0.32,
      maxAge: 0.34,
      color: '#e6dcc2',
      opacity: 0.55,
    });
    this.rightSlideTrail = new RibbonTrail({
      maxPoints: 18,
      width: 0.32,
      maxAge: 0.34,
      color: '#e6dcc2',
      opacity: 0.55,
    });
    // Thin, delicate FreeFall wind ribbons on both hands & both feet
    this.ffLeftHandTrail = new RibbonTrail({
      maxPoints: 16,
      width: 0.12,
      maxAge: 0.24,
      color: '#f4f8fc',
      opacity: 0.38,
    });
    this.ffRightHandTrail = new RibbonTrail({
      maxPoints: 16,
      width: 0.12,
      maxAge: 0.24,
      color: '#f4f8fc',
      opacity: 0.38,
    });
    this.ffLeftFootTrail = new RibbonTrail({
      maxPoints: 16,
      width: 0.12,
      maxAge: 0.24,
      color: '#f4f8fc',
      opacity: 0.38,
    });
    this.ffRightFootTrail = new RibbonTrail({
      maxPoints: 16,
      width: 0.12,
      maxAge: 0.24,
      color: '#f4f8fc',
      opacity: 0.38,
    });
    // Non-camera-facing true 3D slash ribbons spanning EXACT blade base -> current tip!
    this.leftBladeTrail = new BladeArcTrail({
      maxPoints: 40,
      maxAge: 0.22,
      baseColor: '#38bdf8',
      tipColor: '#e0f2fe',
      opacity: 0.85,
    });
    this.rightBladeTrail = new BladeArcTrail({
      maxPoints: 40,
      maxAge: 0.22,
      baseColor: '#38bdf8',
      tipColor: '#e0f2fe',
      opacity: 0.85,
    });
    this.titanKickTrail = new BladeArcTrail({
      maxPoints: 42,
      maxAge: 0.28,
      baseColor: '#f1f5f9',
      tipColor: '#fda4af',
      opacity: 0.88,
    });
    this.scene.add(
      this.centerTrail.mesh,
      this.leftDrumTrail.mesh,
      this.rightDrumTrail.mesh,
      this.leftSlideTrail.mesh,
      this.rightSlideTrail.mesh,
      this.ffLeftHandTrail.mesh,
      this.ffRightHandTrail.mesh,
      this.ffLeftFootTrail.mesh,
      this.ffRightFootTrail.mesh,
      this.leftBladeTrail.mesh,
      this.rightBladeTrail.mesh,
      this.titanKickTrail.mesh
    );

    this.bladeMaxDurability = this.rollBladeDurability();
    this.leftBladeDurability = this.bladeMaxDurability;
    this.rightBladeDurability = this.bladeMaxDurability;

    this.initSpritePools();
    this.initShockwavePool();
    this.initSpearAssets();
    this.initDamageFxAssets();
    this.applyGraphicsSettings();
    this.prewarmShaders();
    this.bindEvents();
    this.lastTs = performance.now();
    this.pushHud();
    this.scheduleNext();
  }

  public isRunningSoftwareGl(): boolean {
    return this.isSoftwareGl;
  }

  private createHookVisual(): HookState {
    const cableGeo = new THREE.CylinderGeometry(0.036, 0.036, 1, 5, 1, true);
    cableGeo.translate(0, 0.5, 0);
    cableGeo.rotateX(Math.PI / 2);
    this.fxGeos.push(cableGeo);

    const cableMat = new THREE.MeshBasicMaterial({ color: '#111317' });
    this.fxMats.push(cableMat);

    const mesh = new THREE.Mesh(cableGeo, cableMat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    this.scene.add(mesh);

    // Multi-prong dark gunmetal harpoon grapple claw
    const claw = new THREE.Group();
    const clawMat = new THREE.MeshStandardMaterial({
      color: '#2c3238',
      roughness: 0.35,
      metalness: 0.85,
    });
    this.fxMats.push(clawMat);

    const shaftGeo = new THREE.CylinderGeometry(0.045, 0.075, 0.72, 6);
    shaftGeo.rotateX(Math.PI / 2);
    this.fxGeos.push(shaftGeo);
    const shaft = new THREE.Mesh(shaftGeo, clawMat);
    shaft.position.z = -0.18;
    claw.add(shaft);

    const tipGeo = new THREE.ConeGeometry(0.09, 0.32, 4);
    tipGeo.rotateX(-Math.PI / 2);
    this.fxGeos.push(tipGeo);
    const tip = new THREE.Mesh(tipGeo, clawMat);
    tip.position.z = 0.24;
    claw.add(tip);

    const prongGeo = new THREE.ConeGeometry(0.055, 0.44, 4);
    this.fxGeos.push(prongGeo);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const prong = new THREE.Mesh(prongGeo, clawMat);
      prong.position.set(Math.cos(ang) * 0.14, Math.sin(ang) * 0.14, -0.06);
      prong.lookAt(Math.cos(ang) * 0.45, Math.sin(ang) * 0.45, -0.58);
      claw.add(prong);
    }

    claw.visible = false;
    this.scene.add(claw);

    return {
      active: false,
      latched: false,
      anchor: new THREE.Vector3(),
      normal: new THREE.Vector3(0, 1, 0),
      isGround: false,
      collider: null,
      targetObject: null,
      targetLocalPos: new THREE.Vector3(),
      targetLocalNormal: new THREE.Vector3(0, 1, 0),
      mindlessTitanId: null,
      ropeLength: 0,
      extendProgress: 0,
      travelSpeed: 8,
      mesh,
      claw,
    };
  }

  private initSpritePools() {
    for (let i = 0; i < 180; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: '#f8fafc',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.fxMats.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.smokeSprites.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.65,
        scale0: 0.7,
        scale1: 4.2,
        startOpacity: 0.75,
        rot: 0,
        rotVel: 0,
        sprite,
        mat,
      });
    }

    // Dedicated massive towering Titan steam pool (dense billowing clouds rising high into the sky!)
    for (let i = 0; i < 360; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: '#f8fafc',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.fxMats.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 4;
      this.scene.add(sprite);
      this.titanSteamSprites.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 3.2,
        scale0: 2.5,
        scale1: 14.0,
        startOpacity: 0.72,
        rot: 0,
        rotVel: 0,
        sprite,
        mat,
      });
    }

    for (let i = 0; i < 36; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: '#cfc2a6',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.fxMats.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.dustSprites.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.52,
        scale0: 0.65,
        scale1: 3.1,
        startOpacity: 0.6,
        rot: 0,
        rotVel: 0,
        sprite,
        mat,
      });
    }

    for (let i = 0; i < 32; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.sparkTex,
        color: '#ffedd5',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.fxMats.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.sparkSprites.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.24,
        scale0: 0.45,
        scale1: 0.08,
        startOpacity: 0.95,
        rot: 0,
        rotVel: 0,
        sprite,
        mat,
      });
    }

    // Razor-sharp electric blue-white star spark pool (Thunder Spear charge & ignition showers!)
    for (let i = 0; i < 96; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.electricSparkTex,
        color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#7dd3fc' : '#34d399',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.fxMats.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 6;
      this.scene.add(sprite);
      this.blueSparkSprites.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.34,
        scale0: 0.52,
        scale1: 0.06,
        startOpacity: 1.0,
        rot: 0,
        rotVel: 0,
        sprite,
        mat,
      });
    }

    // Thick volumetric billowing black/charcoal smoke pool (Thunder Spear trail & RPG mushroom plume!)
    for (let i = 0; i < 120; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.realSmokeTex,
        color: i % 4 === 0 ? '#5c6068' : i % 2 === 0 ? '#2b2f38' : '#14171c',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.fxMats.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.blackSmokeSprites.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 1.6,
        scale0: 0.8,
        scale1: 6.4,
        startOpacity: 0.88,
        rot: 0,
        rotVel: 0,
        sprite,
        mat,
      });
    }

    // Realistic turbulent RPG fireball pool (blinding white-yellow core -> orange -> red tongues!)
    for (let i = 0; i < 72; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.realFireTex,
        color: i % 3 === 0 ? '#fff7e6' : '#ffffff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.fxMats.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.fireSprites.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.65,
        scale0: 1.4,
        scale1: 8.6,
        startOpacity: 0.98,
        rot: 0,
        rotVel: 0,
        sprite,
        mat,
      });
    }

    // Intense blue-cyan-emerald Thunder Spear plasma ignition flame pool!
    for (let i = 0; i < 84; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.blueFlameTex,
        color: i % 3 === 0 ? '#e0f2fe' : '#ffffff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.fxMats.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.cyanFlameSprites.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.28,
        scale0: 0.75,
        scale1: 2.6,
        startOpacity: 0.98,
        rot: 0,
        rotVel: 0,
        sprite,
        mat,
      });
    }
  }

  private initSpearAssets() {
    this.spearTubeGeo = new THREE.CylinderGeometry(0.048, 0.048, 2.7, 8);
    this.spearTubeGeo.rotateX(Math.PI / 2); // Aligned along +Z
    this.spearRingGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.06, 8);
    this.spearRingGeo.rotateX(Math.PI / 2);
    this.spearTipGeo = new THREE.ConeGeometry(0.054, 0.34, 8);
    this.spearTipGeo.rotateX(Math.PI / 2); // Tip points +Z (forward!)
    this.spearBellGeo = new THREE.CylinderGeometry(0.072, 0.05, 0.22, 8);
    this.spearBellGeo.rotateX(Math.PI / 2);
    // Open-ended tapered frustum with 8 axial segments so GLSL vertex flame ripples organically!
    // +Y (uv.y=1, nozzle) rotates to +Z, -Y (uv.y=0, tail tip) rotates to -Z!
    this.spearFlameGeo = new THREE.CylinderGeometry(0.2, 0.025, 2.1, 10, 8, true);
    this.spearFlameGeo.rotateX(Math.PI / 2);
    this.spearFlameGeo.translate(0, 0, -1.05);
    this.ejectedBladeGeo = new THREE.BoxGeometry(0.032, 0.14, 1.85);

    this.fxGeos.push(
      this.spearTubeGeo,
      this.spearRingGeo,
      this.spearTipGeo,
      this.spearBellGeo,
      this.spearFlameGeo,
      this.ejectedBladeGeo
    );

    this.spearTubeMat = new THREE.MeshStandardMaterial({
      color: '#9aa7b4',
      roughness: 0.3,
      metalness: 0.85,
    });
    this.spearTipMat = new THREE.MeshStandardMaterial({
      color: '#6b7785',
      roughness: 0.32,
      metalness: 0.88,
    });
    this.spearBandMat = new THREE.MeshStandardMaterial({
      color: '#2d333b',
      roughness: 0.46,
      metalness: 0.72,
    });
    // Custom animated GLSL plasma flame shaders with scrolling turbulence & Mach shock diamonds!
    this.cyanFlameMat = createFlamePlumeMaterial('outer');
    this.greenFlameMat = createFlamePlumeMaterial('inner');
    this.ejectedBladeMat = new THREE.MeshStandardMaterial({
      color: '#d4dbe4',
      roughness: 0.22,
      metalness: 0.9,
    });

    this.fxMats.push(
      this.spearTubeMat,
      this.spearTipMat,
      this.spearBandMat,
      this.cyanFlameMat,
      this.greenFlameMat,
      this.ejectedBladeMat
    );

    // One reusable dynamic flash PointLight for real fire/plasma illumination on towers & ground!
    this.blastLight = new THREE.PointLight('#ff9d2e', 0, 130, 1.35);
    this.scene.add(this.blastLight);

    // One reusable custom Fresnel incandescent shockwave dome for RPG detonations!
    const flashGeo = new THREE.SphereGeometry(1, 18, 12);
    this.fxGeos.push(flashGeo);
    this.flashSphereMat = createShockDomeMaterial();
    this.fxMats.push(this.flashSphereMat);
    this.flashSphere = new THREE.Mesh(flashGeo, this.flashSphereMat);
    this.flashSphere.visible = false;
    this.flashSphere.renderOrder = 6;
    this.scene.add(this.flashSphere);

    // Reusable plasma core star flare & twin spinning energy rings during the 0.5s charge!
    this.chargeCoreMat = new THREE.SpriteMaterial({
      map: this.blueFlameTex,
      color: '#e0f2fe',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.fxMats.push(this.chargeCoreMat);
    this.chargeCoreSprite = new THREE.Sprite(this.chargeCoreMat);
    this.chargeCoreSprite.visible = false;
    this.chargeCoreSprite.renderOrder = 7;
    this.scene.add(this.chargeCoreSprite);

    const chargeRingGeo = new THREE.TorusGeometry(0.55, 0.014, 6, 28);
    this.fxGeos.push(chargeRingGeo);
    this.chargeRingMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fxMats.push(this.chargeRingMat);
    this.chargeRingA = new THREE.Mesh(chargeRingGeo, this.chargeRingMat);
    this.chargeRingB = new THREE.Mesh(chargeRingGeo, this.chargeRingMat);
    this.chargeRingA.visible = false;
    this.chargeRingB.visible = false;
    this.chargeRingA.renderOrder = 6;
    this.chargeRingB.renderOrder = 6;
    this.scene.add(this.chargeRingA, this.chargeRingB);
  }

  private initShockwavePool() {
    const ringGeo = new THREE.PlaneGeometry(2.0, 2.0);
    this.fxGeos.push(ringGeo);
    for (let i = 0; i < 36; i++) {
      const mat = createShockRingMaterial();
      this.fxMats.push(mat);
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 5;
      this.scene.add(mesh);
      this.waves.push({
        active: false,
        age: 0,
        life: 0.34,
        scale0: 0.6,
        scale1: 6.0,
        billboard: false,
        mesh,
        mat,
      });
    }
  }

  private spawnShockwave(
    pos: THREE.Vector3,
    dir: THREE.Vector3,
    scale0: number,
    scale1: number,
    life = 0.34,
    colorHex = '#e6f4ff',
    billboard = false
  ) {
    for (let i = 0; i < this.waves.length; i++) {
      const w = this.waves[i];
      if (!w.active) {
        w.active = true;
        w.age = 0;
        w.life = life;
        w.scale0 = scale0;
        w.scale1 = scale1;
        w.billboard = billboard;
        w.mesh.position.copy(pos);
        if (billboard) {
          w.mesh.quaternion.copy(this.camera.quaternion);
        } else {
          _v2.copy(pos).add(dir);
          w.mesh.lookAt(_v2);
        }
        w.mesh.scale.setScalar(scale0);
        w.mat.uniforms.uColor.value.set(colorHex);
        w.mat.uniforms.uProgress.value = 0.0;
        w.mat.uniforms.uOpacity.value = 0.68;
        w.mesh.visible = true;
        return;
      }
    }
  }

  // ── Public API ──
  public start() {
    this.started = true;
    this.lockEnabled = true;
    this.audio.unlock();
    this.applyPointerLock();
    this.pushHud();
  }

  public setStudioPaused(paused: boolean) {
    this.studioPaused = paused;
    if (paused) {
      this.audio.silenceAll();
      this.exitPointerLock();
    } else {
      reloadCustomAnimationsCache();
      this.lastTs = performance.now();
    }
  }

  private onCustomAnimsUpdated = () => {
    reloadCustomAnimationsCache();
  };

  private onStorageChanged = (e: StorageEvent) => {
    if (!e.key || e.key === 'aot_custom_animations_v2') {
      reloadCustomAnimationsCache();
    }
  };

  private applyTitanCustomClip(actionId: string, _timeSec: number, useProgress = false, progress = 0, updateWorld = false): boolean {
    if (!this.titan.animJoints) return false;
    const clip = getCustomAnimationOverride(this.titanType, actionId);
    if (!clip) return false;
    const opts = useProgress
      ? { explicitTime: THREE.MathUtils.clamp(progress, 0, 1) * clip.duration, fadeDuration: 0.14 }
      : { fadeDuration: 0.24 };
    applyClipPoseToRigSmooth(
      clip,
      this.lastAnimDt,
      this.titanType,
      this.titan.animJoints as Record<string, THREE.Object3D | undefined>,
      opts
    );
    if (updateWorld) {
      this.titan.root.updateMatrixWorld(true);
    }
    return true;
  }

  public applyCustomTitanDesign(design: CustomTitanDesign) {
    this.customTitanDesigns[design.targetType] = design;
    const targetRig =
      design.targetType === 'female'
        ? this.femaleTitan
        : design.targetType === 'armored'
          ? this.armoredTitan
          : this.attackTitan;
    attachCustomDesignToRig(targetRig, design);
  }

  public clearCustomTitanDesign(type: TitanType) {
    delete this.customTitanDesigns[type];
    const targetRig =
      type === 'female'
        ? this.femaleTitan
        : type === 'armored'
          ? this.armoredTitan
          : this.attackTitan;
    detachCustomDesignFromRig(targetRig);
  }

  private syncCustomTitanOverlays() {
    const activeDesign = this.customTitanDesigns[this.titanType] ?? null;
    if (activeDesign) {
      const useCarcass =
        this.carcassActive && (this.titanPhase === 'cooldown' || this.titanPhase === 'human');
      let stMap: Partial<Record<TitanPartKey, PartState>> | undefined;
      if (useCarcass || this.titanPhase === 'kneeling' || this.titanPhase === 'emerging') {
        stMap = this.carcassPartStates;
        if (this.carcassHoldMode && this.carcassArmSnapped && this.carcassHoldSide !== 'none') {
          stMap = { ...this.carcassPartStates };
          if (this.carcassHoldSide === 'left') {
            stMap.leftLowerArm = 'severed';
            stMap.leftHand = 'severed';
          } else {
            stMap.rightLowerArm = 'severed';
            stMap.rightHand = 'severed';
          }
        }
      } else {
        stMap = {};
        const keys = Object.keys(this.titanParts) as TitanPartKey[];
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          stMap[k] = this.titanParts[k].state;
        }
      }
      syncCustomDesignOnRig(
        this.titan,
        activeDesign,
        stMap,
        useCarcass || this.titanPhase === 'explodeExit' ? this.titanCarcassExploded : false
      );
      applyBodyEditsToRig(this.titan, activeDesign);
    } else {
      resetBodyEditsOnRig(this.titan);
    }
    for (let i = 0; i < this.archivedCarcasses.length; i++) {
      const c = this.archivedCarcasses[i];
      const d = this.customTitanDesigns[c.titanType] ?? null;
      if (!d) continue;
      let st = c.partStates;
      if (c.holdMode && c.armSnapped && c.holdSide !== 'none') {
        st = { ...c.partStates };
        if (c.holdSide === 'left') {
          st.leftLowerArm = 'severed';
          st.leftHand = 'severed';
        } else {
          st.rightLowerArm = 'severed';
          st.rightHand = 'severed';
        }
      }
      syncCustomDesignOnRig(c.rig, d, st, c.exploded);
    }
  }

  public toggleLock() {
    this.lockEnabled = !this.lockEnabled;
    if (this.lockEnabled) {
      this.mouseScreenX = 0.5;
      this.mouseScreenY = 0.5;
      this.applyPointerLock();
    } else {
      this.exitPointerLock();
    }
    this.pushHud();
  }

  private applyPointerLock() {
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock && document.pointerLockElement !== el) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      // Ignore
    }
  }

  private exitPointerLock() {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore
    }
  }

  private applyGraphicsSettings(prevPreset?: OdmTuning['graphicsPreset']) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxAllowedScale = this.isSoftwareGl ? 1.0 : 1.5;
    const scale = THREE.MathUtils.clamp(this.tuning.resolutionScale, 0.5, maxAllowedScale);
    const targetPr = this.isSoftwareGl ? Math.min(1, scale) : Math.min(dpr, scale);
    this.renderer.setPixelRatio(Math.max(0.5, targetPr));
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h, false);

    const drawDist = THREE.MathUtils.clamp(this.tuning.drawDistance, 260, 2600);
    if (Math.abs(this.camera.far - drawDist) > 1) {
      this.camera.far = drawDist;
      this.camera.updateProjectionMatrix();
    }
    // Keep horizon fog blending cleanly with draw distance
    const distNorm = (drawDist - 260) / (2600 - 260);
    this.baseFogDensity = THREE.MathUtils.lerp(0.0029, 0.00095, Math.sqrt(Math.max(0, distNorm)));
    if (this.scene.fog instanceof THREE.FogExp2 && this.titanSkyDark <= 0.005) {
      this.scene.fog.density = this.baseFogDensity;
    }

    const wantEnv = this.tuning.envReflections && Boolean(this.envMapTexture);
    this.scene.environment = wantEnv ? this.envMapTexture : null;

    if (prevPreset !== this.tuning.graphicsPreset) {
      const pCfg = GRAPHICS_PRESET_CONFIGS[this.tuning.graphicsPreset];
      if (pCfg) this.textures.setAnisotropy(pCfg.anisotropy);
    }
  }

  public setTuning(next: Partial<OdmTuning>) {
    const prevPreset = this.tuning.graphicsPreset;
    const prevFov = this.tuning.fov;
    this.tuning = { ...this.tuning, ...next };
    this.audio.setEnabled(this.tuning.soundEnabled);
    this.audio.setVolume(this.tuning.masterVolume);
    this.applyGraphicsSettings(prevPreset);
    if (Math.abs(this.tuning.fov - prevFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.clamp(this.tuning.fov, 55, 90);
      this.camera.updateProjectionMatrix();
    }
    this.hudDirty = true;
  }

  public prewarmShaders() {
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public unlockCursor() {
    this.exitPointerLock();
  }

  public fillHp() {
    if (this.dead) return;
    this.hp = 100;
    this.lowerTorsoCrawlTimer = 22;
    this.pushHud();
  }

  public refillAmmo() {
    if (this.dead) return;
    this.leftBagBlades = 6;
    this.rightBagBlades = 6;
    this.leftSpears = 4;
    this.rightSpears = 4;
    const freshDur = this.rollBladeDurability();
    this.bladeMaxDurability = freshDur;
    if (this.canUseLeftWeapon()) this.leftBladeDurability = freshDur;
    if (this.canUseRightWeapon()) this.rightBladeDurability = freshDur;
    this.reloadingBlades = false;
    this.audio.playResupply();
    this.pushHud();
  }

  public bandageAllWounds() {
    this.applyBandages(true);
  }

  public debugSeverPart(part: BodyPartKey) {
    if (this.dead) return;
    const dir = new THREE.Vector3(
      Math.sin(this.playerYaw) * 0.6 + (Math.random() - 0.5) * 0.4,
      0.35,
      Math.cos(this.playerYaw) * 0.6 + (Math.random() - 0.5) * 0.4
    ).normalize();
    this.severPart(part, dir, 0.72);
    this.pushHud();
  }

  private createInitialBodyParts(): BodyPartsMap {
    return createInitialBodyParts();
  }

  private isInTitanForm(): boolean {
    return (
      this.titanPhase === 'forming' ||
      this.titanPhase === 'roaring' ||
      this.titanPhase === 'titan' ||
      this.titanPhase === 'napePeek' ||
      this.titanPhase === 'kneeling' ||
      this.titanPhase === 'fallingExit' ||
      this.titanPhase === 'explodeExit'
    );
  }

  private isPlayerTransformProtected(): boolean {
    return (
      this.titanPhase === 'biting' ||
      this.titanPhase === 'charging' ||
      this.titanPhase === 'strike' ||
      this.titanPhase === 'forming' ||
      this.titanPhase === 'roaring'
    );
  }

  public toggleCameraView() {
    if (this.isInTitanForm()) {
      if (this.camViewMode === 'third') this.camViewMode = 'first';
      else if (this.camViewMode === 'first') {
        this.camViewMode = 'inside';
        this.insideOrbitYaw = 0;
        this.insideOrbitPitch = 0.04;
      } else this.camViewMode = 'third';
    } else {
      this.camViewMode = this.camViewMode === 'first' ? 'third' : 'first';
    }
    this.pushHud();
  }

  private getTitanMaxHp(): number {
    return this.titanType === 'armored' ? 15000 : this.titanType === 'female' ? 8000 : 10000;
  }

  public fillTitanHp() {
    this.titanHp = this.getTitanMaxHp();
    this.pushHud();
  }

  private createInitialTitanParts(): TitanPartsMap {
    return createInitialTitanParts();
  }

  private getTitanPartWorldPos(part: TitanPartKey, out: THREE.Vector3) {
    this.titan.root.updateMatrixWorld(true);
    this.titan.partSockets[part].getWorldPosition(out);
  }

  public debugDamageTitanPart(part: TitanPartKey) {
    if (
      this.titanPhase !== 'forming' &&
      this.titanPhase !== 'roaring' &&
      this.titanPhase !== 'titan' &&
      this.titanPhase !== 'napePeek'
    ) {
      return;
    }
    // Hardening (T) protects Hands & Lower Arms (and Feet/Lower Legs for Female Titan!) from blades
    const isFemaleHardLegProtected =
      this.titanType === 'female' &&
      (part === 'leftFoot' ||
        part === 'rightFoot' ||
        part === 'leftLowerLeg' ||
        part === 'rightLowerLeg');
    if (
      this.titanHardened &&
      (part === 'leftHand' ||
        part === 'rightHand' ||
        part === 'leftLowerArm' ||
        part === 'rightLowerArm' ||
        isFemaleHardLegProtected)
    ) {
      const pos = new THREE.Vector3();
      this.getTitanPartWorldPos(part, pos);
      for (let i = 0; i < 16; i++) {
        this.spawnSprite(this.blueSparkSprites, pos, _worldUp, 22, 10 + Math.random() * 14, 0.7, 0.1, 0.35, 1.0);
      }
      this.audio.playElectricCrackle(0.5);
      this.camShake = Math.max(this.camShake, 0.25);
      this.setHardeningMsg(
        this.titanType === 'female'
          ? 'الجزء متصلّب ومحصّن ضد السيوف! (اليدين والقدمين متصلّبتين)'
          : 'الجزء متصلّب ومحصّن ضد السيوف! اقطع الذراع العلوية فقط'
      );
      return;
    }
    const p = this.titanParts[part];
    if (p.state === 'severed' || p.state === 'regenerating') return;

    const markRegen = (k: TitanPartKey) => {
      this.titanParts[k].hp = 0;
      this.titanParts[k].state = 'regenerating';
      this.titanRegenTimers[k] = 0;
    };

    markRegen(part);
    if (part === 'leftUpperArm') {
      markRegen('leftLowerArm');
      markRegen('leftHand');
    } else if (part === 'leftLowerArm') {
      markRegen('leftHand');
    } else if (part === 'rightUpperArm') {
      markRegen('rightLowerArm');
      markRegen('rightHand');
    } else if (part === 'rightLowerArm') {
      markRegen('rightHand');
    } else if (part === 'leftUpperLeg') {
      markRegen('leftLowerLeg');
      markRegen('leftFoot');
    } else if (part === 'leftLowerLeg') {
      markRegen('leftFoot');
    } else if (part === 'rightUpperLeg') {
      markRegen('rightLowerLeg');
      markRegen('rightFoot');
    } else if (part === 'rightLowerLeg') {
      markRegen('rightFoot');
    } else if (part === 'lowerTorso') {
      const lowerDeps: TitanPartKey[] = [
        'leftUpperLeg',
        'leftLowerLeg',
        'leftFoot',
        'rightUpperLeg',
        'rightLowerLeg',
        'rightFoot',
      ];
      for (const dk of lowerDeps) {
        markRegen(dk);
      }
    }

    // Armored Titan: losing a lower leg (or upper leg / lower torso) shatters lower-leg armor immediately!
    if (
      this.titanType === 'armored' &&
      (part === 'leftLowerLeg' ||
        part === 'rightLowerLeg' ||
        part === 'leftUpperLeg' ||
        part === 'rightUpperLeg' ||
        part === 'lowerTorso')
    ) {
      this.armoredLegArmorBroken = true;
      this.armoredLegArmorRegen = 0;
      const armorPos = new THREE.Vector3();
      this.getTitanPartWorldPos(part, armorPos);
      this.spawnArmorShardBurst(armorPos, 18, 16.0);
      this.audio.playArmorShatter(1.3);
      this.setHardeningMsg('تحطّم درع الساقين فوراً مع فقدان الساق — سيُعاد بناؤه بعد العضلات!');
    }

    // All damage hits the Titan, NEVER the protected human player inside!
    const hpLoss =
      part === 'head' || part === 'upperTorso'
        ? 2500
        : part === 'lowerTorso'
          ? 2200
          : part === 'leftHand' || part === 'rightHand' || part === 'leftFoot' || part === 'rightFoot'
            ? 800
            : 1400;
    this.titanHp = Math.max(0, this.titanHp - hpLoss);

    const pos = new THREE.Vector3();
    this.getTitanPartWorldPos(part, pos);
    this.spawnTitanDebrisBurst(pos, part === 'lowerTorso' ? 22 : 11, 1.3);
    this.audio.playTitanFootstep(0.92);
    this.camShake = Math.max(this.camShake, 0.42);
    this.pushHud();
  }

  public debugHealAllTitanParts() {
    this.titanParts = this.createInitialTitanParts();
    this.titanRegenTimers = {};
    this.titanHp = this.getTitanMaxHp();
    this.armoredLegArmorBroken = false;
    this.armoredLegArmorRegen = 0;
    this.titanTripTimer = 0;
    this.titanTripBuild = 0;
    this.titanWasCrawling = false;
    this.titanStandUpTimer = 0;
    this.titanFaceDamaged = false;
    this.titanEyeHealTimer = 0;
    this.pushHud();
  }

  private getTitanPartRegenDuration(): number {
    return this.titanType === 'armored' ? this.ARMORED_PART_REGEN_DURATION : this.TITAN_REGEN_DURATION;
  }

  private isTitanPartWaitingForParent(part: TitanPartKey): boolean {
    return isTitanPartWaitingForParent(
      this.titanParts,
      this.titanRegenTimers,
      this.getTitanPartRegenDuration(),
      part
    );
  }

  public debugTeleportToSky() {
    if (this.leftHook.active) this.releaseHook(this.leftHook, false);
    if (this.rightHook.active) this.releaseHook(this.rightHook, false);
    this.pos.y = 660;
    this.vel.set(0, -4, 0);
    this.grounded = false;
    this.momentumSlideActive = false;
    this.titanPeakY = 660;
    this.titanFreeFalling = false;
    this.titanFreeFallDive = 0;
    this.titanAirFrozen = false;
    this.titanPendingLandRoar = false;
    this.pushHud();
  }

  public debugDropTitanFromSky() {
    if (this.titanPhase !== 'titan') return;
    this.debugTeleportToSky();
  }

  private spawnTitanDebrisBurst(origin: THREE.Vector3, count: number, scaleMult = 1.0) {
    const colors = ['#7f1d1d', '#b91c1c', '#d8b490', '#e8dfd0'];
    for (let i = 0; i < count; i++) {
      const s = (0.45 + Math.random() * 0.85) * scaleMult;
      const geo = new THREE.BoxGeometry(s, s * (0.7 + Math.random() * 0.6), s);
      const mat = new THREE.MeshStandardMaterial({
        color: colors[Math.floor(Math.random() * colors.length)],
        roughness: 0.72,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const pos = origin.clone();
      pos.x += (Math.random() - 0.5) * 3.0 * scaleMult;
      pos.y += Math.max(0.2, (Math.random() - 0.5) * 2.4 * scaleMult);
      pos.z += (Math.random() - 0.5) * 3.0 * scaleMult;
      mesh.position.copy(pos);
      this.scene.add(mesh);

      this.limbDebris.push({
        mesh,
        pos,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 28 * scaleMult,
          6 + Math.random() * 18 * scaleMult,
          (Math.random() - 0.5) * 28 * scaleMult
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10
        ),
        age: 0,
        life: 4.5 + Math.random() * 2.5,
      });
    }
    for (let i = 0; i < Math.min(26, count + 8); i++) {
      this.spawnBloodDrop(origin, 11.0 * scaleMult, 6.5 * scaleMult);
    }
    for (let i = 0; i < Math.min(14, Math.ceil(count * 0.6)); i++) {
      this.spawnSprite(
        this.titanSteamSprites,
        origin,
        _worldUp,
        6.5 * scaleMult,
        7.5 + Math.random() * 8.0,
        3.2 * scaleMult,
        14.0 * scaleMult,
        2.6,
        0.72
      );
    }
  }

  private isTitanIntact(part: TitanPartKey): boolean {
    return isTitanPartIntact(this.titanParts, part);
  }

  private getTitanMovePenalty() {
    return computeTitanMovePenalty(this.titanParts, this.titanRegenTimers, this.getTitanPartRegenDuration());
  }

  private getTitanCombatCaps() {
    return computeTitanCombatCaps(this.titanParts, this.titanRegenTimers, this.getTitanPartRegenDuration());
  }

  private spawnKickRockBurst(origin: THREE.Vector3, forward: THREE.Vector3) {
    const rockColors = ['#78716c', '#a8a29e', '#57534e', '#b59d7e'];
    for (let i = 0; i < 12; i++) {
      const s = 0.28 + Math.random() * 0.55;
      const geo = new THREE.BoxGeometry(s, s * (0.65 + Math.random() * 0.55), s);
      const mat = new THREE.MeshStandardMaterial({
        color: rockColors[Math.floor(Math.random() * rockColors.length)],
        roughness: 0.88,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const pos = origin.clone();
      pos.x += (Math.random() - 0.5) * 1.9;
      pos.y = Math.max(0.25, pos.y + Math.random() * 0.9);
      pos.z += (Math.random() - 0.5) * 1.9;
      mesh.position.copy(pos);
      this.scene.add(mesh);

      const spread = (Math.random() - 0.5) * 12;
      const speed = 16 + Math.random() * 18;
      this.limbDebris.push({
        mesh,
        pos,
        vel: new THREE.Vector3(
          forward.x * speed - forward.z * spread,
          4.5 + Math.random() * 10,
          forward.z * speed + forward.x * spread
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        age: 0,
        life: 2.2 + Math.random() * 1.6,
      });
    }
    this.spawnShockwave(origin, _worldUp, 1.8, 16.0, 0.45, '#d6c5ad');
    for (let i = 0; i < 12; i++) {
      const p = origin.clone();
      p.x += forward.x * (1.2 + Math.random() * 2.5) + (Math.random() - 0.5) * 2.4;
      p.y = 0.45 + Math.random() * 1.0;
      p.z += forward.z * (1.2 + Math.random() * 2.5) + (Math.random() - 0.5) * 2.4;
      this.spawnSprite(this.dustSprites, p, _worldUp, 16, 4 + Math.random() * 5, 2.4, 9.5, 1.35, 0.7);
    }
  }

  private spawnKickImpactBurst(
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    power: number,
    hardened: boolean
  ) {
    // Three staggered directional sonic shockwaves (razor core -> mid pressure wave -> wide outer cone)
    const coreColor = hardened ? '#e0f2fe' : '#ffffff';
    const midColor = hardened ? '#38bdf8' : '#fef08a';
    const outerColor = hardened ? '#0284c7' : '#e6d5bc';

    this.spawnShockwave(origin, forward, 1.8 * power, 24.0 * power, 0.36, coreColor, true);
    _v1.copy(origin).addScaledVector(forward, 2.4 * power);
    this.spawnShockwave(_v1, forward, 2.6 * power, 32.0 * power, 0.52, midColor, false);
    _v1.copy(origin).addScaledVector(forward, 5.2 * power);
    this.spawnShockwave(_v1, forward, 3.2 * power, 42.0 * power, 0.68, outerColor, false);

    // Dense directional wind/steam blast cone + hot friction or electric cyan sparks
    const steamCount = Math.round(14 * Math.min(1.8, power));
    for (let i = 0; i < steamCount; i++) {
      this.spawnSprite(
        this.titanSteamSprites,
        origin,
        forward,
        28 * power,
        14 * power + Math.random() * 10,
        2.8 * Math.min(1.3, power),
        12.5 * Math.min(1.4, power),
        0.95,
        0.54
      );
    }
    const sparkCount = Math.round(16 * Math.min(1.8, power));
    for (let i = 0; i < sparkCount; i++) {
      this.spawnSprite(
        hardened ? this.blueSparkSprites : this.sparkSprites,
        origin,
        forward,
        34 * power,
        16 * power + Math.random() * 14,
        1.55,
        0.3,
        0.95,
        0.44
      );
    }
    if (hardened) {
      this.ensureSharedDiamondChunkMaterials();
      const shards = Math.min(14, Math.round(8 * power));
      for (let i = 0; i < shards; i++) {
        this.spawnDiamondShatterChunk(origin, forward, 0.95 * Math.min(1.4, power));
      }
    }
  }

  public respawnTargetScout() {
    this.targetPos.set(
      this.pos.x - Math.sin(this.playerYaw) * 24,
      0,
      this.pos.z - Math.cos(this.playerYaw) * 24
    );
    this.targetVel.set(0, 0, 0);
    this.targetYaw = this.playerYaw + Math.PI;
    this.targetState = 'idle';
    this.targetHeldSide = 'none';
    for (let i = 0; i < this.archivedCarcasses.length; i++) {
      this.archivedCarcasses[i].holdsTarget = false;
    }
    this.targetRespawnTimer = 0;
    this.targetStunTimer = 0;
    if (this.role === 'shifter') {
      this.targetScout.root.visible = true;
      this.targetScout.root.position.copy(this.targetPos);
      this.targetScout.root.rotation.y = this.targetYaw;
    }
    this.pushHud();
  }

  private pickNextGrabArrow() {
    const dirs: GrabArrowKey[] = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    const pool = dirs.filter((d) => d !== this.playerGrabQteKey);
    this.playerGrabQteKey = pool[Math.floor(Math.random() * pool.length)] ?? 'ArrowUp';
    this.playerGrabQteX = 0.22 + Math.random() * 0.56;
    this.playerGrabQteY = 0.26 + Math.random() * 0.4;
  }

  private hasUsableEscapeBlade(): boolean {
    if (this.weaponMode !== 'swords') return false;
    return (
      (this.canUseLeftWeapon() && this.leftBladeDurability > 0) ||
      (this.canUseRightWeapon() && this.rightBladeDurability > 0)
    );
  }

  private hasUsableEscapeSpear(): boolean {
    if (this.weaponMode !== 'spears') return false;
    return (
      (this.canUseLeftWeapon() && this.leftSpears > 0) ||
      (this.canUseRightWeapon() && this.rightSpears > 0)
    );
  }

  private spawnFaceBlastFx(origin: THREE.Vector3) {
    this.flashSphere.position.copy(origin);
    this.flashSphere.scale.setScalar(1.6);
    this.flashSphereMat.uniforms.uProgress.value = 0.0;
    this.flashSphereMat.uniforms.uOpacity.value = 1.0;
    this.flashSphere.visible = true;
    this.flashSphereAge = 0;
    this.flashSphereActive = true;

    this.blastLight.color.set('#ff8f1f');
    this.blastLight.position.set(origin.x, origin.y + 1.8, origin.z);
    this.blastLightIntensity = 26.0;

    for (let i = 0; i < 42; i++) {
      this.spawnSprite(
        this.fireSprites,
        origin,
        _worldUp,
        34,
        8 + Math.random() * 24,
        2.6 + Math.random() * 1.9,
        13.5 + Math.random() * 7.0,
        0.62 + Math.random() * 0.4,
        1.0
      );
    }
    for (let i = 0; i < 20; i++) {
      _v3
        .set((Math.random() - 0.5) * 1.8, 0.45 + Math.random() * 1.4, (Math.random() - 0.5) * 1.8)
        .normalize();
      this.spawnSprite(
        this.blackSmokeSprites,
        origin,
        _v3,
        22.0,
        7 + Math.random() * 18,
        2.2 + Math.random() * 1.6,
        14.0 + Math.random() * 7.0,
        1.9 + Math.random() * 1.2,
        0.92
      );
    }
    for (let i = 0; i < 38; i++) {
      this.spawnSprite(
        this.sparkSprites,
        origin,
        _worldUp,
        54,
        18 + Math.random() * 30,
        1.05 + Math.random() * 0.55,
        0.1,
        0.52 + Math.random() * 0.36,
        1.0
      );
    }
    for (let i = 0; i < 22; i++) {
      this.spawnSprite(
        this.blueSparkSprites,
        origin,
        _worldUp,
        48,
        18 + Math.random() * 26,
        0.9 + Math.random() * 0.5,
        0.1,
        0.38 + Math.random() * 0.25,
        1.0
      );
    }
    this.spawnShockwave(origin, _worldUp, 2.2, 36.0, 0.52, '#fff1d6');
    this.spawnTitanDebrisBurst(origin, 26, 1.05);
    for (let i = 0; i < 28; i++) {
      this.spawnBloodDrop(origin, 8.5, 4.5 + Math.random() * 4.5);
    }
    this.audio.playRpgExplosion();
    this.playActiveTitanRoar();
    this.camShake = Math.max(this.camShake, 1.45);
  }

  public debugBlastTitanFace() {
    if (this.role !== 'shifter' || (this.titanPhase !== 'titan' && this.titanPhase !== 'napePeek')) return;
    this.titan.root.updateMatrixWorld(true);
    this.titan.mouthSocket.getWorldPosition(_v1);
    this.spawnFaceBlastFx(_v1);
    this.titanFaceDamaged = true;
    this.titanEyeHealTimer = this.TITAN_EYE_HEAL_DURATION;
    this.titanFaceBloodTimer = 0;
    this.titanHp = Math.max(Math.round(this.getTitanMaxHp() * 0.18), this.titanHp - 1800);
    this.pushHud();
  }

  private ensureReadyTitanForTest(type: TitanType) {
    if (this.role !== 'shifter' || this.titanType !== type) {
      this.setRole('shifter', type);
    }
    this.titanPhase = 'titan';
    this.titanPhaseTimer = 0;
    this.titanHp = this.getTitanMaxHp();
    this.titanParts = this.createInitialTitanParts();
    this.titanRegenTimers = {};
    this.titanTripTimer = 0;
    this.titanWasCrawling = false;
    this.titanStandUpTimer = 0;
    this.titanBlocking = false;
    this.titanAttackAction = 'none';
    this.titanAttackTimer = 0;
    this.titanAttackFxFired = false;
    this.titanFreeFalling = false;
    this.titanCombatMode = 'combat';
    this.crystalFreezeSeqActive = false;
    this.grounded = true;
    this.pos.set(0, 0, 0);
    this.vel.set(0, 0, 0);
    this.playerYaw = 0;
    this.camYaw = 0;
    this.camPitch = 0.08;
    this.titanHardened = false;
    this.titanHardeningTimer = 0;
    this.titanHardeningAnim = 0;
    this.femaleJawTear = 0;
    this.femaleJawTearHoldTimer = 0;
    this.femaleJawTearSteamTimer = 0;
    this.femaleJawTearBloodFired = false;
    this.titanRoarIntense = false;
    this.sparringIceMask.visible = false;
    this.scout.root.visible = false;
    this.attackTitan.root.visible = type === 'attack';
    this.femaleTitan.root.visible = type === 'female';
    this.armoredTitan.root.visible = type === 'armored';
    this.titan =
      type === 'female' ? this.femaleTitan : type === 'armored' ? this.armoredTitan : this.attackTitan;
  }

  private removeBreakableArmoredWallCollider() {
    const idx = this.world.colliders.findIndex((c) => c.id === this.ARMORED_WALL_COLLIDER_ID);
    if (idx >= 0) {
      this.world.colliders.splice(idx, 1);
      this.mindlessStaticColliders = null;
    }
  }

  private spawnBreakableArmoredWall(distAhead = 52.0) {
    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    this.armoredWallPos.set(this.pos.x + fwdX * distAhead, 0, this.pos.z + fwdZ * distAhead);
    this.armoredWallGroup.position.copy(this.armoredWallPos);
    this.armoredWallGroup.rotation.y = this.playerYaw;
    this.armoredWallGroup.visible = true;
    this.armoredWallIntact = true;
    // Register real solid mass collider so humans, Titans & mindless Titans cannot clip through it!
    this.removeBreakableArmoredWallCollider();
    const cosY = Math.abs(Math.cos(this.playerYaw));
    const sinY = Math.abs(Math.sin(this.playerYaw));
    const halfW = this.armoredWallHalfW * cosY + this.armoredWallHalfD * sinY;
    const halfD = this.armoredWallHalfW * sinY + this.armoredWallHalfD * cosY;
    this.world.colliders.push({
      id: this.ARMORED_WALL_COLLIDER_ID,
      x: this.armoredWallPos.x,
      z: this.armoredWallPos.z,
      halfW,
      halfD,
      height: this.armoredWallHeight,
    });
    this.mindlessStaticColliders = null;
  }

  private shatterBreakableArmoredWall(forward: THREE.Vector3) {
    if (!this.armoredWallIntact) return;
    this.armoredWallIntact = false;
    this.armoredWallGroup.visible = false;
    this.removeBreakableArmoredWallCollider();
    this.audio.playArmorShatter(1.45);
    this.audio.playGroundSlamQuake();
    this.camShake = Math.max(this.camShake, 1.85);
    _v1.set(this.armoredWallPos.x, 18.0, this.armoredWallPos.z);
    this.spawnShockwave(_v1, forward, 6.0, 68.0, 0.72, '#e7d7be', true);
    for (let i = 0; i < 24; i++) {
      this.spawnSprite(
        this.dustSprites,
        _v2.set(
          this.armoredWallPos.x + (Math.random() - 0.5) * 36,
          4 + Math.random() * 32,
          this.armoredWallPos.z + (Math.random() - 0.5) * 8
        ),
        forward,
        24 + Math.random() * 18,
        14 + Math.random() * 12,
        6.5,
        20.0,
        1.2,
        0.78
      );
    }
    const wallColors = ['#b7ac9a', '#8f8472', '#cfc4b2', '#6f6556'];
    for (let i = 0; i < 36; i++) {
      const s = 1.1 + Math.random() * 2.2;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(s, s * (0.7 + Math.random() * 0.55), s * 0.9),
        new THREE.MeshStandardMaterial({
          color: wallColors[i % wallColors.length],
          roughness: 0.9,
        })
      );
      const pos = new THREE.Vector3(
        this.armoredWallPos.x + (Math.random() - 0.5) * 38,
        3.0 + Math.random() * 34,
        this.armoredWallPos.z + (Math.random() - 0.5) * 6
      );
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const speed = 28 + Math.random() * 34;
      this.limbDebris.push({
        mesh,
        pos,
        vel: new THREE.Vector3(
          forward.x * speed + (Math.random() - 0.5) * 26,
          6 + Math.random() * 18,
          forward.z * speed + (Math.random() - 0.5) * 26
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 8,
          (Math.random() - 0.5) * 8,
          (Math.random() - 0.5) * 8
        ),
        age: 0,
        life: 3.4,
      });
    }
    this.setHardeningMsg('تم اختراق وتحطيم الجدار!');
  }

  private spawnArmorShardBurst(origin: THREE.Vector3, count: number, spread = 18.0) {
    const colors = ['#c3b18a', '#a8946f', '#dfd2b2', '#6e5f43'];
    for (let i = 0; i < count; i++) {
      const s = 0.55 + Math.random() * 0.95;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(s * 1.15, s * 0.45, s * 0.95),
        new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.65, metalness: 0.12 })
      );
      const pos = origin.clone();
      pos.x += (Math.random() - 0.5) * 3.0;
      pos.y = Math.max(0.4, pos.y + (Math.random() - 0.5) * 3.0);
      pos.z += (Math.random() - 0.5) * 3.0;
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.limbDebris.push({
        mesh,
        pos,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * spread * 2,
          6 + Math.random() * 16,
          (Math.random() - 0.5) * spread * 2
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        age: 0,
        life: 2.3,
      });
    }
  }

  private spawnSparringTitan(mode: 'normal' | 'blocking' | 'iceFace' | 'armored', distAhead: number) {
    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    this.sparringActive = true;
    this.sparringMode = mode;
    this.sparringState = 'idle';
    this.sparringFaceDamaged = false;
    this.sparringArmorBroken = false;
    this.sparringPartStates = {};
    this.sparringTimer = 0;
    this.sparringDecomp = 0;
    this.sparringPos.set(this.pos.x + fwdX * distAhead, 0, this.pos.z + fwdZ * distAhead);
    this.sparringYaw = this.playerYaw + Math.PI;
    const isArmored = mode === 'armored';
    this.sparringTitan.root.visible = !isArmored;
    this.sparringArmoredTitan.root.visible = isArmored;
    const rig = isArmored ? this.sparringArmoredTitan : this.sparringTitan;
    rig.root.position.copy(this.sparringPos);
    rig.root.rotation.y = this.sparringYaw;
    this.sparringIceMask.visible = mode === 'iceFace';
  }

  public debugTestFemaleKick(armored: boolean, hardened?: boolean) {
    const keepHard =
      hardened !== undefined
        ? hardened
        : this.role === 'shifter' && this.titanType === 'female' && this.titanHardened;
    this.ensureReadyTitanForTest('female');
    if (keepHard) {
      this.titanHardened = true;
      this.titanHardeningTimer = this.TITAN_HARDENING_DURATION;
      this.titanHardeningAnim = 1;
    }
    this.spawnSparringTitan(armored ? 'blocking' : 'normal', 21.5);
    this.setHardeningMsg(
      armored
        ? keepHard
          ? 'تجربة ركلة C (دفاع F + تصلّب T): اختراق الدرع وتمزيق الساعدين وتفجير الرأس!'
          : 'تجربة ركلة C (دفاع F بدون تصلّب): سيمسك رجلك ويدوّرك ويرميك!'
        : 'تجربة ركلة C (عملاق عادي): تفجير الرأس OneShot!'
    );
    this.triggerFemaleHighKick();
  }

  public debugTestFemaleKickVsArmored() {
    this.ensureReadyTitanForTest('female');
    this.spawnSparringTitan('armored', 21.5);
    this.setHardeningMsg('ركلة الأنثى ضد المدرّع: الركلة الأولى تكسر الدرع فقط، والثانية تفجّر الرأس!');
    this.triggerFemaleHighKick();
  }

  public debugTestArmoredChargeWall() {
    this.ensureReadyTitanForTest('armored');
    this.spawnBreakableArmoredWall(48.0);
    this.setHardeningMsg('تجربة اندفاع المدرّع (Z): اختراق وتحطيم الجدار!');
    this.triggerArmoredCharge();
  }

  public debugTestArmoredSlam() {
    this.ensureReadyTitanForTest('armored');
    this.setHardeningMsg('تجربة خبطة الأرض المدرّع (C): تكسير الأرض وإخراج الصخور!');
    this.triggerArmoredSlam();
  }

  public debugTestAttackTackle(hardened: boolean) {
    this.ensureReadyTitanForTest('attack');
    if (hardened) {
      this.titanHardened = true;
      this.titanHardeningTimer = this.TITAN_HARDENING_DURATION;
      this.titanHardeningAnim = 1;
    }
    this.spawnSparringTitan('normal', 26.0);
    this.setHardeningMsg(
      hardened
        ? 'تجربة هجمة C (تصلّب يديك T): مسك وإسقاط وتفجير الوجه وإظهار اللسان!'
        : 'تجربة هجمة C (عادي بدون T): مسك وإسقاط وضرر قوي بدون تفجير الوجه!'
    );
    this.triggerAttackBullRush();
  }

  private shatterSparringIceMask() {
    if (!this.sparringIceMask.visible) return;
    this.ensureSharedDiamondChunkMaterials();
    this.sparringTitan.root.updateMatrixWorld(true);
    this.sparringTitan.headSocket.getWorldPosition(_v1);
    this.sparringIceMask.visible = false;
    this.audio.playCrystalShatter(1.3);
    this.spawnShockwave(_v1, _worldUp, 2.5, 28.0, 0.58, '#bae6fd');
    for (let i = 0; i < 18; i++) {
      this._arcStart.set(Math.random() - 0.5, 0.4 + Math.random() * 0.5, Math.random() - 0.5).normalize();
      this.spawnDiamondShatterChunk(_v1, this._arcStart, 1.25);
    }
    for (let i = 0; i < 16; i++) {
      this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 20, 8 + Math.random() * 12, 0.85, 0.2, 0.55, 1.0);
    }
  }

  private triggerFemaleHighKick() {
    if (this.role !== 'shifter' || this.titanType !== 'female' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.crystalFreezeSeqActive || this.titanBlocking || this.titanTripTimer > 0) return;
    if (!this.grounded || this.titanAttackAction !== 'none') return;
    const pen = this.getTitanMovePenalty();
    if (pen.crawling || pen.missingLeg) {
      this.setHardeningMsg('لا يمكن تنفيذ ركلة C عند فقدان جزء سفلي من الرجل أو الرجل كاملة!');
      return;
    }
    this.titanAttackAction = 'highKick';
    this.titanAttackTimer = 0;
    // Slow high-risk wind-up trade-off for a One-Shot head-exploding roundhouse kick!
    this.titanAttackDur = 2.05;
    this.titanAttackFxFired = false;
    this.titanKickPrevFootValid = false;
    this.titanKickTrail.clear();
    this.vel.x *= 0.2;
    this.vel.z *= 0.2;
    this.audio.playTitanSteamBurst();
    this.pushHud();
  }

  private triggerAttackBullRush() {
    if (this.role !== 'shifter' || this.titanType !== 'attack' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.crystalFreezeSeqActive || this.titanBlocking || this.titanTripTimer > 0) return;
    if (!this.grounded || this.titanAttackAction !== 'none') return;
    const pen = this.getTitanMovePenalty();
    if (pen.crawling || pen.missingLeg) {
      this.setHardeningMsg('لا يمكن تنفيذ الاندفاع C عند فقدان رجل سفلية!');
      return;
    }
    this.titanAttackAction = 'bullRush';
    this.titanAttackTimer = 0;
    this.titanAttackDur = 3.0;
    this.titanBullRushTimer = 3.0;
    this.titanBullRushDir.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
    this.titanAttackFxFired = false;
    this.titanTackleVictimType = 'none';
    this.titanTackleMindlessId = null;
    this.titanTacklePunch1Fired = false;
    this.titanTacklePunch2Fired = false;
    this.titanTackleSlamFired = false;
    this.playActiveTitanRoar(0.85);
    this.camShake = Math.max(this.camShake, 0.45);
    this.pushHud();
  }

  private breakArmoredLegArmor() {
    if (this.role !== 'shifter' || this.titanType !== 'armored' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.armoredLegArmorBroken) {
      this.setHardeningMsg(`درع الساق مكسور بالفعل — يتشكل (${Math.round(this.armoredLegArmorRegen * 100)}%)`);
      return;
    }
    this.armoredLegArmorBroken = true;
    this.armoredLegArmorRegen = 0;
    this.audio.playArmorShatter(1.45);
    this.camShake = Math.max(this.camShake, 0.85);
    this.titan.root.updateMatrixWorld(true);
    for (const sock of [this.titan.leftFootSocket, this.titan.rightFootSocket]) {
      sock.getWorldPosition(_v1);
      _v1.y += 6.5;
      this.spawnArmorShardBurst(_v1, 16, 18.0);
      this.spawnShockwave(_v1, _worldUp, 2.5, 22.0, 0.52, '#e8dcc0');
    }
    this.setHardeningMsg('تم كسر درع الساقين السفلي! أصبح الركض (Shift) واندفاع الاختراق (Z) متاحَين مؤقتاً.');
    this.pushHud();
  }

  private triggerArmoredCharge() {
    if (this.role !== 'shifter' || this.titanType !== 'armored' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.titanBlocking || this.titanTripTimer > 0) return;
    if (!this.grounded || this.titanAttackAction !== 'none') return;
    if (!this.armoredLegArmorBroken) {
      this.audio.playArmorLockedClick();
      this.setHardeningMsg('اضغط T أولاً لكسر درع الساقين السفلي وتفعيل اندفاع الاختراق (Z) والركض!');
      this.pushHud();
      return;
    }
    const pen = this.getTitanMovePenalty();
    if (pen.crawling || pen.missingLeg) {
      this.setHardeningMsg('لا يمكن تنفيذ اندفاع Z عند فقدان رجل سفلية!');
      return;
    }
    this.titanAttackAction = 'armoredCharge';
    this.titanAttackTimer = 0;
    this.titanAttackDur = 2.65;
    this.armoredChargeTimer = 2.65;
    this.armoredChargeDir.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
    this.titanAttackFxFired = false;
    this.audio.playArmoredChargeStart();
    _v2.set(this.pos.x, 0.25, this.pos.z);
    this.spawnShockwave(_v2, _worldUp, 4.0, 44.0, 0.65, '#e7d7be');
    this.spawnKickRockBurst(_v2, _v3.set(-this.armoredChargeDir.x, 0.35, -this.armoredChargeDir.z).normalize());
    for (let s = 0; s < 14; s++) {
      this.spawnSprite(this.dustSprites, _v2, _worldUp, 24, 12 + Math.random() * 10, 4.2, 16.0, 1.2, 0.72);
    }
    this.camShake = Math.max(this.camShake, 0.92);
    this.pushHud();
  }

  private triggerArmoredSlam() {
    if (this.role !== 'shifter' || this.titanType !== 'armored' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.titanBlocking || this.titanTripTimer > 0) return;
    if (!this.grounded || this.titanAttackAction !== 'none') return;
    const pen = this.getTitanMovePenalty();
    const caps = this.getTitanCombatCaps();
    if (!pen.crawling && !pen.missingLeg) {
      this.titanAttackAction = 'armoredSlam';
      this.titanAttackDur = 1.45;
    } else if (caps.canRightArmPunch) {
      this.titanAttackAction = 'armoredArmSlamR';
      this.titanAttackDur = 1.35;
    } else if (caps.canLeftArmPunch) {
      this.titanAttackAction = 'armoredArmSlamL';
      this.titanAttackDur = 1.35;
    } else {
      this.setHardeningMsg('لا يمكن تنفيذ خبطة C: فقدت الساق وكلتا الذراعين!');
      return;
    }
    this.titanAttackTimer = 0;
    this.titanAttackFxFired = false;
    this.vel.x *= 0.15;
    this.vel.z *= 0.15;
    this.audio.playTitanSteamBurst();
    this.pushHud();
  }

  private emitArmoredMouthCornerSmoke(dt: number) {
    this.armoredMouthSmokeTimer -= dt;
    if (this.armoredMouthSmokeTimer > 0) return;
    this.armoredMouthSmokeTimer = 0.04;
    this.titan.root.updateMatrixWorld(true);
    this.titan.mouthSocket.getWorldPosition(this._titanMouthPos);
    const sideX = Math.cos(this.playerYaw);
    const sideZ = -Math.sin(this.playerYaw);
    for (const s of [-1, 1] as const) {
      _v2.set(
        this._titanMouthPos.x + sideX * s * 2.8,
        this._titanMouthPos.y - 0.1,
        this._titanMouthPos.z + sideZ * s * 2.8
      );
      _v3.set(sideX * s * 0.96, 0.14, sideZ * s * 0.96).normalize();
      this.spawnSprite(this.titanSteamSprites, _v2, _v3, 18 + Math.random() * 10, 12 + Math.random() * 6, 2.8, 13.5, 1.45, 0.8);
    }
  }

  private updateSparringTitan(dt: number) {
    const activeRig = this.sparringMode === 'armored' ? this.sparringArmoredTitan : this.sparringTitan;
    if (!this.sparringActive || !activeRig.root.visible) {
      return;
    }
    this.sparringTimer += dt;
    let action: TitanAttackAction = 'none';
    let atkProg = 0;
    let blocking = this.sparringMode === 'blocking' && this.sparringState === 'idle';
    let kneel = 0;
    let faceDamaged = this.sparringFaceDamaged;

    if (this.sparringState === 'dead') {
      kneel = THREE.MathUtils.clamp(this.sparringTimer / 0.65, 0, 1);
      this.sparringDecomp = THREE.MathUtils.clamp((this.sparringTimer - 1.2) / 14.0, 0, 1);
      if (this.sparringTimer > 12.0) {
        this.sparringActive = false;
        this.sparringTitan.root.visible = false;
        this.sparringArmoredTitan.root.visible = false;
        return;
      }
    } else if (this.sparringState === 'catchingLeg') {
      blocking = false;
      action = 'throwR';
      atkProg = THREE.MathUtils.clamp(this.sparringTimer / 1.9, 0, 1);
      this.sparringYaw += dt * 11.5;
      if (this.sparringTimer >= 2.15) {
        this.sparringState = 'idle';
        this.sparringTimer = 0;
      }
    } else if (this.sparringState === 'pinned') {
      blocking = false;
      action = 'pinnedDown';
      // Synced 1:1 with Attack Titan tackleMount duration (3.1s) so hit snaps match fists!
      atkProg = THREE.MathUtils.clamp(this.sparringTimer / 3.1, 0, 1);
    } else if (this.sparringState === 'shoving') {
      blocking = false;
      action = 'shoveOff';
      atkProg = THREE.MathUtils.clamp(this.sparringTimer / 1.15, 0, 1);
      if (this.sparringTimer >= 1.25) {
        this.sparringState = this.sparringFaceDamaged ? 'iceBroken' : 'idle';
        this.sparringTimer = 0;
      }
    } else if (this.sparringState === 'iceBroken') {
      blocking = false;
      kneel = this.sparringTimer < 1.2 ? 0.35 : 0;
      if (this.sparringTimer > 4.0) {
        this.sparringState = 'idle';
        this.sparringTimer = 0;
      }
    }

    activeRig.root.position.copy(this.sparringPos);
    activeRig.root.rotation.y = this.sparringYaw;
    activeRig.updatePose({
      dt,
      time: this.elapsed,
      speed: 0,
      grounded: true,
      verticalVel: 0,
      formationProgress: 1,
      roarAmount: 0,
      kneelAmount: kneel,
      napeCutAmount: 0,
      decomposeProgress: this.sparringDecomp,
      boneDecayProgress: 0,
      combatMode: 'combat',
      blocking,
      attackAction: action,
      attackProgress: atkProg,
      faceDamaged,
      titanPartStates: this.sparringPartStates,
      hardened: this.sparringMode === 'blocking' && this.sparringState === 'idle',
      hardeningProgress: this.sparringMode === 'blocking' && this.sparringState === 'idle' ? 1 : 0,
      armoredShellBroken: this.sparringArmorBroken,
    });
    if (activeRig.animJoints) {
      const spChar = this.sparringMode === 'armored' ? 'armored' : 'attack';
      const spAction =
        action !== 'none'
          ? action
          : blocking
            ? 'block'
            : 'idle_combat';
      const spClip = getCustomAnimationOverride(spChar, spAction);
      if (spClip) {
        const spOpts =
          action !== 'none'
            ? { explicitTime: atkProg * spClip.duration, fadeDuration: 0.12 }
            : { fadeDuration: 0.22 };
        applyClipPoseToRigSmooth(
          spClip,
          dt,
          spChar,
          activeRig.animJoints as Record<string, THREE.Object3D | undefined>,
          spOpts
        );
      }
    }
  }

  public debugTriggerGrabbedSpear() {
    if (this.role !== 'human') {
      this.role = 'human';
      this.world.towersGroup.visible = true;
      this.world.humanStationsGroup.visible = true;
      this.world.rulerGroup.visible = false;
      this.world.titanArenaGroup.visible = false;
      this.resetPlayer();
    }
    if (this.dead) this.resetPlayer();
    this.weaponMode = 'spears';
    if (this.leftSpears <= 0) this.leftSpears = 4;
    if (this.rightSpears <= 0) this.rightSpears = 4;
    this.debugTriggerGrabbed(false, true, false);
  }

  public debugTriggerArmoredGrabSpear() {
    if (this.role !== 'human') {
      this.role = 'human';
      this.world.towersGroup.visible = true;
      this.world.humanStationsGroup.visible = true;
      this.world.rulerGroup.visible = false;
      this.world.titanArenaGroup.visible = false;
      this.resetPlayer();
    }
    if (this.dead) this.resetPlayer();
    this.weaponMode = 'spears';
    if (this.leftSpears <= 0) this.leftSpears = 4;
    if (this.rightSpears <= 0) this.rightSpears = 4;
    this.debugTriggerGrabbed(false, true, true);
    this.setHardeningMsg('أمسكك المدرّع! أطلق رمح الرعد لتفجير درع وجهه وإبعاده ثم عُد بالسيف لإعمائه!');
  }

  public debugSpawnArmoredDummy() {
    if (this.role !== 'human') {
      this.role = 'human';
      this.world.towersGroup.visible = true;
      this.world.humanStationsGroup.visible = true;
      this.world.rulerGroup.visible = false;
      this.world.titanArenaGroup.visible = false;
      this.resetPlayer();
    }
    if (this.dead) this.resetPlayer();
    this.spawnSparringTitan('armored', 26.0);
    this.setHardeningMsg('العملاق المدرّع: السيوف لا تخترق الدرع! فجّره برمح الرعد أولاً ثم هاجم بالسيف أو برمح آخر!');
  }

  private activeGrabberRig(): TitanRig {
    return this.grabberIsArmored ? this.grabberArmoredTitan : this.grabberTitan;
  }

  public debugTriggerGrabbed(withBlade: boolean, keepSpears = false, armoredGrabber = false) {
    if (this.role !== 'human') {
      this.role = 'human';
      this.world.towersGroup.visible = true;
      this.world.humanStationsGroup.visible = true;
      this.world.rulerGroup.visible = false;
      this.world.titanArenaGroup.visible = false;
      this.resetPlayer();
    }
    if (this.dead) this.resetPlayer();
    this.releaseHook(this.leftHook, false);
    this.releaseHook(this.rightHook, false);
    this.attackType = 'none';
    this.reloadingBlades = false;
    this.momentumSlideActive = false;
    this.sliding = false;

    if (keepSpears) {
      this.weaponMode = 'spears';
      if (this.leftSpears <= 0) this.leftSpears = 4;
      if (this.rightSpears <= 0) this.rightSpears = 4;
    } else if (withBlade) {
      this.weaponMode = 'swords';
      if (this.leftBladeDurability <= 0) this.leftBladeDurability = this.bladeMaxDurability;
      if (this.rightBladeDurability <= 0) this.rightBladeDurability = this.bladeMaxDurability;
    } else {
      this.weaponMode = 'swords';
      this.leftBladeDurability = 0;
      this.rightBladeDurability = 0;
      this.leftBagBlades = 0;
      this.rightBagBlades = 0;
    }

    this.grabberTitanPos.set(
      this.pos.x - Math.sin(this.playerYaw) * 11,
      0,
      this.pos.z - Math.cos(this.playerYaw) * 11
    );
    this.grabberTitanYaw = this.playerYaw + Math.PI;
    this.grabberHandSevered = false;
    this.grabberArmSnapped = false;
    this.grabberDecompActive = false;
    this.grabberDecompAge = 0;
    this.grabberIsArmored = armoredGrabber;
    this.grabberFaceArmorBroken = false;
    this.grabberNapeArmorBroken = false;
    this.grabberFaceDamaged = false;
    this.grabberFaceRecoveryTimer = 0;
    this.grabberFaceBloodTimer = 0;
    this.grabberTitan.root.visible = !armoredGrabber;
    this.grabberArmoredTitan.root.visible = armoredGrabber;
    const gRig = this.activeGrabberRig();
    gRig.root.position.copy(this.grabberTitanPos);
    gRig.root.rotation.y = this.grabberTitanYaw;

    this.playerGrabbed = true;
    this.playerGrabHasBlade = this.hasUsableEscapeBlade();
    this.playerGrabHasSpear = this.hasUsableEscapeSpear();
    this.playerGrabQteCount = 0;
    this.playerGrabTrapTimer = 0;
    this.playerGrabSpinEscapeTimer = 0;
    this.pickNextGrabArrow();
    this.vel.set(0, 0, 0);
    this.grounded = false;
    this.audio.playTitanSteamBurst();
    this.pushHud();
  }

  private releaseGrabbedPlayerBySpearShot() {
    const wasMindless = this.playerGrabIsMindless;
    const grabId = this.mindlessGrabberId;
    this.playerGrabbed = false;
    this.playerGrabHasSpear = false;
    this.playerGrabIsMindless = false;
    this.mindlessGrabberId = null;
    this.mindlessGrabTimer = 0;
    this.mindlessDamageLockTimer = 1.6;
    // Consume one Thunder Spear immediately
    if (this.canUseRightWeapon() && this.rightSpears > 0) {
      this.rightSpears -= 1;
    } else if (this.canUseLeftWeapon() && this.leftSpears > 0) {
      this.leftSpears -= 1;
    }
    this.audio.playSpearLaunch();
    if (wasMindless && grabId !== null) {
      const mt = this.mindlessTitans.find((m) => m.id === grabId);
      if (mt) {
        mt.headGroup.updateMatrixWorld(true);
        mt.mouthSocket.getWorldPosition(_v1);
        this.spawnFaceBlastFx(_v1);
        this.killMindlessTitan(mt, true);
        this.vel.set(Math.sin(mt.yaw) * 28, 30.0, Math.cos(mt.yaw) * 28);
      } else {
        this.vel.set(0, 26, 22);
      }
      this.grounded = false;
      this.pushHud();
      return;
    }
    // Blast the grabber Titan's face — if Armored with intact face shield, shatter the face armor & push player back!
    const gRig = this.activeGrabberRig();
    gRig.root.updateMatrixWorld(true);
    gRig.mouthSocket.getWorldPosition(_v1);
    if (this.grabberIsArmored && !this.grabberFaceArmorBroken) {
      this.grabberFaceArmorBroken = true;
      this.audio.playArmorShatter(1.4);
      this.spawnArmorShardBurst(_v1, 24, 20.0);
      this.spawnFaceBlastFx(_v1);
      this.grabberFaceDamaged = false;
      this.grabberFaceRecoveryTimer = 0;
      this.setHardeningMsg('انفجر درع وجه المدرّع! عُد الآن بالسيف لضرب وجهه وإعمائه!');
    } else {
      this.grabberFaceDamaged = true;
      this.grabberFaceRecoveryTimer = this.TITAN_EYE_HEAL_DURATION;
      this.grabberFaceBloodTimer = 0;
      this.spawnFaceBlastFx(_v1);
    }
    this.grabberDecompActive = false;
    this.grabberHandSevered = false;
    this.grabberArmSnapped = false;

    // Launch Human player safely backward and upward away from the Titan!
    this.vel.set(
      Math.sin(this.grabberTitanYaw) * 28,
      28.0,
      Math.cos(this.grabberTitanYaw) * 28
    );
    this.grounded = false;
    this.pushHud();
  }

  private releaseGrabbedPlayerByEscape() {
    const wasMindless = this.playerGrabIsMindless;
    const grabId = this.mindlessGrabberId;
    this.playerGrabbed = false;
    this.playerGrabIsMindless = false;
    this.mindlessGrabberId = null;
    this.mindlessGrabTimer = 0;
    this.mindlessDamageLockTimer = 1.6;
    this.playerGrabSpinEscapeTimer = 1.25;
    this.audio.playSwordSpin();
    this.audio.playTitanFootstep(1.25);
    this.camShake = Math.max(this.camShake, 1.2);
    if (this.canUseRightWeapon() && this.rightBladeDurability > 0) {
      this.rightBladeDurability = Math.max(0, this.rightBladeDurability - 2);
    } else if (this.canUseLeftWeapon() && this.leftBladeDurability > 0) {
      this.leftBladeDurability = Math.max(0, this.leftBladeDurability - 2);
    }
    if (wasMindless && grabId !== null) {
      const mt = this.mindlessTitans.find((m) => m.id === grabId);
      if (mt) {
        const handKey: MindlessPartKey = mt.grabSide === 'left' ? 'leftHand' : 'rightHand';
        this.severMindlessPart(mt, handKey);
        mt.aiState = 'stunned';
        mt.stunTimer = 2.8;
        mt.grabCooldown = 3.5;
        this.vel.set(Math.sin(mt.yaw) * 18, 34.0, Math.cos(mt.yaw) * 18);
      } else {
        this.vel.set(0, 32, 18);
      }
      this.grounded = false;
      this.pushHud();
      return;
    }
    this.grabberHandSevered = true;
    this.grabberDecompActive = true;
    this.grabberDecompAge = 0;
    // Sever grabber Titan's right hand with blood, steam & debris!
    this.grabberTitan.root.updateMatrixWorld(true);
    this.grabberTitan.rightHandSocket.getWorldPosition(_v1);
    this.spawnTitanDebrisBurst(_v1, 20, 1.15);
    // Launch player upward while spinning rapidly!
    this.vel.set(
      Math.sin(this.grabberTitanYaw) * 14,
      36.0,
      Math.cos(this.grabberTitanYaw) * 14
    );
    this.grounded = false;
    this.pushHud();
  }

  private releaseGrabbedPlayerByBoneSnap() {
    this.playerGrabbed = false;
    this.grabberArmSnapped = true;
    this.grabberTitan.root.updateMatrixWorld(true);
    this.grabberTitan.rightHandSocket.getWorldPosition(_v1);
    // Spawn falling arm bone debris!
    const boneMat = new THREE.MeshStandardMaterial({ color: '#e8dfd0', roughness: 0.78 });
    for (let i = 0; i < 6; i++) {
      const geo = new THREE.BoxGeometry(0.55 + Math.random() * 0.4, 1.6 + Math.random() * 1.2, 0.55);
      const mesh = new THREE.Mesh(geo, boneMat);
      const p = _v1.clone();
      p.x += (Math.random() - 0.5) * 1.8;
      p.y += (Math.random() - 0.5) * 1.5;
      p.z += (Math.random() - 0.5) * 1.8;
      mesh.position.copy(p);
      this.scene.add(mesh);
      this.limbDebris.push({
        mesh,
        pos: p,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6, -3 + Math.random() * 3, (Math.random() - 0.5) * 6),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8),
        age: 0,
        life: 6.0,
      });
    }
    this.audio.playTitanFootstep(1.0);
    this.vel.set(0, -4, 0);
    this.grounded = false;
    this.pushHud();
  }

  private snapCarcassHoldingArmBone() {
    if (this.carcassArmSnapped) return;
    this.carcassArmSnapped = true;
    const sock =
      this.carcassHoldSide === 'left' ? this.titan.leftHandSocket : this.titan.rightHandSocket;
    this.titan.root.updateMatrixWorld(true);
    sock.getWorldPosition(_v1);
    const boneMat = new THREE.MeshStandardMaterial({ color: '#e8dfd0', roughness: 0.78 });
    for (let i = 0; i < 6; i++) {
      const geo = new THREE.BoxGeometry(0.55 + Math.random() * 0.4, 1.6 + Math.random() * 1.2, 0.55);
      const mesh = new THREE.Mesh(geo, boneMat);
      const p = _v1.clone();
      p.x += (Math.random() - 0.5) * 1.6;
      p.y += (Math.random() - 0.5) * 1.4;
      p.z += (Math.random() - 0.5) * 1.6;
      mesh.position.copy(p);
      this.scene.add(mesh);
      this.limbDebris.push({
        mesh,
        pos: p,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6, -3 + Math.random() * 3, (Math.random() - 0.5) * 6),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8),
        age: 0,
        life: 6.0,
      });
    }
    this.audio.playTitanFootstep(1.0);
    if (this.targetState === 'grabbed') {
      this.targetState = 'thrown';
      this.targetHeldSide = 'none';
      this.targetPos.copy(_v1);
      this.targetVel.set(0, -3, 0);
    }
    this.pushHud();
  }

  private setHardeningMsg(msg: string) {
    this.titanHardeningBlockMsg = msg;
    this.titanHardeningMsgTimer = 2.8;
    this.pushHud();
  }

  private toggleTitanHardening() {
    if (this.role !== 'shifter' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.crystalFreezeSeqActive) return;
    if (this.titanCombatMode !== 'combat') {
      this.setHardeningMsg('التصلب (T) يعمل في طور القتال (Combat) فقط!');
      return;
    }
    if (this.titanHardened) {
      this.titanHardened = false;
      this.titanHardeningTimer = 0;
      this.audio.playTitanSteamBurst();
      this.setHardeningMsg('تم إيقاف التصلب');
    } else {
      this.titanHardened = true;
      this.titanHardeningTimer = this.TITAN_HARDENING_DURATION;
      this.titanHardeningSparkTimer = 0;
      this.audio.playIceForm(1.0);
      this.titan.root.updateMatrixWorld(true);
      // Spawn initial converging blue lightning arcs gathering onto hands (and feet for Female Titan!)
      const targets =
        this.titanType === 'female'
          ? [
              this.titan.leftHandSocket,
              this.titan.rightHandSocket,
              this.titan.leftFootSocket,
              this.titan.rightFootSocket,
            ]
          : [this.titan.leftHandSocket, this.titan.rightHandSocket];
      for (const sock of targets) {
        sock.getWorldPosition(_v1);
        for (let k = 0; k < 4; k++) {
          this._arcEnd.copy(_v1);
          this._arcStart.set(
            _v1.x + (Math.random() - 0.5) * 6.5,
            _v1.y + (Math.random() - 0.5) * 5.5,
            _v1.z + (Math.random() - 0.5) * 6.5
          );
          this.lightning.spawnArc(this._arcStart, this._arcEnd, {
            width: 0.14,
            jitter: 0.55,
            segments: 8,
            branches: 1,
            life: 0.24,
            colorGlow: '#7dd3fc',
          });
        }
        for (let i = 0; i < 10; i++) {
          this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 12, 5 + Math.random() * 9, 0.72, 0.12, 0.42, 1.0);
        }
      }
      this.camShake = Math.max(this.camShake, 0.35);
      this.pushHud();
    }
  }

  private clearCrystalEnvironment() {
    while (this.crystalEnvGroup.children.length > 0) {
      const child = this.crystalEnvGroup.children.pop()!;
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    }
    this.crystalEnvGroup.visible = false;
    this.crystalEnvGroup.scale.setScalar(1);
    this.crystalAnimState = {
      basePlates: [],
      groundSlabs: [],
      bridgeBeams: [],
      curtainPillars: [],
      anchorHits: [],
      meetEvents: [],
      wallHitPos: null,
      wallHitFired: false,
      dustBurstFinalFired: false,
    };
    for (let i = this.world.colliders.length - 1; i >= 0; i--) {
      const id = this.world.colliders[i].id;
      if (id === this.CRYSTAL_COLLIDER_ID || id.startsWith(this.CRYSTAL_BRIDGE_COLLIDER_ID)) {
        this.world.colliders.splice(i, 1);
      }
    }
    this.mindlessStaticColliders = null;
  }

  private ensureSharedDiamondChunkMaterials() {
    if (!this.sharedDiamondChunkGeo) {
      this.sharedDiamondChunkGeo = new THREE.OctahedronGeometry(0.95, 0);
      this.sharedDiamondChunkPrismGeo = new THREE.BoxGeometry(1.15, 0.85, 1.35);
      this.sharedDiamondChunkMat = new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        emissive: '#0284c7',
        emissiveIntensity: 0.3,
        roughness: 0.04,
        metalness: 0.64,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        reflectivity: 1.0,
        transparent: true,
        opacity: 0.92,
      });
      this.sharedDiamondChunkBrightMat = new THREE.MeshPhysicalMaterial({
        color: '#f0f9ff',
        emissive: '#7dd3fc',
        emissiveIntensity: 0.45,
        roughness: 0.03,
        metalness: 0.7,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        reflectivity: 1.0,
      });
    }
  }

  private buildTitanFallCrystalCocoon() {
    const g = new THREE.Group();
    g.visible = false;

    // Helper: sculpt any unit sphere vertex into a smooth, tall Attack-on-Titan oval egg cocoon!
    // (Fuller rounded lower-middle, gently tapered rounded apex at top & bottom — NO spiky cones!)
    const sculptOval = (geo: THREE.BufferGeometry, rx: number, ry: number, rz: number, facetJitter: number) => {
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        // Egg profile: slightly wider around lower-mid (vy ~ -0.15), smoothly tapering toward top & base
        const taper = 1.0 - 0.14 * Math.pow(vy, 2) - (vy > 0 ? 0.12 * vy : -0.05 * vy);
        // Deterministic organic facet irregularity so every flat crystal plane catches light differently
        const hash = Math.sin(vx * 12.9898 + vy * 78.233 + vz * 37.719) * 43758.5453;
        const jitter = 1.0 + ((hash - Math.floor(hash)) - 0.5) * facetJitter;
        pos.setXYZ(i, vx * rx * taper * jitter, vy * ry * jitter, vz * rz * taper * jitter);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      return geo;
    };

    // 1. Primary smooth tall OVAL faceted crystal shell (sized cleanly to wrap the ~30m–42m Titan!)
    const outerGeo = sculptOval(new THREE.IcosahedronGeometry(1.0, 2), 14.5, 25.5, 13.8, 0.055);
    this.fxGeos.push(outerGeo);
    const outerMat = new THREE.MeshPhysicalMaterial({
      color: '#dff4ff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.28,
      roughness: 0.05,
      metalness: 0.26,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.58,
      flatShading: true,
      depthWrite: false,
    });
    this.fxMats.push(outerMat);
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    g.add(outerMesh);

    // 2. Crisp icy-white crystalline facet webbing (matches the gleaming lattice lines in the reference crystals!)
    const edgeGeo = new THREE.EdgesGeometry(outerGeo, 8);
    this.fxGeos.push(edgeGeo);
    const edgeMat = new THREE.LineBasicMaterial({
      color: '#f0f9ff',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.fxMats.push(edgeMat);
    const webLines = new THREE.LineSegments(edgeGeo, edgeMat);
    webLines.scale.setScalar(1.003);
    g.add(webLines);

    // 3. Soft translucent inner frost core for layered quartz depth (still lets you see the Titan clearly inside!)
    const innerGeo = sculptOval(new THREE.IcosahedronGeometry(1.0, 1), 12.6, 22.8, 12.0, 0.04);
    this.fxGeos.push(innerGeo);
    const innerMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      emissive: '#7dd3fc',
      emissiveIntensity: 0.34,
      roughness: 0.06,
      metalness: 0.32,
      transparent: true,
      opacity: 0.26,
      flatShading: true,
      depthWrite: false,
    });
    this.fxMats.push(innerMat);
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    g.add(innerMesh);

    // 4. Curved flat oval shell facets nestled flush against the crystal surface (drift outward gently when cracking!)
    const plateGeo = new THREE.IcosahedronGeometry(3.2, 0);
    plateGeo.scale(1.25, 1.85, 0.32);
    this.fxGeos.push(plateGeo);
    const shards: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; outDir: THREE.Vector3 }> = [];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const tierY = ((i % 3) - 1) * 10.5;
      const ny = tierY / 25.5;
      const taper = 1.0 - 0.14 * ny * ny - (ny > 0 ? 0.12 * ny : -0.05 * ny);
      const radiusScale = Math.sqrt(Math.max(0.25, 1.0 - ny * ny));
      const basePos = new THREE.Vector3(
        Math.cos(ang) * 13.8 * taper * radiusScale,
        tierY,
        Math.sin(ang) * 13.1 * taper * radiusScale
      );
      const outDir = basePos.clone().normalize();
      const plate = new THREE.Mesh(plateGeo, outerMat);
      plate.position.copy(basePos);
      plate.lookAt(basePos.clone().add(outDir));
      g.add(plate);
      shards.push({ mesh: plate, basePos, outDir });
    }

    this.titanFallCrystalGroup = g;
    this.titanFallCrystalOuterMat = outerMat;
    this.titanFallCrystalInnerMat = innerMat;
    this.titanFallCrystalShards = shards;
    this.scene.add(g);
  }

  private triggerTitanFallCrystal() {
    if (this.role !== 'shifter' || this.titanPhase !== 'titan' || this.dead) return;
    // Armored Titan's body IS the armor — NEVER encase in a skyfall crystal!
    if (this.titanType === 'armored') return;
    if (this.crystalFreezeSeqActive || this.titanFallCrystalState !== 'none') return;
    if (this.grounded) return;
    this.ensureSharedDiamondChunkMaterials();

    this.titanFallCrystalState = 'encased';
    this.titanFallCrystalTimer = 0;
    this.titanFallCrystalProgress = 0;
    this.titanFallCrystalFullFired = false;
    this.titanFallCrystalFxTimer = 0;
    // Start with NO outer crystal cocoon — ice first coats the Titan body, then condenses into a crystal!
    this.titanFallCrystalGroup.visible = false;
    this.titanFallCrystalGroup.position.set(this.pos.x, this.pos.y + 18.0, this.pos.z);
    this.titanFallCrystalGroup.scale.setScalar(0.15);
    this.titanFallCrystalOuterMat.opacity = 0.0;
    this.titanFallCrystalInnerMat.opacity = 0.0;
    for (const sh of this.titanFallCrystalShards) {
      sh.mesh.position.copy(sh.basePos);
    }

    // Keep plunging rapidly downward (NO walls, NO ground freeze, player stays inside!)
    this.vel.x *= 0.35;
    this.vel.z *= 0.35;
    this.vel.y = Math.min(this.vel.y, -46.0);

    _v1.set(this.pos.x, this.pos.y + 16.0, this.pos.z);
    for (let k = 0; k < 18; k++) {
      this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 22, 12 + Math.random() * 12, 0.85, 0.1, 0.38, 1.0);
    }
    for (let k = 0; k < 12; k++) {
      this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 12, 8 + Math.random() * 8, 3.4, 12.0, 1.6, 0.62);
    }
    this.audio.playIceForm(1.05);
    this.camShake = Math.max(this.camShake, 0.45);
    this.pushHud();
  }

  private spawnDiamondShatterChunk(origin: THREE.Vector3, impulseDir?: THREE.Vector3, speedScale = 1.0) {
    if (
      !this.sharedDiamondChunkGeo ||
      !this.sharedDiamondChunkPrismGeo ||
      !this.sharedDiamondChunkMat ||
      !this.sharedDiamondChunkBrightMat
    ) {
      return;
    }
    if (this.limbDebris.length > 140) return;
    const usePrism = Math.random() < 0.45;
    const mesh = new THREE.Mesh(
      usePrism ? this.sharedDiamondChunkPrismGeo : this.sharedDiamondChunkGeo,
      Math.random() < 0.42 ? this.sharedDiamondChunkBrightMat : this.sharedDiamondChunkMat
    );
    const sc = (0.45 + Math.random() * 1.15) * (usePrism ? 0.95 : 1.05);
    mesh.scale.set(
      sc * (0.7 + Math.random() * 0.65),
      sc * (0.65 + Math.random() * 0.95),
      sc * (0.6 + Math.random() * 0.65)
    );
    const pos = origin.clone();
    mesh.position.copy(pos);
    this.scene.add(mesh);
    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * 18 * speedScale,
      (3.5 + Math.random() * 9.5) * speedScale,
      (Math.random() - 0.5) * 18 * speedScale
    );
    if (impulseDir) vel.addScaledVector(impulseDir, (6 + Math.random() * 11) * speedScale);
    this.limbDebris.push({
      mesh,
      pos,
      vel,
      rotVel: new THREE.Vector3(
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16
      ),
      age: 0,
      life: 2.8 + Math.random() * 2.2,
    });
  }

  private buildCrystalEnvironment(origin: THREE.Vector3) {
    this.clearCrystalEnvironment();
    this.crystalEnvGroup.position.set(origin.x, 0, origin.z);
    this.crystalEnvGroup.visible = true;

    const diamondMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      emissive: '#0284c7',
      emissiveIntensity: 0.24,
      roughness: 0.04,
      metalness: 0.6,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.9,
    });
    const diamondBrightMat = new THREE.MeshPhysicalMaterial({
      color: '#f0f9ff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.36,
      roughness: 0.03,
      metalness: 0.66,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.94,
    });
    const diamondDeepMat = new THREE.MeshPhysicalMaterial({
      color: '#7dd3fc',
      emissive: '#0369a1',
      emissiveIntensity: 0.2,
      roughness: 0.06,
      metalness: 0.56,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.92,
    });

    // Shared tumbling chunk resources kept alive while debris finishes bouncing (disposed in engine.dispose())
    if (!this.sharedDiamondChunkGeo) {
      this.sharedDiamondChunkGeo = new THREE.OctahedronGeometry(0.95, 0);
      this.sharedDiamondChunkPrismGeo = new THREE.BoxGeometry(1.15, 0.85, 1.35);
      this.sharedDiamondChunkMat = new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        emissive: '#0284c7',
        emissiveIntensity: 0.3,
        roughness: 0.04,
        metalness: 0.64,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        reflectivity: 1.0,
        transparent: true,
        opacity: 0.92,
      });
      this.sharedDiamondChunkBrightMat = new THREE.MeshPhysicalMaterial({
        color: '#f0f9ff',
        emissive: '#7dd3fc',
        emissiveIntensity: 0.45,
        roughness: 0.03,
        metalness: 0.7,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        reflectivity: 1.0,
      });
    }

    // 1. Layered beveled octagonal diamond ground base plates spreading WIDE around the 30m Titan!
    const ringSpecs = [
      { rTop: 13.5, rBot: 16.0, h: 0.65, delay: 0.0, mat: diamondBrightMat },
      { rTop: 22.5, rBot: 25.5, h: 0.48, delay: 0.16, mat: diamondMat },
      { rTop: 31.5, rBot: 35.0, h: 0.34, delay: 0.34, mat: diamondDeepMat },
    ];
    for (const rs of ringSpecs) {
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(rs.rTop, rs.rBot, rs.h, 10),
        rs.mat.clone()
      );
      plate.position.set(0, rs.h * 0.5, 0);
      plate.rotation.y = Math.random() * Math.PI;
      plate.scale.set(0.01, 0.01, 0.01);
      this.crystalEnvGroup.add(plate);
      this.crystalAnimState.basePlates.push({
        mesh: plate,
        delay: rs.delay,
        maxScale: 1.0,
        maxY: rs.h * 0.5,
      });
    }

    // 2. Wide layered flat/faceted diamond glacier slabs fanning outward over the ground (NO spiky cone ring!)
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
      const dist = 10.0 + (i % 3) * 8.0 + Math.random() * 3.8;
      const w = 4.5 + Math.random() * 4.2;
      const d = 5.4 + Math.random() * 5.2;
      const h = 0.75 + Math.max(0, 1 - dist / 33.0) * 2.1 + Math.random() * 0.9;
      const slabGeo = new THREE.BoxGeometry(w, h, d);
      slabGeo.translate(0, h * 0.5, 0);
      const slab = new THREE.Mesh(
        slabGeo,
        (i % 3 === 0 ? diamondBrightMat : i % 3 === 1 ? diamondMat : diamondDeepMat).clone()
      );
      slab.position.set(Math.cos(a) * dist, -0.05, Math.sin(a) * dist);
      slab.rotation.y = a + (Math.random() - 0.5) * 0.4;
      slab.rotation.x = (Math.random() - 0.5) * 0.16;
      slab.rotation.z = (Math.random() - 0.5) * 0.14;
      slab.scale.set(0.01, 0.01, 0.01);
      this.crystalEnvGroup.add(slab);
      this.crystalAnimState.groundSlabs.push({
        mesh: slab,
        delay: 0.18 + (dist / 33.0) * 1.05,
        maxScale: 1.0,
        baseY: -0.05,
        dist,
        angle: a,
      });
    }

    // 3. Smart Pillar / Wall Sealing Logic (strictly role-aware so invisible human towers NEVER interfere!):
    //    - 0 nearby pillars -> freeze ONLY the ground and the Titan itself.
    //    - 1 nearby pillar  -> shoot fast crystal beam straight to it, then fill that gap upward into a wall.
    //    - 2 nearby pillars -> shoot 2 thin UNFILLED beams (Titan -> L, Titan -> R) WITHOUT filling,
    //                          then shoot 2 NEW beams simultaneously from L & R racing toward each other
    //                          until they touch in the middle, then fill ONLY the gap between L & R upward!
    //    - 3+ nearby pillars-> prune occluded far pillars along the same ray, sort radially around the Titan,
    //                          shoot thin unfilled tether beams to each, link smart neighboring outer pairs
    //                          (closed room when encircling, open curved wall when lined in front) via dual
    //                          meeting beams from both sides -> fuse spark -> fill ONLY outer wall edges from center outward!
    const closestPointOnBox = (px: number, pz: number, col: TowerCollider) => ({
      x: THREE.MathUtils.clamp(px, col.x - col.halfW, col.x + col.halfW),
      z: THREE.MathUtils.clamp(pz, col.z - col.halfD, col.z + col.halfD),
    });

    const angularDiff = (a: number, b: number) => {
      let d = Math.abs(a - b);
      while (d > Math.PI) d = Math.abs(d - Math.PI * 2);
      return d;
    };

    const getFacingPoints = (colA: TowerCollider, colB: TowerCollider) => {
      const aPt = closestPointOnBox(colB.x, colB.z, colA);
      const bPt = closestPointOnBox(colA.x, colA.z, colB);
      return {
        ax: aPt.x - origin.x,
        az: aPt.z - origin.z,
        bx: bPt.x - origin.x,
        bz: bPt.z - origin.z,
        midX: (aPt.x + bPt.x) * 0.5 - origin.x,
        midZ: (aPt.z + bPt.z) * 0.5 - origin.z,
        worldMidX: (aPt.x + bPt.x) * 0.5,
        worldMidZ: (aPt.z + bPt.z) * 0.5,
        len: Math.hypot(bPt.x - aPt.x, bPt.z - aPt.z),
      };
    };

    interface PillarCandidate {
      col: TowerCollider;
      tx: number;
      tz: number;
      dx: number;
      dz: number;
      dist: number;
      angle: number;
      wallY: number;
    }

    const nearbyTargets: PillarCandidate[] = [];
    const SEARCH_RADIUS = 72.0;
    for (let i = 0; i < this.world.colliders.length; i++) {
      const col = this.world.colliders[i];
      if (col.id === this.CRYSTAL_COLLIDER_ID || col.id.startsWith(this.CRYSTAL_BRIDGE_COLLIDER_ID)) continue;
      const isTitanObstacle = col.id === 'height-ruler-wall-60m' || col.id.startsWith('titan-pillar-');
      const isArenaTower = col.id.startsWith('mindless-tower-');
      if (this.role === 'shifter' && !isTitanObstacle && !isArenaTower) continue;
      if (this.role === 'human' && isTitanObstacle) continue;

      const cp = closestPointOnBox(origin.x, origin.z, col);
      const dx = cp.x - origin.x;
      const dz = cp.z - origin.z;
      const d = Math.hypot(dx, dz);
      if (d > 2.2 && d < SEARCH_RADIUS) {
        nearbyTargets.push({
          col,
          tx: cp.x,
          tz: cp.z,
          dx,
          dz,
          dist: d,
          angle: Math.atan2(dz, dx),
          wallY: Math.min(36.0, Math.max(22.0, col.height * 0.78)),
        });
      }
    }

    // Sort nearest first and prune far pillars occluded directly behind a closer pillar
    nearbyTargets.sort((a, b) => a.dist - b.dist);
    const pillars: PillarCandidate[] = [];
    for (let i = 0; i < nearbyTargets.length && pillars.length < 10; i++) {
      const cand = nearbyTargets[i];
      const occluded = pillars.some(
        (kept) => angularDiff(cand.angle, kept.angle) < 0.34 && cand.dist > kept.dist + 8.0
      );
      if (!occluded) pillars.push(cand);
    }

    const addBeamSegment = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      y: number,
      w: number,
      h: number,
      delay: number,
      duration: number,
      mat: THREE.MeshPhysicalMaterial
    ) => {
      const sdx = x2 - x1;
      const sdz = z2 - z1;
      const sLen = Math.max(0.8, Math.hypot(sdx, sdz));
      const sAng = Math.atan2(sdx, sdz);
      const bGeo = new THREE.BoxGeometry(w, h, 1.0);
      bGeo.translate(0, 0, 0.5);
      const beam = new THREE.Mesh(bGeo, mat.clone());
      beam.position.set(x1, y, z1);
      beam.rotation.y = sAng;
      beam.scale.set(1, 1, 0.01);
      this.crystalEnvGroup.add(beam);
      this.crystalAnimState.bridgeBeams.push({
        mesh: beam,
        targetLen: sLen + 0.35,
        baseY: y,
        delay,
        duration,
      });
    };

    const addCurtainWallEdge = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      edgeWallY: number,
      startDelay: number,
      edgeIndex: number,
      fromCenterOut: boolean
    ) => {
      const edx = x2 - x1;
      const edz = z2 - z1;
      const eLen = Math.max(2.0, Math.hypot(edx, edz));
      const eAng = Math.atan2(edx, edz);
      const pillarStep = 2.8;
      const count = Math.max(2, Math.ceil(eLen / pillarStep) + 1);
      for (let p = 0; p < count; p++) {
        const frac = p / Math.max(1, count - 1);
        const px = x1 + edx * frac;
        const pz = z1 + edz * frac;
        const edgeDip = Math.abs(frac - 0.5) * 2;
        const targetH = Math.max(
          10.5,
          edgeWallY * (0.82 + edgeDip * 0.16) + (p % 2 === 0 ? 1.0 : -0.6)
        );
        const pw = 2.9 + (p % 2) * 0.45;
        const pd = 2.8 + ((p + 1) % 2) * 0.45;
        const pGeo = new THREE.BoxGeometry(pw, 1.0, pd);
        pGeo.translate(0, 0.5, 0);
        const pillar = new THREE.Mesh(
          pGeo,
          (p % 3 === 0 ? diamondBrightMat : p % 2 === 0 ? diamondMat : diamondDeepMat).clone()
        );
        pillar.position.set(px, 0, pz);
        pillar.rotation.y = eAng + (p % 2 === 0 ? 0.05 : -0.05);
        pillar.scale.set(1, 0.001, 1);
        this.crystalEnvGroup.add(pillar);
        const orderDelay = fromCenterOut ? Math.abs(frac - 0.5) * 0.55 : frac * 0.48;
        this.crystalAnimState.curtainPillars.push({
          mesh: pillar,
          delay: startDelay + orderDelay,
          targetH,
          worldPos: new THREE.Vector3(origin.x + px, 0, origin.z + pz),
          collapseOrder: 1.0 - Math.abs(frac - 0.5) * 0.65,
        });
      }
      // Push tightly overlapping solid AABB collider chunks along outer wall so it truly blocks passage!
      const colSegLen = 3.0;
      const colSteps = Math.max(1, Math.ceil(eLen / colSegLen));
      for (let c = 0; c < colSteps; c++) {
        const f = (c + 0.5) / colSteps;
        this.world.colliders.push({
          id: `${this.CRYSTAL_BRIDGE_COLLIDER_ID}-${edgeIndex}-${c}`,
          x: origin.x + x1 + edx * f,
          z: origin.z + z1 + edz * f,
          halfW: 3.1,
          halfD: 3.1,
          height: edgeWallY + 6.0,
        });
      }
    };

    const addMeetingEdge = (
      a: PillarCandidate,
      b: PillarCandidate,
      perimDelay: number,
      edgeIndex: number
    ) => {
      const fp = getFacingPoints(a.col, b.col);
      const beamDur = 0.46;
      const edgeWallY = Math.max(a.wallY, b.wallY);
      // Lower primary meeting beam pair: one races from pillar A -> mid, the other from pillar B -> mid!
      addBeamSegment(fp.ax, fp.az, fp.midX, fp.midZ, 5.0, 2.3, 1.9, perimDelay, beamDur, diamondBrightMat);
      addBeamSegment(fp.bx, fp.bz, fp.midX, fp.midZ, 5.0, 2.3, 1.9, perimDelay, beamDur, diamondBrightMat);
      // Upper reinforcing meeting beam pair slightly behind!
      addBeamSegment(fp.ax, fp.az, fp.midX, fp.midZ, 10.2, 1.8, 1.6, perimDelay + 0.08, beamDur, diamondMat);
      addBeamSegment(fp.bx, fp.bz, fp.midX, fp.midZ, 10.2, 1.8, 1.6, perimDelay + 0.08, beamDur, diamondMat);
      // Spark + shockwave event right when the two opposing beams collide in the middle!
      this.crystalAnimState.meetEvents.push({
        pos: new THREE.Vector3(fp.worldMidX, 5.5, fp.worldMidZ),
        triggerDelay: perimDelay + beamDur * 0.94,
        fired: false,
      });
      // ONLY AFTER the two beams touch in the middle, fill the curtain wall strictly between the two pillars from center outward!
      addCurtainWallEdge(fp.ax, fp.az, fp.bx, fp.bz, edgeWallY, perimDelay + beamDur + 0.06, edgeIndex, true);
    };

    if (pillars.length === 1) {
      // Case 1: Single pillar -> fast beam to pillar face, impact burst, then fill that single gap bottom-up!
      const p0 = pillars[0];
      const beamDur = 0.42;
      const beamDelay = 0.2;
      this.crystalAnimState.wallHitPos = new THREE.Vector3(p0.tx, Math.min(12.0, p0.wallY * 0.4), p0.tz);
      this.crystalAnimState.anchorHits.push({
        pos: new THREE.Vector3(p0.tx, 5.0, p0.tz),
        triggerDelay: beamDelay + beamDur * 0.95,
        fired: false,
      });
      addBeamSegment(0, 0, p0.dx, p0.dz, 4.4, 3.6, 2.8, beamDelay, beamDur, diamondBrightMat);
      addBeamSegment(0, 0, p0.dx, p0.dz, 9.0, 2.4, 2.2, beamDelay + 0.08, beamDur, diamondMat);
      addCurtainWallEdge(0, 0, p0.dx, p0.dz, p0.wallY, beamDelay + beamDur + 0.08, 0, false);
    } else if (pillars.length === 2) {
      // Case 2: Two pillars ->
      //  1) Send 2 thin UNFILLED beams (Titan -> Right, Titan -> Left)
      //  2) Send 2 NEW beams from Right & Left pillars racing to touch in the middle
      //  3) ONLY after they touch, fill ONLY the wall gap between the 2 pillars!
      const [pA, pB] = pillars;
      const tetherDelay = 0.16;
      const tetherDur = 0.42;
      this.crystalAnimState.wallHitPos = new THREE.Vector3(pA.tx, 6.0, pA.tz);
      this.crystalAnimState.anchorHits.push(
        { pos: new THREE.Vector3(pA.tx, 4.8, pA.tz), triggerDelay: tetherDelay + tetherDur * 0.94, fired: false },
        { pos: new THREE.Vector3(pB.tx, 4.8, pB.tz), triggerDelay: tetherDelay + tetherDur * 0.94, fired: false }
      );
      addBeamSegment(0, 0, pA.dx, pA.dz, 4.6, 1.55, 1.3, tetherDelay, tetherDur, diamondBrightMat);
      addBeamSegment(0, 0, pB.dx, pB.dz, 4.6, 1.55, 1.3, tetherDelay, tetherDur, diamondBrightMat);

      const fp = getFacingPoints(pA.col, pB.col);
      if (fp.len <= 135.0) {
        addMeetingEdge(pA, pB, tetherDelay + tetherDur + 0.12, 0);
      }
    } else if (pillars.length >= 3) {
      // Case 3+: Smart Room / Curved Wall Network
      pillars.sort((a, b) => a.angle - b.angle);
      const p0 = pillars[0];
      this.crystalAnimState.wallHitPos = new THREE.Vector3(p0.tx, 6.0, p0.tz);

      // Step 1: Send thin UNFILLED tether beams from the Titan to every selected pillar
      const tetherDur = 0.4;
      let maxTetherDone = 0;
      for (let i = 0; i < pillars.length; i++) {
        const pk = pillars[i];
        const td = 0.14 + i * 0.045;
        maxTetherDone = Math.max(maxTetherDone, td + tetherDur);
        addBeamSegment(0, 0, pk.dx, pk.dz, 4.2 + (i % 2) * 2.0, 1.45, 1.2, td, tetherDur, diamondBrightMat);
        this.crystalAnimState.anchorHits.push({
          pos: new THREE.Vector3(pk.tx, 4.6 + (i % 2) * 1.8, pk.tz),
          triggerDelay: td + tetherDur * 0.94,
          fired: false,
        });
      }

      // Step 2: Smart edge selection — connect adjacent pillars around the Titan if they're close & not spanning an open back gap!
      const connectedIndices: number[] = [];
      let closestIdx = 0;
      let closestEdgeLen = Infinity;
      for (let i = 0; i < pillars.length; i++) {
        const a = pillars[i];
        const b = pillars[(i + 1) % pillars.length];
        const fp = getFacingPoints(a.col, b.col);
        if (fp.len < closestEdgeLen) {
          closestEdgeLen = fp.len;
          closestIdx = i;
        }
        let dAng = b.angle - a.angle;
        if (dAng < 0) dAng += Math.PI * 2;
        if (fp.len <= 105.0 && dAng <= Math.PI * 0.88) {
          connectedIndices.push(i);
        }
      }
      if (connectedIndices.length === 0) connectedIndices.push(closestIdx);

      // Step 3 & 4: Dual meeting beams from both pillars -> fusion spark -> outer wall fill upward from center outward!
      const baseMeetingDelay = maxTetherDone + 0.1;
      for (let k = 0; k < connectedIndices.length; k++) {
        const idx = connectedIndices[k];
        const a = pillars[idx];
        const b = pillars[(idx + 1) % pillars.length];
        addMeetingEdge(a, b, baseMeetingDelay + k * 0.08, k);
      }
    }

    // Add solid unpassable 30m Titan statue wall collider!
    this.world.colliders.push({
      id: this.CRYSTAL_COLLIDER_ID,
      x: origin.x,
      z: origin.z,
      halfW: 11.2,
      halfD: 11.2,
      height: 36.0,
    });
    this.mindlessStaticColliders = null;
    diamondMat.dispose();
    diamondBrightMat.dispose();
    diamondDeepMat.dispose();
  }

  private triggerTitanCrystalFreeze() {
    if (this.role !== 'shifter' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.crystalFreezeSeqActive) return;
    // In midair/sky, Z is strictly protective skyfall ice/crystal shield (NO walls or ground freeze!)
    if (!this.grounded && (this.titanFreeFalling || (this.pos.y > 10 && this.vel.y < -10))) {
      if (this.titanType === 'armored') {
        this.setHardeningMsg('المدرّع لا يصنع كريستالة — جسده هو الدرع!');
        return;
      }
      this.triggerTitanFallCrystal();
      return;
    }
    this.titanHardened = false;
    this.titanHardeningTimer = 0;
    this.titanHardeningAnim = 0;
    this.titanBlocking = false;
    this.titanAttackAction = 'none';
    this.crystalFreezeSeqActive = true;
    this.crystalFreezeSeqTimer = 0;
    this.crystalFreezeSparkTimer = 0;
    this.crystalStatueTitanType = this.titanType;
    this.vel.set(0, 0, 0);
    // Freeze exact pose snapshot (works even if fallen, injured, crawling, or regenerating — halts regeneration!)
    this.crystalStatuePos.copy(this.pos);
    this.crystalStatueYaw = this.playerYaw;
    this.crystalStatuePartStates = {};
    const keys = Object.keys(this.titanParts) as TitanPartKey[];
    for (const k of keys) this.crystalStatuePartStates[k] = this.titanParts[k].state;
    const pen = this.getTitanMovePenalty();
    this.crystalStatueCrawling = pen.crawling;
    this.crystalStatueFaceDamaged = this.titanFaceDamaged;
    this.crystalStatueExploded = this.titanCarcassExploded;
    this.crystalStatueKneel = 1;
    this.audio.playIceForm(1.2);
    this.pushHud();
  }

  private finalizeCrystalFreezeStatue() {
    this.crystalFreezeSeqActive = false;
    this.crystalStatueActive = true;
    this.crystalStatueAge = 0;
    // Hand off seamlessly at 0.23 (BEFORE nape!) so the statue finishes freezing outward over the full body!
    this.crystalStatueFreezeWave = this.CRYSTAL_EJECT_WAVE;
    this.crystalStatueExpandAge = 0;
    this.crystalShatterFxTimer = 0;
    this.crystalShatterChunkTimer = 0;
    const activeFrozen = this.crystalStatueTitanType === 'female' ? this.frozenFemaleTitan : this.frozenTitan;
    this.frozenTitan.root.visible = this.crystalStatueTitanType !== 'female';
    this.frozenFemaleTitan.root.visible = this.crystalStatueTitanType === 'female';
    activeFrozen.root.position.copy(this.crystalStatuePos);
    activeFrozen.root.rotation.y = this.crystalStatueYaw;
    this.buildCrystalEnvironment(this.crystalStatuePos);
    this.titan.root.visible = false;
    this.carcassActive = false;

    // Immediately eject the human player cleanly out behind the STILL-UNFROZEN 30m nape!
    const backX = Math.sin(this.crystalStatueYaw);
    const backZ = Math.cos(this.crystalStatueYaw);
    this.pos.set(
      this.crystalStatuePos.x + backX * 15.5,
      Math.max(24.5, this.crystalStatuePos.y + 24.5),
      this.crystalStatuePos.z + backZ * 15.5
    );
    this.vel.set(backX * 18, 17.0, backZ * 18);
    this.grounded = false;
    this.titanPhase = 'cooldown';
    this.titanPhaseTimer = 0;
    this.titanCooldown = this.SHIFTER_REGEN_DURATION;
    this.scout.root.visible = true;
    this.scout.root.position.copy(this.pos);
    this.scoutPilotMode = 'none';
    this.shifterMarksOpacity = 1.0;
    this.audio.playIceForm(1.0);
    this.camShake = Math.max(this.camShake, 0.72);
    this.spawnShockwave(this.crystalStatuePos, _worldUp, 5.0, 44.0, 0.65, '#bae6fd');
    this.pushHud();
  }

  private triggerTitanRoarAbility() {
    if (this.role !== 'shifter' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.crystalFreezeSeqActive || this.titanRoarCooldown > 0) return;
    this.titanRoarCooldown = this.TITAN_ROAR_COOLDOWN;
    this.titanRoarIntense = this.titanType === 'female' && this.femaleJawTear > 0.25;
    if (this.titanRoarIntense) {
      // Keep cheeks ripped wide open throughout the enhanced piercing scream!
      this.femaleJawTear = Math.max(this.femaleJawTear, 0.96);
      this.femaleJawTearHoldTimer = Math.max(this.femaleJawTearHoldTimer, 1.4);
    }
    this.titanRoarAbilityTimer = this.TITAN_ROAR_DURATION;
    this.titanRoarWavePulse = this.titanRoarIntense ? 0.05 : 0.08;
    this.titanRoarDistort = this.titanRoarIntense ? 1.35 : 1.0;
    this.playActiveTitanRoar(this.TITAN_ROAR_DURATION, this.titanRoarIntense);
    this.camShake = Math.max(this.camShake, this.titanRoarIntense ? 2.15 : 1.45);

    // Roar immediately heals Titan HP and accelerates active limb regeneration!
    this.titanHp = Math.min(this.getTitanMaxHp(), this.titanHp + (this.titanRoarIntense ? 3400 : 2800));
    const tKeys = Object.keys(this.titanParts) as TitanPartKey[];
    for (const k of tKeys) {
      if (this.titanParts[k].state === 'regenerating') {
        this.titanRegenTimers[k] = (this.titanRegenTimers[k] ?? 0) + 5.0;
      }
    }

    this.titan.root.updateMatrixWorld(true);
    this.titan.mouthSocket.getWorldPosition(_v1);
    this._arcStart.set(-Math.sin(this.playerYaw), 0.14, -Math.cos(this.playerYaw)).normalize();
    this.spawnShockwave(
      _v1,
      this._arcStart,
      this.titanRoarIntense ? 4.2 : 3.2,
      this.titanRoarIntense ? 96.0 : 68.0,
      this.titanRoarIntense ? 1.08 : 0.96,
      this.titanRoarIntense ? '#fecdd3' : '#fef08a',
      true
    );
    const roarSteamCnt = this.titanRoarIntense ? 28 : 20;
    for (let i = 0; i < roarSteamCnt; i++) {
      this.spawnSprite(
        this.titanSteamSprites,
        _v1,
        this._arcStart,
        this.titanRoarIntense ? 19.0 : 14.0,
        (this.titanRoarIntense ? 30 : 22) + Math.random() * 14,
        3.2,
        18.0,
        2.5,
        0.66
      );
    }

    // Female Titan Scream emits bio-electric lightning arcs around her jaw/throat/chest!
    if (this.titanType === 'female') {
      const arcCount = this.titanRoarIntense ? 9 : 6;
      for (let k = 0; k < arcCount; k++) {
        this._arcEnd.set(
          _v1.x + (Math.random() - 0.5) * 4.5,
          _v1.y + (Math.random() - 0.5) * 4.0,
          _v1.z + (Math.random() - 0.5) * 4.5
        );
        this._arcStart.set(
          _v1.x + (Math.random() - 0.5) * 14.0,
          _v1.y + (Math.random() - 0.5) * 11.0,
          _v1.z + (Math.random() - 0.5) * 14.0
        );
        this.lightning.spawnArc(this._arcStart, this._arcEnd, {
          width: this.titanRoarIntense ? 0.2 : 0.14,
          jitter: 0.72,
          segments: 8,
          branches: 2,
          life: 0.26,
          colorGlow: this.titanRoarIntense ? '#fda4af' : '#bae6fd',
        });
        this.spawnSprite(this.blueSparkSprites, this._arcEnd, _worldUp, 14, 10 + Math.random() * 12, 0.72, 0.1, 0.34, 0.98);
      }
    }

    const roarRange = this.titanRoarIntense ? 128.0 : 95.0;
    const femaleLureRange = this.titanType === 'female' ? (this.titanRoarIntense ? 850.0 : 650.0) : 0;
    // Sonic roar stun/damage affects HUMAN targets and Mindless Titans (NEVER normal/shifter Titans!)
    if (this.targetState === 'idle') {
      const dist = Math.hypot(this.targetPos.x - _v1.x, this.targetPos.z - _v1.z);
      if (dist <= roarRange) {
        this.targetStunTimer = this.titanRoarIntense ? 4.8 : 3.6;
        this.targetVel.set(0, 0, 0);
        this.spawnBloodDrop(this.targetPos, 3.0, 2.0);
        this.spawnTitanDebrisBurst(this.targetPos, this.titanRoarIntense ? 12 : 8, 0.55);
      }
    }
    for (let i = 0; i < this.mindlessTitans.length; i++) {
      const mt = this.mindlessTitans[i];
      if (mt.aiState === 'dying' || mt.aiState === 'dead') continue;
      const d = Math.hypot(mt.pos.x - _v1.x, mt.pos.z - _v1.z);
      if (d <= roarRange + 3.0) {
        if (mt.aiState === 'grabbing' && this.mindlessGrabberId === mt.id) {
          this.playerGrabbed = false;
          this.playerGrabIsMindless = false;
          this.mindlessGrabberId = null;
        }
        mt.aiState = 'stunned';
        mt.stunTimer = 4.6;
        mt.alerted = true;
        if (this.titanType === 'female') {
          mt.screamLureTimer = 28.0;
          if (!mt.screamLurePos) mt.screamLurePos = new THREE.Vector3(_v1.x, 0, _v1.z);
          else mt.screamLurePos.set(_v1.x, 0, _v1.z);
        }
        this.spawnSprite(this.titanSteamSprites, mt.pos, _worldUp, 6, 8, 2.4, 10, 1.8, 0.6);
      } else if (this.titanType === 'female' && d <= femaleLureRange) {
        // Female Titan Scream attracts even unalerted mindless titans from VERY far away, ignoring walls!
        mt.alerted = true;
        mt.screamLureTimer = 28.0;
        if (!mt.screamLurePos) mt.screamLurePos = new THREE.Vector3(_v1.x, 0, _v1.z);
        else mt.screamLurePos.set(_v1.x, 0, _v1.z);
      }
    }
    this.pushHud();
  }

  /** Fast 2D segment-vs-AABB line-of-sight check so Mindless Titans cannot see through walls/buildings! */
  private hasMindlessLOS(
    ax: number,
    az: number,
    eyeY: number,
    bx: number,
    bz: number,
    targetY: number
  ): boolean {
    return hasSegmentLineOfSight2D(
      this.world.colliders,
      ax,
      az,
      eyeY,
      bx,
      bz,
      targetY,
      this.crystalStatueActive,
      this.CRYSTAL_COLLIDER_ID,
      this.CRYSTAL_BRIDGE_COLLIDER_ID
    );
  }

  // ── Mindless & Abnormal Titan Testing Arena Public API & Helpers ──
  public enterMindlessArena() {
    this.mindlessArenaActive = true;
    this.clearMindlessTitans();
    // Spawn 3 Mindless + 2 Abnormal Titans cleanly spaced across the arena
    const center = this.world.mindlessArenaCenter;
    this.spawnMindlessTitan(true);
    for (let i = 0; i < 2; i++) {
      const ang = (i * Math.PI * 2) / 4 + 0.3;
      const dist = 44 + Math.random() * 20;
      this.spawnMindlessTitanAt(center.x + Math.cos(ang) * dist, center.z + Math.sin(ang) * dist, 0, 'mindless');
    }
    for (let i = 0; i < 2; i++) {
      const ang = ((i + 2) * Math.PI * 2) / 4 + 0.55;
      const dist = 48 + Math.random() * 22;
      this.spawnMindlessTitanAt(center.x + Math.cos(ang) * dist, center.z + Math.sin(ang) * dist, 0, 'abnormal');
    }
    this.resetPlayer();
    this.pushHud();
  }

  public exitMindlessArena() {
    this.mindlessArenaActive = false;
    this.clearMindlessTitans();
    this.playerGrabbed = false;
    this.playerGrabIsMindless = false;
    this.mindlessGrabberId = null;
    this.resetPlayer();
    this.pushHud();
  }

  public clearMindlessTitans() {
    if (this.leftHook.mindlessTitanId !== null) this.releaseHook(this.leftHook, false);
    if (this.rightHook.mindlessTitanId !== null) this.releaseHook(this.rightHook, false);
    for (const mt of this.mindlessTitans) {
      this.scene.remove(mt.root);
      disposeMindlessTitan(mt);
    }
    this.mindlessTitans = [];
  }

  public clearLivingMindlessTitans() {
    this.clearMindlessTitans();
    this.playerGrabbed = false;
    this.playerGrabIsMindless = false;
    this.mindlessGrabberId = null;
    this.mindlessGrabTimer = 0;
    this.pushHud();
  }

  private spawnMindlessTitanAt(
    sx: number,
    sz: number,
    sy = 0,
    species: TitanSpecies = 'mindless',
    forcedBehavior?: AbnormalBehavior
  ) {
    const mt = createMindlessTitan(this.nextMindlessId++, new THREE.Vector3(sx, sy, sz), undefined, species, forcedBehavior);
    this.scene.add(mt.root);
    this.mindlessTitans.push(mt);
    this.spawnSprite(this.titanSteamSprites, mt.pos, _worldUp, 12, 10, 3.8, 16.0, 2.2, 0.72);
    return mt;
  }

  public spawnMindlessTitan(atArenaCenter = false) {
    const center = this.world.mindlessArenaCenter;
    let sx = center.x;
    let sz = center.z;
    if (!atArenaCenter) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 18 + Math.random() * 58;
      sx = center.x + Math.cos(ang) * dist;
      sz = center.z + Math.sin(ang) * dist;
    }
    if (this.getLivingMindlessCount() >= this.tuning.titanLimit) return;
    this.spawnMindlessTitanAt(sx, sz, 0, 'mindless');
    this.audio.playTitanSteamBurst();
    this.pushHud();
  }

  private getLivingMindlessCount(): number {
    let c = 0;
    for (let i = 0; i < this.mindlessTitans.length; i++) {
      const st = this.mindlessTitans[i].aiState;
      if (st !== 'dying' && st !== 'dead') c++;
    }
    return c;
  }

  public spawnMindlessBatch(count = 3) {
    const center = this.world.mindlessArenaCenter;
    const avail = Math.max(0, this.tuning.titanLimit - this.getLivingMindlessCount());
    const toSpawn = Math.min(count, avail);
    if (toSpawn <= 0) return;
    for (let i = 0; i < toSpawn; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 22 + Math.random() * 56;
      this.spawnMindlessTitanAt(center.x + Math.cos(ang) * dist, center.z + Math.sin(ang) * dist, 0, 'mindless');
    }
    this.audio.playTitanSteamBurst();
    this.pushHud();
  }

  public spawnAbnormalTitan(forcedBehavior?: AbnormalBehavior) {
    if (this.getLivingMindlessCount() >= this.tuning.titanLimit) return;
    const center = this.world.mindlessArenaCenter;
    const ang = Math.random() * Math.PI * 2;
    const dist = 28 + Math.random() * 48;
    const sx = center.x + Math.cos(ang) * dist;
    const sz = center.z + Math.sin(ang) * dist;
    this.spawnMindlessTitanAt(sx, sz, 0, 'abnormal', forcedBehavior);
    this.audio.playTitanSteamBurst();
    this.pushHud();
  }

  public spawnAbnormalBatch(count = 3) {
    const center = this.world.mindlessArenaCenter;
    const avail = Math.max(0, this.tuning.titanLimit - this.getLivingMindlessCount());
    const toSpawn = Math.min(count, avail);
    if (toSpawn <= 0) return;
    for (let i = 0; i < toSpawn; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 26 + Math.random() * 52;
      this.spawnMindlessTitanAt(center.x + Math.cos(ang) * dist, center.z + Math.sin(ang) * dist, 0, 'abnormal');
    }
    this.audio.playTitanSteamBurst();
    this.pushHud();
  }

  private spawnHeavyTitanSlashFx(hitPos: THREE.Vector3, isKill: boolean) {
    // 1. Crisp directional slash flash shockwave rings
    this.camera.getWorldDirection(_camForward);
    _camRight.crossVectors(_camForward, _worldUp).normalize();
    _v5.copy(_camRight).addScaledVector(_worldUp, isKill ? 0.5 : -0.45).normalize();
    this.spawnShockwave(hitPos, _v5, isKill ? 1.4 : 1.0, isKill ? 18.0 : 12.5, 0.24, '#ffffff');
    this.spawnShockwave(hitPos, _camForward, isKill ? 1.1 : 0.8, isKill ? 14.0 : 9.5, 0.22, '#ef4444');

    // 2. Heavy crimson blood fountain spraying outward
    const bloodBursts = isKill ? 5 : 3;
    for (let b = 0; b < bloodBursts; b++) {
      this.spawnBloodDrop(hitPos, 11.0 + Math.random() * 6.0, isKill ? 4.2 : 3.2);
    }

    // 3. Hot steel sparks + billowing white Titan steam
    for (let k = 0; k < (isKill ? 18 : 12); k++) {
      this.spawnSprite(this.sparkSprites, hitPos, _worldUp, 24, 14 + Math.random() * 14, 0.72, 0.08, 0.34, 1.0);
    }
    for (let k = 0; k < (isKill ? 14 : 8); k++) {
      this.spawnSprite(this.titanSteamSprites, hitPos, _worldUp, 7.5, 8.5 + Math.random() * 6, 2.2, isKill ? 13.0 : 9.5, 1.9, 0.76);
    }

    // 4. Punchy blast light flash, heavy crunch audio, directional camera punch, & micro-hitstop freeze-frame!
    this.blastLight.color.set('#fca5a5');
    this.blastLight.position.copy(hitPos);
    this.blastLightIntensity = isKill ? 14.0 : 8.5;
    this.audio.playSwordSlash(true);
    this.audio.playDummyHit();
    this.camShake = Math.max(this.camShake, isKill ? 0.82 : 0.52);
    this.hitstopTimer = Math.max(this.hitstopTimer, isKill ? 0.068 : 0.044);
  }

  private blindMindlessTitan(mt: MindlessTitanInstance) {
    if (mt.aiState === 'dying' || mt.aiState === 'dead') return;
    mt.blindTimer = 10.0;
    mt.bloodyEyeOverlay.visible = true;
    mt.alerted = true;
    mt.hitFlashTimer = 0.35;
    if (mt.aiState === 'grabWindup') {
      mt.aiState = 'stunned';
      mt.stunTimer = 2.4;
    }
    mt.root.updateMatrixWorld(true);
    mt.faceSocket.getWorldPosition(_v1);
    this.spawnHeavyTitanSlashFx(_v1, false);
    this.spawnTitanDebrisBurst(_v1, 8, 0.45 * Math.min(1.4, mt.scale * 0.5));
  }

  private severMindlessPart(mt: MindlessTitanInstance, partKey: MindlessPartKey) {
    const part = mt.parts[partKey];
    if (!part || part.state === 'severed') return;
    part.state = 'severed';
    part.hp = 0;
    part.regenTimer = 0;
    mt.alerted = true;
    mt.hitFlashTimer = 0.25;
    mt.root.updateMatrixWorld(true);
    mt.partSockets[partKey].getWorldPosition(_v1);
    this.spawnHeavyTitanSlashFx(_v1, false);
    this.spawnTitanDebrisBurst(_v1, 12, 0.7 * Math.min(1.6, mt.scale * 0.6));
    syncMindlessPartVisuals(mt);
    if (shouldMindlessCrawl(mt)) {
      mt.isCrawling = true;
      if (mt.aiState === 'grabbing' && this.mindlessGrabberId === mt.id) {
        this.playerGrabbed = false;
        this.playerGrabIsMindless = false;
        this.mindlessGrabberId = null;
        this.vel.set(0, 14, 0);
      }
      mt.aiState = canMindlessCrawl(mt) ? 'chasing' : 'idle';
    }
  }

  private killMindlessTitan(mt: MindlessTitanInstance, explodeHead = false) {
    if (mt.aiState === 'dying' || mt.aiState === 'dead') return;
    if (mt.aiState === 'grabbing' && this.mindlessGrabberId === mt.id) {
      this.playerGrabbed = false;
      this.playerGrabIsMindless = false;
      this.mindlessGrabberId = null;
    }
    mt.aiState = 'dying';
    mt.dyingTimer = 0;
    mt.deadAge = 0;
    mt.fallImpactFired = false;
    mt.alerted = true;
    mt.root.updateMatrixWorld(true);
    mt.napeSocket.getWorldPosition(_v1);
    this.spawnHeavyTitanSlashFx(_v1, true);
    if (explodeHead) {
      mt.headExploded = true;
      syncMindlessPartVisuals(mt);
    }
    mt.root.updateMatrixWorld(true);
    (explodeHead ? mt.headSocket : mt.napeSocket).getWorldPosition(_v1);
    for (let b = 0; b < (explodeHead ? 22 : 12); b++) {
      this.spawnBloodDrop(_v1, explodeHead ? 10 : 6.5, explodeHead ? 3.8 : 2.8);
    }
    this.spawnTitanDebrisBurst(_v1, explodeHead ? 22 : 14, Math.min(1.8, 0.85 * mt.scale * 0.65));
    this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 8.0, 9.5, 3.0, 13.0, 2.2, 0.72);
    this.audio.playTitanRoar(explodeHead ? 0.6 : 0.9);
    this.camShake = Math.max(this.camShake, explodeHead ? 1.15 : 0.65);
  }

  private updateMindlessTitans(dt: number) {
    if (this.mindlessDamageLockTimer > 0) {
      this.mindlessDamageLockTimer = Math.max(0, this.mindlessDamageLockTimer - dt);
    }
    const isTransformProtected = this.isPlayerTransformProtected();
    const isPlayerHuman = !this.isInTitanForm() && !isTransformProtected && !this.dead;
    const isPlayerVulnTitan = this.titanPhase === 'titan' && !this.dead;
    const targetPlayer = !this.dead;
    const titanCount = this.mindlessTitans.length;
    const densityBoost = 1 / Math.max(0.25, this.tuning.particleDensity);
    const steamCadenceScale = (titanCount <= 12 ? 1 : Math.min(4.5, titanCount / 12)) * densityBoost;
    const camPos = this.camera.position;

    // Precompute active arm-bite flags in a single O(N) pass (eliminates O(N^2) .some() inside loop!)
    let leftArmBitten = false;
    let rightArmBitten = false;
    for (let bi = 0; bi < titanCount; bi++) {
      const bm = this.mindlessTitans[bi];
      if (bm.aiState === 'titanBiteArm') {
        if (bm.biteArmSide === 'left') leftArmBitten = true;
        else if (bm.biteArmSide === 'right') rightArmBitten = true;
      }
    }

    // Lazily cache filtered colliders so the hot loop does zero startsWith() string checks!
    if (!this.mindlessStaticColliders && this.world.colliders.length > 0) {
      const filtered: { col: TowerCollider; isCrystal: boolean }[] = [];
      for (let c = 0; c < this.world.colliders.length; c++) {
        const col = this.world.colliders[c];
        const isCrystal =
          col.id === this.CRYSTAL_COLLIDER_ID || col.id.startsWith(this.CRYSTAL_BRIDGE_COLLIDER_ID);
        const isArenaTower = col.id.startsWith('mindless-tower-');
        const isTitanObs =
          col.id === 'height-ruler-wall-60m' ||
          col.id.startsWith('titan-pillar-') ||
          col.id === this.ARMORED_WALL_COLLIDER_ID;
        if (isCrystal || isArenaTower || isTitanObs) {
          filtered.push({ col, isCrystal });
        }
      }
      this.mindlessStaticColliders = filtered;
    }

    for (let i = this.mindlessTitans.length - 1; i >= 0; i--) {
      const mt = this.mindlessTitans[i];
      if (mt.grabCooldown > 0) mt.grabCooldown = Math.max(0, mt.grabCooldown - dt);
      if (mt.attackCooldown > 0) mt.attackCooldown = Math.max(0, mt.attackCooldown - dt);
      if (mt.jumpCooldown > 0) mt.jumpCooldown = Math.max(0, mt.jumpCooldown - dt);
      if (mt.hitFlashTimer > 0) mt.hitFlashTimer = Math.max(0, mt.hitFlashTimer - dt);
      mt.grabWarnRing.visible = false;
      mt.grabWarnRing.rotation.set(0, 0, 0);

      // Total transform / lightning invulnerability: cancel any active grab, jump, strike, or bite!
      if (
        isTransformProtected &&
        mt.aiState !== 'dying' &&
        mt.aiState !== 'dead' &&
        mt.aiState !== 'stunned'
      ) {
        if (mt.aiState === 'grabbing' && this.mindlessGrabberId === mt.id) {
          this.playerGrabbed = false;
          this.playerGrabIsMindless = false;
          this.mindlessGrabberId = null;
          this.mindlessGrabTimer = 0;
        }
        if (
          mt.aiState === 'grabWindup' ||
          mt.aiState === 'grabbing' ||
          mt.aiState === 'titanStrikeWindup' ||
          mt.aiState === 'titanBiteArm' ||
          mt.aiState === 'jumpLunge'
        ) {
          mt.aiState = 'chasing';
          mt.grabCooldown = Math.max(mt.grabCooldown, 1.4);
          mt.attackCooldown = Math.max(mt.attackCooldown, 1.4);
          mt.jumpCooldown = Math.max(mt.jumpCooldown, 2.0);
          mt.grabFxFired = false;
          mt.attackFxFired = false;
          mt.jumpFxFired = false;
        }
      }

      // ── Dying sequence: shocked wide-open mouth -> forward face-plant -> steam burst! ──
      const isQuadUnit = mt.species === 'abnormal' && mt.abnormalBehavior === 'quadruped';
      if (mt.aiState === 'dying') {
        mt.dyingTimer += dt;
        mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, isQuadUnit ? 0.92 : 0.78, 12, dt);
        mt.headPitch = THREE.MathUtils.damp(mt.headPitch, isQuadUnit ? -0.25 : 0.36, 10, dt);
        mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, isQuadUnit ? -0.18 : 0.16, 8, dt);
        if (isQuadUnit) {
          mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, 2.0, 9, dt);
          mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, -1.42, 9, dt);
        }
        mt.steamTimer -= dt;
        if (mt.steamTimer <= 0) {
          mt.steamTimer = 0.08;
          mt.napeSocket.getWorldPosition(_v1);
          this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 4.5, 9.5, 2.4, 11.5, 2.2, 0.68);
        }
        if (mt.dyingTimer >= MINDLESS_DYING_DURATION) {
          mt.aiState = 'dead';
          mt.deadAge = 0;
          mt.steamTimer = 0;
        }
      } else if (mt.aiState === 'dead') {
        // Release any ODM hooks latched to this Titan once it collapses & starts evaporating
        if (mt.deadAge > 0.45) {
          if (this.leftHook.mindlessTitanId === mt.id) this.releaseHook(this.leftHook, true);
          if (this.rightHook.mindlessTitanId === mt.id) this.releaseHook(this.rightHook, true);
        }
        mt.deadAge += dt;
        const fallT = THREE.MathUtils.clamp(mt.deadAge / (isQuadUnit ? 0.62 : 0.85), 0, 1);
        const easedFall = fallT * fallT;
        mt.hipRotXCur = isQuadUnit
          ? THREE.MathUtils.lerp(-1.42, mt.fallOnBack ? 1.56 : -1.56, easedFall)
          : (mt.fallOnBack ? 1 : -1) * easedFall * (Math.PI * 0.48);
        mt.hipYCur = THREE.MathUtils.lerp(
          isQuadUnit ? 2.0 : mt.isCrawling ? 2.4 : 7.2,
          isQuadUnit ? 1.05 : 1.35,
          easedFall
        );
        mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, isQuadUnit ? 0.68 : 0.45, 4, dt);
        if (fallT >= 0.94 && !mt.fallImpactFired) {
          mt.fallImpactFired = true;
          this.audio.playTitanFootstep(1.4 * Math.min(1.8, mt.scale * 0.7));
          this.camShake = Math.max(this.camShake, 0.75);
          this.spawnShockwave(mt.pos, _worldUp, 2.5, 22.0 * Math.min(1.6, mt.scale * 0.65), 0.55, '#d6cfc2');
          for (let k = 0; k < 14; k++) {
            this.spawnSprite(this.dustSprites, mt.pos, _worldUp, 14, 7, 2.8, 12, 1.6, 0.68);
          }
          for (let k = 0; k < 10; k++) {
            _v1.set(
              mt.pos.x + (Math.random() - 0.5) * 8 * mt.scale,
              1.0 + Math.random() * 2.2,
              mt.pos.z + (Math.random() - 0.5) * 8 * mt.scale
            );
            this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 5.5, 9.5, 3.0, 14.0, 2.6, 0.65);
          }
        }
        // Authentic full-scale Attack-on-Titan decomposition:
        // Stage 1 (0.85..8.5s): flesh turns ember-red & evaporates revealing full white skeleton!
        // Stage 2 (8.5..16.0s): skeleton chars to ash & fades away into rising steam (NO shrinking!).
        const fleshEvap = THREE.MathUtils.clamp((mt.deadAge - 0.85) / 7.65, 0, 1);
        const boneDecay = THREE.MathUtils.clamp((mt.deadAge - 8.5) / (MINDLESS_DECOMP_DURATION - 8.5), 0, 1);
        applyMindlessDecompVisuals(mt, fleshEvap, boneDecay);
        mt.root.scale.setScalar(mt.scale);

        // Billowing continuous steam pouring off corpse & bones while decomposing!
        mt.steamTimer -= dt;
        if (mt.steamTimer <= 0) {
          mt.steamTimer = boneDecay > 0.45 ? 0.14 : 0.085;
          const smokeFactor = 1 - boneDecay * 0.55;
          const span = 5.5 * mt.scale;
          _v1.set(
            mt.pos.x + (Math.random() - 0.5) * span * 1.4,
            0.8 + Math.random() * 1.8,
            mt.pos.z + (Math.random() - 0.5) * span * 1.4
          );
          this.spawnSprite(
            this.titanSteamSprites,
            _v1,
            _worldUp,
            4.2,
            7.2 + Math.random() * 4.5,
            2.6 * smokeFactor + 1.0,
            13.5 * smokeFactor + 2.5,
            2.6,
            0.64 * smokeFactor
          );
        }
        if (mt.deadAge >= MINDLESS_DECOMP_DURATION) {
          if (this.leftHook.mindlessTitanId === mt.id) this.releaseHook(this.leftHook, false);
          if (this.rightHook.mindlessTitanId === mt.id) this.releaseHook(this.rightHook, false);
          this.scene.remove(mt.root);
          disposeMindlessTitan(mt);
          this.mindlessTitans.splice(i, 1);
          continue;
        }
      } else {
        // ── Living Mindless Titan: continuous rising body-heat steam wisps (distance + horde scaled for smooth 100+ FPS!) ──
        mt.bodySteamTimer -= dt;
        if (mt.bodySteamTimer <= 0) {
          const activeHeat = mt.aiState === 'chasing' || mt.aiState === 'grabWindup' || mt.aiState === 'grabbing';
          const camDx = mt.pos.x - camPos.x;
          const camDz = mt.pos.z - camPos.z;
          const camDistSq = camDx * camDx + camDz * camDz;
          const isNearCam = camDistSq <= 160 * 160;
          mt.bodySteamTimer = (activeHeat ? 0.19 : 0.34) * (isNearCam ? steamCadenceScale : steamCadenceScale * 2.5);
          if (titanCount <= 16 || isNearCam || Math.random() < 0.25) {
            const pickPoint = Math.random();
            if (pickPoint < 0.45) mt.napeSocket.getWorldPosition(_v1);
            else if (pickPoint < 0.72) mt.leftShoulder.getWorldPosition(_v1);
            else mt.rightShoulder.getWorldPosition(_v1);
            _v1.x += (Math.random() - 0.5) * 1.8 * mt.scale;
            _v1.z += (Math.random() - 0.5) * 1.8 * mt.scale;
            this.spawnSprite(
              this.titanSteamSprites,
              _v1,
              _worldUp,
              2.4,
              4.8 + Math.random() * 2.8,
              1.6 + mt.scale * 0.7,
              7.5 + mt.scale * 2.6,
              1.9,
              activeHeat ? 0.44 : 0.32
            );
          }
        }

        // ── Living Mindless Titan: 20s limb regeneration ──
        let regrewAny = false;
        for (const k of ALL_MINDLESS_PARTS) {
          const pt = mt.parts[k];
          if (pt.state === 'severed') {
            pt.regenTimer += dt;
            if (Math.random() < dt * 4.5) {
              mt.partSockets[k].getWorldPosition(_v1);
              this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 2.8, 5.2, 1.8, 7.6, 1.8, 0.56);
            }
            if (pt.regenTimer >= MINDLESS_REGEN_DURATION) {
              pt.state = 'ok';
              pt.hp = pt.maxHp;
              pt.regenTimer = 0;
              regrewAny = true;
            }
          }
        }
        if (regrewAny) {
          syncMindlessPartVisuals(mt);
          if (mt.isCrawling && !shouldMindlessCrawl(mt)) {
            mt.isCrawling = false;
          }
        }

        // ── Eye blinding regen (10s blind state from sword face slashes) ──
        if (mt.blindTimer > 0) {
          mt.blindTimer = Math.max(0, mt.blindTimer - dt);
          if (Math.random() < dt * 4.2) {
            mt.faceSocket.getWorldPosition(_v1);
            this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 2.2, 3.8, 1.2, 4.8, 1.3, 0.5);
          }
          if (mt.blindTimer <= 0) {
            mt.bloodyEyeOverlay.visible = false;
          }
        }

        // ── Perception & Player Tracking (wall Line-of-Sight check unless lured by Female Scream!) ──
        if (mt.screamLureTimer && mt.screamLureTimer > 0) {
          mt.screamLureTimer = Math.max(0, mt.screamLureTimer - dt);
        }
        const mtEyeY = mt.pos.y + (mt.isCrawling ? 2.4 : 11.5) * mt.scale * 0.72;
        const playerEyeY = this.pos.y + (this.isInTitanForm() ? 18 : 1.5);
        const dx = this.pos.x - mt.pos.x;
        const dy = playerEyeY - mtEyeY;
        const dz = this.pos.z - mt.pos.z;
        const horizDist = Math.max(0.01, Math.hypot(dx, dz));
        const canSeePlayer =
          targetPlayer &&
          mt.blindTimer <= 0 &&
          horizDist <= mt.detectRange &&
          this.hasMindlessLOS(mt.pos.x, mt.pos.z, mtEyeY, this.pos.x, this.pos.z, playerEyeY);
        if (canSeePlayer) {
          mt.alerted = true;
        } else if (
          mt.alerted &&
          (!mt.screamLureTimer || mt.screamLureTimer <= 0) &&
          horizDist > 16.0 &&
          !this.hasMindlessLOS(mt.pos.x, mt.pos.z, mtEyeY, this.pos.x, this.pos.z, playerEyeY)
        ) {
          // Hidden behind a wall without scream lure: titan loses visual lock!
          mt.alerted = false;
        }

        // ── Direct Mouth / Face Entry: flying or walking straight into any Titan's face pulls you into its mouth! ──
        if (
          isPlayerHuman &&
          !this.playerGrabbed &&
          this.mindlessDamageLockTimer <= 0 &&
          !isTransformProtected &&
          this.attackType === 'none' &&
          mt.aiState !== 'stunned' &&
          mt.aiState !== 'grabbing' &&
          mt.aiState !== 'bellyRecover' &&
          !mt.headExploded &&
          horizDist <= 10.5 + mt.scale * 5.2 &&
          Math.abs(dy) <= 12.0 + mt.scale * 6.5
        ) {
          mt.root.updateMatrixWorld(true);
          mt.mouthSocket.getWorldPosition(_v1);
          const mouthDist = Math.hypot(
            this.pos.x - _v1.x,
            this.pos.y + 1.05 - _v1.y,
            this.pos.z - _v1.z
          );
          const directMouthRadius = 2.4 + mt.scale * 1.18;
          if (mouthDist <= directMouthRadius) {
            this.playerGrabbed = true;
            this.playerGrabIsMindless = true;
            this.mindlessGrabberId = mt.id;
            this.mindlessGrabTimer = 0;
            this.playerGrabQteCount = 0;
            this.playerGrabTrapTimer = 0;
            this.playerGrabHasSpear =
              this.weaponMode === 'spears' &&
              ((this.canUseLeftWeapon() && this.leftSpears > 0) ||
                (this.canUseRightWeapon() && this.rightSpears > 0));
            this.playerGrabHasBlade =
              !this.playerGrabHasSpear &&
              ((this.canUseLeftWeapon() && this.leftBladeDurability > 0) ||
                (this.canUseRightWeapon() && this.rightBladeDurability > 0));
            this.pickNextGrabArrow();
            mt.aiState = 'grabbing';
            mt.grabMode = 'mouthDirect';
            mt.grabTimer = 0;
            mt.grabWarnRing.visible = false;
            mt.alerted = true;
            this.releaseHook(this.leftHook, false);
            this.releaseHook(this.rightHook, false);
            this.attackType = 'none';
            this.audio.playFleshBite();
            this.camShake = Math.max(this.camShake, 0.72);
            this.pushHud();
          }
        }

        // ── AI State Update ──
        if (mt.aiState === 'stunned') {
          mt.stunTimer -= dt;
          if (isQuadUnit) {
            // Quadrupeds drop EVEN LOWER to the ground when stunned by roar/sound!
            mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, 1.85, 11, dt);
            mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, -1.48, 11, dt);
            mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, 0.12, 10, dt);
            mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.25, 8, dt);
            mt.headYaw = Math.sin(this.elapsed * 13.0 + mt.id) * 0.34;
            mt.headPitch = THREE.MathUtils.damp(mt.headPitch, -0.35, 10, dt);
          } else {
            mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.35, 8, dt);
            mt.headYaw = Math.sin(this.elapsed * 9.5 + mt.id) * 0.42;
            mt.headPitch = -0.18;
          }
          if (mt.stunTimer <= 0) mt.aiState = 'chasing';
        } else if (mt.blindTimer > 0 && mt.aiState !== 'grabbing') {
          // Blinded: stumbles aimlessly, shakes head, cannot track or grab the player!
          mt.aiState = 'chasing';
          mt.yaw += Math.sin(this.elapsed * 1.4 + mt.id) * mt.turnSpeed * 0.85 * dt;
          mt.headYaw = Math.sin(this.elapsed * 6.0 + mt.id) * 0.55;
          mt.headPitch = -0.22;
          mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.38, 6, dt);
          mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, 0.14, 5, dt);
          mt.walkPhase += dt * 1.8;
        } else if (mt.aiState === 'grabbing') {
          // Holding the human player! Fast 5s countdown to eating unless player escapes with 5 arrows or Space spear!
          mt.grabTimer += dt;
          const isInMouth =
            mt.grabMode === 'mouthJump' ||
            mt.grabMode === 'mouthGround' ||
            mt.grabMode === 'mouthDirect';
          mt.jawOpenCur = THREE.MathUtils.damp(
            mt.jawOpenCur,
            isInMouth ? 0.55 + Math.sin(this.elapsed * 14) * 0.18 : 0.65,
            8,
            dt
          );
          if (isInMouth) {
            mt.headYaw = Math.sin(this.elapsed * 12 + mt.id) * 0.16;
          }
          if (isQuadUnit && !mt.isCrawling) {
            mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, 3.0, 9, dt);
            mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, -1.24, 9, dt);
          }
          if (this.playerGrabbed && this.mindlessGrabberId === mt.id) {
            this.mindlessGrabTimer = mt.grabTimer;
            const holdSock = isInMouth
              ? mt.mouthSocket
              : mt.grabSide === 'left'
                ? mt.leftHandSocket
                : mt.rightHandSocket;
            mt.root.updateMatrixWorld(true);
            holdSock.getWorldPosition(this.pos);
            this.vel.set(0, 0, 0);
            if (mt.grabTimer >= this.MINDLESS_GRAB_TIME_LIMIT) {
              // Ate player -> instant death!
              this.playerGrabbed = false;
              this.playerGrabIsMindless = false;
              this.mindlessGrabberId = null;
              this.mindlessGrabTimer = 0;
              this.audio.playFleshBite();
              this.spawnBloodDrop(this.pos, 8.0, 3.0);
              this.triggerDeath(mt.species === 'abnormal' ? 'التهمك عملاق شاذ!' : 'التهمك عملاق بلا عقل!');
              mt.aiState = 'chasing';
              mt.grabCooldown = 2.5;
            }
          } else {
            mt.aiState = 'chasing';
          }
        } else if (mt.aiState === 'grabWindup') {
          // Multi-angle grab: 'ground', 'mouthGround' (quadruped jaw lunge), 'high' (overhead), 'nape' (behind shoulder)
          mt.grabTimer += dt;
          const isNape = mt.grabMode === 'nape';
          const isHigh = mt.grabMode === 'high';
          const isMouthGround = mt.grabMode === 'mouthGround';
          const totalDur = isNape ? 1.05 : isHigh ? 1.12 : isMouthGround ? 1.02 : 1.18;
          const telegraphEnd = isNape ? 0.44 : isMouthGround ? 0.42 : 0.48;
          const lungeEnd = isNape ? 0.80 : isMouthGround ? 0.78 : 0.84;

          if (mt.grabTimer < telegraphEnd) {
            if (!isNape) {
              const desiredYaw = Math.atan2(-dx, -dz);
              let yDiff = desiredYaw - mt.yaw;
              while (yDiff > Math.PI) yDiff -= Math.PI * 2;
              while (yDiff < -Math.PI) yDiff += Math.PI * 2;
              const trackMax = mt.turnSpeed * 2.2 * dt;
              mt.yaw += THREE.MathUtils.clamp(yDiff, -trackMax, trackMax);
              mt.headYaw = THREE.MathUtils.damp(mt.headYaw, THREE.MathUtils.clamp(yDiff, -0.7, 0.7), 8, dt);
            } else {
              // Look menacingly over shoulder toward the player behind on the nape!
              const sideSign = mt.grabSide === 'right' ? -1 : 1;
              mt.headYaw = THREE.MathUtils.damp(mt.headYaw, sideSign * 0.98, 9, dt);
              mt.headPitch = THREE.MathUtils.damp(mt.headPitch, 0.28, 8, dt);
            }
            mt.grabTargetPos.copy(this.pos);
            mt.grabYawLocked = false;
          } else if (!mt.grabYawLocked) {
            mt.grabYawLocked = true;
            mt.grabTargetPos.copy(this.pos);
            this.spawnSprite(this.titanSteamSprites, mt.pos, _worldUp, 4.0, 5.5, 1.8, 7.5, 1.2, 0.48);
          }

          const targetRelY = THREE.MathUtils.clamp(mt.grabTargetPos.y / Math.max(1, mt.scale), 0, 18);
          const lungeT = THREE.MathUtils.clamp((mt.grabTimer - telegraphEnd) / (lungeEnd - telegraphEnd), 0, 1);
          const recT = THREE.MathUtils.clamp((mt.grabTimer - lungeEnd) / (totalDur - lungeEnd), 0, 1);
          const bendWeight = mt.grabTimer < lungeEnd ? Math.min(1, mt.grabTimer / 0.34) : 1 - recT;

          if (isNape) {
            mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.22 * bendWeight, 10, dt);
            mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, isQuadUnit ? 4.2 : 7.0, 10, dt);
            mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, isQuadUnit ? -0.92 : 0, 10, dt);
            mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.62, 8, dt);
          } else if (isHigh) {
            mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, isQuadUnit ? 0.14 : 0.22 * bendWeight, 10, dt);
            mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, isQuadUnit ? 3.85 : 7.35, 10, dt);
            mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, isQuadUnit ? -0.98 : 0, 10, dt);
            mt.headPitch = THREE.MathUtils.damp(mt.headPitch, 0.92, 9, dt);
            mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.65, 8, dt);
          } else if (isMouthGround) {
            // Quadruped coils low on all fours & lunges jaws-first along the ground!
            mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, mt.grabTimer < telegraphEnd ? 0.18 : -0.15, 11, dt);
            mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, mt.grabTimer < telegraphEnd ? 2.15 : 3.05, 12, dt);
            mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, -1.32, 11, dt);
            mt.headPitch = THREE.MathUtils.damp(mt.headPitch, mt.grabTimer < telegraphEnd ? 0.55 : 0.88, 12, dt);
            mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.98, 14, dt);
            if (mt.grabTimer >= telegraphEnd && mt.grabTimer < lungeEnd && !mt.isCrawling) {
              const lungeSpd = (28.0 + mt.scale * 4.0) * (1 - lungeT * 0.45);
              mt.pos.x += -Math.sin(mt.yaw) * lungeSpd * dt;
              mt.pos.z += -Math.cos(mt.yaw) * lungeSpd * dt;
            }
          } else {
            const crouchDepth = THREE.MathUtils.clamp(1.0 - targetRelY * 0.085, 0.2, 1.0);
            mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -(0.52 + crouchDepth * 0.42) * bendWeight, 10, dt);
            mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, THREE.MathUtils.lerp(7.2, 3.55, crouchDepth * bendWeight), 10, dt);
            mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, 0, 10, dt);
            mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.56, 8, dt);
            if (mt.grabTimer >= telegraphEnd && mt.grabTimer < lungeEnd && !mt.isCrawling) {
              const lungeSpd = (14.5 + mt.scale * 2.5) * (1 - lungeT * 0.55);
              mt.pos.x += -Math.sin(mt.yaw) * lungeSpd * dt;
              mt.pos.z += -Math.cos(mt.yaw) * lungeSpd * dt;
            }
          }

          // Visible warning telegraph ring (ground ring for ground/mouth lunge, elevated halo for high/nape!)
          if (mt.grabTimer < lungeEnd) {
            const pulse = 0.5 + 0.5 * Math.sin(mt.grabTimer * 28.0);
            mt.grabWarnRing.visible = true;
            if (isNape) {
              mt.grabWarnRing.position.set(0, 11.4, 2.3);
              mt.grabWarnRing.rotation.set(Math.PI * 0.5, 0, 0);
              mt.grabWarnRing.scale.setScalar((2.4 + pulse * 0.45));
            } else if (isHigh) {
              mt.grabWarnRing.position.set(0, Math.min(16.5, Math.max(10.5, targetRelY)), -1.8);
              mt.grabWarnRing.rotation.set(0, 0, 0);
              mt.grabWarnRing.scale.setScalar((2.8 + mt.scale * 0.25) * (0.9 + pulse * 0.16));
            } else {
              const reachScale = (isMouthGround ? 3.1 : 2.6) + mt.scale * 0.35;
              mt.grabWarnRing.position.set(0, 0.12 / Math.max(0.5, mt.scale), -Math.min(12.5, (isMouthGround ? 7.8 : 6.2) + mt.scale * 0.4));
              mt.grabWarnRing.rotation.set(0, 0, 0);
              mt.grabWarnRing.scale.setScalar(reachScale * (mt.grabTimer < telegraphEnd ? 0.92 + pulse * 0.14 : 1.05));
            }
            mt.grabWarnMat.color.set(mt.grabTimer < telegraphEnd ? (isMouthGround ? '#f43f5e' : '#f59e0b') : '#ef4444');
            mt.grabWarnMat.opacity = mt.grabTimer < telegraphEnd ? 0.28 + pulse * 0.24 : 0.6 * (1 - lungeT * 0.35);
          }

          // Continuous lunge sweep hit check (hand socket for hand grabs, mouthSocket for quadruped mouth lunge!)
          if (mt.grabTimer >= telegraphEnd && mt.grabTimer <= lungeEnd && !mt.grabFxFired) {
            const hSock = isMouthGround
              ? mt.mouthSocket
              : mt.grabSide === 'left'
                ? mt.leftHandSocket
                : mt.rightHandSocket;
            mt.root.updateMatrixWorld(true);
            hSock.getWorldPosition(_v1);
            const hDist = Math.hypot(this.pos.x - _v1.x, this.pos.y + 1.15 - _v1.y, this.pos.z - _v1.z);
            const grabReach = (isMouthGround ? 6.2 : isNape ? 5.6 : isHigh ? 6.0 : 5.4) + mt.scale * 2.35;
            if (
              isPlayerHuman &&
              !this.playerGrabbed &&
              this.mindlessDamageLockTimer <= 0 &&
              hDist <= grabReach
            ) {
              mt.grabFxFired = true;
              this.playerGrabbed = true;
              this.playerGrabIsMindless = true;
              this.mindlessGrabberId = mt.id;
              this.mindlessGrabTimer = 0;
              this.playerGrabQteCount = 0;
              this.playerGrabTrapTimer = 0;
              this.playerGrabHasSpear =
                this.weaponMode === 'spears' &&
                ((this.canUseLeftWeapon() && this.leftSpears > 0) ||
                  (this.canUseRightWeapon() && this.rightSpears > 0));
              this.playerGrabHasBlade =
                !this.playerGrabHasSpear &&
                ((this.canUseLeftWeapon() && this.leftBladeDurability > 0) ||
                  (this.canUseRightWeapon() && this.rightBladeDurability > 0));
              this.pickNextGrabArrow();
              mt.aiState = 'grabbing';
              mt.grabTimer = 0;
              mt.grabWarnRing.visible = false;
              this.releaseHook(this.leftHook, false);
              this.releaseHook(this.rightHook, false);
              this.attackType = 'none';
              this.audio.playTitanFootstep(0.75);
              this.camShake = Math.max(this.camShake, 0.55);
              this.pushHud();
            }
          }
          if (mt.grabTimer >= totalDur && mt.aiState === 'grabWindup') {
            mt.aiState = 'chasing';
            mt.grabCooldown = isNape ? 1.65 : 1.9;
          }
        } else if (mt.aiState === 'jumpLunge') {
          mt.jumpTimer += dt;
          if (isQuadUnit) {
            // Distinct Four-Legged Abnormal: coils low on all fours & leaps dramatically mouth-first!
            const crouchEnd = 0.36;
            if (mt.jumpTimer < crouchEnd) {
              const desiredYaw = Math.atan2(-dx, -dz);
              let yDiff = desiredYaw - mt.yaw;
              while (yDiff > Math.PI) yDiff -= Math.PI * 2;
              while (yDiff < -Math.PI) yDiff += Math.PI * 2;
              mt.yaw += THREE.MathUtils.clamp(yDiff, -mt.turnSpeed * 3.0 * dt, mt.turnSpeed * 3.0 * dt);
              mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, 2.0, 12, dt);
              mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, -1.36, 12, dt);
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, 0.24, 10, dt);
              mt.headPitch = THREE.MathUtils.damp(mt.headPitch, 0.85, 10, dt);
              mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.48, 9, dt);
              mt.grabWarnRing.visible = true;
              mt.grabWarnRing.position.set(0, 0.14 / Math.max(0.5, mt.scale), 0);
              mt.grabWarnRing.scale.setScalar(4.4 + Math.sin(mt.jumpTimer * 28) * 0.65);
              mt.grabWarnMat.color.set('#f43f5e');
              mt.grabWarnMat.opacity = 0.52;
            } else if (!mt.jumpFxFired) {
              mt.jumpFxFired = true;
              const aimY = Math.max(this.pos.y, 4.0) - mt.pos.y;
              const flightTime = THREE.MathUtils.clamp(0.62 + horizDist / 60.0, 0.58, 1.32);
              const launchVx = THREE.MathUtils.clamp(dx / flightTime, -52, 52);
              const launchVz = THREE.MathUtils.clamp(dz / flightTime, -52, 52);
              const launchVy = THREE.MathUtils.clamp((aimY + 0.5 * 42.0 * flightTime * flightTime) / flightTime, 24.0, 56.0);
              mt.vel.set(launchVx, launchVy, launchVz);
              mt.isFalling = true;
              mt.selfJumpSafe = true;
              mt.peakY = mt.pos.y;
              mt.yaw = Math.atan2(-dx, -dz);
              this.spawnShockwave(mt.pos, _worldUp, 2.0, 19.0, 0.45, '#f43f5e');
              this.spawnSprite(this.dustSprites, mt.pos, _worldUp, 14, 7, 2.6, 11.0, 1.5, 0.65);
              this.audio.playTitanRoar(0.45);
            } else {
              mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, 4.4, 9, dt);
              mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, -1.48, 9, dt);
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.06, 9, dt);
              mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 1.0, 14, dt);
              mt.headPitch = THREE.MathUtils.damp(mt.headPitch, 1.42, 10, dt);
              mt.root.updateMatrixWorld(true);
              mt.mouthSocket.getWorldPosition(_v1);
              const mDist = Math.hypot(this.pos.x - _v1.x, this.pos.y + 1.15 - _v1.y, this.pos.z - _v1.z);
              const mouthReach = 6.4 + mt.scale * 2.8;
              if (
                isPlayerHuman &&
                !this.playerGrabbed &&
                this.mindlessDamageLockTimer <= 0 &&
                !mt.headExploded &&
                mDist <= mouthReach
              ) {
                this.playerGrabbed = true;
                this.playerGrabIsMindless = true;
                this.mindlessGrabberId = mt.id;
                this.mindlessGrabTimer = 0;
                this.playerGrabQteCount = 0;
                this.playerGrabTrapTimer = 0;
                this.playerGrabHasSpear =
                  this.weaponMode === 'spears' &&
                  ((this.canUseLeftWeapon() && this.leftSpears > 0) ||
                    (this.canUseRightWeapon() && this.rightSpears > 0));
                this.playerGrabHasBlade =
                  !this.playerGrabHasSpear &&
                  ((this.canUseLeftWeapon() && this.leftBladeDurability > 0) ||
                    (this.canUseRightWeapon() && this.rightBladeDurability > 0));
                this.pickNextGrabArrow();
                mt.aiState = 'grabbing';
                mt.grabMode = 'mouthJump';
                mt.grabTimer = 0;
                this.releaseHook(this.leftHook, false);
                this.releaseHook(this.rightHook, false);
                this.attackType = 'none';
                this.audio.playFleshBite();
                this.camShake = Math.max(this.camShake, 0.72);
                this.pushHud();
              } else if (
                isPlayerVulnTitan &&
                this.mindlessDamageLockTimer <= 0 &&
                mDist <= mouthReach + 12.0 &&
                !this.crystalFreezeSeqActive &&
                this.titanFallCrystalState === 'none'
              ) {
                this.mindlessDamageLockTimer = 0.75;
                const dmg = this.titanBlocking ? 120 : this.titanHardened ? 200 : 350;
                this.titanHp = Math.max(0, this.titanHp - dmg);
                this.spawnBloodDrop(_v1, 8.5, 3.4);
                this.audio.playTitanFootstep(1.2);
                this.camShake = Math.max(this.camShake, 0.6);
                this.pushHud();
              }
              if ((mt.pos.y <= 0.05 && mt.jumpTimer > 0.65) || mt.jumpTimer >= 2.2) {
                mt.aiState = 'chasing';
                mt.jumpCooldown = 2.6 + Math.random() * 1.4;
                mt.jumpFxFired = false;
              }
            }
          } else {
            // Two-Legged Belly-Flop Jumper: leaps forward & slams flat onto its stomach, then rises slowly!
            const crouchEnd = 0.40;
            if (mt.jumpTimer < crouchEnd) {
              const desiredYaw = Math.atan2(-dx, -dz);
              let yDiff = desiredYaw - mt.yaw;
              while (yDiff > Math.PI) yDiff -= Math.PI * 2;
              while (yDiff < -Math.PI) yDiff += Math.PI * 2;
              mt.yaw += THREE.MathUtils.clamp(yDiff, -mt.turnSpeed * 2.6 * dt, mt.turnSpeed * 2.6 * dt);
              mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, 4.0, 11, dt);
              mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, 0, 10, dt);
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.55, 11, dt);
              mt.headPitch = THREE.MathUtils.damp(mt.headPitch, 0.12, 8, dt);
              mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.14, 7, dt);
              mt.grabWarnRing.visible = true;
              mt.grabWarnRing.position.set(0, 0.14 / Math.max(0.5, mt.scale), 0);
              mt.grabWarnRing.scale.setScalar(3.8 + Math.sin(mt.jumpTimer * 24) * 0.55);
              mt.grabWarnMat.color.set('#f59e0b');
              mt.grabWarnMat.opacity = 0.46;
            } else if (!mt.jumpFxFired) {
              mt.jumpFxFired = true;
              const flightTime = THREE.MathUtils.clamp(0.68 + horizDist / 52.0, 0.65, 1.22);
              const launchVx = THREE.MathUtils.clamp(dx / flightTime, -44, 44);
              const launchVz = THREE.MathUtils.clamp(dz / flightTime, -44, 44);
              const launchVy = THREE.MathUtils.clamp(0.5 * 42.0 * flightTime, 16.0, 30.0);
              mt.vel.set(launchVx, launchVy, launchVz);
              mt.isFalling = true;
              mt.selfJumpSafe = true;
              mt.peakY = mt.pos.y;
              mt.yaw = Math.atan2(-dx, -dz);
              this.spawnShockwave(mt.pos, _worldUp, 1.8, 15.0, 0.42, '#f59e0b');
              this.spawnSprite(this.dustSprites, mt.pos, _worldUp, 10, 6, 2.2, 9.5, 1.3, 0.58);
              this.audio.playTitanFootstep(0.95);
            } else {
              // Progressively rotate into a flat horizontal face-down belly-flop!
              mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, 3.8, 7.5, dt);
              mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, -1.48, 5.8, dt);
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.08, 7, dt);
              mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.12, 6, dt);
              mt.headPitch = THREE.MathUtils.damp(mt.headPitch, 0.25, 6, dt);

              // Landing flat on stomach -> big dust impact, knockback/damage, then slow bellyRecover!
              if ((mt.pos.y <= 0.05 && mt.jumpTimer > 0.56) || mt.jumpTimer >= 2.2) {
                mt.aiState = 'bellyRecover';
                mt.jumpTimer = 0;
                mt.jumpFxFired = false;
                mt.hipYCur = 1.35;
                mt.hipRotXCur = -1.54;
                mt.torsoPitch = 0;
                const fxScale = Math.min(1.6, mt.scale * 0.72);
                this.spawnShockwave(mt.pos, _worldUp, 2.4, 24.0 * fxScale, 0.58, '#d6cfc2');
                for (let k = 0; k < 16; k++) {
                  this.spawnSprite(this.dustSprites, mt.pos, _worldUp, 16, 8.5, 2.8, 13.0, 1.7, 0.7);
                }
                this.audio.playTitanFootstep(1.45 * fxScale);
                this.camShake = Math.max(this.camShake, 0.72);

                // Belly-flop body slam knockback/damage (NO mouth grab!)
                const slamRadius = 6.5 + mt.scale * 4.2;
                const slamDist = Math.hypot(this.pos.x - mt.pos.x, this.pos.z - mt.pos.z);
                if (
                  isPlayerHuman &&
                  !this.playerGrabbed &&
                  this.mindlessDamageLockTimer <= 0 &&
                  slamDist <= slamRadius &&
                  this.pos.y <= 5.5 + mt.scale * 2.5
                ) {
                  this.mindlessDamageLockTimer = 0.85;
                  const nx = slamDist > 0.05 ? (this.pos.x - mt.pos.x) / slamDist : -Math.sin(mt.yaw);
                  const nz = slamDist > 0.05 ? (this.pos.z - mt.pos.z) / slamDist : -Math.cos(mt.yaw);
                  this.vel.set(nx * 24, 12, nz * 24);
                  this.hp = Math.max(0, this.hp - 18);
                  this.camShake = Math.max(this.camShake, 0.82);
                  if (this.hp <= 0) {
                    this.triggerDeath('سحقك عملاق شاذ بسقوطه على بطنه!');
                  }
                  this.pushHud();
                } else if (
                  isPlayerVulnTitan &&
                  this.mindlessDamageLockTimer <= 0 &&
                  slamDist <= slamRadius + 10.0 &&
                  !this.crystalFreezeSeqActive &&
                  this.titanFallCrystalState === 'none'
                ) {
                  this.mindlessDamageLockTimer = 0.7;
                  const dmg = this.titanBlocking ? 100 : this.titanHardened ? 150 : 280;
                  this.titanHp = Math.max(0, this.titanHp - dmg);
                  this.camShake = Math.max(this.camShake, 0.58);
                  this.pushHud();
                }
              }
            }
          }
        } else if (mt.aiState === 'bellyRecover') {
          // Lying flat face-down on stomach after belly-flop, then slowly pushing back up to standing!
          mt.jumpTimer += dt;
          const t = mt.jumpTimer;
          mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.14, 6, dt);
          if (t < 1.35) {
            // Flat on stomach, slight panting & head turned sideways in the dirt
            mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, 1.35 + Math.sin(t * 5.2) * 0.05, 8, dt);
            mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, -1.54, 8, dt);
            mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, 0.02, 7, dt);
            mt.headYaw = THREE.MathUtils.damp(mt.headYaw, 0.42, 4, dt);
            mt.headPitch = THREE.MathUtils.damp(mt.headPitch, 0.18, 5, dt);
            mt.bodyRollCur = THREE.MathUtils.damp(mt.bodyRollCur, 0.05, 5, dt);
          } else if (t < 2.35) {
            // Slowly pushing torso up onto hands and knees
            const u = (t - 1.35) / 1.0;
            const e = u * u * (3 - 2 * u);
            mt.hipYCur = THREE.MathUtils.lerp(1.35, mt.isCrawling ? 2.4 : 3.75, e);
            mt.hipRotXCur = THREE.MathUtils.lerp(-1.54, mt.isCrawling ? -1.42 : -0.85, e);
            mt.torsoPitch = THREE.MathUtils.lerp(0.02, mt.isCrawling ? -0.05 : -0.22, e);
            mt.headYaw = THREE.MathUtils.damp(mt.headYaw, 0, 4, dt);
            mt.headPitch = THREE.MathUtils.damp(mt.headPitch, mt.isCrawling ? 0.65 : 0.25, 5, dt);
            mt.bodyRollCur = THREE.MathUtils.damp(mt.bodyRollCur, 0, 5, dt);
          } else if (t < 3.25) {
            // Slowly rising all the way back to feet (unless legs are severed -> stay crawling!)
            const u = (t - 2.35) / 0.9;
            const e = u * u * (3 - 2 * u);
            if (mt.isCrawling) {
              mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, 2.4, 7, dt);
              mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, -1.42, 7, dt);
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.05, 7, dt);
            } else {
              mt.hipYCur = THREE.MathUtils.lerp(3.75, 7.2, e);
              mt.hipRotXCur = THREE.MathUtils.lerp(-0.85, 0, e);
              mt.torsoPitch = THREE.MathUtils.lerp(-0.22, -0.1, e);
            }
            mt.headYaw = THREE.MathUtils.damp(mt.headYaw, 0, 5, dt);
            mt.headPitch = THREE.MathUtils.damp(mt.headPitch, 0, 5, dt);
          } else {
            mt.aiState = 'chasing';
            mt.jumpCooldown = 3.2 + Math.random() * 1.6;
            mt.jumpTimer = 0;
            mt.jumpFxFired = false;
          }
        } else if (mt.aiState === 'titanStrikeWindup') {
          // Mindless Titan swings a heavy hand/arm strike at the player's Attack Titan!
          mt.attackTimer += dt;
          const strikeHitTime = 0.56;
          const strikeEndTime = 1.05;

          if (!isPlayerVulnTitan || mt.blindTimer > 0) {
            mt.aiState = 'chasing';
            mt.attackCooldown = 1.4;
          } else {
            if (mt.attackTimer < 0.42) {
              const desiredYaw = Math.atan2(-dx, -dz);
              let yDiff = desiredYaw - mt.yaw;
              while (yDiff > Math.PI) yDiff -= Math.PI * 2;
              while (yDiff < -Math.PI) yDiff += Math.PI * 2;
              mt.yaw += THREE.MathUtils.clamp(yDiff, -mt.turnSpeed * 2.0 * dt, mt.turnSpeed * 2.0 * dt);
            }
            const pulse = 0.5 + 0.5 * Math.sin(mt.attackTimer * 26);
            if (mt.attackTimer < strikeHitTime) {
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, 0.24, 9, dt);
              mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.5, 8, dt);
              mt.grabWarnRing.visible = true;
              mt.grabWarnRing.position.set(0, 0.14 / Math.max(0.5, mt.scale), -Math.min(13, 7.0 + mt.scale * 0.45));
              mt.grabWarnRing.scale.setScalar((3.2 + mt.scale * 0.4) * (0.9 + pulse * 0.16));
              mt.grabWarnMat.color.set('#ef4444');
              mt.grabWarnMat.opacity = 0.24 + pulse * 0.22;
            } else {
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.58, 12, dt);
              mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, 0.2, 8, dt);
            }

            if (mt.attackTimer >= strikeHitTime && !mt.attackFxFired) {
              mt.attackFxFired = true;
              const hSock = mt.grabSide === 'left' ? mt.leftHandSocket : mt.rightHandSocket;
              mt.root.updateMatrixWorld(true);
              hSock.getWorldPosition(_v1);
              const hitReach = 22.0 + mt.scale * 4.5;
              if (horizDist <= hitReach && this.pos.y <= mt.heightMeters * 1.25 && this.mindlessDamageLockTimer <= 0) {
                this.mindlessDamageLockTimer = 0.55;
                const rawDmg = 2.0 + Math.min(2.0, mt.scale * 0.5);
                const mult = this.titanBlocking ? 0.3 : this.titanHardened ? 0.5 : 1.0;
                const finalDmg = Math.max(60, Math.round(rawDmg * mult * 100));
                this.titanHp = Math.max(0, this.titanHp - finalDmg);

                if (this.titanHardened || this.titanBlocking) {
                  for (let k = 0; k < 14; k++) {
                    this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 20, 10 + Math.random() * 12, 0.72, 0.1, 0.35, 1.0);
                  }
                  this.audio.playElectricCrackle(0.55);
                  // Recoil attacker slightly when slamming into crystal hardening!
                  const rdx = mt.pos.x - this.pos.x;
                  const rdz = mt.pos.z - this.pos.z;
                  const rLen = Math.max(0.1, Math.hypot(rdx, rdz));
                  mt.vel.x += (rdx / rLen) * 14;
                  mt.vel.z += (rdz / rLen) * 14;
                } else {
                  this.spawnBloodDrop(_v1, 8.0, 3.2);
                  this.spawnTitanDebrisBurst(_v1, 10, 0.85);
                  this.spawnShockwave(_v1, _worldUp, 2.0, 16.0, 0.42, '#f8fafc');
                  this.audio.playTitanFootstep(1.15);
                  this.camShake = Math.max(this.camShake, 0.58);
                  // Unblocked heavy strike at low HP can knock off a hand!
                  if (this.titanHp < this.getTitanMaxHp() * 0.65 && Math.random() < 0.25) {
                    const targetHand: TitanPartKey = Math.random() > 0.5 ? 'rightHand' : 'leftHand';
                    if (this.titanParts[targetHand].state === 'ok') {
                      this.debugDamageTitanPart(targetHand);
                    }
                  }
                }
                this.pushHud();
              }
            }

            if (mt.attackTimer >= strikeEndTime && mt.aiState === 'titanStrikeWindup') {
              mt.aiState = 'chasing';
              mt.attackCooldown = 1.9 + Math.random() * 0.9;
            }
          }
        } else if (mt.aiState === 'titanBiteArm') {
          // Mindless Titan latches onto player's Attack Titan arm with its teeth, trying to tear it off!
          const side = mt.biteArmSide;
          const lowerArmKey: TitanPartKey = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
          const handKey: TitanPartKey = side === 'left' ? 'leftHand' : 'rightHand';
          const armStillIntact =
            this.titanParts[lowerArmKey].state === 'ok' || this.titanParts[handKey].state === 'ok';

          if (
            !isPlayerVulnTitan ||
            !armStillIntact ||
            mt.headExploded ||
            mt.blindTimer > 0 ||
            this.crystalFreezeSeqActive ||
            this.titanFallCrystalState !== 'none'
          ) {
            mt.aiState = 'chasing';
            mt.attackCooldown = 2.2;
          } else {
            mt.biteDuration += dt;
            mt.biteTickTimer -= dt;
            this.titan.root.updateMatrixWorld(true);
            const tArmSock = side === 'left' ? this.titan.leftHandSocket : this.titan.rightHandSocket;
            tArmSock.getWorldPosition(_v1);

            // If player jumped/dashed far away, shake them loose!
            const armDist = Math.hypot(mt.pos.x - _v1.x, mt.pos.z - _v1.z);
            if (armDist > 30.0 + mt.scale * 4.5 || this.pos.y > 14.0) {
              mt.aiState = 'stunned';
              mt.stunTimer = 1.6;
              mt.attackCooldown = 2.4;
            } else {
              // Pull Titan body tightly beside the player Titan's arm socket, mouth aimed at the forearm!
              const toArmX = _v1.x - mt.pos.x;
              const toArmZ = _v1.z - mt.pos.z;
              const tYaw = Math.atan2(-toArmX, -toArmZ);
              let yawDelta = tYaw - mt.yaw;
              while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
              while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
              mt.yaw += yawDelta * Math.min(1, dt * 8);
              const standOff = 4.2 + mt.scale * 0.9;
              const targetX = _v1.x + Math.sin(tYaw) * standOff;
              const targetZ = _v1.z + Math.cos(tYaw) * standOff;
              mt.pos.x = THREE.MathUtils.damp(mt.pos.x, targetX, 6.5, dt);
              mt.pos.z = THREE.MathUtils.damp(mt.pos.z, targetZ, 6.5, dt);

              // Aggressive chomping jaw + violent head shake!
              mt.jawOpenCur = 0.22 + Math.abs(Math.sin(this.elapsed * 18.0 + mt.id)) * 0.65;
              mt.headYaw = Math.sin(this.elapsed * 15.0 + mt.id) * 0.36;
              mt.headPitch = -0.22 + Math.sin(this.elapsed * 12.0 + mt.id) * 0.14;
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.58, 10, dt);

              if (mt.biteTickTimer <= 0) {
                mt.biteTickTimer = 0.65;
                if (this.titanHardened) {
                  // Teeth bounce off crystal hardening -> shatter stun!
                  for (let k = 0; k < 16; k++) {
                    this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 22, 12, 0.75, 0.1, 0.35, 1.0);
                  }
                  this.audio.playElectricCrackle(0.65);
                  this.setHardeningMsg('تحطّمت أسنان العملاق على تصلّب ذراعك!');
                  const rx = mt.pos.x - this.pos.x;
                  const rz = mt.pos.z - this.pos.z;
                  const rl = Math.max(0.1, Math.hypot(rx, rz));
                  mt.vel.x += (rx / rl) * 22;
                  mt.vel.z += (rz / rl) * 22;
                  mt.aiState = 'stunned';
                  mt.stunTimer = 2.8;
                  mt.attackCooldown = 3.2;
                } else {
                  this.spawnBloodDrop(_v1, 7.5, 3.2);
                  this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 4.5, 6.0, 1.8, 7.5, 1.5, 0.58);
                  this.audio.playFleshBite();
                  this.camShake = Math.max(this.camShake, 0.38);
                  this.titanHp = Math.max(0, this.titanHp - 180);
                  this.pushHud();
                }
              }

              // If player fails to shake/punch it off after 3.2s of tearing -> TEAR OFF the arm/hand!
              if (mt.biteDuration >= 3.2 && mt.aiState === 'titanBiteArm') {
                const severKey: TitanPartKey =
                  this.titanParts[lowerArmKey].state === 'ok' ? lowerArmKey : handKey;
                this.debugDamageTitanPart(severKey);
                this.audio.playFleshBite();
                this.spawnBloodDrop(_v1, 14.0, 4.5);
                this.spawnTitanDebrisBurst(_v1, 18, 1.15);
                this.camShake = Math.max(this.camShake, 0.85);
                const rx = mt.pos.x - this.pos.x;
                const rz = mt.pos.z - this.pos.z;
                const rl = Math.max(0.1, Math.hypot(rx, rz));
                mt.vel.x += (rx / rl) * 16;
                mt.vel.z += (rz / rl) * 16;
                mt.aiState = 'chasing';
                mt.attackCooldown = 3.2;
              }
            }
          }
        } else {
          // Idle or Chasing — DELIBERATELY slow heavy turning!
          mt.jawOpenCur = THREE.MathUtils.damp(mt.jawOpenCur, mt.expression === 'smiling' || mt.expression === 'happy' ? 0.14 : 0.04, 5, dt);
          if (mt.alerted && (targetPlayer || (mt.screamLureTimer ?? 0) > 0)) {
            mt.aiState = 'chasing';
            const useLureTarget = !canSeePlayer && (mt.screamLureTimer ?? 0) > 0 && mt.screamLurePos;
            const aimDx = useLureTarget ? mt.screamLurePos!.x - mt.pos.x : dx;
            const aimDz = useLureTarget ? mt.screamLurePos!.z - mt.pos.z : dz;
            const desiredYaw = Math.atan2(-aimDx, -aimDz);
            let diff = desiredYaw - mt.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const maxTurn = (mt.isCrawling ? mt.turnSpeed * 0.65 : mt.turnSpeed) * dt;
            mt.yaw += THREE.MathUtils.clamp(diff, -maxTurn, maxTurn);

            // Track player with head & eyes (even UP high!)
            mt.headYaw = THREE.MathUtils.damp(mt.headYaw, THREE.MathUtils.clamp(diff, -0.78, 0.78), 3.6, dt);
            const targetHeadPitch = THREE.MathUtils.clamp(Math.atan2(dy, horizDist), -0.55, 0.78);
            mt.headPitch = THREE.MathUtils.damp(mt.headPitch, targetHeadPitch, 4.2, dt);

            const canMove = mt.isCrawling ? canMindlessCrawl(mt) : true;
            const stopDist = (this.isInTitanForm() ? 14.5 : 8.2) + mt.scale * 3.0;
            const ab = mt.abnormalBehavior;
            const isQuad = mt.species === 'abnormal' && ab === 'quadruped';
            const walkMul =
              mt.species !== 'abnormal'
                ? 3.2 - Math.min(1.1, mt.scale * 0.25)
                : ab === 'sprint'
                  ? 6.4
                  : ab === 'quadruped'
                    ? 6.8
                    : ab === 'flail'
                      ? 5.6
                      : ab === 'selfHug'
                        ? 5.8
                        : 4.8;
            if (canMove && horizDist > stopDist) {
              const spd = mt.isCrawling ? mt.crawlSpeed : mt.walkSpeed;
              const moveX = -Math.sin(mt.yaw) * spd * dt;
              const moveZ = -Math.cos(mt.yaw) * spd * dt;
              mt.pos.x += moveX;
              mt.pos.z += moveZ;
              mt.walkPhase += dt * (mt.isCrawling ? (mt.species === 'abnormal' ? 3.8 : 2.4) : walkMul);
            }

            // Solid collision against cached Crystal Ice Walls, Test Pillars & Arena Towers!
            const mRad = 3.2 * mt.scale;
            const cachedCols = this.mindlessStaticColliders;
            if (cachedCols) {
              for (let c = 0; c < cachedCols.length; c++) {
                const entry = cachedCols[c];
                if (entry.isCrystal && !this.crystalStatueActive) continue;
                const col = entry.col;
                const cdx = mt.pos.x - col.x;
                const cdz = mt.pos.z - col.z;
                const ex = col.halfW + mRad;
                const ez = col.halfD + mRad;
                if (Math.abs(cdx) < ex && Math.abs(cdz) < ez) {
                  const penX = ex - Math.abs(cdx);
                  const penZ = ez - Math.abs(cdz);
                  if (penX < penZ) mt.pos.x = col.x + (cdx >= 0 ? ex : -ex);
                  else mt.pos.z = col.z + (cdz >= 0 ? ez : -ez);
                }
              }
            }

            // Keep Mindless & Abnormal Titans inside the 8-tower arena ring
            const ac = this.world.mindlessArenaCenter;
            const dArena = Math.hypot(mt.pos.x - ac.x, mt.pos.z - ac.z);
            const maxMtDist = Math.max(40, 96 - mRad);
            if (dArena > maxMtDist) {
              const aAng = Math.atan2(mt.pos.z - ac.z, mt.pos.x - ac.x);
              mt.pos.x = ac.x + Math.cos(aAng) * maxMtDist;
              mt.pos.z = ac.z + Math.sin(aAng) * maxMtDist;
            }

            // Distinct Jump Attacks:
            // - Quadruped (4-legged): leaps mouth-first toward airborne or mid-range target!
            // - Two-legged Jumper: dives forward into a belly-flop slam, then slowly gets back up!
            if (
              mt.species === 'abnormal' &&
              !isTransformProtected &&
              !mt.isCrawling &&
              !mt.isFalling &&
              mt.blindTimer <= 0 &&
              mt.jumpCooldown <= 0 &&
              (isPlayerHuman || isPlayerVulnTitan)
            ) {
              const wantsQuadMouthJump =
                ab === 'quadruped' &&
                horizDist >= 18.0 &&
                horizDist <= 64.0 &&
                Math.abs(diff) < 0.78 &&
                (this.pos.y >= 3.2 || Math.random() < dt * 1.35);
              const wantsBellyFlopJump =
                ab === 'jumper' &&
                horizDist >= 14.0 &&
                horizDist <= 52.0 &&
                Math.abs(diff) < 0.72 &&
                this.pos.y <= 10.0 &&
                Math.random() < dt * 1.45;
              if (wantsQuadMouthJump || wantsBellyFlopJump) {
                mt.aiState = 'jumpLunge';
                mt.jumpTimer = 0;
                mt.jumpFxFired = false;
                mt.grabTargetPos.copy(this.pos);
              }
            }

            // Human multi-angle grab attempt: Ground forward, High/Overhead air, OR Behind-on-Nape!
            const canL = mt.parts.leftUpperArm.state === 'ok' && mt.parts.leftLowerArm.state === 'ok' && mt.parts.leftHand.state === 'ok';
            const canR = mt.parts.rightUpperArm.state === 'ok' && mt.parts.rightLowerArm.state === 'ok' && mt.parts.rightHand.state === 'ok';
            if (
              isPlayerHuman &&
              !this.playerGrabbed &&
              this.mindlessDamageLockTimer <= 0 &&
              mt.blindTimer <= 0 &&
              mt.grabCooldown <= 0 &&
              !mt.isCrawling &&
              mt.aiState === 'chasing' &&
              (canL || canR) &&
              horizDist <= 38 + mt.scale * 14
            ) {
              mt.root.updateMatrixWorld(true);
              mt.napeSocket.getWorldPosition(_v1);
              const napeDist = Math.hypot(this.pos.x - _v1.x, this.pos.y + 1.0 - _v1.y, this.pos.z - _v1.z);
              const shoulderCenterY = mt.pos.y + 11.2 * mt.scale;
              const highDist = Math.hypot(dx, this.pos.y - shoulderCenterY, dz);

              let pickedMode: 'ground' | 'high' | 'nape' | 'mouthGround' | null = null;
              if (napeDist <= 9.5 + mt.scale * 4.2 && Math.abs(diff) >= 0.72) {
                pickedMode = 'nape';
              } else if (
                this.pos.y >= mt.heightMeters * 0.65 &&
                this.pos.y <= mt.heightMeters * 1.85 &&
                highDist <= 14.5 + mt.scale * 6.0 &&
                Math.abs(diff) < 1.15
              ) {
                pickedMode = 'high';
              } else {
                const grabStartRange = (isQuad ? 18.0 : 14.0) + mt.scale * 4.8;
                if (
                  horizDist <= grabStartRange &&
                  this.pos.y <= mt.heightMeters * 1.12 &&
                  Math.abs(diff) < 0.85
                ) {
                  // Quadrupeds lunge to bite/catch grounded players WITH THEIR MOUTH!
                  pickedMode = isQuad && this.pos.y <= 6.5 && !mt.headExploded ? 'mouthGround' : 'ground';
                }
              }

              if (pickedMode) {
                mt.grabMode = pickedMode;
                if (pickedMode === 'nape') {
                  // Pick the arm closest to the player's side behind the nape!
                  _v1.copy(this.pos);
                  mt.root.worldToLocal(_v1);
                  mt.grabSide = _v1.x >= 0 ? (canR ? 'right' : 'left') : (canL ? 'left' : 'right');
                } else {
                  mt.grabSide = canR && (!canL || Math.random() > 0.5) ? 'right' : 'left';
                }
                mt.aiState = 'grabWindup';
                mt.grabTimer = 0;
                mt.grabFxFired = false;
                mt.grabYawLocked = false;
                mt.grabTargetPos.copy(this.pos);
              }
            }

            // Mindless/Abnormal Titan vs Player Attack Titan (only when fully transformed — NOT forming/roaring!)
            const titanAtkRange = 19.0 + mt.scale * 4.6;
            if (
              isPlayerVulnTitan &&
              !this.crystalFreezeSeqActive &&
              this.titanFallCrystalState === 'none' &&
              mt.blindTimer <= 0 &&
              mt.attackCooldown <= 0 &&
              mt.aiState === 'chasing' &&
              horizDist <= titanAtkRange &&
              this.pos.y <= mt.heightMeters * 1.25 &&
              Math.abs(diff) < 0.92
            ) {
              const canLArm = mt.parts.leftUpperArm.state === 'ok' && mt.parts.leftLowerArm.state === 'ok';
              const canRArm = mt.parts.rightUpperArm.state === 'ok' && mt.parts.rightLowerArm.state === 'ok';
              const leftArmFree =
                (this.titanParts.leftLowerArm.state === 'ok' || this.titanParts.leftHand.state === 'ok') &&
                !leftArmBitten;
              const rightArmFree =
                (this.titanParts.rightLowerArm.state === 'ok' || this.titanParts.rightHand.state === 'ok') &&
                !rightArmBitten;

              if (!mt.headExploded && (leftArmFree || rightArmFree) && Math.random() < 0.42) {
                mt.aiState = 'titanBiteArm';
                mt.biteArmSide = rightArmFree && (!leftArmFree || Math.random() > 0.5) ? 'right' : 'left';
                if (mt.biteArmSide === 'left') leftArmBitten = true;
                else rightArmBitten = true;
                mt.biteDuration = 0;
                mt.biteTickTimer = 0.35;
              } else if (canLArm || canRArm) {
                mt.grabSide = canRArm && (!canLArm || Math.random() > 0.5) ? 'right' : 'left';
                mt.aiState = 'titanStrikeWindup';
                mt.attackTimer = 0;
                mt.attackFxFired = false;
              }
            }

            // Distinct torso & head posture per Abnormal persona!
            if (isQuad) {
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.04, 8, dt);
              mt.headPitch = THREE.MathUtils.damp(mt.headPitch, 0.92 + THREE.MathUtils.clamp(targetHeadPitch, -0.25, 0.4), 7, dt);
              mt.bodyRollCur = THREE.MathUtils.damp(mt.bodyRollCur, Math.sin(mt.walkPhase) * 0.08, 7, dt);
            } else if (mt.species === 'abnormal' && ab === 'sprint') {
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.36, 7, dt);
              mt.bodyRollCur = THREE.MathUtils.damp(mt.bodyRollCur, Math.sin(mt.walkPhase * 0.5) * 0.08, 6, dt);
            } else if (mt.species === 'abnormal' && ab === 'selfHug') {
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.32, 7, dt);
              mt.bodyRollCur = THREE.MathUtils.damp(mt.bodyRollCur, Math.sin(this.elapsed * 5.2 + mt.flailSeed) * 0.12, 7, dt);
              mt.headPitch = THREE.MathUtils.damp(mt.headPitch, THREE.MathUtils.clamp(targetHeadPitch * 0.45 - 0.18, -0.5, 0.35), 6, dt);
            } else if (mt.species === 'abnormal' && ab === 'flail') {
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.18 + Math.sin(this.elapsed * 6.5 + mt.flailSeed) * 0.12, 8, dt);
              mt.bodyRollCur = THREE.MathUtils.damp(mt.bodyRollCur, Math.sin(this.elapsed * 7.2 + mt.flailSeed) * 0.24, 9, dt);
            } else {
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, mt.isCrawling ? -0.05 : -0.1, 6, dt);
              mt.bodyRollCur = THREE.MathUtils.damp(mt.bodyRollCur, 0, 6, dt);
            }
          } else {
            mt.aiState = 'idle';
            mt.headYaw = Math.sin(this.elapsed * 0.45 + mt.idleScanSeed) * 0.35;
            if (isQuadUnit) {
              mt.headPitch = 0.96 + Math.sin(this.elapsed * 0.4 + mt.idleScanSeed) * 0.1;
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.04, 6, dt);
              mt.bodyRollCur = THREE.MathUtils.damp(mt.bodyRollCur, 0, 6, dt);
            } else if (mt.species === 'abnormal' && mt.abnormalBehavior === 'selfHug') {
              mt.headPitch = -0.24 + Math.sin(this.elapsed * 16 + mt.flailSeed) * 0.04;
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, -0.34, 6, dt);
              mt.bodyRollCur = THREE.MathUtils.damp(mt.bodyRollCur, Math.sin(this.elapsed * 3.8 + mt.flailSeed) * 0.06, 6, dt);
            } else {
              mt.headPitch = Math.sin(this.elapsed * 0.25 + mt.idleScanSeed) * 0.08;
              mt.torsoPitch = THREE.MathUtils.damp(mt.torsoPitch, mt.isCrawling ? -0.05 : -0.1, 6, dt);
              mt.bodyRollCur = THREE.MathUtils.damp(mt.bodyRollCur, 0, 6, dt);
            }
          }
        }

        // Smooth hip elevation & crawling / quadruped pose (skip states that manage their own hip posture!)
        if (
          mt.aiState !== 'grabWindup' &&
          mt.aiState !== 'jumpLunge' &&
          mt.aiState !== 'bellyRecover' &&
          !(isQuadUnit && (mt.aiState === 'stunned' || mt.aiState === 'grabbing'))
        ) {
          const isQuadActive =
            mt.species === 'abnormal' &&
            mt.abnormalBehavior === 'quadruped' &&
            (mt.aiState === 'chasing' || mt.aiState === 'idle') &&
            !mt.isCrawling;
          const targetHipY = mt.isCrawling ? 2.4 : isQuadActive ? 3.2 : 7.2;
          const targetHipRotX = mt.isCrawling ? -1.42 : isQuadActive ? -1.24 : 0;
          mt.hipYCur = THREE.MathUtils.damp(mt.hipYCur, targetHipY, 7.5, dt);
          mt.hipRotXCur = THREE.MathUtils.damp(mt.hipRotXCur, targetHipRotX, 6.5, dt);
        }
      }

      // ── Vertical gravity, airborne knockback & lethal fall impact for Mindless Titans ──
      const wasAirborne = mt.isFalling || mt.pos.y > 0.05 || mt.vel.y > 0.05;
      if (Math.abs(mt.vel.x) > 0.05 || Math.abs(mt.vel.z) > 0.05) {
        mt.pos.x += mt.vel.x * dt;
        mt.pos.z += mt.vel.z * dt;
        const drag = Math.exp(-(wasAirborne ? 1.2 : 5.2) * dt);
        mt.vel.x *= drag;
        mt.vel.z *= drag;
        if (this.mindlessArenaActive) {
          const ac = this.world.mindlessArenaCenter;
          const mRad = 3.2 * mt.scale;
          const dArena = Math.hypot(mt.pos.x - ac.x, mt.pos.z - ac.z);
          const maxMtDist = Math.max(40, 96 - mRad);
          if (dArena > maxMtDist) {
            const aAng = Math.atan2(mt.pos.z - ac.z, mt.pos.x - ac.x);
            mt.pos.x = ac.x + Math.cos(aAng) * maxMtDist;
            mt.pos.z = ac.z + Math.sin(aAng) * maxMtDist;
            mt.vel.x *= -0.25;
            mt.vel.z *= -0.25;
          }
        }
      }
      if (wasAirborne) {
        mt.isFalling = true;
        mt.vel.y -= 42.0 * dt;
        mt.pos.y += mt.vel.y * dt;
        if (mt.pos.y > mt.peakY) mt.peakY = mt.pos.y;
        if (mt.pos.y <= 0) {
          const fallDist = mt.peakY;
          const impactSpeed = -mt.vel.y;
          mt.pos.y = 0;
          mt.vel.y = 0;
          mt.isFalling = false;
          mt.peakY = 0;
          const wasSelfJump = mt.selfJumpSafe;
          mt.selfJumpSafe = false;
          const isLethalFall = wasSelfJump
            ? fallDist >= 48.0 || impactSpeed >= 64.0
            : fallDist >= 22.0 || impactSpeed >= 38.0;
          if (mt.aiState !== 'dying' && mt.aiState !== 'dead' && isLethalFall) {
            this.spawnShockwave(mt.pos, _worldUp, 2.8, 28.0 * Math.min(1.6, mt.scale * 0.65), 0.64, '#d6cfc2');
            for (let k = 0; k < 18; k++) {
              this.spawnSprite(this.dustSprites, mt.pos, _worldUp, 18, 9, 3.0, 14.0, 1.8, 0.72);
            }
            for (let k = 0; k < 10; k++) {
              this.spawnBloodDrop(mt.pos, 9.0, 3.6);
            }
            this.audio.playTitanFootstep(1.9 * Math.min(1.7, mt.scale * 0.7));
            this.camShake = Math.max(this.camShake, 0.95);
            this.killMindlessTitan(mt, fallDist >= 32.0 || impactSpeed >= 48.0);
          } else if (impactSpeed >= 12.0) {
            this.spawnShockwave(mt.pos, _worldUp, 1.8, 16.0, 0.44, '#d6cfc2');
            for (let k = 0; k < 8; k++) {
              this.spawnSprite(this.dustSprites, mt.pos, _worldUp, 10, 6, 2.2, 10.0, 1.3, 0.58);
            }
            this.audio.playTitanFootstep(1.0);
          }
        }
      }

      // ── Apply Articulated Pose Transforms ──
      mt.root.position.copy(mt.pos);
      mt.root.rotation.y = mt.yaw;
      if (this.tuning.titanAnimLod && (mt.aiState === 'chasing' || mt.aiState === 'idle')) {
        const ldx = mt.pos.x - camPos.x;
        const ldz = mt.pos.z - camPos.z;
        const lDistSq = ldx * ldx + ldz * ldz;
        const stride = lDistSq > 165 * 165 ? 4 : lDistSq > 95 * 95 ? 2 : 1;
        if (stride > 1 && ((this.frameCounter + mt.id) % stride) !== 0) {
          continue;
        }
      }
      mt.hipGroup.position.y = mt.hipYCur;
      mt.hipGroup.rotation.x = mt.hipRotXCur;
      mt.torsoGroup.rotation.x = mt.torsoPitch;
      mt.torsoGroup.rotation.z = mt.bodyRollCur;
      mt.headGroup.rotation.y = mt.headYaw;
      mt.headGroup.rotation.x = mt.headPitch;
      mt.jawGroup.rotation.x = -mt.jawOpenCur;

      const sw = mt.aiState === 'chasing' ? Math.sin(mt.walkPhase) : 0;
      const cw = mt.aiState === 'chasing' ? Math.cos(mt.walkPhase) : 0;
      // Reset shoulder/elbow Z each frame so non-abnormal states never retain weird sideways angles
      mt.leftShoulder.rotation.z = 0;
      mt.rightShoulder.rotation.z = 0;
      mt.leftElbow.rotation.z = 0;
      mt.rightElbow.rotation.z = 0;

      if (isQuadUnit && (mt.aiState === 'dying' || mt.aiState === 'dead')) {
        // Quadruped special death animation: drops flat onto ground with BOTH arms spread WIDE open!
        const spreadT =
          mt.aiState === 'dying'
            ? THREE.MathUtils.clamp(mt.dyingTimer / MINDLESS_DYING_DURATION, 0, 1) * 0.45
            : THREE.MathUtils.clamp(0.45 + mt.deadAge / 0.55, 0, 1);
        mt.leftShoulder.rotation.x = THREE.MathUtils.lerp(1.25, 1.48, spreadT);
        mt.rightShoulder.rotation.x = THREE.MathUtils.lerp(1.25, 1.48, spreadT);
        mt.leftShoulder.rotation.z = THREE.MathUtils.lerp(0, -1.32, spreadT);
        mt.rightShoulder.rotation.z = THREE.MathUtils.lerp(0, 1.32, spreadT);
        mt.leftElbow.rotation.x = THREE.MathUtils.lerp(0.45, 0.14, spreadT);
        mt.rightElbow.rotation.x = THREE.MathUtils.lerp(0.45, 0.14, spreadT);
        mt.leftHip.rotation.x = THREE.MathUtils.lerp(0.95, 0.16, spreadT);
        mt.rightHip.rotation.x = THREE.MathUtils.lerp(0.95, 0.16, spreadT);
        mt.leftKnee.rotation.x = THREE.MathUtils.lerp(-0.82, -0.06, spreadT);
        mt.rightKnee.rotation.x = THREE.MathUtils.lerp(-0.82, -0.06, spreadT);
      } else if (mt.aiState === 'grabWindup') {
        const isNape = mt.grabMode === 'nape';
        const isHigh = mt.grabMode === 'high';
        const isMouthGround = mt.grabMode === 'mouthGround';
        const totalDur = isNape ? 1.05 : isHigh ? 1.12 : isMouthGround ? 1.02 : 1.18;
        const telegraphEnd = isNape ? 0.44 : isMouthGround ? 0.42 : 0.48;
        const lungeEnd = isNape ? 0.80 : isMouthGround ? 0.78 : 0.84;
        const targetRelY = THREE.MathUtils.clamp(mt.grabTargetPos.y / Math.max(1, mt.scale), 0, 18);
        const bendWeight =
          mt.grabTimer < lungeEnd
            ? Math.min(1, mt.grabTimer / 0.34)
            : 1 - THREE.MathUtils.clamp((mt.grabTimer - lungeEnd) / (totalDur - lungeEnd), 0, 1);

        if (isNape) {
          // Reach high up & BACK over the shoulder directly across the nape!
          mt.leftHip.rotation.x = 0.12 * bendWeight;
          mt.rightHip.rotation.x = -0.12 * bendWeight;
          mt.leftKnee.rotation.x = -0.18 * bendWeight;
          mt.rightKnee.rotation.x = -0.18 * bendWeight;
          const sideSign = mt.grabSide === 'right' ? 1 : -1;
          let armX = 0;
          let armZ = 0;
          let elX = 0.3;
          if (mt.grabTimer < telegraphEnd) {
            const cT = mt.grabTimer / telegraphEnd;
            armX = THREE.MathUtils.lerp(0.2, 2.55, cT);
            armZ = sideSign * THREE.MathUtils.lerp(0, 0.45, cT);
            elX = THREE.MathUtils.lerp(0.3, 0.85, cT);
          } else if (mt.grabTimer < lungeEnd) {
            const lT = (mt.grabTimer - telegraphEnd) / (lungeEnd - telegraphEnd);
            armX = THREE.MathUtils.lerp(2.55, 3.65, Math.min(1, lT * 1.4));
            armZ = sideSign * THREE.MathUtils.lerp(0.45, -0.58, Math.min(1, lT * 1.4));
            elX = THREE.MathUtils.lerp(0.85, 1.85, Math.min(1, lT * 1.4));
          } else {
            const rT = (mt.grabTimer - lungeEnd) / (totalDur - lungeEnd);
            armX = THREE.MathUtils.lerp(3.65, 0.15, rT);
            armZ = sideSign * THREE.MathUtils.lerp(-0.58, 0, rT);
            elX = THREE.MathUtils.lerp(1.85, 0.25, rT);
          }
          if (mt.grabSide === 'right') {
            mt.rightShoulder.rotation.x = armX;
            mt.rightShoulder.rotation.z = armZ;
            mt.rightElbow.rotation.x = elX;
            mt.leftShoulder.rotation.x = -0.22 * bendWeight;
          } else {
            mt.leftShoulder.rotation.x = armX;
            mt.leftShoulder.rotation.z = armZ;
            mt.leftElbow.rotation.x = elX;
            mt.rightShoulder.rotation.x = -0.22 * bendWeight;
          }
        } else if (isHigh) {
          // Reach straight UP overhead — Quadrupeds strictly stretch ONLY ONE hand up & keep the other braced down!
          mt.leftHip.rotation.x = isQuadUnit ? 0.85 : 0.08 * bendWeight;
          mt.rightHip.rotation.x = isQuadUnit ? 0.85 : -0.08 * bendWeight;
          mt.leftKnee.rotation.x = isQuadUnit ? -0.95 : -0.1;
          mt.rightKnee.rotation.x = isQuadUnit ? -0.95 : -0.1;
          let armX = 0;
          let elX = 0.25;
          if (mt.grabTimer < telegraphEnd) {
            const cT = mt.grabTimer / telegraphEnd;
            armX = THREE.MathUtils.lerp(0.2, 1.45, cT);
            elX = THREE.MathUtils.lerp(0.25, 0.9, cT);
          } else if (mt.grabTimer < lungeEnd) {
            const lT = (mt.grabTimer - telegraphEnd) / (lungeEnd - telegraphEnd);
            armX = THREE.MathUtils.lerp(1.45, isQuadUnit ? 3.1 : 2.95, Math.min(1, lT * 1.45));
            elX = THREE.MathUtils.lerp(0.9, 0.1, Math.min(1, lT * 1.35));
          } else {
            const rT = (mt.grabTimer - lungeEnd) / (totalDur - lungeEnd);
            armX = THREE.MathUtils.lerp(isQuadUnit ? 3.1 : 2.95, isQuadUnit ? 1.25 : 0.1, rT);
            elX = 0.22;
          }
          if (mt.grabSide === 'right') {
            mt.rightShoulder.rotation.x = armX;
            mt.rightElbow.rotation.x = elX;
            mt.leftShoulder.rotation.x = isQuadUnit ? 1.12 : 2.0 * bendWeight * 0.45;
            mt.leftElbow.rotation.x = isQuadUnit ? 0.22 : 0.3;
          } else {
            mt.leftShoulder.rotation.x = armX;
            mt.leftElbow.rotation.x = elX;
            mt.rightShoulder.rotation.x = isQuadUnit ? 1.12 : 2.0 * bendWeight * 0.45;
            mt.rightElbow.rotation.x = isQuadUnit ? 0.22 : 0.3;
          }
        } else if (isMouthGround) {
          // Quadruped coils on all fours & snaps jaws forward along the ground!
          const lT = THREE.MathUtils.clamp((mt.grabTimer - telegraphEnd) / (lungeEnd - telegraphEnd), 0, 1);
          const coil = mt.grabTimer < telegraphEnd ? mt.grabTimer / telegraphEnd : 1 - lT * 0.6;
          mt.leftHip.rotation.x = 1.05 + coil * 0.28;
          mt.rightHip.rotation.x = 1.05 + coil * 0.28;
          mt.leftKnee.rotation.x = -1.25;
          mt.rightKnee.rotation.x = -1.25;
          mt.leftShoulder.rotation.x = mt.grabTimer < telegraphEnd ? 1.48 : 0.72;
          mt.rightShoulder.rotation.x = mt.grabTimer < telegraphEnd ? 1.48 : 0.72;
          mt.leftShoulder.rotation.z = -0.25;
          mt.rightShoulder.rotation.z = 0.25;
          mt.leftElbow.rotation.x = mt.grabTimer < telegraphEnd ? 0.85 : 0.28;
          mt.rightElbow.rotation.x = mt.grabTimer < telegraphEnd ? 0.85 : 0.28;
        } else {
          // Ground crouch & forward lunge grab
          const crouchDepth = THREE.MathUtils.clamp(1.0 - targetRelY * 0.085, 0.2, 1.0);
          mt.leftHip.rotation.x = THREE.MathUtils.lerp(0, 0.78 * crouchDepth, bendWeight);
          mt.rightHip.rotation.x = THREE.MathUtils.lerp(0, 0.78 * crouchDepth, bendWeight);
          mt.leftKnee.rotation.x = THREE.MathUtils.lerp(0, -1.36 * crouchDepth, bendWeight);
          mt.rightKnee.rotation.x = THREE.MathUtils.lerp(0, -1.36 * crouchDepth, bendWeight);

          const aimAngle = THREE.MathUtils.clamp(1.18 + targetRelY * 0.08, 1.05, 1.95);
          let armRotX = 0;
          let elbowRotX = 0.25;
          if (mt.grabTimer < telegraphEnd) {
            const coilT = mt.grabTimer / telegraphEnd;
            armRotX = THREE.MathUtils.lerp(0.15, -0.55, coilT);
            elbowRotX = THREE.MathUtils.lerp(0.2, 0.95, coilT);
          } else if (mt.grabTimer < lungeEnd) {
            const lT = (mt.grabTimer - telegraphEnd) / (lungeEnd - telegraphEnd);
            armRotX = THREE.MathUtils.lerp(-0.55, aimAngle, Math.min(1, lT * 1.45));
            elbowRotX = THREE.MathUtils.lerp(0.95, 0.14, Math.min(1, lT * 1.3));
          } else {
            const rT = (mt.grabTimer - lungeEnd) / (totalDur - lungeEnd);
            armRotX = THREE.MathUtils.lerp(aimAngle, 0.1, rT);
            elbowRotX = 0.25;
          }
          if (mt.grabSide === 'right') {
            mt.rightShoulder.rotation.x = armRotX;
            mt.rightElbow.rotation.x = elbowRotX;
            mt.leftShoulder.rotation.x = -0.35 * bendWeight;
            mt.leftElbow.rotation.x = 0.3;
          } else {
            mt.leftShoulder.rotation.x = armRotX;
            mt.leftElbow.rotation.x = elbowRotX;
            mt.rightShoulder.rotation.x = -0.35 * bendWeight;
            mt.rightElbow.rotation.x = 0.3;
          }
        }
      } else if (mt.aiState === 'jumpLunge') {
        if (isQuadUnit) {
          if (!mt.jumpFxFired) {
            // Coiled four-legged beast crouch before pouncing mouth-first
            mt.leftHip.rotation.x = 1.28;
            mt.rightHip.rotation.x = 1.28;
            mt.leftKnee.rotation.x = -1.6;
            mt.rightKnee.rotation.x = -1.6;
            mt.leftShoulder.rotation.x = 1.55;
            mt.rightShoulder.rotation.x = 1.55;
            mt.leftShoulder.rotation.z = -0.32;
            mt.rightShoulder.rotation.z = 0.32;
            mt.leftElbow.rotation.x = 0.95;
            mt.rightElbow.rotation.x = 0.95;
          } else {
            // Stretched horizontal predator lunge flying mouth-first!
            mt.leftShoulder.rotation.x = 2.65;
            mt.rightShoulder.rotation.x = 2.65;
            mt.leftShoulder.rotation.z = -0.48;
            mt.rightShoulder.rotation.z = 0.48;
            mt.leftElbow.rotation.x = 0.25;
            mt.rightElbow.rotation.x = 0.25;
            mt.leftHip.rotation.x = -0.25;
            mt.rightHip.rotation.x = -0.15;
            mt.leftKnee.rotation.x = -0.32;
            mt.rightKnee.rotation.x = -0.48;
          }
        } else if (!mt.jumpFxFired) {
          // Two-legged belly-flop crouch windup
          mt.leftHip.rotation.x = 0.92;
          mt.rightHip.rotation.x = 0.92;
          mt.leftKnee.rotation.x = -1.55;
          mt.rightKnee.rotation.x = -1.55;
          mt.leftShoulder.rotation.x = -0.7;
          mt.rightShoulder.rotation.x = -0.7;
          mt.leftElbow.rotation.x = 0.85;
          mt.rightElbow.rotation.x = 0.85;
        } else {
          // Plunging forward face-down belly-flop dive!
          mt.leftShoulder.rotation.x = 2.35;
          mt.rightShoulder.rotation.x = 2.35;
          mt.leftShoulder.rotation.z = -0.62;
          mt.rightShoulder.rotation.z = 0.62;
          mt.leftElbow.rotation.x = 0.28;
          mt.rightElbow.rotation.x = 0.28;
          mt.leftHip.rotation.x = -0.18;
          mt.rightHip.rotation.x = -0.12;
          mt.leftKnee.rotation.x = -0.22;
          mt.rightKnee.rotation.x = -0.34;
        }
      } else if (mt.aiState === 'bellyRecover') {
        const t = mt.jumpTimer;
        if (t < 1.35) {
          // Sprawled flat face-down on its stomach
          mt.leftShoulder.rotation.x = 1.68;
          mt.rightShoulder.rotation.x = 1.68;
          mt.leftShoulder.rotation.z = -0.95;
          mt.rightShoulder.rotation.z = 0.95;
          mt.leftElbow.rotation.x = 0.55;
          mt.rightElbow.rotation.x = 0.55;
          mt.leftHip.rotation.x = 0.1;
          mt.rightHip.rotation.x = 0.1;
          mt.leftKnee.rotation.x = -0.12;
          mt.rightKnee.rotation.x = -0.12;
        } else if (t < 2.35) {
          // Pushing slowly up with hands planted under chest and knees drawn in
          const u = (t - 1.35) / 1.0;
          const e = u * u * (3 - 2 * u);
          mt.leftShoulder.rotation.x = THREE.MathUtils.lerp(1.68, 0.92, e);
          mt.rightShoulder.rotation.x = THREE.MathUtils.lerp(1.68, 0.92, e);
          mt.leftShoulder.rotation.z = THREE.MathUtils.lerp(-0.95, -0.18, e);
          mt.rightShoulder.rotation.z = THREE.MathUtils.lerp(0.95, 0.18, e);
          mt.leftElbow.rotation.x = THREE.MathUtils.lerp(0.55, 0.22, e);
          mt.rightElbow.rotation.x = THREE.MathUtils.lerp(0.55, 0.22, e);
          mt.leftHip.rotation.x = THREE.MathUtils.lerp(0.1, 0.95, e);
          mt.rightHip.rotation.x = THREE.MathUtils.lerp(0.1, 0.95, e);
          mt.leftKnee.rotation.x = THREE.MathUtils.lerp(-0.12, -1.35, e);
          mt.rightKnee.rotation.x = THREE.MathUtils.lerp(-0.12, -1.35, e);
        } else {
          // Slowly rising back up from hands/knees to standing
          const u = THREE.MathUtils.clamp((t - 2.35) / 0.9, 0, 1);
          const e = u * u * (3 - 2 * u);
          if (mt.isCrawling) {
            mt.leftShoulder.rotation.x = 1.35;
            mt.rightShoulder.rotation.x = 1.35;
            mt.leftElbow.rotation.x = 0.35;
            mt.rightElbow.rotation.x = 0.35;
            mt.leftHip.rotation.x = 0.15;
            mt.rightHip.rotation.x = 0.15;
            mt.leftKnee.rotation.x = -0.1;
            mt.rightKnee.rotation.x = -0.1;
          } else {
            mt.leftShoulder.rotation.x = THREE.MathUtils.lerp(0.92, 0.08, e);
            mt.rightShoulder.rotation.x = THREE.MathUtils.lerp(0.92, 0.08, e);
            mt.leftShoulder.rotation.z = THREE.MathUtils.lerp(-0.18, 0, e);
            mt.rightShoulder.rotation.z = THREE.MathUtils.lerp(0.18, 0, e);
            mt.leftElbow.rotation.x = THREE.MathUtils.lerp(0.22, 0.18, e);
            mt.rightElbow.rotation.x = THREE.MathUtils.lerp(0.22, 0.18, e);
            mt.leftHip.rotation.x = THREE.MathUtils.lerp(0.95, 0, e);
            mt.rightHip.rotation.x = THREE.MathUtils.lerp(0.95, 0, e);
            mt.leftKnee.rotation.x = THREE.MathUtils.lerp(-1.35, 0, e);
            mt.rightKnee.rotation.x = THREE.MathUtils.lerp(-1.35, 0, e);
          }
        }
      } else if (mt.aiState === 'titanStrikeWindup') {
        const hitT = 0.56;
        let armX = 0;
        let elX = 0.3;
        if (mt.attackTimer < hitT) {
          const wT = mt.attackTimer / hitT;
          armX = THREE.MathUtils.lerp(0.2, 2.55, wT);
          elX = THREE.MathUtils.lerp(0.3, 0.72, wT);
        } else {
          const sT = THREE.MathUtils.clamp((mt.attackTimer - hitT) / 0.26, 0, 1);
          armX = THREE.MathUtils.lerp(2.55, 0.92, sT);
          elX = THREE.MathUtils.lerp(0.72, 0.15, sT);
        }
        if (mt.grabSide === 'right') {
          mt.rightShoulder.rotation.x = armX;
          mt.rightElbow.rotation.x = elX;
          mt.leftShoulder.rotation.x = -0.3;
          mt.leftElbow.rotation.x = 0.35;
        } else {
          mt.leftShoulder.rotation.x = armX;
          mt.leftElbow.rotation.x = elX;
          mt.rightShoulder.rotation.x = -0.3;
          mt.rightElbow.rotation.x = 0.35;
        }
        mt.leftHip.rotation.x = 0.18;
        mt.rightHip.rotation.x = -0.18;
        mt.leftKnee.rotation.x = -0.12;
        mt.rightKnee.rotation.x = -0.12;
      } else if (mt.aiState === 'titanBiteArm') {
        const tug = Math.sin(this.elapsed * 16 + mt.id) * 0.24;
        mt.leftShoulder.rotation.x = 1.48 + tug;
        mt.rightShoulder.rotation.x = 1.48 - tug;
        mt.leftElbow.rotation.x = 1.15;
        mt.rightElbow.rotation.x = 1.15;
        mt.leftHip.rotation.x = 0.28;
        mt.rightHip.rotation.x = 0.28;
        mt.leftKnee.rotation.x = -0.42;
        mt.rightKnee.rotation.x = -0.42;
      } else if (mt.aiState === 'grabbing') {
        const pull = THREE.MathUtils.clamp(mt.grabTimer / this.MINDLESS_GRAB_TIME_LIMIT, 0, 1);
        const isInMouth =
          mt.grabMode === 'mouthJump' ||
          mt.grabMode === 'mouthGround' ||
          mt.grabMode === 'mouthDirect';
        if (isQuadUnit) {
          mt.leftShoulder.rotation.x = 1.25;
          mt.rightShoulder.rotation.x = 1.25;
          mt.leftElbow.rotation.x = 0.35;
          mt.rightElbow.rotation.x = 0.35;
          mt.leftHip.rotation.x = 0.92;
          mt.rightHip.rotation.x = 0.92;
          mt.leftKnee.rotation.x = -0.82;
          mt.rightKnee.rotation.x = -0.82;
        } else if (isInMouth) {
          mt.leftShoulder.rotation.x = 0.65;
          mt.rightShoulder.rotation.x = 0.65;
          mt.leftElbow.rotation.x = 0.9;
          mt.rightElbow.rotation.x = 0.9;
        } else if (mt.grabSide === 'right') {
          mt.rightShoulder.rotation.x = THREE.MathUtils.lerp(mt.grabMode === 'high' ? 2.4 : 0.95, 1.55, pull);
          mt.rightElbow.rotation.x = THREE.MathUtils.lerp(0.35, 1.65, pull);
          mt.leftShoulder.rotation.x = 0.1;
        } else {
          mt.leftShoulder.rotation.x = THREE.MathUtils.lerp(mt.grabMode === 'high' ? 2.4 : 0.95, 1.55, pull);
          mt.leftElbow.rotation.x = THREE.MathUtils.lerp(0.35, 1.65, pull);
          mt.rightShoulder.rotation.x = 0.1;
        }
      } else if (mt.aiState === 'stunned') {
        if (isQuadUnit) {
          // Flat cowering tremble on all fours when hit by roar/sound wave!
          const trem = Math.sin(this.elapsed * 24 + mt.id) * 0.08;
          mt.leftShoulder.rotation.x = 0.92 + trem;
          mt.rightShoulder.rotation.x = 0.92 - trem;
          mt.leftShoulder.rotation.z = -0.45;
          mt.rightShoulder.rotation.z = 0.45;
          mt.leftElbow.rotation.x = 1.28;
          mt.rightElbow.rotation.x = 1.28;
          mt.leftHip.rotation.x = 1.18;
          mt.rightHip.rotation.x = 1.18;
          mt.leftKnee.rotation.x = -1.38;
          mt.rightKnee.rotation.x = -1.38;
        } else {
          mt.leftShoulder.rotation.x = 1.65;
          mt.leftElbow.rotation.x = 1.1;
          mt.rightShoulder.rotation.x = 1.65;
          mt.rightElbow.rotation.x = 1.1;
        }
      } else if (mt.isCrawling) {
        mt.leftShoulder.rotation.x = 1.35 + sw * 0.55;
        mt.rightShoulder.rotation.x = 1.35 - sw * 0.55;
        mt.leftElbow.rotation.x = 0.35;
        mt.rightElbow.rotation.x = 0.35;
        mt.leftHip.rotation.x = 0.15;
        mt.rightHip.rotation.x = 0.15;
        mt.leftKnee.rotation.x = -0.1;
        mt.rightKnee.rotation.x = -0.1;
      } else if (
        mt.species === 'abnormal' &&
        (mt.aiState === 'chasing' ||
          (mt.aiState === 'idle' && (mt.abnormalBehavior === 'quadruped' || mt.abnormalBehavior === 'selfHug')))
      ) {
        const ab = mt.abnormalBehavior;
        if (ab === 'quadruped') {
          // Fast all-fours galloping gait (or low crouched resting stance when idle)!
          mt.leftShoulder.rotation.x = 1.25 + sw * 0.72;
          mt.rightShoulder.rotation.x = 1.25 - sw * 0.72;
          mt.leftElbow.rotation.x = 0.25 + Math.max(0, cw) * 0.45;
          mt.rightElbow.rotation.x = 0.25 + Math.max(0, -cw) * 0.45;
          mt.leftHip.rotation.x = 0.95 - sw * 0.78;
          mt.rightHip.rotation.x = 0.95 + sw * 0.78;
          mt.leftKnee.rotation.x = -0.82 - Math.max(0, sw) * 0.4;
          mt.rightKnee.rotation.x = -0.82 - Math.max(0, -sw) * 0.4;
        } else if (ab === 'selfHug') {
          // Arms tucked inward (positive left Z, negative right Z) with forearms wrapped tightly across chest!
          const shiver = Math.sin(this.elapsed * 22 + mt.flailSeed) * 0.032;
          const bellyPad = mt.build === 'veryFat' ? 0.24 : mt.build === 'fat' ? 0.12 : 0;
          // Left arm wraps high across chest toward right shoulder
          mt.leftShoulder.rotation.x = 0.74 + bellyPad + shiver;
          mt.leftShoulder.rotation.z = 0.28;
          mt.leftElbow.rotation.x = 0.25;
          mt.leftElbow.rotation.z = 1.72;
          // Right arm wraps lower across ribs toward left side (clean vertical separation, zero clipping)
          mt.rightShoulder.rotation.x = 0.46 + bellyPad - shiver;
          mt.rightShoulder.rotation.z = -0.30;
          mt.rightElbow.rotation.x = 0.12;
          mt.rightElbow.rotation.z = -1.42;
          mt.leftHip.rotation.x = -sw * 0.72;
          mt.rightHip.rotation.x = sw * 0.72;
          mt.leftKnee.rotation.x = Math.min(0, sw * 0.68);
          mt.rightKnee.rotation.x = Math.min(0, -sw * 0.68);
        } else if (ab === 'flail') {
          // Wild chaotic arm flailing in every direction!
          const t = this.elapsed;
          const sd = mt.flailSeed;
          mt.leftShoulder.rotation.x = 0.8 + Math.sin(t * 9.5 + sd) * 1.45;
          mt.leftShoulder.rotation.z = -0.35 + Math.cos(t * 6.8 + sd * 1.3) * 0.95;
          mt.leftElbow.rotation.x = 0.65 + Math.sin(t * 13.2 + sd) * 0.85;
          mt.rightShoulder.rotation.x = 0.8 + Math.cos(t * 8.7 + sd * 0.7) * 1.45;
          mt.rightShoulder.rotation.z = 0.35 + Math.sin(t * 7.4 + sd * 1.7) * 0.95;
          mt.rightElbow.rotation.x = 0.65 + Math.cos(t * 12.1 + sd * 1.1) * 0.85;
          mt.leftHip.rotation.x = -sw * 0.68;
          mt.rightHip.rotation.x = sw * 0.68;
          mt.leftKnee.rotation.x = Math.min(0, sw * 0.62);
          mt.rightKnee.rotation.x = Math.min(0, -sw * 0.62);
        } else if (ab === 'sprint') {
          // Explosive leaning sprint stride!
          mt.leftShoulder.rotation.x = sw * 0.95;
          mt.rightShoulder.rotation.x = -sw * 0.95;
          mt.leftElbow.rotation.x = 0.65 + Math.max(0, sw) * 0.55;
          mt.rightElbow.rotation.x = 0.65 + Math.max(0, -sw) * 0.55;
          mt.leftHip.rotation.x = -sw * 0.82;
          mt.rightHip.rotation.x = sw * 0.82;
          mt.leftKnee.rotation.x = Math.min(0, sw * 0.78);
          mt.rightKnee.rotation.x = Math.min(0, -sw * 0.78);
        } else {
          // Jumper brisk erratic jog
          mt.leftShoulder.rotation.x = sw * 0.68 + 0.35;
          mt.rightShoulder.rotation.x = -sw * 0.68 + 0.35;
          mt.leftElbow.rotation.x = 0.45;
          mt.rightElbow.rotation.x = 0.45;
          mt.leftHip.rotation.x = -sw * 0.65;
          mt.rightHip.rotation.x = sw * 0.65;
          mt.leftKnee.rotation.x = Math.min(0, sw * 0.62);
          mt.rightKnee.rotation.x = Math.min(0, -sw * 0.62);
        }
      } else {
        mt.leftShoulder.rotation.x = sw * 0.42;
        mt.rightShoulder.rotation.x = -sw * 0.42;
        mt.leftElbow.rotation.x = 0.18 + Math.max(0, sw) * 0.25;
        mt.rightElbow.rotation.x = 0.18 + Math.max(0, -sw) * 0.25;
        mt.leftHip.rotation.x = -sw * 0.46;
        mt.rightHip.rotation.x = sw * 0.46;
        mt.leftKnee.rotation.x = Math.min(0, sw * 0.45);
        mt.rightKnee.rotation.x = Math.min(0, -sw * 0.45);
      }
    }
  }

  private triggerTitanHoldExit() {
    if (this.role !== 'shifter' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.titanHardened) {
      this.setHardeningMsg('التصلب مفعّل! أوقفه بزر T للخروج من الرقبة');
      return;
    }
    if (!this.grounded || this.titanFreeFalling) return;
    // Always preserve mutilated limbs, crawling posture & Armored leg armor on direct F-hold exit!
    const exitPen = this.getTitanMovePenalty();
    this.carcassPartStates = this.snapshotTitanCarcassParts();
    this.carcassCrawling = exitPen.crawling;
    this.carcassCrawlArms = exitPen.crawlArms;
    this.carcassRearLegArmorBroken = this.armoredLegArmorBroken;
    this.carcassRearLegArmorRegen = this.armoredLegArmorRegen;
    if (this.targetState === 'grabbed') {
      // Holding a captive -> stay STANDING upright (unless crawling) with eyes closed for 40s delayed decay!
      this.carcassHoldMode = true;
      this.carcassHoldSide = this.targetHeldSide;
      this.carcassArmSnapped = false;
      this.titanPhase = 'emerging';
    } else if (this.carcassCrawling) {
      // Already crawling on the ground -> emerge directly on the ground, NEVER stand back up!
      this.carcassHoldMode = false;
      this.carcassHoldSide = 'none';
      this.carcassArmSnapped = false;
      this.titanPhase = 'emerging';
    } else if (this.titanType === 'armored') {
      // Armored Titan unique exit: stays upright, lowers head, closes eyes, opens nape armor & decomposes in place!
      this.carcassHoldMode = false;
      this.carcassHoldSide = 'none';
      this.carcassArmSnapped = false;
      this.titanPhase = 'emerging';
    } else {
      // Attack & Female: bend down & sit kneeling/lying flat with billowing smoke!
      this.carcassHoldMode = false;
      this.carcassHoldSide = 'none';
      this.carcassArmSnapped = false;
      this.titanPhase = 'kneeling';
      this.collapseImpactFired = false;
    }
    this.titanPhaseTimer = 0;
    this.exitEmergeFired = false;
    this.titanCarcassPos.copy(this.pos);
    this.titanCarcassYaw = this.playerYaw;
    this.titanBlocking = false;
    this.titanAttackAction = 'none';
    this.vel.set(0, 0, 0);
    this.titanSteamTimer = 0;
    this.audio.playNapeFleshRip();
    this.pushHud();
  }

  private triggerTitanGrabOrRelease(side: 'left' | 'right') {
    if (this.role !== 'shifter' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.titanCombatMode !== 'grab' || this.titanTripTimer > 0 || this.titanAttackAction !== 'none') return;
    if (!this.grounded) return;
    const caps = this.getTitanCombatCaps();
    if (side === 'left' && !caps.canLeftArmPunch) return;
    if (side === 'right' && !caps.canRightArmPunch) return;

    // If already holding the player, pressing SAME or OTHER key lowers & releases them!
    if (this.targetState === 'grabbed') {
      const dropSide = this.targetHeldSide === 'left' ? -1 : 1;
      const forwardX = -Math.sin(this.playerYaw);
      const forwardZ = -Math.cos(this.playerYaw);
      const rightX = Math.cos(this.playerYaw);
      const rightZ = -Math.sin(this.playerYaw);
      this.targetPos.set(
        this.pos.x + forwardX * 9.5 + rightX * dropSide * 3.8,
        0,
        this.pos.z + forwardZ * 9.5 + rightZ * dropSide * 3.8
      );
      this.targetVel.set(0, 0, 0);
      this.targetState = 'idle';
      this.targetHeldSide = 'none';
      this.audio.playLand(0.6);
      this.pushHud();
      return;
    }

    // Crouch down deeply & lower the chosen arm to grab the target player!
    this.titanAttackAction = side === 'left' ? 'grabL' : 'grabR';
    this.titanAttackTimer = 0;
    this.titanAttackDur = 0.96;
    this.titanAttackFxFired = false;
    this.audio.playTitanSteamBurst();
    this.pushHud();
  }

  private triggerTitanEat() {
    if (this.role !== 'shifter' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.titanCombatMode !== 'grab' || this.targetState !== 'grabbed') return;
    if (this.titanAttackAction !== 'none') return;
    this.titanAttackAction = this.targetHeldSide === 'left' ? 'eatL' : 'eatR';
    this.titanAttackTimer = 0;
    this.titanAttackDur = 1.65;
    this.titanAttackFxFired = false;
    this.playActiveTitanRoar(1.3);
    this.pushHud();
  }

  private triggerTitanM1() {
    if (this.role !== 'shifter' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.titanBlocking || this.titanTripTimer > 0 || this.titanAttackAction !== 'none') return;
    const caps = this.getTitanCombatCaps();
    if (!caps.canLeftArmPunch && !caps.canRightArmPunch) return;

    if (this.titanCombatMode === 'grab') {
      if (this.targetState === 'grabbed') {
        // M1 while holding a player -> THROW them forcefully!
        this.titanAttackAction = this.targetHeldSide === 'left' ? 'throwL' : 'throwR';
        this.titanAttackTimer = 0;
        this.titanAttackDur = 0.74;
        this.titanAttackFxFired = false;
        this.audio.playTitanSteamBurst();
        this.pushHud();
        return;
      }
      // Empty-handed M1 in grab mode -> DO NOTHING at all!
      return;
    }

    // Combat M1: heavy wind-up punch! Alternate Right -> Left when both arms usable
    let side: 'right' | 'left';
    if (caps.canLeftArmPunch && caps.canRightArmPunch) {
      side = this.titanNextPunchSide;
      this.titanNextPunchSide = side === 'right' ? 'left' : 'right';
    } else {
      side = caps.canRightArmPunch ? 'right' : 'left';
    }
    this.titanAttackAction = side === 'right' ? 'punchR' : 'punchL';
    this.titanAttackTimer = 0;
    this.titanAttackDur = 0.86;
    this.titanAttackFxFired = false;
  }

  private triggerTitanKick(side: 'left' | 'right') {
    if (this.role !== 'shifter' || this.titanPhase !== 'titan' || this.dead) return;
    if (this.titanCombatMode !== 'combat' || this.titanBlocking || this.titanTripTimer > 0) return;
    if (!this.grounded || this.titanAttackAction !== 'none') return;
    // 2.0 second cooldown PER kick leg!
    if (side === 'left' && this.titanKickCooldownL > 0) return;
    if (side === 'right' && this.titanKickCooldownR > 0) return;
    const pen = this.getTitanMovePenalty();
    if (pen.crawling) return;
    const caps = this.getTitanCombatCaps();
    if (side === 'left' && !caps.canLeftKick) return;
    if (side === 'right' && !caps.canRightKick) return;

    if (side === 'left') this.titanKickCooldownL = 2.0;
    else this.titanKickCooldownR = 2.0;
    this.titanAttackAction = side === 'left' ? 'kickL' : 'kickR';
    this.titanAttackTimer = 0;
    this.titanAttackDur = 0.88;
    this.titanAttackFxFired = false;
    this.pushHud();
  }

  public toggleNapePeek() {
    if (this.role !== 'shifter' || this.dead) return;
    if (this.titanPhase === 'titan') {
      if (this.titanHardened) {
        this.setHardeningMsg('التصلب مفعّل! أوقفه بزر T للخروج من الرقبة');
        return;
      }
      if (!this.grounded && this.pos.y > 2.5) {
        // Mid-air G exit: hang out of nape slit while Titan plummets & lower legs blow off on landing!
        this.titanPhase = 'fallingExit';
        this.titanPhaseTimer = 0;
        this.titanCarcassPos.copy(this.pos);
        this.titanCarcassYaw = this.playerYaw;
        this.titanFallImpacted = false;
        this.titanFallImpactTimer = 0;
        this.titanWaitForLandJump = false;
        this.titanLegBuckle = 0;
        this.titanFreeFalling = false;
        this.titanBlocking = false;
        this.titanAttackAction = 'none';
        this.vel.x *= 0.35;
        this.vel.z *= 0.35;
        this.audio.playNapeFleshRip();
        this.pushHud();
      } else if (this.grounded && !this.titanFreeFalling) {
        this.titanPhase = 'napePeek';
        this.titanPhaseTimer = 0;
        this.titanCarcassPos.copy(this.pos);
        this.titanCarcassYaw = this.playerYaw;
        this.titanBlocking = false;
        this.titanAttackAction = 'none';
        this.vel.set(0, 0, 0);
        this.titanSteamTimer = 0;
        this.audio.playNapeFleshRip();
        this.pushHud();
      }
    } else if (this.titanPhase === 'napePeek') {
      // Pull back inside & smoothly close the nape slit!
      this.titanPhase = 'titan';
      this.titanPhaseTimer = 0;
      this.scout.root.visible = false;
      this.pushHud();
    } else if (this.titanPhase === 'fallingExit' && this.titanFallImpacted && !this.titanWaitForLandJump) {
      // Climb back into the fallen crawling Titan whose lower legs blew off!
      this.titanPhase = 'titan';
      this.titanPhaseTimer = 0;
      this.titanFallImpacted = false;
      this.titanFallImpactTimer = 0;
      this.titanLegBuckle = 0;
      this.titanNapeOpen = 0;
      this.scout.root.visible = false;
      this.scoutPilotMode = 'none';
      this.pushHud();
    }
  }

  private playActiveTitanRoar(dur?: number, intense = false) {
    if (this.titanType === 'female') {
      this.audio.playFemaleTitanRoar(dur, intense);
    } else if (this.titanType === 'armored') {
      this.audio.playArmoredTitanRoar(dur ?? 2.95);
    } else {
      this.audio.playTitanRoar(dur);
    }
  }

  public setRole(nextRole: CharacterRole, nextTitanType?: TitanType) {
    const resolvedTitanType: TitanType = nextTitanType ?? this.titanType;
    if (this.role === nextRole && (nextRole !== 'shifter' || this.titanType === resolvedTitanType)) {
      return;
    }
    this.role = nextRole;
    if (nextRole === 'shifter') {
      this.titanType = resolvedTitanType;
    }
    this.attackTitan.root.visible = false;
    this.femaleTitan.root.visible = false;
    this.armoredTitan.root.visible = false;
    this.titan =
      this.titanType === 'female'
        ? this.femaleTitan
        : this.titanType === 'armored'
          ? this.armoredTitan
          : this.attackTitan;
    this.audio.silenceAll();
    this.world.towersGroup.visible = nextRole === 'human';
    this.world.humanStationsGroup.visible = nextRole === 'human';
    this.world.rulerGroup.visible = nextRole === 'shifter';
    this.world.titanArenaGroup.visible = nextRole === 'shifter' && this.titanType !== 'armored';
    this.armoredLegArmorBroken = false;
    this.armoredLegArmorRegen = 0;
    this.armoredChargeTimer = 0;
    this.armoredWallGroup.visible = false;
    this.armoredWallIntact = false;
    this.removeBreakableArmoredWallCollider();
    this.resetPlayer();
    if (nextRole === 'shifter' && this.titanType === 'armored') {
      this.spawnBreakableArmoredWall(52.0);
    }
  }

  private resetTitanState() {
    this.world.towersGroup.visible = this.role === 'human';
    this.world.humanStationsGroup.visible = this.role === 'human';
    this.world.rulerGroup.visible = this.role === 'shifter';
    this.world.titanArenaGroup.visible = this.role === 'shifter' && this.titanType !== 'armored';
    this.armoredLegArmorBroken = false;
    this.armoredLegArmorRegen = 0;
    this.armoredChargeTimer = 0;
    this.armoredWallGroup.visible = false;
    this.armoredWallIntact = false;
    this.removeBreakableArmoredWallCollider();
    this.titanPhase = 'human';
    this.titanPhaseTimer = 0;
    this.titanCooldown = 0;
    this.titanHp = this.getTitanMaxHp();
    if (this.camViewMode === 'inside') this.camViewMode = 'third';
    this.scoutPilotMode = 'none';
    this.scoutPilotPull = 0;
    this.titanSkyDark = 0;
    this.yellowFlash = 0;
    this.roarWaveTimer = 0;
    this.titanLightningTimer = 0;
    this.titanSteamTimer = 0;
    this.titanMarkSteamTimer = 0;
    this.titanDamageSteamTimer = 0;
    this.clothesTorn = false;
    this.tornParts = {};
    this.nearClothingStation = false;
    this.shifterMarksOpacity = 0;
    this.regenTimers = {};
    this.titanParts = this.createInitialTitanParts();
    this.titanRegenTimers = {};
    this.titanPeakY = 0;
    this.titanFreeFalling = false;
    this.titanFreeFallDive = 0;
    this.titanFallImpacted = false;
    this.titanFallImpactTimer = 0;
    this.titanLegBuckle = 0;
    this.titanCarcassExploded = false;
    this.titanNapeOpen = 0;
    this.titanTripTimer = 0;
    this.titanTripBuild = 0;
    this.titanWasCrawling = false;
    this.titanStandUpTimer = 0;
    this.titanCombatMode = 'grab';
    this.titanNextPunchSide = 'right';
    this.titanAttackAction = 'none';
    this.titanAttackTimer = 0;
    this.titanAttackFxFired = false;
    this.titanKickCooldownL = 0;
    this.titanKickCooldownR = 0;
    this.titanBlocking = false;
    this.titanAirFrozen = false;
    this.titanPendingLandRoar = false;
    this.titanWaitForLandJump = false;
    this.carcassActive = false;
    this.carcassAge = 0;
    this.carcassNapeCut = 1;
    this.carcassHoldMode = false;
    this.carcassHoldSide = 'none';
    this.carcassArmSnapped = false;
    this.carcassPartStates = {};
    this.carcassCrawling = false;
    this.carcassCrawlArms = 2;
    this.carcassRearLegArmorBroken = false;
    this.carcassRearLegArmorRegen = 0;
    this.clearArchivedCarcasses();
    this.targetPos.set(0, 0, 26);
    this.targetVel.set(0, 0, 0);
    this.targetYaw = Math.PI;
    this.targetState = 'idle';
    this.targetHeldSide = 'none';
    this.targetRespawnTimer = 0;
    this.targetStunTimer = 0;
    this.targetScout.root.visible = this.role === 'shifter';
    this.targetScout.root.position.copy(this.targetPos);
    this.playerGrabbed = false;
    this.playerGrabHasBlade = false;
    this.playerGrabHasSpear = false;
    this.playerGrabQteCount = 0;
    this.playerGrabTrapTimer = 0;
    this.playerGrabSpinEscapeTimer = 0;
    this.grabberDecompActive = false;
    this.grabberDecompAge = 0;
    this.grabberHandSevered = false;
    this.grabberArmSnapped = false;
    this.grabberFaceDamaged = false;
    this.grabberFaceRecoveryTimer = 0;
    this.grabberFaceBloodTimer = 0;
    this.grabberIsArmored = false;
    this.grabberFaceArmorBroken = false;
    this.grabberNapeArmorBroken = false;
    this.grabberTitan.root.visible = false;
    this.grabberArmoredTitan.root.visible = false;
    this.titanHardened = false;
    this.titanHardeningTimer = 0;
    this.titanHardeningAnim = 0;
    this.titanHardeningBlockMsg = '';
    this.titanHardeningMsgTimer = 0;
    this.titanRoarCooldown = 0;
    this.titanRoarAbilityTimer = 0;
    this.titanRoarDistort = 0;
    this.titanRoarIntense = false;
    this.femaleJawTear = 0;
    this.femaleJawTearHoldTimer = 0;
    this.femaleJawTearSteamTimer = 0;
    this.femaleJawTearBloodFired = false;
    this.crystalFreezeSeqActive = false;
    this.crystalFreezeSeqTimer = 0;
    this.crystalStatueActive = false;
    this.crystalStatueAge = 0;
    this.crystalStatueFreezeWave = 0;
    this.crystalStatueExpandAge = 0;
    this.titanFallCrystalState = 'none';
    this.titanFallCrystalTimer = 0;
    this.titanFallCrystalProgress = 0;
    this.titanFallCrystalFullFired = false;
    this.titanFallCrystalGroup.visible = false;
    this.frozenTitan.root.visible = false;
    this.frozenFemaleTitan.root.visible = false;
    this.sparringActive = false;
    this.sparringTitan.root.visible = false;
    this.sparringIceMask.visible = false;
    this.titanBullRushTimer = 0;
    this.titanTackleVictimType = 'none';
    this.titanTackleMindlessId = null;
    this.clearCrystalEnvironment();
    this.titanFaceDamaged = false;
    this.titanEyeHealTimer = 0;
    this.titanFaceBloodTimer = 0;
    this.grabberTitan.root.visible = false;
    this.biteBloodFired = false;
    this.strikeFired = false;
    this.formingSoundFired = false;
    this.roarFired = false;
    this.exitEmergeFired = false;
    this.titan.root.visible = false;
    this.scout.root.visible = true;
    this.lightning.setSkyPillar(false, this.pos);
    this.lightning.clear();
    for (let i = 0; i < this.titanFootprints.length; i++) {
      this.titanFootprints[i].mesh.visible = false;
      this.titanFootprints[i].age = 0;
    }
    this.footprintCursor = 0;
    this.scene.background = this.textures.skyEquirect;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.dayFogColor);
      this.scene.fog.density = 0.0011;
    }
    this.hemiLight.intensity = 1.15;
    this.sunLight.intensity = 1.6;
  }

  private spawnTitanFootprint(x: number, z: number, yaw: number) {
    if (this.titanFootprints.length === 0) return;
    const fp = this.titanFootprints[this.footprintCursor];
    this.footprintCursor = (this.footprintCursor + 1) % this.titanFootprints.length;
    fp.mesh.position.set(x, 0.042 + (this.footprintCursor % 5) * 0.002, z);
    fp.mesh.rotation.set(0, yaw, 0);
    // Match exact scaled Titan foot slab dimensions (Attack: 1.54x2.52*2.9, Female: 1.18x2.26*2.74)
    const isFemale = this.titanType === 'female';
    const jitter = 0.98 + Math.random() * 0.06;
    const footW = (isFemale ? 3.55 : 4.75) * jitter;
    const footL = (isFemale ? 6.65 : 7.65) * jitter;
    fp.mesh.scale.set(footW, 1, footL);
    fp.age = 0;
    fp.life = 10.0;
    fp.mat.opacity = 0.72;
    fp.mesh.visible = true;
  }

  private createRigForType(type: TitanType): TitanRig {
    if (type === 'female') return createFemaleTitanRig();
    if (type === 'armored') return createArmoredTitanRig();
    return createTitanRig();
  }

  private snapshotTitanCarcassParts(): Partial<Record<TitanPartKey, PartState>> {
    const out: Partial<Record<TitanPartKey, PartState>> = {};
    const keys = Object.keys(this.titanParts) as TitanPartKey[];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const st = this.titanParts[k].state;
      if (st === 'severed' || st === 'regenerating') {
        out[k] = 'severed';
      }
    }
    return out;
  }

  private shouldCarcassStayCrawling(
    states: Partial<Record<TitanPartKey, PartState>>,
    flagged: boolean
  ): boolean {
    if (flagged) return true;
    const dead = (k: TitanPartKey) => states[k] === 'severed' || states[k] === 'bandaged';
    if (dead('lowerTorso')) return true;
    const leftDead = dead('leftUpperLeg') || dead('leftLowerLeg');
    const rightDead = dead('rightUpperLeg') || dead('rightLowerLeg');
    return leftDead && rightDead;
  }

  private clearArchivedCarcasses() {
    for (let i = 0; i < this.archivedCarcasses.length; i++) {
      const c = this.archivedCarcasses[i];
      this.scene.remove(c.rig.root);
      c.rig.dispose();
    }
    this.archivedCarcasses = [];
  }

  private archiveCurrentCarcass() {
    if (!this.carcassActive) return;
    // Keep GPU memory bounded by disposing the oldest archived carcass if exceeding cap
    while (this.archivedCarcasses.length >= this.MAX_ARCHIVED_CARCASSES) {
      const oldest = this.archivedCarcasses.shift();
      if (oldest) {
        this.scene.remove(oldest.rig.root);
        oldest.rig.dispose();
      }
    }
    const oldRig = this.titan;
    const oldType = this.titanType;
    const holdsTarget =
      this.carcassHoldMode && !this.carcassArmSnapped && this.targetState === 'grabbed';
    this.archivedCarcasses.push({
      rig: oldRig,
      titanType: oldType,
      pos: this.titanCarcassPos.clone(),
      yaw: this.titanCarcassYaw,
      age: this.carcassAge,
      napeCut: this.carcassNapeCut,
      holdMode: this.carcassHoldMode,
      holdSide: this.carcassHoldSide,
      armSnapped: this.carcassArmSnapped,
      exploded: this.titanCarcassExploded,
      legBuckle: this.titanLegBuckle,
      faceDamaged: this.titanFaceDamaged,
      holdsTarget,
      partStates: { ...this.carcassPartStates },
      crawling: this.carcassCrawling,
      crawlArms: this.carcassCrawlArms,
      rearLegArmorBroken: this.carcassRearLegArmorBroken,
      rearLegArmorRegen: this.carcassRearLegArmorRegen,
    });
    // Swap in a fresh rig of the same type for the player's next transformation
    const freshRig = this.createRigForType(oldType);
    freshRig.root.visible = false;
    this.scene.add(freshRig.root);
    const savedDesign = this.customTitanDesigns[oldType];
    if (savedDesign) attachCustomDesignToRig(freshRig, savedDesign);
    if (oldType === 'female') this.femaleTitan = freshRig;
    else if (oldType === 'armored') this.armoredTitan = freshRig;
    else this.attackTitan = freshRig;
    this.titan = freshRig;
    this.carcassActive = false;
    this.carcassAge = 0;
    this.carcassHoldMode = false;
    this.carcassHoldSide = 'none';
    this.carcassArmSnapped = false;
    this.carcassPartStates = {};
    this.carcassCrawling = false;
    this.carcassCrawlArms = 2;
    this.carcassRearLegArmorBroken = false;
    this.carcassRearLegArmorRegen = 0;
  }

  private snapArchivedCarcassArmBone(c: {
    rig: TitanRig;
    holdSide: 'none' | 'left' | 'right';
    armSnapped: boolean;
    holdsTarget: boolean;
  }) {
    if (c.armSnapped) return;
    c.armSnapped = true;
    const sock = c.holdSide === 'left' ? c.rig.leftHandSocket : c.rig.rightHandSocket;
    c.rig.root.updateMatrixWorld(true);
    sock.getWorldPosition(_v1);
    const boneMat = new THREE.MeshStandardMaterial({ color: '#e8dfd0', roughness: 0.78 });
    for (let i = 0; i < 6; i++) {
      const geo = new THREE.BoxGeometry(0.55 + Math.random() * 0.4, 1.6 + Math.random() * 1.2, 0.55);
      const mesh = new THREE.Mesh(geo, boneMat);
      const p = _v1.clone();
      p.x += (Math.random() - 0.5) * 1.6;
      p.y += (Math.random() - 0.5) * 1.4;
      p.z += (Math.random() - 0.5) * 1.6;
      mesh.position.copy(p);
      this.scene.add(mesh);
      this.limbDebris.push({
        mesh,
        pos: p,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6, -3 + Math.random() * 3, (Math.random() - 0.5) * 6),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8),
        age: 0,
        life: 6.0,
      });
    }
    this.audio.playTitanFootstep(1.0);
    if (c.holdsTarget && this.targetState === 'grabbed') {
      c.holdsTarget = false;
      this.targetState = 'thrown';
      this.targetHeldSide = 'none';
      this.targetPos.copy(_v1);
      this.targetVel.set(0, -3, 0);
    }
  }

  private updateArchivedCarcasses(dt: number) {
    for (let idx = this.archivedCarcasses.length - 1; idx >= 0; idx--) {
      const c = this.archivedCarcasses[idx];
      c.age += dt;
      const decompProg = c.holdMode
        ? THREE.MathUtils.clamp((c.age - this.CARCASS_HOLD_DECAY_START) / 10.0, 0, 1)
        : THREE.MathUtils.clamp(c.age / 20.0, 0, 1);
      const boneDecayProg = c.holdMode
        ? THREE.MathUtils.clamp((c.age - this.CARCASS_HOLD_DURATION) / 20.0, 0, 1)
        : THREE.MathUtils.clamp((c.age - 20.0) / 20.0, 0, 1);

      if (c.holdMode && !c.armSnapped && c.age >= this.CARCASS_HOLD_DURATION) {
        this.snapArchivedCarcassArmBone(c);
      }

      c.rig.root.visible = true;
      c.rig.root.position.copy(c.pos);
      c.rig.root.rotation.y = c.yaw;
      const mergedStates: Partial<Record<TitanPartKey, PartState>> = { ...c.partStates };
      if (c.holdMode && c.armSnapped && c.holdSide !== 'none') {
        if (c.holdSide === 'left') {
          mergedStates.leftLowerArm = 'severed';
          mergedStates.leftHand = 'severed';
        } else {
          mergedStates.rightLowerArm = 'severed';
          mergedStates.rightHand = 'severed';
        }
      }
      const archCrawl = this.shouldCarcassStayCrawling(mergedStates, c.crawling);
      c.rig.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: archCrawl || c.holdMode || c.titanType === 'armored' ? 0 : 1,
        standHold: !archCrawl && ((c.holdMode && !c.armSnapped) || (c.titanType === 'armored' && !c.exploded)),
        eyesClosedOverride: c.holdMode || c.titanType === 'armored',
        faceDamaged: c.faceDamaged,
        napeCutAmount: c.napeCut,
        decomposeProgress: decompProg,
        boneDecayProgress: boneDecayProg,
        exploded: c.exploded,
        legBuckle: c.legBuckle,
        crawling: archCrawl,
        crawlArms: c.crawlArms,
        rearLegArmorBroken: c.titanType === 'armored' ? c.rearLegArmorBroken : false,
        rearLegArmorRegen: c.titanType === 'armored' ? c.rearLegArmorRegen : 0,
        holdingSide: c.holdMode && !c.armSnapped ? c.holdSide : 'none',
        holdGripActive: c.holdMode && !c.armSnapped && c.holdSide !== 'none',
        titanPartStates: Object.keys(mergedStates).length > 0 ? mergedStates : undefined,
      });
      c.rig.root.updateMatrixWorld(true);

      const decayStarted = !c.holdMode || c.age >= this.CARCASS_HOLD_DECAY_START;
      const isStage2 = c.holdMode ? c.age >= this.CARCASS_HOLD_DURATION : c.age >= 20.0;
      const intensity = !decayStarted
        ? 0.4
        : isStage2
          ? THREE.MathUtils.clamp((1 - boneDecayProg * 1.65) * 0.14, 0, 0.14)
          : 0.92;
      const steamRate = !decayStarted ? 8 : isStage2 ? Math.round(7 * Math.max(0, 1 - boneDecayProg * 1.5)) : 32;
      const spawnCount = steamRate > 0 ? Math.floor(dt * steamRate) + (Math.random() < (dt * steamRate) % 1 ? 1 : 0) : 0;
      for (let i = 0; i < Math.min(spawnCount, 4); i++) {
        this.pickRigBodySteamPos(c.rig, this._steamEmitPos, isStage2 ? 2.0 : 3.2);
        this.spawnSprite(
          this.titanSteamSprites,
          this._steamEmitPos,
          _worldUp,
          isStage2 ? 2.6 : 4.6,
          isStage2 ? 3.8 + Math.random() * 4.5 : 6.8 + Math.random() * 8.5,
          isStage2 ? 2.0 : 4.0,
          isStage2 ? 9.0 : 20.5,
          isStage2 ? 2.2 : 4.0,
          (isStage2 ? 0.28 : 0.72) * intensity
        );
      }
      if (decayStarted && (!isStage2 || boneDecayProg < 0.78) && Math.random() < dt * (isStage2 ? 5 * (1 - boneDecayProg) : 10)) {
        this.pickRigBodySteamPos(c.rig, this._steamEmitPos, 3.0);
        this.spawnSprite(
          this.dustSprites,
          this._steamEmitPos,
          _worldUp,
          4.5,
          3.0 + Math.random() * 4.2,
          2.2,
          8.5,
          2.0,
          isStage2 ? 0.24 * (1 - boneDecayProg) : 0.28
        );
      }

      const maxAge = c.holdMode ? 60.0 : 40.0;
      if (c.age >= maxAge) {
        if (c.holdsTarget && this.targetState === 'grabbed') {
          c.holdsTarget = false;
          this.targetState = 'idle';
          this.targetHeldSide = 'none';
        }
        this.scene.remove(c.rig.root);
        c.rig.dispose();
        this.archivedCarcasses.splice(idx, 1);
      }
    }
  }

  private pickRigBodySteamPos(rig: TitanRig, out: THREE.Vector3, spread: number): THREE.Vector3 {
    rig.headSocket.getWorldPosition(this._titanHeadPos);
    rig.napeSocket.getWorldPosition(this._titanNapePos);
    rig.chestSocket.getWorldPosition(this._titanChestPos);
    rig.leftHandSocket.getWorldPosition(this._titanHandLPos);
    rig.rightHandSocket.getWorldPosition(this._titanHandRPos);
    rig.leftFootSocket.getWorldPosition(this._titanFootLPos);
    rig.rightFootSocket.getWorldPosition(this._titanFootRPos);

    const r = Math.random();
    if (r < 0.2) {
      out.copy(this._titanChestPos);
    } else if (r < 0.34) {
      out.copy(this._titanHeadPos);
    } else if (r < 0.46) {
      out.copy(this._titanNapePos);
    } else if (r < 0.58) {
      out.lerpVectors(this._titanChestPos, this._titanHandLPos, 0.35 + Math.random() * 0.65);
    } else if (r < 0.7) {
      out.lerpVectors(this._titanChestPos, this._titanHandRPos, 0.35 + Math.random() * 0.65);
    } else if (r < 0.85) {
      out.lerpVectors(this._titanChestPos, this._titanFootLPos, 0.45 + Math.random() * 0.55);
    } else {
      out.lerpVectors(this._titanChestPos, this._titanFootRPos, 0.45 + Math.random() * 0.55);
    }

    out.x += (Math.random() - 0.5) * spread;
    out.y = Math.max(0.25, out.y + (Math.random() - 0.5) * (spread * 0.7));
    out.z += (Math.random() - 0.5) * spread;
    return out;
  }

  private pickTitanBodySteamPos(out: THREE.Vector3, spread: number): THREE.Vector3 {
    return this.pickRigBodySteamPos(this.titan, out, spread);
  }

  private handleShifterAction() {
    if (this.role !== 'shifter' || this.dead) return;
    if (!this.isPartIntact('head') || !this.isPartIntact('upperTorso')) return;

    if (this.titanPhase === 'human') {
      // Keep any previous Titan carcass in the world so it decomposes & vanishes naturally!
      if (this.carcassActive) {
        this.archiveCurrentCarcass();
      }
      this.carcassActive = false;
      this.carcassAge = 0;
      this.carcassHoldMode = false;
      this.carcassHoldSide = 'none';
      this.carcassArmSnapped = false;
      this.carcassPartStates = {};
      this.carcassCrawling = false;
      this.carcassCrawlArms = 2;
      this.carcassRearLegArmorBroken = false;
      this.carcassRearLegArmorRegen = 0;
      this.titan.root.visible = false;
      this.titanPhase = 'biting';
      this.titanPhaseTimer = 0;
      this.titanParts = this.createInitialTitanParts();
      this.titanRegenTimers = {};
      this.titanPeakY = 0;
      this.titanFreeFalling = false;
      this.titanFreeFallDive = 0;
      this.titanFallImpacted = false;
      this.titanFallImpactTimer = 0;
      this.titanLegBuckle = 0;
      this.titanCarcassExploded = false;
      this.titanNapeOpen = 0;
      this.titanTripTimer = 0;
      this.titanTripBuild = 0;
      this.titanCombatMode = 'grab';
      this.titanNextPunchSide = 'right';
      this.titanAttackAction = 'none';
      this.titanAttackTimer = 0;
      this.titanAttackFxFired = false;
      this.titanKickCooldownL = 0;
      this.titanKickCooldownR = 0;
      this.titanBlocking = false;
      this.titanAirFrozen = false;
      this.titanPendingLandRoar = false;
      this.titanWaitForLandJump = false;
      this.biteBloodFired = false;
      this.strikeFired = false;
      this.formingSoundFired = false;
      this.roarFired = false;
      this.roarWaveTimer = 0;
      this.titanLightningTimer = 0;
      this.titanSteamTimer = 0;
      this.attackType = 'none';
      this.reloadingBlades = false;
      this.momentumSlideActive = false;
      this.sliding = false;
      this.vel.set(0, Math.min(0, this.vel.y), 0);
      this.audio.playFleshBite();
      this.pushHud();
    } else if (this.titanPhase === 'napePeek') {
      // Snapshot mutilated limbs, crawling posture & Armored leg armor so exit stays 100% consistent!
      const exitPen = this.getTitanMovePenalty();
      this.carcassPartStates = this.snapshotTitanCarcassParts();
      this.carcassCrawling = exitPen.crawling;
      this.carcassCrawlArms = exitPen.crawlArms;
      this.carcassRearLegArmorBroken = this.armoredLegArmorBroken;
      this.carcassRearLegArmorRegen = this.armoredLegArmorRegen;
      // Pressing F while peeking exits; if holding a player OR already crawling on the ground, skip kneeling!
      if (this.targetState === 'grabbed') {
        this.carcassHoldMode = true;
        this.carcassHoldSide = this.targetHeldSide;
        this.carcassArmSnapped = false;
        this.titanPhase = 'emerging';
      } else if (this.carcassCrawling) {
        this.carcassHoldMode = false;
        this.carcassHoldSide = 'none';
        this.carcassArmSnapped = false;
        this.titanPhase = 'emerging';
      } else {
        this.carcassHoldMode = false;
        this.carcassHoldSide = 'none';
        this.carcassArmSnapped = false;
        this.titanPhase = 'kneeling';
        this.collapseImpactFired = false;
      }
      this.titanPhaseTimer = 0;
      this.exitEmergeFired = false;
      this.titanCarcassPos.copy(this.pos);
      this.titanCarcassYaw = this.playerYaw;
      this.vel.set(0, 0, 0);
      this.titanSteamTimer = 0;
      this.pushHud();
    } else if (this.titanPhase === 'fallingExit') {
      // Pressing F during mid-air exit marks player to immediately jump out on landing!
      this.titanWaitForLandJump = true;
      this.pushHud();
    }
  }

  private isPartIntact(part: BodyPartKey): boolean {
    const st = this.bodyParts[part].state;
    return st !== 'severed' && st !== 'bandaged' && st !== 'regenerating';
  }

  private isCrawling(): boolean {
    return !this.dead && this.isPartIntact('lowerTorso') && !this.isPartIntact('leftLeg') && !this.isPartIntact('rightLeg');
  }

  private isHopping(): boolean {
    if (this.dead || !this.isPartIntact('lowerTorso')) return false;
    const l = this.isPartIntact('leftLeg');
    const r = this.isPartIntact('rightLeg');
    return (l && !r) || (!l && r);
  }

  private canUseLeftHook(): boolean {
    return this.role === 'human' && !this.dead && this.isPartIntact('upperTorso') && this.isPartIntact('leftArm');
  }

  private canUseRightHook(): boolean {
    return this.role === 'human' && !this.dead && this.isPartIntact('upperTorso') && this.isPartIntact('rightArm');
  }

  private canUseLeftWeapon(): boolean {
    // When crawling (both legs lost), left arm ONLY supports hooks to allow crawling!
    return (
      this.role === 'human' &&
      !this.dead &&
      this.isPartIntact('upperTorso') &&
      this.isPartIntact('leftArm') &&
      !this.isCrawling() &&
      !this.lowerTorsoFatalCrawl
    );
  }

  private canUseRightWeapon(): boolean {
    return (
      this.role === 'human' &&
      !this.dead &&
      this.isPartIntact('upperTorso') &&
      this.isPartIntact('rightArm') &&
      !this.lowerTorsoFatalCrawl
    );
  }

  private initDamageFxAssets() {
    this.bloodDropGeo = new THREE.BoxGeometry(0.08, 0.14, 0.08);
    this.bloodPoolGeo = new THREE.CircleGeometry(1, 16);
    this.bloodPoolGeo.rotateX(-Math.PI / 2);
    this.debrisGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this.bloodDropMat = new THREE.MeshBasicMaterial({ color: '#991b1b' });
    this.bloodPoolMat = new THREE.MeshBasicMaterial({
      color: '#7f1d1d',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.debrisDarkMat = new THREE.MeshLambertMaterial({ color: '#7f1d1d' });
    this.debrisBrightMat = new THREE.MeshLambertMaterial({ color: '#b91c1c' });
    this.fxGeos.push(this.bloodDropGeo, this.bloodPoolGeo, this.debrisGeo);
    this.fxMats.push(this.bloodDropMat, this.bloodPoolMat, this.debrisDarkMat, this.debrisBrightMat);

    // Pre-allocate blood drop pool
    for (let i = 0; i < 90; i++) {
      const mesh = new THREE.Mesh(this.bloodDropGeo, this.bloodDropMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.bloodDrops.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.8,
        mesh,
      });
    }

    // Pre-allocate ground blood pool splatter decals
    for (let i = 0; i < 90; i++) {
      const pool = new THREE.Mesh(this.bloodPoolGeo, this.bloodPoolMat);
      pool.visible = false;
      this.scene.add(pool);
      this.bloodPools.push(pool);
    }

    // Pre-allocate unit rectangular Titan footprint slab decals (scaled per Titan foot size; fades over 10s!)
    this.footprintGeo = new THREE.BoxGeometry(1, 0.08, 1);
    this.fxGeos.push(this.footprintGeo);
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#342e25',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      this.fxMats.push(mat);
      const mesh = new THREE.Mesh(this.footprintGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.titanFootprints.push({ mesh, mat, age: 0, life: 10.0 });
    }
  }

  private spawnBloodDrop(origin: THREE.Vector3, spread = 2.6, upVel = 1.8) {
    for (let i = 0; i < this.bloodDrops.length; i++) {
      const d = this.bloodDrops[i];
      if (!d.active) {
        d.active = true;
        d.age = 0;
        d.life = 0.7 + Math.random() * 0.45;
        d.pos.copy(origin);
        d.vel.set(
          (Math.random() - 0.5) * spread,
          upVel + (Math.random() - 0.3) * 1.6,
          (Math.random() - 0.5) * spread
        );
        d.mesh.position.copy(d.pos);
        const s = 0.65 + Math.random() * 0.9;
        d.mesh.scale.set(s, s, s);
        d.mesh.visible = true;
        return;
      }
    }
  }

  private spawnBloodPool(x: number, z: number, radius = 0.55) {
    const pool = this.bloodPools[this.bloodPoolCursor];
    this.bloodPoolCursor = (this.bloodPoolCursor + 1) % this.bloodPools.length;
    pool.position.set(x, 0.032 + (this.bloodPoolCursor % 5) * 0.002, z);
    const sx = radius * (0.85 + Math.random() * 0.45);
    const sz = radius * (0.85 + Math.random() * 0.45);
    pool.scale.set(sx, 1, sz);
    pool.visible = true;
  }

  private spawnLimbBurst(origin: THREE.Vector3, count: number, impulseDir?: THREE.Vector3) {
    for (let i = 0; i < count; i++) {
      const isDark = Math.random() > 0.4;
      const mesh = new THREE.Mesh(this.debrisGeo, isDark ? this.debrisDarkMat : this.debrisBrightMat);
      const sx = 0.45 + Math.random() * 1.15;
      const sy = 0.45 + Math.random() * 1.05;
      const sz = 0.45 + Math.random() * 1.15;
      mesh.scale.set(sx, sy, sz);
      const pos = origin.clone();
      pos.x += (Math.random() - 0.5) * 0.45;
      pos.y += (Math.random() - 0.5) * 0.35;
      pos.z += (Math.random() - 0.5) * 0.45;
      mesh.position.copy(pos);
      this.scene.add(mesh);

      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        3.5 + Math.random() * 10,
        (Math.random() - 0.5) * 14
      );
      if (impulseDir) vel.addScaledVector(impulseDir, 5 + Math.random() * 9);
      this.limbDebris.push({
        mesh,
        pos,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        age: 0,
        life: 3.5 + Math.random() * 2.0,
      });
    }
    for (let i = 0; i < Math.min(20, count + 6); i++) {
      this.spawnBloodDrop(origin, 7.5, 4.2);
    }
  }

  private getWoundSocketWorldPos(part: BodyPartKey, out: THREE.Vector3): boolean {
    if (part === 'head') {
      this.scout.neckWoundSocket.getWorldPosition(out);
      return true;
    }
    if (part === 'leftArm') {
      this.scout.leftShoulderWoundSocket.getWorldPosition(out);
      return true;
    }
    if (part === 'rightArm') {
      this.scout.rightShoulderWoundSocket.getWorldPosition(out);
      return true;
    }
    if (part === 'leftLeg') {
      this.scout.leftHipWoundSocket.getWorldPosition(out);
      return true;
    }
    if (part === 'rightLeg') {
      this.scout.rightHipWoundSocket.getWorldPosition(out);
      return true;
    }
    if (part === 'upperTorso' || part === 'lowerTorso') {
      this.scout.waistWoundSocket.getWorldPosition(out);
      return true;
    }
    return false;
  }

  private triggerDeath(cause: string) {
    if (this.dead) return;
    this.dead = true;
    this.deathCause = cause;
    this.hp = 0;
    this.deathFallProgress = 0;
    this.attackType = 'none';
    this.reloadingBlades = false;
    this.releaseHook(this.leftHook, false);
    this.releaseHook(this.rightHook, false);
    this.pushHud();
  }

  private severPart(part: BodyPartKey, blastDir: THREE.Vector3, blastStrength: number) {
    // Player is fully protected inside the Titan!
    if (this.isInTitanForm()) return;
    const pState = this.bodyParts[part];
    if (pState.state === 'severed' || pState.state === 'bandaged' || pState.state === 'regenerating') return;
    pState.hp = 0;
    pState.state = 'severed';

    this.scout.root.updateMatrixWorld(true);
    const burstPos = new THREE.Vector3(this.pos.x, this.pos.y + 1.4, this.pos.z);
    this.getWoundSocketWorldPos(part, burstPos);

    if (part === 'head') {
      this.spawnLimbBurst(burstPos, 14, blastDir);
      this.spawnBloodPool(this.pos.x, this.pos.z, 1.35);
      this.triggerDeath('فقدت الرأس');
      return;
    }

    if (part === 'upperTorso') {
      this.spawnLimbBurst(burstPos, 24, blastDir);
      this.spawnBloodPool(this.pos.x, this.pos.z, 1.75);
      // Legs stay standing briefly, then stagger/topple based on blast impulse!
      const hLen = Math.hypot(blastDir.x, blastDir.z);
      this.legsToppleDirX = hLen > 0.05 ? blastDir.x / hLen : 0;
      this.legsToppleDirZ = hLen > 0.05 ? blastDir.z / hLen : 1;
      this.legsToppleDelay = 0.55 + Math.random() * 0.65;
      this.legsToppleTarget = blastStrength > 0.55 ? 1.52 : Math.random() > 0.35 ? 1.52 : 0.0;
      this.legsToppleAngle = 0;
      this.legsToppleVel = blastStrength * 2.2;
      this.triggerDeath('تدمير الجزء العلوي من الجذع');
      return;
    }

    if (part === 'lowerTorso') {
      this.spawnLimbBurst(burstPos, 28, blastDir);
      this.spawnBloodPool(this.pos.x, this.pos.z, 1.85);
      this.releaseHook(this.leftHook, false);
      this.releaseHook(this.rightHook, false);
      this.attackType = 'none';
      this.reloadingBlades = false;
      this.lowerTorsoFatalCrawl = true;
      this.lowerTorsoCrawlTimer = 5.0;
      if (this.role === 'shifter') {
        pState.state = 'regenerating';
        this.regenTimers.lowerTorso = 0;
        this.hp = Math.max(22, Math.min(this.hp, 55));
        for (let i = 0; i < 8; i++) {
          this.spawnSprite(this.titanSteamSprites, burstPos, _worldUp, 2.2, 4.0 + Math.random() * 4.0, 0.75, 3.6, 1.9, 0.65);
        }
      } else {
        this.hp = Math.min(this.hp, 55);
      }
      return;
    }

    // Arms & Legs
    this.spawnLimbBurst(burstPos, 12, blastDir);
    this.spawnBloodPool(this.pos.x, this.pos.z, 0.95);
    if (this.role === 'shifter') {
      pState.state = 'regenerating';
      this.regenTimers[part] = 0;
      for (let i = 0; i < 6; i++) {
        this.spawnSprite(this.titanSteamSprites, burstPos, _worldUp, 1.8, 3.4 + Math.random() * 3.0, 0.65, 3.2, 1.7, 0.62);
      }
    }
    if (part === 'leftArm') {
      this.releaseHook(this.leftHook, false);
      this.leftBladeDurability = 0;
      this.leftBladeTrail.clear();
    } else if (part === 'rightArm') {
      this.releaseHook(this.rightHook, false);
      this.rightBladeDurability = 0;
      this.rightBladeTrail.clear();
    }
    if (this.isCrawling() && this.isPartIntact('leftArm')) {
      this.leftBladeTrail.clear();
    }
  }

  private applyBlastDamage(blastPos: THREE.Vector3) {
    if (this.dead && !this.isPartIntact('upperTorso')) return;
    // Any damage while transformed hits ONLY the Titan — human player inside is fully protected!
    if (this.isInTitanForm()) {
      const dist = this.pos.distanceTo(blastPos);
      if (dist <= 38) {
        const falloff = THREE.MathUtils.clamp(1 - dist / 38, 0, 1);
        this.titanHp = Math.max(0, this.titanHp - (10 + falloff * 24) * 100);
        this.camShake = Math.max(this.camShake, 0.35 + falloff * 0.65);
        this.pushHud();
      }
      return;
    }
    const chestPos = _v1.set(this.pos.x, this.pos.y + 1.4, this.pos.z);
    const dx = chestPos.x - blastPos.x;
    const dy = chestPos.y - blastPos.y;
    const dz = chestPos.z - blastPos.z;
    const dist = Math.hypot(dx, dy, dz);
    const maxBlastRadius = 28.0;
    if (dist > maxBlastRadius) return;

    const falloff = THREE.MathUtils.clamp(1 - dist / maxBlastRadius, 0, 1);
    const dir = _v2.set(dx, dy, dz);
    if (dir.lengthSq() > 0.001) dir.normalize();
    else dir.set(0, 1, 0);

    // Physical knockback from enlarged RPG explosion
    if (!this.dead) {
      const kb = 18 + falloff * 52;
      this.vel.x += dir.x * kb;
      this.vel.z += dir.z * kb;
      this.vel.y += Math.max(6, dir.y * kb * 0.65);
      if (falloff > 0.25) {
        this.grounded = false;
      }
    }

    if (this.dead) return;

    // Determine which body part(s) take the blast based on relative angle & elevation
    const relY = blastPos.y - (this.pos.y + 1.35);
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);
    const sideDot = (blastPos.x - this.pos.x) * rightX + (blastPos.z - this.pos.z) * rightZ;

    const intactParts: BodyPartKey[] = (
      ['head', 'upperTorso', 'lowerTorso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'] as BodyPartKey[]
    ).filter((k) => this.isPartIntact(k));
    if (intactParts.length === 0) return;

    const pickTarget = (): BodyPartKey => {
      const roll = Math.random();
      if (relY > 0.85) {
        // High explosion favors head / upper torso / arms
        if (roll < 0.24 && this.isPartIntact('head')) return 'head';
        if (roll < 0.56 && this.isPartIntact('upperTorso')) return 'upperTorso';
      } else if (relY < -0.35) {
        // Low explosion favors legs / lower torso
        if (roll < 0.34 && this.isPartIntact('lowerTorso')) return 'lowerTorso';
        if (sideDot < 0 && this.isPartIntact('leftLeg')) return 'leftLeg';
        if (sideDot >= 0 && this.isPartIntact('rightLeg')) return 'rightLeg';
      }
      // Side preference for limbs
      if (roll < 0.52) {
        if (sideDot < 0) {
          if (this.isPartIntact('leftArm') && (!this.isPartIntact('leftLeg') || Math.random() < 0.5)) {
            return 'leftArm';
          }
          if (this.isPartIntact('leftLeg')) return 'leftLeg';
        } else {
          if (this.isPartIntact('rightArm') && (!this.isPartIntact('rightLeg') || Math.random() < 0.5)) {
            return 'rightArm';
          }
          if (this.isPartIntact('rightLeg')) return 'rightLeg';
        }
      }
      return intactParts[Math.floor(Math.random() * intactParts.length)];
    };

    const hitsCount = dist <= 8.5 ? 2 : 1;
    const baseDmg = 18 + Math.pow(falloff, 1.35) * 98;
    const hpDmg = 10 + Math.pow(falloff, 1.4) * 58;
    if (this.role === 'shifter') {
      this.hp = Math.max(18, this.hp - hpDmg);
    } else {
      this.hp = Math.max(0, this.hp - hpDmg);
    }

    for (let h = 0; h < hitsCount; h++) {
      if (this.dead) break;
      const target = pickTarget();
      const partObj = this.bodyParts[target];
      if (!this.isPartIntact(target)) continue;

      const partDmg = baseDmg * (h === 0 ? 1 : 0.72) * (0.85 + Math.random() * 0.3);
      partObj.hp = Math.max(0, partObj.hp - partDmg);

      if (partObj.hp <= 0) {
        this.severPart(target, dir, falloff);
      } else if (partObj.hp < partObj.maxHp * 0.88) {
        partObj.state = 'damaged';
      }
    }

    if (this.role !== 'shifter' && !this.dead && this.hp <= 0) {
      this.triggerDeath('تضرر قاتل من الانفجار');
    }
    this.pushHud();
  }

  private bandageWounds() {
    this.applyBandages(false);
  }

  private applyBandages(ignoreStation: boolean) {
    if (this.dead || this.playerGrabbed || (!ignoreStation && !this.nearMedStation)) return;
    let count = 0;
    const bandageableKeys: BodyPartKey[] = ['leftArm', 'rightArm', 'leftLeg', 'rightLeg', 'lowerTorso'];
    for (const key of bandageableKeys) {
      if (this.bodyParts[key].state === 'severed') {
        this.bodyParts[key].state = 'bandaged';
        count += 1;
      }
    }
    if (count > 0) {
      this.audio.playResupply();
      _v1.set(this.pos.x, this.pos.y + 1.4, this.pos.z);
      for (let i = 0; i < 14; i++) {
        this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 7, 4 + Math.random() * 5, 0.45, 0.08, 0.38, 0.9);
      }
      this.pushHud();
    }
  }

  private updateBloodAndDebris(dt: number) {
    // 1. Update legs topple physics if upper torso was blown off
    if (!this.isPartIntact('upperTorso') && this.isPartIntact('lowerTorso')) {
      if (this.legsToppleDelay > 0) {
        this.legsToppleDelay -= dt;
      } else if (this.legsToppleTarget > 0) {
        const diff = this.legsToppleTarget - this.legsToppleAngle;
        this.legsToppleVel += (diff * 14 - this.legsToppleVel * 2.5) * dt;
        this.legsToppleAngle = THREE.MathUtils.clamp(
          this.legsToppleAngle + this.legsToppleVel * dt,
          0,
          this.legsToppleTarget
        );
      }
    }

    // 2. Death collapse animation
    if (this.dead && this.isPartIntact('upperTorso')) {
      this.deathFallProgress = Math.min(1, this.deathFallProgress + dt * 2.6);
    }

    // 3. Lower torso bleedout & Shifter ALWAYS-ON 20s immortality/regeneration:
    //    - Human mode: fatal rapid bleedout (bandages slow it down).
    //    - Shifter mode: CANNOT die except from head or upperTorso loss!
    //      HP immediately climbs back up and ALL lost limbs/lowerTorso regen over 20s with thick steam.
    const lowerBandaged = this.bodyParts.lowerTorso.state === 'bandaged';
    if (this.role === 'shifter' && !this.dead) {
      const regenKeys: BodyPartKey[] = ['leftArm', 'rightArm', 'leftLeg', 'rightLeg', 'lowerTorso'];
      if (this.hp < 100) {
        this.hp = Math.min(100, this.hp + 7.5 * dt);
      }
      this.scout.root.updateMatrixWorld(true);
      for (const k of regenKeys) {
        const st = this.bodyParts[k].state;
        if (st === 'severed' || st === 'bandaged') {
          this.bodyParts[k].state = 'regenerating';
          this.regenTimers[k] = 0;
        }
        if (this.bodyParts[k].state === 'regenerating') {
          this.regenTimers[k] = (this.regenTimers[k] ?? 0) + dt;
          if (Math.random() < dt * 11 && this.getWoundSocketWorldPos(k, _v1)) {
            this.spawnSprite(
              this.titanSteamSprites,
              _v1,
              _worldUp,
              1.1,
              2.8 + Math.random() * 2.2,
              0.42,
              2.35,
              1.45,
              0.54
            );
          }
          if ((this.regenTimers[k] ?? 0) >= this.SHIFTER_REGEN_DURATION) {
            this.bodyParts[k].state = 'ok';
            this.bodyParts[k].hp = this.bodyParts[k].maxHp;
            delete this.regenTimers[k];
            if (
              k === 'leftArm' ||
              k === 'rightArm' ||
              k === 'leftLeg' ||
              k === 'rightLeg' ||
              k === 'lowerTorso'
            ) {
              this.tornParts[k] = true;
            }
            if (k === 'lowerTorso') {
              this.lowerTorsoFatalCrawl = false;
            }
          }
        }
      }
    } else if (!this.dead && this.lowerTorsoFatalCrawl) {
      const drainRate = lowerBandaged ? 4.8 : 20.0;
      this.hp = Math.max(0, this.hp - drainRate * dt);
      if (this.hp <= 0) {
        this.triggerDeath(
          lowerBandaged ? 'انقطاع الجزء السفلي رغم التضميد' : 'انقطاع الجزء السفلي والنزيف الحاد'
        );
      }
    }

    // 4. Continuous bleeding from unbandaged severed parts (and slow seepage if lowerTorso is bandaged)!
    const allKeys: BodyPartKey[] = [
      'head',
      'upperTorso',
      'lowerTorso',
      'leftArm',
      'rightArm',
      'leftLeg',
      'rightLeg',
    ];
    const bleedingParts = allKeys.filter(
      (k) => this.bodyParts[k].state === 'severed' || (k === 'lowerTorso' && this.bodyParts[k].state === 'bandaged')
    );
    if (bleedingParts.length > 0) {
      // Drain HP for every unbandaged severed limb (Human mode only!)
      if (this.role !== 'shifter' && !this.dead && !this.lowerTorsoFatalCrawl) {
        let limbBleedRate = 0;
        for (const bp of bleedingParts) {
          if (
            (bp === 'leftArm' || bp === 'rightArm' || bp === 'leftLeg' || bp === 'rightLeg') &&
            this.bodyParts[bp].state === 'severed'
          ) {
            limbBleedRate += 2.52;
          }
        }
        if (limbBleedRate > 0) {
          this.hp = Math.max(0, this.hp - limbBleedRate * dt);
          if (this.hp <= 0) {
            this.triggerDeath('نفاد الدم بسبب النزيف المستمر');
          }
        }
      }

      // Emit dripping crimson droplets continuously (slower if lowerTorso is bandaged!)
      this.bloodDripTimer -= dt;
      this.bloodPoolCooldown -= dt;
      if (this.bloodDripTimer <= 0) {
        this.bloodDripTimer = this.lowerTorsoFatalCrawl ? (lowerBandaged ? 0.34 : 0.06) : 0.14;
        this.scout.root.updateMatrixWorld(true);
        for (const bp of bleedingParts) {
          if (this.getWoundSocketWorldPos(bp, _v1)) {
            this.spawnBloodDrop(
              _v1,
              (bp === 'lowerTorso' && !lowerBandaged) || bp === 'upperTorso' ? 4.2 : 1.9,
              0.8
            );
          }
        }
      }
      if (this.bloodPoolCooldown <= 0 && this.pos.y <= 0.6) {
        this.bloodPoolCooldown = this.dead ? 1.1 : this.lowerTorsoFatalCrawl && lowerBandaged ? 1.05 : 0.65;
        const poolRad =
          this.dead || (this.lowerTorsoFatalCrawl && !lowerBandaged)
            ? 0.95
            : 0.42 + Math.random() * 0.24;
        this.spawnBloodPool(
          this.pos.x + (Math.random() - 0.5) * 0.7,
          this.pos.z + (Math.random() - 0.5) * 0.7,
          poolRad
        );
      }
    }

    // 5. Update blood drop particles
    for (let i = 0; i < this.bloodDrops.length; i++) {
      const d = this.bloodDrops[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.life) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      d.vel.y -= 24 * dt;
      d.pos.addScaledVector(d.vel, dt);
      if (d.pos.y <= 0.05) {
        d.active = false;
        d.mesh.visible = false;
        if (Math.random() < 0.35) {
          this.spawnBloodPool(d.pos.x, d.pos.z, 0.26 + Math.random() * 0.22);
        }
        continue;
      }
      d.mesh.position.copy(d.pos);
    }

    // 6. Update flying stylized limb/torso debris cubes
    for (let i = this.limbDebris.length - 1; i >= 0; i--) {
      const b = this.limbDebris[i];
      b.age += dt;
      if (b.age >= b.life) {
        this.scene.remove(b.mesh);
        this.limbDebris.splice(i, 1);
        continue;
      }
      b.vel.y -= 28 * dt;
      b.pos.addScaledVector(b.vel, dt);
      if (b.pos.y < 0.08) {
        b.pos.y = 0.08;
        b.vel.y = Math.abs(b.vel.y) * 0.28;
        b.vel.x *= 0.65;
        b.vel.z *= 0.65;
        b.rotVel.multiplyScalar(0.55);
      }
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.x += b.rotVel.x * dt;
      b.mesh.rotation.y += b.rotVel.y * dt;
      b.mesh.rotation.z += b.rotVel.z * dt;
    }
  }

  public resetPlayer() {
    this.audio.silenceAll();
    if (this.mindlessArenaActive) {
      this.pos.set(this.world.mindlessArenaCenter.x, 0, this.world.mindlessArenaCenter.z + 68);
    } else {
      this.pos.copy(SPAWN_POS);
    }
    this.vel.set(0, 0, 0);
    this.grounded = true;
    this.sliding = false;
    this.momentumSlideActive = false;
    this.playerGrabbed = false;
    this.playerGrabIsMindless = false;
    this.mindlessGrabberId = null;
    this.mindlessGrabTimer = 0;
    this.camFollowDist = this.humanZoomDist;
    this.camArmDist = this.humanZoomDist;
    this.megadashTimer = 0;
    this.dodgeTimer = 0;
    this.dodgeTilt = 0;
    this.hookLatchBlend = 1;
    this.hookMomentumBoost = 0;
    this.airBoostBaseSpeed = 0;
    this.wasAirBoosting = false;
    this.playerYaw = 0;
    this.camYaw = 0;
    this.camPitch = 0.04;
    this.releaseHook(this.leftHook, false);
    this.releaseHook(this.rightHook, false);
    this.centerTrail.clear();
    this.leftDrumTrail.clear();
    this.rightDrumTrail.clear();
    this.leftSlideTrail.clear();
    this.rightSlideTrail.clear();
    this.ffLeftHandTrail.clear();
    this.ffRightHandTrail.clear();
    this.ffLeftFootTrail.clear();
    this.ffRightFootTrail.clear();
    this.leftBladeTrail.clear();
    this.rightBladeTrail.clear();
    this.titanKickTrail.clear();
    this.titanKickPrevFootValid = false;
    this.weaponMode = 'swords';
    this.leftBagBlades = 6;
    this.rightBagBlades = 6;
    this.leftSpears = 4;
    this.rightSpears = 4;
    this.nextSpearSide = 1;
    this.spearCooldown = 0;
    this.spearAimTimer = 0;
    this.spearRecoil = 0;
    this.bladeMaxDurability = this.rollBladeDurability();
    this.leftBladeDurability = this.bladeMaxDurability;
    this.rightBladeDurability = this.bladeMaxDurability;
    this.attackType = 'none';
    this.attackTimer = 0;
    this.groundComboStep = 0;
    this.jumpedUnhooked = false;
    this.spaceFreshInAir = false;
    this.reloadingBlades = false;
    this.reloadLeftPending = false;
    this.reloadRightPending = false;
    this.reloadTimer = 0;
    this.ejectAnimTimer = 0;
    this.camShake = 0;
    this.blastLightIntensity = 0;
    this.blastLight.intensity = 0;
    this.flashSphereActive = false;
    this.flashSphere.visible = false;
    this.chargeCoreSprite.visible = false;
    this.chargeRingA.visible = false;
    this.chargeRingB.visible = false;
    // Reset full body damage, dismemberment, death, and blood pools
    this.hp = 100;
    this.dead = false;
    this.deathCause = '';
    this.deathFallProgress = 0;
    this.lowerTorsoFatalCrawl = false;
    this.lowerTorsoCrawlTimer = 0;
    this.legsToppleAngle = 0;
    this.legsToppleVel = 0;
    this.legsToppleDelay = 0;
    this.legsToppleTarget = 0;
    this.nearMedStation = false;
    this.bodyParts = this.createInitialBodyParts();
    for (let i = 0; i < this.bloodDrops.length; i++) {
      this.bloodDrops[i].active = false;
      this.bloodDrops[i].mesh.visible = false;
    }
    for (let i = 0; i < this.bloodPools.length; i++) {
      this.bloodPools[i].visible = false;
    }
    this.bloodPoolCursor = 0;
    for (let i = 0; i < this.limbDebris.length; i++) {
      this.scene.remove(this.limbDebris[i].mesh);
    }
    this.limbDebris.length = 0;
    for (let i = 0; i < this.activeSpears.length; i++) {
      this.scene.remove(this.activeSpears[i].mesh);
    }
    this.activeSpears.length = 0;
    for (let i = 0; i < this.ejectedBlades.length; i++) {
      this.scene.remove(this.ejectedBlades[i].mesh);
    }
    this.ejectedBlades.length = 0;
    this.scout.root.position.copy(this.pos);
    this.scout.root.rotation.y = this.playerYaw;
    this.resetTitanState();
    this.pushHud();
  }

  /** Random durability per blade pair strictly in [8..16] hits! */
  private rollBladeDurability(): number {
    return 8 + Math.floor(Math.random() * 9);
  }

  private getLeftBladeSegments(): number {
    if (!this.canUseLeftWeapon() || this.leftBladeDurability <= 0) return 0;
    return Math.max(1, Math.min(8, Math.ceil((this.leftBladeDurability / this.bladeMaxDurability) * 8)));
  }

  private getRightBladeSegments(): number {
    if (!this.canUseRightWeapon() || this.rightBladeDurability <= 0) return 0;
    return Math.max(1, Math.min(8, Math.ceil((this.rightBladeDurability / this.bladeMaxDurability) * 8)));
  }

  private getBladeSegments(): number {
    return Math.max(this.getLeftBladeSegments(), this.getRightBladeSegments());
  }

  private toggleWeaponMode() {
    if (this.dead || this.role !== 'human' || this.playerGrabbed) return;
    this.weaponMode = this.weaponMode === 'swords' ? 'spears' : 'swords';
    this.attackType = 'none';
    this.attackTimer = 0;
    this.reloadingBlades = false;
    this.reloadTimer = 0;
    this.ejectAnimTimer = 0;
    this.spearAimTimer = 0;
    this.leftBladeTrail.clear();
    this.rightBladeTrail.clear();
    this.audio.playWeaponSwitch(this.weaponMode === 'spears');
    this.pushHud();
  }

  /** Two-step R reload for swords (respects missing arms and crawling right-only rule!):
   *   1st R press while allowed blade(s) attached -> EJECT only intact/allowed blade(s)!
   *   2nd R press when allowed hilt(s) empty     -> Draw fresh blade(s) from intact bag(s)! */
  private handleReloadKey() {
    if (this.dead || this.lowerTorsoFatalCrawl || this.playerGrabbed) return;
    if (this.weaponMode !== 'swords') return;
    if (this.reloadingBlades) return;

    const allowL = this.canUseLeftWeapon();
    const allowR = this.canUseRightWeapon();
    if (!allowL && !allowR) return;

    const hasL = allowL && this.leftBladeDurability > 0;
    const hasR = allowR && this.rightBladeDurability > 0;

    if (hasL || hasR) {
      this.attackType = 'none';
      this.attackTimer = 0;
      this.spawnEjectedBlades(hasL ? this.getLeftBladeSegments() : 0, hasR ? this.getRightBladeSegments() : 0);
      if (hasL) this.leftBladeDurability = 0;
      if (hasR) this.rightBladeDurability = 0;
      this.ejectAnimTimer = 0.3;
      this.leftBladeTrail.clear();
      this.rightBladeTrail.clear();
      this.audio.playBladeEject();
      this.pushHud();
      return;
    }
    this.triggerReload();
  }

  private spawnEjectedBlades(leftSegments: number, rightSegments: number) {
    this.scout.root.updateMatrixWorld(true);
    _camRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();
    _camForward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    const sides: Array<readonly [-1 | 1, number]> = [
      [-1, leftSegments],
      [1, rightSegments],
    ];
    for (const [side, segs] of sides) {
      if (segs <= 0) continue;
      const scaleZ = Math.max(0.25, segs / 8);
      const mesh = new THREE.Mesh(this.ejectedBladeGeo, this.ejectedBladeMat);
      mesh.scale.set(1, 1, scaleZ);
      const sock = side === -1 ? this.scout.leftBladeBaseSocket : this.scout.rightBladeBaseSocket;
      const pos = new THREE.Vector3();
      sock.getWorldPosition(pos);
      mesh.position.copy(pos);
      mesh.rotation.set(Math.random() * 2, this.playerYaw, Math.random() * 2);
      this.scene.add(mesh);

      const vel = new THREE.Vector3()
        .copy(this.vel)
        .multiplyScalar(0.35)
        .addScaledVector(_camRight, side * (11 + Math.random() * 5))
        .addScaledVector(_camForward, 6 + Math.random() * 4);
      vel.y += 8 + Math.random() * 4;
      this.ejectedBlades.push({
        mesh,
        pos,
        vel,
        rotVel: new THREE.Vector3(10 + Math.random() * 8, side * 12, side * 9),
        age: 0,
        life: 1.7,
      });
      for (let i = 0; i < 4; i++) {
        this.spawnSprite(this.sparkSprites, pos, _worldUp, 6, 4, 0.35, 0.05, 0.22, 0.85);
      }
    }
  }

  private triggerReload() {
    if (this.reloadingBlades) return;
    const needL = this.canUseLeftWeapon() && this.leftBladeDurability <= 0;
    const needR = this.canUseRightWeapon() && this.rightBladeDurability <= 0;
    const canFillL = needL && this.leftBagBlades > 0;
    const canFillR = needR && this.rightBagBlades > 0;
    if (!canFillL && !canFillR) {
      this.audio.playEmptyHiltClick();
      return;
    }
    this.attackType = 'none';
    this.reloadingBlades = true;
    this.reloadLeftPending = canFillL;
    this.reloadRightPending = canFillR;
    this.reloadTimer = 0;
    if (canFillL) this.leftBagBlades -= 1;
    if (canFillR) this.rightBagBlades -= 1;
    this.audio.playBladeReload();
    this.pushHud();
  }

  private getCrosshairTarget(out: THREE.Vector3) {
    this.updateAimTarget();
    if (this.aimHasTarget) {
      out.copy(this.aimHitPoint);
    } else {
      const aimX = this.lockEnabled ? 0.5 : this.mouseScreenX;
      const aimY = this.lockEnabled ? 0.5 : this.mouseScreenY;
      _ndcProbe.set(aimX * 2 - 1, 1 - aimY * 2);
      this.raycaster.setFromCamera(_ndcProbe, this.camera);
      out.copy(this.raycaster.ray.origin).addScaledVector(this.raycaster.ray.direction, 220);
    }
  }

  private fireThunderSpear() {
    if (this.role !== 'human' || this.spearCooldown > 0 || this.dead || this.lowerTorsoFatalCrawl) return;
    const allowL = this.canUseLeftWeapon();
    const allowR = this.canUseRightWeapon();
    const hasL = allowL && this.leftSpears > 0;
    const hasR = allowR && this.rightSpears > 0;
    if (!hasL && !hasR) {
      this.audio.playEmptyHiltClick();
      return;
    }

    // Alternate RIGHT -> LEFT -> RIGHT -> LEFT (strictly only from allowed intact arm(s)!)
    let side: -1 | 1 = this.nextSpearSide;
    if (side === 1 && !hasR) side = -1;
    else if (side === -1 && !hasL) side = 1;

    if (side === 1) this.rightSpears -= 1;
    else this.leftSpears -= 1;
    this.nextSpearSide = side === 1 ? -1 : 1;

    this.spearCooldown = 0.15;
    this.spearAimTimer = 1.05;
    this.spearAimSide = side;

    // Immediately compute initial aim target so arm snaps up toward crosshair!
    const targetPt = new THREE.Vector3();
    this.getCrosshairTarget(targetPt);
    const dx = targetPt.x - this.pos.x;
    const dz = targetPt.z - this.pos.z;
    const hDist = Math.max(0.5, Math.hypot(dx, dz));
    const aimOriginY = this.isCrawling() ? 0.95 : 2.1;
    this.spearAimElev = Math.atan2(targetPt.y - (this.pos.y + aimOriginY), hDist);
    this.playerYaw = Math.atan2(-dx, -dz);

    // Build flying spear mesh (stays attached & glowing on arm during 0.5s ignition charge!)
    const group = new THREE.Group();
    const shaft = new THREE.Mesh(this.spearTubeGeo, this.spearTubeMat);
    group.add(shaft);
    const collar = new THREE.Mesh(this.spearRingGeo, this.spearBandMat);
    collar.position.z = 1.24;
    group.add(collar);
    const tip = new THREE.Mesh(this.spearTipGeo, this.spearTipMat);
    tip.position.z = 1.48;
    group.add(tip);
    const bell = new THREE.Mesh(this.spearBellGeo, this.spearTipMat);
    bell.position.z = -1.36;
    group.add(bell);

    const flameOuter = new THREE.Mesh(this.spearFlameGeo, this.cyanFlameMat);
    flameOuter.position.z = -1.32;
    flameOuter.scale.set(0.8, 0.8, 0.7);
    group.add(flameOuter);

    const flameInner = new THREE.Mesh(this.spearFlameGeo, this.greenFlameMat);
    flameInner.position.z = -1.3;
    flameInner.scale.set(0.5, 0.5, 0.55);
    group.add(flameInner);

    this.scout.root.updateMatrixWorld(true);
    const launchPos = new THREE.Vector3();
    if (side === 1) this.scout.rightSpearTipSocket.getWorldPosition(launchPos);
    else this.scout.leftSpearTipSocket.getWorldPosition(launchPos);
    group.position.copy(launchPos);
    group.visible = true;
    this.scene.add(group);

    this.activeSpears.push({
      mesh: group,
      flameOuter,
      flameInner,
      pos: launchPos.clone(),
      prevPos: launchPos.clone(),
      vel: new THREE.Vector3(),
      dir: new THREE.Vector3(0, 0, -1),
      p0: launchPos.clone(),
      p1: launchPos.clone(),
      p2: targetPt.clone(),
      curveDuration: 0.4,
      curveU: 0,
      side,
      age: 0,
      dist: 0,
      state: 'charging',
      chargeTimer: 0.5, // EXACT 0.5s accelerating blue-flame ignition charge before launch!
      fuseTimer: 0.62,
      smokeTimer: 0,
      sparkTimer: 0,
      waveTimer: 0,
      targetObject: null,
      targetLocalPos: new THREE.Vector3(),
      targetLocalQuat: new THREE.Quaternion(),
      mindlessTitanId: null,
    });

    // Trigger rising plasma ignition sound!
    this.audio.playSpearCharge();
    this.pushHud();
  }

  private launchChargedSpear(s: ActiveSpear) {
    // Capture live crosshair target at the EXACT instant of launch!
    this.getCrosshairTarget(s.p2);
    this.scout.root.updateMatrixWorld(true);
    const tailPos = new THREE.Vector3();
    if (s.side === 1) {
      this.scout.rightSpearTipSocket.getWorldPosition(s.p0);
      this.scout.rightSpearTailSocket.getWorldPosition(tailPos);
    } else {
      this.scout.leftSpearTipSocket.getWorldPosition(s.p0);
      this.scout.leftSpearTailSocket.getWorldPosition(tailPos);
    }

    s.pos.copy(s.p0);
    s.prevPos.copy(s.p0);

    // Exact Quadratic Bezier curved arc from firing arm side -> straight INTO targetPt!
    const totalDist = Math.max(8, s.p0.distanceTo(s.p2));
    s.dir.subVectors(s.p2, s.p0).normalize();
    const curveRight = new THREE.Vector3().crossVectors(s.dir, _worldUp);
    if (curveRight.lengthSq() < 0.001) curveRight.copy(_camRight);
    else curveRight.normalize();

    const arcWidth = THREE.MathUtils.clamp(totalDist * 0.17, 2.4, 14.0);
    s.p1
      .copy(s.p0)
      .lerp(s.p2, 0.44)
      .addScaledVector(curveRight, s.side * arcWidth);

    const launchSpeed = 166; // Blazing fast rocket launch!
    s.curveDuration = Math.max(0.14, totalDist / launchSpeed);
    s.curveU = 0;
    s.age = 0;
    s.state = 'flying';
    s.smokeTimer = 0;
    s.vel.subVectors(s.p1, s.p0).normalize().multiplyScalar(launchSpeed);

    // Massive muzzle recoil & aim hold
    this.spearRecoil = 1.0;
    this.spearAimTimer = 0.48;
    this.spearAimSide = s.side;

    // HUGE blinding blue-cyan launch flame flare + electric spark shower + HEAVY black smoke backblast!
    _v3.copy(s.dir).negate();
    for (let i = 0; i < 18; i++) {
      this.spawnSprite(
        this.cyanFlameSprites,
        tailPos,
        _v3,
        10.5,
        12 + Math.random() * 18,
        1.25 + Math.random() * 0.65,
        3.8 + Math.random() * 1.2,
        0.24 + Math.random() * 0.12,
        1.0
      );
    }
    // Fierce electric blue-white star spark burst at launch ignition!
    for (let i = 0; i < 22; i++) {
      this.spawnSprite(
        this.blueSparkSprites,
        tailPos,
        _v3,
        18,
        14 + Math.random() * 24,
        0.65 + Math.random() * 0.42,
        0.06,
        0.28 + Math.random() * 0.22,
        1.0
      );
    }
    for (let i = 0; i < 12; i++) {
      this.spawnSprite(
        this.sparkSprites,
        s.p0,
        _v3,
        16,
        12 + Math.random() * 18,
        0.55 + Math.random() * 0.3,
        0.08,
        0.26 + Math.random() * 0.18,
        1.0
      );
    }
    // NOW the heavy billowing black/charcoal smoke EXPLODES out upon launch!
    for (let i = 0; i < 22; i++) {
      this.spawnSprite(
        this.blackSmokeSprites,
        tailPos,
        _v3,
        14.5,
        7 + Math.random() * 15,
        1.15 + Math.random() * 0.55,
        6.2 + Math.random() * 2.2,
        1.35 + Math.random() * 0.65,
        0.92
      );
    }
    // One crisp directional rocket muzzle shockwave ring (clean even when spamming!)
    this.spawnShockwave(s.p0, s.dir, 0.35, 4.8, 0.22, '#e0f2fe');

    // Dynamic cyan muzzle flash lighting the Scout & nearby walls!
    this.blastLight.color.set('#38bdf8');
    this.blastLight.position.copy(s.p0);
    this.blastLightIntensity = 9.0;

    this.camShake = Math.min(1.0, this.camShake + 0.26);
    this.audio.playSpearLaunch();
  }

  private detonateSpear(s: ActiveSpear) {
    const p = s.pos;

    // 1. Custom Fresnel incandescent shockwave dome + blinding fiery PointLight illumination!
    this.flashSphere.position.copy(p);
    this.flashSphere.scale.setScalar(1.5);
    this.flashSphereMat.uniforms.uProgress.value = 0.0;
    this.flashSphereMat.uniforms.uOpacity.value = 1.0;
    this.flashSphere.visible = true;
    this.flashSphereAge = 0;
    this.flashSphereActive = true;

    this.blastLight.color.set('#ff8f1f');
    this.blastLight.position.set(p.x, p.y + 2.4, p.z);
    this.blastLightIntensity = 24.0;

    // 2. Massive ENLARGED layered RPG fireball plume (color-shifts white-gold -> molten orange -> crimson!)
    for (let i = 0; i < 54; i++) {
      this.spawnSprite(
        this.fireSprites,
        p,
        _worldUp,
        38,
        8 + Math.random() * 26,
        2.9 + Math.random() * 2.1,
        15.0 + Math.random() * 8.0,
        0.68 + Math.random() * 0.44,
        1.0
      );
    }

    // 3. Separate towering volumetric BLACK/charcoal billowing RPG smoke mushroom plume!
    for (let i = 0; i < 64; i++) {
      _v3
        .set((Math.random() - 0.5) * 1.8, 0.55 + Math.random() * 1.55, (Math.random() - 0.5) * 1.8)
        .normalize();
      this.spawnSprite(
        this.blackSmokeSprites,
        p,
        _v3,
        25.0,
        7 + Math.random() * 22,
        2.6 + Math.random() * 1.8,
        16.5 + Math.random() * 8.0,
        2.1 + Math.random() * 1.4,
        0.95
      );
    }

    // 4. Fierce streaking glowing embers / shrapnel sparks + residual electric plasma sparks!
    for (let i = 0; i < 56; i++) {
      this.spawnSprite(
        this.sparkSprites,
        p,
        _worldUp,
        58,
        20 + Math.random() * 32,
        1.15 + Math.random() * 0.65,
        0.1,
        0.58 + Math.random() * 0.42,
        1.0
      );
    }
    for (let i = 0; i < 26; i++) {
      this.spawnSprite(
        this.blueSparkSprites,
        p,
        _worldUp,
        52,
        20 + Math.random() * 28,
        1.0 + Math.random() * 0.55,
        0.1,
        0.4 + Math.random() * 0.28,
        1.0
      );
    }

    // 5. Enlarged dual RPG blast pressure waves (sharp & feathered — no neon hula-hoops!)
    this.spawnShockwave(p, _worldUp, 2.5, 42.0, 0.56, '#fff1d6');
    _v3.copy(s.dir).negate();
    this.spawnShockwave(p, _v3, 1.8, 30.0, 0.42, '#ffbc73');

    // 6. Punchy distance-scaled camera shake
    const distToPlayer = p.distanceTo(this.pos);
    const shakeAmt = Math.max(0.28, 1 - distToPlayer / 125) * 1.25;
    this.camShake = Math.min(1.35, this.camShake + shakeAmt);

    // 7. RPG blast knockback on Training Dummy!
    const dxD = this.world.dummyPos.x - p.x;
    const dyD = this.world.dummyPos.y + 1.6 - p.y;
    const dzD = this.world.dummyPos.z - p.z;
    const distD = Math.hypot(dxD, dyD, dzD);
    if (distD <= 26.0) {
      this.dummyHits += 1;
      this.dummyHitFlash = 1.0;
      const nx = distD > 0.01 ? dxD / distD : 0;
      const nz = distD > 0.01 ? dzD / distD : -1;
      const falloff = 1 - distD / 28.0;
      this.dummyVelX += nz * (16 * falloff + 6.0);
      this.dummyVelZ -= nx * (16 * falloff + 6.0);
    }

    // 8. Apply real blast damage & potential dismemberment to player!
    this.applyBlastDamage(p);

    // 9. Thunder Spear AoE vs Mindless Titans: can KILL up to 3 at once, and blast legs off farther ones!
    if (this.mindlessTitans.length > 0) {
      const scored = this.mindlessTitans
        .filter((m) => m.aiState !== 'dying' && m.aiState !== 'dead')
        .map((m) => {
          m.root.updateMatrixWorld(true);
          m.napeSocket.getWorldPosition(_v1);
          const napeDist = _v1.distanceTo(p);
          const bodyDist = Math.hypot(m.pos.x - p.x, m.pos.z - p.z);
          return { m, napeDist, bodyDist };
        })
        .sort((a, b) => Math.min(a.napeDist, a.bodyDist) - Math.min(b.napeDist, b.bodyDist));

      let spearKills = 0;
      for (const item of scored) {
        const { m, napeDist, bodyDist } = item;
        const stuckHere = s.mindlessTitanId === m.id;
        if (
          stuckHere ||
          (spearKills < 3 && (napeDist <= 28.0 + m.scale * 3.8 || (bodyDist <= 24.0 && p.y >= m.heightMeters * 0.55)))
        ) {
          // Explosive Titan gore burst: massive blood fountain, flesh/bone debris, steam & limbs blasted off!
          m.root.updateMatrixWorld(true);
          m.napeSocket.getWorldPosition(_v1);
          for (let gb = 0; gb < 6; gb++) {
            this.spawnBloodDrop(p, 16 + Math.random() * 12, 5.2);
          }
          this.spawnTitanDebrisBurst(p, 32, 1.35 * Math.min(1.6, m.scale * 0.65));
          for (let st = 0; st < 18; st++) {
            this.spawnSprite(this.titanSteamSprites, p, _worldUp, 14, 14 + Math.random() * 12, 3.2, 18.0, 2.8, 0.78);
          }
          // Blow limbs off dramatically as the body detonates!
          this.severMindlessPart(m, 'leftLowerArm');
          this.severMindlessPart(m, 'rightLowerArm');
          this.severMindlessPart(m, 'leftLowerLeg');
          this.severMindlessPart(m, 'rightLowerLeg');
          this.killMindlessTitan(m, napeDist <= 18.0 || p.y >= m.heightMeters * 0.9 || stuckHere);
          spearKills += 1;
        } else if (bodyDist <= 42.0 + m.scale * 4.5) {
          // Blast legs & flesh chunks off Mindless Titans slightly farther out and launch them upward!
          m.root.updateMatrixWorld(true);
          this.spawnBloodDrop(m.pos, 12, 4.0);
          this.spawnTitanDebrisBurst(m.pos, 16, 0.9 * Math.min(1.5, m.scale * 0.6));
          const kx = bodyDist > 0.1 ? (m.pos.x - p.x) / bodyDist : 1;
          const kz = bodyDist > 0.1 ? (m.pos.z - p.z) / bodyDist : 0;
          const kFactor = 1 - Math.min(1, bodyDist / 48.0);
          m.vel.x += kx * (16 + kFactor * 18);
          m.vel.z += kz * (16 + kFactor * 18);
          m.vel.y = Math.max(m.vel.y, 26.0 + kFactor * 20.0);
          m.isFalling = true;
          m.peakY = Math.max(m.peakY, m.pos.y);
          this.severMindlessPart(m, 'leftLowerLeg');
          this.severMindlessPart(m, 'rightLowerLeg');
          if (bodyDist <= 30.0) {
            this.severMindlessPart(m, 'leftUpperLeg');
            this.severMindlessPart(m, 'rightUpperLeg');
          }
        }
      }
    }

    // 10. Thunder Spear vs Armored Sparring Titan & Armored Grabber Titan:
    //     First blast shatters armor plates on hit zone; exposed Titan takes full kill/blind on follow-up!
    if (this.sparringActive && this.sparringMode === 'armored' && this.sparringState !== 'dead') {
      const sRig = this.sparringArmoredTitan;
      sRig.root.updateMatrixWorld(true);
      sRig.napeSocket.getWorldPosition(_v1);
      sRig.headSocket.getWorldPosition(_v2);
      const dNape = _v1.distanceTo(p);
      const dHead = _v2.distanceTo(p);
      const dBody = Math.hypot(this.sparringPos.x - p.x, this.sparringPos.z - p.z);
      if (dNape <= 22.0 || dHead <= 22.0 || (dBody <= 20.0 && p.y <= 36.0)) {
        if (!this.sparringArmorBroken) {
          this.sparringArmorBroken = true;
          this.sparringState = 'iceBroken';
          this.sparringTimer = 0;
          this.audio.playArmorShatter(1.55);
          this.spawnArmorShardBurst(p, 28, 22.0);
          this.setHardeningMsg('تحطّم درع المدرّع برمح الرعد! الآن يمكنك ضربه بالسيف أو إطلاق رمح آخر لقتله!');
        } else {
          this.sparringState = 'dead';
          this.sparringTimer = 0;
          this.sparringPartStates.head = 'severed';
          this.spawnBloodDrop(_v1, 14, 4.8);
          this.spawnTitanDebrisBurst(_v1, 24, 1.25);
          this.setHardeningMsg('تم القضاء على العملاق المدرّع!');
        }
      }
    }
    if (!this.playerGrabbed && this.grabberIsArmored && this.grabberArmoredTitan.root.visible && !this.grabberDecompActive) {
      this.grabberArmoredTitan.root.updateMatrixWorld(true);
      this.grabberArmoredTitan.napeSocket.getWorldPosition(_v1);
      this.grabberArmoredTitan.mouthSocket.getWorldPosition(_v2);
      if (_v2.distanceTo(p) <= 20.0 && !this.grabberFaceArmorBroken) {
        this.grabberFaceArmorBroken = true;
        this.audio.playArmorShatter(1.45);
        this.spawnArmorShardBurst(_v2, 24, 19.0);
        this.setHardeningMsg('انفجر درع وجه المدرّع! الآن السيف يعمي عينيه!');
      } else if (_v1.distanceTo(p) <= 20.0) {
        if (!this.grabberNapeArmorBroken) {
          this.grabberNapeArmorBroken = true;
          this.audio.playArmorShatter(1.5);
          this.spawnArmorShardBurst(_v1, 26, 20.0);
          this.setHardeningMsg('انفجر درع مؤخرة العنق! وجّه ضربة بالسيف أو برمح آخر لقتله!');
        } else {
          this.grabberDecompActive = true;
          this.grabberDecompAge = 0;
          this.spawnBloodDrop(_v1, 14, 4.5);
          this.setHardeningMsg('تم قتل العملاق المدرّع!');
        }
      }
    }

    this.audio.playRpgExplosion();
    this.scene.remove(s.mesh);
  }

  private updateSpears(dt: number) {
    if (this.spearCooldown > 0) this.spearCooldown = Math.max(0, this.spearCooldown - dt);
    if (this.spearAimTimer > 0) this.spearAimTimer = Math.max(0, this.spearAimTimer - dt);
    if (this.spearRecoil > 0) this.spearRecoil = Math.max(0, this.spearRecoil - dt * 5.0);
    if (this.ejectAnimTimer > 0) this.ejectAnimTimer = Math.max(0, this.ejectAnimTimer - dt);

    // Animate custom GLSL plasma shaders continuously!
    this.cyanFlameMat.uniforms.uTime.value = this.elapsed;
    this.greenFlameMat.uniforms.uTime.value = this.elapsed;

    // Decay dynamic blast light & expanding Fresnel incandescent shockwave dome
    if (this.blastLightIntensity > 0.05) {
      this.blastLightIntensity = Math.max(0, this.blastLightIntensity - dt * 28);
      this.blastLight.intensity = this.blastLightIntensity;
    } else {
      this.blastLight.intensity = 0;
    }
    if (this.flashSphereActive) {
      this.flashSphereAge += dt;
      const ft = this.flashSphereAge / 0.44;
      if (ft >= 1) {
        this.flashSphereActive = false;
        this.flashSphere.visible = false;
      } else {
        const eased = 1 - Math.pow(1 - ft, 3);
        this.flashSphere.scale.setScalar(THREE.MathUtils.lerp(2.0, 30.0, eased));
        this.flashSphereMat.uniforms.uProgress.value = ft;
        this.flashSphereMat.uniforms.uOpacity.value = Math.pow(1 - ft, 1.5);
      }
    }

    let anyCharging = false;

    for (let i = this.activeSpears.length - 1; i >= 0; i--) {
      const s = this.activeSpears[i];
      s.age += dt;

      if (s.state === 'charging') {
        anyCharging = true;
        // 0.5s PURE intense blue-cyan-emerald plasma fire & crackling electric sparks (ZERO smoke until launch!)
        s.chargeTimer -= dt;
        const chargeP = THREE.MathUtils.clamp(1 - s.chargeTimer / 0.5, 0, 1);

        // Keep spear tightly mounted & aimed along the live raised arm!
        this.scout.root.updateMatrixWorld(true);
        const tailPos = new THREE.Vector3();
        if (s.side === 1) {
          this.scout.rightSpearTipSocket.getWorldPosition(s.pos);
          this.scout.rightSpearTailSocket.getWorldPosition(tailPos);
        } else {
          this.scout.leftSpearTipSocket.getWorldPosition(s.pos);
          this.scout.leftSpearTailSocket.getWorldPosition(tailPos);
        }
        const liveTarget = new THREE.Vector3();
        this.getCrosshairTarget(liveTarget);
        s.dir.subVectors(liveTarget, s.pos).normalize();

        // Escalating intense vibration as plasma pressure builds!
        s.mesh.position.copy(s.pos);
        const vib = 0.02 + chargeP * 0.075;
        s.mesh.position.x += (Math.random() - 0.5) * vib;
        s.mesh.position.y += (Math.random() - 0.5) * vib;
        _v2.copy(s.pos).add(s.dir);
        s.mesh.lookAt(_v2);

        // Rapidly growing roaring GLSL plasma jet plume with Mach shock diamonds!
        const grow = 0.72 + chargeP * 2.15;
        const flicker = 0.92 + Math.sin(this.elapsed * 95 + i) * 0.14;
        s.flameOuter.scale.set(grow * 0.95 * flicker, grow * 0.95 * flicker, grow * 1.45);
        s.flameInner.scale.set(grow * 0.62 * flicker, grow * 0.62 * flicker, grow * 1.2);
        this.cyanFlameMat.uniforms.uIntensity.value = 0.85 + chargeP * 0.65;
        this.greenFlameMat.uniforms.uIntensity.value = 0.95 + chargeP * 0.65;

        // Swelling optical blue-white plasma core star flare + twin counter-spinning energy rings!
        this.chargeCoreSprite.visible = true;
        this.chargeCoreSprite.position.copy(tailPos).lerp(s.pos, 0.25);
        const coreScale = 0.85 + chargeP * 2.4 + Math.sin(this.elapsed * 78) * 0.25;
        this.chargeCoreSprite.scale.setScalar(coreScale);
        this.chargeCoreMat.rotation = this.elapsed * 5.2;
        this.chargeCoreMat.opacity = 0.65 + chargeP * 0.35;

        this.chargeRingA.visible = true;
        this.chargeRingB.visible = true;
        this.chargeRingA.position.copy(s.pos);
        this.chargeRingB.position.copy(s.pos);
        const ringScale = THREE.MathUtils.lerp(1.9, 0.55, chargeP) + Math.sin(this.elapsed * 42) * 0.12;
        this.chargeRingA.scale.setScalar(ringScale);
        this.chargeRingB.scale.setScalar(ringScale * 0.78);
        this.chargeRingA.rotation.set(this.elapsed * 9.5, this.elapsed * 6.2, 0);
        this.chargeRingB.rotation.set(-this.elapsed * 7.8, this.elapsed * 8.4, 1.1);
        this.chargeRingMat.opacity = 0.22 + chargeP * 0.28;

        // Dynamic electric cyan glow illuminating the Scout & walls during charge!
        this.blastLight.color.set('#22d3ee');
        this.blastLight.position.copy(s.pos);
        this.blastLightIntensity = Math.max(this.blastLightIntensity, 3.2 + chargeP * 7.3);

        // Escalating PURE blue-cyan plasma flames & electric spark showers (NO black smoke yet!)
        s.smokeTimer -= dt;
        if (s.smokeTimer <= 0) {
          s.smokeTimer = THREE.MathUtils.lerp(0.036, 0.012, chargeP);
          _v3.copy(s.dir).negate();
          // Blazing blue plasma jet erupting backward
          this.spawnSprite(
            this.cyanFlameSprites,
            tailPos,
            _v3,
            4.2 + chargeP * 6.5,
            8 + chargeP * 16,
            0.72 + chargeP * 0.65,
            1.95 + chargeP * 1.6,
            0.16 + Math.random() * 0.08,
            1.0
          );
          // Front muzzle flare tongue
          this.spawnSprite(
            this.cyanFlameSprites,
            s.pos,
            s.dir,
            2.2 + chargeP * 3.0,
            2.5 + chargeP * 4.0,
            0.48 + chargeP * 0.48,
            1.25 + chargeP * 0.9,
            0.12 + Math.random() * 0.05,
            0.92
          );
        }
        // Crackling shower of electric blue-white star sparks & hot white sparks!
        s.sparkTimer -= dt;
        if (s.sparkTimer <= 0) {
          s.sparkTimer = THREE.MathUtils.lerp(0.032, 0.01, chargeP);
          _v3.copy(s.dir).negate();
          this.spawnSprite(
            this.blueSparkSprites,
            s.pos,
            _v3,
            14 + chargeP * 14,
            5 + chargeP * 10,
            0.42 + chargeP * 0.34,
            0.05,
            0.22 + Math.random() * 0.16,
            1.0
          );
          if (Math.random() < 0.55 + chargeP * 0.35) {
            this.spawnSprite(
              this.sparkSprites,
              tailPos,
              _v3,
              12 + chargeP * 10,
              6 + chargeP * 12,
              0.38 + chargeP * 0.28,
              0.05,
              0.2 + Math.random() * 0.12,
              1.0
            );
          }
        }
        // Skip spammy torus rings during charge for a cleaner silhouette when rapid-firing.

        if (s.chargeTimer <= 0) {
          this.launchChargedSpear(s);
        }
        continue;
      }

      if (s.state === 'flying') {
        s.prevPos.copy(s.pos);

        if (s.curveU < 1.0) {
          // EXACT Quadratic Bezier curved flight straight INTO targetPt!
          s.curveU += dt / Math.max(0.08, s.curveDuration);
          const u = Math.min(1, s.curveU);
          const inv = 1 - u;
          s.pos.set(
            inv * inv * s.p0.x + 2 * inv * u * s.p1.x + u * u * s.p2.x,
            inv * inv * s.p0.y + 2 * inv * u * s.p1.y + u * u * s.p2.y,
            inv * inv * s.p0.z + 2 * inv * u * s.p1.z + u * u * s.p2.z
          );
          _v3.subVectors(s.pos, s.prevPos);
          const stepLen = _v3.length();
          if (stepLen > 0.001) {
            s.dir.copy(_v3).multiplyScalar(1 / stepLen);
            s.vel.copy(_v3).multiplyScalar(1 / Math.max(0.001, dt));
            s.dist += stepLen;
          }
        } else {
          // Passed target in open sky: continue on exit tangent & gradually drop with gravity!
          s.vel.y -= 42 * dt;
          const stepLen = s.vel.length() * dt;
          s.pos.addScaledVector(s.vel, dt);
          s.dist += stepLen;
          s.dir.copy(s.vel).normalize();
        }

        // Update mesh orientation along exact flight curve
        s.mesh.position.copy(s.pos);
        _v2.copy(s.pos).add(s.dir);
        s.mesh.lookAt(_v2);

        // Fierce roaring GLSL supersonic plasma tail jet with Mach shock diamonds!
        const flare =
          s.age < 0.14
            ? 2.85 - (s.age / 0.14) * 1.15
            : 1.55 + Math.sin(this.elapsed * 72 + i) * 0.28;
        s.flameOuter.scale.set(flare * 1.05, flare * 1.05, flare * 1.7);
        s.flameInner.scale.set(flare * 0.65, flare * 0.65, flare * 1.35);

        // Rich continuous blue-cyan plasma jet -> thick billowing black smoke trail + electric sparks!
        s.smokeTimer -= dt;
        if (s.smokeTimer <= 0) {
          s.smokeTimer = 0.013;
          _v3.copy(s.dir).negate();
          _v4.copy(s.pos).addScaledVector(_v3, 1.55);
          this.spawnSprite(this.blackSmokeSprites, _v4, _v3, 3.2, 2.2, 0.82, 4.8, 1.25, 0.86);
          this.spawnSprite(this.cyanFlameSprites, _v4, _v3, 2.0, 3.8, 0.85, 1.75, 0.16, 0.98);
          if (Math.random() < 0.65) {
            this.spawnSprite(this.blueSparkSprites, _v4, _v3, 10, 6 + Math.random() * 8, 0.42, 0.05, 0.22, 1.0);
          }
        }
        // No spammy mid-flight shockwave rings — let the plasma jet & smoke trail carry the motion cleanly.

        // Swept collision check against Mindless Titans (STICK directly into their bodies!), Dummy, Towers/Walls, and Ground
        let hit = false;
        let hitTargetObj: THREE.Object3D | null = null;
        let hitMtId: number | null = null;

        // 0) Mindless Titan mesh swept raycast hit -> STICKS directly into the Titan's body!
        if (this.mindlessTitans.length > 0) {
          _v3.subVectors(s.pos, s.prevPos);
          const segLen = _v3.length();
          if (segLen > 0.001) {
            this.hookTargetScratch.length = 0;
            const segMidX = (s.prevPos.x + s.pos.x) * 0.5;
            const segMidY = (s.prevPos.y + s.pos.y) * 0.5;
            const segMidZ = (s.prevPos.z + s.pos.z) * 0.5;
            const segHalf = segLen * 0.5;
            for (let mi = 0; mi < this.mindlessTitans.length; mi++) {
              const mt = this.mindlessTitans[mi];
              if (mt.aiState === 'dead') continue;
              const cullRad = segHalf + 11.5 * mt.scale + 4.5;
              const mdx = mt.pos.x - segMidX;
              const mdy = mt.pos.y + 7.2 * mt.scale - segMidY;
              const mdz = mt.pos.z - segMidZ;
              if (mdx * mdx + mdy * mdy + mdz * mdz > cullRad * cullRad) continue;
              for (let hi = 0; hi < mt.hookMeshes.length; hi++) {
                const hm = mt.hookMeshes[hi];
                if (hm.visible) this.hookTargetScratch.push(hm);
              }
            }
            if (this.hookTargetScratch.length > 0) {
              _v4.copy(_v3).multiplyScalar(1 / segLen);
              this.raycaster.set(s.prevPos, _v4);
              this.raycaster.far = segLen + 1.2;
              const hits = this.raycaster.intersectObjects(this.hookTargetScratch, false);
              if (hits.length > 0) {
                const th = hits[0];
                s.pos.copy(th.point);
                hit = true;
                hitTargetObj = th.object;
                hitMtId =
                  typeof th.object.userData.mindlessTitanId === 'number'
                    ? (th.object.userData.mindlessTitanId as number)
                    : null;
              }
            }
          }
        }

        const samples = hit ? 0 : 5;
        for (let k = 1; k <= samples; k++) {
          const frac = k / samples;
          const sx = THREE.MathUtils.lerp(s.prevPos.x, s.pos.x, frac);
          const sy = THREE.MathUtils.lerp(s.prevPos.y, s.pos.y, frac);
          const sz = THREE.MathUtils.lerp(s.prevPos.z, s.pos.z, frac);

          // 1) Training Dummy hit!
          const dxD = sx - this.world.dummyPos.x;
          const dzD = sz - this.world.dummyPos.z;
          if (sy >= 0 && sy <= 3.7 && dxD * dxD + dzD * dzD <= 1.85 * 1.85) {
            s.pos.set(sx, sy, sz);
            hit = true;
            break;
          }

          // 2) Tower / Building AABB hit!
          for (let j = 0; j < this.world.colliders.length; j++) {
            const col = this.world.colliders[j];
            const isTitanObs = col.id === 'height-ruler-wall-60m' || col.id.startsWith('titan-pillar-');
            if (this.role === 'human' && isTitanObs) continue;
            if (
              this.role === 'shifter' &&
              !isTitanObs &&
              col.id !== this.CRYSTAL_COLLIDER_ID &&
              !col.id.startsWith(this.CRYSTAL_BRIDGE_COLLIDER_ID)
            ) {
              continue;
            }
            if (
              sy <= col.height &&
              sy >= -0.5 &&
              Math.abs(sx - col.x) <= col.halfW + 0.18 &&
              Math.abs(sz - col.z) <= col.halfD + 0.18
            ) {
              s.pos.set(sx, sy, sz);
              hit = true;
              break;
            }
          }
          if (hit) break;

          // 3) Ground hit!
          if (sy <= 0.18) {
            s.pos.set(sx, 0.18, sz);
            hit = true;
            break;
          }
        }

        if (hit) {
          s.state = 'stuck';
          s.fuseTimer = hitTargetObj ? 0.78 : 0.62;
          s.mesh.position.copy(s.pos);
          if (hitTargetObj) {
            hitTargetObj.updateWorldMatrix(true, false);
            s.targetObject = hitTargetObj;
            s.mindlessTitanId = hitMtId;
            s.targetLocalPos.copy(s.pos);
            hitTargetObj.worldToLocal(s.targetLocalPos);
            hitTargetObj.getWorldQuaternion(_q1);
            _q2.copy(_q1).invert();
            s.targetLocalQuat.copy(_q2).multiply(s.mesh.quaternion);
            // Blood entry spurt when spear lodges into Titan flesh!
            this.spawnBloodDrop(s.pos, 9.5, 3.0);
            this.spawnSprite(this.titanSteamSprites, s.pos, _worldUp, 4.0, 6.0, 1.8, 7.5, 1.4, 0.65);
          }
          s.flameOuter.scale.set(0.85, 0.85, 0.72);
          s.flameInner.scale.set(0.5, 0.5, 0.5);
          for (let k = 0; k < 10; k++) {
            this.spawnSprite(this.sparkSprites, s.pos, _worldUp, 12, 7, 0.58, 0.08, 0.3, 1.0);
          }
          for (let k = 0; k < 8; k++) {
            this.spawnSprite(this.blueSparkSprites, s.pos, _worldUp, 13, 8, 0.5, 0.06, 0.28, 1.0);
          }
          this.spawnShockwave(s.pos, _worldUp, 0.3, 2.6, 0.2, '#38bdf8');
          this.audio.playSpearStick();
          continue;
        }

        // Silent despawn ONLY if fallen far out of bounds (NEVER explodes midair!)
        if (s.pos.y < -25 || s.dist > 440) {
          this.scene.remove(s.mesh);
          this.activeSpears.splice(i, 1);
        }
      } else {
        // Sync stuck Thunder Spear live onto moving Titan body part!
        if (s.targetObject && s.targetObject.visible) {
          s.targetObject.updateWorldMatrix(true, false);
          s.pos.copy(s.targetLocalPos).applyMatrix4(s.targetObject.matrixWorld);
          s.mesh.position.copy(s.pos);
          s.targetObject.getWorldQuaternion(_q1);
          s.mesh.quaternion.copy(_q1).multiply(s.targetLocalQuat);
        }
        // STUCK state: sizzling blue-green plasma fuse, sparks & rising dark smoke -> RPG BOOM!
        s.fuseTimer -= dt;
        s.sparkTimer -= dt;
        const fuseP = 1 - Math.max(0, s.fuseTimer / 0.78);
        const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * (42 + fuseP * 40) + i);
        s.flameOuter.scale.set(0.7 + pulse * 0.9, 0.7 + pulse * 0.9, 0.85 + pulse * 0.6);
        if (s.sparkTimer <= 0) {
          s.sparkTimer = 0.036;
          this.spawnSprite(this.cyanFlameSprites, s.pos, _worldUp, 4.2, 4.6, 0.7, 1.9, 0.18, 0.98);
          this.spawnSprite(this.blueSparkSprites, s.pos, _worldUp, 11, 6.5, 0.45, 0.06, 0.24, 1.0);
          this.spawnSprite(this.blackSmokeSprites, s.pos, _worldUp, 3.2, 3.6, 0.75, 3.2, 0.72, 0.76);
        }
        if (s.fuseTimer <= 0) {
          this.detonateSpear(s);
          this.activeSpears.splice(i, 1);
        }
      }
    }

    if (!anyCharging) {
      this.chargeCoreSprite.visible = false;
      this.chargeRingA.visible = false;
      this.chargeRingB.visible = false;
      this.cyanFlameMat.uniforms.uIntensity.value = 1.15;
      this.greenFlameMat.uniforms.uIntensity.value = 1.25;
    }

    // Update flying discarded sword blades (from 1st press of R)
    for (let i = this.ejectedBlades.length - 1; i >= 0; i--) {
      const b = this.ejectedBlades[i];
      b.age += dt;
      if (b.age >= b.life) {
        this.scene.remove(b.mesh);
        this.ejectedBlades.splice(i, 1);
        continue;
      }
      b.vel.y -= 32 * dt;
      b.pos.addScaledVector(b.vel, dt);
      if (b.pos.y < 0.08) {
        b.pos.y = 0.08;
        b.vel.y = Math.abs(b.vel.y) * 0.3;
        b.vel.x *= 0.72;
        b.vel.z *= 0.72;
        b.rotVel.multiplyScalar(0.6);
      }
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.x += b.rotVel.x * dt;
      b.mesh.rotation.y += b.rotVel.y * dt;
      b.mesh.rotation.z += b.rotVel.z * dt;
    }
  }

  private triggerAttack() {
    if (this.role !== 'human' || this.dead || this.lowerTorsoFatalCrawl) return;
    if (this.reloadingBlades || this.attackType !== 'none') return;
    const allowL = this.canUseLeftWeapon();
    const allowR = this.canUseRightWeapon();
    const hasL = allowL && this.leftBladeDurability > 0;
    const hasR = allowR && this.rightBladeDurability > 0;
    if (!hasL && !hasR) {
      this.audio.playEmptyHiltClick();
      return;
    }

    const anyHooked = this.leftHook.latched || this.rightHook.latched;
    this.attackHasHitOnce = false;
    this.attackHitCooldown = 0.04;
    this.attackTimer = 0;

    _camRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();
    const sideVel = this.vel.x * _camRight.x + this.vel.z * _camRight.z;
    const strafeHeld =
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);

    if (this.sliding && anyHooked) {
      // Hooked slide + M1: rapid 1.0s spin with BOTH legs raised cleanly off the ground, then resume sliding!
      this.attackDuration = 1.0;
      this.attackType =
        sideVel < -3.0 || (Math.abs(sideVel) <= 3.0 && strafeHeld < 0)
          ? 'slideSpinRL'
          : 'slideSpinLR';
      this.audio.playSwordSpin();
    } else if (!this.grounded) {
      // Aerial spin attacks (EXACT 1.0s duration!), driven by the player's actual motion:
      // - Falling downward => TOP -> BOTTOM flip (airVert)
      // - Moving RIGHT -> LEFT => RIGHT -> LEFT horizontal spin (airHorizRL)
      // - Moving LEFT -> RIGHT => LEFT -> RIGHT horizontal spin (airHorizLR)
      this.attackDuration = 1.0;
      const downVel = -this.vel.y;

      if (this.jumpedUnhooked && !anyHooked) {
        this.attackType =
          sideVel < -3.0 || (Math.abs(sideVel) <= 3.0 && strafeHeld < 0)
            ? 'airHorizRL'
            : 'airHorizLR';
      } else if (downVel > 6.0 && downVel >= Math.abs(sideVel) * 0.75) {
        this.attackType = 'airVert';
      } else if (sideVel < -3.0 || (Math.abs(sideVel) <= 3.0 && strafeHeld < 0)) {
        this.attackType = 'airHorizRL';
      } else if (sideVel > 3.0 || (Math.abs(sideVel) <= 3.0 && strafeHeld > 0)) {
        this.attackType = 'airHorizLR';
      } else if (downVel > 2.5) {
        this.attackType = 'airVert';
      } else {
        this.attackType = 'airHorizLR';
      }
      this.audio.playSwordSpin();
    } else {
      // Ground combo skipping steps whose arm/blade is lost or empty:
      // - Both active: ground1 (R->L) -> ground2 (L->R) -> ground3 (spin)
      // - Right lost:  ground2 (L->R) -> ground3 (spin)
      // - Left lost / crawling: ground1 (R->L) -> ground3 (spin)
      let chosenStep = -1;
      for (let i = 0; i < 3; i++) {
        const candidate = (this.groundComboStep + i) % 3;
        if (candidate === 0 && hasR) {
          chosenStep = 0;
          break;
        }
        if (candidate === 1 && hasL) {
          chosenStep = 1;
          break;
        }
        if (candidate === 2 && (hasL || hasR)) {
          chosenStep = 2;
          break;
        }
      }

      if (chosenStep === 0) {
        this.attackType = 'ground1';
        this.attackDuration = 0.34;
        this.groundComboStep = 1;
        this.audio.playSwordSlash(false);
      } else if (chosenStep === 1) {
        this.attackType = 'ground2';
        this.attackDuration = 0.34;
        this.groundComboStep = 2;
        this.audio.playSwordSlash(false);
      } else {
        this.attackType = 'ground3';
        this.attackDuration = 0.58;
        this.groundComboStep = 0;
        this.audio.playSwordSlash(true);
      }
      this.comboResetTimer = 0.9;
    }
  }

  // ── POWERFUL Megadash (Double-tap Space) ──
  private triggerMegadash() {
    if (this.role !== 'human' || this.dead || this.lowerTorsoFatalCrawl || this.isCrawling()) return;
    if (this.megadashCooldown > 0) return;
    this.megadashCooldown = 0.58;
    this.megadashTimer = 0.34;

    // Aim along EXACT camera look direction (up, down, forward!)
    _v4.set(
      -Math.sin(this.camYaw) * Math.cos(this.camPitch),
      Math.sin(this.camPitch) * 0.96,
      -Math.cos(this.camYaw) * Math.cos(this.camPitch)
    ).normalize();

    // EXPLOSIVE high-velocity anime launch!
    this.vel.copy(_v4).multiplyScalar(135);
    if (this.grounded && _v4.y > -0.1) {
      this.grounded = false;
      this.jumpedUnhooked = false;
      this.vel.y = Math.max(this.vel.y, 16);
    }

    this.scout.centerExhaustSocket.getWorldPosition(_v1);
    this.spawnShockwave(_v1, _v4, 0.9, 8.8, 0.38);
    _v3.copy(_v4).negate();
    for (let i = 0; i < 18; i++) {
      this.spawnSprite(
        this.smokeSprites,
        _v1,
        _v3,
        13.5,
        6 + Math.random() * 14,
        0.95 + Math.random() * 0.45,
        5.2 + Math.random() * 1.8,
        0.72 + Math.random() * 0.35,
        0.72 + Math.random() * 0.16
      );
    }
    this.audio.playMegadash();
  }

  // ── LONG & PUNCHY Dodge (Double-tap A / S / D — NEVER W!) ──
  private triggerDodge(code: 'KeyA' | 'KeyS' | 'KeyD') {
    if (this.role !== 'human' || this.dead || this.lowerTorsoFatalCrawl || this.isCrawling()) return;
    if (this.dodgeCooldown > 0) return;
    this.dodgeCooldown = 0.48;
    this.dodgeTimer = 0.44;

    _camForward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    _camRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();

    _v4.set(0, 0, 0);
    if (this.keys['KeyD'] || code === 'KeyD') _v4.add(_camRight);
    if (this.keys['KeyA'] || code === 'KeyA') _v4.sub(_camRight);
    if (this.keys['KeyS'] || code === 'KeyS') _v4.sub(_camForward);
    if (_v4.lengthSq() < 0.001) {
      if (code === 'KeyD') _v4.copy(_camRight);
      else if (code === 'KeyA') _v4.copy(_camRight).negate();
      else _v4.copy(_camForward).negate();
    }
    _v4.normalize();

    // Long 40° diagonal upward evade launch (atan2(55.4, 66) ≈ 40.0°!)
    this.vel.x = _v4.x * 66;
    this.vel.z = _v4.z * 66;
    this.vel.y = 55.4;
    this.grounded = false;

    this.dodgeTilt = code === 'KeyD' ? -0.62 : code === 'KeyA' ? 0.62 : 0.38;

    if (code === 'KeyD') {
      this.scout.leftNozzleSocket.getWorldPosition(_v1);
    } else if (code === 'KeyA') {
      this.scout.rightNozzleSocket.getWorldPosition(_v1);
    } else {
      this.scout.centerExhaustSocket.getWorldPosition(_v1);
    }
    this.spawnShockwave(_v1, _v4, 0.65, 5.4, 0.32);
    _v3.copy(_v4).negate();
    for (let i = 0; i < 10; i++) {
      this.spawnSprite(
        this.smokeSprites,
        _v1,
        _v3,
        8.5,
        5.5 + Math.random() * 6,
        0.75 + Math.random() * 0.3,
        3.6 + Math.random() * 1.0,
        0.58 + Math.random() * 0.25,
        0.64 + Math.random() * 0.14
      );
    }
    this.audio.playDodge();
  }

  // ── Input Events ──
  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxAllowedScale = this.isSoftwareGl ? 1.0 : 1.5;
    const scale = THREE.MathUtils.clamp(this.tuning.resolutionScale, 0.5, maxAllowedScale);
    const targetPr = this.isSoftwareGl ? Math.min(1, scale) : Math.min(dpr, scale);
    this.renderer.setPixelRatio(Math.max(0.5, targetPr));
    this.renderer.setSize(w, h, false);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.started || this.studioPaused) return;

    if (e.code === 'Backquote' || e.key === '²' || e.key === '`' || e.key === '~') {
      e.preventDefault();
      this.toggleLock();
      return;
    }

    if (e.repeat) return;
    const now = performance.now();
    this.keys[e.code] = true;

    if (e.code === 'KeyO') {
      this.resetPlayer();
      return;
    }
    if (e.code === 'KeyI') {
      this.toggleCameraView();
      return;
    }
    // While grabbed by a Titan:
    //  • Shifter pressing F -> TEARS the grabbing Titan's hand off & IMMEDIATELY transforms in MIDAIR!
    //  • With Thunder Spear -> press Space once to fire straight into Titan's face & escape!
    //  • With Blade -> matching random QTE arrow presses!
    //  • Otherwise -> trapped until 40s arm bone snap (or 5s eaten by Mindless)!
    if (this.playerGrabbed) {
      if (e.code === 'KeyF' && this.role === 'shifter' && this.titanPhase === 'human' && !this.dead) {
        e.preventDefault();
        // Rip the grabbing Titan's hand/lower arm completely off!
        if (this.playerGrabIsMindless && this.mindlessGrabberId !== null) {
          const mt = this.mindlessTitans.find((m) => m.id === this.mindlessGrabberId);
          if (mt) {
            const side = mt.grabSide;
            this.severMindlessPart(mt, side === 'left' ? 'leftHand' : 'rightHand');
            this.severMindlessPart(mt, side === 'left' ? 'leftLowerArm' : 'rightLowerArm');
            mt.aiState = 'stunned';
            mt.stunTimer = 3.2;
          }
        } else {
          this.grabberHandSevered = true;
          this.grabberArmSnapped = true;
          this.grabberDecompActive = true;
          this.grabberDecompAge = 0;
          this.spawnBloodDrop(this.pos, 16, 5.0);
          this.spawnTitanDebrisBurst(this.pos, 22, 1.25);
        }
        this.playerGrabbed = false;
        this.playerGrabIsMindless = false;
        this.mindlessGrabberId = null;
        this.mindlessGrabTimer = 0;
        this.mindlessDamageLockTimer = 2.0;
        // Immediately vault upward & transform right in midair with lightning + shockwave!
        this.pos.y = Math.max(this.pos.y + 4.0, 14.0);
        this.vel.set(0, 12.0, 0);
        this.grounded = false;
        this.handleShifterAction();
        this.titanPhase = 'forming';
        this.titanPhaseTimer = 0;
        this.strikeFired = true;
        this.formingSoundFired = true;
        this.titanLightningTimer = 0;
        // Explicitly reveal the Titan body and hide the human scout since we skip the 'strike' phase!
        this.scout.root.visible = false;
        this.titan.root.position.copy(this.pos);
        this.titan.root.rotation.y = this.playerYaw;
        this.titan.root.visible = true;
        this.titanAirFrozen = false;
        this.titanPendingLandRoar = false;
        this.titan.updatePose({
          dt: 0,
          time: this.elapsed,
          speed: 0,
          grounded: false,
          verticalVel: this.vel.y,
          formationProgress: 0,
          roarAmount: 0,
          kneelAmount: 0,
          napeCutAmount: 0,
          decomposeProgress: 0,
          boneDecayProgress: 0,
        });
        this.lightning.spawnSkyStrike(this.pos, 290, 0.65);
        this.audio.playTitanLightningStrike();
        this.playActiveTitanRoar();
        this.spawnShockwave(this.pos, _worldUp, 3.0, 48.0, 0.72, '#fde047');
        for (let k = 0; k < 24; k++) {
          this.spawnSprite(this.titanSteamSprites, this.pos, _worldUp, 18, 16, 3.6, 19.0, 2.8, 0.8);
        }
        this.camShake = Math.max(this.camShake, 1.25);
        this.pushHud();
        return;
      }
      if (this.playerGrabHasSpear && e.code === 'Space') {
        e.preventDefault();
        this.releaseGrabbedPlayerBySpearShot();
        return;
      }
      if (
        this.playerGrabHasBlade &&
        (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight')
      ) {
        e.preventDefault();
        if (e.code === this.playerGrabQteKey) {
          this.playerGrabQteCount += 1;
          this.audio.playSwordSlash(this.playerGrabQteCount >= 7);
          this.camShake = Math.max(this.camShake, 0.22);
          _v1.copy(this.pos);
          for (let i = 0; i < 6; i++) {
            this.spawnSprite(this.sparkSprites, _v1, _worldUp, 9, 6 + Math.random() * 5, 0.4, 0.08, 0.22, 0.95);
          }
          if (this.playerGrabQteCount >= this.getCurrentGrabQteTotal()) {
            this.releaseGrabbedPlayerByEscape();
          } else {
            this.pickNextGrabArrow();
            this.pushHud();
          }
        }
      }
      return;
    }
    if (e.code === 'KeyF') {
      if (this.role === 'shifter') {
        if (this.crystalFreezeSeqActive) return;
        if (this.titanPhase === 'titan') {
          // Female prototype has no combat blocking; F always exits nape cleanly.
          // Attack Titan exits in Grab mode (holds F to block in Combat mode).
          if (this.titanCombatMode === 'grab') {
            this.triggerTitanHoldExit();
          }
        } else {
          this.handleShifterAction();
        }
      } else {
        this.bandageWounds();
      }
      return;
    }
    if (e.code === 'KeyR' && this.role === 'shifter' && this.titanPhase === 'titan') {
      if (this.crystalFreezeSeqActive) return;
      if (this.titanCombatMode === 'grab' && this.targetState === 'grabbed') {
        this.triggerTitanGrabOrRelease(this.targetHeldSide === 'left' ? 'left' : 'right');
      }
      this.titanCombatMode = this.titanCombatMode === 'combat' ? 'grab' : 'combat';
      if (this.titanCombatMode === 'grab' && this.titanHardened) {
        this.titanHardened = false;
        this.titanHardeningTimer = 0;
      }
      this.titanAttackAction = 'none';
      this.titanAttackTimer = 0;
      this.titanBlocking = false;
      this.pushHud();
      return;
    }
    if (e.code === 'KeyT' && this.role === 'shifter' && this.titanPhase === 'titan') {
      if (this.crystalFreezeSeqActive) return;
      if (this.titanType === 'armored') this.breakArmoredLegArmor();
      else this.toggleTitanHardening();
      return;
    }
    if (e.code === 'KeyZ' && this.role === 'shifter' && this.titanPhase === 'titan') {
      if (this.titanType === 'armored') this.triggerArmoredCharge();
      else this.triggerTitanCrystalFreeze();
      return;
    }
    if (e.code === 'KeyX' && this.role === 'shifter' && this.titanPhase === 'titan') {
      if (this.crystalFreezeSeqActive) return;
      this.triggerTitanRoarAbility();
      return;
    }
    if (e.code === 'KeyY' && this.role === 'shifter' && this.titanPhase === 'titan') {
      if (this.crystalFreezeSeqActive) return;
      this.triggerTitanEat();
      return;
    }
    if (
      e.code === 'KeyW' &&
      !e.repeat &&
      this.role === 'shifter' &&
      this.titanType !== 'armored' &&
      this.titanPhase === 'titan' &&
      !this.grounded &&
      !this.dead &&
      !this.crystalFreezeSeqActive &&
      this.titanFallCrystalState === 'none' &&
      (this.titanFreeFalling || (this.pos.y > 10 && this.vel.y < -12))
    ) {
      this.triggerTitanFallCrystal();
      return;
    }
    if (e.code === 'KeyG') {
      if (this.crystalFreezeSeqActive) return;
      if (this.role === 'shifter') {
        this.toggleNapePeek();
      }
      return;
    }
    if (this.dead) return;

    const lockedInShifterAnim =
      this.role === 'shifter' &&
      (this.crystalFreezeSeqActive ||
        this.titanPhase === 'biting' ||
        this.titanPhase === 'charging' ||
        this.titanPhase === 'strike' ||
        this.titanPhase === 'forming' ||
        this.titanPhase === 'roaring' ||
        this.titanPhase === 'napePeek' ||
        this.titanPhase === 'fallingExit' ||
        this.titanPhase === 'explodeExit' ||
        this.titanPhase === 'kneeling' ||
        this.titanPhase === 'emerging');

    if (e.code === 'Space') {
      e.preventDefault();
      if (lockedInShifterAnim) return;
      if (this.role === 'shifter' && this.titanPhase === 'titan') {
        const pen = this.getTitanMovePenalty();
        if (this.grounded && !pen.crawling && !pen.limping && this.titanTripTimer <= 0) {
          this.vel.y = 38.0;
          this.titanPeakY = this.pos.y;
          this.grounded = false;
        }
        return;
      }
      if (this.lowerTorsoFatalCrawl) return;
      const dtTap = now - this.lastSpaceTap;
      this.lastSpaceTap = now;
      if (this.role === 'human' && dtTap > 40 && dtTap < 310 && !this.isCrawling()) {
        this.triggerMegadash();
      } else if (this.grounded && !this.isCrawling()) {
        if (this.momentumSlideActive || this.sliding) {
          // Jumping out of a slide cuts horizontal speed dramatically!
          this.vel.x *= 0.42;
          this.vel.z *= 0.42;
          this.momentumSlideActive = false;
        }
        this.vel.y = this.isHopping() ? 13.8 : 17.5;
        this.grounded = false;
        this.jumpedUnhooked = true;
        this.spaceFreshInAir = false;
        this.sliding = false;
      } else if (!this.grounded && this.pos.y >= 10) {
        // Only allow unhooked high-air gas boost on an intentional FRESH Space press while airborne!
        this.spaceFreshInAir = true;
      }
      return;
    }

    if (this.role === 'shifter') {
      if (this.titanPhase === 'titan' && !lockedInShifterAnim) {
        if (e.code === 'KeyQ') {
          if (this.titanCombatMode === 'grab') this.triggerTitanGrabOrRelease('left');
          else this.triggerTitanKick('left');
          return;
        }
        if (e.code === 'KeyE') {
          if (this.titanCombatMode === 'grab') this.triggerTitanGrabOrRelease('right');
          else this.triggerTitanKick('right');
          return;
        }
        if (e.code === 'KeyC') {
          if (this.titanType === 'female') this.triggerFemaleHighKick();
          else if (this.titanType === 'armored') this.triggerArmoredSlam();
          else this.triggerAttackBullRush();
          return;
        }
      }
      if ((e.code === 'KeyC' || e.code === 'ControlLeft') && this.titanPhase !== 'titan' && !lockedInShifterAnim) {
        if (this.grounded && !this.isCrawling() && !this.lowerTorsoFatalCrawl && Math.hypot(this.vel.x, this.vel.z) > 10) {
          this.momentumSlideActive = true;
        }
      }
      return;
    }

    // ONLY Q & E trigger grapple hooks (respecting missing arms!)
    if (e.code === 'KeyQ') {
      if (!this.canUseLeftHook()) return;
      if (this.tuning.grappleMode === 'toggle') {
        if (this.leftHook.active) this.releaseHook(this.leftHook, true);
        else this.tryFireHook(this.leftHook, -1);
      } else {
        this.tryFireHook(this.leftHook, -1);
      }
    } else if (e.code === 'KeyE') {
      if (!this.canUseRightHook()) return;
      if (this.tuning.grappleMode === 'toggle') {
        if (this.rightHook.active) this.releaseHook(this.rightHook, true);
        else this.tryFireHook(this.rightHook, 1);
      } else {
        this.tryFireHook(this.rightHook, 1);
      }
    } else if (e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD') {
      // Double-tap A / S / D = Dodge (NEVER W / Z!)
      const last = this.lastKeyTap[e.code] || 0;
      const dtTap = now - last;
      this.lastKeyTap[e.code] = now;
      if (dtTap > 40 && dtTap < 290) {
        this.triggerDodge(e.code);
      }
    } else if (e.code === 'KeyT') {
      this.toggleWeaponMode();
    } else if (e.code === 'KeyR') {
      this.handleReloadKey();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
    if (e.code === 'Space') {
      this.spaceFreshInAir = false;
    }
    if (this.tuning.grappleMode === 'hold') {
      if (e.code === 'KeyQ' && this.leftHook.active) {
        this.releaseHook(this.leftHook, true);
      } else if (e.code === 'KeyE' && this.rightHook.active) {
        this.releaseHook(this.rightHook, true);
      }
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.started) return;
    this.audio.unlock();
    if (e.button === 1) {
      e.preventDefault();
      this.middleDrag = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      return;
    }
    if (!this.pointerLocked && (e.button === 0 || e.button === 2)) {
      this.freeCamDrag = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (e.button === 0) {
        this.leftClickDownTime = performance.now();
        this.leftClickDownX = e.clientX;
        this.leftClickDownY = e.clientY;
      }
      if (this.lockEnabled) {
        this.applyPointerLock();
      }
      // NEVER swallow M1 attack just because pointer lock isn't active yet (e.g. inside iframe or after UI click)!
      if (e.button === 0 && !this.playerGrabbed) {
        if (this.role === 'human') {
          if (this.weaponMode === 'spears') this.fireThunderSpear();
          else this.triggerAttack();
        } else if (this.role === 'shifter' && this.titanPhase === 'titan' && this.lockEnabled) {
          this.triggerTitanM1();
        }
      }
      return;
    }
    if (e.button === 0) {
      if (this.playerGrabbed) return;
      if (this.role === 'human') {
        if (this.weaponMode === 'spears') this.fireThunderSpear();
        else this.triggerAttack();
      } else if (this.role === 'shifter' && this.titanPhase === 'titan') {
        this.triggerTitanM1();
      }
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 1) this.middleDrag = false;
    if (e.button === 0 && !this.pointerLocked && this.role === 'shifter' && this.titanPhase === 'titan') {
      const elapsedMs = performance.now() - this.leftClickDownTime;
      const moveDist = Math.hypot(e.clientX - this.leftClickDownX, e.clientY - this.leftClickDownY);
      if (elapsedMs < 240 && moveDist < 8) {
        this.triggerTitanM1();
      }
    }
    if (e.button === 0 || e.button === 2) this.freeCamDrag = false;
  };

  private updateMouseScreenCoords(e: MouseEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.mouseScreenX = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0, 1);
      this.mouseScreenY = THREE.MathUtils.clamp((e.clientY - rect.top) / rect.height, 0, 1);
    }
  }

  private onMouseMove = (e: MouseEvent) => {
    if (!this.started) return;
    const sens = 0.0028 * this.tuning.mouseSensitivity;

    if (this.pointerLocked) {
      if (this.camViewMode === 'inside' && this.isInTitanForm()) {
        this.insideOrbitYaw = THREE.MathUtils.clamp(
          this.insideOrbitYaw - e.movementX * sens,
          -1.35,
          1.35
        );
        this.insideOrbitPitch = THREE.MathUtils.clamp(
          this.insideOrbitPitch - e.movementY * sens,
          -0.68,
          0.72
        );
        return;
      }
      this.camYaw -= e.movementX * sens;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch - e.movementY * sens, -1.48, 1.48);
      return;
    }

    if (!this.lockEnabled) {
      this.updateMouseScreenCoords(e);
    }
    if (this.middleDrag || this.freeCamDrag) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (this.camViewMode === 'inside' && this.isInTitanForm()) {
        this.insideOrbitYaw = THREE.MathUtils.clamp(
          this.insideOrbitYaw - dx * sens * 1.4,
          -1.35,
          1.35
        );
        this.insideOrbitPitch = THREE.MathUtils.clamp(
          this.insideOrbitPitch - dy * sens * 1.4,
          -0.68,
          0.72
        );
        return;
      }
      this.camYaw -= dx * sens * 1.35;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch - dy * sens * 1.35, -1.48, 1.48);
    }
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.pushHud();
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.started) e.preventDefault();
  };

  private onBlur = () => {
    this.keys = {};
    this.spaceFreshInAir = false;
    this.middleDrag = false;
    this.freeCamDrag = false;
    this.audio.silenceAll();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.onBlur();
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.started) return;
    e.preventDefault();
    const factor = Math.exp(THREE.MathUtils.clamp(e.deltaY, -300, 300) * 0.0014);
    const isTitanZoom =
      this.titanPhase === 'forming' ||
      this.titanPhase === 'roaring' ||
      this.titanPhase === 'titan' ||
      this.titanPhase === 'napePeek' ||
      this.titanPhase === 'fallingExit' ||
      this.titanPhase === 'explodeExit' ||
      this.titanPhase === 'kneeling' ||
      this.titanPhase === 'emerging';
    if (this.camViewMode === 'inside' && this.isInTitanForm()) {
      this.insideZoomDist = THREE.MathUtils.clamp(this.insideZoomDist * factor, 1.55, 3.05);
      return;
    }
    if (isTitanZoom) {
      this.titanZoomDist = THREE.MathUtils.clamp(this.titanZoomDist * factor, 14.0, 165.0);
    } else {
      this.humanZoomDist = THREE.MathUtils.clamp(this.humanZoomDist * factor, 2.0, 34.0);
    }
  };

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    window.addEventListener(CUSTOM_ANIMS_UPDATED_EVENT, this.onCustomAnimsUpdated);
    window.addEventListener('storage', this.onStorageChanged);
  }

  // ── Hook Aiming (supports towers, ground, AND live Mindless Titans!) ──
  private updateAimTarget() {
    this.raycaster.far = this.tuning.maxRange;
    this.aimHasTarget = false;
    this.aimIsGround = false;
    this.aimTargetObject = null;
    this.aimMindlessTitanId = null;
    if (this.role !== 'human') return;

    const aimX = this.lockEnabled ? 0.5 : this.mouseScreenX;
    const aimY = this.lockEnabled ? 0.5 : this.mouseScreenY;
    const baseNdcX = aimX * 2 - 1;
    const baseNdcY = 1 - aimY * 2;
    const offsets = this.lockEnabled ? LOCK_SNAP_OFFSETS : ([[0, 0]] as const);

    // Ray-to-sphere cull Mindless Titans so we only raycast the 0–3 Titans near the crosshair!
    this.hookTargetScratch.length = 0;
    for (let i = 0; i < this.world.hookTargets.length; i++) {
      this.hookTargetScratch.push(this.world.hookTargets[i]);
    }
    if (this.mindlessTitans.length > 0) {
      _ndcProbe.set(baseNdcX, baseNdcY);
      this.raycaster.setFromCamera(_ndcProbe, this.camera);
      const ro = this.raycaster.ray.origin;
      const rd = this.raycaster.ray.direction;
      const maxRangePad = this.tuning.maxRange + 16;
      for (let mi = 0; mi < this.mindlessTitans.length; mi++) {
        const mt = this.mindlessTitans[mi];
        if (mt.aiState === 'dead') continue;
        const cx = mt.pos.x;
        const cy = mt.pos.y + 7.2 * mt.scale;
        const cz = mt.pos.z;
        const tx = cx - ro.x;
        const ty = cy - ro.y;
        const tz = cz - ro.z;
        const along = tx * rd.x + ty * rd.y + tz * rd.z;
        const sphRad = 14.5 * mt.scale + 8.0; // generous enough to include LOCK_SNAP_OFFSETS + arms!
        if (along < -sphRad || along > maxRangePad + sphRad) continue;
        const distSqToOrigin = tx * tx + ty * ty + tz * tz;
        const perpSq = distSqToOrigin - along * along;
        if (perpSq > sphRad * sphRad) continue;
        for (let hi = 0; hi < mt.hookMeshes.length; hi++) {
          const hm = mt.hookMeshes[hi];
          if (hm.visible) this.hookTargetScratch.push(hm);
        }
      }
    }

    for (let i = 0; i < offsets.length; i++) {
      const [ox, oy] = offsets[i];
      _ndcProbe.set(baseNdcX + ox, baseNdcY + oy);
      this.raycaster.setFromCamera(_ndcProbe, this.camera);
      const hits = this.raycaster.intersectObjects(this.hookTargetScratch, false);
      if (hits.length > 0) {
        const hit = hits[0];
        const isGround = Boolean(hit.object.userData.isGround);
        if (i > 0 && isGround) continue;

        _v1.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
        const dist = _v1.distanceTo(hit.point);
        if (dist <= this.tuning.maxRange && dist >= 4.5) {
          this.aimHasTarget = true;
          this.aimIsGround = isGround;
          const mtId =
            typeof hit.object.userData.mindlessTitanId === 'number'
              ? (hit.object.userData.mindlessTitanId as number)
              : null;
          this.aimMindlessTitanId = mtId;
          this.aimTargetObject = mtId !== null ? hit.object : null;
          this.aimTargetId = hit.object.name || '';
          this.aimDist = dist;
          this.aimHitPoint.copy(hit.point);
          if (hit.face) {
            this.aimHitNormal
              .copy(hit.face.normal)
              .transformDirection(hit.object.matrixWorld)
              .normalize();
          } else {
            this.aimHitNormal.set(0, 1, 0);
          }
          _proj.copy(this.aimHitPoint).project(this.camera);
          this.aimScreenX = (_proj.x + 1) * 0.5;
          this.aimScreenY = (1 - _proj.y) * 0.5;
          return;
        }
      }
    }

    this.aimScreenX = aimX;
    this.aimScreenY = aimY;
    this.aimDist = 0;
    this.aimTargetId = '';
    this.aimTargetObject = null;
    this.aimMindlessTitanId = null;
  }

  private tryFireHook(hook: HookState, side: -1 | 1) {
    if (side === -1 && !this.canUseLeftHook()) return;
    if (side === 1 && !this.canUseRightHook()) return;
    if (this.lowerTorsoFatalCrawl) return;
    this.updateAimTarget();
    if (!this.aimHasTarget) return;

    const wasAnyHookActive = this.leftHook.latched || this.rightHook.latched;
    hook.active = true;
    hook.latched = false;
    hook.isGround = this.aimIsGround;
    hook.collider =
      this.aimIsGround || this.aimTargetObject
        ? null
        : this.world.colliders.find((c) => c.id === this.aimTargetId) || null;
    hook.anchor.copy(this.aimHitPoint);
    hook.normal.copy(this.aimHitNormal);

    // Track moving Titan mesh in local space so the cable & claw ride live with the Titan!
    if (this.aimTargetObject && this.aimMindlessTitanId !== null) {
      this.aimTargetObject.updateMatrixWorld(true);
      hook.targetObject = this.aimTargetObject;
      hook.mindlessTitanId = this.aimMindlessTitanId;
      hook.targetLocalPos.copy(this.aimHitPoint);
      this.aimTargetObject.worldToLocal(hook.targetLocalPos);
      this.aimTargetObject.getWorldQuaternion(_q1);
      _q2.copy(_q1).invert();
      hook.targetLocalNormal.copy(this.aimHitNormal).applyQuaternion(_q2).normalize();
    } else {
      hook.targetObject = null;
      hook.mindlessTitanId = null;
    }

    // Smooth curved latch: never violently yank/kill Megadash or freefall momentum!
    if (!wasAnyHookActive) {
      this.hookLatchBlend = 0.0;
      const incomingSpeed = this.vel.length();
      this.hookMomentumBoost = Math.max(0, Math.min(72, incomingSpeed - 65));
    } else {
      this.hookLatchBlend = Math.min(this.hookLatchBlend, 0.45);
    }
    const other = side === -1 ? this.rightHook : this.leftHook;
    if (other.active && !hook.targetObject && hook.anchor.distanceTo(other.anchor) < 1.1) {
      this.camera.getWorldDirection(_camForward);
      _camRight.crossVectors(_camForward, _worldUp).normalize();
      hook.anchor.addScaledVector(_camRight, side * 0.65);
    }
    hook.extendProgress = 0.0;
    _v1.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
    const shotDist = Math.max(2.5, _v1.distanceTo(hook.anchor));
    hook.ropeLength = shotDist;
    // Physical cable flight speed: short shots ~0.08s, long 220m shots ~0.31s (steel wire sings in flight!)
    hook.travelSpeed = THREE.MathUtils.clamp(700 / shotDist, 3.2, 12.5);

    hook.mesh.visible = true;
    hook.claw.visible = false;
    hook.claw.position.copy(hook.anchor);
    _v2.copy(hook.anchor).sub(hook.normal);
    hook.claw.lookAt(_v2);

    this.audio.playHookFire();
  }

  private syncMovingHook(hook: HookState) {
    if (!hook.active || !hook.targetObject) return;
    if (!hook.targetObject.visible) {
      this.releaseHook(hook, true);
      return;
    }
    if (hook.mindlessTitanId !== null) {
      const mt = this.mindlessTitans.find((m) => m.id === hook.mindlessTitanId);
      if (!mt || mt.aiState === 'dead') {
        this.releaseHook(hook, true);
        return;
      }
    }
    hook.targetObject.updateWorldMatrix(true, false);
    hook.anchor.copy(hook.targetLocalPos).applyMatrix4(hook.targetObject.matrixWorld);
    hook.targetObject.getWorldQuaternion(_q1);
    hook.normal.copy(hook.targetLocalNormal).applyQuaternion(_q1).normalize();
  }

  private releaseHook(hook: HookState, playSound: boolean) {
    if (!hook.active) return;
    hook.active = false;
    hook.latched = false;
    hook.collider = null;
    hook.targetObject = null;
    hook.mindlessTitanId = null;
    hook.mesh.visible = false;
    hook.claw.visible = false;
    if (playSound) this.audio.playHookRelease();
  }

  private spawnSprite(
    pool: SoftPuff[],
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    spread: number,
    speed: number,
    scale0: number,
    scale1: number,
    life: number,
    startOpacity: number
  ) {
    const poolLen = pool.length;
    if (poolLen === 0) return;
    const density = this.tuning.particleDensity;
    const curActive = this.spritePoolCounts.get(pool) ?? 0;
    const maxAllowed = Math.max(4, Math.ceil(poolLen * density));
    if (curActive >= maxAllowed) return;
    if (density < 0.99 && Math.random() > density) return;
    const startIdx = this.spritePoolCursors.get(pool) ?? 0;
    for (let k = 0; k < poolLen; k++) {
      const i = (startIdx + k) % poolLen;
      const p = pool[i];
      if (!p.active) {
        this.spritePoolCursors.set(pool, (i + 1) % poolLen);
        this.spritePoolCounts.set(pool, curActive + 1);
        p.active = true;
        p.age = 0;
        p.life = life;
        p.scale0 = scale0;
        p.scale1 = scale1;
        p.startOpacity = startOpacity;
        p.rot = Math.random() * Math.PI * 2;
        p.rotVel = (Math.random() - 0.5) * 3.4;
        p.pos.copy(origin);
        p.pos.x += (Math.random() - 0.5) * 0.32;
        p.pos.y += (Math.random() - 0.5) * 0.32;
        p.pos.z += (Math.random() - 0.5) * 0.32;
        p.vel.copy(dir).multiplyScalar(speed);
        p.vel.x += (Math.random() - 0.5) * spread;
        p.vel.y += (Math.random() - 0.5) * spread;
        p.vel.z += (Math.random() - 0.5) * spread;
        p.sprite.position.copy(p.pos);
        p.sprite.scale.setScalar(scale0);
        p.mat.rotation = p.rot;
        p.mat.opacity = startOpacity;
        p.sprite.visible = true;
        return;
      }
    }
  }

  // ── SNAPPY, FAST, HIGH-IMPACT ODM PHYSICS ──
  private stepPhysics(dt: number) {
    if (this.megadashCooldown > 0) this.megadashCooldown -= dt;
    if (this.megadashTimer > 0) this.megadashTimer -= dt;
    if (this.dodgeCooldown > 0) this.dodgeCooldown -= dt;
    if (this.dodgeTimer > 0) this.dodgeTimer -= dt;
    if (this.titanKickCooldownL > 0) this.titanKickCooldownL = Math.max(0, this.titanKickCooldownL - dt);
    if (this.titanKickCooldownR > 0) this.titanKickCooldownR = Math.max(0, this.titanKickCooldownR - dt);
    // Advance progressive skyfall ice -> condensing crystal -> cracking -> slow thaw!
    if (this.titanFallCrystalState === 'encased') {
      this.titanFallCrystalTimer += dt;
      this.titanFallCrystalProgress = Math.min(1.0, this.titanFallCrystalProgress + dt / 2.2);
      const p = this.titanFallCrystalProgress;
      // Accelerate downward fast while forming ice/crystal!
      this.vel.y -= 28.0 * dt;

      if (p < 0.45) {
        // Stage 1: Ice coats the Titan body (NO outer crystal cocoon yet!)
        this.titanFallCrystalGroup.visible = false;
      } else {
        // Stage 2: Ice condenses outward into a dense faceted crystal cocoon!
        const cT = THREE.MathUtils.clamp((p - 0.45) / 0.55, 0, 1);
        const easeC = 1 - Math.pow(1 - cT, 2.2);
        this.titanFallCrystalGroup.visible = true;
        this.titanFallCrystalGroup.position.set(this.pos.x, this.pos.y + 18.0, this.pos.z);
        this.titanFallCrystalGroup.rotation.y += dt * (0.45 + cT * 0.4);
        this.titanFallCrystalGroup.scale.setScalar(THREE.MathUtils.lerp(0.22, 1.0, easeC));
        this.titanFallCrystalOuterMat.opacity = THREE.MathUtils.lerp(0.14, 0.58, easeC);
        this.titanFallCrystalInnerMat.opacity = THREE.MathUtils.lerp(0.08, 0.26, easeC);
        for (const sh of this.titanFallCrystalShards) {
          sh.mesh.position.copy(sh.basePos).multiplyScalar(THREE.MathUtils.lerp(0.75, 1.0, easeC));
        }
        if (p >= 1.0 && !this.titanFallCrystalFullFired) {
          this.titanFallCrystalFullFired = true;
          _v1.set(this.pos.x, this.pos.y + 16.0, this.pos.z);
          this.spawnShockwave(_v1, _worldUp, 4.0, 42.0, 0.55, '#e0f2fe');
          this.audio.playIceForm(1.25);
          this.camShake = Math.max(this.camShake, 0.45);
        }
      }

      this.titanFallCrystalFxTimer -= dt;
      if (this.titanFallCrystalFxTimer <= 0) {
        this.titanFallCrystalFxTimer = 0.06;
        _v1.set(
          this.pos.x + (Math.random() - 0.5) * 18,
          this.pos.y + 6 + Math.random() * 22,
          this.pos.z + (Math.random() - 0.5) * 18
        );
        this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 8, 12, 3.4, 13.0, 1.4, 0.54);
        this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 14, 16, 0.85, 0.1, 0.34, 0.95);
      }
    } else if (this.titanFallCrystalState === 'cracking') {
      this.titanFallCrystalTimer += dt;
      const crackT = THREE.MathUtils.clamp(this.titanFallCrystalTimer / 1.45, 0, 1);
      const jitter = 0.35 + crackT * 0.95;
      this.titanFallCrystalGroup.visible = true;
      this.titanFallCrystalGroup.position.set(
        this.pos.x + (Math.random() - 0.5) * jitter,
        this.pos.y + 17.5 + (Math.random() - 0.5) * jitter * 0.4,
        this.pos.z + (Math.random() - 0.5) * jitter
      );
      this.titanFallCrystalGroup.scale.setScalar(1.0 + crackT * 0.12);
      this.titanFallCrystalOuterMat.opacity = 0.58 * (1 - crackT * 0.78);
      this.titanFallCrystalInnerMat.opacity = 0.26 * (1 - crackT * 0.85);
      for (const sh of this.titanFallCrystalShards) {
        sh.mesh.position.copy(sh.basePos).addScaledVector(sh.outDir, crackT * 7.5);
      }
      this.titanFallCrystalFxTimer -= dt;
      if (this.titanFallCrystalFxTimer <= 0) {
        this.titanFallCrystalFxTimer = 0.1;
        _v1.set(
          this.pos.x + (Math.random() - 0.5) * 16,
          this.pos.y + 4 + Math.random() * 24,
          this.pos.z + (Math.random() - 0.5) * 16
        );
        this.spawnDiamondShatterChunk(_v1, undefined, 1.0 + crackT * 0.6);
        this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 18, 12, 0.78, 0.1, 0.35, 0.95);
        this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 10, 8, 3.6, 12.0, 1.6, 0.6);
      }
      if (this.titanFallCrystalTimer >= 1.45) {
        // Outer crystal bursts open — transition to slow ice thawing off the unharmed Titan!
        this.titanFallCrystalState = 'thawing';
        this.titanFallCrystalTimer = 0;
        this.titanFallCrystalGroup.visible = false;
        _v1.set(this.pos.x, this.pos.y + 16.0, this.pos.z);
        this.spawnShockwave(_v1, _worldUp, 4.5, 48.0, 0.65, '#e0f2fe');
        for (let k = 0; k < 28; k++) {
          _v2.set((Math.random() - 0.5) * 2, 0.35 + Math.random() * 0.9, (Math.random() - 0.5) * 2).normalize();
          this.spawnDiamondShatterChunk(_v1, _v2, 1.85);
        }
        for (let k = 0; k < 18; k++) {
          this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 16, 10, 4.2, 15.0, 2.0, 0.68);
        }
        this.audio.playCrystalShatter(1.3);
        this.camShake = Math.max(this.camShake, 0.72);
        this.pushHud();
      }
    } else if (this.titanFallCrystalState === 'thawing') {
      // Ice slowly fades/melts away off the Titan's body while player moves freely inside!
      this.titanFallCrystalTimer += dt;
      this.titanFallCrystalGroup.visible = false;
      this.titanFallCrystalFxTimer -= dt;
      if (this.titanFallCrystalFxTimer <= 0) {
        this.titanFallCrystalFxTimer = 0.14;
        _v1.set(
          this.pos.x + (Math.random() - 0.5) * 14,
          this.pos.y + 5 + Math.random() * 20,
          this.pos.z + (Math.random() - 0.5) * 14
        );
        this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 6, 7, 2.8, 10.0, 1.5, 0.45);
      }
      if (this.titanFallCrystalTimer >= 2.6) {
        this.titanFallCrystalState = 'none';
        this.titanFallCrystalTimer = 0;
        this.titanFallCrystalProgress = 0;
      }
    }
    if (this.titanHardened) {
      this.titanHardeningTimer = Math.max(0, this.titanHardeningTimer - dt);
      if (this.titanHardeningTimer <= 0) {
        this.titanHardened = false;
        this.audio.playTitanSteamBurst();
      }
      this.titanHardeningAnim = Math.min(1, this.titanHardeningAnim + dt / 1.35);
      // Emit crackling blue lightning sparks crawling upward from hands -> forearms -> nape while forming!
      if (this.titanHardeningAnim < 0.98 && this.role === 'shifter' && this.titanPhase === 'titan') {
        this.titanHardeningSparkTimer -= dt;
        if (this.titanHardeningSparkTimer <= 0) {
          this.titanHardeningSparkTimer = 0.085;
          this.titan.root.updateMatrixWorld(true);
          const waveP = this.titanHardeningAnim;
          const sockL = waveP < 0.42 ? this.titan.leftHandSocket : waveP < 0.8 ? this.titan.partSockets.leftLowerArm : this.titan.napeSocket;
          const sockR = waveP < 0.42 ? this.titan.rightHandSocket : waveP < 0.8 ? this.titan.partSockets.rightLowerArm : this.titan.napeSocket;
          const list = sockL === sockR ? [sockL] : [sockL, sockR];
          if (this.titanType === 'female') {
            list.push(
              waveP < 0.45 ? this.titan.leftFootSocket : this.titan.partSockets.leftLowerLeg,
              waveP < 0.45 ? this.titan.rightFootSocket : this.titan.partSockets.rightLowerLeg
            );
          }
          for (const sk of list) {
            sk.getWorldPosition(_v1);
            this._arcEnd.copy(_v1);
            this._arcStart.set(
              _v1.x + (Math.random() - 0.5) * 4.5,
              _v1.y + (Math.random() - 0.5) * 4.0,
              _v1.z + (Math.random() - 0.5) * 4.5
            );
            this.lightning.spawnArc(this._arcStart, this._arcEnd, {
              width: 0.13,
              jitter: 0.48,
              segments: 7,
              branches: 1,
              life: 0.16,
              colorGlow: '#7dd3fc',
            });
            this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 10, 4 + Math.random() * 8, 0.55, 0.1, 0.3, 0.95);
          }
        }
      }
    } else if (this.titanHardeningAnim > 0) {
      this.titanHardeningAnim = Math.max(0, this.titanHardeningAnim - dt / 0.5);
    }
    if (this.titanHardeningMsgTimer > 0) {
      this.titanHardeningMsgTimer = Math.max(0, this.titanHardeningMsgTimer - dt);
      if (this.titanHardeningMsgTimer <= 0) this.titanHardeningBlockMsg = '';
    }
    if (this.titanRoarCooldown > 0) this.titanRoarCooldown = Math.max(0, this.titanRoarCooldown - dt);
    if (this.titanRoarAbilityTimer > 0) {
      this.titanRoarAbilityTimer = Math.max(0, this.titanRoarAbilityTimer - dt);
      const roarP = 1 - this.titanRoarAbilityTimer / this.TITAN_ROAR_DURATION;
      const roarEnv = Math.sin(Math.min(1, roarP) * Math.PI);
      this.titanRoarWavePulse -= dt;
      if (this.titanRoarWavePulse <= 0 && roarEnv > 0.25) {
        this.titanRoarWavePulse = this.titanRoarIntense ? 0.22 : 0.34;
        this.titan.root.updateMatrixWorld(true);
        this.titan.mouthSocket.getWorldPosition(_v1);
        this._arcStart.set(-Math.sin(this.playerYaw), 0.14, -Math.cos(this.playerYaw)).normalize();
        const maxR = (this.titanRoarIntense ? 54.0 : 38.0) + roarEnv * (this.titanRoarIntense ? 34.0 : 20.0);
        this.spawnShockwave(
          _v1,
          this._arcStart,
          this.titanRoarIntense ? 2.8 : 2.2,
          maxR,
          this.titanRoarIntense ? 0.94 : 0.88,
          this.titanRoarIntense ? '#fecdd3' : '#fef08a',
          true
        );
      }
      if (this.titanType === 'female' && roarEnv > 0.15 && Math.random() < dt * (this.titanRoarIntense ? 14 : 9)) {
        this.titan.root.updateMatrixWorld(true);
        this.titan.mouthSocket.getWorldPosition(_v1);
        this._arcEnd.set(
          _v1.x + (Math.random() - 0.5) * 3.8,
          _v1.y + (Math.random() - 0.5) * 3.6,
          _v1.z + (Math.random() - 0.5) * 3.8
        );
        this._arcStart.set(
          _v1.x + (Math.random() - 0.5) * 11.5,
          _v1.y + (Math.random() - 0.5) * 9.5,
          _v1.z + (Math.random() - 0.5) * 11.5
        );
        this.lightning.spawnArc(this._arcStart, this._arcEnd, {
          width: this.titanRoarIntense ? 0.16 : 0.12,
          jitter: 0.62,
          segments: 7,
          branches: 1,
          life: 0.18,
          colorGlow: this.titanRoarIntense ? '#fda4af' : '#bae6fd',
        });
        this.spawnSprite(this.blueSparkSprites, this._arcEnd, _worldUp, 11, 7 + Math.random() * 10, 0.56, 0.1, 0.3, 0.95);
      }
      this.camShake = Math.max(this.camShake, (this.titanRoarIntense ? 0.56 : 0.28) * roarEnv);
      if (this.titanRoarAbilityTimer <= 0) {
        this.titanRoarIntense = false;
      }
    }
    if (this.titanRoarDistort > 0) {
      this.titanRoarDistort = Math.max(0, this.titanRoarDistort - dt * 0.68);
    }
    // Stage 1: COMPLETELY lock Titan position, yaw & velocity while kneeling + gathering blue sparks!
    if (this.crystalFreezeSeqActive) {
      this.pos.copy(this.crystalStatuePos);
      this.playerYaw = this.crystalStatueYaw;
      this.vel.set(0, 0, 0);
      this.grounded = true;
      this.titanBlocking = false;
      this.titanAttackAction = 'none';
      this.crystalFreezeSeqTimer += dt;
      this.crystalFreezeSparkTimer -= dt;
      if (this.crystalFreezeSparkTimer <= 0) {
        this.crystalFreezeSparkTimer = 0.068;
        this.titan.root.updateMatrixWorld(true);
        this.titan.chestSocket.getWorldPosition(_v1);
        const arcCount = this.crystalFreezeSeqTimer < 0.85 ? 3 : 2;
        for (let k = 0; k < arcCount; k++) {
          this._arcEnd.copy(_v1);
          this._arcStart.set(
            _v1.x + (Math.random() - 0.5) * 11.5,
            _v1.y + (Math.random() - 0.5) * 9.5,
            _v1.z + (Math.random() - 0.5) * 11.5
          );
          this.lightning.spawnArc(this._arcStart, this._arcEnd, {
            width: 0.16,
            jitter: 0.58,
            segments: 8,
            branches: 1,
            life: 0.18,
            colorGlow: '#bae6fd',
          });
        }
        this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 14, 7 + Math.random() * 11, 0.68, 0.14, 0.45, 1.0);
      }
      if (this.crystalFreezeSeqTimer >= this.CRYSTAL_FREEZE_SEQ_DUR) {
        this.finalizeCrystalFreezeStatue();
      }
    }
    // Stage 2–4: Complete full-body freeze wave -> ground spread -> fast wall beam -> bottom-up curtain seal -> 60s epic collapse!
    if (this.crystalStatueActive) {
      this.crystalStatueAge += dt;
      const st = this.crystalAnimState;

      // Finish freezing from chest (0.23) across nape/neck/head/arms/legs/hands/feet (1.0) AFTER player escaped!
      if (this.crystalStatueFreezeWave < 1.0) {
        this.crystalStatueFreezeWave = Math.min(1.0, this.crystalStatueFreezeWave + dt / 1.05);
        this.crystalShatterFxTimer -= dt;
        if (this.crystalShatterFxTimer <= 0) {
          this.crystalShatterFxTimer = 0.075;
          const activeFrozenArc =
            this.crystalStatueTitanType === 'female' ? this.frozenFemaleTitan : this.frozenTitan;
          activeFrozenArc.root.updateMatrixWorld(true);
          activeFrozenArc.chestSocket.getWorldPosition(_v1);
          const rad = 2.0 + this.crystalStatueFreezeWave * 9.0;
          this._arcStart.set(
            _v1.x + (Math.random() - 0.5) * rad * 1.4,
            Math.max(1.5, _v1.y + (Math.random() - 0.5) * rad),
            _v1.z + (Math.random() - 0.5) * rad * 1.4
          );
          this._arcEnd.set(
            _v1.x + (Math.random() - 0.5) * 4.5,
            Math.max(1.0, _v1.y + (Math.random() - 0.5) * 5.0),
            _v1.z + (Math.random() - 0.5) * 4.5
          );
          this.lightning.spawnArc(this._arcStart, this._arcEnd, {
            width: 0.14,
            jitter: 0.45,
            segments: 7,
            branches: 1,
            life: 0.15,
            colorGlow: '#bae6fd',
          });
          this.spawnSprite(this.blueSparkSprites, this._arcStart, _worldUp, 12, 6 + Math.random() * 10, 0.65, 0.14, 0.4, 0.98);
        }
      }

      // Start ground & wall-sealing diamond wave as soon as torso/arms finish crystallizing
      if (this.crystalStatueFreezeWave >= 0.65 && this.crystalStatueAge < this.CRYSTAL_STATUE_SOLID_TIME) {
        this.crystalStatueExpandAge += dt;
        const ex = this.crystalStatueExpandAge;
        // Ground base plates expand smoothly outward
        for (let i = 0; i < st.basePlates.length; i++) {
          const bp = st.basePlates[i];
          const t = THREE.MathUtils.clamp((ex - bp.delay) / 0.85, 0, 1);
          const e = 1 - Math.pow(1 - t, 3);
          bp.mesh.scale.set(
            Math.max(0.01, e * bp.maxScale),
            Math.max(0.01, e),
            Math.max(0.01, e * bp.maxScale)
          );
        }
        // Wide radial ground slabs ripple out across the floor
        for (let i = 0; i < st.groundSlabs.length; i++) {
          const gs = st.groundSlabs[i];
          const t = THREE.MathUtils.clamp((ex - gs.delay) / 0.52, 0, 1);
          const e = 1 - Math.pow(1 - t, 3);
          gs.mesh.scale.set(
            Math.max(0.01, e * gs.maxScale),
            Math.max(0.01, e * gs.maxScale),
            Math.max(0.01, e * gs.maxScale)
          );
        }
        // Fast crystal beams shooting outward to pillars & meeting beams racing from opposite sides!
        for (let i = 0; i < st.bridgeBeams.length; i++) {
          const bm = st.bridgeBeams[i];
          const t = THREE.MathUtils.clamp((ex - bm.delay) / Math.max(0.1, bm.duration), 0, 1);
          const e = 1 - Math.pow(1 - t, 3);
          bm.mesh.scale.set(1, 1, Math.max(0.01, e * bm.targetLen));
        }
        // Impact flash when each initial tether beam locks onto a pillar surface!
        for (let i = 0; i < st.anchorHits.length; i++) {
          const ah = st.anchorHits[i];
          if (!ah.fired && ex >= ah.triggerDelay) {
            ah.fired = true;
            this.audio.playElectricCrackle(0.65);
            this.spawnShockwave(ah.pos, _worldUp, 1.4, 14.0, 0.36, '#bae6fd');
            for (let s = 0; s < 10; s++) {
              this.spawnSprite(this.blueSparkSprites, ah.pos, _worldUp, 11, 5 + Math.random() * 10, 0.56, 0.14, 0.36, 0.96);
            }
          }
        }
        // Dramatic fusion flash when two opposing pillar beams collide in the middle before the wall rises!
        for (let i = 0; i < st.meetEvents.length; i++) {
          const me = st.meetEvents[i];
          if (!me.fired && ex >= me.triggerDelay) {
            me.fired = true;
            this.audio.playTitanFootstep(0.95);
            this.audio.playElectricCrackle(0.92);
            this.camShake = Math.max(this.camShake, 0.42);
            this.spawnShockwave(me.pos, _worldUp, 2.0, 22.0, 0.48, '#e0f2fe');
            for (let s = 0; s < 16; s++) {
              this.spawnSprite(this.blueSparkSprites, me.pos, _worldUp, 15, 7 + Math.random() * 14, 0.72, 0.16, 0.48, 1.0);
            }
          }
        }
        // Vertical curtain columns grow straight UP from the ground to seal the wall completely!
        for (let i = 0; i < st.curtainPillars.length; i++) {
          const cp = st.curtainPillars[i];
          const t = THREE.MathUtils.clamp((ex - cp.delay) / 0.62, 0, 1);
          const e = 1 - Math.pow(1 - t, 3);
          cp.mesh.scale.set(1, Math.max(0.001, e * cp.targetH), 1);
        }
      }

      const crackFrac =
        this.crystalStatueAge > this.CRYSTAL_STATUE_SOLID_TIME
          ? THREE.MathUtils.clamp(
              (this.crystalStatueAge - this.CRYSTAL_STATUE_SOLID_TIME) / this.CRYSTAL_STATUE_SHATTER_TIME,
              0,
              1
            )
          : 0;
      const activeFrozen =
        this.crystalStatueTitanType === 'female' ? this.frozenFemaleTitan : this.frozenTitan;
      this.frozenTitan.root.visible = this.crystalStatueTitanType !== 'female';
      this.frozenFemaleTitan.root.visible = this.crystalStatueTitanType === 'female';
      activeFrozen.root.position.copy(this.crystalStatuePos);
      activeFrozen.root.rotation.y = this.crystalStatueYaw;
      activeFrozen.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: this.crystalStatueCrawling ? 0 : this.crystalStatueKneel,
        napeCutAmount: 0,
        decomposeProgress: 0,
        boneDecayProgress: 0,
        crawling: this.crystalStatueCrawling,
        exploded: this.crystalStatueExploded,
        faceDamaged: this.crystalStatueFaceDamaged,
        titanPartStates: this.crystalStatuePartStates,
        crystalFreeze: this.crystalStatueFreezeWave,
        crystalCrack: crackFrac,
      });

      // Epic piece-by-piece shatter & collapse after 60 seconds!
      if (crackFrac > 0.01) {
        // Phase A (0..0.28): Tremble, emit crack arcs & fine icy dust spraying from fault lines
        // Phase B (0.28..0.90): Collapse curtain top-down, shatter statue top-down, launch real tumbling diamond chunks!
        const collapseT = THREE.MathUtils.clamp((crackFrac - 0.22) / 0.68, 0, 1);
        for (let i = 0; i < st.curtainPillars.length; i++) {
          const cp = st.curtainPillars[i];
          const localStart = (1 - cp.collapseOrder) * 0.45;
          const ct = THREE.MathUtils.clamp((collapseT - localStart) / 0.55, 0, 1);
          const remH = Math.max(0.001, cp.targetH * (1 - ct * ct));
          cp.mesh.scale.set(1, remH, 1);
          // Micro shudder while fracturing
          if (ct < 0.85) {
            cp.mesh.position.y = Math.sin(this.elapsed * 42 + i * 2.1) * 0.08 * crackFrac;
          }
          if (remH <= 0.02) cp.mesh.visible = false;
        }
        for (let i = 0; i < st.bridgeBeams.length; i++) {
          const bm = st.bridgeBeams[i];
          const bt = THREE.MathUtils.clamp((collapseT - i * 0.12) / 0.55, 0, 1);
          bm.mesh.scale.set(1, Math.max(0.02, 1 - bt * 0.85), Math.max(0.01, bm.targetLen * (1 - bt)));
          bm.mesh.position.y = bm.baseY - bt * bt * 2.2;
          if (bt >= 0.98) bm.mesh.visible = false;
        }
        for (let i = 0; i < st.groundSlabs.length; i++) {
          const gs = st.groundSlabs[i];
          const gt = THREE.MathUtils.clamp((crackFrac - 0.58) / 0.42 - (gs.dist / 22) * 0.15, 0, 1);
          gs.mesh.scale.set(
            Math.max(0.01, gs.maxScale * (1 - gt * 0.45)),
            Math.max(0.01, gs.maxScale * (1 - gt)),
            Math.max(0.01, gs.maxScale * (1 - gt * 0.45))
          );
        }
        for (let i = 0; i < st.basePlates.length; i++) {
          const bp = st.basePlates[i];
          const pt = THREE.MathUtils.clamp((crackFrac - 0.72) / 0.28, 0, 1);
          bp.mesh.scale.set(
            Math.max(0.01, bp.maxScale * (1 - pt * 0.2)),
            Math.max(0.01, 1 - pt),
            Math.max(0.01, bp.maxScale * (1 - pt * 0.2))
          );
        }

        // Remove solid colliders as soon as upper wall/statue gives way
        if (crackFrac > 0.62) {
          let removedCrystalCol = false;
          for (let i = this.world.colliders.length - 1; i >= 0; i--) {
            const id = this.world.colliders[i].id;
            if (id === this.CRYSTAL_COLLIDER_ID || id.startsWith(this.CRYSTAL_BRIDGE_COLLIDER_ID)) {
              this.world.colliders.splice(i, 1);
              removedCrystalCol = true;
            }
          }
          if (removedCrystalCol) this.mindlessStaticColliders = null;
        }

        // Audio/spark fracture crackles + camera rumble (scaled for 30m statue height!)
        this.crystalShatterFxTimer -= dt;
        if (this.crystalShatterFxTimer <= 0) {
          this.crystalShatterFxTimer = crackFrac < 0.28 ? 0.19 : 0.12;
          const emitH = THREE.MathUtils.lerp(31.0, 4.0, collapseT);
          _v1.set(
            this.crystalStatuePos.x + (Math.random() - 0.5) * 16.0,
            Math.max(1.5, emitH + (Math.random() - 0.5) * 6.5),
            this.crystalStatuePos.z + (Math.random() - 0.5) * 16.0
          );
          this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 22, 11 + Math.random() * 14, 0.95, 0.28, 0.72, 1.0);
          this.spawnSprite(this.dustSprites, _v1, _worldUp, 18, 9, 3.2, 12.0, 2.0, 0.58);
          this.audio.playElectricCrackle(crackFrac < 0.28 ? 0.45 : 0.72);
          if (crackFrac > 0.22) this.camShake = Math.max(this.camShake, 0.34);
        }

        // Real tumbling diamond chunks erupting off the 30m statue & wall curtain!
        if (crackFrac > 0.22 && crackFrac < 0.92) {
          this.crystalShatterChunkTimer -= dt;
          if (this.crystalShatterChunkTimer <= 0) {
            this.crystalShatterChunkTimer = 0.085;
            const emitH = THREE.MathUtils.lerp(32.0, 3.5, collapseT);
            _v1.set(
              this.crystalStatuePos.x + (Math.random() - 0.5) * 13.5,
              Math.max(1.8, emitH + (Math.random() - 0.5) * 5.0),
              this.crystalStatuePos.z + (Math.random() - 0.5) * 13.5
            );
            this._arcStart.set(Math.random() - 0.5, 0.25, Math.random() - 0.5).normalize();
            this.spawnDiamondShatterChunk(_v1, this._arcStart, 1.0);
            this.spawnDiamondShatterChunk(_v1, this._arcStart, 0.82);

            // Also drop chunks off active crumbling wall curtain pillars!
            if (st.curtainPillars.length > 0) {
              const cp = st.curtainPillars[Math.floor(Math.random() * st.curtainPillars.length)];
              if (cp.mesh.visible && cp.mesh.scale.y > 1.2) {
                _v2.set(
                  cp.worldPos.x + (Math.random() - 0.5) * 2.4,
                  cp.mesh.scale.y * (0.68 + Math.random() * 0.32),
                  cp.worldPos.z + (Math.random() - 0.5) * 2.4
                );
                this.spawnDiamondShatterChunk(_v2, undefined, 0.88);
              }
            }
          }
        }

        // Final massive ground shockwave & dust plume as the last crystal collapses
        if (crackFrac > 0.86 && !st.dustBurstFinalFired) {
          st.dustBurstFinalFired = true;
          this.audio.playTitanFootstep(1.5);
          this.audio.playRpgExplosion();
          this.camShake = Math.max(this.camShake, 0.85);
          this.spawnShockwave(this.crystalStatuePos, _worldUp, 4.0, 34.0, 0.72, '#e0f2fe');
          for (let f = 0; f < 16; f++) {
            _v1.set(
              this.crystalStatuePos.x + (Math.random() - 0.5) * 14,
              1.0 + Math.random() * 3.5,
              this.crystalStatuePos.z + (Math.random() - 0.5) * 14
            );
            this.spawnDiamondShatterChunk(_v1, undefined, 1.15);
            this.spawnSprite(this.dustSprites, _v1, _worldUp, 18, 9, 3.0, 12.0, 2.0, 0.65);
          }
        }
      }

      if (this.crystalStatueAge >= this.CRYSTAL_STATUE_SOLID_TIME + this.CRYSTAL_STATUE_SHATTER_TIME) {
        this.crystalStatueActive = false;
        this.crystalStatueAge = 0;
        this.crystalStatueFreezeWave = 0;
        this.crystalStatueExpandAge = 0;
        this.frozenTitan.root.visible = false;
        this.frozenFemaleTitan.root.visible = false;
        this.clearCrystalEnvironment();
      }
    }
    if (this.playerGrabSpinEscapeTimer > 0) {
      this.playerGrabSpinEscapeTimer = Math.max(0, this.playerGrabSpinEscapeTimer - dt);
    }
    this.dodgeTilt = THREE.MathUtils.damp(this.dodgeTilt, 0, 12, dt);

    // Keep Thunder-Spear-blasted Grabber Titan standing ALIVE with ruined face, dripping blood & steam (fast 10s eye heal!)
    const activeG = this.activeGrabberRig();
    if (
      !this.playerGrabbed &&
      !this.grabberDecompActive &&
      (this.grabberFaceDamaged || (this.grabberIsArmored && this.grabberFaceArmorBroken)) &&
      activeG.root.visible
    ) {
      if (this.grabberFaceDamaged) {
        this.grabberFaceRecoveryTimer = Math.max(0, this.grabberFaceRecoveryTimer - dt);
      }
      activeG.root.position.copy(this.grabberTitanPos);
      activeG.root.rotation.y = this.grabberTitanYaw;
      activeG.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: 0,
        napeCutAmount: 0,
        decomposeProgress: 0,
        boneDecayProgress: 0,
        faceDamaged: this.grabberFaceDamaged,
        armoredShellBroken: this.grabberIsArmored && (this.grabberFaceArmorBroken || this.grabberNapeArmorBroken),
        combatMode: 'grab',
        holdingSide: 'none',
      });
      activeG.root.updateMatrixWorld(true);
      if (this.grabberFaceDamaged) {
        this.grabberFaceBloodTimer -= dt;
        if (this.grabberFaceBloodTimer <= 0) {
          this.grabberFaceBloodTimer = 0.09;
          activeG.mouthSocket.getWorldPosition(_v1);
          this.spawnBloodDrop(_v1, 3.2, 0.6);
          this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 2.2, 4.2, 1.8, 7.0, 1.7, 0.52);
        }
        if (this.grabberFaceRecoveryTimer <= 0) {
          this.grabberFaceDamaged = false;
        }
      }
    }

    // Update Grabber Titan carcass decomposition after blade escape or bone snap
    if (!this.playerGrabbed && this.grabberDecompActive && activeG.root.visible) {
      this.grabberDecompAge += dt;
      const gDecomp = THREE.MathUtils.clamp(this.grabberDecompAge / 20.0, 0, 1);
      const gBoneDecay = THREE.MathUtils.clamp((this.grabberDecompAge - 20.0) / 20.0, 0, 1);
      activeG.root.position.copy(this.grabberTitanPos);
      activeG.root.rotation.y = this.grabberTitanYaw;
      activeG.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: 0,
        napeCutAmount: 0,
        decomposeProgress: gDecomp,
        boneDecayProgress: gBoneDecay,
        standHold: !this.grabberArmSnapped && !this.grabberHandSevered,
        eyesClosedOverride: true,
        faceDamaged: this.grabberFaceDamaged,
        armoredShellBroken: this.grabberIsArmored && (this.grabberFaceArmorBroken || this.grabberNapeArmorBroken),
        holdingSide: this.grabberArmSnapped ? 'none' : 'right',
        holdGripActive: !this.grabberArmSnapped && !this.grabberHandSevered,
        titanPartStates: this.grabberArmSnapped
          ? { rightLowerArm: 'severed', rightHand: 'severed' }
          : this.grabberHandSevered
            ? { rightHand: 'severed' }
            : undefined,
      });
      // Fade steam dramatically once only bones remain!
      const gSteamFade = gBoneDecay > 0 ? THREE.MathUtils.clamp((1 - gBoneDecay * 1.65) * 0.14, 0, 0.14) : 1.0;
      if (gSteamFade > 0.01 && Math.random() < dt * (18 * gSteamFade)) {
        activeG.rightHandSocket.getWorldPosition(_v1);
        this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 2.8, 5.2, 2.2, 9.5, 2.1, 0.56 * gSteamFade);
      }
      if (this.grabberDecompAge >= 40.0) {
        this.grabberDecompActive = false;
        this.grabberTitan.root.visible = false;
        this.grabberArmoredTitan.root.visible = false;
        this.grabberIsArmored = false;
        this.grabberFaceArmorBroken = false;
        this.grabberNapeArmorBroken = false;
      }
    }

    if (this.role === 'human' && this.sparringActive) {
      this.updateSparringTitan(dt);
    }

    // While Human player is grabbed by a Titan: completely lock movement/weapons/actions!
    if (this.playerGrabbed) {
      if (this.playerGrabIsMindless) {
        // Mindless Titan holds player in its own live update loop — keep player animation & camera running!
        this.updateMindlessTitans(dt);
        this.scout.root.visible = true;
        this.scout.root.position.copy(this.pos);
        this.scout.updatePose({
          dt,
          time: this.elapsed,
          speed: 0,
          grounded: false,
          sliding: false,
          leftHooked: false,
          rightHooked: false,
          boosting: false,
          megadashing: false,
          dodgeTilt: 0,
          strafeInput: 0,
          forwardInput: 0,
          verticalVel: 0,
          camPitch: this.camPitch,
          freeFall: false,
          freeFallDive: 0,
          airBoosting: false,
          weaponMode: this.weaponMode,
          attackType: 'none',
          attackProgress: 0,
          reloading: false,
          reloadProgress: 0,
          ejectAnim: 0,
          bladeSegments: this.getBladeSegments(),
          leftBladeSegments: this.getLeftBladeSegments(),
          rightBladeSegments: this.getRightBladeSegments(),
          leftBagBlades: this.leftBagBlades,
          rightBagBlades: this.rightBagBlades,
          leftSpears: this.leftSpears,
          rightSpears: this.rightSpears,
          spearAimTimer: 0,
          spearAimSide: 1,
          spearAimElev: 0,
          spearCharging: false,
          spearRecoil: 0,
          headState: this.bodyParts.head.state,
          upperTorsoState: this.bodyParts.upperTorso.state,
          lowerTorsoState: this.bodyParts.lowerTorso.state,
          leftArmState: this.bodyParts.leftArm.state,
          rightArmState: this.bodyParts.rightArm.state,
          leftLegState: this.bodyParts.leftLeg.state,
          rightLegState: this.bodyParts.rightLeg.state,
          canLeftWeapon: this.canUseLeftWeapon(),
          canRightWeapon: this.canUseRightWeapon(),
          hopping: false,
          crawling: false,
          lowerTorsoFatalCrawl: false,
          dead: this.dead,
          deathFallProgress: this.deathFallProgress,
          legsToppleAngle: this.legsToppleAngle,
          legsToppleDirX: this.legsToppleDirX,
          legsToppleDirZ: this.legsToppleDirZ,
          showGear: this.role === 'human',
          clothesTorn: this.clothesTorn,
          tornParts: this.tornParts,
          shifterMarksOpacity: this.shifterMarksOpacity,
          shifterMarksStyle: this.titanType,
          biteProgress: 0,
          regenProgress: {},
          pilotMode: 'none',
        });
        if (this.scout.animJoints) {
          const gClip = getCustomAnimationOverride('human', this.dead ? 'death' : 'idle');
          if (gClip) {
            applyClipPoseToRigSmooth(
              gClip,
              dt,
              'human',
              this.scout.animJoints as Record<string, THREE.Object3D | undefined>,
              this.dead
                ? { explicitTime: this.deathFallProgress * gClip.duration, fadeDuration: 0.16 }
                : { fadeDuration: 0.22 }
            );
          }
        }
        this.updateBloodAndDebris(dt);
        this.updateSprites(this.titanSteamSprites, dt, 0.72, -6.2, true);
        this.updateSprites(this.dustSprites, dt, 3.0, -0.8, true);
        this.updateSprites(this.sparkSprites, dt, 1.5, 22, false);
        this.updateShockwaves(dt);
        this.updateCamera(dt);
        return;
      }
      let gDecomp = 0;
      if (!this.playerGrabHasBlade && !this.playerGrabHasSpear) {
        this.playerGrabTrapTimer += dt;
        // Solid for 30s, begins decomposing during the last 10s (30..40s), last muscle gone -> arm bone snaps at 40s!
        if (this.playerGrabTrapTimer > 30.0) {
          gDecomp = THREE.MathUtils.clamp((this.playerGrabTrapTimer - 30.0) / 10.0, 0, 1);
        }
      }
      activeG.root.visible = true;
      activeG.root.position.copy(this.grabberTitanPos);
      activeG.root.rotation.y = this.grabberTitanYaw;
      activeG.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: 0,
        napeCutAmount: 0,
        decomposeProgress: gDecomp,
        boneDecayProgress: 0,
        standHold: true,
        eyesClosedOverride: !this.playerGrabHasBlade && !this.playerGrabHasSpear,
        faceDamaged: this.grabberFaceDamaged,
        armoredShellBroken: this.grabberIsArmored && (this.grabberFaceArmorBroken || this.grabberNapeArmorBroken),
        combatMode: 'grab',
        holdingSide: 'right',
        holdGripActive: true,
      });
      activeG.root.updateMatrixWorld(true);
      activeG.rightHandSocket.getWorldPosition(this.pos);
      this.vel.set(0, 0, 0);
      this.grounded = false;
      this.sliding = false;
      this.momentumSlideActive = false;
      if (gDecomp > 0.02 && Math.random() < dt * 24) {
        this.spawnSprite(this.titanSteamSprites, this.pos, _worldUp, 3.0, 5.8, 2.5, 11.0, 2.3, 0.65);
      }
      this.scout.root.visible = true;
      this.scout.root.position.copy(this.pos);
      this.scout.root.rotation.y = this.grabberTitanYaw + Math.PI;
      this.scout.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: false,
        sliding: false,
        leftHooked: false,
        rightHooked: false,
        boosting: false,
        megadashing: false,
        dodgeTilt: 0,
        strafeInput: 0,
        forwardInput: 0,
        verticalVel: 0,
        camPitch: this.camPitch,
        freeFall: false,
        freeFallDive: 0,
        airBoosting: false,
        weaponMode: this.weaponMode,
        attackType: 'none',
        attackProgress: 0,
        reloading: false,
        reloadProgress: 0,
        ejectAnim: 0,
        bladeSegments: this.getBladeSegments(),
        leftBladeSegments: this.getLeftBladeSegments(),
        rightBladeSegments: this.getRightBladeSegments(),
        leftBagBlades: this.leftBagBlades,
        rightBagBlades: this.rightBagBlades,
        leftSpears: this.leftSpears,
        rightSpears: this.rightSpears,
        spearAimTimer: 0,
        spearAimSide: 1,
        spearAimElev: 0,
        spearCharging: false,
        spearRecoil: 0,
        headState: this.bodyParts.head.state,
        upperTorsoState: this.bodyParts.upperTorso.state,
        lowerTorsoState: this.bodyParts.lowerTorso.state,
        leftArmState: this.bodyParts.leftArm.state,
        rightArmState: this.bodyParts.rightArm.state,
        leftLegState: this.bodyParts.leftLeg.state,
        rightLegState: this.bodyParts.rightLeg.state,
        canLeftWeapon: this.canUseLeftWeapon(),
        canRightWeapon: this.canUseRightWeapon(),
        hopping: false,
        crawling: false,
        lowerTorsoFatalCrawl: false,
        dead: this.dead,
        deathFallProgress: this.deathFallProgress,
        legsToppleAngle: this.legsToppleAngle,
        legsToppleDirX: this.legsToppleDirX,
        legsToppleDirZ: this.legsToppleDirZ,
        showGear: this.role === 'human',
        clothesTorn: this.clothesTorn,
        tornParts: this.tornParts,
        shifterMarksOpacity: this.shifterMarksOpacity,
        shifterMarksStyle: this.titanType,
        biteProgress: 0,
        regenProgress: {},
        pilotMode: 'none',
      });
      if (this.scout.animJoints) {
        const gClip = getCustomAnimationOverride('human', this.dead ? 'death' : 'idle');
        if (gClip) {
          applyClipPoseToRigSmooth(
            gClip,
            dt,
            'human',
            this.scout.animJoints as Record<string, THREE.Object3D | undefined>,
            this.dead
              ? { explicitTime: this.deathFallProgress * gClip.duration, fadeDuration: 0.16 }
              : { fadeDuration: 0.22 }
          );
        }
      }
      if (!this.playerGrabHasBlade && this.playerGrabTrapTimer >= this.PLAYER_GRAB_TRAP_DURATION) {
        this.grabberDecompActive = true;
        this.grabberDecompAge = 19.5; // Starts near bone-only phase right after arm snaps at 40s!
        this.releaseGrabbedPlayerByBoneSnap();
      }
      this.updateBloodAndDebris(dt);
      this.updateSprites(this.titanSteamSprites, dt, 0.72, -6.2, true);
      this.updateSprites(this.dustSprites, dt, 3.0, -0.8, true);
      this.updateSprites(this.sparkSprites, dt, 1.5, 22, false);
      this.updateShockwaves(dt);
      this.updateCamera(dt);
      return;
    }

    _camForward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    _camRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();

    // Physical key positions (KeyW works as Z on AZERTY automatically!)
    const vertIn =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const strafeIn =
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);

    // Keep moving hooks (latched onto live Mindless Titans) anchored to their moving body part
    this.syncMovingHook(this.leftHook);
    this.syncMovingHook(this.rightHook);

    // Check opposing left & right hooks: pulls toward midpoint, then smoothly slows & stops!
    let opposeFactor = 0;
    if (this.leftHook.active && this.rightHook.active) {
      const anchorSep = this.leftHook.anchor.distanceTo(this.rightHook.anchor);
      if (anchorSep > 10) {
        _v1.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
        _v2.subVectors(this.leftHook.anchor, _v1).normalize();
        _v3.subVectors(this.rightHook.anchor, _v1).normalize();
        const oppDot = _v2.dot(_v3);
        const midX = (this.leftHook.anchor.x + this.rightHook.anchor.x) * 0.5;
        const midY = (this.leftHook.anchor.y + this.rightHook.anchor.y) * 0.5;
        const midZ = (this.leftHook.anchor.z + this.rightHook.anchor.z) * 0.5;
        const midDist = Math.hypot(_v1.x - midX, _v1.y - midY, _v1.z - midZ);
        const dotFactor = oppDot < -0.15 ? THREE.MathUtils.clamp((-oppDot - 0.15) / 0.6, 0, 1) : 0;
        const midFactor = midDist < 8.5 ? THREE.MathUtils.clamp(1 - midDist / 8.5, 0, 1) : 0;
        opposeFactor = Math.max(dotFactor, midFactor);
      }
    }

    // ── Auto-detach (يفلت من مكانه) when player reaches the hook anchor ──
    // Paused while curving with A/D or balanced suspended between opposing left/right hooks!
    const HOOK_DETACH_DIST = 4.2;
    if (strafeIn === 0 && opposeFactor < 0.35) {
      _v1.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
      if (this.leftHook.active && _v1.distanceTo(this.leftHook.anchor) <= HOOK_DETACH_DIST) {
        this.releaseHook(this.leftHook, true);
      }
      if (this.rightHook.active && _v1.distanceTo(this.rightHook.anchor) <= HOOK_DETACH_DIST) {
        this.releaseHook(this.rightHook, true);
      }
    }

    const leftLatched = this.leftHook.active && this.leftHook.latched;
    const rightLatched = this.rightHook.active && this.rightHook.latched;
    const anyHook = leftLatched || rightLatched;
    const bothHooks = leftLatched && rightLatched;
    const wireExtending =
      (this.leftHook.active && !this.leftHook.latched) ||
      (this.rightHook.active && !this.rightHook.latched);
    const spaceHeld = this.started && Boolean(this.keys['Space']);

    // STRICT SPACE GAS BOOST RULE:
    //  - NEVER activates while touching the ground, in Shifter/Titan mode, or from a normal jump!
    //  - Hooked & airborne: ALWAYS allowed (1.5x boost).
    //  - Unhooked high in the air (>= 12m): ONLY after an intentional FRESH Space tap while airborne!
    const gasBoosting =
      this.role === 'human' &&
      spaceHeld &&
      !this.grounded &&
      this.pos.y > 0.25 &&
      (anyHook || (this.pos.y >= 12 && this.spaceFreshInAir));
    const airBoosting = !anyHook && !this.grounded && gasBoosting;
    const fireCenter = this.megadashTimer > 0 || gasBoosting;
    const fireLeftDrum =
      (this.dodgeTimer > 0 && this.dodgeTilt < -0.1) || (gasBoosting && anyHook && strafeIn > 0);
    const fireRightDrum =
      (this.dodgeTimer > 0 && this.dodgeTilt > 0.1) || (gasBoosting && anyHook && strafeIn < 0);

    // Slide ONLY when hooked & skimming ground, OR during genuine high-speed landing momentum slide (NEVER on Titan!)
    const isTitanPhase =
      this.titanPhase === 'titan' ||
      this.titanPhase === 'napePeek' ||
      this.titanPhase === 'fallingExit' ||
      this.titanPhase === 'explodeExit';
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (isTitanPhase || !this.grounded) {
      if (!this.grounded && !anyHook) this.momentumSlideActive = false;
    } else if (!anyHook && this.momentumSlideActive && horizSpeed <= 24) {
      this.momentumSlideActive = false;
    }
    const groundOrSkim = this.grounded || (anyHook && this.pos.y <= 0.95 && this.vel.y <= 5.0);
    this.sliding =
      !isTitanPhase &&
      groundOrSkim &&
      ((anyHook && horizSpeed > 3.0) || (!anyHook && this.grounded && this.momentumSlideActive));

    // ── Compute effective hook anchor (only latched hooks pull!) ──
    let hasAnchor = false;
    let anchorX = 0;
    let anchorY = 0;
    let anchorZ = 0;
    let activeCol: TowerCollider | null = null;
    if (anyHook) {
      hasAnchor = true;
      if (leftLatched) {
        anchorX += this.leftHook.anchor.x;
        anchorY += this.leftHook.anchor.y;
        anchorZ += this.leftHook.anchor.z;
        if (this.leftHook.collider) activeCol = this.leftHook.collider;
      }
      if (rightLatched) {
        anchorX += this.rightHook.anchor.x;
        anchorY += this.rightHook.anchor.y;
        anchorZ += this.rightHook.anchor.z;
        if (!activeCol && this.rightHook.collider) activeCol = this.rightHook.collider;
      }
      if (bothHooks) {
        anchorX *= 0.5;
        anchorY *= 0.5;
        anchorZ *= 0.5;
      }
    }

    if (anyHook && hasAnchor) {
      this.wasOrbiting = false;
      // Smoothly ramp from soft momentum-preserving curve (0) -> full rope pull (1) over ~0.52s
      this.hookLatchBlend = Math.min(1, this.hookLatchBlend + dt * 1.9);
      const catchCurve =
        this.hookLatchBlend * this.hookLatchBlend * (3 - 2 * this.hookLatchBlend);
      this.hookMomentumBoost = Math.max(0, this.hookMomentumBoost - dt * 26);

      _v2.set(anchorX, anchorY, anchorZ);
      _v1.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
      _v3.subVectors(_v2, _v1);
      const dist = Math.max(0.05, _v3.length());
      const dirToAnchor = _v3.multiplyScalar(1 / dist);

      // Right-hand tangent perpendicular to cable & world up
      _v4.crossVectors(dirToAnchor, _worldUp);
      if (_v4.lengthSq() > 0.0001) _v4.normalize();
      else _v4.copy(_camRight);

      // Balanced fast base speed + STRICT 1.5x boost with Space!
      const dualMult = bothHooks ? 1.12 : 1.0;
      const boostRatio = this.tuning.gasThrust / 126;
      const boostMult = gasBoosting ? 1.5 * boostRatio : 1.0;
      const reelRatio = this.tuning.reelForce / 108;

      // Falling / diving downward converts gravity directly into extra hook speed!
      const diveBonus =
        THREE.MathUtils.clamp(-this.vel.y * 0.42, 0, 44) +
        THREE.MathUtils.clamp(-dirToAnchor.y * 24, 0, 24);
      const momentumExtra = (this.hookMomentumBoost + diveBonus) * (opposeFactor > 0.35 ? 0 : 1);

      const allGroundHooks =
        (!this.leftHook.active || this.leftHook.isGround) &&
        (!this.rightHook.active || this.rightHook.isGround);

      // Opposing left & right hooks smoothly slow down and stop pulling in the middle!
      const balanceScale = bothHooks ? Math.max(0, 1 - opposeFactor * 1.15) : 1.0;

      // UNIFIED smooth curving rule:
      //  - Holding A or D (including W+A, W+D, +Space): WEAK inward pull only while far out,
      //    and STRICT minimum distance barrier so you CANNOT pull closer while curving!
      //  - Only releasing A/D (Z/W alone, S alone, or releasing WASD) pulls straight all the way in!
      const strafing = strafeIn !== 0;
      let targetVx = 0;
      let targetVy = 0;
      let targetVz = 0;

      if (strafing) {
        const cx = activeCol ? activeCol.x : anchorX;
        const cz = activeCol ? activeCol.z : anchorZ;
        const barrierR = activeCol
          ? Math.hypot(activeCol.halfW, activeCol.halfD) + 7.5
          : 14.0;
        const dxC = this.pos.x - cx;
        const dzC = this.pos.z - cz;
        const curHorizDist = Math.max(0.1, Math.hypot(dxC, dzC));
        const rx = dxC / curHorizDist; // outward X
        const rz = dzC / curHorizDist; // outward Z

        // Weak pull tapering smoothly down to 0 as you reach barrierR
        const outsideFactor = THREE.MathUtils.clamp((curHorizDist - barrierR) / 16, 0, 1);
        const weakPull = outsideFactor * 26 * reelRatio * dualMult * boostMult * balanceScale;
        const lateralSpeed =
          (56 * boostMult + momentumExtra * 0.35) * (bothHooks ? Math.max(0.25, balanceScale) : 1.0);

        targetVx = dirToAnchor.x * weakPull + _v4.x * strafeIn * lateralSpeed;
        targetVy = dirToAnchor.y * weakPull;
        targetVz = dirToAnchor.z * weakPull + _v4.z * strafeIn * lateralSpeed;

        // Hard distance keep-out: prevent crossing closer than barrierR while curving!
        if (curHorizDist <= barrierR) {
          const inwardTarget = -(targetVx * rx + targetVz * rz);
          if (inwardTarget > 0) {
            targetVx += rx * inwardTarget;
            targetVz += rz * inwardTarget;
          }
          const pushOut = Math.min(20, (barrierR - curHorizDist) * 4.0);
          targetVx += rx * pushOut;
          targetVz += rz * pushOut;

          // Also block existing inward momentum directly
          const inwardVel = -(this.vel.x * rx + this.vel.z * rz);
          if (inwardVel > 0) {
            this.vel.x += rx * inwardVel;
            this.vel.z += rz * inwardVel;
          }
        }
      } else {
        // Released A/D (Z/W alone, S alone, or no WASD): full direct winch pull + dive/momentum bonus!
        const basePullSpeed =
          (88 * reelRatio * dualMult * boostMult + momentumExtra) * balanceScale;
        targetVx = dirToAnchor.x * basePullSpeed;
        targetVy = dirToAnchor.y * basePullSpeed;
        targetVz = dirToAnchor.z * basePullSpeed;
      }

      // W / Z (AZERTY): HALVED vertical lift, ONLY when anchor is ABOVE you!
      // S: HALVED vertical drop.
      const anchorDeltaY = anchorY - (this.pos.y + 1.2);
      const vertPower = 17 * (gasBoosting ? 1.5 : 1.0);

      if (vertIn > 0) {
        const climbRoom = allGroundHooks
          ? 0
          : THREE.MathUtils.clamp((anchorDeltaY + 0.6) / 4.5, 0, 1);
        if (climbRoom > 0) {
          targetVy += vertPower * climbRoom;
        }
      } else if (vertIn < 0) {
        targetVy -= vertPower;
      }

      // Soft curved latch: bends incoming momentum smoothly into the rope path
      // without sudden yanking or killing Megadash / falling speed!
      if (this.megadashTimer <= 0 && this.dodgeTimer <= 0) {
        const prevSpeed = this.vel.length();
        const baseSnapK =
          opposeFactor > 0.4 ? 10.0 : strafing ? 8.5 : gasBoosting ? 12.5 : 10.5;
        const snapK = THREE.MathUtils.lerp(2.4, baseSnapK, catchCurve);

        this.vel.x = THREE.MathUtils.damp(this.vel.x, targetVx, snapK, dt);
        this.vel.y = THREE.MathUtils.damp(this.vel.y, targetVy, snapK, dt);
        this.vel.z = THREE.MathUtils.damp(this.vel.z, targetVz, snapK, dt);

        // Preserve speed magnitude while curving into the initial hook arc
        if (this.hookLatchBlend < 0.95 && prevSpeed > 30 && opposeFactor < 0.3) {
          const newSpeed = this.vel.length();
          const minKeep = prevSpeed * Math.exp(-0.5 * dt);
          if (newSpeed > 0.1 && newSpeed < minKeep) {
            this.vel.multiplyScalar(minKeep / newSpeed);
          }
        }
      }

      // Periodic crisp shockwave ring ONLY when boosting speed with Space while hooked!
      if (gasBoosting && balanceScale > 0.25) {
        this.boostWaveTimer -= dt;
        if (this.boostWaveTimer <= 0) {
          this.boostWaveTimer = 0.24;
          this.scout.centerExhaustSocket.getWorldPosition(_v1);
          _v3.copy(this.vel).lengthSq() > 1
            ? _v3.copy(this.vel).normalize()
            : _v3.set(dirToAnchor.x, dirToAnchor.y, dirToAnchor.z);
          this.spawnShockwave(_v1, _v3, 0.72, 6.2, 0.28);
        }
      } else {
        this.boostWaveTimer = 0.02;
      }

      // Keep rope visually taut
      if (this.leftHook.active) {
        this.leftHook.ropeLength = Math.max(2.0, Math.min(this.leftHook.ropeLength, dist));
      }
      if (this.rightHook.active) {
        this.rightHook.ropeLength = Math.max(2.0, Math.min(this.rightHook.ropeLength, dist));
      }
    } else if (this.grounded) {
      this.wasOrbiting = false;
      this.hookLatchBlend = 1;
      this.hookMomentumBoost = 0;
      _v1.set(0, 0, 0);
      _v1.addScaledVector(_camForward, vertIn);
      _v1.addScaledVector(_camRight, strafeIn);
      if (_v1.lengthSq() > 0.001) _v1.normalize();

      const isTitan = this.titanPhase === 'titan';
      const lockedInShifterAnim =
        this.role === 'shifter' &&
        (this.crystalFreezeSeqActive ||
          this.titanPhase === 'biting' ||
          this.titanPhase === 'charging' ||
          this.titanPhase === 'strike' ||
          this.titanPhase === 'forming' ||
          this.titanPhase === 'roaring' ||
          this.titanPhase === 'napePeek' ||
          this.titanPhase === 'fallingExit' ||
          this.titanPhase === 'explodeExit' ||
          this.titanPhase === 'kneeling' ||
          this.titanPhase === 'emerging');
      const hasAnyArm = this.isPartIntact('leftArm') || this.isPartIntact('rightArm');
      const crawlingNow = this.isCrawling();
      const hoppingNow = this.isHopping();
      const sprinting = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
      // Human player walk & sprint speeds only (ODM/hook/gas speeds untouched!)
      let runSpeed = sprinting ? 21.0 : 8.5;
      if (this.dead || lockedInShifterAnim) {
        runSpeed = 0;
      } else if (isTitan) {
        const pen = this.getTitanMovePenalty();
        const isFemale = this.titanType === 'female';
        const isArmored = this.titanType === 'armored';
        if (this.titanWasCrawling && !pen.crawling) {
          this.titanStandUpTimer = 1.25;
        } else if (pen.crawling) {
          this.titanStandUpTimer = 0;
        }
        this.titanWasCrawling = pen.crawling;
        if (this.titanStandUpTimer > 0) {
          this.titanStandUpTimer = Math.max(0, this.titanStandUpTimer - dt);
        }
        const risingFromCrawl = this.titanStandUpTimer > 0;
        const standUpScale = risingFromCrawl
          ? THREE.MathUtils.lerp(0.15, 1.0, 1 - this.titanStandUpTimer / 1.25)
          : 1.0;
        const effSprint = sprinting && !risingFromCrawl;
        const specialLocked =
          this.titanAttackAction === 'highKick' ||
          this.titanAttackAction === 'legCaught' ||
          this.titanAttackAction === 'bullRush' ||
          this.titanAttackAction === 'tackleMount' ||
          this.titanAttackAction === 'shovedOff' ||
          this.titanAttackAction === 'armoredCharge' ||
          this.titanAttackAction === 'armoredSlam' ||
          this.titanAttackAction === 'armoredArmSlamR' ||
          this.titanAttackAction === 'armoredArmSlamL';
        if (this.titanTripTimer > 0 || specialLocked) {
          runSpeed = 0;
        } else if (pen.crawling) {
          if (!pen.canCrawl || pen.crawlMode === 'immobile') {
            runSpeed = 0;
          } else if (pen.crawlMode === 'inchworm') {
            // Lost BOTH entire upper arms, still has legs -> face-down inchworm belly-drop / leg-push pulse!
            const pulse = 0.48 + 0.52 * Math.max(0, Math.cos(this.elapsed * 3.0));
            const inchBase = isFemale ? 6.0 : isArmored ? 4.8 : 5.4;
            runSpeed = inchBase * pulse;
          } else if (pen.crawlMode === 'stumpWalk') {
            // Lost BOTH lower arms (upper arms remain) -> back drops lower, shuffles on upper-arm stumps
            const stageMult =
              pen.crawlHeightStage === 'knees' ? 1.0 : pen.crawlHeightStage === 'belly' ? 0.78 : 0.62;
            const stumpBase = isFemale ? 6.6 : isArmored ? 5.2 : 5.8;
            runSpeed = stumpBase * stageMult;
          } else if (pen.crawlMode === 'oneArm') {
            // Lost 1 lower arm OR 1 upper arm -> drags using the single remaining full arm only!
            const stageMult =
              pen.crawlHeightStage === 'knees' ? 1.0 : pen.crawlHeightStage === 'belly' ? 0.78 : 0.62;
            const stumpCount =
              (pen.crawlArmStateL === 'stump' ? 1 : 0) + (pen.crawlArmStateR === 'stump' ? 1 : 0);
            const oneArmBase =
              stumpCount >= 1
                ? isFemale ? 8.2 : isArmored ? 6.6 : 7.3
                : isFemale ? 5.4 : isArmored ? 4.4 : 4.9;
            runSpeed = oneArmBase * stageMult;
          } else {
            const stageMult =
              pen.crawlHeightStage === 'knees' ? 1.0 : pen.crawlHeightStage === 'belly' ? 0.78 : 0.62;
            const baseCrawl = effSprint
              ? isFemale
                ? 20.5
                : isArmored
                  ? 15.5
                  : 18.0
              : isFemale
                ? 13.5
                : isArmored
                  ? 10.5
                  : 11.8;
            runSpeed = baseCrawl * stageMult;
          }
        } else if (pen.missingLeg) {
          // Lower/upper leg lost: cannot sprint or kick, slow limping walk only
          runSpeed = (isFemale ? 15.0 : isArmored ? 11.0 : 13.0) * standUpScale;
        } else if (pen.bothFeetLost) {
          // Both feet severed: painfully difficult slow wobbling walk, no sprinting!
          const baseSpd = isFemale ? 13.5 : isArmored ? 9.5 : 11.5;
          runSpeed = baseSpd * 0.85 * standUpScale;
        } else if (pen.footOnlyInjured) {
          // Only one foot lost: slower limping walk (can still sprint if rear armor broken)
          const baseSpd =
            effSprint && (!isArmored || this.armoredLegArmorBroken)
              ? isFemale
                ? 30.0
                : isArmored
                  ? 20.0
                  : 25.0
              : isFemale
                ? 16.5
                : isArmored
                  ? 11.5
                  : 14.5;
          runSpeed = baseSpd * standUpScale;
        } else if (isArmored) {
          // Armored Titan strictly walks heavy & slow until rear lower-leg armor is broken via T!
          runSpeed = (effSprint && this.armoredLegArmorBroken ? 32.0 : 14.0) * standUpScale;
        } else {
          // Female Titan is faster and more agile than Attack Titan
          const baseSpd = isFemale ? (effSprint ? 52.0 : 26.5) : effSprint ? 44.0 : 22.0;
          runSpeed = baseSpd * standUpScale;
          // Both arms severed: sustained sprinting causes Titan to lose balance & trip forward!
          if (pen.armless && effSprint && _v1.lengthSq() > 0.1) {
            this.titanTripBuild += dt;
            if (this.titanTripBuild >= 1.35) {
              this.titanTripBuild = 0;
              this.titanTripTimer = 1.85;
              this.camShake = Math.max(this.camShake, 0.85);
              this.audio.playTitanFootstep(1.3);
              _v2.set(this.pos.x, 0.3, this.pos.z);
              for (let k = 0; k < 12; k++) {
                this.spawnSprite(this.dustSprites, _v2, _worldUp, 15, 5 + Math.random() * 6, 2.8, 9.5, 1.3, 0.65);
              }
            }
          } else {
            this.titanTripBuild = Math.max(0, this.titanTripBuild - dt * 1.1);
          }
        }
      } else if (this.lowerTorsoFatalCrawl) {
        runSpeed = hasAnyArm ? 4.2 : 0;
      } else if (crawlingNow) {
        runSpeed = hasAnyArm ? 6.8 : 0;
      } else if (hoppingNow) {
        runSpeed = sprinting ? 9.5 : 6.5;
      }

      if (this.momentumSlideActive && !this.dead && !this.lowerTorsoFatalCrawl && !crawlingNow && !isTitan && !lockedInShifterAnim) {
        // Smooth realistic friction slide bleeding off Megadash / sky-landing speed!
        const friction = horizSpeed > 52 ? 1.85 : 3.4;
        const slideDrag = Math.exp(-friction * dt);
        this.vel.x *= slideDrag;
        this.vel.z *= slideDrag;
        if (strafeIn !== 0) {
          this.vel.addScaledVector(_camRight, strafeIn * 18 * dt);
        }
        if (Math.hypot(this.vel.x, this.vel.z) <= 24) {
          this.momentumSlideActive = false;
        }
      } else {
        // Holding Space on ground NEVER boosts or flies!
        const targetVx = _v1.x * runSpeed;
        const targetVz = _v1.z * runSpeed;
        const accelerating = _v1.lengthSq() > 0.01 && Math.hypot(targetVx, targetVz) > horizSpeed;
        const dampRate = this.dead ? 10 : isTitan ? 11 : accelerating ? 9.5 : 14.5;
        this.vel.x = THREE.MathUtils.damp(this.vel.x, targetVx, dampRate, dt);
        this.vel.z = THREE.MathUtils.damp(this.vel.z, targetVz, dampRate, dt);
      }
      this.boostWaveTimer = 0.02;
    } else {
      this.wasOrbiting = false;
      if (this.titanAirFrozen && (this.titanPhase === 'strike' || this.titanPhase === 'forming')) {
        // Freeze suspended in mid-air while lightning pillar connects sky to ground!
        this.vel.set(0, 0, 0);
      } else {
        const isTitanAir = this.titanPhase === 'titan' || this.titanPhase === 'fallingExit';
        // Track peak altitude for Titan high FreeFall detection
        if (isTitanAir) {
          this.titanPeakY = Math.max(this.titanPeakY, this.pos.y);
        }
        // Accelerating Titan gravity: heavier & faster the longer/higher the drop!
        let g: number;
        if (isTitanAir) {
          const fallDist = Math.max(0, this.titanPeakY - this.pos.y);
          g = this.titanPhase === 'fallingExit' ? 76 + Math.min(115, fallDist * 0.36) : 68 + Math.min(115, fallDist * 0.36);
          if (this.titanPhase === 'titan' && this.titanFreeFalling && this.camPitch < -0.25) {
            g *= 1.25;
          }
        } else {
          g = this.tuning.gravity;
        }
        this.vel.y -= g * dt;
      }

      if (this.megadashTimer <= 0 && this.dodgeTimer <= 0 && this.titanPhase !== 'fallingExit') {
        _v1.set(0, 0, 0);
        _v1.addScaledVector(_camForward, vertIn);
        _v1.addScaledVector(_camRight, strafeIn);
        if (_v1.lengthSq() > 0.001) {
          _v1.normalize();
          const hBefore = Math.hypot(this.vel.x, this.vel.z);
          this.vel.addScaledVector(_v1, 20 * dt);
          if (hBefore <= 33) {
            const hAfter = Math.hypot(this.vel.x, this.vel.z);
            if (hAfter > 32.5) {
              const k = 32.5 / hAfter;
              this.vel.x *= k;
              this.vel.z *= k;
            }
          }
        }
        // Space WITHOUT a hook ONLY activates HIGH in the air (>= 12m) on fresh re-press!
        if (airBoosting) {
          if (!this.wasAirBoosting) {
            this.airBoostBaseSpeed = Math.max(22, this.vel.length());
          }
          const boostCap = this.airBoostBaseSpeed * 1.2;
          _v4.set(-Math.sin(this.camYaw), 0.04, -Math.cos(this.camYaw)).normalize();
          const curSpd = this.vel.length();
          if (curSpd < boostCap) {
            this.vel.addScaledVector(_v4, 18 * dt);
            const nextSpd = this.vel.length();
            if (nextSpd > boostCap && nextSpd > 0.001) {
              this.vel.multiplyScalar(boostCap / nextSpd);
            }
          } else {
            this.vel.addScaledVector(_v4, 10 * dt);
            const nextSpd = this.vel.length();
            if (nextSpd > boostCap && nextSpd > 0.001) {
              this.vel.multiplyScalar(boostCap / nextSpd);
            }
          }
        }
      }
      this.wasAirBoosting = airBoosting;
      const drag = Math.exp(-0.2 * dt);
      this.vel.x *= drag;
      this.vel.z *= drag;
      this.boostWaveTimer = 0.02;
    }
    if (!airBoosting) this.wasAirBoosting = false;

    // ── Custom FreeFall Detection (Human vs Titan High Spread-Eagle FreeFall) ──
    const isTitanMode = this.titanPhase === 'titan';
    if (isTitanMode && !this.grounded) {
      const fallDrop = this.titanPeakY - this.pos.y;
      this.titanFreeFalling =
        (fallDrop >= 26 || this.vel.y < -38) && this.vel.y < -14 && this.pos.y > 6;
      this.titanFreeFallDive =
        this.titanFreeFalling && this.camPitch < -0.25
          ? THREE.MathUtils.clamp((-this.camPitch - 0.25) / 0.9, 0, 1)
          : 0;
    } else if (!isTitanMode) {
      this.titanFreeFalling = false;
      this.titanFreeFallDive = 0;
    }

    const freeFalling = isTitanMode
      ? this.titanFreeFalling
      : !anyHook &&
        !this.grounded &&
        this.megadashTimer <= 0 &&
        this.dodgeTimer <= 0 &&
        this.vel.y < -18 &&
        this.pos.y > 8;
    const freeFallDive = isTitanMode
      ? this.titanFreeFallDive
      : freeFalling
        ? THREE.MathUtils.clamp(-this.camPitch / 1.15, 0, 1)
        : 1;

    if (freeFalling) {
      const fallDist = isTitanMode ? Math.max(0, this.titanPeakY - this.pos.y) : 0;
      const baseMaxFall = isTitanMode
        ? Math.min(280, (this.camPitch < -0.25 ? 165 : 135) + fallDist * 0.65)
        : 92;
      const targetMaxFall = isTitanMode
        ? baseMaxFall
        : THREE.MathUtils.lerp(baseMaxFall * 0.72, baseMaxFall, freeFallDive);
      if (this.vel.y < -targetMaxFall) {
        this.vel.y = THREE.MathUtils.damp(this.vel.y, -targetMaxFall, 5.5, dt);
      }
    }

    // Top-speed cap (uncapped higher ceiling during Titan accelerating freefall!)
    const cap =
      isTitanMode && this.titanFreeFalling
        ? 290
        : this.megadashTimer > 0
          ? 195
          : Math.max(140, this.tuning.maxSpeed);
    const spd = this.vel.length();
    if (spd > cap) {
      this.vel.multiplyScalar(cap / spd);
    }

    // ── Substepped AABB Rectangular Block Collisions (prevents high-speed ODM wall tunneling!) ──
    const wasGrounded = this.grounded;
    const prevVelY = this.vel.y;
    this.grounded = false;

    const playerRadius = this.titanPhase === 'titan' ? 7.2 : 0.62;
    const playerHeight = this.titanPhase === 'titan' ? 46.0 : 2.75;

    if (this.crystalFreezeSeqActive || this.titanFallCrystalState === 'cracking') {
      if (this.crystalFreezeSeqActive) {
        this.pos.copy(this.crystalStatuePos);
        this.playerYaw = this.crystalStatueYaw;
      }
      this.vel.set(0, 0, 0);
    } else {
      const moveDist = this.vel.length() * dt;
      const maxStep = Math.max(0.38, playerRadius * 0.85);
      const substeps = Math.min(12, Math.max(1, Math.ceil(moveDist / maxStep)));
      const subDt = dt / substeps;

      for (let step = 0; step < substeps; step++) {
        this.pos.addScaledVector(this.vel, subDt);

        for (let i = 0; i < this.world.colliders.length; i++) {
          const col: TowerCollider = this.world.colliders[i];
          const isCrystalWall =
            col.id === this.CRYSTAL_COLLIDER_ID || col.id.startsWith(this.CRYSTAL_BRIDGE_COLLIDER_ID);
          const isTitanObstacle =
            col.id === 'height-ruler-wall-60m' ||
            col.id.startsWith('titan-pillar-') ||
            col.id === this.ARMORED_WALL_COLLIDER_ID;
          const isArenaTower = col.id.startsWith('mindless-tower-');
          if (this.role === 'shifter' && !isCrystalWall && !isTitanObstacle && !isArenaTower) continue;
          if (this.role === 'human' && col.id !== this.ARMORED_WALL_COLLIDER_ID && isTitanObstacle) continue;
          if (isCrystalWall && !this.crystalStatueActive) continue;
          const dx = this.pos.x - col.x;
          const dz = this.pos.z - col.z;
          const ex = col.halfW + playerRadius;
          const ez = col.halfD + playerRadius;

          if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
            if (this.pos.y >= col.height - 1.15 && this.pos.y <= col.height + 0.7 && this.vel.y <= 0.6) {
              this.pos.y = col.height;
              this.vel.y = 0;
              this.grounded = true;
              this.jumpedUnhooked = false;
              if (!wasGrounded && (Math.hypot(this.vel.x, this.vel.z) > 46 || this.megadashTimer > 0)) {
                this.momentumSlideActive = true;
              }
            } else if (this.pos.y < col.height && this.pos.y + playerHeight > 0) {
              const penX = ex - Math.abs(dx);
              const penZ = ez - Math.abs(dz);
              if (penX < penZ) {
                const sx = dx >= 0 ? 1 : -1;
                this.pos.x = col.x + sx * ex;
                if (this.vel.x * sx < 0) this.vel.x = 0;
              } else {
                const sz = dz >= 0 ? 1 : -1;
                this.pos.z = col.z + sz * ez;
                if (this.vel.z * sz < 0) this.vel.z = 0;
              }
            }
          }
        }
      }
    }

    if (this.pos.y <= 0) {
      this.pos.y = 0;
      if (this.vel.y < 0) {
        if (!wasGrounded && prevVelY < -7) {
          if (this.titanPhase === 'fallingExit') {
            // Mid-air G exit impact: lower legs & feet explode/sever so Titan drops & crawls until regenerated!
            this.titanFallImpacted = true;
            this.titanFallImpactTimer = 0;
            this.titanCarcassPos.copy(this.pos);
            const severLegs: TitanPartKey[] = ['leftLowerLeg', 'leftFoot', 'rightLowerLeg', 'rightFoot'];
            for (const lk of severLegs) {
              this.titanParts[lk].hp = 0;
              this.titanParts[lk].state = 'regenerating';
              this.titanRegenTimers[lk] = 0;
            }
            if (this.titanType === 'armored') {
              this.armoredLegArmorBroken = true;
              this.armoredLegArmorRegen = 0;
            }
            this.audio.playRpgExplosion();
            this.audio.playTitanFootstep(1.9);
            this.camShake = Math.max(this.camShake, 1.55);
            _v1.set(this.pos.x, 0.5, this.pos.z);
            this.spawnShockwave(_v1, _worldUp, 4.5, 42.0, 0.88, '#c8b496');
            this.spawnTitanDebrisBurst(_v1, 24, 1.35);
            for (let k = 0; k < 22; k++) {
              this.spawnSprite(this.dustSprites, _v1, _worldUp, 26, 8 + Math.random() * 10, 4.4, 16.5, 1.9, 0.78);
              this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 16, 8 + Math.random() * 10, 3.6, 13.0, 2.2, 0.7);
            }
            this.pushHud();
          } else if (this.titanPhase === 'titan') {
            const wasPendingRoar = this.titanPendingLandRoar;
            const fallDrop = Math.max(0, this.titanPeakY - this.pos.y);
            this.titanFreeFalling = false;
            this.titanPeakY = 0;
            if (this.titanFallCrystalState === 'encased') {
              const p = this.titanFallCrystalProgress;
              this.titanPendingLandRoar = false;
              this.ensureSharedDiamondChunkMaterials();
              _v1.set(this.pos.x, 1.2, this.pos.z);

              if (p >= 0.99) {
                // Tier 4 — FULL CRYSTAL: absorbs 100% impact, Titan completely safe with player inside!
                this.titanFallCrystalState = 'cracking';
                this.titanFallCrystalTimer = 0;
                this.titanFallCrystalFxTimer = 0;
                this.vel.set(0, 0, 0);
                this.audio.playTitanFootstep(2.0);
                this.audio.playElectricCrackle(1.25);
                this.camShake = Math.max(this.camShake, 1.38);
                this.spawnShockwave(_v1, _worldUp, 5.0, 56.0, 0.82, '#e0f2fe');
                this.spawnShockwave(_v1, _worldUp, 3.0, 38.0, 0.64, '#38bdf8');
                for (let k = 0; k < 26; k++) {
                  _v2.set((Math.random() - 0.5) * 2, 0.35 + Math.random() * 0.8, (Math.random() - 0.5) * 2).normalize();
                  this.spawnDiamondShatterChunk(_v1, _v2, 1.75);
                }
                for (let k = 0; k < 24; k++) {
                  this.spawnSprite(this.dustSprites, _v1, _worldUp, 28, 10 + Math.random() * 12, 4.8, 18.0, 2.0, 0.78);
                  this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 20, 10 + Math.random() * 12, 4.4, 16.0, 2.4, 0.72);
                }
                for (let mi = 0; mi < this.mindlessTitans.length; mi++) {
                  const mt = this.mindlessTitans[mi];
                  if (mt.aiState === 'dying' || mt.aiState === 'dead') continue;
                  const ddx = mt.pos.x - this.pos.x;
                  const ddz = mt.pos.z - this.pos.z;
                  const d = Math.hypot(ddx, ddz);
                  if (d <= 42.0) {
                    const nx = d > 0.1 ? ddx / d : 1;
                    const nz = d > 0.1 ? ddz / d : 0;
                    mt.vel.x += nx * 28.0;
                    mt.vel.z += nz * 28.0;
                    mt.vel.y = Math.max(mt.vel.y, 16.0);
                    mt.isFalling = true;
                    mt.peakY = Math.max(mt.peakY, mt.pos.y);
                    mt.aiState = 'stunned';
                    mt.stunTimer = 3.2;
                  }
                }
              } else if (p >= 0.72) {
                // Tier 3 — MEDIUM CRYSTAL: loses lower legs/feet, player stays inside, ice slowly thaws!
                this.titanFallCrystalState = 'thawing';
                this.titanFallCrystalTimer = 0;
                this.titanFallCrystalFxTimer = 0;
                this.titanFallCrystalGroup.visible = false;
                this.vel.set(0, 0, 0);
                const lowerLegs: TitanPartKey[] = ['leftLowerLeg', 'leftFoot', 'rightLowerLeg', 'rightFoot'];
                for (const lk of lowerLegs) {
                  this.titanParts[lk].hp = 0;
                  this.titanParts[lk].state = 'regenerating';
                  this.titanRegenTimers[lk] = 0;
                }
                this.titanHp = Math.max(0, this.titanHp - 1600);
                this.audio.playTitanFootstep(1.9);
                this.audio.playElectricCrackle(1.0);
                this.camShake = Math.max(this.camShake, 1.45);
                this.spawnShockwave(_v1, _worldUp, 4.2, 46.0, 0.78, '#bae6fd');
                for (let k = 0; k < 18; k++) {
                  _v2.set((Math.random() - 0.5) * 2, 0.35 + Math.random() * 0.8, (Math.random() - 0.5) * 2).normalize();
                  this.spawnDiamondShatterChunk(_v1, _v2, 1.45);
                }
                this.spawnTitanDebrisBurst(_v1, 18, 1.25);
                for (let k = 0; k < 20; k++) {
                  this.spawnSprite(this.dustSprites, _v1, _worldUp, 26, 9 + Math.random() * 11, 4.6, 17.0, 2.0, 0.78);
                }
              } else if (p >= 0.45) {
                // Tier 2 — BODY ICE ONLY (no crystal): loses ENTIRE lower body (crawls!), player stays inside, ice slowly thaws!
                this.titanFallCrystalState = 'thawing';
                this.titanFallCrystalTimer = 0;
                this.titanFallCrystalFxTimer = 0;
                this.titanFallCrystalGroup.visible = false;
                this.vel.set(0, 0, 0);
                const allLegs: TitanPartKey[] = [
                  'leftUpperLeg',
                  'leftLowerLeg',
                  'leftFoot',
                  'rightUpperLeg',
                  'rightLowerLeg',
                  'rightFoot',
                ];
                for (const lk of allLegs) {
                  this.titanParts[lk].hp = 0;
                  this.titanParts[lk].state = 'regenerating';
                  this.titanRegenTimers[lk] = 0;
                }
                this.titanHp = Math.max(0, this.titanHp - 2800);
                this.audio.playRpgExplosion();
                this.audio.playTitanFootstep(2.0);
                this.camShake = Math.max(this.camShake, 1.65);
                this.spawnShockwave(_v1, _worldUp, 4.5, 48.0, 0.86, '#7dd3fc');
                for (let k = 0; k < 10; k++) {
                  _v2.set((Math.random() - 0.5) * 2, 0.35 + Math.random() * 0.8, (Math.random() - 0.5) * 2).normalize();
                  this.spawnDiamondShatterChunk(_v1, _v2, 1.25);
                }
                this.spawnTitanDebrisBurst(_v1, 28, 1.5);
                for (let k = 0; k < 24; k++) {
                  this.spawnSprite(this.dustSprites, _v1, _worldUp, 28, 10 + Math.random() * 12, 5.0, 19.0, 2.1, 0.8);
                  this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 20, 10 + Math.random() * 12, 4.6, 18.0, 2.6, 0.74);
                }
              } else {
                // Tier 1 — INCOMPLETE BODY ICE: Titan explodes completely & IMMEDIATELY ejects the human player!
                this.titanFallCrystalState = 'none';
                this.titanFallCrystalTimer = 0;
                this.titanFallCrystalProgress = 0;
                this.titanFallCrystalGroup.visible = false;
                this.carcassActive = true;
                this.carcassAge = 0;
                this.carcassPartStates = this.snapshotTitanCarcassParts();
                this.titanCarcassExploded = true;
                this.titanCarcassPos.copy(this.pos);
                this.titanCarcassYaw = this.playerYaw;
                this.titanPhase = 'human';
                this.titanPhaseTimer = 0;
                this.titan.root.visible = true;
                this.scout.root.visible = true;
                this.scoutPilotMode = 'none';
                this.shifterMarksOpacity = 1.0;
                const fwdX = -Math.sin(this.playerYaw);
                const fwdZ = -Math.cos(this.playerYaw);
                this.pos.set(this.pos.x + fwdX * 4.0, 10.5, this.pos.z + fwdZ * 4.0);
                this.vel.set(fwdX * 18.0, 26.0, fwdZ * 18.0);
                this.grounded = false;
                this.audio.playRpgExplosion();
                this.audio.playTitanFootstep(2.0);
                this.camShake = 2.0;
                this.spawnShockwave(_v1, _worldUp, 4.2, 58.0, 0.95, '#ffedd5');
                this.spawnTitanDebrisBurst(_v1, 44, 1.85);
                for (let k = 0; k < 28; k++) {
                  this.spawnSprite(this.dustSprites, _v1, _worldUp, 32, 10 + Math.random() * 12, 5.5, 22.0, 2.2, 0.82);
                  this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 24, 10 + Math.random() * 14, 5.2, 22.0, 3.0, 0.78);
                }
              }
              this.pushHud();
            } else {
              const landOutcome = resolveTitanLandingOutcome({
                titanType: this.titanType,
                armoredLegArmorBroken: this.armoredLegArmorBroken,
                titanHardened: this.titanHardened,
                wasPendingRoar,
                fallDrop,
                prevVelY,
              });
              if (landOutcome !== 'pendingRoar') {
                this.titanPendingLandRoar = false;
              }
              if (landOutcome === 'armoredBreakArmor') {
                // Armored Titan freefall (armor intact): shatters FULL lower-leg armor silently (no steam/smoke!) & survives standing!
                this.vel.set(0, 0, 0);
                this.armoredLegArmorBroken = true;
                this.armoredLegArmorRegen = 0;
                this.titanHp = Math.max(250, this.titanHp - 400);
                this.audio.playArmorShatter(1.65);
                this.audio.playTitanFootstep(2.0);
                this.camShake = Math.max(this.camShake, 1.45);
                _v1.set(this.pos.x, 0.5, this.pos.z);
                this.spawnShockwave(_v1, _worldUp, 4.5, 48.0, 0.85, '#e8dcc0');
                for (const sock of [this.titan.leftFootSocket, this.titan.rightFootSocket]) {
                  sock.getWorldPosition(_v2);
                  _v2.y += 6.0;
                  this.spawnArmorShardBurst(_v2, 22, 20.0);
                }
                for (let k = 0; k < 20; k++) {
                  this.spawnSprite(this.dustSprites, _v1, _worldUp, 26, 9 + Math.random() * 11, 4.6, 17.5, 1.9, 0.78);
                }
                this.setHardeningMsg('سقوط المدرّع: تحطم درع الساقين السفلي بالكامل وبدأ بالتشكّل بصمت!');
                this.pushHud();
              } else if (landOutcome === 'armoredExplodeLegs') {
                // Armored Titan freefall (leg armor ALREADY broken): explode lower legs, pause armor regen until legs return, & crawl!
                this.vel.set(0, 0, 0);
                this.armoredLegArmorBroken = true;
                this.armoredLegArmorRegen = 0;
                const severLegs: TitanPartKey[] = ['leftLowerLeg', 'leftFoot', 'rightLowerLeg', 'rightFoot'];
                for (const lk of severLegs) {
                  this.titanParts[lk].hp = 0;
                  this.titanParts[lk].state = 'regenerating';
                  this.titanRegenTimers[lk] = 0;
                }
                this.titanHp = Math.max(250, this.titanHp - 950);
                this.audio.playRpgExplosion();
                this.audio.playTitanFootstep(2.0);
                this.camShake = Math.max(this.camShake, 1.75);
                _v1.set(this.pos.x, 0.8, this.pos.z);
                this.spawnShockwave(_v1, _worldUp, 4.2, 46.0, 0.9, '#fecaca');
                this.spawnTitanDebrisBurst(_v1, 30, 1.55);
                for (let k = 0; k < 24; k++) {
                  this.spawnSprite(this.dustSprites, _v1, _worldUp, 28, 9 + Math.random() * 11, 5.0, 19.0, 2.1, 0.8);
                  this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 20, 9 + Math.random() * 12, 4.5, 19.0, 2.6, 0.76);
                }
                this.setHardeningMsg('انفجرت ساقا المدرّع — يزحف وتوقف نمو الدرع حتى تعود الساقان!');
                this.pushHud();
              } else if (landOutcome === 'femaleBreakFootIce') {
                // Female Titan with T ice/crystal hardening on legs/feet: ONLY the crystal breaks, stays transformed!
                this.vel.set(0, 0, 0);
                this.titanHardened = false;
                this.titanHardeningTimer = 0;
                this.ensureSharedDiamondChunkMaterials();
                this.audio.playCrystalShatter(1.45);
                this.audio.playTitanFootstep(1.8);
                this.camShake = Math.max(this.camShake, 1.25);
                _v1.set(this.pos.x, 0.6, this.pos.z);
                this.spawnShockwave(_v1, _worldUp, 4.0, 44.0, 0.78, '#bae6fd');
                for (const sock of [this.titan.leftFootSocket, this.titan.rightFootSocket]) {
                  sock.getWorldPosition(_v2);
                  for (let k = 0; k < 12; k++) {
                    _v3.set((Math.random() - 0.5) * 2, 0.35 + Math.random() * 0.8, (Math.random() - 0.5) * 2).normalize();
                    this.spawnDiamondShatterChunk(_v2, _v3, 1.35);
                  }
                }
                for (let k = 0; k < 16; k++) {
                  this.spawnSprite(this.dustSprites, _v1, _worldUp, 22, 8 + Math.random() * 10, 4.0, 15.0, 1.7, 0.72);
                }
                this.setHardeningMsg('تحطّم جليد القدمين فقط وبقيت العملاق الأنثى متحولة!');
                this.pushHud();
              } else if (landOutcome === 'explodeLegs') {
                // High freefall for Attack / Female Titan: explode ONLY lower legs/feet & crawl (NO roar/death/eject!)
                this.vel.set(0, 0, 0);
                const severLegs: TitanPartKey[] = ['leftLowerLeg', 'leftFoot', 'rightLowerLeg', 'rightFoot'];
                for (const lk of severLegs) {
                  this.titanParts[lk].hp = 0;
                  this.titanParts[lk].state = 'regenerating';
                  this.titanRegenTimers[lk] = 0;
                }
                this.titanHp = Math.max(250, this.titanHp - 900);
                this.audio.playRpgExplosion();
                this.audio.playTitanFootstep(2.0);
                this.camShake = Math.max(this.camShake, 1.7);
                _v1.set(this.pos.x, 0.8, this.pos.z);
                this.spawnShockwave(_v1, _worldUp, 4.0, 46.0, 0.88, '#fecaca');
                this.spawnTitanDebrisBurst(_v1, 30, 1.55);
                for (let k = 0; k < 24; k++) {
                  this.spawnSprite(this.dustSprites, _v1, _worldUp, 28, 9 + Math.random() * 11, 5.0, 19.0, 2.0, 0.78);
                  this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 20, 9 + Math.random() * 12, 4.4, 18.0, 2.6, 0.76);
                }
                this.setHardeningMsg('انفجرت الساقان — يزحف العملاق حتى يتجددا!');
                this.pushHud();
              } else if (landOutcome === 'pendingRoar') {
                // First soft/normal landing after a mid-air transformation: massive boom + roar on the ground!
                this.titanPendingLandRoar = false;
                this.vel.set(0, 0, 0);
                this.audio.playTitanFootstep(2.0);
                this.camShake = Math.max(this.camShake, 1.55);
                _v1.set(this.pos.x, 0.45, this.pos.z);
                this.spawnShockwave(_v1, _worldUp, 4.5, 44.0, 0.88, '#e8dac4');
                for (let k = 0; k < 24; k++) {
                  this.spawnSprite(this.dustSprites, _v1, _worldUp, 26, 9 + Math.random() * 11, 4.6, 18.0, 2.0, 0.78);
                }
                this.titanPhase = 'roaring';
                this.titanPhaseTimer = 0;
                this.roarFired = false;
                this.roarWaveTimer = 0;
                this.pushHud();
              } else {
                this.audio.playTitanFootstep(1.35);
                this.camShake = Math.max(this.camShake, 0.75);
                _v1.set(this.pos.x, 0.35, this.pos.z);
                this.spawnShockwave(_v1, _worldUp, 3.8, 24.0, 0.68, '#d6c5ad');
                for (let k = 0; k < 14; k++) {
                  this.spawnSprite(this.dustSprites, _v1, _worldUp, 18, 6 + Math.random() * 7, 3.2, 11.5, 1.4, 0.68);
                }
              }
            }
          } else {
            this.audio.playLand(Math.min(1, Math.abs(prevVelY) / 36));
            _v1.set(this.pos.x, 0.25, this.pos.z);
            this.spawnSprite(this.dustSprites, _v1, _worldUp, 4.5, 2.2, 0.7, 3.0, 0.44, 0.48);
          }
        }
        this.vel.y = 0;
      }
      this.grounded = true;
      this.jumpedUnhooked = false;
      this.spaceFreshInAir = false;
      if (this.titanPhase === 'titan') {
        this.titanPeakY = 0;
        this.titanFreeFalling = false;
      }
      // Trigger smooth slide only on genuine high-speed or Megadash sky landing (never normal sprint-jump!)
      if (
        !wasGrounded &&
        this.titanPhase !== 'titan' &&
        this.titanPhase !== 'fallingExit' &&
        this.titanPhase !== 'explodeExit' &&
        (Math.hypot(this.vel.x, this.vel.z) > 46 || this.megadashTimer > 0)
      ) {
        this.momentumSlideActive = true;
      }
    }

    // Soft open-world boundary (re-centers on the Mindless Arena when testing inside it!)
    if (this.mindlessArenaActive) {
      const ac = this.world.mindlessArenaCenter;
      const arenaMaxDist = 135;
      const dArena = Math.hypot(this.pos.x - ac.x, this.pos.z - ac.z);
      if (dArena > arenaMaxDist) {
        const ang = Math.atan2(this.pos.z - ac.z, this.pos.x - ac.x);
        this.pos.x = ac.x + Math.cos(ang) * arenaMaxDist;
        this.pos.z = ac.z + Math.sin(ang) * arenaMaxDist;
        this.vel.x *= 0.72;
        this.vel.z *= 0.72;
      }
    } else {
      const maxDist = 290;
      const dOrg = Math.hypot(this.pos.x, this.pos.z + 25);
      if (dOrg > maxDist) {
        const ang = Math.atan2(this.pos.z + 25, this.pos.x);
        this.pos.x = Math.cos(ang) * maxDist;
        this.pos.z = Math.sin(ang) * maxDist - 25;
        this.vel.x *= 0.72;
        this.vel.z *= 0.72;
      }
    }

    // ── Character Orientation: NEVER force player/Titan to turn toward camera when orbiting! ──
    const spearCharging = this.activeSpears.some((sp) => sp.state === 'charging');
    const inShifterLockedAnim =
      this.titanPhase === 'biting' ||
      this.titanPhase === 'charging' ||
      this.titanPhase === 'strike' ||
      this.titanPhase === 'forming' ||
      this.titanPhase === 'roaring' ||
      this.titanPhase === 'napePeek' ||
      this.titanPhase === 'fallingExit' ||
      this.titanPhase === 'explodeExit' ||
      this.titanPhase === 'kneeling' ||
      this.titanPhase === 'emerging' ||
      this.titanAttackAction === 'shovedOff' ||
      this.titanAttackAction === 'legCaught' ||
      this.titanAttackAction === 'highKick' ||
      this.titanAttackAction === 'bullRush' ||
      this.titanAttackAction === 'tackleMount' ||
      this.titanAttackAction === 'armoredCharge' ||
      this.titanAttackAction === 'armoredSlam' ||
      this.titanAttackAction === 'armoredArmSlamR' ||
      this.titanAttackAction === 'armoredArmSlamL';
    let targetYaw = this.playerYaw;
    if (this.role === 'human' && this.weaponMode === 'spears' && (spearCharging || this.spearAimTimer > 0)) {
      this.getCrosshairTarget(_v4);
      const tdx = _v4.x - this.pos.x;
      const tdz = _v4.z - this.pos.z;
      const thDist = Math.max(0.5, Math.hypot(tdx, tdz));
      targetYaw = Math.atan2(-tdx, -tdz);
      this.spearAimElev = THREE.MathUtils.damp(
        this.spearAimElev,
        Math.atan2(_v4.y - (this.pos.y + 2.1), thDist),
        22,
        dt
      );
    } else if (this.role === 'human' && anyHook && hasAnchor && opposeFactor < 0.65) {
      targetYaw = Math.atan2(-(anchorX - this.pos.x), -(anchorZ - this.pos.z));
    } else if (!inShifterLockedAnim && Math.hypot(this.vel.x, this.vel.z) > 1.8) {
      targetYaw = Math.atan2(-this.vel.x, -this.vel.z);
    }
    let yawDiff = targetYaw - this.playerYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    const turnRate = spearCharging ? 32 : this.titanPhase === 'titan' ? 9.5 : 16;
    this.playerYaw += yawDiff * (1 - Math.exp(-turnRate * dt));

    this.scout.root.position.copy(this.pos);
    this.scout.root.rotation.y =
      this.playerGrabSpinEscapeTimer > 0
        ? this.playerYaw + this.elapsed * 26.0
        : this.playerYaw;

    // ── Sword Reload & Attack Timers + Training Dummy Hit Detection ──
    if (this.reloadingBlades) {
      this.reloadTimer += dt;
      if (this.reloadTimer >= this.reloadDuration) {
        this.reloadingBlades = false;
        this.reloadTimer = 0;
        const freshDur = this.rollBladeDurability();
        this.bladeMaxDurability = freshDur;
        if (this.reloadLeftPending && this.canUseLeftWeapon()) this.leftBladeDurability = freshDur;
        if (this.reloadRightPending && this.canUseRightWeapon()) this.rightBladeDurability = freshDur;
        this.reloadLeftPending = false;
        this.reloadRightPending = false;
      }
    }

    const activeLeftDur = this.canUseLeftWeapon() ? this.leftBladeDurability : 0;
    const activeRightDur = this.canUseRightWeapon() ? this.rightBladeDurability : 0;

    if (this.attackType !== 'none' && !this.dead && !this.lowerTorsoFatalCrawl) {
      this.attackTimer += dt;
      this.attackHitCooldown -= dt;
      const isAerialAttack =
        this.attackType === 'airHorizLR' ||
        this.attackType === 'airHorizRL' ||
        this.attackType === 'airVert' ||
        this.attackType === 'slideSpinLR' ||
        this.attackType === 'slideSpinRL';
      const canHit = isAerialAttack ? this.attackHitCooldown <= 0 : !this.attackHasHitOnce && this.attackTimer >= 0.08;

      if (canHit && (activeLeftDur > 0 || activeRightDur > 0)) {
        const dxD = this.world.dummyPos.x - this.pos.x;
        const dyD = this.world.dummyPos.y + 1.6 - (this.pos.y + 1.4);
        const dzD = this.world.dummyPos.z - this.pos.z;
        const distD = Math.hypot(dxD, dyD, dzD);
        const hitRange = isAerialAttack ? 6.8 : this.attackType === 'ground3' ? 7.0 : 6.2;

        let inArc = true;
        if (this.attackType === 'ground1' || this.attackType === 'ground2') {
          const fwdX = -Math.sin(this.playerYaw);
          const fwdZ = -Math.cos(this.playerYaw);
          const hLen = Math.max(0.01, Math.hypot(dxD, dzD));
          const dotF = (dxD * fwdX + dzD * fwdZ) / hLen;
          inArc = dotF > -0.25;
        }

        if (distD <= hitRange && inArc) {
          this.attackHasHitOnce = true;
          this.attackHitCooldown = 0.34;
          this.dummyHits += 1;
          this.dummyHitFlash = 1.0;

          // Spring recoil impulse away from Scout
          const nx = distD > 0.01 ? dxD / distD : 0;
          const nz = distD > 0.01 ? dzD / distD : -1;
          this.dummyVelX += nz * (isAerialAttack ? 6.2 : 5.0);
          this.dummyVelZ -= nx * (isAerialAttack ? 6.2 : 5.0);

          _v1.set(this.world.dummyPos.x, 1.7, this.world.dummyPos.z);
          for (let i = 0; i < 8; i++) {
            this.spawnSprite(this.sparkSprites, _v1, _worldUp, 10, 6 + Math.random() * 6, 0.52, 0.08, 0.25, 0.95);
          }
          for (let i = 0; i < 4; i++) {
            this.spawnSprite(this.dustSprites, _v1, _worldUp, 5, 3, 0.45, 2.0, 0.38, 0.5);
          }

          // Damage intact/allowed blade(s) ONLY on dummy hit!
          if (activeLeftDur > 0) this.leftBladeDurability = Math.max(0, this.leftBladeDurability - 1);
          if (activeRightDur > 0) this.rightBladeDurability = Math.max(0, this.rightBladeDurability - 1);
          const remainingAny =
            (this.canUseLeftWeapon() ? this.leftBladeDurability : 0) > 0 ||
            (this.canUseRightWeapon() ? this.rightBladeDurability : 0) > 0;
          if (!remainingAny) {
            this.audio.playBladeBreak();
            // Dramatic shattering steel shard sparks!
            for (let i = 0; i < 16; i++) {
              this.spawnSprite(this.sparkSprites, _v1, _worldUp, 15, 9 + Math.random() * 8, 0.65, 0.1, 0.35, 1.0);
            }
            this.attackType = 'none';
            this.attackTimer = 0;
          } else {
            this.audio.playDummyHit();
          }
        }

        // Sword attacks vs Mindless Titans: hit Nape for instant kill, Face/Eyes to BLIND (10s), OR sever arms/legs (never torso!)
        if (this.mindlessTitans.length > 0 && (this.leftBladeDurability > 0 || this.rightBladeDurability > 0)) {
          _v2.set(this.pos.x, this.pos.y + 1.4, this.pos.z);
          for (let mi = 0; mi < this.mindlessTitans.length; mi++) {
            const mt = this.mindlessTitans[mi];
            if (mt.aiState === 'dying' || mt.aiState === 'dead') continue;
            // Fast bounding distance gate before calling updateMatrixWorld(true)!
            const sdx = mt.pos.x - _v2.x;
            const sdz = mt.pos.z - _v2.z;
            const sRad = 13.5 * mt.scale + 7.5;
            if (sdx * sdx + sdz * sdz > sRad * sRad) continue;
            mt.root.updateMatrixWorld(true);
            mt.napeSocket.getWorldPosition(_v3);
            const napeDist = _v2.distanceTo(_v3);
            if (napeDist <= 5.2 + mt.scale * 2.4) {
              this.attackHasHitOnce = true;
              this.attackHitCooldown = 0.34;
              this.killMindlessTitan(mt, false);
              if (activeLeftDur > 0) this.leftBladeDurability = Math.max(0, this.leftBladeDurability - 1);
              if (activeRightDur > 0) this.rightBladeDurability = Math.max(0, this.rightBladeDurability - 1);
              break;
            }
            // Check Face/Eyes slash to BLIND the Titan for 10 seconds!
            mt.faceSocket.getWorldPosition(_v3);
            const faceDist = _v2.distanceTo(_v3);
            if (faceDist <= 4.8 + mt.scale * 2.2) {
              this.attackHasHitOnce = true;
              this.attackHitCooldown = 0.34;
              this.blindMindlessTitan(mt);
              if (activeLeftDur > 0) this.leftBladeDurability = Math.max(0, this.leftBladeDurability - 1);
              if (activeRightDur > 0) this.rightBladeDurability = Math.max(0, this.rightBladeDurability - 1);
              break;
            }
            // Check severable arm & leg parts ONLY (upper/lower torso CANNOT be severed!)
            let bestPart: MindlessPartKey | null = null;
            let bestDist = Infinity;
            for (const pk of ALL_MINDLESS_PARTS) {
              if (mt.parts[pk].state !== 'ok') continue;
              mt.partSockets[pk].getWorldPosition(_v4);
              const pd = _v2.distanceTo(_v4);
              const reach = 4.4 + mt.scale * 2.2;
              if (pd <= reach && pd < bestDist) {
                bestDist = pd;
                bestPart = pk;
              }
            }
            if (bestPart) {
              this.attackHasHitOnce = true;
              this.attackHitCooldown = 0.34;
              this.severMindlessPart(mt, bestPart);
              if (activeLeftDur > 0) this.leftBladeDurability = Math.max(0, this.leftBladeDurability - 1);
              if (activeRightDur > 0) this.rightBladeDurability = Math.max(0, this.rightBladeDurability - 1);
              break;
            }
          }
        }

        // Sword attacks vs Armored Sparring Titan:
        // Intact armor completely BLOCKS blades (0 damage + metallic ricochet clang & sparks)!
        if (
          this.sparringActive &&
          this.sparringMode === 'armored' &&
          this.sparringState !== 'dead' &&
          !this.attackHasHitOnce &&
          (activeLeftDur > 0 || activeRightDur > 0)
        ) {
          _v2.set(this.pos.x, this.pos.y + 1.4, this.pos.z);
          this.sparringArmoredTitan.root.updateMatrixWorld(true);
          this.sparringArmoredTitan.napeSocket.getWorldPosition(_v3);
          this.sparringArmoredTitan.headSocket.getWorldPosition(_v4);
          const dNape = _v2.distanceTo(_v3);
          const dHead = _v2.distanceTo(_v4);
          const dBody = Math.hypot(this.sparringPos.x - _v2.x, this.sparringPos.z - _v2.z);
          if (dNape <= 8.5 || dHead <= 8.5 || (dBody <= 10.5 && _v2.y <= 34.0)) {
            this.attackHasHitOnce = true;
            this.attackHitCooldown = 0.36;
            if (!this.sparringArmorBroken) {
              this.audio.playArmorDeflect();
              for (let si = 0; si < 18; si++) {
                this.spawnSprite(this.sparkSprites, _v2, _worldUp, 18, 12 + Math.random() * 12, 0.72, 0.1, 0.34, 1.0);
              }
              this.setHardeningMsg('درع المدرّع يصد السيف تماماً! استخدم رمح الرعد لكسر الدرع أولاً!');
            } else if (dHead <= 8.5) {
              this.sparringFaceDamaged = true;
              this.sparringState = 'iceBroken';
              this.sparringTimer = 0;
              this.spawnBloodDrop(_v4, 10, 2.8);
              this.audio.playDummyHit();
              this.setHardeningMsg('تم إعماء العملاق المدرّع بعد كسر الدرع!');
            } else if (dNape <= 9.0) {
              this.sparringState = 'dead';
              this.sparringTimer = 0;
              this.spawnBloodDrop(_v3, 14, 3.8);
              this.audio.playDummyHit();
              this.setHardeningMsg('ضربة قاتلة على مؤخرة عنق المدرّع!');
            }
          }
        }

        // Sword attacks vs Armored Grabber Titan (after blowing off face armor with a Thunder Spear!)
        if (
          !this.playerGrabbed &&
          this.grabberIsArmored &&
          this.grabberArmoredTitan.root.visible &&
          !this.grabberDecompActive &&
          !this.attackHasHitOnce &&
          (activeLeftDur > 0 || activeRightDur > 0)
        ) {
          _v2.set(this.pos.x, this.pos.y + 1.4, this.pos.z);
          this.grabberArmoredTitan.root.updateMatrixWorld(true);
          this.grabberArmoredTitan.napeSocket.getWorldPosition(_v3);
          this.grabberArmoredTitan.headSocket.getWorldPosition(_v4);
          const dNape = _v2.distanceTo(_v3);
          const dFace = _v2.distanceTo(_v4);
          const dBody = Math.hypot(this.grabberTitanPos.x - _v2.x, this.grabberTitanPos.z - _v2.z);
          if (dFace <= 9.0) {
            this.attackHasHitOnce = true;
            this.attackHitCooldown = 0.36;
            if (!this.grabberFaceArmorBroken) {
              this.audio.playArmorDeflect();
              for (let si = 0; si < 18; si++) {
                this.spawnSprite(this.sparkSprites, _v4, _worldUp, 18, 12 + Math.random() * 12, 0.72, 0.1, 0.34, 1.0);
              }
              this.setHardeningMsg('درع وجه المدرّع صلب! أطلق رمح الرعد أولاً!');
            } else {
              this.grabberFaceDamaged = true;
              this.grabberFaceRecoveryTimer = this.TITAN_EYE_HEAL_DURATION;
              this.grabberFaceBloodTimer = 0;
              this.spawnBloodDrop(_v4, 10, 3.0);
              this.audio.playDummyHit();
              this.setHardeningMsg('تم إعماء العملاق المدرّع بضربة سيف في وجهه المكشوف!');
            }
          } else if (dNape <= 9.0) {
            this.attackHasHitOnce = true;
            this.attackHitCooldown = 0.36;
            if (!this.grabberNapeArmorBroken) {
              this.audio.playArmorDeflect();
              for (let si = 0; si < 18; si++) {
                this.spawnSprite(this.sparkSprites, _v3, _worldUp, 18, 12 + Math.random() * 12, 0.72, 0.1, 0.34, 1.0);
              }
              this.setHardeningMsg('درع العنق يصد السيف! فجّره برمح الرعد أولاً!');
            } else {
              this.grabberDecompActive = true;
              this.grabberDecompAge = 0;
              this.spawnBloodDrop(_v3, 14, 3.6);
              this.audio.playDummyHit();
              this.setHardeningMsg('تم القضاء على العملاق المدرّع!');
            }
          } else if (dBody <= 10.5 && _v2.y <= 34.0) {
            this.attackHasHitOnce = true;
            this.attackHitCooldown = 0.36;
            this.audio.playArmorDeflect();
            for (let si = 0; si < 14; si++) {
              this.spawnSprite(this.sparkSprites, _v2, _worldUp, 16, 10 + Math.random() * 10, 0.65, 0.1, 0.3, 1.0);
            }
            this.setHardeningMsg('درع المدرّع لا يتأثر بالسيوف!');
          }
        }
      }

      if (this.attackTimer >= this.attackDuration) {
        this.attackType = 'none';
        this.attackTimer = 0;
      }
    } else if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.groundComboStep = 0;
    }

    // Spring-damper physics on the Training Dummy
    this.dummyVelX += (-58 * this.dummyTiltX - 7.5 * this.dummyVelX) * dt;
    this.dummyVelZ += (-58 * this.dummyTiltZ - 7.5 * this.dummyVelZ) * dt;
    this.dummyTiltX += this.dummyVelX * dt;
    this.dummyTiltZ += this.dummyVelZ * dt;
    this.world.dummyPivot.rotation.x = THREE.MathUtils.clamp(this.dummyTiltX, -0.75, 0.75);
    this.world.dummyPivot.rotation.z = THREE.MathUtils.clamp(this.dummyTiltZ, -0.75, 0.75);
    if (this.dummyHitFlash > 0) this.dummyHitFlash = Math.max(0, this.dummyHitFlash - dt * 4.5);

    // Resupply Station zone check (auto-refills spare bags & spears ONLY — NEVER heals/restores limbs!)
    if (this.resupplyCooldown > 0) this.resupplyCooldown -= dt;
    const dSupply = Math.hypot(
      this.pos.x - this.world.resupplyPos.x,
      this.pos.z - this.world.resupplyPos.z
    );
    this.nearResupply =
      this.role === 'human' &&
      !this.dead &&
      !this.playerGrabbed &&
      dSupply <= this.world.resupplyRadius &&
      this.pos.y <= 4.5;
    if (
      this.nearResupply &&
      this.resupplyCooldown <= 0 &&
      (this.leftBagBlades < 6 ||
        this.rightBagBlades < 6 ||
        (this.canUseLeftWeapon() && this.leftBladeDurability < this.bladeMaxDurability) ||
        (this.canUseRightWeapon() && this.rightBladeDurability < this.bladeMaxDurability) ||
        this.leftSpears < 4 ||
        this.rightSpears < 4)
    ) {
      this.leftBagBlades = 6;
      this.rightBagBlades = 6;
      this.leftSpears = 4;
      this.rightSpears = 4;
      const freshDur = this.rollBladeDurability();
      this.bladeMaxDurability = freshDur;
      if (this.canUseLeftWeapon()) this.leftBladeDurability = freshDur;
      if (this.canUseRightWeapon()) this.rightBladeDurability = freshDur;
      this.reloadingBlades = false;
      this.resupplyCooldown = 1.2;
      this.audio.playResupply();
      _v1.set(this.world.resupplyPos.x, 1.8, this.world.resupplyPos.z);
      for (let i = 0; i < 10; i++) {
        this.spawnSprite(this.sparkSprites, _v1, _worldUp, 8, 5, 0.5, 0.08, 0.34, 0.9);
      }
    }

    // Separate Medical / Bandage Station proximity check (Human mode only)
    const dMed = Math.hypot(
      this.pos.x - this.world.medStationPos.x,
      this.pos.z - this.world.medStationPos.z
    );
    this.nearMedStation =
      this.role === 'human' &&
      !this.dead &&
      !this.playerGrabbed &&
      dMed <= this.world.medStationRadius &&
      this.pos.y <= 4.5;

    // Separate Clothing / Uniform Station proximity check (restores torn clothes!)
    const dWard = Math.hypot(
      this.pos.x - this.world.wardrobePos.x,
      this.pos.z - this.world.wardrobePos.z
    );
    const inWardrobe =
      !this.dead &&
      !this.playerGrabbed &&
      this.titanPhase !== 'titan' &&
      this.titanPhase !== 'forming' &&
      this.titanPhase !== 'roaring' &&
      this.titanPhase !== 'napePeek' &&
      this.titanPhase !== 'fallingExit' &&
      this.titanPhase !== 'explodeExit' &&
      this.titanPhase !== 'kneeling' &&
      this.titanPhase !== 'emerging' &&
      dWard <= this.world.wardrobeRadius &&
      this.pos.y <= 4.5;
    this.nearClothingStation = inWardrobe;
    const anyTornClothing =
      this.clothesTorn ||
      Boolean(
        this.tornParts.leftArm ||
          this.tornParts.rightArm ||
          this.tornParts.leftLeg ||
          this.tornParts.rightLeg ||
          this.tornParts.lowerTorso
      );
    if (inWardrobe && anyTornClothing) {
      this.clothesTorn = false;
      this.tornParts = {};
      this.audio.playClothingChange();
      _v1.set(this.pos.x, this.pos.y + 1.4, this.pos.z);
      for (let i = 0; i < 12; i++) {
        this.spawnSprite(this.sparkSprites, _v1, _worldUp, 6, 3.5 + Math.random() * 4, 0.42, 0.06, 0.35, 0.85);
      }
      this.pushHud();
    }

    this.updateSpears(dt);
    this.updateBloodAndDebris(dt);
    this.updateTitanSystem(dt);
    this.updateMindlessTitans(dt);

    const attackProgress =
      this.attackType !== 'none' ? Math.min(1, this.attackTimer / Math.max(0.01, this.attackDuration)) : 0;
    const reloadProgress = this.reloadingBlades
      ? Math.min(1, this.reloadTimer / this.reloadDuration)
      : 0;
    const ejectAnim = this.ejectAnimTimer > 0 ? Math.min(1, this.ejectAnimTimer / 0.3) : 0;
    const leftBladeSegments = this.getLeftBladeSegments();
    const rightBladeSegments = this.getRightBladeSegments();
    const bladeSegments = Math.max(leftBladeSegments, rightBladeSegments);
    const canLeftWep = this.canUseLeftWeapon();
    const canRightWep = this.canUseRightWeapon();

    const biteProgress =
      this.titanPhase === 'biting'
        ? Math.min(1, this.titanPhaseTimer / 0.9)
        : this.titanPhase === 'charging'
          ? 1.0
          : 0;
    const regenProgressObj: {
      leftArm?: number;
      rightArm?: number;
      leftLeg?: number;
      rightLeg?: number;
      lowerTorso?: number;
    } = {};
    if (this.bodyParts.leftArm.state === 'regenerating') {
      regenProgressObj.leftArm = THREE.MathUtils.clamp(
        (this.regenTimers.leftArm ?? 0) / this.SHIFTER_REGEN_DURATION,
        0,
        1
      );
    }
    if (this.bodyParts.rightArm.state === 'regenerating') {
      regenProgressObj.rightArm = THREE.MathUtils.clamp(
        (this.regenTimers.rightArm ?? 0) / this.SHIFTER_REGEN_DURATION,
        0,
        1
      );
    }
    if (this.bodyParts.leftLeg.state === 'regenerating') {
      regenProgressObj.leftLeg = THREE.MathUtils.clamp(
        (this.regenTimers.leftLeg ?? 0) / this.SHIFTER_REGEN_DURATION,
        0,
        1
      );
    }
    if (this.bodyParts.rightLeg.state === 'regenerating') {
      regenProgressObj.rightLeg = THREE.MathUtils.clamp(
        (this.regenTimers.rightLeg ?? 0) / this.SHIFTER_REGEN_DURATION,
        0,
        1
      );
    }
    if (this.bodyParts.lowerTorso.state === 'regenerating') {
      regenProgressObj.lowerTorso = THREE.MathUtils.clamp(
        (this.regenTimers.lowerTorso ?? 0) / this.SHIFTER_REGEN_DURATION,
        0,
        1
      );
    }

    this.scout.updatePose({
      dt,
      time: this.elapsed,
      speed: this.vel.length(),
      grounded: this.grounded,
      sliding: this.sliding,
      leftHooked: leftLatched,
      rightHooked: rightLatched,
      boosting: anyHook && spaceHeld,
      megadashing: this.megadashTimer > 0,
      dodgeTilt: this.dodgeTilt,
      strafeInput: strafeIn,
      forwardInput: vertIn,
      verticalVel: this.vel.y,
      camPitch: this.camPitch,
      freeFall: freeFalling,
      freeFallDive,
      airBoosting,
      weaponMode: this.weaponMode,
      attackType: this.attackType,
      attackProgress,
      reloading: this.reloadingBlades,
      reloadProgress,
      ejectAnim,
      bladeSegments,
      leftBladeSegments,
      rightBladeSegments,
      leftBagBlades: this.leftBagBlades,
      rightBagBlades: this.rightBagBlades,
      leftSpears: this.leftSpears,
      rightSpears: this.rightSpears,
      spearAimTimer: this.spearAimTimer,
      spearAimSide: this.spearAimSide,
      spearAimElev: this.spearAimElev,
      spearCharging,
      spearRecoil: this.spearRecoil,
      headState: this.bodyParts.head.state,
      upperTorsoState: this.bodyParts.upperTorso.state,
      lowerTorsoState: this.bodyParts.lowerTorso.state,
      leftArmState: this.bodyParts.leftArm.state,
      rightArmState: this.bodyParts.rightArm.state,
      leftLegState: this.bodyParts.leftLeg.state,
      rightLegState: this.bodyParts.rightLeg.state,
      canLeftWeapon: canLeftWep,
      canRightWeapon: canRightWep,
      hopping: this.isHopping(),
      crawling: this.isCrawling(),
      lowerTorsoFatalCrawl: this.lowerTorsoFatalCrawl,
      dead: this.dead,
      deathFallProgress: this.deathFallProgress,
      legsToppleAngle: this.legsToppleAngle,
      legsToppleDirX: this.legsToppleDirX,
      legsToppleDirZ: this.legsToppleDirZ,
      showGear: this.role === 'human',
      clothesTorn: this.clothesTorn,
      tornParts: this.tornParts,
      shifterMarksOpacity: this.shifterMarksOpacity,
      shifterMarksStyle: this.titanType,
      biteProgress,
      regenProgress: regenProgressObj,
      pilotMode: this.scoutPilotMode,
      pilotPull: this.scoutPilotPull,
      hideHead: this.camViewMode === 'first' && !this.isInTitanForm(),
    });
    if (this.scout.animJoints && (!this.isInTitanForm() || this.scoutPilotMode !== 'none')) {
      const isPilotInside = this.scoutPilotMode === 'inside';
      const isPilotPeek = this.scoutPilotMode === 'peek';
      const isPilotEmerge = this.scoutPilotMode === 'emerge' || this.scoutPilotMode === 'emergeLegs';
      const hJoints = this.scout.animJoints as Record<string, THREE.Object3D | undefined>;
      if (!isPilotInside) {
        const humanHorizSpd = Math.hypot(this.vel.x, this.vel.z);
        const shiftHeldRun = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
        const humanSprinting = this.wasHumanRunning
          ? (shiftHeldRun && humanHorizSpd > 7.5) || humanHorizSpd > 13.5
          : (shiftHeldRun && humanHorizSpd > 10.8) || humanHorizSpd > 14.0;
        this.wasHumanRunning = this.grounded && !this.sliding && humanSprinting;
        const hAction = isPilotPeek
          ? 'pilotPeek'
          : isPilotEmerge
            ? 'pilotEmerge'
            : this.dead
              ? 'death'
              : this.lowerTorsoFatalCrawl
                ? 'crawl_fatal'
                : this.isCrawling()
                  ? 'crawl'
                  : this.attackType !== 'none'
                    ? this.attackType
                    : biteProgress > 0.01
                      ? 'bite'
                      : this.reloadingBlades
                        ? 'reload'
                        : ejectAnim > 0.01
                          ? 'ejectBlade'
                          : this.spearRecoil > 0.05
                            ? 'spearFire'
                            : this.spearAimTimer > 0.01
                              ? 'spearAim'
                              : freeFalling && freeFallDive > 0.5
                                ? 'freefall_dive'
                                : freeFalling
                                  ? 'freefall'
                                  : this.sliding
                                    ? 'slide'
                                    : this.megadashTimer > 0
                                      ? 'megadash'
                                      : anyHook
                                        ? 'odmFly'
                                        : !this.grounded
                                          ? 'jump'
                                          : this.isHopping()
                                            ? 'hop'
                                            : humanHorizSpd > 0.55
                                              ? humanSprinting
                                                ? 'run'
                                                : 'walk'
                                              : 'idle';
        const hClip = getCustomAnimationOverride('human', hAction);
        if (hClip) {
          const emergeProg =
            this.scoutPilotMode === 'emerge'
              ? this.scoutPilotPull * 0.5
              : 0.5 + this.scoutPilotPull * 0.5;
          const jumpProg = THREE.MathUtils.clamp((17.5 - this.vel.y) / 35.0, 0, 1);
          const isExplicit =
            isPilotEmerge ||
            hAction === 'jump' ||
            this.attackType !== 'none' ||
            biteProgress > 0.01 ||
            this.reloadingBlades ||
            ejectAnim > 0.01 ||
            this.spearRecoil > 0.05 ||
            this.dead;
          const explicitTime = isPilotEmerge
            ? THREE.MathUtils.clamp(emergeProg, 0, 1) * hClip.duration
            : hAction === 'jump'
              ? jumpProg * hClip.duration
              : this.attackType !== 'none'
                ? attackProgress * hClip.duration
                : biteProgress > 0.01
                  ? biteProgress * hClip.duration
                  : this.reloadingBlades
                    ? reloadProgress * hClip.duration
                    : ejectAnim > 0.01
                      ? ejectAnim * hClip.duration
                      : this.spearRecoil > 0.05
                        ? THREE.MathUtils.clamp(1 - this.spearRecoil, 0, 1) * hClip.duration
                        : this.dead
                          ? this.deathFallProgress * hClip.duration
                          : undefined;
          const isFastCombat = this.attackType !== 'none' || hAction === 'jump' || this.sliding || this.megadashTimer > 0;
          applyClipPoseToRigSmooth(hClip, dt, 'human', hJoints, {
            explicitTime: isExplicit ? explicitTime : undefined,
            fadeDuration: isFastCombat ? 0.1 : 0.24,
          });
        }
      }
    }

    this.updateCamera(dt);

    this.scout.root.updateMatrixWorld(true);
    this.updateHookVisual(this.leftHook, this.scout.leftHookSocket, dt);
    this.updateHookVisual(this.rightHook, this.scout.rightHookSocket, dt);

    // Non-camera-facing 3D light-blue slash ribbons spanning base -> CURRENT unbroken tip!
    // Automatically shrinks shorter whenever blade segments snap off or arm is lost!
    const emitLeftBlade =
      canLeftWep &&
      this.leftBladeDurability > 0 &&
      (this.attackType === 'ground2' ||
        this.attackType === 'ground3' ||
        this.attackType === 'airHorizLR' ||
        this.attackType === 'airHorizRL' ||
        this.attackType === 'airVert' ||
        this.attackType === 'slideSpinLR' ||
        this.attackType === 'slideSpinRL');
    const emitRightBlade =
      canRightWep &&
      this.rightBladeDurability > 0 &&
      (this.attackType === 'ground1' ||
        this.attackType === 'ground3' ||
        this.attackType === 'airHorizLR' ||
        this.attackType === 'airHorizRL' ||
        this.attackType === 'airVert' ||
        this.attackType === 'slideSpinLR' ||
        this.attackType === 'slideSpinRL');
    this.scout.leftBladeBaseSocket.getWorldPosition(_v3);
    this.scout.leftBladeTipSocket.getWorldPosition(_v4);
    this.leftBladeTrail.update(dt, emitLeftBlade, _v3, _v4);
    this.scout.rightBladeBaseSocket.getWorldPosition(_v3);
    this.scout.rightBladeTipSocket.getWorldPosition(_v4);
    this.rightBladeTrail.update(dt, emitRightBlade, _v3, _v4);

    // ── STRICT 3-Nozzle Trails & Smoke (immediately cut off the instant feet touch ground!) ──
    const onGroundNow = this.grounded || this.pos.y <= 0.12;
    const emitCenter = fireCenter && (this.megadashTimer > 0 || !onGroundNow);
    const emitLeftDrum = fireLeftDrum && (this.dodgeTimer > 0 || !onGroundNow);
    const emitRightDrum = fireRightDrum && (this.dodgeTimer > 0 || !onGroundNow);

    this.scout.centerExhaustSocket.getWorldPosition(_v1);
    this.centerTrail.update(dt, emitCenter, _v1, this.camera.position);

    this.scout.leftNozzleSocket.getWorldPosition(_v2);
    this.leftDrumTrail.update(dt, emitLeftDrum, _v2, this.camera.position);

    this.scout.rightNozzleSocket.getWorldPosition(_v3);
    this.rightDrumTrail.update(dt, emitRightDrum, _v3, this.camera.position);

    // Boot ribbons when hook-sliding (paused during lifted-legs slideSpin!)
    const isSlideSpinning =
      this.attackType === 'slideSpinLR' || this.attackType === 'slideSpinRL';
    this.scout.leftFootSocket.getWorldPosition(_v4);
    this.leftSlideTrail.update(dt, this.sliding && !isSlideSpinning, _v4, this.camera.position);
    this.scout.rightFootSocket.getWorldPosition(_v4);
    this.rightSlideTrail.update(dt, this.sliding && !isSlideSpinning, _v4, this.camera.position);

    // Thin delicate FreeFall wind trails on both hands & both feet
    // Brighter when diving head-first (0.42), much fainter when spread-eagle braking (0.12)!
    const showFreeFallTrails = freeFalling && !airBoosting && this.attackType === 'none';
    const ffOpacity = showFreeFallTrails ? THREE.MathUtils.lerp(0.12, 0.42, freeFallDive) : 0;
    this.ffLeftHandTrail.setOpacity(ffOpacity);
    this.ffRightHandTrail.setOpacity(ffOpacity);
    this.ffLeftFootTrail.setOpacity(ffOpacity);
    this.ffRightFootTrail.setOpacity(ffOpacity);

    this.scout.leftHandSocket.getWorldPosition(_v4);
    this.ffLeftHandTrail.update(dt, showFreeFallTrails, _v4, this.camera.position);
    this.scout.rightHandSocket.getWorldPosition(_v4);
    this.ffRightHandTrail.update(dt, showFreeFallTrails, _v4, this.camera.position);
    this.scout.leftFootSocket.getWorldPosition(_v4);
    this.ffLeftFootTrail.update(dt, showFreeFallTrails, _v4, this.camera.position);
    this.scout.rightFootSocket.getWorldPosition(_v4);
    this.ffRightFootTrail.update(dt, showFreeFallTrails, _v4, this.camera.position);

    if (emitCenter || emitLeftDrum || emitRightDrum) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        const isMega = this.megadashTimer > 0;
        this.smokeTimer = isMega ? 0.014 : 0.022;
        _v4.set(Math.sin(this.playerYaw), 0.1, Math.cos(this.playerYaw)).normalize();
        if (emitCenter) {
          // Hot dense core puff
          this.spawnSprite(
            this.smokeSprites,
            _v1,
            _v4,
            isMega ? 5.8 : 4.0,
            isMega ? 10.5 : 7.0,
            0.55 + Math.random() * 0.2,
            isMega ? 3.8 : 2.9,
            isMega ? 0.62 : 0.52,
            isMega ? 0.82 : 0.72
          );
          // Wider billowing outer cloud puff
          this.spawnSprite(
            this.smokeSprites,
            _v1,
            _v4,
            isMega ? 9.5 : 6.4,
            isMega ? 6.5 : 4.0,
            0.95 + Math.random() * 0.35,
            isMega ? 5.8 : 4.6,
            isMega ? 0.92 : 0.78,
            isMega ? 0.56 : 0.46
          );
        }
        if (emitLeftDrum) {
          _v4.set(-0.65, -0.65, 0.25).normalize();
          this.spawnSprite(
            this.smokeSprites,
            _v2,
            _v4,
            4.2,
            5.5,
            0.55 + Math.random() * 0.2,
            3.2,
            0.62,
            0.66
          );
        }
        if (emitRightDrum) {
          _v4.set(0.65, -0.65, 0.25).normalize();
          this.spawnSprite(
            this.smokeSprites,
            _v3,
            _v4,
            4.2,
            5.5,
            0.55 + Math.random() * 0.2,
            3.2,
            0.62,
            0.66
          );
        }
      }
    }

    if (this.sliding) {
      this.slideFxTimer -= dt;
      if (this.slideFxTimer <= 0) {
        this.slideFxTimer = 0.036;
        _v1.set(this.pos.x, 0.22, this.pos.z);
        _v3.set(-this.vel.x, 3.8, -this.vel.z).normalize();
        this.spawnSprite(this.dustSprites, _v1, _v3, 4.2, 2.8, 0.65, 2.9, 0.52, 0.58);
        this.spawnSprite(this.sparkSprites, _v1, _worldUp, 6.2, 4.5, 0.42, 0.06, 0.22, 0.92);
      }
    }

    // Subtle grounded running footsteps (Human only — Titan footsteps trigger from rig cycle!)
    if (
      this.titanPhase !== 'titan' &&
      this.titanPhase !== 'napePeek' &&
      this.titanPhase !== 'fallingExit' &&
      this.titanPhase !== 'explodeExit' &&
      this.grounded &&
      !this.sliding &&
      horizSpeed > 3.5
    ) {
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        const stepInterval = THREE.MathUtils.clamp(0.46 - horizSpeed * 0.0085, 0.2, 0.42);
        this.footstepTimer = stepInterval;
        this.audio.playFootstep(Math.min(1, horizSpeed / 28));
      }
    } else {
      this.footstepTimer = 0.08;
    }

    this.lightning.update(dt, this.camera.position);

    this.updateSprites(this.smokeSprites, dt, 2.3, -2.6, true);
    this.updateSprites(this.titanSteamSprites, dt, 0.72, -6.2, true);
    this.updateSprites(this.dustSprites, dt, 3.0, -0.8, true);
    this.updateSprites(this.sparkSprites, dt, 1.5, 22, false);
    this.updateSprites(this.blueSparkSprites, dt, 2.2, 12, false);
    this.updateSprites(this.blackSmokeSprites, dt, 1.55, -3.8, true, 'smoke');
    this.updateSprites(this.fireSprites, dt, 2.4, -5.2, true, 'fire');
    this.updateSprites(this.cyanFlameSprites, dt, 3.4, -1.6, true, 'plasma');
    this.updateShockwaves(dt);

    let steamCarcassActive = this.carcassActive;
    let steamCarcassPos = this.titanCarcassPos;
    let steamBoneDecay = this.carcassActive
      ? this.carcassHoldMode
        ? THREE.MathUtils.clamp((this.carcassAge - this.CARCASS_HOLD_DURATION) / 20.0, 0, 1)
        : THREE.MathUtils.clamp((this.carcassAge - 20.0) / 20.0, 0, 1)
      : 0;
    let bestCarcassDist = steamCarcassActive ? this.camera.position.distanceTo(steamCarcassPos) : Infinity;
    for (let i = 0; i < this.archivedCarcasses.length; i++) {
      const c = this.archivedCarcasses[i];
      const d = this.camera.position.distanceTo(c.pos);
      if (d < bestCarcassDist) {
        bestCarcassDist = d;
        steamCarcassActive = true;
        steamCarcassPos = c.pos;
        steamBoneDecay = c.holdMode
          ? THREE.MathUtils.clamp((c.age - this.CARCASS_HOLD_DURATION) / 20.0, 0, 1)
          : THREE.MathUtils.clamp((c.age - 20.0) / 20.0, 0, 1);
      }
    }
    const titanSteam = computeContinuousTitanSteam({
      role: this.role,
      titanPhase: this.titanPhase,
      titanPos: this.pos,
      titanFaceDamaged: this.titanFaceDamaged,
      titanFallCrystalState: this.titanFallCrystalState,
      titanParts: this.titanParts,
      carcassActive: steamCarcassActive,
      carcassPos: steamCarcassPos,
      carcassBoneDecayProg: steamBoneDecay,
      cameraPos: this.camera.position,
      mindlessTitans: this.mindlessTitans,
    });

    const curSpeed = this.vel.length();
    this.audio.updateContinuous({
      speed: curSpeed,
      gasBoosting: emitCenter || emitLeftDrum || emitRightDrum,
      sliding: this.sliding,
      slideSpeed: horizSpeed,
      wireExtending,
      reeling: anyHook && opposeFactor < 0.72 && curSpeed > 4,
      reelSpeed: curSpeed,
      freeFalling,
      freeFallDive,
      titanSteam,
    });
  }

  private updateCamera(dt: number) {
    if (!this.started) {
      _lookTarget.set(0, 2.2, 54);
      this.camera.position.set(2.4, 2.8, 63.8);
      this.camera.lookAt(_lookTarget);
      this.camera.fov = 62;
      this.camera.updateProjectionMatrix();
      return;
    }

    const speed = this.vel.length();
    const speedFrac = Math.min(1, speed / 155);

    if (this.camViewMode === 'inside' && this.isInTitanForm()) {
      // Inside Person view: free orbit & zoom around the shifter inside the crimson organic cocoon!
      this.titan.root.updateMatrixWorld(true);
      this.titan.napeSeatSocket.getWorldPosition(_lookTarget);
      _lookTarget.y += 2.18;
      const orbAng = this.playerYaw + this.insideOrbitYaw;
      const orbCp = Math.cos(this.insideOrbitPitch);
      _desiredCamPos.set(
        _lookTarget.x - Math.sin(orbAng) * orbCp * this.insideZoomDist,
        _lookTarget.y + Math.sin(this.insideOrbitPitch) * this.insideZoomDist,
        _lookTarget.z - Math.cos(orbAng) * orbCp * this.insideZoomDist
      );
      this.camera.position.copy(_desiredCamPos);
      this.camera.lookAt(_lookTarget);
      if (Math.abs(this.camera.fov - 52) > 0.2) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 52, 10, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.camViewMode === 'first') {
      const horizSpd = Math.hypot(this.vel.x, this.vel.z);
      if (this.isInTitanForm()) {
        // Enhanced Titan First Person: clean cleared eye socket + heavy footstep bob + roar shake!
        this.titan.root.updateMatrixWorld(true);
        this.titan.firstPersonCamSocket.getWorldPosition(_desiredCamPos);
        const titanMoving = this.grounded && horizSpd > 1.5;
        if (titanMoving) {
          this.fpHeadBobPhase += dt * (4.4 + Math.min(2.8, horizSpd * 0.08));
        }
        const bobY = titanMoving ? Math.sin(this.fpHeadBobPhase * 2) * 0.36 : Math.sin(this.elapsed * 1.4) * 0.06;
        const bobSide = titanMoving ? Math.cos(this.fpHeadBobPhase) * 0.16 : 0;
        _desiredCamPos.y += bobY;
        _desiredCamPos.x += Math.cos(this.camYaw) * bobSide;
        _desiredCamPos.z -= Math.sin(this.camYaw) * bobSide;
        this.fpRollCur = THREE.MathUtils.damp(this.fpRollCur, 0, 8, dt);
      } else {
        // Enhanced Human First Person: damped eye height (lowers smoothly on slide/crawl!), sprint bob & strafe/swing tilt!
        const targetEyeH =
          this.lowerTorsoFatalCrawl || this.isCrawling() || this.dead
            ? 1.05
            : this.sliding
              ? 1.38
              : 2.38;
        this.fpEyeHeightCur = THREE.MathUtils.damp(this.fpEyeHeightCur, targetEyeH, 12, dt);
        const sprinting = this.grounded && !this.sliding && horizSpd > 2.2;
        if (sprinting) {
          this.fpHeadBobPhase += dt * (9.5 + Math.min(5.0, horizSpd * 0.18));
        }
        const bobY = sprinting ? Math.sin(this.fpHeadBobPhase * 2) * 0.075 : 0;
        const bobX = sprinting ? Math.cos(this.fpHeadBobPhase) * 0.045 : 0;
        const forwardEye = 0.24;
        _desiredCamPos.set(
          this.pos.x - Math.sin(this.camYaw) * forwardEye + Math.cos(this.camYaw) * bobX,
          this.pos.y + this.fpEyeHeightCur + bobY,
          this.pos.z - Math.cos(this.camYaw) * forwardEye - Math.sin(this.camYaw) * bobX
        );
        const strafeIn =
          (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
          (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
        const targetRoll = THREE.MathUtils.clamp(
          -strafeIn * (this.sliding ? 0.065 : !this.grounded ? 0.05 : 0.025) + this.dodgeTilt * 0.18,
          -0.14,
          0.14
        );
        this.fpRollCur = THREE.MathUtils.damp(this.fpRollCur, targetRoll, 9.0, dt);
      }
      const cp = Math.cos(this.camPitch);
      _lookTarget.set(
        _desiredCamPos.x - Math.sin(this.camYaw) * cp * 18,
        _desiredCamPos.y + Math.sin(this.camPitch) * 18,
        _desiredCamPos.z - Math.cos(this.camYaw) * cp * 18
      );
      this.camera.position.copy(_desiredCamPos);
      if (this.camShake > 0.005) {
        const s = this.camShake * 0.42;
        this.camera.position.x += (Math.random() - 0.5) * s;
        this.camera.position.y += (Math.random() - 0.5) * s;
        this.camera.position.z += (Math.random() - 0.5) * s;
        this.camShake = Math.max(0, this.camShake - dt * 2.4);
      }
      this.camera.lookAt(_lookTarget);
      if (Math.abs(this.fpRollCur) > 0.0008) {
        this.camera.rotateZ(this.fpRollCur);
      }
      const baseFpFov = THREE.MathUtils.clamp(this.tuning.fov + 8, 62, 100);
      const targetFov = this.isInTitanForm()
        ? baseFpFov + 2 + (this.titanRoarAbilityTimer > 0 ? 7 : 0) + (this.titanAttackAction === 'bullRush' ? 10 : 0) + speedFrac * 10
        : baseFpFov + speedFrac * 16 + (this.megadashTimer > 0 ? 8 : 0) + (this.sliding ? 4 : 0);
      const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6.2, dt);
      if (Math.abs(nextFov - this.camera.fov) > 0.02) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    const isTitanCam =
      this.titanPhase === 'forming' ||
      this.titanPhase === 'roaring' ||
      this.titanPhase === 'titan' ||
      this.titanPhase === 'napePeek' ||
      this.titanPhase === 'fallingExit' ||
      this.titanPhase === 'explodeExit' ||
      this.titanPhase === 'kneeling' ||
      this.titanPhase === 'emerging';
    const isExitCloseCam =
      this.titanPhase === 'napePeek' ||
      this.titanPhase === 'emerging' ||
      this.titanPhase === 'explodeExit';
    const targetFollowDist = isExitCloseCam
      ? Math.min(this.titanZoomDist, this.titanPhase === 'explodeExit' ? 28.0 : 34.0)
      : isTitanCam
        ? this.titanZoomDist + (this.titanPhase === 'titan' ? speedFrac * 10 : 0)
        : this.humanZoomDist + (this.role === 'human' ? speedFrac * 2.4 : 0);
    this.camFollowDist = THREE.MathUtils.damp(this.camFollowDist, targetFollowDist, 10.5, dt);
    const followDist = this.camFollowDist;

    if (isExitCloseCam) {
      this.titan.root.updateMatrixWorld(true);
      this.titan.napePeekSocket.getWorldPosition(_lookTarget);
      _lookTarget.y += 1.6;
    } else {
      const eyeHeightOffset =
        this.titanPhase === 'titan' || this.titanPhase === 'roaring'
          ? this.getTitanMovePenalty().crawling
            ? 8.4
            : 29.5
          : this.titanPhase === 'forming' ||
              this.titanPhase === 'kneeling' ||
              this.titanPhase === 'fallingExit'
            ? 20.5
            : this.lowerTorsoFatalCrawl || this.isCrawling() || this.dead
              ? 1.25
              : 2.35;
      _lookTarget.set(this.pos.x, this.pos.y + eyeHeightOffset, this.pos.z);
    }

    // Non-inverted instant snappy Roblox camera (ALWAYS freely movable!)
    const cosP = Math.cos(this.camPitch);
    _desiredCamPos.set(
      _lookTarget.x + Math.sin(this.camYaw) * cosP * followDist,
      _lookTarget.y - Math.sin(this.camPitch) * followDist + (isTitanCam ? 5.6 : 0.55),
      _lookTarget.z + Math.cos(this.camYaw) * cosP * followDist
    );

    // Smooth spring-arm raycast against ground & walls: pulls camera cleanly toward target instead of teleporting!
    const rx = _desiredCamPos.x - _lookTarget.x;
    const ry = _desiredCamPos.y - _lookTarget.y;
    const rz = _desiredCamPos.z - _lookTarget.z;
    const rayLen = Math.max(0.001, Math.hypot(rx, ry, rz));
    let hitT = 1.0;

    // Ground plane intersection along look ray (keeps viewing angle natural!)
    const minGroundY = isTitanCam ? 1.15 : 0.65;
    if (ry < -0.001 && _lookTarget.y > minGroundY && _desiredCamPos.y < minGroundY) {
      const tGround = (minGroundY - _lookTarget.y) / ry;
      if (tGround > 0.04 && tGround < hitT) {
        hitT = tGround;
      }
    }

    // Ray-vs-AABB slab test against relevant walls/buildings/pillars/crystal walls
    const camPad = isTitanCam ? 1.1 : 0.55;
    for (let i = 0; i < this.world.colliders.length; i++) {
      const col = this.world.colliders[i];
      const isCrystalWall =
        col.id === this.CRYSTAL_COLLIDER_ID || col.id.startsWith(this.CRYSTAL_BRIDGE_COLLIDER_ID);
      const isTitanObstacle = col.id === 'height-ruler-wall-60m' || col.id.startsWith('titan-pillar-');
      const isArenaTower = col.id.startsWith('mindless-tower-');
      if (this.role !== 'human' && !isCrystalWall && !isTitanObstacle && !isArenaTower) continue;
      if (this.role === 'human' && isTitanObstacle) continue;

      const minX = col.x - col.halfW - camPad;
      const maxX = col.x + col.halfW + camPad;
      const minY = 0;
      const maxY = col.height + camPad;
      const minZ = col.z - col.halfD - camPad;
      const maxZ = col.z + col.halfD + camPad;

      // Ignore boxes already enclosing the look target so camera never collapses to 0 distance
      if (
        _lookTarget.x >= minX &&
        _lookTarget.x <= maxX &&
        _lookTarget.y >= minY &&
        _lookTarget.y <= maxY &&
        _lookTarget.z >= minZ &&
        _lookTarget.z <= maxZ
      ) {
        continue;
      }

      let tMin = 0;
      let tMax = hitT;

      if (Math.abs(rx) < 1e-6) {
        if (_lookTarget.x < minX || _lookTarget.x > maxX) continue;
      } else {
        const invX = 1 / rx;
        let t1 = (minX - _lookTarget.x) * invX;
        let t2 = (maxX - _lookTarget.x) * invX;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (Math.abs(ry) < 1e-6) {
        if (_lookTarget.y < minY || _lookTarget.y > maxY) continue;
      } else {
        const invY = 1 / ry;
        let t1 = (minY - _lookTarget.y) * invY;
        let t2 = (maxY - _lookTarget.y) * invY;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (Math.abs(rz) < 1e-6) {
        if (_lookTarget.z < minZ || _lookTarget.z > maxZ) continue;
      } else {
        const invZ = 1 / rz;
        let t1 = (minZ - _lookTarget.z) * invZ;
        let t2 = (maxZ - _lookTarget.z) * invZ;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (tMin > 0 && tMin < hitT) {
        hitT = Math.max(0.05, tMin - 0.3 / rayLen);
      }
    }

    const minArmDist = isTitanCam ? 4.5 : 1.4;
    const clampedArmDist = Math.max(minArmDist, rayLen * hitT);
    // Pull IN rapidly to prevent wall clipping, ease OUT smoothly when clearing walls/ground
    if (clampedArmDist < this.camArmDist) {
      this.camArmDist = THREE.MathUtils.damp(this.camArmDist, clampedArmDist, 28.0, dt);
    } else {
      this.camArmDist = THREE.MathUtils.damp(this.camArmDist, clampedArmDist, 8.0, dt);
    }
    const finalScale = Math.min(this.camArmDist, clampedArmDist) / rayLen;
    _desiredCamPos.set(
      _lookTarget.x + rx * finalScale,
      Math.max(minGroundY, _lookTarget.y + ry * finalScale),
      _lookTarget.z + rz * finalScale
    );

    this.camera.position.copy(_desiredCamPos);
    if (this.camShake > 0.005) {
      const s = this.camShake * 0.65;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
      this.camShake = Math.max(0, this.camShake - dt * 2.4);
    }
    this.camera.lookAt(_lookTarget);

    // Silky-smooth eye-friendly FOV easing (respects user base FOV setting!)
    const targetFov =
      this.tuning.fov +
      speedFrac * 18 +
      (this.megadashTimer > 0 ? 6 : 0) +
      (this.titanAttackAction === 'bullRush' ? 11 : 0);
    const fovLambda = targetFov > this.camera.fov ? 5.2 : 3.8;
    const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, fovLambda, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.02) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private updateHookVisual(hook: HookState, socket: THREE.Object3D, dt: number) {
    if (!hook.active) return;
    this.syncMovingHook(hook);
    if (!hook.active) return;
    if (!hook.latched) {
      hook.extendProgress = Math.min(1, hook.extendProgress + dt * hook.travelSpeed);
      if (hook.extendProgress >= 1) {
        hook.latched = true;
        this.jumpedUnhooked = false;
        hook.claw.visible = true;
        hook.claw.position.copy(hook.anchor);
        _v5.copy(hook.anchor).sub(hook.normal);
        hook.claw.lookAt(_v5);

        if (this.grounded) {
          _v1.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
          _v3.subVectors(hook.anchor, _v1).normalize();
          if (_v3.y > 0.1) {
            this.grounded = false;
            this.vel.y = Math.max(this.vel.y, 4.5);
          }
        }

        for (let i = 0; i < 6; i++) {
          this.spawnSprite(
            this.sparkSprites,
            hook.anchor,
            hook.normal,
            7.5,
            4 + Math.random() * 6,
            0.55,
            0.08,
            0.24,
            0.95
          );
        }
        this.audio.playHookLatch();
      }
    } else if (hook.targetObject) {
      hook.claw.position.copy(hook.anchor);
      _v5.copy(hook.anchor).sub(hook.normal);
      hook.claw.lookAt(_v5);
    }
    socket.getWorldPosition(_v1);
    _v2.copy(_v1).lerp(hook.anchor, hook.extendProgress);
    const len = Math.max(0.05, _v1.distanceTo(_v2));
    hook.mesh.position.copy(_v1);
    hook.mesh.lookAt(_v2);
    hook.mesh.scale.set(1, 1, len);
  }

  private updateSprites(
    pool: SoftPuff[],
    dt: number,
    dragK: number,
    gravity: number,
    billow = false,
    colorMode?: 'fire' | 'plasma' | 'smoke'
  ) {
    let activeCount = this.spritePoolCounts.get(pool) ?? 0;
    if (activeCount <= 0) return;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.sprite.visible = false;
        activeCount--;
        continue;
      }
      const t = p.age / p.life;
      p.vel.y -= gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (gravity > 0 && p.pos.y < 0.05) {
        p.pos.y = 0.05;
        p.vel.y = Math.abs(p.vel.y) * 0.4;
      }
      p.vel.multiplyScalar(Math.exp(-dragK * dt));
      p.sprite.position.copy(p.pos);
      if (billow) {
        const expandT = 1 - Math.pow(1 - t, 2.3);
        p.sprite.scale.setScalar(THREE.MathUtils.lerp(p.scale0, p.scale1, expandT));
        p.rot += p.rotVel * dt;
        p.mat.rotation = p.rot;
        p.mat.opacity = Math.pow(1 - t, 1.55) * p.startOpacity;
      } else {
        p.sprite.scale.setScalar(THREE.MathUtils.lerp(p.scale0, p.scale1, t));
        p.mat.opacity = (1 - t) * (1 - t) * p.startOpacity;
      }
      // Creative physical color-cooling curves for realistic fire, plasma, and lit explosion smoke!
      if (colorMode === 'fire') {
        if (t < 0.32) p.mat.color.copy(_fireHot).lerp(_fireMid, t / 0.32);
        else p.mat.color.copy(_fireMid).lerp(_fireCool, (t - 0.32) / 0.68);
      } else if (colorMode === 'plasma') {
        if (t < 0.38) p.mat.color.copy(_plasmaHot).lerp(_plasmaMid, t / 0.38);
        else p.mat.color.copy(_plasmaMid).lerp(_plasmaTip, (t - 0.38) / 0.62);
      } else if (colorMode === 'smoke') {
        if (t < 0.2) p.mat.color.copy(_smokeEmber).lerp(_smokeSoot, t / 0.2);
        else p.mat.color.copy(_smokeSoot).lerp(_smokeAsh, (t - 0.2) / 0.8);
      }
    }
    this.spritePoolCounts.set(pool, Math.max(0, activeCount));
  }

  private updateShockwaves(dt: number) {
    for (let i = 0; i < this.waves.length; i++) {
      const w = this.waves[i];
      if (!w.active) continue;
      w.age += dt;
      if (w.age >= w.life) {
        w.active = false;
        w.mesh.visible = false;
        continue;
      }
      const t = w.age / w.life;
      const eased = 1 - Math.pow(1 - t, 3);
      if (w.billboard) {
        w.mesh.quaternion.copy(this.camera.quaternion);
      }
      w.mesh.scale.setScalar(THREE.MathUtils.lerp(w.scale0, w.scale1, eased));
      w.mat.uniforms.uProgress.value = t;
      w.mat.uniforms.uOpacity.value = Math.pow(1 - t, 1.45) * 0.68;
    }
  }

  private updateTitanSystem(dt: number) {
    // 1. Fade Titan footprint decals gradually over 10 seconds!
    for (let i = 0; i < this.titanFootprints.length; i++) {
      const fp = this.titanFootprints[i];
      if (!fp.mesh.visible) continue;
      fp.age += dt;
      if (fp.age >= fp.life) {
        fp.mesh.visible = false;
      } else {
        const frac = 1 - fp.age / fp.life;
        fp.mat.opacity = 0.65 * Math.pow(frac, 1.2);
      }
    }

    // 2. Smoothly decay golden lightning flash unless refreshed by strike/forming
    if (this.titanPhase !== 'strike' && this.titanPhase !== 'forming') {
      this.yellowFlash = Math.max(0, this.yellowFlash - dt * 2.2);
    }

    // 3. Independent Titan carcass decomposition
    //    - Normal exit: 0..20s skin/muscle -> skeleton, 20..40s skeleton -> dust
    //    - Hold exit (F in Grab mode / holding captive): stays SOLID 0..30s, decays 30..40s, arm bone snaps at 40s, bones decay 40..60s!
    if (this.carcassActive && (this.titanPhase === 'cooldown' || this.titanPhase === 'human')) {
      this.carcassAge += dt;
      const decompProg = this.carcassHoldMode
        ? THREE.MathUtils.clamp((this.carcassAge - this.CARCASS_HOLD_DECAY_START) / 10.0, 0, 1)
        : THREE.MathUtils.clamp(this.carcassAge / 20.0, 0, 1);
      const boneDecayProg = this.carcassHoldMode
        ? THREE.MathUtils.clamp((this.carcassAge - this.CARCASS_HOLD_DURATION) / 20.0, 0, 1)
        : THREE.MathUtils.clamp((this.carcassAge - 20.0) / 20.0, 0, 1);

      if (this.carcassHoldMode && !this.carcassArmSnapped && this.carcassAge >= this.CARCASS_HOLD_DURATION) {
        this.snapCarcassHoldingArmBone();
      }

      this.titan.root.visible = true;
      this.titan.root.position.copy(this.titanCarcassPos);
      this.titan.root.rotation.y = this.titanCarcassYaw;
      const mergedStates: Partial<Record<TitanPartKey, PartState>> = { ...this.carcassPartStates };
      if (this.carcassHoldMode && this.carcassArmSnapped && this.carcassHoldSide !== 'none') {
        if (this.carcassHoldSide === 'left') {
          mergedStates.leftLowerArm = 'severed';
          mergedStates.leftHand = 'severed';
        } else {
          mergedStates.rightLowerArm = 'severed';
          mergedStates.rightHand = 'severed';
        }
      }
      const carcassCrawl = this.shouldCarcassStayCrawling(mergedStates, this.carcassCrawling);
      this.carcassCrawling = carcassCrawl;
      this.titan.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: carcassCrawl || this.carcassHoldMode || this.titanType === 'armored' ? 0 : 1,
        standHold:
          !carcassCrawl &&
          ((this.carcassHoldMode && !this.carcassArmSnapped) ||
            (this.titanType === 'armored' && !this.titanCarcassExploded)),
        eyesClosedOverride: this.carcassHoldMode || this.titanType === 'armored',
        faceDamaged: this.titanFaceDamaged,
        napeCutAmount: this.carcassNapeCut,
        decomposeProgress: decompProg,
        boneDecayProgress: boneDecayProg,
        exploded: this.titanCarcassExploded,
        legBuckle: this.titanLegBuckle,
        crawling: carcassCrawl,
        crawlArms: this.carcassCrawlArms,
        rearLegArmorBroken: this.titanType === 'armored' ? this.carcassRearLegArmorBroken : false,
        rearLegArmorRegen: this.titanType === 'armored' ? this.carcassRearLegArmorRegen : 0,
        holdingSide: this.carcassHoldMode && !this.carcassArmSnapped ? this.carcassHoldSide : 'none',
        holdGripActive: this.carcassHoldMode && !this.carcassArmSnapped && this.carcassHoldSide !== 'none',
        titanPartStates: Object.keys(mergedStates).length > 0 ? mergedStates : undefined,
      });
      const carcassStandHold =
        !carcassCrawl &&
        ((this.carcassHoldMode && !this.carcassArmSnapped) ||
          (this.titanType === 'armored' && !this.titanCarcassExploded));
      if (decompProg > 0.05) {
        this.applyTitanCustomClip('decompose', 0, true, decompProg);
      } else if (carcassStandHold) {
        this.applyTitanCustomClip('stand_hold', this.elapsed);
      } else {
        this.applyTitanCustomClip('death', 0, true, 1);
      }
      this.titan.root.updateMatrixWorld(true);
      this.titan.napeSocket.getWorldPosition(this._titanNapePos);
      this.titan.chestSocket.getWorldPosition(this._titanChestPos);
      this.titan.headSocket.getWorldPosition(this._titanHeadPos);

      // Towering billowing white steam while flesh burns — fades sharply once only bones remain!
      const decayStarted = !this.carcassHoldMode || this.carcassAge >= this.CARCASS_HOLD_DECAY_START;
      const isStage2 = this.carcassHoldMode ? this.carcassAge >= this.CARCASS_HOLD_DURATION : this.carcassAge >= 20.0;
      const intensity = !decayStarted
        ? 0.4
        : isStage2
          ? THREE.MathUtils.clamp((1 - boneDecayProg * 1.65) * 0.14, 0, 0.14)
          : 0.92;
      const steamRate = !decayStarted ? 10 : isStage2 ? Math.round(9 * Math.max(0, 1 - boneDecayProg * 1.5)) : 40;
      const spawnCount = steamRate > 0 ? Math.floor(dt * steamRate) + (Math.random() < (dt * steamRate) % 1 ? 1 : 0) : 0;
      for (let i = 0; i < Math.min(spawnCount, 6); i++) {
        this.pickTitanBodySteamPos(this._steamEmitPos, isStage2 ? 2.0 : 3.2);
        this.spawnSprite(
          this.titanSteamSprites,
          this._steamEmitPos,
          _worldUp,
          isStage2 ? 2.6 : 4.6,
          isStage2 ? 3.8 + Math.random() * 4.5 : 6.8 + Math.random() * 8.5,
          isStage2 ? 2.0 : 4.0,
          isStage2 ? 9.0 : 20.5,
          isStage2 ? 2.2 : 4.0,
          (isStage2 ? 0.28 : 0.72) * intensity
        );
      }
      if (decayStarted && (!isStage2 || boneDecayProg < 0.78) && Math.random() < dt * (isStage2 ? 6 * (1 - boneDecayProg) : 14)) {
        this.pickTitanBodySteamPos(this._steamEmitPos, 3.0);
        this.spawnSprite(
          this.dustSprites,
          this._steamEmitPos,
          _worldUp,
          4.5,
          3.0 + Math.random() * 4.2,
          2.2,
          8.5,
          2.0,
          isStage2 ? 0.24 * (1 - boneDecayProg) : 0.28
        );
      }

      const maxCarcassAge = this.carcassHoldMode ? 60.0 : 40.0;
      if (this.carcassAge >= maxCarcassAge) {
        this.carcassActive = false;
        this.carcassHoldMode = false;
        this.carcassHoldSide = 'none';
        this.carcassPartStates = {};
        this.titan.root.visible = false;
      }
    }

    // Update any previous Titan carcasses left behind when transforming again!
    if (this.archivedCarcasses.length > 0) {
      this.updateArchivedCarcasses(dt);
    }

    // Always update the live Target Scout NPC and Sparring Test Titan in Shifter mode
    this.updateTargetScout(dt);
    this.updateSparringTitan(dt);

    const phase = this.titanPhase;
    if (phase === 'human') {
      if (this.titanSkyDark > 0.001) {
        this.titanSkyDark = Math.max(0, this.titanSkyDark - dt * 1.4);
        this.applySkyDarkening();
      }
      return;
    }

    this.titanPhaseTimer += dt;
    this.scout.root.updateMatrixWorld(true);

    // Resolve hand socket used for biting (right arm preferred, left fallback)
    const biteSock = this.isPartIntact('rightArm')
      ? this.scout.rightHandSocket
      : this.scout.leftHandSocket;
    biteSock.getWorldPosition(this._biteHandPos);

    if (phase === 'biting') {
      if (!this.biteBloodFired && this.titanPhaseTimer >= 0.22) {
        this.biteBloodFired = true;
        for (let i = 0; i < 14; i++) {
          this.spawnBloodDrop(this._biteHandPos, 3.0, 1.8);
        }
        this.audio.playElectricCrackle(0.5);
      }
      if (this.titanPhaseTimer >= 0.24) {
        this.titanLightningTimer -= dt;
        if (this.titanLightningTimer <= 0) {
          this.titanLightningTimer = 0.075;
          this._arcStart.copy(this._biteHandPos);
          this._arcEnd.set(
            this._biteHandPos.x + (Math.random() - 0.5) * 1.15,
            this._biteHandPos.y + (Math.random() - 0.5) * 1.0,
            this._biteHandPos.z + (Math.random() - 0.5) * 1.15
          );
          this.lightning.spawnArc(this._arcStart, this._arcEnd, {
            width: 0.16,
            jitter: 0.34,
            segments: 8,
            branches: 1,
            life: 0.13,
            colorGlow: '#ffd166',
          });
        }
      }
      if (this.titanPhaseTimer >= 0.85) {
        this.titanPhase = 'charging';
        this.titanPhaseTimer = 0;
        this.titanLightningTimer = 0;
        this.audio.playElectricCrackle(1.0);
      }
    } else if (phase === 'charging') {
      const p = THREE.MathUtils.clamp(this.titanPhaseTimer / 1.75, 0, 1);
      this.titanSkyDark = THREE.MathUtils.lerp(this.titanSkyDark, 0.58 * p, Math.min(1, dt * 4));
      this.yellowFlash = Math.max(this.yellowFlash, 0.06 + p * 0.12);
      this.titanLightningTimer -= dt;
      if (this.titanLightningTimer <= 0) {
        this.titanLightningTimer = THREE.MathUtils.lerp(0.095, 0.036, p);
        const arcCount = p > 0.5 ? 4 : 2;
        for (let i = 0; i < arcCount; i++) {
          const rStart = 0.3 + Math.random() * 0.65;
          const a1 = Math.random() * Math.PI * 2;
          const y1 = 0.2 + Math.random() * 2.3;
          this._arcStart.set(
            this.pos.x + Math.cos(a1) * rStart,
            this.pos.y + y1,
            this.pos.z + Math.sin(a1) * rStart
          );
          const reach = 1.9 + p * 4.8;
          const a2 = a1 + (Math.random() - 0.5) * 2.3;
          const y2 = Math.max(0.08, y1 + (Math.random() - 0.5) * (3.0 + p * 4.2));
          this._arcEnd.set(
            this.pos.x + Math.cos(a2) * reach,
            this.pos.y + y2,
            this.pos.z + Math.sin(a2) * reach
          );
          this.lightning.spawnArc(this._arcStart, this._arcEnd, {
            width: 0.18 + p * 0.32,
            jitter: 0.42 + p * 0.95,
            segments: 10,
            branches: p > 0.35 ? 2 : 1,
            life: 0.14 + Math.random() * 0.08,
            colorGlow: Math.random() > 0.3 ? '#ffbe2e' : '#ffe97d',
          });
        }
        if (Math.random() < 0.58) {
          this.audio.playElectricCrackle(0.55 + p * 0.45);
        }
      }
      // Strong pulsing golden illumination around the shifter
      this.blastLight.color.copy(this.shifterFlashColor);
      this.blastLight.position.set(this.pos.x, this.pos.y + 2.2, this.pos.z);
      this.blastLightIntensity = Math.max(this.blastLightIntensity, 6 + p * 22);
      this.camShake = Math.max(this.camShake, 0.08 + p * 0.24);

      if (this.titanPhaseTimer >= 1.75) {
        this.titanPhase = 'strike';
        this.titanPhaseTimer = 0;
        this.strikeFired = false;
      }
    } else if (phase === 'strike') {
      this.titanSkyDark = 1.0;
      this.yellowFlash = Math.max(0.65, 0.92 - this.titanPhaseTimer * 0.45);
      const pillarH = Math.max(this.pos.y + 240, 820);
      this._arcEnd.set(this.pos.x, 0, this.pos.z);
      if (!this.strikeFired) {
        this.strikeFired = true;
        if (!this.grounded && this.pos.y > 4) {
          this.titanAirFrozen = true;
          this.titanPendingLandRoar = true;
          this.vel.set(0, 0, 0);
        }
        this.lightning.setSkyPillar(true, this._arcEnd, pillarH, 1.15);
        this.lightning.spawnSkyStrike(this._arcEnd, pillarH, 0.85);
        this.audio.playTitanLightningStrike();
        this.yellowFlash = 0.92;
        // Blinding golden flash dome radiating from the player!
        this.flashSphere.position.set(this.pos.x, this.pos.y + 2.0, this.pos.z);
        this.flashSphere.scale.setScalar(2.6);
        this.flashSphereMat.uniforms.uProgress.value = 0;
        this.flashSphereMat.uniforms.uOpacity.value = 1.0;
        this.flashSphere.visible = true;
        this.flashSphereAge = 0;
        this.flashSphereActive = true;
        this.blastLight.color.set('#ffe169');
        this.blastLight.position.set(this.pos.x, this.pos.y + 10, this.pos.z);
        this.blastLightIntensity = 52.0;
        this.camShake = 1.5;
        this.spawnShockwave(
          this._arcStart.set(this.pos.x, this.pos.y + 0.8, this.pos.z),
          _worldUp,
          2.6,
          48.0,
          0.78,
          '#ffd166'
        );
        // Hide human body immediately when lightning strikes!
        this.scout.root.visible = false;
        this.titan.root.position.copy(this.pos);
        this.titan.root.rotation.y = this.playerYaw;
        this.titan.root.visible = true;
        this.titan.updatePose({
          dt,
          time: this.elapsed,
          speed: 0,
          grounded: true,
          verticalVel: 0,
          formationProgress: 0,
          roarAmount: 0,
          kneelAmount: 0,
          napeCutAmount: 0,
          decomposeProgress: 0,
          boneDecayProgress: 0,
        });
        this.applyTitanCustomClip('formation', 0, true, 0, true);
      }
      if (this.titanPhaseTimer >= 0.55) {
        this.titanPhase = 'forming';
        this.titanPhaseTimer = 0;
        this.formingSoundFired = false;
        this.titanSteamTimer = 0;
        this.titanLightningTimer = 0;
      }
    } else if (phase === 'forming') {
      const p = THREE.MathUtils.clamp(this.titanPhaseTimer / 2.8, 0, 1);
      this.titanSkyDark = THREE.MathUtils.lerp(1.0, 0.74, p);
      // KEEP the continuous animated sky-to-ground thunder pillar ACTIVE until transformation finishes!
      const pillarH = Math.max(this.pos.y + 240, 820);
      this._arcEnd.set(this.pos.x, 0, this.pos.z);
      this.lightning.setSkyPillar(true, this._arcEnd, pillarH, 0.92 * (1 - p * 0.12));
      this.yellowFlash = 0.22 + 0.08 * Math.sin(this.elapsed * 26);
      this.blastLight.color.set('#ffe169');
      this.blastLight.position.set(this.pos.x, this.pos.y + 12, this.pos.z);
      this.blastLightIntensity = Math.max(this.blastLightIntensity, 28 * (1 - p * 0.2));

      if (!this.formingSoundFired) {
        this.formingSoundFired = true;
        this.audio.playTitanForming();
      }
      this.scout.root.visible = false;
      this.titan.root.visible = true;
      this.titan.root.position.copy(this.pos);
      this.titan.root.rotation.y = this.playerYaw;
      this.titan.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: p,
        roarAmount: 0,
        kneelAmount: 0,
        napeCutAmount: 0,
        decomposeProgress: 0,
        boneDecayProgress: 0,
      });
      this.applyTitanCustomClip('formation', 0, true, p);
      this.titan.root.updateMatrixWorld(true);
      this.titan.chestSocket.getWorldPosition(this._titanChestPos);

      // Massive towering full-body steam billowing high into the sky during formation!
      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0) {
        this.titanSteamTimer = 0.04;
        for (let i = 0; i < 5; i++) {
          this.pickTitanBodySteamPos(this._steamEmitPos, 3.0 + p * 2.5);
          this.spawnSprite(
            this.titanSteamSprites,
            this._steamEmitPos,
            _worldUp,
            7 + p * 8,
            8 + Math.random() * 10,
            5.5 + p * 3.8,
            19.0 + p * 8.0,
            3.5,
            0.74
          );
        }
      }
      this.titanLightningTimer -= dt;
      if (this.titanLightningTimer <= 0 && p < 0.92) {
        this.titanLightningTimer = 0.11;
        const a = Math.random() * Math.PI * 2;
        this._arcStart.set(
          this._titanChestPos.x + Math.cos(a) * 2.2,
          this._titanChestPos.y + (Math.random() - 0.5) * 6,
          this._titanChestPos.z + Math.sin(a) * 2.2
        );
        this._arcEnd.set(
          this._titanChestPos.x + Math.cos(a + 1.25) * (8 + p * 10),
          this._titanChestPos.y + (Math.random() - 0.35) * 16,
          this._titanChestPos.z + Math.sin(a + 1.25) * (8 + p * 10)
        );
        this.lightning.spawnArc(this._arcStart, this._arcEnd, {
          width: 0.65,
          jitter: 2.2,
          segments: 11,
          branches: 2,
          life: 0.19,
          colorGlow: '#ffca3a',
        });
        if (Math.random() < 0.45) {
          this.audio.playElectricCrackle(0.75);
        }
      }
      this.camShake = Math.max(this.camShake, 0.34 * (1 - p * 0.35));

      if (this.titanPhaseTimer >= 2.8) {
        this.lightning.setSkyPillar(false, this.pos);
        if (this.titanPendingLandRoar) {
          // Drop in spread-eagle FreeFall and roar ONLY after slamming onto the ground!
          this.titanAirFrozen = false;
          this.titanPhase = 'titan';
          this.titanPhaseTimer = 0;
          this.titanPeakY = this.pos.y;
          this.vel.set(0, -6, 0);
          this.pushHud();
        } else {
          this.titanPhase = 'roaring';
          this.titanPhaseTimer = 0;
          this.roarFired = false;
          this.roarWaveTimer = 0;
        }
      }
    } else if (phase === 'roaring') {
      const p = THREE.MathUtils.clamp(this.titanPhaseTimer / 2.25, 0, 1);
      const roarAmt = p < 0.15 ? p / 0.15 : p < 0.78 ? 1.0 : (1 - p) / 0.22;
      this.titanSkyDark = THREE.MathUtils.lerp(0.72, 0.0, p);

      this.scout.root.visible = false;
      this.titan.root.visible = true;
      this.titan.root.position.copy(this.pos);
      this.titan.root.rotation.y = this.playerYaw;
      this.titan.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: 1,
        roarAmount: roarAmt,
        kneelAmount: 0,
        napeCutAmount: 0,
        decomposeProgress: 0,
        boneDecayProgress: 0,
      });
      this.applyTitanCustomClip('roar', 0, true, p);
      this.titan.root.updateMatrixWorld(true);
      this.titan.mouthSocket.getWorldPosition(this._titanMouthPos);
      this._arcStart.set(-Math.sin(this.playerYaw), 0.15, -Math.cos(this.playerYaw)).normalize();

      if (!this.roarFired) {
        this.roarFired = true;
        this.playActiveTitanRoar();
        this.camShake = 0.95;
        this.spawnShockwave(this._titanMouthPos, this._arcStart, 3.4, 72.0, 0.92, '#fef08a', true);
        for (let i = 0; i < 18; i++) {
          this.spawnSprite(this.titanSteamSprites, this._titanMouthPos, this._arcStart, 14.0, 24 + Math.random() * 14, 3.0, 18.0, 2.4, 0.65);
        }
        // Post-transformation roar AoE: stuns & pushes back nearby players and Mindless Titans!
        if (this.targetState === 'idle') {
          const dxT = this.targetPos.x - this._titanMouthPos.x;
          const dzT = this.targetPos.z - this._titanMouthPos.z;
          const distT = Math.hypot(dxT, dzT);
          if (distT <= 120.0) {
            const nx = distT > 0.1 ? dxT / distT : this._arcStart.x;
            const nz = distT > 0.1 ? dzT / distT : this._arcStart.z;
            this.targetState = 'thrown';
            this.targetVel.set(nx * (44 + (1 - distT / 120) * 28), 18, nz * (44 + (1 - distT / 120) * 28));
            this.targetStunTimer = 2.6;
            this.spawnBloodDrop(this.targetPos, 3.5, 2.2);
            this.spawnTitanDebrisBurst(this.targetPos, 8, 0.6);
          }
        }
        for (let i = 0; i < this.mindlessTitans.length; i++) {
          const mt = this.mindlessTitans[i];
          if (mt.aiState === 'dying' || mt.aiState === 'dead') continue;
          const dxM = mt.pos.x - this._titanMouthPos.x;
          const dzM = mt.pos.z - this._titanMouthPos.z;
          const distM = Math.hypot(dxM, dzM);
          if (distM <= 120.0) {
            if (mt.aiState === 'grabbing' && this.mindlessGrabberId === mt.id) {
              this.playerGrabbed = false;
              this.playerGrabIsMindless = false;
              this.mindlessGrabberId = null;
            }
            mt.aiState = 'stunned';
            mt.stunTimer = 4.6;
            mt.alerted = true;
            const nx = distM > 0.1 ? dxM / distM : this._arcStart.x;
            const nz = distM > 0.1 ? dzM / distM : this._arcStart.z;
            const push = 16.0 + (1 - distM / 120.0) * 26.0;
            mt.vel.x += nx * push;
            mt.vel.z += nz * push;
            if (distM < 38.0) {
              mt.vel.y = Math.max(mt.vel.y, 12.0);
              mt.isFalling = true;
              mt.peakY = Math.max(mt.peakY, mt.pos.y);
            }
            this.spawnSprite(this.titanSteamSprites, mt.pos, _worldUp, 6, 8, 2.4, 10, 1.8, 0.6);
          }
        }
      }
      // Multiple staggered camera-facing roar shockwave rings across the full 2.25s roar!
      this.roarWaveTimer -= dt;
      if (this.roarWaveTimer <= 0 && roarAmt > 0.45) {
        this.roarWaveTimer = 0.42;
        this.spawnShockwave(this._titanMouthPos, this._arcStart, 2.2, 42.0, 0.85, '#f8fafc', true);
      }
      if (this.titanType === 'armored' && roarAmt > 0.2) {
        this.emitArmoredMouthCornerSmoke(dt);
      }
      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0 && roarAmt > 0.25) {
        this.titanSteamTimer = 0.045;
        for (let i = 0; i < 2; i++) {
          this.spawnSprite(
            this.titanSteamSprites,
            this._titanMouthPos,
            this._arcStart,
            12,
            26,
            2.2,
            14.0,
            1.7,
            0.62
          );
        }
      }
      this.camShake = Math.max(this.camShake, 0.26 * roarAmt);

      if (this.titanPhaseTimer >= 2.25) {
        this.titanPhase = 'titan';
        this.titanPhaseTimer = 0;
        this.titanSkyDark = 0;
        this.pushHud();
      }
    } else if (phase === 'titan') {
      this.titan.root.visible = true;
      this.titanSkyDark = 0;

      // Advance sequential 30s per-part Titan regeneration timers (parent bone reaches joint 0.35 -> child begins!)
      const tKeys = Object.keys(this.titanParts) as TitanPartKey[];
      const tStates: Partial<Record<TitanPartKey, PartState>> = {};
      const tRegens: Partial<Record<TitanPartKey, number>> = {};
      const tWaiting: Partial<Record<TitanPartKey, boolean>> = {};
      let anyRegen = false;
      // Evaluate waiting flags using start-of-tick parent progress so chains unlock strictly step-by-step
      for (let i = 0; i < tKeys.length; i++) {
        const k = tKeys[i];
        const st = this.titanParts[k].state;
        tStates[k] = st;
        if (st === 'regenerating') {
          tWaiting[k] = this.isTitanPartWaitingForParent(k);
        }
      }
      for (let i = 0; i < tKeys.length; i++) {
        const k = tKeys[i];
        if (this.titanParts[k].state !== 'regenerating') continue;
        anyRegen = true;
        if (tWaiting[k]) {
          tRegens[k] = 0;
          continue;
        }
        const partRegenDur = this.getTitanPartRegenDuration();
        const next = (this.titanRegenTimers[k] ?? 0) + dt;
        this.titanRegenTimers[k] = next;
        const prog = THREE.MathUtils.clamp(next / partRegenDur, 0, 1);
        tRegens[k] = prog;
        if (next >= partRegenDur) {
          this.titanParts[k].hp = this.titanParts[k].maxHp;
          this.titanParts[k].state = 'ok';
          delete this.titanRegenTimers[k];
        }
      }

      if (this.titanTripTimer > 0) {
        this.titanTripTimer = Math.max(0, this.titanTripTimer - dt);
      }
      const tripAmt =
        this.titanTripTimer > 0
          ? this.titanTripTimer > 1.5
            ? (1.85 - this.titanTripTimer) / 0.35
            : this.titanTripTimer < 0.45
              ? this.titanTripTimer / 0.45
              : 1.0
          : 0;

      const pen = this.getTitanMovePenalty();
      const caps = this.getTitanCombatCaps();
      const inInside = this.camViewMode === 'inside';
      const inFirst = this.camViewMode === 'first';
      // Update hold-F X-block (COMBAT MODE ONLY — disabled in Grab mode and during C specials)
      const busyInSpecial =
        this.titanAttackAction === 'highKick' ||
        this.titanAttackAction === 'legCaught' ||
        this.titanAttackAction === 'bullRush' ||
        this.titanAttackAction === 'tackleMount' ||
        this.titanAttackAction === 'shovedOff';
      this.titanBlocking =
        this.titanCombatMode === 'combat' &&
        !busyInSpecial &&
        Boolean(this.keys['KeyF']) &&
        caps.canBlock &&
        this.titanTripTimer <= 0 &&
        this.grounded &&
        !this.titanFreeFalling;
      if (this.titanBlocking) {
        this.titanAttackAction = 'none';
        this.titanAttackTimer = 0;
      }
      // Advance active punch / kick / grab / throw / eat animation & trigger FX/contact
      let atkProg = 0;
      if (this.titanAttackAction !== 'none') {
        this.titanAttackTimer += dt;
        atkProg = THREE.MathUtils.clamp(this.titanAttackTimer / Math.max(0.05, this.titanAttackDur), 0, 1);
        this.titan.root.updateMatrixWorld(true);
        this._arcStart.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();

        if (this.titanAttackAction === 'grabL' || this.titanAttackAction === 'grabR') {
          if (this.targetState === 'idle' && atkProg >= 0.28 && atkProg <= 0.72) {
            const side: 'left' | 'right' = this.titanAttackAction === 'grabL' ? 'left' : 'right';
            const hSock = side === 'left' ? this.titan.leftHandSocket : this.titan.rightHandSocket;
            hSock.getWorldPosition(this._arcEnd);
            const handDist = Math.hypot(
              this._arcEnd.x - this.targetPos.x,
              this._arcEnd.z - this.targetPos.z
            );
            const bodyDist = Math.hypot(this.pos.x - this.targetPos.x, this.pos.z - this.targetPos.z);
            const handHeight = Math.abs(this._arcEnd.y - (this.targetPos.y + 1.4));
            if ((handDist <= 6.2 && handHeight <= 7.2) || (bodyDist <= 14.5 && atkProg >= 0.35 && atkProg <= 0.65)) {
              const tx = this.targetPos.x - this.pos.x;
              const tz = this.targetPos.z - this.pos.z;
              const fwdDot = (tx * this._arcStart.x + tz * this._arcStart.z) / Math.max(0.01, Math.hypot(tx, tz));
              if (handDist <= 6.2 || fwdDot > 0.38) {
                this.targetState = 'grabbed';
                this.targetHeldSide = side;
                for (let i = 0; i < this.archivedCarcasses.length; i++) {
                  this.archivedCarcasses[i].holdsTarget = false;
                }
                this.targetVel.set(0, 0, 0);
                this.titanAttackFxFired = true;
                this.audio.playTitanFootstep(0.65);
                this.camShake = Math.max(this.camShake, 0.35);
                this.pushHud();
              }
            }
          }
        } else if (!this.titanAttackFxFired) {
          if ((this.titanAttackAction === 'kickL' || this.titanAttackAction === 'kickR') && atkProg >= 0.42) {
            this.titanAttackFxFired = true;
            const fSock =
              this.titanAttackAction === 'kickL'
                ? this.titan.leftFootSocket
                : this.titan.rightFootSocket;
            this.titan.root.updateMatrixWorld(true);
            fSock.getWorldPosition(this._titanFootPos);
            const hardBoostReg = this.titanHardened ? 1.35 : 1.0;
            this.spawnKickImpactBurst(this._titanFootPos, this._arcStart, 0.85 * hardBoostReg, this.titanHardened);
            this._titanFootPos.y = Math.max(0.25, this._titanFootPos.y * 0.45);
            this.spawnKickRockBurst(this._titanFootPos, this._arcStart);
            this.audio.playTitanFootstep(1.85);
            this.camShake = Math.max(this.camShake, 1.05 * hardBoostReg);
            // Heavy kick impact launches Target Scout flying AND blasts lower legs off Mindless Titans!
            if (this.targetState === 'idle') {
              const dist = this.targetPos.distanceTo(this._titanFootPos);
              if (dist <= 25.0) {
                this.targetState = 'thrown';
                this.targetVel.set(this._arcStart.x * 58, 22, this._arcStart.z * 58);
                this.targetStunTimer = 2.0;
                this.spawnTitanDebrisBurst(this.targetPos, 10, 0.8);
              }
            }
            for (let mi = 0; mi < this.mindlessTitans.length; mi++) {
              const mt = this.mindlessTitans[mi];
              if (mt.aiState === 'dying' || mt.aiState === 'dead') continue;
              const d = Math.hypot(mt.pos.x - this._titanFootPos.x, mt.pos.z - this._titanFootPos.z);
              if (d <= 28.0 + mt.scale * 3.5) {
                const isQuadruped =
                  mt.species === 'abnormal' && mt.abnormalBehavior === 'quadruped';
                const isShortTitan = mt.heightMeters <= 13.5;
                if (isQuadruped || isShortTitan || mt.isCrawling || mt.aiState === 'bellyRecover') {
                  // Kick lands squarely at head level: instant kill & head explosion!
                  mt.vel.x += this._arcStart.x * 28.0;
                  mt.vel.z += this._arcStart.z * 28.0;
                  mt.vel.y = Math.max(mt.vel.y, 16.0);
                  this.killMindlessTitan(mt, true);
                } else {
                  mt.vel.x += this._arcStart.x * 34.0;
                  mt.vel.z += this._arcStart.z * 34.0;
                  mt.vel.y = Math.max(mt.vel.y, 26.0);
                  mt.isFalling = true;
                  mt.peakY = Math.max(mt.peakY, mt.pos.y);
                  this.severMindlessPart(mt, 'leftLowerLeg');
                  this.severMindlessPart(mt, 'rightLowerLeg');
                }
              }
            }
          } else if ((this.titanAttackAction === 'punchR' || this.titanAttackAction === 'punchL') && atkProg >= 0.44) {
            this.titanAttackFxFired = true;
            const hSock =
              this.titanAttackAction === 'punchR'
                ? this.titan.rightHandSocket
                : this.titan.leftHandSocket;
            hSock.getWorldPosition(this._arcEnd);
            // Hardening (T) DOUBLES punch power, Armored Titan naturally hits heavier (1.55x)!
            const punchMult = (this.titanHardened ? 2.0 : 1.0) * (this.titanType === 'armored' ? 1.55 : 1.0);
            this.spawnShockwave(
              this._arcEnd,
              this._arcStart,
              2.8 * punchMult,
              26.0 * punchMult,
              0.56,
              this.titanHardened ? '#7dd3fc' : '#f8fafc',
              true
            );
            for (let k = 0; k < (this.titanHardened ? 16 : 10); k++) {
              this.spawnSprite(
                this.titanHardened ? this.blueSparkSprites : this.dustSprites,
                this._arcEnd,
                this._arcStart,
                22 * punchMult,
                8 * punchMult,
                2.4,
                9.5,
                1.2,
                0.56
              );
            }
            this.audio.playTitanFootstep(1.35 * (this.titanHardened ? 1.35 : 1.0));
            this.camShake = Math.max(this.camShake, 0.72 * punchMult);
            if (this.targetState === 'idle') {
              const dist = this.targetPos.distanceTo(this._arcEnd);
              if (dist <= 25.0 + (this.titanHardened ? 6.0 : 0)) {
                this.targetState = 'thrown';
                this.targetVel.set(this._arcStart.x * 56 * punchMult, 18 * punchMult, this._arcStart.z * 56 * punchMult);
                this.targetStunTimer = 1.6 * punchMult;
                this.spawnTitanDebrisBurst(this.targetPos, Math.round(8 * punchMult), 0.7 * (this.titanHardened ? 1.25 : 1.0));
              }
            }
            // Attack Titan Punch vs Mindless Titans:
            //  - Standing: kills Mindless Titan & EXPLODES its head off!
            //  - Crawling (lost legs): punches low to blast standing Mindless legs off, then kills fallen ones!
            const isTitanCrawling = this.getTitanMovePenalty().crawling;
            const punchRange = 28.0 + (this.titanHardened ? 7.0 : 0);
            for (let mi = 0; mi < this.mindlessTitans.length; mi++) {
              const mt = this.mindlessTitans[mi];
              if (mt.aiState === 'dying' || mt.aiState === 'dead') continue;
              const d = Math.hypot(mt.pos.x - this._arcEnd.x, mt.pos.z - this._arcEnd.z);
              if (d <= punchRange + mt.scale * 3.5) {
                if (isTitanCrawling && !mt.isCrawling) {
                  mt.vel.x += this._arcStart.x * 16.0;
                  mt.vel.z += this._arcStart.z * 16.0;
                  mt.vel.y = Math.max(mt.vel.y, 14.0);
                  mt.isFalling = true;
                  mt.peakY = Math.max(mt.peakY, mt.pos.y);
                  this.severMindlessPart(mt, 'leftLowerLeg');
                  this.severMindlessPart(mt, 'rightLowerLeg');
                  this.severMindlessPart(mt, 'leftUpperLeg');
                } else {
                  this.killMindlessTitan(mt, true);
                }
              }
            }
          } else if ((this.titanAttackAction === 'throwL' || this.titanAttackAction === 'throwR') && atkProg >= 0.46) {
            this.titanAttackFxFired = true;
            if (this.targetState === 'grabbed') {
              const hSock =
                this.targetHeldSide === 'left' ? this.titan.leftHandSocket : this.titan.rightHandSocket;
              hSock.getWorldPosition(this.targetPos);
              this.targetState = 'thrown';
              this.targetHeldSide = 'none';
              this.targetVel.set(this._arcStart.x * 78, 32 + Math.max(0, this.camPitch * 28), this._arcStart.z * 78);
              this.audio.playTitanFootstep(1.1);
              this.camShake = Math.max(this.camShake, 0.58);
              this.pushHud();
            }
          } else if ((this.titanAttackAction === 'eatL' || this.titanAttackAction === 'eatR') && atkProg >= 0.44) {
            this.titanAttackFxFired = true;
            if (this.targetState === 'grabbed') {
              this.titan.mouthSocket.getWorldPosition(this._titanMouthPos);
              for (let k = 0; k < 28; k++) {
                this.spawnBloodDrop(this._titanMouthPos, 7.5, 3.6);
              }
              for (let k = 0; k < 14; k++) {
                this.spawnSprite(this.titanSteamSprites, this._titanMouthPos, _worldUp, 5.0, 7.5, 2.4, 11.0, 2.0, 0.72);
              }
              this.targetState = 'eaten';
              this.targetHeldSide = 'none';
              this.targetRespawnTimer = 4.0;
              this.targetScout.root.visible = false;
              this.audio.playTitanEatBite();
              this.camShake = Math.max(this.camShake, 0.85);
              this.pushHud();
            }
          } else if (this.titanAttackAction === 'highKick' && atkProg >= 0.62) {
            this.titanAttackFxFired = true;
            this.titan.root.updateMatrixWorld(true);
            this.titan.rightFootSocket.getWorldPosition(this._titanFootPos);
            const hardBoost = this.titanHardened ? 1.45 : 1.0;
            this.spawnKickImpactBurst(this._titanFootPos, this._arcStart, 1.35 * hardBoost, this.titanHardened);
            this.audio.playTitanFootstep(2.15);
            this.camShake = Math.max(this.camShake, 1.38 * hardBoost);

            // Check Sparring Test Titan first
            if (this.sparringActive && this.sparringState === 'idle') {
              const dSp = Math.hypot(this.sparringPos.x - this._titanFootPos.x, this.sparringPos.z - this._titanFootPos.z);
              if (dSp <= 26.0) {
                if (this.sparringMode === 'armored' && !this.sparringArmorBroken) {
                  // FIRST Female Roundhouse Kick vs Armored Titan breaks ONLY his armor shell — must hit head a 2nd time!
                  this.sparringArmorBroken = true;
                  this.sparringState = 'iceBroken';
                  this.sparringTimer = 0;
                  this.sparringArmoredTitan.root.updateMatrixWorld(true);
                  this.sparringArmoredTitan.chestSocket.getWorldPosition(_v1);
                  this.audio.playArmorShatter(1.45);
                  this.spawnShockwave(_v1, this._arcStart, 4.0, 46.0, 0.72, '#e7d7be', true);
                  this.spawnArmorShardBurst(_v1, 24, 24.0);
                  this.setHardeningMsg('انكسر درع المدرّع فقط! اركل رأسه مرة ثانية للقضاء عليه!');
                } else if (this.sparringMode === 'blocking') {
                  if (this.titanHardened) {
                    // Hardened (T) High Kick PIERCES F-guard, tears off BOTH lower arms & EXPLODES head!
                    this.sparringMode = 'normal';
                    this.sparringPartStates.leftLowerArm = 'severed';
                    this.sparringPartStates.leftHand = 'severed';
                    this.sparringPartStates.rightLowerArm = 'severed';
                    this.sparringPartStates.rightHand = 'severed';
                    this.sparringPartStates.head = 'severed';
                    this.sparringState = 'dead';
                    this.sparringTimer = 0;
                    this.sparringDecomp = 0;
                    this.sparringTitan.root.updateMatrixWorld(true);
                    this.sparringTitan.headSocket.getWorldPosition(_v1);
                    this.audio.playCrystalShatter(1.4);
                    this.spawnShockwave(_v1, this._arcStart, 3.5, 42.0, 0.7, '#7dd3fc', true);
                    for (let k = 0; k < 22; k++) {
                      this.spawnDiamondShatterChunk(_v1, this._arcStart, 1.25);
                    }
                    for (let b = 0; b < 30; b++) this.spawnBloodDrop(_v1, 12, 4.5);
                    for (let s = 0; s < 14; s++) {
                      this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 14, 10 + Math.random() * 10, 3.0, 16, 2.2, 0.8);
                    }
                    this.playActiveTitanRoar(0.8);
                    this.setHardeningMsg('اخترقت الركلة المتصلّبة درع F ومزّقت الساعدين وفجّرت الرأس!');
                  } else {
                    // Unhardened High Kick gets caught on F-guard -> spun around -> thrown far away!
                    this.sparringState = 'catchingLeg';
                    this.sparringTimer = 0;
                    this.titanAttackAction = 'legCaught';
                    this.titanAttackTimer = 0;
                    this.titanAttackDur = 2.05;
                    this.titanLegCatchCenter.copy(this.sparringPos);
                    this.titanLegCatchStartYaw = Math.atan2(
                      this.pos.x - this.sparringPos.x,
                      this.pos.z - this.sparringPos.z
                    );
                    this.titanLegCatchThrown = false;
                    this.setHardeningMsg('أمسك العملاق رجلك وبدأ بتدويرك!');
                  }
                } else {
                  // Unblocked One-Shot Kill (OR 2nd kick after breaking Armored Titan's shell!) — EXPLODES THE HEAD!
                  this.sparringPartStates.head = 'severed';
                  this.sparringState = 'dead';
                  this.sparringTimer = 0;
                  this.sparringDecomp = 0;
                  const sRig = this.sparringMode === 'armored' ? this.sparringArmoredTitan : this.sparringTitan;
                  sRig.root.updateMatrixWorld(true);
                  sRig.headSocket.getWorldPosition(_v1);
                  this.spawnShockwave(_v1, this._arcStart, 3.0, 38.0, 0.65, '#f8fafc', true);
                  for (let b = 0; b < 32; b++) this.spawnBloodDrop(_v1, 12, 4.6);
                  for (let s = 0; s < 14; s++) {
                    this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 12, 10 + Math.random() * 10, 3.2, 17, 2.4, 0.8);
                  }
                  this.playActiveTitanRoar(0.7);
                  this.setHardeningMsg('ضربة قاضية OneShot: انفجر رأس العملاق!');
                }
              }
            }

            // One-Shot Kill against any unguarded Mindless Titan in range!
            for (let mi = 0; mi < this.mindlessTitans.length; mi++) {
              const mt = this.mindlessTitans[mi];
              if (mt.aiState === 'dying' || mt.aiState === 'dead') continue;
              const d = Math.hypot(mt.pos.x - this._titanFootPos.x, mt.pos.z - this._titanFootPos.z);
              if (d <= 32.0 + mt.scale * 3.5) {
                mt.vel.x += this._arcStart.x * 42.0 * hardBoost;
                mt.vel.z += this._arcStart.z * 42.0 * hardBoost;
                mt.vel.y = Math.max(mt.vel.y, 24.0);
                this.killMindlessTitan(mt, true);
              }
            }
          }
        }

        // Continuous per-frame C-special behaviors
        if (this.titanAttackAction === 'legCaught') {
          const spinT = Math.min(1, this.titanAttackTimer / 1.55);
          const ang = this.titanLegCatchStartYaw + spinT * Math.PI * 5.2;
          const rad = 11.5;
          if (!this.titanLegCatchThrown) {
            this.pos.x = this.titanLegCatchCenter.x + Math.sin(ang) * rad;
            this.pos.z = this.titanLegCatchCenter.z + Math.cos(ang) * rad;
            this.pos.y = 2.5 + Math.sin(spinT * Math.PI) * 5.5;
            this.playerYaw = ang + Math.PI * 0.5;
            this.vel.set(0, 0, 0);
            this.camShake = Math.max(this.camShake, 0.45);
            if (this.titanAttackTimer >= 1.55) {
              this.titanLegCatchThrown = true;
              const outX = Math.sin(ang);
              const outZ = Math.cos(ang);
              this.vel.set(outX * 82.0, 26.0, outZ * 82.0);
              this.grounded = false;
              this.audio.playTitanFootstep(1.9);
              this.camShake = Math.max(this.camShake, 1.1);
              this.setHardeningMsg('تم قذفك بعيداً!');
            }
          }
        } else if (this.titanAttackAction === 'bullRush') {
          this.titanBullRushTimer = Math.max(0, this.titanBullRushTimer - dt);
          // Smooth steering via camera yaw + A/D direct turn keys during Bull Rush
          let curYaw = Math.atan2(-this.titanBullRushDir.x, -this.titanBullRushDir.z);
          let targetYaw = this.camYaw;
          let yawDiff = targetYaw - curYaw;
          while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
          while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          curYaw += THREE.MathUtils.clamp(yawDiff, -3.2 * dt, 3.2 * dt);
          const keyTurn = (this.keys['KeyA'] ? 1 : 0) - (this.keys['KeyD'] ? 1 : 0);
          curYaw += keyTurn * 2.4 * dt;
          this.titanBullRushDir.set(-Math.sin(curYaw), 0, -Math.cos(curYaw)).normalize();
          const rushSpeed = 48.0;
          this.pos.x += this.titanBullRushDir.x * rushSpeed * dt;
          this.pos.z += this.titanBullRushDir.z * rushSpeed * dt;
          this.playerYaw = curYaw;
          this.camShake = Math.max(this.camShake, 0.36);

          // Intense high-speed Attack Titan freight-train charge VFX:
          // billowing dirt wake, flying ground rocks, forward shock cones, horizontal steam jets & T plasma arcs!
          this.titanBullRushTrailTimer -= dt;
          if (this.titanBullRushTrailTimer <= 0) {
            this.titanBullRushTrailTimer = 0.028;
            const sideX = Math.cos(curYaw);
            const sideZ = -Math.sin(curYaw);
            const rearX = -this.titanBullRushDir.x;
            const rearZ = -this.titanBullRushDir.z;
            for (const side of [-1, 1]) {
              // Heavy low billowing ground dust wake churning outward
              _v2.set(
                this.pos.x + sideX * side * (4.6 + Math.random() * 2.4) + rearX * (2.5 + Math.random() * 2.0),
                0.7 + Math.random() * 1.4,
                this.pos.z + sideZ * side * (4.6 + Math.random() * 2.4) + rearZ * (2.5 + Math.random() * 2.0)
              );
              _v3.set(rearX * 0.72 + sideX * side * 0.5, 0.36, rearZ * 0.72 + sideZ * side * 0.5).normalize();
              this.spawnSprite(this.dustSprites, _v2, _v3, 22, 11 + Math.random() * 8, 4.2, 15.5, 1.05, 0.62);

              // Thick roaring steam & wind streaks tearing backward off shoulders & back
              _v2.set(
                this.pos.x + sideX * side * (6.2 + Math.random() * 1.6) + rearX * 4.2,
                16.0 + Math.random() * 15.0,
                this.pos.z + sideZ * side * (6.2 + Math.random() * 1.6) + rearZ * 4.2
              );
              _v3.set(rearX, 0.08, rearZ).normalize();
              this.spawnSprite(this.titanSteamSprites, _v2, _v3, 38, 22 + Math.random() * 12, 3.2, 14.5, 0.65, 0.55);

              // If hardened (T), crackle icy-blue diamond sparks off fists/forearms!
              if (this.titanHardened) {
                this.spawnSprite(this.blueSparkSprites, _v2, _v3, 34, 16 + Math.random() * 10, 1.2, 0.35, 0.42, 1.0);
              }
            }
            if (this.titanHardened && Math.random() < 0.65) {
              this.titan.root.updateMatrixWorld(true);
              this.titan.rightHandSocket.getWorldPosition(this._arcStart);
              this._arcEnd.set(
                this._arcStart.x + rearX * (5.5 + Math.random() * 6.5) + (Math.random() - 0.5) * 4.0,
                this._arcStart.y + (Math.random() - 0.5) * 4.0,
                this._arcStart.z + rearZ * (5.5 + Math.random() * 6.5) + (Math.random() - 0.5) * 4.0
              );
              this.lightning.spawnArc(this._arcStart, this._arcEnd, { width: 0.14, jitter: 0.55, life: 0.09, colorGlow: '#bae6fd' });
            }
          }
          this.titanBullRushStepTimer -= dt;
          if (this.titanBullRushStepTimer <= 0) {
            this.titanBullRushStepTimer = 0.13;
            // Ground impact footstep ring + dirt/rock spray kicked backward
            _v2.set(this.pos.x - this.titanBullRushDir.x * 2.5, 0.18, this.pos.z - this.titanBullRushDir.z * 2.5);
            this.spawnShockwave(
              _v2,
              _worldUp,
              3.4,
              30.0,
              0.46,
              this.titanHardened ? '#7dd3fc' : '#e7d7be'
            );
            this.spawnKickRockBurst(_v2, _v3.set(-this.titanBullRushDir.x, 0.18, -this.titanBullRushDir.z).normalize());
            // Forward-facing sonic air-pressure cone ring peeling off shoulders/chest!
            _v2.set(
              this.pos.x + this.titanBullRushDir.x * 6.5,
              18.5,
              this.pos.z + this.titanBullRushDir.z * 6.5
            );
            this.spawnShockwave(
              _v2,
              this.titanBullRushDir,
              4.2,
              34.0,
              0.38,
              this.titanHardened ? '#bae6fd' : '#f8fafc',
              false
            );
            this.audio.playTitanFootstep(1.25);
          }

          // Check contact with Sparring Titan
          let caught = false;
          if (this.sparringActive && this.sparringState === 'idle') {
            const dSp = Math.hypot(this.sparringPos.x - this.pos.x, this.sparringPos.z - this.pos.z);
            if (dSp <= 17.0) {
              caught = true;
              this.titanTackleVictimType = 'sparring';
              this.titanTacklePos.copy(this.sparringPos);
              this.sparringState = 'pinned';
              this.sparringTimer = 0;
              this.sparringYaw = this.playerYaw + Math.PI;
            }
          }
          // Check contact with any alive Mindless Titan
          if (!caught) {
            for (let mi = 0; mi < this.mindlessTitans.length; mi++) {
              const mt = this.mindlessTitans[mi];
              if (mt.aiState === 'dying' || mt.aiState === 'dead') continue;
              const d = Math.hypot(mt.pos.x - this.pos.x, mt.pos.z - this.pos.z);
              if (d <= 14.5 + mt.scale * 2.5) {
                caught = true;
                this.titanTackleVictimType = 'mindless';
                this.titanTackleMindlessId = mt.id;
                this.titanTacklePos.copy(mt.pos);
                mt.aiState = 'stunned';
                mt.stunTimer = 4.0;
                break;
              }
            }
          }
          if (caught) {
            this.titanAttackAction = 'tackleMount';
            this.titanAttackTimer = 0;
            this.titanAttackDur = 3.1;
            this.titanTacklePunch1Fired = false;
            this.titanTacklePunch2Fired = false;
            this.titanTackleSlamFired = false;
            this.pos.set(this.titanTacklePos.x, 0, this.titanTacklePos.z);
            this.vel.set(0, 0, 0);
            this.audio.playTitanFootstep(2.0);
            this.spawnShockwave(this.titanTacklePos, _worldUp, 4.5, 42.0, 0.62, this.titanHardened ? '#7dd3fc' : '#e7d7be');
            this.spawnTitanDebrisBurst(this.titanTacklePos, 18, 0.95);
            for (let k = 0; k < 14; k++) {
              this.spawnSprite(this.dustSprites, this.titanTacklePos, _worldUp, 20, 8 + Math.random() * 8, 4.0, 14.0, 1.15, 0.65);
            }
            this.camShake = Math.max(this.camShake, 1.25);
          } else if (this.titanBullRushTimer <= 0) {
            this.titanAttackAction = 'none';
            this.titanAttackTimer = 0;
            this.vel.set(0, 0, 0);
          }
        } else if (this.titanAttackAction === 'tackleMount') {
          this.pos.set(this.titanTacklePos.x, 0, this.titanTacklePos.z);
          this.vel.set(0, 0, 0);
          if (!this.titanTacklePunch1Fired && atkProg >= 0.18) {
            this.titanTacklePunch1Fired = true;
            this.titan.rightHandSocket.getWorldPosition(_v1);
            this.audio.playTitanFootstep(1.5);
            this.spawnShockwave(_v1, _worldUp, 1.8, 18.0, 0.42, '#f8fafc');
            this.spawnBloodDrop(_v1, 7, 2.5);
            this.camShake = Math.max(this.camShake, 0.78);
          }
          if (!this.titanTacklePunch2Fired && atkProg >= 0.45) {
            this.titanTacklePunch2Fired = true;
            this.titan.leftHandSocket.getWorldPosition(_v1);
            this.audio.playTitanFootstep(1.65);
            this.spawnShockwave(_v1, _worldUp, 2.0, 20.0, 0.45, '#f8fafc');
            this.spawnBloodDrop(_v1, 8, 2.8);
            this.camShake = Math.max(this.camShake, 0.88);
          }
          if (!this.titanTackleSlamFired && atkProg >= 0.78) {
            this.titanTackleSlamFired = true;
            _v1.set(this.titanTacklePos.x, 2.2, this.titanTacklePos.z);
            this.audio.playTitanFootstep(2.2);
            this.spawnShockwave(
              _v1,
              _worldUp,
              4.0,
              38.0,
              0.72,
              this.titanHardened ? '#7dd3fc' : '#fef08a'
            );
            this.camShake = Math.max(this.camShake, this.titanHardened ? 1.7 : 1.35);
            if (this.titanTackleVictimType === 'sparring') {
              if (this.sparringMode === 'iceFace') {
                this.shatterSparringIceMask();
                this.sparringMode = 'normal';
              }
              if (this.titanHardened) {
                // Hardened (T) Slamdown: shatters face & exposes hanging tongue!
                this.sparringFaceDamaged = true;
                this.spawnBloodDrop(_v1, 20, 4.2);
                for (let s = 0; s < 10; s++) {
                  this.spawnSprite(this.titanSteamSprites, _v1, _worldUp, 12, 8 + Math.random() * 8, 2.6, 14, 2.0, 0.7);
                }
                for (let k = 0; k < 14; k++) {
                  this.spawnSprite(this.blueSparkSprites, _v1, _worldUp, 24, 10 + Math.random() * 12, 0.9, 0.2, 0.55, 1.0);
                }
                this.setHardeningMsg('Slamdown متصلّب (T): انفجر الوجه وظهر اللسان!');
              } else {
                // Normal Slamdown: heavy damage WITHOUT ruining face or showing tongue!
                this.sparringFaceDamaged = false;
                this.spawnBloodDrop(_v1, 7, 2.4);
                this.setHardeningMsg('Slamdown عادي: ضرر قوي بدون تفجير الوجه!');
              }
              this.sparringState = 'shoving';
              this.sparringTimer = 0;
            } else if (this.titanTackleVictimType === 'mindless' && this.titanTackleMindlessId !== null) {
              const mt = this.mindlessTitans.find((m) => m.id === this.titanTackleMindlessId);
              if (mt && mt.aiState !== 'dead') {
                this.spawnBloodDrop(_v1, this.titanHardened ? 20 : 8, 3.2);
              }
            }
          }
          if (atkProg >= 0.9) {
            // Immediately shoved off with both hands after Slamdown!
            const backX = Math.sin(this.playerYaw);
            const backZ = Math.cos(this.playerYaw);
            this.titanAttackAction = 'shovedOff';
            this.titanAttackTimer = 0;
            this.titanAttackDur = 0.78;
            this.vel.set(backX * 36.0, 11.5, backZ * 36.0);
            this.grounded = false;
            this.audio.playTitanSteamBurst();
            _v1.set(this.titanTacklePos.x, 8.5, this.titanTacklePos.z);
            this.spawnShockwave(_v1, _worldUp, 3.0, 32.0, 0.52, '#f8fafc', true);
            for (let s = 0; s < 10; s++) {
              this.spawnSprite(
                this.titanSteamSprites,
                _v1,
                _v3.set(backX, 0.55, backZ).normalize(),
                18,
                10 + Math.random() * 8,
                2.8,
                12.0,
                0.7,
                0.48
              );
            }
            if (this.titanTackleVictimType === 'mindless' && this.titanTackleMindlessId !== null) {
              const mt = this.mindlessTitans.find((m) => m.id === this.titanTackleMindlessId);
              if (mt && mt.aiState !== 'dead') {
                if (this.titanHardened) {
                  this.killMindlessTitan(mt, true);
                } else {
                  mt.aiState = 'stunned';
                  mt.stunTimer = 3.2;
                }
              }
            }
            this.titanTackleVictimType = 'none';
            this.titanTackleMindlessId = null;
          }
        } else if (this.titanAttackAction === 'armoredCharge') {
          this.armoredChargeTimer = Math.max(0, this.armoredChargeTimer - dt);
          let curYaw = Math.atan2(-this.armoredChargeDir.x, -this.armoredChargeDir.z);
          const keyTurn = (this.keys['KeyA'] ? 1 : 0) - (this.keys['KeyD'] ? 1 : 0);
          curYaw += keyTurn * 1.9 * dt;
          this.armoredChargeDir.set(-Math.sin(curYaw), 0, -Math.cos(curYaw)).normalize();
          const chargeSpeed = 48.0;
          this.pos.x += this.armoredChargeDir.x * chargeSpeed * dt;
          this.pos.z += this.armoredChargeDir.z * chargeSpeed * dt;
          this.playerYaw = curYaw;
          this.camShake = Math.max(this.camShake, 0.56);

          this.armoredChargeTrailTimer -= dt;
          if (this.armoredChargeTrailTimer <= 0) {
            this.armoredChargeTrailTimer = 0.025;
            const sideX = Math.cos(curYaw);
            const sideZ = -Math.sin(curYaw);
            const rearX = -this.armoredChargeDir.x;
            const rearZ = -this.armoredChargeDir.z;
            this.titan.root.updateMatrixWorld(true);
            this.titan.rightHandSocket.getWorldPosition(_v2);
            this.spawnSprite(this.titanSteamSprites, _v2, _v3.set(rearX, 0.2, rearZ).normalize(), 38, 18, 2.8, 11.5, 0.65, 0.58);
            this.titan.leftHandSocket.getWorldPosition(_v2);
            this.spawnSprite(this.titanSteamSprites, _v2, _v3.set(rearX, 0.12, rearZ).normalize(), 34, 16, 2.4, 9.5, 0.55, 0.48);
            for (const s of [-1, 1]) {
              _v2.set(this.pos.x + sideX * s * 5.8 + rearX * 3.5, 0.9, this.pos.z + sideZ * s * 5.8 + rearZ * 3.5);
              this.spawnSprite(this.dustSprites, _v2, _worldUp, 22, 12 + Math.random() * 8, 5.2, 18.0, 1.15, 0.68);
              _v2.set(this.pos.x + sideX * s * 7.8 + rearX * 4.0, 21.0, this.pos.z + sideZ * s * 7.8 + rearZ * 4.0);
              this.spawnSprite(this.titanSteamSprites, _v2, _v3.set(rearX, 0.12, rearZ).normalize(), 40, 24, 3.4, 15.0, 0.78, 0.62);
            }
          }
          this.armoredChargeStepTimer -= dt;
          if (this.armoredChargeStepTimer <= 0) {
            this.armoredChargeStepTimer = 0.145;
            _v2.set(this.pos.x, 0.2, this.pos.z);
            this.spawnShockwave(_v2, _worldUp, 4.0, 38.0, 0.52, '#e7d7be');
            this.spawnKickRockBurst(_v2, _v3.set(-this.armoredChargeDir.x, 0.26, -this.armoredChargeDir.z).normalize());
            this.audio.playTitanFootstep(1.85);
          }

          // Breach straight through the breakable masonry wall (yaw-independent)!
          if (this.armoredWallIntact) {
            const dx = this.pos.x - this.armoredWallPos.x;
            const dz = this.pos.z - this.armoredWallPos.z;
            const wYaw = this.armoredWallGroup.rotation.y;
            const cosW = Math.cos(wYaw);
            const sinW = Math.sin(wYaw);
            const localX = dx * cosW - dz * sinW;
            const localZ = dx * sinW + dz * cosW;
            if (Math.abs(localX) <= this.armoredWallHalfW * 0.9 && Math.abs(localZ) <= 16.0) {
              this.shatterBreakableArmoredWall(this.armoredChargeDir);
            }
          }
          // Armored Charge (Z): kills Mindless/Abnormal Titans, knocks them ONTO THEIR BACK & explodes their head!
          for (let mi = 0; mi < this.mindlessTitans.length; mi++) {
            const mt = this.mindlessTitans[mi];
            if (mt.aiState === 'dying' || mt.aiState === 'dead') continue;
            const d = Math.hypot(mt.pos.x - this.pos.x, mt.pos.z - this.pos.z);
            if (d <= 18.0 + mt.scale * 2.5) {
              mt.vel.x += this.armoredChargeDir.x * 52.0;
              mt.vel.z += this.armoredChargeDir.z * 52.0;
              mt.vel.y = Math.max(mt.vel.y, 24.0);
              mt.isFalling = true;
              mt.fallOnBack = true;
              this.killMindlessTitan(mt, true);
              this.spawnArmorShardBurst(mt.pos, 8, 16.0);
            }
          }
          if (this.sparringActive && this.sparringState === 'idle') {
            const dSp = Math.hypot(this.sparringPos.x - this.pos.x, this.sparringPos.z - this.pos.z);
            if (dSp <= 17.5) {
              this.sparringState = 'iceBroken';
              this.sparringTimer = 0;
              this.spawnShockwave(this.sparringPos, _worldUp, 4.0, 38.0, 0.58, '#e7d7be');
              this.spawnArmorShardBurst(this.sparringPos, 10, 18.0);
              this.audio.playArmorShatter(1.2);
              this.setHardeningMsg('اصطدام المدرّع: أسقط العملاق أرضاً!');
            }
          }
          if (this.armoredChargeTimer <= 0) {
            this.titanAttackAction = 'none';
            this.titanAttackTimer = 0;
            this.vel.set(0, 0, 0);
          }
        } else if (
          (this.titanAttackAction === 'armoredSlam' ||
            this.titanAttackAction === 'armoredArmSlamR' ||
            this.titanAttackAction === 'armoredArmSlamL') &&
          !this.titanAttackFxFired &&
          atkProg >= 0.56
        ) {
          this.titanAttackFxFired = true;
          this.titan.root.updateMatrixWorld(true);
          const impactSock =
            this.titanAttackAction === 'armoredSlam'
              ? this.titan.rightFootSocket
              : this.titanAttackAction === 'armoredArmSlamR'
                ? this.titan.rightHandSocket
                : this.titan.leftHandSocket;
          impactSock.getWorldPosition(_v1);
          _v1.y = 0.25;
          this.audio.playGroundSlamQuake();
          this.camShake = Math.max(this.camShake, 2.05);
          this.spawnShockwave(_v1, _worldUp, 5.0, 62.0, 0.78, '#e7d7be');
          this.spawnShockwave(_v1, _worldUp, 3.0, 42.0, 0.58, '#fef08a');
          // Burst massive rock boulders straight UP out of the cracked ground!
          for (let i = 0; i < 24; i++) {
            const ang = (i / 24) * Math.PI * 2 + Math.random() * 0.25;
            const r = 4.5 + Math.random() * 14.0;
            const s = 0.9 + Math.random() * 1.9;
            const mesh = new THREE.Mesh(
              new THREE.BoxGeometry(s, s * (0.85 + Math.random() * 0.6), s),
              new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#78716c' : '#57534e', roughness: 0.92 })
            );
            const pos = new THREE.Vector3(_v1.x + Math.cos(ang) * r, 0.4, _v1.z + Math.sin(ang) * r);
            mesh.position.copy(pos);
            this.scene.add(mesh);
            this.limbDebris.push({
              mesh,
              pos,
              vel: new THREE.Vector3(
                Math.cos(ang) * (10 + Math.random() * 14),
                18 + Math.random() * 20,
                Math.sin(ang) * (10 + Math.random() * 14)
              ),
              rotVel: new THREE.Vector3(
                (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 10
              ),
              age: 0,
              life: 2.8,
            });
          }
          for (let k = 0; k < 20; k++) {
            this.spawnSprite(this.dustSprites, _v1, _worldUp, 22, 12 + Math.random() * 10, 5.2, 18.0, 1.1, 0.72);
          }
          // Ground Slam (C): quadrupeds/crawlers/small die with exploded heads; normal mindless explode legs & crawl!
          for (let mi = 0; mi < this.mindlessTitans.length; mi++) {
            const mt = this.mindlessTitans[mi];
            if (mt.aiState === 'dying' || mt.aiState === 'dead') continue;
            const d = Math.hypot(mt.pos.x - _v1.x, mt.pos.z - _v1.z);
            if (d <= 44.0) {
              const outX = (mt.pos.x - _v1.x) / Math.max(0.1, d);
              const outZ = (mt.pos.z - _v1.z) / Math.max(0.1, d);
              const isQuadruped = mt.species === 'abnormal' && mt.abnormalBehavior === 'quadruped';
              const isSmall = mt.heightMeters <= 13.5;
              if (isQuadruped || isSmall || mt.isCrawling || mt.aiState === 'bellyRecover') {
                mt.vel.x += outX * 28.0;
                mt.vel.z += outZ * 28.0;
                mt.vel.y = Math.max(mt.vel.y, 18.0);
                mt.isFalling = true;
                this.killMindlessTitan(mt, true);
              } else {
                mt.vel.x += outX * 36.0;
                mt.vel.z += outZ * 36.0;
                mt.vel.y = Math.max(mt.vel.y, 24.0);
                mt.isFalling = true;
                this.severMindlessPart(mt, 'leftLowerLeg');
                this.severMindlessPart(mt, 'rightLowerLeg');
                mt.isCrawling = true;
                mt.aiState = 'stunned';
                mt.stunTimer = 2.8;
              }
            }
          }
          if (this.sparringActive && this.sparringState === 'idle') {
            const dSp = Math.hypot(this.sparringPos.x - _v1.x, this.sparringPos.z - _v1.z);
            if (dSp <= 44.0) {
              this.sparringState = 'iceBroken';
              this.sparringTimer = 0;
              this.spawnShockwave(this.sparringPos, _worldUp, 4.0, 38.0, 0.58, '#e7d7be');
              this.spawnArmorShardBurst(this.sparringPos, 10, 18.0);
              this.audio.playArmorShatter(1.1);
              this.setHardeningMsg('خبطة الأرض (C): أطاحت بالعملاق!');
            }
          }
        }

        if (this.titanAttackTimer >= this.titanAttackDur) {
          this.titanAttackAction = 'none';
          this.titanAttackTimer = 0;
          this.titanKickPrevFootValid = false;
          atkProg = 0;
        }
      }
      this.titanNapeOpen = THREE.MathUtils.damp(this.titanNapeOpen, 0, 8, dt);
      this.titan.root.position.copy(this.pos);
      this.titan.root.rotation.y = this.playerYaw;
      const holdSideNow: 'none' | 'left' | 'right' =
        this.targetState === 'grabbed' ? this.targetHeldSide : 'none';
      // Armored Titan: lower-leg armor regrows SILENTLY (no steam/smoke/sound) and PAUSES while either lower leg is missing!
      if (this.titanType === 'armored') {
        const bothLowerLegsIntact =
          this.isTitanIntact('leftLowerLeg') && this.isTitanIntact('rightLowerLeg');
        if (this.armoredLegArmorBroken && bothLowerLegsIntact) {
          this.armoredLegArmorRegen = Math.min(1, this.armoredLegArmorRegen + dt / this.ARMORED_LEG_ARMOR_REGEN_DUR);
          if (this.armoredLegArmorRegen >= 1) {
            this.armoredLegArmorBroken = false;
            this.armoredLegArmorRegen = 0;
            this.setHardeningMsg('تجدّد درع الساقين السفلي! اضغط T لكسره وإتاحة الركض واندفاع (Z).');
          }
        }
        const armoredMouthActive =
          this.titanRoarAbilityTimer > 0 ||
          this.titanAttackAction === 'eatL' ||
          this.titanAttackAction === 'eatR';
        if (armoredMouthActive) {
          this.emitArmoredMouthCornerSmoke(dt);
        }
      }
      // Female Titan jaw/cheek tearing during eating (eatL/eatR) & smooth visible regeneration afterward
      const isFemaleEating =
        this.titanType === 'female' &&
        (this.titanAttackAction === 'eatL' || this.titanAttackAction === 'eatR') &&
        atkProg >= 0.08;
      if (isFemaleEating) {
        this.femaleJawTear = Math.min(1, this.femaleJawTear + dt * 3.4);
        this.femaleJawTearHoldTimer = 2.0;
        if (!this.femaleJawTearBloodFired && atkProg >= 0.18) {
          this.femaleJawTearBloodFired = true;
          this.audio.playNapeFleshRip();
          this.titan.root.updateMatrixWorld(true);
          this.titan.mouthSocket.getWorldPosition(this._titanMouthPos);
          for (let k = 0; k < 12; k++) {
            this.spawnBloodDrop(this._titanMouthPos, 5.2, 2.5);
          }
          for (let k = 0; k < 8; k++) {
            this.spawnSprite(this.titanSteamSprites, this._titanMouthPos, _worldUp, 3.0, 5.2, 1.5, 6.5, 1.3, 0.55);
          }
        }
      } else {
        this.femaleJawTearBloodFired = false;
        const holdingOpenForIntenseRoar =
          this.titanType === 'female' && this.titanRoarIntense && this.titanRoarAbilityTimer > 0.25;
        if (this.titanType === 'female' && this.femaleJawTear > 0 && !holdingOpenForIntenseRoar) {
          if (this.femaleJawTearHoldTimer > 0) {
            this.femaleJawTearHoldTimer = Math.max(0, this.femaleJawTearHoldTimer - dt);
          } else {
            this.femaleJawTear = Math.max(0, this.femaleJawTear - dt * 0.24);
          }
          this.femaleJawTearSteamTimer -= dt;
          if (this.femaleJawTearSteamTimer <= 0) {
            this.femaleJawTearSteamTimer = this.femaleJawTearHoldTimer > 0 ? 0.18 : 0.12;
            this.titan.root.updateMatrixWorld(true);
            this.titan.mouthSocket.getWorldPosition(this._titanMouthPos);
            // Emit wispy healing steam directly from left & right torn cheek corners
            const rightX = Math.cos(this.playerYaw);
            const rightZ = -Math.sin(this.playerYaw);
            for (const s of [-1, 1]) {
              const px = this._titanMouthPos.x + rightX * s * 1.1;
              const pz = this._titanMouthPos.z + rightZ * s * 1.1;
              _v2.set(px, this._titanMouthPos.y + 0.15, pz);
              this.spawnSprite(this.titanSteamSprites, _v2, _worldUp, 1.8, 2.9, 0.9, 4.2, 0.9, 0.45);
            }
          }
        } else if (this.titanType !== 'female') {
          this.femaleJawTear = 0;
          this.femaleJawTearHoldTimer = 0;
        }
      }

      const titanPoseSpeed =
        this.titanAttackAction === 'bullRush'
          ? 48.0
          : this.titanAttackAction === 'armoredCharge'
            ? 46.0
            : Math.hypot(this.vel.x, this.vel.z);
      resetBodyEditsOnRig(this.titan);
      const poseRes = this.titan.updatePose({
        dt,
        time: this.elapsed,
        speed: titanPoseSpeed,
        grounded: this.grounded,
        verticalVel: this.vel.y,
        formationProgress: 1,
        jawTear: this.titanType === 'female' ? this.femaleJawTear : 0,
        rearLegArmorBroken: this.titanType === 'armored' ? this.armoredLegArmorBroken : false,
        rearLegArmorRegen: this.titanType === 'armored' ? this.armoredLegArmorRegen : 0,
        roarAmount:
          this.titanRoarAbilityTimer > 0
            ? Math.sin(Math.min(1, (this.TITAN_ROAR_DURATION - this.titanRoarAbilityTimer) / this.TITAN_ROAR_DURATION) * Math.PI)
            : 0,
        kneelAmount: this.crystalFreezeSeqActive
          ? THREE.MathUtils.clamp(this.crystalFreezeSeqTimer / 0.85, 0, 1)
          : 0,
        napeCutAmount: this.titanNapeOpen,
        decomposeProgress: 0,
        boneDecayProgress: 0,
        airborne: !this.grounded,
        freeFall: this.titanFreeFalling,
        freeFallDive: this.titanFreeFallDive,
        tripping: tripAmt,
        crawling: pen.crawling,
        crawlArms: pen.crawlArms,
        crawlHeightStage: pen.crawlHeightStage,
        crawlArmStateL: pen.crawlArmStateL,
        crawlArmStateR: pen.crawlArmStateR,
        crawlMode: pen.crawlMode,
        canCrawl: pen.canCrawl,
        limping: pen.limping,
        limpSide: pen.limpSide,
        hideHead: inFirst,
        insideView: inInside,
        titanPartStates: tStates,
        titanRegenProgress: tRegens,
        combatMode: this.titanCombatMode,
        blocking: this.titanBlocking,
        attackAction: this.titanAttackAction,
        attackProgress: atkProg,
        holdingSide: holdSideNow,
        holdGripActive: holdSideNow !== 'none',
        faceDamaged: this.titanFaceDamaged,
        hardened: this.titanHardened,
        hardeningProgress: this.titanHardeningAnim,
        // Stage 1 wave creeps 0.0 -> 0.23 (sternum/chest/abs) and STOPS right before nape so player escapes cleanly!
        crystalFreeze:
          this.titanFallCrystalState === 'encased'
            ? THREE.MathUtils.clamp(this.titanFallCrystalProgress / 0.45, 0, 1)
            : this.titanFallCrystalState === 'cracking'
              ? 1.0
              : this.titanFallCrystalState === 'thawing'
                ? THREE.MathUtils.clamp(1 - this.titanFallCrystalTimer / 2.6, 0, 1)
                : this.crystalFreezeSeqActive
                  ? THREE.MathUtils.clamp(
                      (this.crystalFreezeSeqTimer - 0.62) / (this.CRYSTAL_FREEZE_SEQ_DUR - 0.62),
                      0,
                      1
                    ) * this.CRYSTAL_EJECT_WAVE
                  : 0,
      });
      if (this.titan.animJoints) {
        let tAction: string;
        let tUseProgress = false;
        if (this.titanAttackAction !== 'none') {
          tAction = this.titanAttackAction;
          tUseProgress = true;
        } else if (this.titanRoarAbilityTimer > 0) {
          tAction = this.titanType === 'female' && this.titanRoarIntense ? 'roarIntense' : 'roar';
          tUseProgress = true;
        } else if (this.titanBlocking) {
          tAction = 'block';
        } else if (this.titanFreeFallDive) {
          tAction = 'freefall_dive';
        } else if (this.titanFreeFalling) {
          tAction = 'freefall';
        } else if (pen.crawling) {
          if (!pen.canCrawl || pen.crawlMode === 'immobile') tAction = 'crawl_immobile';
          else if (pen.crawlHeightStage === 'belly') tAction = 'crawl_chest';
          else if (pen.crawlMode === 'inchworm') tAction = 'crawl_inchworm';
          else if (pen.crawlMode === 'stumpWalk') tAction = 'crawl_stumpWalk';
          else if (pen.crawlArms === 1) tAction = 'crawl_oneArm';
          else tAction = 'crawl_normal';
        } else if (tripAmt > 0.05) {
          tAction = 'tripping';
        } else if (holdSideNow !== 'none') {
          const moving = titanPoseSpeed > 1.5;
          tAction = moving
            ? holdSideNow === 'left'
              ? 'hold_walkL'
              : 'hold_walkR'
            : holdSideNow === 'left'
              ? 'hold_idleL'
              : 'hold_idleR';
        } else if (pen.limping && titanPoseSpeed > 1.2) {
          tAction = pen.limpSide < 0 ? 'limpL' : 'limpR';
        } else if (titanPoseSpeed > 18) {
          tAction = this.titanCombatMode === 'combat' ? 'sprint' : 'sprint_grab';
        } else if (titanPoseSpeed > 1.5) {
          tAction = this.titanCombatMode === 'combat' ? 'walk_combat' : 'walk';
        } else {
          tAction = this.titanCombatMode === 'combat' ? 'idle_combat' : 'idle';
        }
        const tClip = getCustomAnimationOverride(this.titanType, tAction);
        if (tClip) {
          const isRoar = tAction === 'roar' || tAction === 'roarIntense';
          const tOpts = isRoar
            ? {
                explicitTime:
                  Math.min(1, (this.TITAN_ROAR_DURATION - this.titanRoarAbilityTimer) / this.TITAN_ROAR_DURATION) *
                  tClip.duration,
                fadeDuration: 0.14,
              }
            : tUseProgress
              ? { explicitTime: atkProg * tClip.duration, fadeDuration: 0.12 }
              : { fadeDuration: 0.24 };
          applyClipPoseToRigSmooth(
            tClip,
            dt,
            this.titanType,
            this.titan.animJoints as Record<string, THREE.Object3D | undefined>,
            tOpts
          );
          this.titan.root.updateMatrixWorld(true);
        }
      }

      // Sweeping 3D kick arc ribbon & spiraling air/steam/spark wisps along kicking foot trajectory
      const isHighKickNow = this.titanAttackAction === 'highKick' && atkProg >= 0.18 && atkProg <= 0.80;
      const isRegKickNow =
        (this.titanAttackAction === 'kickL' || this.titanAttackAction === 'kickR') &&
        atkProg >= 0.18 &&
        atkProg <= 0.64;
      const emitKickTrail = isHighKickNow || isRegKickNow;
      if (emitKickTrail) {
        this.titan.root.updateMatrixWorld(true);
        const isLeftLeg = this.titanAttackAction === 'kickL';
        const kneeSock = isLeftLeg
          ? this.titan.partSockets.leftLowerLeg
          : this.titan.partSockets.rightLowerLeg;
        const footSock = isLeftLeg ? this.titan.leftFootSocket : this.titan.rightFootSocket;
        kneeSock.getWorldPosition(_v3);
        footSock.getWorldPosition(_v4);
        if (this.titanHardened) {
          this.titanKickTrail.setColors('#0284c7', '#e0f2fe', isHighKickNow ? 0.96 : 0.82);
        } else {
          this.titanKickTrail.setColors('#cbd5e1', isHighKickNow ? '#fda4af' : '#fef08a', isHighKickNow ? 0.88 : 0.72);
        }
        this.titanKickTrail.update(dt, true, _v3, _v4);
        this.titanKickFxTimer -= dt;
        if (this.titanKickFxTimer <= 0) {
          this.titanKickFxTimer = isHighKickNow ? 0.016 : 0.028;
          if (this.titanKickPrevFootValid) {
            _v2.subVectors(_v4, this.titanKickPrevFootPos);
            if (_v2.lengthSq() > 0.01) {
              _v2.normalize();
              this.spawnSprite(
                this.titanHardened ? this.blueSparkSprites : this.titanSteamSprites,
                _v4,
                _v2,
                this.titanHardened ? 22 : 12,
                this.titanHardened ? 6 : 8,
                this.titanHardened ? 1.4 : 2.6,
                this.titanHardened ? 0.4 : 9.8,
                isHighKickNow ? 0.92 : 0.68,
                isHighKickNow ? 0.36 : 0.3
              );
              if (isHighKickNow && !this.titanHardened) {
                this.spawnSprite(this.sparkSprites, _v4, _v2, 18, 5, 1.35, 0.35, 0.78, 0.28);
              }
              if (isHighKickNow && Math.random() < 0.42) {
                this.spawnShockwave(
                  _v4,
                  _v2,
                  1.4,
                  11.5,
                  0.28,
                  this.titanHardened ? '#7dd3fc' : '#f8fafc'
                );
              }
            }
          }
          this.titanKickPrevFootPos.copy(_v4);
          this.titanKickPrevFootValid = true;
        }
      } else {
        this.titanKickPrevFootValid = false;
        this.titanKickTrail.update(dt, false, _v3, _v4);
      }

      // Fast 10s Titan eye/face regeneration + continuous blood & steam drip while ruined!
      if (this.titanFaceDamaged) {
        this.titanEyeHealTimer = Math.max(0, this.titanEyeHealTimer - dt);
        this.titanFaceBloodTimer -= dt;
        if (this.titanFaceBloodTimer <= 0) {
          this.titanFaceBloodTimer = 0.08;
          this.titan.root.updateMatrixWorld(true);
          this.titan.mouthSocket.getWorldPosition(this._steamEmitPos);
          this.spawnBloodDrop(this._steamEmitPos, 3.0, 0.5);
          this.spawnSprite(
            this.titanSteamSprites,
            this._steamEmitPos,
            _worldUp,
            2.2,
            4.2 + Math.random() * 2.5,
            1.6,
            6.5,
            1.6,
            0.5
          );
        }
        if (this.titanEyeHealTimer <= 0) {
          this.titanFaceDamaged = false;
        }
      }

      // Living seated piloting animation inside the crimson muscular nape room when Inside Person camera is active!
      if (inInside) {
        this.titan.root.updateMatrixWorld(true);
        this.titan.napeSeatSocket.getWorldPosition(this._arcEnd);
        this.scout.root.visible = true;
        this.scout.root.position.copy(this._arcEnd);
        this.scout.root.rotation.y = this.playerYaw; // Facing forward toward Titan's head!
        this.scoutPilotMode = 'inside';
        this.scoutPilotPull = 0;
        this.shifterMarksOpacity = 1.0;
        // Soft steam drifting gently inside the crimson chamber
        this.titanSteamTimer -= dt;
        if (this.titanSteamTimer <= 0) {
          this.titanSteamTimer = 0.22;
          this._steamEmitPos.set(
            this._arcEnd.x + (Math.random() - 0.5) * 1.1,
            this._arcEnd.y + 0.3 + Math.random() * 1.1,
            this._arcEnd.z + (Math.random() - 0.5) * 0.9
          );
          this.spawnSprite(this.titanSteamSprites, this._steamEmitPos, _worldUp, 0.9, 1.8, 0.8, 2.2, 1.4, 0.28);
        }
      } else {
        this.scout.root.visible = false;
        this.scoutPilotMode = 'none';
      }

      // Emit rising white steam & blood ONLY from actively growing Titan parts (never from missing child hands/feet!)
      if (anyRegen) {
        this.titanDamageSteamTimer -= dt;
        if (this.titanDamageSteamTimer <= 0) {
          this.titanDamageSteamTimer = 0.08;
          for (let i = 0; i < tKeys.length; i++) {
            const k = tKeys[i];
            if (this.titanParts[k].state !== 'regenerating' || tWaiting[k]) continue;
            const prog = tRegens[k] ?? 0;
            this.getTitanPartWorldPos(k, this._steamEmitPos);
            this.spawnSprite(
              this.titanSteamSprites,
              this._steamEmitPos,
              _worldUp,
              2.8,
              4.8 + Math.random() * 4.5,
              1.9,
              8.5,
              1.9,
              0.58
            );
            if (prog < 0.6 && Math.random() < 0.45) {
              this.spawnBloodDrop(this._steamEmitPos, 4.5, 2.5);
            }
          }
        }
      }

      // Continuous bloody drips from wrist stumps when BOTH hands are severed while moving/crawling/attacking
      const handMovingNow = titanPoseSpeed > 1.2 || this.titanAttackAction !== 'none';
      if (pen.bothHandsLost && handMovingNow) {
        this.titanHandBloodTimer -= dt;
        if (this.titanHandBloodTimer <= 0) {
          this.titanHandBloodTimer = 0.22;
          this.titan.root.updateMatrixWorld(true);
          if (this.titanParts.leftLowerArm.state !== 'severed') {
            this.titan.leftHandSocket.getWorldPosition(this._steamEmitPos);
            this.spawnBloodDrop(this._steamEmitPos, 3.8, 1.4);
          }
          if (this.titanParts.rightLowerArm.state !== 'severed') {
            this.titan.rightHandSocket.getWorldPosition(this._steamEmitPos);
            this.spawnBloodDrop(this._steamEmitPos, 3.8, 1.4);
          }
        }
      }

      if (poseRes.footstepSide) {
        this.titan.root.updateMatrixWorld(true);
        const isLeftStep = poseRes.footstepSide === 'left';
        const fSock = isLeftStep ? this.titan.leftFootSocket : this.titan.rightFootSocket;
        fSock.getWorldPosition(this._titanFootPos);
        this._titanFootPos.y = 0.08;
        const speedNow = titanPoseSpeed;
        const isTitanSprint = speedNow > 24;
        this.spawnTitanFootprint(this._titanFootPos.x, this._titanFootPos.z, this.playerYaw);
        const footState = isLeftStep ? this.titanParts.leftFoot.state : this.titanParts.rightFoot.state;
        const missingThisFoot = pen.bothFeetLost || footState === 'severed' || footState === 'regenerating';
        if (missingThisFoot) {
          // Leave vivid bloody footprints and blood splatters when walking on severed ankles!
          this.spawnBloodPool(this._titanFootPos.x, this._titanFootPos.z, 2.55);
          for (let b = 0; b < 5; b++) {
            this.spawnBloodDrop(this._titanFootPos, 4.6, 2.2 + Math.random() * 1.4);
          }
        }
        this.spawnShockwave(
          this._titanFootPos,
          _worldUp,
          isTitanSprint ? 2.2 : 1.8,
          isTitanSprint ? 18.0 : 13.5,
          0.52,
          missingThisFoot ? '#9f1239' : '#d6c5ad'
        );
        const dustCount = isTitanSprint ? 12 : 8;
        for (let i = 0; i < dustCount; i++) {
          this.spawnSprite(
            this.dustSprites,
            this._titanFootPos,
            _worldUp,
            isTitanSprint ? 17 : 13,
            (isTitanSprint ? 6.0 : 4.5) + Math.random() * 5.5,
            2.2,
            isTitanSprint ? 9.5 : 7.8,
            1.25,
            isTitanSprint ? 0.68 : 0.58
          );
        }
        this.audio.playTitanFootstep(Math.min(1.5, speedNow / 20 + 0.42));
        this.camShake = Math.max(this.camShake, isTitanSprint ? 0.6 : 0.42);
      }
    } else if (phase === 'napePeek') {
      // G key: partial nape exit! Legs tucked INSIDE nape flesh, body facing Titan's head, eyes wide OPEN!
      // Titan KEEPS lost limbs, crawling posture on the ground, AND continues regenerating while player peeks!
      const inInside = this.camViewMode === 'inside';
      this.titanNapeOpen = THREE.MathUtils.damp(this.titanNapeOpen, 1, 7.5, dt);
      const tKeys = Object.keys(this.titanParts) as TitanPartKey[];
      const tStates: Partial<Record<TitanPartKey, PartState>> = {};
      const tRegens: Partial<Record<TitanPartKey, number>> = {};
      const tWaiting: Partial<Record<TitanPartKey, boolean>> = {};
      for (let i = 0; i < tKeys.length; i++) {
        const k = tKeys[i];
        const st = this.titanParts[k].state;
        tStates[k] = st;
        if (st === 'regenerating') {
          tWaiting[k] = this.isTitanPartWaitingForParent(k);
        }
      }
      for (let i = 0; i < tKeys.length; i++) {
        const k = tKeys[i];
        if (this.titanParts[k].state !== 'regenerating') continue;
        if (tWaiting[k]) {
          tRegens[k] = 0;
          continue;
        }
        const partRegenDur = this.getTitanPartRegenDuration();
        const next = (this.titanRegenTimers[k] ?? 0) + dt;
        this.titanRegenTimers[k] = next;
        tRegens[k] = THREE.MathUtils.clamp(next / partRegenDur, 0, 1);
        if (next >= partRegenDur) {
          this.titanParts[k].hp = this.titanParts[k].maxHp;
          this.titanParts[k].state = 'ok';
          delete this.titanRegenTimers[k];
        }
      }
      if (this.titanType === 'armored') {
        const bothLowerLegsIntact =
          this.isTitanIntact('leftLowerLeg') && this.isTitanIntact('rightLowerLeg');
        if (this.armoredLegArmorBroken && bothLowerLegsIntact) {
          this.armoredLegArmorRegen = Math.min(1, this.armoredLegArmorRegen + dt / this.ARMORED_LEG_ARMOR_REGEN_DUR);
          if (this.armoredLegArmorRegen >= 1) {
            this.armoredLegArmorBroken = false;
            this.armoredLegArmorRegen = 0;
          }
        }
      }
      const peekPen = this.getTitanMovePenalty();

      this.titan.root.position.copy(this.pos);
      this.titan.root.rotation.y = this.playerYaw;
      this.titan.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: 0,
        napeCutAmount: this.titanNapeOpen,
        decomposeProgress: 0,
        boneDecayProgress: 0,
        eyesOpenOverride: true,
        hideHead: this.camViewMode === 'first',
        insideView: inInside,
        crawling: peekPen.crawling,
        crawlArms: peekPen.crawlArms,
        crawlHeightStage: peekPen.crawlHeightStage,
        crawlArmStateL: peekPen.crawlArmStateL,
        crawlArmStateR: peekPen.crawlArmStateR,
        crawlMode: peekPen.crawlMode,
        canCrawl: peekPen.canCrawl,
        limping: peekPen.limping,
        limpSide: peekPen.limpSide,
        rearLegArmorBroken: this.titanType === 'armored' ? this.armoredLegArmorBroken : false,
        rearLegArmorRegen: this.titanType === 'armored' ? this.armoredLegArmorRegen : 0,
        titanPartStates: tStates,
        titanRegenProgress: tRegens,
        holdingSide: this.targetState === 'grabbed' ? this.targetHeldSide : 'none',
        holdGripActive: this.targetState === 'grabbed',
        faceDamaged: this.titanFaceDamaged,
      });
      const peekAction = peekPen.crawling
        ? !peekPen.canCrawl || peekPen.crawlMode === 'immobile'
          ? 'crawl_immobile'
          : peekPen.crawlHeightStage === 'belly'
            ? 'crawl_chest'
            : peekPen.crawlMode === 'inchworm'
              ? 'crawl_inchworm'
              : peekPen.crawlMode === 'stumpWalk'
                ? 'crawl_stumpWalk'
                : peekPen.crawlArms === 1
                  ? 'crawl_oneArm'
                  : 'crawl_normal'
        : this.targetState === 'grabbed'
          ? this.targetHeldSide === 'left'
            ? 'hold_idleL'
            : 'hold_idleR'
          : this.titanCombatMode === 'combat'
            ? 'idle_combat'
            : 'idle';
      this.applyTitanCustomClip(peekAction, this.elapsed, false, 0, true);
      if (this.titanFaceDamaged) {
        this.titanEyeHealTimer = Math.max(0, this.titanEyeHealTimer - dt);
        this.titanFaceBloodTimer -= dt;
        if (this.titanFaceBloodTimer <= 0) {
          this.titanFaceBloodTimer = 0.09;
          this.titan.root.updateMatrixWorld(true);
          this.titan.mouthSocket.getWorldPosition(this._steamEmitPos);
          this.spawnBloodDrop(this._steamEmitPos, 2.8, 0.4);
          this.spawnSprite(this.titanSteamSprites, this._steamEmitPos, _worldUp, 2.0, 3.8, 1.5, 5.8, 1.5, 0.46);
        }
        if (this.titanEyeHealTimer <= 0) this.titanFaceDamaged = false;
      }
      this.titan.root.updateMatrixWorld(true);
      this.titan.napeSeatSocket.getWorldPosition(this._titanNapePos);
      this.titan.napePeekSocket.getWorldPosition(this._arcStart);

      this._arcEnd.lerpVectors(this._titanNapePos, this._arcStart, inInside ? 0.0 : this.titanNapeOpen);
      this.scout.root.visible = this.titanNapeOpen > 0.1 || inInside;
      this.scout.root.position.copy(this._arcEnd);
      this.scout.root.rotation.y = this.playerYaw; // Facing straight toward the back of the Titan's head!
      this.scoutPilotMode = inInside ? 'inside' : 'peek';
      this.scoutPilotPull = this.titanNapeOpen;
      this.shifterMarksOpacity = 1.0;

      // Gentle steam rising from the muscular nape chamber
      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0) {
        this.titanSteamTimer = 0.095;
        this.spawnSprite(
          this.titanSteamSprites,
          this._titanNapePos,
          _worldUp,
          2.2,
          4.0 + Math.random() * 2.2,
          1.35,
          5.2,
          1.7,
          0.48
        );
      }
    } else if (phase === 'fallingExit') {
      // Mid-air G exit: player clings out of nape slit while Titan plummets & lower legs blow off on slam!
      const tKeys = Object.keys(this.titanParts) as TitanPartKey[];
      const tStates: Partial<Record<TitanPartKey, PartState>> = {};
      const tRegens: Partial<Record<TitanPartKey, number>> = {};
      for (let i = 0; i < tKeys.length; i++) {
        const k = tKeys[i];
        tStates[k] = this.titanParts[k].state;
        if (this.titanParts[k].state === 'regenerating') {
          tRegens[k] = this.isTitanPartWaitingForParent(k)
            ? 0
            : THREE.MathUtils.clamp((this.titanRegenTimers[k] ?? 0) / this.getTitanPartRegenDuration(), 0, 1);
        }
      }
      this.titanNapeOpen = THREE.MathUtils.damp(this.titanNapeOpen, 1, 9, dt);
      if (this.titanFallImpacted) {
        this.titanFallImpactTimer += dt;
        this.titanLegBuckle = THREE.MathUtils.clamp(this.titanFallImpactTimer / 0.28, 0, 1);
      }
      this.titan.root.position.copy(this.pos);
      this.titan.root.rotation.y = this.playerYaw;
      const fallPen = this.getTitanMovePenalty();
      this.titan.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: this.titanFallImpacted,
        verticalVel: this.vel.y,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: 0,
        napeCutAmount: this.titanNapeOpen,
        decomposeProgress: 0,
        boneDecayProgress: 0,
        airborne: !this.titanFallImpacted,
        freeFall: !this.titanFallImpacted,
        freeFallDive: 0.45,
        legBuckle: this.titanLegBuckle,
        crawling: this.titanFallImpacted && fallPen.crawling,
        crawlArms: fallPen.crawlArms,
        crawlHeightStage: fallPen.crawlHeightStage,
        crawlArmStateL: fallPen.crawlArmStateL,
        crawlArmStateR: fallPen.crawlArmStateR,
        crawlMode: fallPen.crawlMode,
        canCrawl: fallPen.canCrawl,
        rearLegArmorBroken: this.titanType === 'armored' ? this.armoredLegArmorBroken : false,
        rearLegArmorRegen: this.titanType === 'armored' ? this.armoredLegArmorRegen : 0,
        titanPartStates: tStates,
        titanRegenProgress: tRegens,
      });
      if (this.titanFallImpacted) {
        this.applyTitanCustomClip('legBuckle', 0, true, this.titanLegBuckle);
      } else {
        this.applyTitanCustomClip('freefall_dive', this.elapsed);
      }
      this.titan.root.updateMatrixWorld(true);
      this.titan.napePeekSocket.getWorldPosition(this._arcStart);
      this.titan.napeSocket.getWorldPosition(this._titanNapePos);
      this.scout.root.visible = true;
      this.scout.root.position.copy(this._arcStart);
      this.scout.root.rotation.y = this.playerYaw; // Facing Titan's head!
      this.scoutPilotMode = 'peek';
      this.scoutPilotPull = 1.0;
      this.shifterMarksOpacity = 1.0;

      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0) {
        this.titanSteamTimer = 0.05;
        this.spawnSprite(this.titanSteamSprites, this._titanNapePos, _worldUp, 4.0, 6.5, 2.2, 9.5, 2.2, 0.65);
      }
      // Only jump out automatically on impact if player pressed F; otherwise allow pressing G to re-enter crawling Titan!
      if (this.titanFallImpacted && this.titanWaitForLandJump && this.titanFallImpactTimer >= 0.45) {
        this.titanWaitForLandJump = false;
        this.carcassPartStates = this.snapshotTitanCarcassParts();
        this.carcassCrawling = fallPen.crawling;
        this.carcassCrawlArms = fallPen.crawlArms;
        this.carcassRearLegArmorBroken = this.armoredLegArmorBroken;
        this.carcassRearLegArmorRegen = this.armoredLegArmorRegen;
        this.titanPhase = 'emerging';
        this.titanPhaseTimer = 0.65;
        this.titanCarcassPos.copy(this.pos);
        this.titanCarcassYaw = this.playerYaw;
        this.exitEmergeFired = true;
        this.pushHud();
      }
    } else if (phase === 'explodeExit') {
      // Catastrophic FreeFall explosion remains: ONLY Head + Upper Torso!
      // Player looks at Titan head, pulls torso up, pulls legs out, then jumps free!
      const t = this.titanPhaseTimer;
      const cutOpen = THREE.MathUtils.clamp(t / 0.45, 0, 1);
      this.titan.root.position.copy(this.titanCarcassPos);
      this.titan.root.rotation.y = this.titanCarcassYaw;
      this.titan.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: 1,
        napeCutAmount: cutOpen,
        decomposeProgress: 0,
        boneDecayProgress: 0,
        exploded: true,
      });
      this.applyTitanCustomClip('death', 0, true, 1);
      this.titan.root.updateMatrixWorld(true);
      this.titan.napeSeatSocket.getWorldPosition(this._titanNapePos);
      this.titan.napePeekSocket.getWorldPosition(this._arcEnd);
      this.titan.exitSocket.getWorldPosition(this._arcStart);

      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0) {
        this.titanSteamTimer = 0.045;
        this.spawnSprite(this.titanSteamSprites, this._titanNapePos, _worldUp, 6.0, 7.5 + Math.random() * 5, 3.2, 14.0, 3.0, 0.72);
      }
      if (t < 0.45) {
        this.pos.copy(this._titanNapePos);
        this.vel.set(0, 0, 0);
        this.grounded = false;
        this.scout.root.visible = true;
        this.scout.root.position.copy(this.pos);
        this.scout.root.rotation.y = this.titanCarcassYaw;
        this.scoutPilotMode = 'inside';
        this.scoutPilotPull = 0;
        this.shifterMarksOpacity = 1.0;
      } else if (t >= 0.45 && t < 1.35) {
        const pull = THREE.MathUtils.clamp((t - 0.45) / 0.9, 0, 1);
        const ease = pull * pull * (3 - 2 * pull);
        this.pos.lerpVectors(this._titanNapePos, this._arcEnd, ease);
        this.vel.set(0, 0, 0);
        this.grounded = false;
        this.scout.root.visible = true;
        this.scout.root.position.copy(this.pos);
        this.scout.root.rotation.y = this.titanCarcassYaw; // Eyes fixed on Titan head!
        this.scoutPilotMode = 'emerge';
        this.scoutPilotPull = ease;
        this.shifterMarksOpacity = 1.0;
      } else if (t >= 1.35 && t < 2.25) {
        const pull = THREE.MathUtils.clamp((t - 1.35) / 0.9, 0, 1);
        const ease = pull * pull * (3 - 2 * pull);
        this.pos.lerpVectors(this._arcEnd, this._arcStart, ease);
        this.vel.set(0, 0, 0);
        this.grounded = false;
        this.scout.root.visible = true;
        this.scout.root.position.copy(this.pos);
        this.scout.root.rotation.y = this.titanCarcassYaw; // Pulls legs out while watching Titan head!
        this.scoutPilotMode = 'emergeLegs';
        this.scoutPilotPull = ease;
        this.shifterMarksOpacity = 1.0;
      }
      if (t >= 2.25) {
        const backX = Math.sin(this.titanCarcassYaw);
        const backZ = Math.cos(this.titanCarcassYaw);
        this.pos.set(this._arcStart.x, Math.max(0.2, this._arcStart.y), this._arcStart.z);
        this.vel.set(backX * 7.2, 8.8, backZ * 7.2);
        this.grounded = false;
        this.scoutPilotMode = 'none';
        this.scoutPilotPull = 0;
        if (this.camViewMode === 'inside') this.camViewMode = 'third';
        this.playerYaw = this.titanCarcassYaw + Math.PI;
        this.scout.root.position.copy(this.pos);
        this.scout.root.rotation.y = this.playerYaw;
        this.scout.root.visible = true;
        this.shifterMarksOpacity = 1.0;
        this.titanPhase = 'cooldown';
        this.titanPhaseTimer = 0;
        this.titanCooldown = this.SHIFTER_REGEN_DURATION;
        this.carcassActive = true;
        this.carcassAge = 0;
        this.carcassNapeCut = 1;
        this.carcassPartStates = this.snapshotTitanCarcassParts();
        this.pushHud();
      }
    } else if (phase === 'kneeling') {
      const p = THREE.MathUtils.clamp(this.titanPhaseTimer / 1.95, 0, 1);
      const kneelEase = p * p * (3 - 2 * p);
      this.titan.root.position.copy(this.titanCarcassPos);
      this.titan.root.rotation.y = this.titanCarcassYaw;
      this.titan.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: this.carcassCrawling ? 0 : kneelEase,
        napeCutAmount: 0,
        decomposeProgress: 0,
        boneDecayProgress: 0,
        crawling: this.carcassCrawling,
        crawlArms: this.carcassCrawlArms,
        rearLegArmorBroken: this.titanType === 'armored' ? this.carcassRearLegArmorBroken : false,
        rearLegArmorRegen: this.titanType === 'armored' ? this.carcassRearLegArmorRegen : 0,
        titanPartStates: Object.keys(this.carcassPartStates).length > 0 ? this.carcassPartStates : undefined,
        holdingSide: this.carcassHoldMode && !this.carcassArmSnapped ? this.carcassHoldSide : 'none',
        holdGripActive: this.carcassHoldMode && !this.carcassArmSnapped && this.carcassHoldSide !== 'none',
      });
      if (!this.carcassCrawling) {
        this.applyTitanCustomClip('kneel_exit', 0, true, kneelEase);
      }
      this.titan.root.updateMatrixWorld(true);

      // Massive chest-slam thud & dust shockwave as the Titan collapses flat onto the ground!
      if (!this.collapseImpactFired && p >= 0.72) {
        this.collapseImpactFired = true;
        this.audio.playTitanCollapse();
        this.camShake = Math.max(this.camShake, 1.15);
        this.titan.chestSocket.getWorldPosition(_v1);
        _v1.y = 0.3;
        this.spawnShockwave(_v1, _worldUp, 4.5, 48.0, 0.72, '#d6c8b0');
        for (let k = 0; k < 20; k++) {
          this.spawnSprite(this.dustSprites, _v1, _worldUp, 22, 10 + Math.random() * 10, 4.6, 17.0, 1.4, 0.72);
        }
      }

      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0) {
        this.titanSteamTimer = 0.04;
        for (let i = 0; i < 3; i++) {
          this.pickTitanBodySteamPos(this._steamEmitPos, 3.0);
          this.spawnSprite(
            this.titanSteamSprites,
            this._steamEmitPos,
            _worldUp,
            3.8,
            7.5 + Math.random() * 5.0,
            2.8,
            13.0,
            2.9,
            0.66
          );
        }
      }
      if (this.titanPhaseTimer >= 1.95) {
        this.titanPhase = 'emerging';
        this.titanPhaseTimer = 0;
        this.exitEmergeFired = false;
      }
    } else if (phase === 'emerging') {
      const t = this.titanPhaseTimer;
      const cutOpen = THREE.MathUtils.clamp(t / 0.65, 0, 1);
      this.titan.root.position.copy(this.titanCarcassPos);
      this.titan.root.rotation.y = this.titanCarcassYaw;
      const emergeCrawl = this.shouldCarcassStayCrawling(this.carcassPartStates, this.carcassCrawling);
      this.carcassCrawling = emergeCrawl;
      this.titan.updatePose({
        dt,
        time: this.elapsed,
        speed: 0,
        grounded: true,
        verticalVel: 0,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: emergeCrawl || this.carcassHoldMode || this.titanType === 'armored' ? 0 : 1,
        standHold:
          !emergeCrawl &&
          ((this.carcassHoldMode && !this.carcassArmSnapped) || this.titanType === 'armored'),
        eyesClosedOverride: this.carcassHoldMode || this.titanType === 'armored',
        napeCutAmount: cutOpen,
        decomposeProgress: 0,
        boneDecayProgress: 0,
        legBuckle: this.titanLegBuckle,
        crawling: emergeCrawl,
        crawlArms: this.carcassCrawlArms,
        rearLegArmorBroken: this.titanType === 'armored' ? this.carcassRearLegArmorBroken : false,
        rearLegArmorRegen: this.titanType === 'armored' ? this.carcassRearLegArmorRegen : 0,
        titanPartStates: Object.keys(this.carcassPartStates).length > 0 ? this.carcassPartStates : undefined,
        holdingSide: this.carcassHoldMode && !this.carcassArmSnapped ? this.carcassHoldSide : 'none',
        holdGripActive: this.carcassHoldMode && !this.carcassArmSnapped && this.carcassHoldSide !== 'none',
      });
      const emergeStandHold =
        !emergeCrawl &&
        ((this.carcassHoldMode && !this.carcassArmSnapped) || this.titanType === 'armored');
      if (emergeStandHold) {
        this.applyTitanCustomClip('stand_hold', this.elapsed);
      } else if (!emergeCrawl) {
        this.applyTitanCustomClip('kneel_exit', 0, true, 1);
      }
      this.titan.root.updateMatrixWorld(true);
      this.titan.napeSocket.getWorldPosition(this._titanNapePos);
      this.titan.exitSocket.getWorldPosition(this._arcStart);

      if (!this.exitEmergeFired) {
        this.exitEmergeFired = true;
        this.audio.playNapeFleshRip();
        for (let i = 0; i < 24; i++) {
          this.spawnSprite(
            this.titanSteamSprites,
            this._titanNapePos,
            _worldUp,
            12,
            10 + Math.random() * 12,
            4.0,
            20.0,
            3.6,
            0.78
          );
        }
      }
      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0) {
        this.titanSteamTimer = 0.035;
        // Full-body billowing steam around the entire kneeling Titan + razor-sliced nape!
        for (let i = 0; i < 3; i++) {
          const src =
            i === 0 ? this._titanNapePos : this.pickTitanBodySteamPos(this._steamEmitPos, 3.2);
          this.spawnSprite(
            this.titanSteamSprites,
            src,
            _worldUp,
            i === 0 ? 6.5 : 4.2,
            8.5 + Math.random() * 4.5,
            3.4,
            16.5,
            3.2,
            0.72
          );
        }
      }

      // Stage 1 (0..0.65s): player is visibly revealed seated inside the parting crimson slit!
      this.titan.napeSeatSocket.getWorldPosition(this._titanNapePos);
      this.titan.napePeekSocket.getWorldPosition(this._arcEnd);
      if (t < 0.65) {
        this.pos.copy(this._titanNapePos);
        this.vel.set(0, 0, 0);
        this.grounded = false;
        this.scout.root.visible = cutOpen > 0.12;
        this.scout.root.position.copy(this.pos);
        this.scout.root.rotation.y = this.titanCarcassYaw;
        this.scoutPilotMode = 'inside';
        this.scoutPilotPull = 0;
        this.shifterMarksOpacity = 1.0;
      } else if (t >= 0.65 && t < 1.55) {
        // Stage 2 (0.65s..1.55s): player faces Titan's head & rises clearly OUT with legs tucked inside the crimson flesh!
        const pullLinear = THREE.MathUtils.clamp((t - 0.65) / 0.9, 0, 1);
        const clampedPull = pullLinear * pullLinear * (3 - 2 * pullLinear);
        this.pos.lerpVectors(this._titanNapePos, this._arcEnd, clampedPull);
        this.vel.set(0, 0, 0);
        this.grounded = false;
        this.scout.root.visible = true;
        this.scout.root.position.copy(this.pos);
        this.scout.root.rotation.y = this.titanCarcassYaw; // Eyes fixed straight on Titan's head!
        this.scoutPilotMode = 'emerge';
        this.scoutPilotPull = clampedPull;
        this.shifterMarksOpacity = 1.0;
      } else if (t >= 1.55 && t < 2.35) {
        // Stage 3 (1.55s..2.35s): player pulls legs OUT of the muscular room while looking at Titan's head!
        const pullLinear = THREE.MathUtils.clamp((t - 1.55) / 0.8, 0, 1);
        const clampedPull = pullLinear * pullLinear * (3 - 2 * pullLinear);
        this.pos.lerpVectors(this._arcEnd, this._arcStart, clampedPull);
        this.vel.set(0, 0, 0);
        this.grounded = false;
        this.scout.root.visible = true;
        this.scout.root.position.copy(this.pos);
        this.scout.root.rotation.y = this.titanCarcassYaw;
        this.scoutPilotMode = 'emergeLegs';
        this.scoutPilotPull = clampedPull;
        this.shifterMarksOpacity = 1.0;
      }

      if (t >= 2.35) {
        // Push off & jump cleanly backward/upward off the nape rim!
        const backX = Math.sin(this.titanCarcassYaw);
        const backZ = Math.cos(this.titanCarcassYaw);
        this.pos.set(this._arcStart.x, Math.max(0, this._arcStart.y - 0.35), this._arcStart.z);
        this.vel.set(backX * 9.5, 11.2, backZ * 9.5);
        this.grounded = false;
        this.scoutPilotMode = 'none';
        this.scoutPilotPull = 0;
        if (this.camViewMode === 'inside') this.camViewMode = 'third';
        this.playerYaw = this.titanCarcassYaw + Math.PI;
        this.scout.root.position.copy(this.pos);
        this.scout.root.rotation.y = this.playerYaw;
        this.scout.root.visible = true;
        // Clothes remain intact on Titan exit (only limb loss/regeneration tears clothing!)
        this.shifterMarksOpacity = 1.0;

        this.titanPhase = 'cooldown';
        this.titanPhaseTimer = 0;
        this.titanCooldown = this.SHIFTER_REGEN_DURATION; // 20.0s!
        this.titanSteamTimer = 0;
        this.titanMarkSteamTimer = 0;
        this.carcassActive = true;
        this.carcassAge = 0;
        this.carcassNapeCut = 1;
        this.carcassPartStates = this.snapshotTitanCarcassParts();

        // Ensure all lost non-fatal parts are actively regenerating over 20s!
        const regenKeys: BodyPartKey[] = ['leftArm', 'rightArm', 'leftLeg', 'rightLeg', 'lowerTorso'];
        for (const k of regenKeys) {
          if (this.bodyParts[k].state === 'severed' || this.bodyParts[k].state === 'bandaged') {
            this.bodyParts[k].state = 'regenerating';
            this.regenTimers[k] = 0;
          }
        }
        this.pushHud();
      }
    } else if (phase === 'cooldown') {
      this.titanCooldown = Math.max(0, this.titanCooldown - dt);
      const fracLeft = this.titanCooldown / this.SHIFTER_REGEN_DURATION; // 1 -> 0 over 20s

      // Dense billowing white steam shrouding the ENTIRE player body (head, shoulders, arms, torso, legs, feet)!
      // Clears smoothly over the final ~5s while facial mark steam fades the marks.
      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0) {
        this.titanSteamTimer = 0.045;
        const bodySteamStrength = THREE.MathUtils.clamp((this.titanCooldown - 1.2) / 10.0, 0, 1);
        if (bodySteamStrength > 0.04) {
          const count = bodySteamStrength > 0.5 ? 4 : bodySteamStrength > 0.2 ? 3 : 2;
          for (let i = 0; i < count; i++) {
            const band = i % 3;
            const yOffset =
              band === 0
                ? 0.15 + Math.random() * 0.9 // feet & legs
                : band === 1
                  ? 1.0 + Math.random() * 1.0 // waist, torso & arms
                  : 1.9 + Math.random() * 0.85; // shoulders, neck & head
            const rSpread = band === 1 ? 1.45 : 1.05;
            this._steamEmitPos.set(
              this.pos.x + (Math.random() - 0.5) * rSpread,
              this.pos.y + yOffset,
              this.pos.z + (Math.random() - 0.5) * rSpread
            );
            this.spawnSprite(
              this.titanSteamSprites,
              this._steamEmitPos,
              _worldUp,
              1.6,
              3.2 + Math.random() * 3.8,
              1.25,
              5.8,
              2.15,
              0.66 * bodySteamStrength
            );
          }
        }
      }

      // Wispy steam rising directly from Shifter facial marks (hiding & fading them at end of 20s!)
      this.titanMarkSteamTimer -= dt;
      if (this.titanMarkSteamTimer <= 0 && fracLeft > 0.01) {
        this.titanMarkSteamTimer = 0.1;
        const markStrength = THREE.MathUtils.clamp(fracLeft * 1.8, 0, 0.85);
        this.scout.leftCheekMarkSocket.getWorldPosition(this._cheekPos);
        this.spawnSprite(
          this.titanSteamSprites,
          this._cheekPos,
          _worldUp,
          0.45,
          1.3,
          0.26,
          1.45,
          1.15,
          0.48 * markStrength
        );
        this.scout.rightCheekMarkSocket.getWorldPosition(this._cheekPos);
        this.spawnSprite(
          this.titanSteamSprites,
          this._cheekPos,
          _worldUp,
          0.45,
          1.3,
          0.26,
          1.45,
          1.15,
          0.48 * markStrength
        );
      }

      // Smoothly fade Shifter facial marks all the way down to 0 over the final 6.0s (no abrupt pop!)
      if (this.titanCooldown <= 0) {
        this.shifterMarksOpacity = 0;
        this.titanPhase = 'human';
        this.titanPhaseTimer = 0;
        this.pushHud();
      } else if (this.titanCooldown < 6.0) {
        const t = THREE.MathUtils.clamp(this.titanCooldown / 6.0, 0, 1);
        this.shifterMarksOpacity = t * t * (3 - 2 * t);
      } else {
        this.shifterMarksOpacity = 1.0;
      }
    }

    this.applySkyDarkening();
  }

  private updateTargetScout(dt: number) {
    if (this.role !== 'shifter') {
      this.targetScout.root.visible = false;
      return;
    }
    if (this.targetState === 'eaten') {
      this.targetScout.root.visible = false;
      this.targetRespawnTimer -= dt;
      if (this.targetRespawnTimer <= 0) {
        this.respawnTargetScout();
      }
      return;
    }

    if (this.targetStunTimer > 0) this.targetStunTimer = Math.max(0, this.targetStunTimer - dt);

    if (this.targetState === 'grabbed') {
      const archHolder = this.archivedCarcasses.find((c) => c.holdsTarget && !c.armSnapped);
      const holderRig = archHolder ? archHolder.rig : this.titan;
      const side = archHolder
        ? archHolder.holdSide
        : this.carcassActive && this.carcassHoldMode
          ? this.carcassHoldSide
          : this.targetHeldSide;
      const hSock = side === 'left' ? holderRig.leftHandSocket : holderRig.rightHandSocket;
      holderRig.root.updateMatrixWorld(true);
      hSock.getWorldPosition(this.targetPos);
      this.targetVel.set(0, 0, 0);
      this.targetYaw = holderRig.root.rotation.y + Math.PI;
    } else if (this.targetState === 'thrown') {
      this.targetVel.y -= 36.0 * dt;
      this.targetPos.addScaledVector(this.targetVel, dt);
      if (this.targetPos.y <= 0) {
        this.targetPos.y = 0;
        const hitSpd = Math.abs(this.targetVel.y);
        if (hitSpd > 8) {
          this.targetVel.y *= -0.25;
          this.targetVel.x *= 0.45;
          this.targetVel.z *= 0.45;
          for (let i = 0; i < 6; i++) {
            this.spawnSprite(this.dustSprites, this.targetPos, _worldUp, 8, 3.5, 0.9, 3.8, 0.65, 0.55);
          }
        } else {
          this.targetVel.set(0, 0, 0);
          this.targetState = 'idle';
        }
      }
    }

    this.targetScout.root.visible = true;
    this.targetScout.root.position.copy(this.targetPos);
    this.targetScout.root.rotation.y = this.targetYaw;
    this.targetScout.updatePose({
      dt,
      time: this.elapsed,
      speed: this.targetState === 'thrown' ? this.targetVel.length() : 0,
      grounded: this.targetState === 'idle' && this.targetPos.y <= 0.05,
      sliding: false,
      leftHooked: false,
      rightHooked: false,
      boosting: false,
      megadashing: false,
      dodgeTilt: 0,
      strafeInput: 0,
      forwardInput: 0,
      verticalVel: this.targetVel.y,
      camPitch: 0,
      freeFall: this.targetState === 'thrown',
      freeFallDive: 0,
      airBoosting: false,
      weaponMode: 'swords',
      attackType: 'none',
      attackProgress: 0,
      reloading: false,
      reloadProgress: 0,
      ejectAnim: 0,
      bladeSegments: 8,
      leftBladeSegments: 8,
      rightBladeSegments: 8,
      leftBagBlades: 6,
      rightBagBlades: 6,
      leftSpears: 0,
      rightSpears: 0,
      spearAimTimer: 0,
      spearAimSide: 1,
      spearAimElev: 0,
      spearCharging: false,
      spearRecoil: 0,
      headState: 'ok',
      upperTorsoState: 'ok',
      lowerTorsoState: 'ok',
      leftArmState: 'ok',
      rightArmState: 'ok',
      leftLegState: 'ok',
      rightLegState: 'ok',
      canLeftWeapon: true,
      canRightWeapon: true,
      hopping: false,
      crawling: false,
      lowerTorsoFatalCrawl: false,
      dead: false,
      deathFallProgress: 0,
      legsToppleAngle: 0,
      legsToppleDirX: 0,
      legsToppleDirZ: 0,
      showGear: true,
    });
    if (this.targetScout.animJoints) {
      const tsAction = this.targetState === 'thrown' ? 'freefall' : 'idle';
      const tsClip = getCustomAnimationOverride('human', tsAction);
      if (tsClip) {
        applyClipPoseToRigSmooth(
          tsClip,
          dt,
          'human',
          this.targetScout.animJoints as Record<string, THREE.Object3D | undefined>,
          { fadeDuration: 0.22 }
        );
      }
    }
  }

  private applySkyDarkening() {
    const d = this.titanSkyDark;
    if (d <= 0.005) {
      if (this.scene.background !== this.textures.skyEquirect) {
        this.scene.background = this.textures.skyEquirect;
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.dayFogColor);
        this.scene.fog.density = this.baseFogDensity;
      }
      this.hemiLight.intensity = 1.15;
      this.sunLight.intensity = 1.6;
      return;
    }
    this.skyBlendColor.copy(this.dayBgColor).lerp(this.stormColor, d);
    this.scene.background = this.skyBlendColor;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.dayFogColor).lerp(this.stormColor, d);
      this.scene.fog.density = THREE.MathUtils.lerp(this.baseFogDensity, this.baseFogDensity * 2.35, d);
    }
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.15, 0.14, d);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.6, 0.16, d);
  }

  private pushHud() {
    _v1.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
    const leftDist = this.leftHook.active ? _v1.distanceTo(this.leftHook.anchor) : 0;
    const rightDist = this.rightHook.active ? _v1.distanceTo(this.rightHook.anchor) : 0;
    const anyHook = this.leftHook.active || this.rightHook.active;

    const leftBladeSegments = this.getLeftBladeSegments();
    const rightBladeSegments = this.getRightBladeSegments();
    const canLeftHook = this.canUseLeftHook();
    const canRightHook = this.canUseRightHook();
    const canLeftWeapon = this.canUseLeftWeapon();
    const canRightWeapon = this.canUseRightWeapon();
    const anyAllowedBlade =
      (canLeftWeapon && this.leftBladeDurability > 0) ||
      (canRightWeapon && this.rightBladeDurability > 0);
    const anyAllowedSpear =
      (canLeftWeapon && this.leftSpears > 0) || (canRightWeapon && this.rightSpears > 0);
    const partKeys: BodyPartKey[] = [
      'head',
      'upperTorso',
      'lowerTorso',
      'leftArm',
      'rightArm',
      'leftLeg',
      'rightLeg',
    ];
    let bleedingCount = 0;
    let unbandagedSeveredCount = 0;
    const bodyPartsCopy = {} as BodyPartsMap;
    for (const k of partKeys) {
      const src = this.bodyParts[k];
      bodyPartsCopy[k] = { hp: Math.round(src.hp), maxHp: src.maxHp, state: src.state };
      if (src.state === 'severed') {
        bleedingCount += 1;
        if (k === 'leftArm' || k === 'rightArm' || k === 'leftLeg' || k === 'rightLeg' || k === 'lowerTorso') {
          unbandagedSeveredCount += 1;
        }
      } else if (k === 'lowerTorso' && src.state === 'bandaged') {
        bleedingCount += 1;
      }
    }

    let titanRegenerating = false;
    for (const k of partKeys) {
      if (this.bodyParts[k].state === 'regenerating') {
        titanRegenerating = true;
        break;
      }
    }

    const titanPartKeys: TitanPartKey[] = [
      'head',
      'upperTorso',
      'lowerTorso',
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
    const titanPartsCopy = {} as TitanPartsMap;
    const titanRegenSeconds: Partial<Record<TitanPartKey, number>> = {};
    const titanRegenProgress: Partial<Record<TitanPartKey, number>> = {};
    const titanRegenWaiting: Partial<Record<TitanPartKey, boolean>> = {};
    for (const tk of titanPartKeys) {
      const src = this.titanParts[tk];
      titanPartsCopy[tk] = { hp: Math.round(src.hp), maxHp: src.maxHp, state: src.state };
      if (src.state === 'regenerating') {
        const waiting = this.isTitanPartWaitingForParent(tk);
        titanRegenWaiting[tk] = waiting;
        const partRegenDur = this.getTitanPartRegenDuration();
        const timerVal = this.titanRegenTimers[tk] ?? 0;
        titanRegenProgress[tk] = waiting ? 0 : THREE.MathUtils.clamp(timerVal / partRegenDur, 0, 1);
        titanRegenSeconds[tk] = Math.max(0, Math.ceil(partRegenDur - timerVal));
      }
    }
    const tPen = this.getTitanMovePenalty();

    this.onHud({
      started: this.started,
      role: this.role,
      titanType: this.titanType,
      camViewMode: this.camViewMode,
      titanPhase: this.titanPhase,
      titanHp: Math.round(this.titanHp),
      titanMaxHp: this.getTitanMaxHp(),
      titanCooldown: Number(this.titanCooldown.toFixed(1)),
      titanRegenerating,
      titanFreeFalling: this.titanFreeFalling,
      titanNapePeek: this.titanPhase === 'napePeek',
      titanTripping: this.titanTripTimer > 0,
      titanCrawling: tPen.crawling,
      titanLimping: tPen.limping,
      titanCombatMode: this.titanCombatMode,
      titanBlocking: this.titanBlocking,
      titanWaitForLandJump: this.titanWaitForLandJump,
      yellowFlash: Number(this.yellowFlash.toFixed(3)),
      shifterMarksActive: this.shifterMarksOpacity > 0.1,
      clothesTorn:
        this.clothesTorn ||
        Boolean(
          this.tornParts.leftArm ||
            this.tornParts.rightArm ||
            this.tornParts.leftLeg ||
            this.tornParts.rightLeg ||
            this.tornParts.lowerTorso
        ),
      nearClothingStation: this.nearClothingStation,
      lockEnabled: this.lockEnabled,
      pointerLocked: this.pointerLocked,
      speed: Math.round(this.vel.length()),
      altitude: Math.max(0, Math.round(this.pos.y)),
      gas: 100,
      leftHooked: this.leftHook.active,
      rightHooked: this.rightHook.active,
      leftDist: Math.round(leftDist),
      rightDist: Math.round(rightDist),
      targetInRange: this.aimHasTarget,
      targetIsGround: this.aimIsGround,
      targetDist: Math.round(this.aimDist),
      targetScreenX: this.aimScreenX,
      targetScreenY: this.aimScreenY,
      crosshairX: this.lockEnabled ? 0.5 : this.mouseScreenX,
      crosshairY: this.lockEnabled ? 0.5 : this.mouseScreenY,
      boosting: anyHook && Boolean(this.keys['Space']),
      megadashing: this.megadashTimer > 0,
      dodging: this.dodgeTimer > 0,
      sliding: this.sliding,
      grounded: this.grounded,
      weaponMode: this.weaponMode,
      bladeSegments: this.getBladeSegments(),
      leftBladeSegments,
      rightBladeSegments,
      bladeBroken: !anyAllowedBlade,
      bladesEjected: !anyAllowedBlade,
      leftBagBlades: this.leftBagBlades,
      rightBagBlades: this.rightBagBlades,
      leftSpears: this.leftSpears,
      rightSpears: this.rightSpears,
      spearsEmpty: !anyAllowedSpear,
      reloadingBlades: this.reloadingBlades,
      attacking: this.attackType !== 'none',
      nearResupply: this.nearResupply,
      nearMedStation: this.nearMedStation,
      dummyHits: this.dummyHits,
      dummyHitFlash: this.dummyHitFlash,
      hp: Math.round(this.hp),
      bleeding: bleedingCount > 0,
      bleedingCount,
      unbandagedSeveredCount,
      dead: this.dead,
      deathCause: this.deathCause,
      crawling: this.isCrawling(),
      lowerTorsoFatalCrawl: this.lowerTorsoFatalCrawl,
      hopping: this.isHopping(),
      canLeftHook,
      canRightHook,
      canLeftWeapon,
      canRightWeapon,
      bodyParts: bodyPartsCopy,
      titanParts: titanPartsCopy,
      titanRegenSeconds,
      titanRegenProgress,
      titanRegenWaiting,
      titanKickCooldownL: Number(this.titanKickCooldownL.toFixed(1)),
      titanKickCooldownR: Number(this.titanKickCooldownR.toFixed(1)),
      titanHoldingTarget: this.targetState === 'grabbed' ? this.targetHeldSide : 'none',
      titanTargetNear:
        this.role === 'shifter' &&
        this.targetState === 'idle' &&
        Math.hypot(this.pos.x - this.targetPos.x, this.pos.z - this.targetPos.z) <= 16.0,
      titanTargetAlive: this.targetState !== 'eaten',
      titanCarcassHoldTimer:
        this.carcassActive && this.carcassHoldMode
          ? Math.max(0, Number((this.CARCASS_HOLD_DURATION - this.carcassAge).toFixed(1)))
          : 0,
      playerGrabbed: this.playerGrabbed,
      playerGrabHasBlade: this.playerGrabHasBlade,
      playerGrabHasSpear: this.playerGrabHasSpear,
      playerGrabQteCount: this.playerGrabQteCount,
      playerGrabQteTotal: this.getCurrentGrabQteTotal(),
      playerGrabQteKey: this.playerGrabQteKey,
      playerGrabQteX: this.playerGrabQteX,
      playerGrabQteY: this.playerGrabQteY,
      playerGrabTrapTimer: Number(this.playerGrabTrapTimer.toFixed(1)),
      playerGrabTrapDuration: this.PLAYER_GRAB_TRAP_DURATION,
      titanFaceDamaged: this.titanFaceDamaged,
      titanEyeHealTimer: Number(this.titanEyeHealTimer.toFixed(1)),
      titanEyeHealDuration: this.TITAN_EYE_HEAL_DURATION,
      titanHardened: this.titanHardened,
      titanHardeningTimer: Number(this.titanHardeningTimer.toFixed(1)),
      titanHardeningDuration: this.TITAN_HARDENING_DURATION,
      titanHardeningBlockMsg: this.titanHardeningBlockMsg,
      titanRoarCooldown: Number(this.titanRoarCooldown.toFixed(1)),
      titanRoarActive: this.titanRoarAbilityTimer > 0,
      titanRoarDistort: Number(this.titanRoarDistort.toFixed(2)),
      armoredLegArmorBroken: this.armoredLegArmorBroken,
      armoredLegArmorRegen: Number(this.armoredLegArmorRegen.toFixed(2)),
      mindlessArenaActive: this.mindlessArenaActive,
      mindlessCount: (() => {
        let c = 0;
        for (let i = 0; i < this.mindlessTitans.length; i++) {
          const st = this.mindlessTitans[i].aiState;
          if (st !== 'dying' && st !== 'dead') c++;
        }
        return c;
      })(),
      pureMindlessCount: (() => {
        let c = 0;
        for (let i = 0; i < this.mindlessTitans.length; i++) {
          const m = this.mindlessTitans[i];
          if (m.species === 'mindless' && m.aiState !== 'dying' && m.aiState !== 'dead') c++;
        }
        return c;
      })(),
      abnormalCount: (() => {
        let c = 0;
        for (let i = 0; i < this.mindlessTitans.length; i++) {
          const m = this.mindlessTitans[i];
          if (m.species === 'abnormal' && m.aiState !== 'dying' && m.aiState !== 'dead') c++;
        }
        return c;
      })(),
      playerGrabIsMindless: this.playerGrabIsMindless,
      playerGrabTimeLeft: this.playerGrabIsMindless
        ? Math.max(0, Number((this.MINDLESS_GRAB_TIME_LIMIT - this.mindlessGrabTimer).toFixed(1)))
        : 0,
      playerGrabTimeLimit: this.MINDLESS_GRAB_TIME_LIMIT,
      titanCrystalStatueActive: this.crystalStatueActive,
      titanCrystalStatueTimer: this.crystalStatueActive
        ? Math.max(0, Number((this.CRYSTAL_STATUE_SOLID_TIME - this.crystalStatueAge).toFixed(1)))
        : 0,
      titanCrystalStatueShattering:
        this.crystalStatueActive && this.crystalStatueAge > this.CRYSTAL_STATUE_SOLID_TIME,
      fps: this.tuning.showFps ? this.measuredFps : 0,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNext() {
    if (this.disposed) return;
    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  }

  private tick = () => {
    if (this.disposed) return;
    if (this.studioPaused) {
      this.lastTs = performance.now();
      this.scheduleNext();
      return;
    }
    const now = performance.now();

    // Respect user FPS limit (0 = unlimited) without ever slowing physics speed
    if (!this.isSoftwareGl && this.tuning.fpsCap > 0 && this.lastRenderTs > 0) {
      const minInterval = 1000 / this.tuning.fpsCap;
      if (now - this.lastRenderTs < minInterval - 1.2) {
        this.scheduleNext();
        return;
      }
    }

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) * 0.001));
    this.lastTs = now;
    this.lastRenderTs = now;
    this.frameCounter++;

    if (this.tuning.showFps) {
      this.fpsAccumTime += rawDt;
      this.fpsFrameCount++;
      if (this.fpsAccumTime >= 0.45) {
        this.measuredFps = Math.round(this.fpsFrameCount / this.fpsAccumTime);
        this.fpsAccumTime = 0;
        this.fpsFrameCount = 0;
        this.hudDirty = true;
      }
    }

    let dt = rawDt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      dt = rawDt * 0.14;
    }
    this.lastAnimDt = dt;
    this.elapsed += dt;

    this.stepPhysics(dt);
    if (this.started) this.updateAimTarget();

    this.syncCustomTitanOverlays();
    this.renderer.render(this.scene, this.camera);

    this.hudTimer += dt;
    if (this.hudDirty || this.hudTimer >= 0.085) {
      this.hudTimer = 0;
      this.hudDirty = false;
      this.pushHud();
    }

    this.scheduleNext();
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    window.removeEventListener(CUSTOM_ANIMS_UPDATED_EVENT, this.onCustomAnimsUpdated);
    window.removeEventListener('storage', this.onStorageChanged);

    this.audio.dispose();
    this.world.dispose();
    this.scout.dispose();
    this.targetScout.dispose();
    this.clearArchivedCarcasses();
    this.attackTitan.dispose();
    this.femaleTitan.dispose();
    this.armoredTitan.dispose();
    this.grabberTitan.dispose();
    this.grabberArmoredTitan.dispose();
    this.sharedDiamondChunkGeo?.dispose();
    this.sharedDiamondChunkPrismGeo?.dispose();
    this.sharedDiamondChunkMat?.dispose();
    this.sharedDiamondChunkBrightMat?.dispose();
    this.frozenTitan.dispose();
    this.frozenFemaleTitan.dispose();
    this.sparringTitan.dispose();
    this.sparringArmoredTitan.dispose();
    this.sparringIceMask.geometry.dispose();
    this.sparringIceMaskMat.dispose();
    this.clearCrystalEnvironment();
    this.clearMindlessTitans();
    this.lightning.dispose();
    this.textures.dispose();
    this.smokeTex.dispose();
    this.sparkTex.dispose();
    this.electricSparkTex.dispose();
    this.realFireTex.dispose();
    this.realSmokeTex.dispose();
    this.blueFlameTex.dispose();
    this.centerTrail.dispose();
    this.leftDrumTrail.dispose();
    this.rightDrumTrail.dispose();
    this.leftSlideTrail.dispose();
    this.rightSlideTrail.dispose();
    this.ffLeftHandTrail.dispose();
    this.ffRightHandTrail.dispose();
    this.ffLeftFootTrail.dispose();
    this.ffRightFootTrail.dispose();
    this.leftBladeTrail.dispose();
    this.rightBladeTrail.dispose();
    this.titanKickTrail.dispose();
    this.fxGeos.forEach((g) => g.dispose());
    this.fxMats.forEach((m) => m.dispose());
    if (this.envMapTexture) {
      this.envMapTexture.dispose();
      this.envMapTexture = null;
    }
    this.scene.environment = null;
    this.renderer.dispose();
    if (canvas.parentElement === this.container) this.container.removeChild(canvas);
  }
}
