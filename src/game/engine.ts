import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OdmAudio } from './audio';
import { TitanLightningSystem } from './lightning';
import { createScoutRig, AttackType, ScoutRig } from './scout';
import { createProceduralTextures, TextureSet } from './textures';
import { createTitanRig, TitanRig } from './titan';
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
  CharacterRole,
  DEFAULT_ODM_TUNING,
  HudSnapshot,
  OdmTuning,
  PartState,
  TitanPhase,
  TowerCollider,
  WeaponMode,
} from './types';
import { buildWorld, WorldBuildResult } from './world';

// Pre-allocated math helpers (zero GC per frame)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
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

const LOCK_SNAP_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.024, 0],
  [-0.024, 0],
  [0, 0.026],
  [0, -0.026],
];

interface HookState {
  active: boolean;
  latched: boolean;
  anchor: THREE.Vector3;
  normal: THREE.Vector3;
  isGround: boolean;
  collider: TowerCollider | null;
  ropeLength: number;
  extendProgress: number;
  travelSpeed: number;
  mesh: THREE.Mesh;
  claw: THREE.Group;
}

interface SoftPuff {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  scale0: number;
  scale1: number;
  startOpacity: number;
  rot: number;
  rotVel: number;
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
}

interface ShockwaveRing {
  active: boolean;
  age: number;
  life: number;
  scale0: number;
  scale1: number;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
}

interface ActiveSpear {
  mesh: THREE.Group;
  flameOuter: THREE.Mesh;
  flameInner: THREE.Mesh;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  dir: THREE.Vector3;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  curveDuration: number;
  curveU: number;
  side: -1 | 1;
  age: number;
  dist: number;
  state: 'charging' | 'flying' | 'stuck';
  chargeTimer: number;
  fuseTimer: number;
  smokeTimer: number;
  sparkTimer: number;
  waveTimer: number;
}

interface EjectedBlade {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
}

interface BloodDrop {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  mesh: THREE.Mesh;
}

interface LimbDebris {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
}

const SPAWN_POS = new THREE.Vector3(0, 0, 58);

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
  private titan!: TitanRig;
  private lightning!: TitanLightningSystem;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private audio = new OdmAudio();

  private isSoftwareGl: boolean;
  private frameId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private hudTimer = 0;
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
  private camFollowDist = 8.4;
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
  private titanPhase: TitanPhase = 'human';
  private titanPhaseTimer = 0;
  private titanCooldown = 0;
  private titanSkyDark = 0;
  private titanLightningTimer = 0;
  private titanSteamTimer = 0;
  private titanMarkSteamTimer = 0;
  private clothesTorn = false;
  private nearClothingStation = false;
  private shifterMarksOpacity = 0;
  private regenTimers: Partial<Record<BodyPartKey, number>> = {};
  private titanCarcassPos = new THREE.Vector3();
  private titanCarcassYaw = 0;
  private biteBloodFired = false;
  private strikeFired = false;
  private formingSoundFired = false;
  private roarFired = false;
  private exitEmergeFired = false;
  private titanFootprints: THREE.Mesh[] = [];
  private footprintCursor = 0;
  private footprintGeo!: THREE.CircleGeometry;
  private footprintMat!: THREE.MeshBasicMaterial;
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
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.2, 1400);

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

    this.titan = createTitanRig();
    this.titan.root.visible = false;
    this.scene.add(this.titan.root);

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
      this.rightBladeTrail.mesh
    );

    this.bladeMaxDurability = this.rollBladeDurability();
    this.leftBladeDurability = this.bladeMaxDurability;
    this.rightBladeDurability = this.bladeMaxDurability;

    this.initSpritePools();
    this.initShockwavePool();
    this.initSpearAssets();
    this.initDamageFxAssets();
    this.bindEvents();
    this.lastTs = performance.now();
    this.pushHud();
    this.scheduleNext();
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
    colorHex = '#e6f4ff'
  ) {
    for (let i = 0; i < this.waves.length; i++) {
      const w = this.waves[i];
      if (!w.active) {
        w.active = true;
        w.age = 0;
        w.life = life;
        w.scale0 = scale0;
        w.scale1 = scale1;
        w.mesh.position.copy(pos);
        _v2.copy(pos).add(dir);
        w.mesh.lookAt(_v2);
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

  public setTuning(next: Partial<OdmTuning>) {
    this.tuning = { ...this.tuning, ...next };
    this.audio.setEnabled(this.tuning.soundEnabled);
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
    return {
      head: { hp: 100, maxHp: 100, state: 'ok' },
      upperTorso: { hp: 100, maxHp: 100, state: 'ok' },
      lowerTorso: { hp: 100, maxHp: 100, state: 'ok' },
      leftArm: { hp: 65, maxHp: 65, state: 'ok' },
      rightArm: { hp: 65, maxHp: 65, state: 'ok' },
      leftLeg: { hp: 65, maxHp: 65, state: 'ok' },
      rightLeg: { hp: 65, maxHp: 65, state: 'ok' },
    };
  }

  public setRole(nextRole: CharacterRole) {
    if (this.role === nextRole) return;
    this.role = nextRole;
    this.resetPlayer();
  }

  private resetTitanState() {
    this.titanPhase = 'human';
    this.titanPhaseTimer = 0;
    this.titanCooldown = 0;
    this.titanSkyDark = 0;
    this.titanLightningTimer = 0;
    this.titanSteamTimer = 0;
    this.titanMarkSteamTimer = 0;
    this.clothesTorn = false;
    this.nearClothingStation = false;
    this.shifterMarksOpacity = 0;
    this.regenTimers = {};
    this.biteBloodFired = false;
    this.strikeFired = false;
    this.formingSoundFired = false;
    this.roarFired = false;
    this.exitEmergeFired = false;
    this.titan.root.visible = false;
    this.scout.root.visible = true;
    this.lightning.clear();
    for (let i = 0; i < this.titanFootprints.length; i++) {
      this.titanFootprints[i].visible = false;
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
    const decal = this.titanFootprints[this.footprintCursor];
    this.footprintCursor = (this.footprintCursor + 1) % this.titanFootprints.length;
    decal.position.set(x, 0.035 + (this.footprintCursor % 5) * 0.002, z);
    decal.rotation.set(0, yaw, 0);
    const s = 0.92 + Math.random() * 0.22;
    decal.scale.set(s * 0.92, 1, s * 1.48);
    decal.visible = true;
  }

  private handleShifterAction() {
    if (this.role !== 'shifter' || this.dead) return;
    if (!this.isPartIntact('head') || !this.isPartIntact('upperTorso')) return;

    if (this.titanPhase === 'human') {
      this.titanPhase = 'biting';
      this.titanPhaseTimer = 0;
      this.biteBloodFired = false;
      this.strikeFired = false;
      this.formingSoundFired = false;
      this.roarFired = false;
      this.titanLightningTimer = 0;
      this.titanSteamTimer = 0;
      this.attackType = 'none';
      this.reloadingBlades = false;
      this.momentumSlideActive = false;
      this.sliding = false;
      this.vel.set(0, Math.min(0, this.vel.y), 0);
      this.audio.playFleshBite();
      this.pushHud();
    } else if (this.titanPhase === 'titan') {
      this.titanPhase = 'kneeling';
      this.titanPhaseTimer = 0;
      this.exitEmergeFired = false;
      this.titanCarcassPos.copy(this.pos);
      this.titanCarcassYaw = this.playerYaw;
      this.vel.set(0, 0, 0);
      this.titanSteamTimer = 0;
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

    // Pre-allocate Titan heavy footprint crater decals
    this.footprintGeo = new THREE.CircleGeometry(1.45, 18);
    this.footprintGeo.rotateX(-Math.PI / 2);
    this.footprintMat = new THREE.MeshBasicMaterial({
      color: '#463f36',
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.fxGeos.push(this.footprintGeo);
    this.fxMats.push(this.footprintMat);
    for (let i = 0; i < 48; i++) {
      const fp = new THREE.Mesh(this.footprintGeo, this.footprintMat);
      fp.visible = false;
      this.scene.add(fp);
      this.titanFootprints.push(fp);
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
      this.hp = Math.min(this.hp, 55);
      return;
    }

    // Arms & Legs
    this.spawnLimbBurst(burstPos, 12, blastDir);
    this.spawnBloodPool(this.pos.x, this.pos.z, 0.95);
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
    this.hp = Math.max(0, this.hp - hpDmg);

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

    if (!this.dead && this.hp <= 0) {
      this.triggerDeath('تضرر قاتل من الانفجار');
    }
    this.pushHud();
  }

  private bandageWounds() {
    this.applyBandages(false);
  }

  private applyBandages(ignoreStation: boolean) {
    if (this.dead || (!ignoreStation && !this.nearMedStation)) return;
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

    // 3. Lower torso bleedout:
    //    - Human mode: fatal rapid bleedout (bandages slow it down).
    //    - Shifter mode: player survives and crawls! Drains gently when not regenerating,
    //      and climbs steadily back up during the 10s post-exit regeneration window.
    const lowerBandaged = this.bodyParts.lowerTorso.state === 'bandaged';
    const lowerRegenerating = this.bodyParts.lowerTorso.state === 'regenerating';
    if (!this.dead && this.lowerTorsoFatalCrawl) {
      if (this.role === 'shifter') {
        if (!lowerRegenerating) {
          this.hp = Math.max(12, this.hp - 3.6 * dt);
        }
      } else {
        const drainRate = lowerBandaged ? 4.8 : 20.0;
        this.hp = Math.max(0, this.hp - drainRate * dt);
        if (this.hp <= 0) {
          this.triggerDeath(
            lowerBandaged ? 'انقطاع الجزء السفلي رغم التضميد' : 'انقطاع الجزء السفلي والنزيف الحاد'
          );
        }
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
      // Drain HP for every unbandaged severed limb (reduced by 40%: 4.2 -> 2.52 HP/s!)
      if (!this.dead && !this.lowerTorsoFatalCrawl) {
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
    this.pos.copy(SPAWN_POS);
    this.vel.set(0, 0, 0);
    this.grounded = true;
    this.sliding = false;
    this.momentumSlideActive = false;
    this.camFollowDist = 8.4;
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
    if (this.dead || this.role !== 'human') return;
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
    if (this.dead || this.lowerTorsoFatalCrawl) return;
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

        // Swept collision check against Dummy, Towers/Walls, and Ground
        let hit = false;
        const samples = 5;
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
          s.fuseTimer = 0.62;
          s.mesh.position.copy(s.pos);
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
        // STUCK state: sizzling blue-green plasma fuse, sparks & rising dark smoke -> RPG BOOM!
        s.fuseTimer -= dt;
        s.sparkTimer -= dt;
        const fuseP = 1 - Math.max(0, s.fuseTimer / 0.62);
        const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * (42 + fuseP * 40) + i);
        s.flameOuter.scale.set(0.7 + pulse * 0.9, 0.7 + pulse * 0.9, 0.85 + pulse * 0.6);
        if (s.sparkTimer <= 0) {
          s.sparkTimer = 0.036;
          this.spawnSprite(this.cyanFlameSprites, s.pos, _worldUp, 4.2, 4.6, 0.7, 1.9, 0.18, 0.98);
          this.spawnSprite(this.blueSparkSprites, s.pos, _worldUp, 11, 6.5, 0.45, 0.06, 0.24, 1.0);
          this.spawnSprite(this.blackSmokeSprites, s.pos, _worldUp, 3.2, 3.6, 0.75, 3.2, 0.72, 0.76);
        }
        // Fuse sizzling flames/sparks already telegraph detonation cleanly without spamming pulsing rings.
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

    if (!this.grounded) {
      // Aerial spin attacks (EXACT 1.0s duration!), driven by the player's actual motion:
      // - Falling downward => TOP -> BOTTOM flip (airVert)
      // - Moving RIGHT -> LEFT => RIGHT -> LEFT horizontal spin (airHorizRL)
      // - Moving LEFT -> RIGHT => LEFT -> RIGHT horizontal spin (airHorizLR)
      this.attackDuration = 1.0;
      _camRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();
      const sideVel = this.vel.x * _camRight.x + this.vel.z * _camRight.z;
      const downVel = -this.vel.y;
      const strafeHeld =
        (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
        (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);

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
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.started) return;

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
    if (e.code === 'KeyF') {
      if (this.role === 'shifter') {
        this.handleShifterAction();
      } else {
        this.bandageWounds();
      }
      return;
    }
    if (this.dead) return;

    const lockedInShifterAnim =
      this.role === 'shifter' &&
      (this.titanPhase === 'biting' ||
        this.titanPhase === 'charging' ||
        this.titanPhase === 'strike' ||
        this.titanPhase === 'forming' ||
        this.titanPhase === 'roaring' ||
        this.titanPhase === 'kneeling' ||
        this.titanPhase === 'emerging');

    if (e.code === 'Space') {
      e.preventDefault();
      if (lockedInShifterAnim) return;
      if (this.role === 'shifter' && this.titanPhase === 'titan') {
        if (this.grounded) {
          this.vel.y = 22.0;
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
        this.sliding = false;
      }
      return;
    }

    if (this.role === 'shifter') {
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
    if (this.lockEnabled && !this.pointerLocked) {
      this.applyPointerLock();
      return;
    }
    if (e.button === 0 && this.role === 'human') {
      if (this.weaponMode === 'spears') this.fireThunderSpear();
      else this.triggerAttack();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 1) this.middleDrag = false;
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

    if (this.lockEnabled) {
      if (this.pointerLocked) {
        this.camYaw -= e.movementX * sens;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch - e.movementY * sens, -1.48, 1.48);
      }
    } else {
      this.updateMouseScreenCoords(e);
      if (this.middleDrag) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.camYaw -= dx * sens * 1.3;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch - dy * sens * 1.3, -1.48, 1.48);
      }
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
    this.middleDrag = false;
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
  }

  // ── Hook Aiming ──
  private updateAimTarget() {
    this.raycaster.far = this.tuning.maxRange;
    this.aimHasTarget = false;
    this.aimIsGround = false;

    const aimX = this.lockEnabled ? 0.5 : this.mouseScreenX;
    const aimY = this.lockEnabled ? 0.5 : this.mouseScreenY;
    const baseNdcX = aimX * 2 - 1;
    const baseNdcY = 1 - aimY * 2;
    const offsets = this.lockEnabled ? LOCK_SNAP_OFFSETS : ([[0, 0]] as const);

    for (let i = 0; i < offsets.length; i++) {
      const [ox, oy] = offsets[i];
      _ndcProbe.set(baseNdcX + ox, baseNdcY + oy);
      this.raycaster.setFromCamera(_ndcProbe, this.camera);
      const hits = this.raycaster.intersectObjects(this.world.hookTargets, false);
      if (hits.length > 0) {
        const hit = hits[0];
        const isGround = Boolean(hit.object.userData.isGround);
        if (i > 0 && isGround) continue;

        _v1.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
        const dist = _v1.distanceTo(hit.point);
        if (dist <= this.tuning.maxRange && dist >= 4.5) {
          this.aimHasTarget = true;
          this.aimIsGround = isGround;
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
    hook.collider = this.aimIsGround
      ? null
      : this.world.colliders.find((c) => c.id === this.aimTargetId) || null;
    hook.anchor.copy(this.aimHitPoint);

    // Smooth curved latch: never violently yank/kill Megadash or freefall momentum!
    if (!wasAnyHookActive) {
      this.hookLatchBlend = 0.0;
      const incomingSpeed = this.vel.length();
      this.hookMomentumBoost = Math.max(0, Math.min(72, incomingSpeed - 65));
    } else {
      this.hookLatchBlend = Math.min(this.hookLatchBlend, 0.45);
    }
    const other = side === -1 ? this.rightHook : this.leftHook;
    if (other.active && hook.anchor.distanceTo(other.anchor) < 1.1) {
      this.camera.getWorldDirection(_camForward);
      _camRight.crossVectors(_camForward, _worldUp).normalize();
      hook.anchor.addScaledVector(_camRight, side * 0.65);
    }
    hook.normal.copy(this.aimHitNormal);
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

  private releaseHook(hook: HookState, playSound: boolean) {
    if (!hook.active) return;
    hook.active = false;
    hook.latched = false;
    hook.collider = null;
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
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) {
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
    this.dodgeTilt = THREE.MathUtils.damp(this.dodgeTilt, 0, 12, dt);

    _camForward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    _camRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();

    // Physical key positions (KeyW works as Z on AZERTY automatically!)
    const vertIn =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const strafeIn =
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);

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
    //  - Hooked (left/right/both): ALWAYS allowed — even while touching the ground!
    //  - Unhooked on ground or low altitude (< 10m): NEVER activates / NEVER flies!
    //  - Unhooked high in the air (>= 10m): gentle 1.2x mid-air gas boost + arched-back pose!
    const gasBoosting =
      this.role === 'human' && spaceHeld && (anyHook || (!this.grounded && this.pos.y >= 10));
    const airBoosting = !anyHook && !this.grounded && gasBoosting;
    const fireCenter = this.megadashTimer > 0 || gasBoosting;
    const fireLeftDrum =
      (this.dodgeTimer > 0 && this.dodgeTilt < -0.1) || (gasBoosting && anyHook && strafeIn > 0);
    const fireRightDrum =
      (this.dodgeTimer > 0 && this.dodgeTilt > 0.1) || (gasBoosting && anyHook && strafeIn < 0);

    // Slide when hooked & on/skimming ground, OR during smooth high-speed landing momentum slide
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && !anyHook && this.momentumSlideActive && horizSpeed <= 18) {
      this.momentumSlideActive = false;
    }
    const groundOrSkim = this.grounded || (anyHook && this.pos.y <= 0.95 && this.vel.y <= 5.0);
    this.sliding =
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
        (this.titanPhase === 'biting' ||
          this.titanPhase === 'charging' ||
          this.titanPhase === 'strike' ||
          this.titanPhase === 'forming' ||
          this.titanPhase === 'roaring' ||
          this.titanPhase === 'kneeling' ||
          this.titanPhase === 'emerging');
      const hasAnyArm = this.isPartIntact('leftArm') || this.isPartIntact('rightArm');
      const crawlingNow = this.isCrawling();
      const hoppingNow = this.isHopping();
      let runSpeed = this.keys['ShiftLeft'] ? 32.0 : 22.0;
      if (this.dead || lockedInShifterAnim) {
        runSpeed = 0;
      } else if (isTitan) {
        runSpeed = this.keys['ShiftLeft'] ? 30.0 : 18.0;
      } else if (this.lowerTorsoFatalCrawl) {
        runSpeed = hasAnyArm ? 4.2 : 0;
      } else if (crawlingNow) {
        runSpeed = hasAnyArm ? 6.8 : 0;
      } else if (hoppingNow) {
        runSpeed = this.keys['ShiftLeft'] ? 16.5 : 12.2;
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
        if (Math.hypot(this.vel.x, this.vel.z) <= Math.max(18, runSpeed * 0.85)) {
          this.momentumSlideActive = false;
        }
      } else {
        // Holding Space on ground NEVER boosts or flies!
        const dampRate = this.dead ? 10 : 20;
        this.vel.x = THREE.MathUtils.damp(this.vel.x, _v1.x * runSpeed, dampRate, dt);
        this.vel.z = THREE.MathUtils.damp(this.vel.z, _v1.z * runSpeed, dampRate, dt);
      }
      this.boostWaveTimer = 0.02;
    } else {
      this.wasOrbiting = false;
      // Unhooked airborne: strong weighty gravity pulls you down cleanly
      const g = this.titanPhase === 'titan' ? 42 : this.tuning.gravity;
      this.vel.y -= g * dt;

      if (this.megadashTimer <= 0 && this.dodgeTimer <= 0) {
        _v1.set(0, 0, 0);
        _v1.addScaledVector(_camForward, vertIn);
        _v1.addScaledVector(_camRight, strafeIn);
        if (_v1.lengthSq() > 0.001) {
          _v1.normalize();
          this.vel.addScaledVector(_v1, 20 * dt);
        }
        // Space WITHOUT a hook ONLY activates HIGH in the air (>= 10m): gentle 1.2x boost!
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
            // Preserve direction boost nudge without accelerating above 1.2x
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

    // ── Custom FreeFall Terminal Speed Control ──
    // Looking straight DOWN (dive = 1.0) => full descent speed (80 m/s)
    // Looking level FORWARD or UP (dive = 0.0, capped at forward) => ~30% slower (56 m/s)!
    const freeFalling =
      !anyHook &&
      !this.grounded &&
      this.megadashTimer <= 0 &&
      this.dodgeTimer <= 0 &&
      this.vel.y < -10 &&
      this.pos.y > 4;
    const freeFallDive = freeFalling ? THREE.MathUtils.clamp(-this.camPitch / 1.15, 0, 1) : 1;

    if (freeFalling) {
      const baseMaxFall = 80;
      const targetMaxFall = THREE.MathUtils.lerp(baseMaxFall * 0.7, baseMaxFall, freeFallDive);
      if (this.vel.y < -targetMaxFall) {
        this.vel.y = THREE.MathUtils.damp(this.vel.y, -targetMaxFall, 5.5, dt);
      }
    }

    // Top-speed cap
    const cap = this.megadashTimer > 0 ? 195 : Math.max(140, this.tuning.maxSpeed);
    const spd = this.vel.length();
    if (spd > cap) {
      this.vel.multiplyScalar(cap / spd);
    }

    this.pos.addScaledVector(this.vel, dt);

    // ── AABB Rectangular Block Collisions ──
    const wasGrounded = this.grounded;
    const prevVelY = this.vel.y;
    this.grounded = false;

    const playerRadius = this.titanPhase === 'titan' ? 2.4 : 0.62;
    const playerHeight = this.titanPhase === 'titan' ? 15.0 : 2.75;

    for (let i = 0; i < this.world.colliders.length; i++) {
      const col: TowerCollider = this.world.colliders[i];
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
          if (!wasGrounded && (Math.hypot(this.vel.x, this.vel.z) > 34 || this.megadashTimer > 0)) {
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

    if (this.pos.y <= 0) {
      this.pos.y = 0;
      if (this.vel.y < 0) {
        if (!wasGrounded && prevVelY < -7) {
          if (this.titanPhase === 'titan') {
            this.audio.playTitanFootstep(1.25);
            this.camShake = Math.max(this.camShake, 0.55);
            _v1.set(this.pos.x, 0.25, this.pos.z);
            this.spawnShockwave(_v1, _worldUp, 2.5, 16.0, 0.55, '#d6c5ad');
            for (let k = 0; k < 10; k++) {
              this.spawnSprite(this.dustSprites, _v1, _worldUp, 14, 5 + Math.random() * 6, 2.2, 7.5, 1.15, 0.62);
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
      // Trigger smooth slide on high-speed or Megadash sky landing; normal speed stops right away!
      if (!wasGrounded && (Math.hypot(this.vel.x, this.vel.z) > 34 || this.megadashTimer > 0)) {
        this.momentumSlideActive = true;
      }
    }

    // Soft open-world boundary
    const maxDist = 290;
    const dOrg = Math.hypot(this.pos.x, this.pos.z + 25);
    if (dOrg > maxDist) {
      const ang = Math.atan2(this.pos.z + 25, this.pos.x);
      this.pos.x = Math.cos(ang) * maxDist;
      this.pos.z = Math.sin(ang) * maxDist - 25;
      this.vel.x *= 0.72;
      this.vel.z *= 0.72;
    }

    // ── Character Orientation: LOCK directly onto crosshair target while charging/aiming Thunder Spears! ──
    const spearCharging = this.activeSpears.some((sp) => sp.state === 'charging');
    let targetYaw = this.camYaw;
    if (this.weaponMode === 'spears' && (spearCharging || this.spearAimTimer > 0)) {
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
    } else if (anyHook && hasAnchor && opposeFactor < 0.65) {
      targetYaw = Math.atan2(-(anchorX - this.pos.x), -(anchorZ - this.pos.z));
    } else if (Math.hypot(this.vel.x, this.vel.z) > 2.2 && !this.lockEnabled) {
      targetYaw = Math.atan2(-this.vel.x, -this.vel.z);
    }
    let yawDiff = targetYaw - this.playerYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.playerYaw += yawDiff * (1 - Math.exp(-(spearCharging ? 32 : 26) * dt));

    this.scout.root.position.copy(this.pos);
    this.scout.root.rotation.y = this.playerYaw;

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
        this.attackType === 'airVert';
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
      this.role === 'human' && !this.dead && dSupply <= this.world.resupplyRadius && this.pos.y <= 4.5;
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
      this.role === 'human' && !this.dead && dMed <= this.world.medStationRadius && this.pos.y <= 4.5;

    // Separate Clothing / Uniform Station proximity check (restores torn clothes!)
    const dWard = Math.hypot(
      this.pos.x - this.world.wardrobePos.x,
      this.pos.z - this.world.wardrobePos.z
    );
    const inWardrobe =
      !this.dead &&
      this.titanPhase !== 'titan' &&
      this.titanPhase !== 'forming' &&
      this.titanPhase !== 'roaring' &&
      this.titanPhase !== 'kneeling' &&
      this.titanPhase !== 'emerging' &&
      dWard <= this.world.wardrobeRadius &&
      this.pos.y <= 4.5;
    this.nearClothingStation = inWardrobe;
    if (inWardrobe && this.clothesTorn) {
      this.clothesTorn = false;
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
      regenProgressObj.leftArm = THREE.MathUtils.clamp((this.regenTimers.leftArm ?? 0) / 10, 0, 1);
    }
    if (this.bodyParts.rightArm.state === 'regenerating') {
      regenProgressObj.rightArm = THREE.MathUtils.clamp((this.regenTimers.rightArm ?? 0) / 10, 0, 1);
    }
    if (this.bodyParts.leftLeg.state === 'regenerating') {
      regenProgressObj.leftLeg = THREE.MathUtils.clamp((this.regenTimers.leftLeg ?? 0) / 10, 0, 1);
    }
    if (this.bodyParts.rightLeg.state === 'regenerating') {
      regenProgressObj.rightLeg = THREE.MathUtils.clamp((this.regenTimers.rightLeg ?? 0) / 10, 0, 1);
    }
    if (this.bodyParts.lowerTorso.state === 'regenerating') {
      regenProgressObj.lowerTorso = THREE.MathUtils.clamp((this.regenTimers.lowerTorso ?? 0) / 10, 0, 1);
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
      shifterMarksOpacity: this.shifterMarksOpacity,
      biteProgress,
      regenProgress: regenProgressObj,
    });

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
        this.attackType === 'airVert');
    const emitRightBlade =
      canRightWep &&
      this.rightBladeDurability > 0 &&
      (this.attackType === 'ground1' ||
        this.attackType === 'ground3' ||
        this.attackType === 'airHorizLR' ||
        this.attackType === 'airHorizRL' ||
        this.attackType === 'airVert');
    this.scout.leftBladeBaseSocket.getWorldPosition(_v3);
    this.scout.leftBladeTipSocket.getWorldPosition(_v4);
    this.leftBladeTrail.update(dt, emitLeftBlade, _v3, _v4);
    this.scout.rightBladeBaseSocket.getWorldPosition(_v3);
    this.scout.rightBladeTipSocket.getWorldPosition(_v4);
    this.rightBladeTrail.update(dt, emitRightBlade, _v3, _v4);

    // ── STRICT 3-Nozzle Trails & Smoke (ONLY emitted on Space boost / Megadash / Dodge!) ──
    this.scout.centerExhaustSocket.getWorldPosition(_v1);
    this.centerTrail.update(dt, fireCenter, _v1, this.camera.position);

    this.scout.leftNozzleSocket.getWorldPosition(_v2);
    this.leftDrumTrail.update(dt, fireLeftDrum, _v2, this.camera.position);

    this.scout.rightNozzleSocket.getWorldPosition(_v3);
    this.rightDrumTrail.update(dt, fireRightDrum, _v3, this.camera.position);

    // Boot ribbons when hook-sliding
    this.scout.leftFootSocket.getWorldPosition(_v4);
    this.leftSlideTrail.update(dt, this.sliding, _v4, this.camera.position);
    this.scout.rightFootSocket.getWorldPosition(_v4);
    this.rightSlideTrail.update(dt, this.sliding, _v4, this.camera.position);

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

    if (fireCenter || fireLeftDrum || fireRightDrum) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        const isMega = this.megadashTimer > 0;
        this.smokeTimer = isMega ? 0.014 : 0.022;
        _v4.set(Math.sin(this.playerYaw), 0.1, Math.cos(this.playerYaw)).normalize();
        if (fireCenter) {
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
        if (fireLeftDrum) {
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
        if (fireRightDrum) {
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
    if (this.titanPhase !== 'titan' && this.grounded && !this.sliding && horizSpeed > 3.5) {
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
    this.updateSprites(this.dustSprites, dt, 3.0, -0.8, true);
    this.updateSprites(this.sparkSprites, dt, 1.5, 22, false);
    this.updateSprites(this.blueSparkSprites, dt, 2.2, 12, false);
    this.updateSprites(this.blackSmokeSprites, dt, 1.55, -3.8, true, 'smoke');
    this.updateSprites(this.fireSprites, dt, 2.4, -5.2, true, 'fire');
    this.updateSprites(this.cyanFlameSprites, dt, 3.4, -1.6, true, 'plasma');
    this.updateShockwaves(dt);

    const curSpeed = this.vel.length();
    this.audio.updateContinuous({
      speed: curSpeed,
      gasBoosting: fireCenter || fireLeftDrum || fireRightDrum,
      sliding: this.sliding,
      slideSpeed: horizSpeed,
      wireExtending,
      reeling: anyHook && opposeFactor < 0.72 && curSpeed > 4,
      reelSpeed: curSpeed,
      freeFalling,
      freeFallDive,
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

    const isTitanCam =
      this.titanPhase === 'forming' ||
      this.titanPhase === 'roaring' ||
      this.titanPhase === 'titan' ||
      this.titanPhase === 'kneeling' ||
      this.titanPhase === 'emerging';
    const speed = this.vel.length();
    const speedFrac = Math.min(1, speed / 155);
    const targetFollowDist =
      this.titanPhase === 'titan'
        ? 30 + speedFrac * 6
        : isTitanCam
          ? 27
          : this.titanPhase === 'charging' || this.titanPhase === 'strike'
            ? 12.5
            : 8.4 + speedFrac * 2.8;
    this.camFollowDist = THREE.MathUtils.damp(this.camFollowDist, targetFollowDist, 4.5, dt);
    const followDist = this.camFollowDist;

    const eyeHeightOffset =
      this.titanPhase === 'titan' || this.titanPhase === 'roaring'
        ? 9.6
        : this.titanPhase === 'forming' || this.titanPhase === 'kneeling' || this.titanPhase === 'emerging'
          ? 6.8
          : this.lowerTorsoFatalCrawl || this.isCrawling() || this.dead
            ? 1.25
            : 2.35;
    _lookTarget.set(this.pos.x, this.pos.y + eyeHeightOffset, this.pos.z);

    // Non-inverted instant snappy Roblox camera
    const cosP = Math.cos(this.camPitch);
    _desiredCamPos.set(
      _lookTarget.x + Math.sin(this.camYaw) * cosP * followDist,
      _lookTarget.y - Math.sin(this.camPitch) * followDist + (isTitanCam ? 2.2 : 0.55),
      _lookTarget.z + Math.cos(this.camYaw) * cosP * followDist
    );

    if (_desiredCamPos.y < 0.7) _desiredCamPos.y = 0.7;

    for (let i = 0; i < this.world.colliders.length; i++) {
      const col = this.world.colliders[i];
      if (_desiredCamPos.y > col.height + 1.5) continue;
      const dx = _desiredCamPos.x - col.x;
      const dz = _desiredCamPos.z - col.z;
      const ex = col.halfW + 1.0;
      const ez = col.halfD + 1.0;
      if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
        const penX = ex - Math.abs(dx);
        const penZ = ez - Math.abs(dz);
        if (penX < penZ) _desiredCamPos.x = col.x + (dx >= 0 ? ex : -ex);
        else _desiredCamPos.z = col.z + (dz >= 0 ? ez : -ez);
      }
    }

    this.camera.position.copy(_desiredCamPos);
    if (this.camShake > 0.005) {
      const s = this.camShake * 0.65;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
      this.camShake = Math.max(0, this.camShake - dt * 2.4);
    }
    this.camera.lookAt(_lookTarget);

    // Silky-smooth eye-friendly FOV easing (no jarring instant jumps!)
    const targetFov = 68 + speedFrac * 18 + (this.megadashTimer > 0 ? 6 : 0);
    const fovLambda = targetFov > this.camera.fov ? 5.2 : 3.8;
    const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, fovLambda, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.02) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private updateHookVisual(hook: HookState, socket: THREE.Object3D, dt: number) {
    if (!hook.active) return;
    if (!hook.latched) {
      hook.extendProgress = Math.min(1, hook.extendProgress + dt * hook.travelSpeed);
      if (hook.extendProgress >= 1) {
        hook.latched = true;
        this.jumpedUnhooked = false;
        hook.claw.visible = true;
        hook.claw.position.copy(hook.anchor);
        _v2.copy(hook.anchor).sub(hook.normal);
        hook.claw.lookAt(_v2);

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
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.sprite.visible = false;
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
      w.mesh.scale.setScalar(THREE.MathUtils.lerp(w.scale0, w.scale1, eased));
      w.mat.uniforms.uProgress.value = t;
      w.mat.uniforms.uOpacity.value = Math.pow(1 - t, 1.45) * 0.68;
    }
  }

  private updateTitanSystem(dt: number) {
    const phase = this.titanPhase;
    if (phase === 'human') {
      // Smoothly restore daylight if still fading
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
        for (let i = 0; i < 12; i++) {
          this.spawnBloodDrop(this._biteHandPos, 2.8, 1.6);
        }
        this.audio.playElectricCrackle(0.45);
      }
      if (this.titanPhaseTimer >= 0.25) {
        this.titanLightningTimer -= dt;
        if (this.titanLightningTimer <= 0) {
          this.titanLightningTimer = 0.09;
          this._arcStart.copy(this._biteHandPos);
          this._arcEnd.set(
            this._biteHandPos.x + (Math.random() - 0.5) * 0.9,
            this._biteHandPos.y + (Math.random() - 0.5) * 0.85,
            this._biteHandPos.z + (Math.random() - 0.5) * 0.9
          );
          this.lightning.spawnArc(this._arcStart, this._arcEnd, {
            width: 0.14,
            jitter: 0.28,
            segments: 7,
            branches: 1,
            life: 0.13,
            colorGlow: '#ffd166',
          });
        }
      }
      if (this.titanPhaseTimer >= 0.9) {
        this.titanPhase = 'charging';
        this.titanPhaseTimer = 0;
        this.titanLightningTimer = 0;
        this.audio.playElectricCrackle(1.0);
      }
    } else if (phase === 'charging') {
      const p = THREE.MathUtils.clamp(this.titanPhaseTimer / 1.75, 0, 1);
      this.titanSkyDark = THREE.MathUtils.lerp(this.titanSkyDark, 0.52 * p, Math.min(1, dt * 4));
      this.titanLightningTimer -= dt;
      if (this.titanLightningTimer <= 0) {
        this.titanLightningTimer = THREE.MathUtils.lerp(0.11, 0.04, p);
        const arcCount = p > 0.55 ? 3 : 2;
        for (let i = 0; i < arcCount; i++) {
          const rStart = 0.35 + Math.random() * 0.55;
          const a1 = Math.random() * Math.PI * 2;
          const y1 = 0.2 + Math.random() * 2.1;
          this._arcStart.set(
            this.pos.x + Math.cos(a1) * rStart,
            this.pos.y + y1,
            this.pos.z + Math.sin(a1) * rStart
          );
          const reach = 1.6 + p * 3.8;
          const a2 = a1 + (Math.random() - 0.5) * 2.2;
          const y2 = Math.max(0.08, y1 + (Math.random() - 0.5) * (2.6 + p * 3.2));
          this._arcEnd.set(
            this.pos.x + Math.cos(a2) * reach,
            this.pos.y + y2,
            this.pos.z + Math.sin(a2) * reach
          );
          this.lightning.spawnArc(this._arcStart, this._arcEnd, {
            width: 0.16 + p * 0.26,
            jitter: 0.38 + p * 0.85,
            segments: 9,
            branches: p > 0.4 ? 2 : 1,
            life: 0.14 + Math.random() * 0.08,
            colorGlow: Math.random() > 0.3 ? '#ffbe2e' : '#ffe680',
          });
        }
        if (Math.random() < 0.45) {
          this.audio.playElectricCrackle(0.5 + p * 0.5);
        }
      }
      // Pulsing golden illumination around the shifter
      this.blastLight.color.copy(this.shifterFlashColor);
      this.blastLight.position.set(this.pos.x, this.pos.y + 1.8, this.pos.z);
      this.blastLightIntensity = Math.max(this.blastLightIntensity, 4 + p * 16);
      this.camShake = Math.max(this.camShake, 0.08 + p * 0.22);

      if (this.titanPhaseTimer >= 1.75) {
        this.titanPhase = 'strike';
        this.titanPhaseTimer = 0;
        this.strikeFired = false;
      }
    } else if (phase === 'strike') {
      this.titanSkyDark = 1.0;
      if (!this.strikeFired) {
        this.strikeFired = true;
        this.lightning.spawnSkyStrike(this.pos, 260, 0.78);
        this.audio.playTitanLightningStrike();
        // Blinding flash dome radiating from the player!
        this.flashSphere.position.set(this.pos.x, this.pos.y + 1.6, this.pos.z);
        this.flashSphere.scale.setScalar(2.0);
        this.flashSphereMat.uniforms.uProgress.value = 0;
        this.flashSphereMat.uniforms.uOpacity.value = 1.0;
        this.flashSphere.visible = true;
        this.flashSphereAge = 0;
        this.flashSphereActive = true;
        this.blastLight.color.set('#fff3b0');
        this.blastLight.position.set(this.pos.x, this.pos.y + 8, this.pos.z);
        this.blastLightIntensity = 42.0;
        this.camShake = 1.35;
        this.spawnShockwave(
          this._arcStart.set(this.pos.x, this.pos.y + 0.6, this.pos.z),
          _worldUp,
          2.0,
          36.0,
          0.68,
          '#ffd166'
        );
        // Hide human body immediately when lightning strikes!
        this.scout.root.visible = false;
        // Prepare Titan rig centered at player position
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
          napeOpenAmount: 0,
          fadeOpacity: 1,
        });
      }
      if (this.titanPhaseTimer >= 0.55) {
        this.titanPhase = 'forming';
        this.titanPhaseTimer = 0;
        this.formingSoundFired = false;
        this.titanSteamTimer = 0;
        this.titanLightningTimer = 0;
      }
    } else if (phase === 'forming') {
      const p = THREE.MathUtils.clamp(this.titanPhaseTimer / 2.6, 0, 1);
      this.titanSkyDark = THREE.MathUtils.lerp(1.0, 0.7, p);
      if (!this.formingSoundFired) {
        this.formingSoundFired = true;
        this.audio.playTitanForming();
      }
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
        napeOpenAmount: 0,
        fadeOpacity: 1,
      });
      this.titan.root.updateMatrixWorld(true);
      this.titan.chestSocket.getWorldPosition(this._titanChestPos);

      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0) {
        this.titanSteamTimer = 0.045;
        for (let i = 0; i < 3; i++) {
          this.spawnSprite(
            this.smokeSprites,
            this._titanChestPos,
            _worldUp,
            10 + p * 8,
            5 + Math.random() * 6,
            2.4 + p * 2.2,
            9.5 + p * 4.5,
            1.65,
            0.62
          );
        }
      }
      this.titanLightningTimer -= dt;
      if (this.titanLightningTimer <= 0 && p < 0.85) {
        this.titanLightningTimer = 0.14;
        const a = Math.random() * Math.PI * 2;
        this._arcStart.set(
          this._titanChestPos.x + Math.cos(a) * 1.4,
          this._titanChestPos.y + (Math.random() - 0.5) * 4,
          this._titanChestPos.z + Math.sin(a) * 1.4
        );
        this._arcEnd.set(
          this._titanChestPos.x + Math.cos(a + 1.2) * (5 + p * 6),
          this._titanChestPos.y + (Math.random() - 0.4) * 10,
          this._titanChestPos.z + Math.sin(a + 1.2) * (5 + p * 6)
        );
        this.lightning.spawnArc(this._arcStart, this._arcEnd, {
          width: 0.45,
          jitter: 1.6,
          segments: 10,
          branches: 2,
          life: 0.18,
          colorGlow: '#ffca3a',
        });
      }
      this.camShake = Math.max(this.camShake, 0.25 * (1 - p * 0.4));

      if (this.titanPhaseTimer >= 2.6) {
        this.titanPhase = 'roaring';
        this.titanPhaseTimer = 0;
        this.roarFired = false;
      }
    } else if (phase === 'roaring') {
      const p = THREE.MathUtils.clamp(this.titanPhaseTimer / 1.5, 0, 1);
      const roarAmt = p < 0.2 ? p / 0.2 : p < 0.78 ? 1.0 : (1 - p) / 0.22;
      this.titanSkyDark = THREE.MathUtils.lerp(0.7, 0.0, p);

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
        napeOpenAmount: 0,
        fadeOpacity: 1,
      });
      this.titan.root.updateMatrixWorld(true);
      this.titan.mouthSocket.getWorldPosition(this._titanMouthPos);

      if (!this.roarFired) {
        this.roarFired = true;
        this.audio.playTitanRoar();
        this._arcStart.set(-Math.sin(this.playerYaw), 0.15, -Math.cos(this.playerYaw)).normalize();
        this.spawnShockwave(this._titanMouthPos, this._arcStart, 1.5, 28.0, 0.75, '#f8fafc');
        this.camShake = 0.85;
      }
      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0 && roarAmt > 0.3) {
        this.titanSteamTimer = 0.06;
        this._arcStart.set(-Math.sin(this.playerYaw), 0.15, -Math.cos(this.playerYaw)).normalize();
        this.spawnSprite(
          this.smokeSprites,
          this._titanMouthPos,
          this._arcStart,
          8,
          16,
          1.4,
          7.5,
          0.95,
          0.48
        );
      }
      this.camShake = Math.max(this.camShake, 0.22 * roarAmt);

      if (this.titanPhaseTimer >= 1.5) {
        this.titanPhase = 'titan';
        this.titanPhaseTimer = 0;
        this.titanSkyDark = 0;
        this.pushHud();
      }
    } else if (phase === 'titan') {
      this.titanSkyDark = 0;
      this.titan.root.position.copy(this.pos);
      this.titan.root.rotation.y = this.playerYaw;
      const poseRes = this.titan.updatePose({
        dt,
        time: this.elapsed,
        speed: Math.hypot(this.vel.x, this.vel.z),
        grounded: this.grounded,
        verticalVel: this.vel.y,
        formationProgress: 1,
        roarAmount: 0,
        kneelAmount: 0,
        napeOpenAmount: 0,
        fadeOpacity: 1,
      });
      if (poseRes.footstepSide) {
        this.titan.root.updateMatrixWorld(true);
        const fSock =
          poseRes.footstepSide === 'left' ? this.titan.leftFootSocket : this.titan.rightFootSocket;
        fSock.getWorldPosition(this._titanFootPos);
        this._titanFootPos.y = 0.08;
        this.spawnTitanFootprint(this._titanFootPos.x, this._titanFootPos.z, this.playerYaw);
        this.spawnShockwave(this._titanFootPos, _worldUp, 1.2, 8.8, 0.42, '#d6c5ad');
        for (let i = 0; i < 6; i++) {
          this.spawnSprite(
            this.dustSprites,
            this._titanFootPos,
            _worldUp,
            9,
            3.5 + Math.random() * 4,
            1.4,
            4.8,
            0.9,
            0.52
          );
        }
        this.audio.playTitanFootstep(Math.min(1.2, Math.hypot(this.vel.x, this.vel.z) / 22 + 0.35));
        this.camShake = Math.max(this.camShake, 0.32);
      }
    } else if (phase === 'kneeling') {
      const p = THREE.MathUtils.clamp(this.titanPhaseTimer / 1.45, 0, 1);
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
        kneelAmount: kneelEase,
        napeOpenAmount: 0,
        fadeOpacity: 1,
      });
      this.titan.root.updateMatrixWorld(true);
      this.titan.napeSocket.getWorldPosition(this._titanNapePos);

      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0) {
        this.titanSteamTimer = 0.07;
        this.spawnSprite(this.smokeSprites, this._titanNapePos, _worldUp, 2.2, 5.5, 1.2, 5.8, 1.5, 0.56);
      }
      if (this.titanPhaseTimer >= 1.45) {
        this.titanPhase = 'emerging';
        this.titanPhaseTimer = 0;
        this.exitEmergeFired = false;
      }
    } else if (phase === 'emerging') {
      const p = THREE.MathUtils.clamp(this.titanPhaseTimer / 1.15, 0, 1);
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
        napeOpenAmount: p,
        fadeOpacity: 1,
      });
      this.titan.root.updateMatrixWorld(true);
      this.titan.napeSocket.getWorldPosition(this._titanNapePos);

      if (!this.exitEmergeFired) {
        this.exitEmergeFired = true;
        this.audio.playTitanSteamBurst();
        for (let i = 0; i < 16; i++) {
          this.spawnSprite(
            this.smokeSprites,
            this._titanNapePos,
            _worldUp,
            7,
            7 + Math.random() * 8,
            1.6,
            7.8,
            1.9,
            0.7
          );
        }
      }
      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0) {
        this.titanSteamTimer = 0.05;
        this.spawnSprite(this.smokeSprites, this._titanNapePos, _worldUp, 4.5, 6.5, 1.5, 6.8, 1.65, 0.62);
      }

      if (this.titanPhaseTimer >= 1.15) {
        // Eject human from the nape with Shifter facial marks & torn clothes!
        this.titan.exitSocket.getWorldPosition(this._arcStart);
        this.pos.set(this._arcStart.x, Math.max(0, this._arcStart.y), this._arcStart.z);
        this.vel.set(0, 2.0, 0);
        this.grounded = this.pos.y <= 0.1;
        this.scout.root.position.copy(this.pos);
        this.scout.root.rotation.y = this.playerYaw;
        this.scout.root.visible = true;
        this.clothesTorn = true;
        this.shifterMarksOpacity = 1.0;

        this.titanPhase = 'cooldown';
        this.titanPhaseTimer = 0;
        this.titanCooldown = 10.0;
        this.titanSteamTimer = 0;
        this.titanMarkSteamTimer = 0;

        // Start 10s regeneration for EVERY lost part EXCEPT head & upperTorso!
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
      const fracLeft = this.titanCooldown / 10.0; // 1 -> 0 over 10s
      const fadeOpacity = this.titanCooldown < 2.5 ? THREE.MathUtils.clamp(this.titanCooldown / 2.5, 0, 1) : 1.0;

      // Kneeling Titan carcass keeps steaming heavily for the entire 10 seconds!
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
        napeOpenAmount: 1,
        fadeOpacity,
      });
      this.titan.root.updateMatrixWorld(true);
      this.titan.napeSocket.getWorldPosition(this._titanNapePos);
      this.titan.chestSocket.getWorldPosition(this._titanChestPos);

      // Heal overall HP upward smoothly during the 10s window (including lowerTorso recovery!)
      if (!this.dead && this.hp < 100) {
        this.hp = Math.min(100, this.hp + 13 * dt);
      }

      // Regenerate lost parts slowly over the 10 seconds (head & upperTorso never regen)
      const regenKeys: BodyPartKey[] = ['leftArm', 'rightArm', 'leftLeg', 'rightLeg', 'lowerTorso'];
      let regenSteamDue = false;
      this.titanSteamTimer -= dt;
      if (this.titanSteamTimer <= 0) {
        this.titanSteamTimer = 0.09;
        regenSteamDue = true;
        // Titan carcass steam
        this.spawnSprite(
          this.smokeSprites,
          this._titanNapePos,
          _worldUp,
          3.4,
          5.8,
          1.4,
          7.2,
          1.8,
          0.52 * Math.max(0.25, fadeOpacity)
        );
        if (Math.random() < 0.65) {
          this.spawnSprite(
            this.smokeSprites,
            this._titanChestPos,
            _worldUp,
            4.5,
            4.5,
            1.6,
            6.8,
            1.7,
            0.38 * Math.max(0.2, fadeOpacity)
          );
        }
        // Human body steam (strong early, tapering off in last 3.5s)
        const bodySteamStrength = THREE.MathUtils.clamp((this.titanCooldown - 0.6) / 6.0, 0, 1);
        if (bodySteamStrength > 0.08) {
          this.scout.chestSteamSocket.getWorldPosition(this._arcStart);
          this.spawnSprite(
            this.smokeSprites,
            this._arcStart,
            _worldUp,
            1.2,
            2.4,
            0.42,
            1.85,
            1.0,
            0.44 * bodySteamStrength
          );
        }
      }

      // Wispy steam rising specifically from the Shifter facial marks (more noticeable as body steam tapers!)
      this.titanMarkSteamTimer -= dt;
      if (this.titanMarkSteamTimer <= 0 && fracLeft > 0.02) {
        this.titanMarkSteamTimer = 0.14;
        const markStrength = THREE.MathUtils.clamp(fracLeft * 1.4, 0, 0.72);
        this.scout.leftCheekMarkSocket.getWorldPosition(this._cheekPos);
        this.spawnSprite(this.smokeSprites, this._cheekPos, _worldUp, 0.25, 0.9, 0.16, 0.65, 0.75, 0.34 * markStrength);
        this.scout.rightCheekMarkSocket.getWorldPosition(this._cheekPos);
        this.spawnSprite(this.smokeSprites, this._cheekPos, _worldUp, 0.25, 0.9, 0.16, 0.65, 0.75, 0.34 * markStrength);
      }

      for (const k of regenKeys) {
        if (this.bodyParts[k].state === 'regenerating') {
          this.regenTimers[k] = (this.regenTimers[k] ?? 0) + dt;
          if (regenSteamDue && this.getWoundSocketWorldPos(k, this._arcEnd)) {
            this.spawnSprite(this.smokeSprites, this._arcEnd, _worldUp, 0.85, 2.2, 0.32, 1.45, 0.9, 0.56);
          }
          if ((this.regenTimers[k] ?? 0) >= 10.0 || this.titanCooldown <= 0) {
            this.bodyParts[k].state = 'ok';
            this.bodyParts[k].hp = this.bodyParts[k].maxHp;
            delete this.regenTimers[k];
            if (k === 'lowerTorso') {
              this.lowerTorsoFatalCrawl = false;
            }
          }
        }
      }

      if (this.titanCooldown <= 0) {
        this.titan.root.visible = false;
        this.titanPhase = 'human';
        this.titanPhaseTimer = 0;
        this.pushHud();
      }
    }

    this.applySkyDarkening();
  }

  private applySkyDarkening() {
    const d = this.titanSkyDark;
    if (d <= 0.005) {
      if (this.scene.background !== this.textures.skyEquirect) {
        this.scene.background = this.textures.skyEquirect;
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.dayFogColor);
        this.scene.fog.density = 0.0011;
      }
      this.hemiLight.intensity = 1.15;
      this.sunLight.intensity = 1.6;
      return;
    }
    this.skyBlendColor.copy(this.dayBgColor).lerp(this.stormColor, d);
    this.scene.background = this.skyBlendColor;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.dayFogColor).lerp(this.stormColor, d);
      this.scene.fog.density = THREE.MathUtils.lerp(0.0011, 0.0026, d);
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

    this.onHud({
      started: this.started,
      role: this.role,
      titanPhase: this.titanPhase,
      titanCooldown: Number(this.titanCooldown.toFixed(1)),
      titanRegenerating,
      shifterMarksActive: this.shifterMarksOpacity > 0.1,
      clothesTorn: this.clothesTorn,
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
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) * 0.001));
    this.lastTs = now;
    this.elapsed += dt;

    this.stepPhysics(dt);
    if (this.started) this.updateAimTarget();

    this.renderer.render(this.scene, this.camera);

    this.hudTimer += dt;
    if (this.hudTimer >= 0.066) {
      this.hudTimer = 0;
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
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);

    this.audio.dispose();
    this.world.dispose();
    this.scout.dispose();
    this.titan.dispose();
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
    this.fxGeos.forEach((g) => g.dispose());
    this.fxMats.forEach((m) => m.dispose());
    if (this.scene.environment) this.scene.environment.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) this.container.removeChild(canvas);
  }
}
