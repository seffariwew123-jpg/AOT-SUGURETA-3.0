import type * as THREE from 'three';
import {
  AnimCharacterType,
  AnimKeyframe,
  BoneMeta,
  BoneTrackKey,
  BoneTransform,
  CustomAnimClip,
  ZERO_BONE,
  createDefaultAnimationLibrary,
  getBonesForCharacter,
} from './animationCatalog';
import type { ScoutRig } from './scout';
import type { TitanPoseParams, TitanRig } from './titan';
import type { PartState, TitanPartKey } from './types';

const RAD2DEG = 180 / Math.PI;
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Exact live TitanPoseParams driving the REAL in-game updatePose() inside Animation Studio! */
export function buildRealTitanPoseParams(
  actionId: string,
  char: 'attack' | 'female' | 'armored',
  time: number,
  duration: number,
  dt: number
): TitanPoseParams {
  const safeDur = Math.max(0.1, duration);
  const p = Math.max(0, Math.min(1, time / safeDur));
  const roarSin = Math.sin(p * Math.PI);

  const partStates: Partial<Record<TitanPartKey, PartState>> = {};
  let crawling = false;
  let crawlMode: TitanPoseParams['crawlMode'] = 'normal';
  let crawlArmStateL: TitanPoseParams['crawlArmStateL'] = 'full';
  let crawlArmStateR: TitanPoseParams['crawlArmStateR'] = 'full';
  let crawlHeightStage: TitanPoseParams['crawlHeightStage'] = 'knees';
  let canCrawl = true;
  let speed = 0;
  let grounded = true;
  let airborne = false;
  let freeFall = false;
  let freeFallDive = 0;
  let roarAmount = 0;
  let kneelAmount = 0;
  let jawTear = 0;
  let blocking = false;
  let combatMode: 'combat' | 'grab' = 'grab';
  let attackAction: TitanPoseParams['attackAction'] = 'none';
  let attackProgress = 0;
  let holdingSide: TitanPoseParams['holdingSide'] = 'none';
  let rearLegArmorBroken = char === 'armored' && (actionId === 'sprint' || actionId === 'sprint_grab');
  let crystalFreeze = 0;
  let formationProgress = 1;
  let napeCutAmount = 0;
  let decomposeProgress = 0;
  let legBuckle = 0;
  let tripping = 0;
  let limping = false;
  let limpSide: -1 | 0 | 1 = 0;
  let standHold = false;
  let hardened = false;
  let hardeningProgress = 0;

  switch (actionId) {
    case 'idle':
      combatMode = 'grab';
      speed = 0;
      break;
    case 'idle_combat':
      combatMode = 'combat';
      speed = 0;
      break;
    case 'walk':
      combatMode = 'grab';
      speed = char === 'female' ? 20 : char === 'armored' ? 14 : 18;
      break;
    case 'walk_combat':
      combatMode = 'combat';
      speed = char === 'female' ? 20 : char === 'armored' ? 14 : 18;
      break;
    case 'sprint_grab':
      combatMode = 'grab';
      speed = char === 'female' ? 50 : char === 'armored' ? 32 : 44;
      break;
    case 'sprint':
      combatMode = 'combat';
      speed = char === 'female' ? 50 : char === 'armored' ? 32 : 44;
      break;
    case 'hold_idleR':
      combatMode = 'grab';
      holdingSide = 'right';
      speed = 0;
      break;
    case 'hold_idleL':
      combatMode = 'grab';
      holdingSide = 'left';
      speed = 0;
      break;
    case 'hold_walkR':
      combatMode = 'grab';
      holdingSide = 'right';
      speed = char === 'female' ? 20 : char === 'armored' ? 14 : 18;
      break;
    case 'hold_walkL':
      combatMode = 'grab';
      holdingSide = 'left';
      speed = char === 'female' ? 20 : char === 'armored' ? 14 : 18;
      break;
    case 'grab':
      combatMode = 'grab';
      attackAction = 'grab';
      attackProgress = p;
      break;
    case 'limpL':
      limping = true;
      limpSide = -1;
      speed = char === 'female' ? 16 : char === 'armored' ? 11.5 : 14.5;
      partStates.leftLowerLeg = 'severed';
      partStates.leftFoot = 'severed';
      break;
    case 'limpR':
      limping = true;
      limpSide = 1;
      speed = char === 'female' ? 16 : char === 'armored' ? 11.5 : 14.5;
      partStates.rightLowerLeg = 'severed';
      partStates.rightFoot = 'severed';
      break;
    case 'tripping':
      tripping = Math.sin(p * Math.PI);
      partStates.leftUpperArm = 'severed';
      partStates.leftLowerArm = 'severed';
      partStates.leftHand = 'severed';
      partStates.rightUpperArm = 'severed';
      partStates.rightLowerArm = 'severed';
      partStates.rightHand = 'severed';
      break;
    case 'roar':
      roarAmount = roarSin;
      break;
    case 'roarIntense':
      roarAmount = roarSin;
      jawTear = Math.min(1, p * 3.0);
      break;
    case 'punchR':
      combatMode = 'combat';
      attackAction = 'punchR';
      attackProgress = p;
      break;
    case 'punchL':
      combatMode = 'combat';
      attackAction = 'punchL';
      attackProgress = p;
      break;
    case 'kickR':
      combatMode = 'combat';
      attackAction = 'kickR';
      attackProgress = p;
      break;
    case 'kickL':
      combatMode = 'combat';
      attackAction = 'kickL';
      attackProgress = p;
      break;
    case 'highKick':
      combatMode = 'combat';
      attackAction = 'highKick';
      attackProgress = p;
      break;
    case 'block':
      blocking = true;
      combatMode = 'combat';
      break;
    case 'grabR':
      combatMode = 'grab';
      attackAction = 'grabR';
      attackProgress = p;
      break;
    case 'grabL':
      combatMode = 'grab';
      attackAction = 'grabL';
      attackProgress = p;
      break;
    case 'eatR':
      combatMode = 'grab';
      attackAction = 'eatR';
      attackProgress = p;
      holdingSide = 'right';
      jawTear = char === 'female' ? Math.min(1, Math.max(0, (p - 0.08) * 3.2)) : 0;
      break;
    case 'eatL':
      combatMode = 'grab';
      attackAction = 'eatL';
      attackProgress = p;
      holdingSide = 'left';
      jawTear = char === 'female' ? Math.min(1, Math.max(0, (p - 0.08) * 3.2)) : 0;
      break;
    case 'throwR':
      combatMode = 'grab';
      attackAction = 'throwR';
      attackProgress = p;
      holdingSide = p < 0.5 ? 'right' : 'none';
      break;
    case 'throwL':
      combatMode = 'grab';
      attackAction = 'throwL';
      attackProgress = p;
      holdingSide = p < 0.5 ? 'left' : 'none';
      break;
    case 'bullRush':
      combatMode = 'combat';
      attackAction = 'bullRush';
      attackProgress = p;
      speed = 48;
      break;
    case 'tackleMount':
      attackAction = 'tackleMount';
      attackProgress = p;
      break;
    case 'pinnedDown':
      attackAction = 'pinnedDown';
      attackProgress = p;
      break;
    case 'shoveOff':
      attackAction = 'shoveOff';
      attackProgress = p;
      break;
    case 'shovedOff':
      attackAction = 'shovedOff';
      attackProgress = p;
      break;
    case 'armoredCharge':
      combatMode = 'combat';
      attackAction = 'armoredCharge';
      attackProgress = p;
      speed = 46;
      rearLegArmorBroken = true;
      break;
    case 'armoredSlam':
      combatMode = 'combat';
      attackAction = 'armoredSlam';
      attackProgress = p;
      break;
    case 'armoredArmSlamR':
      combatMode = 'combat';
      attackAction = 'armoredArmSlamR';
      attackProgress = p;
      break;
    case 'armoredArmSlamL':
      combatMode = 'combat';
      attackAction = 'armoredArmSlamL';
      attackProgress = p;
      break;
    case 'crawl_normal':
      crawling = true;
      crawlMode = 'normal';
      crawlHeightStage = 'knees';
      crawlArmStateL = 'full';
      crawlArmStateR = 'full';
      speed = 12;
      partStates.leftLowerLeg = 'severed';
      partStates.leftFoot = 'severed';
      partStates.rightLowerLeg = 'severed';
      partStates.rightFoot = 'severed';
      break;
    case 'crawl_oneArm':
      crawling = true;
      crawlMode = 'oneArm';
      crawlHeightStage = 'knees';
      crawlArmStateL = 'stump';
      crawlArmStateR = 'full';
      speed = 7.5;
      partStates.leftLowerLeg = 'severed';
      partStates.leftFoot = 'severed';
      partStates.rightLowerLeg = 'severed';
      partStates.rightFoot = 'severed';
      partStates.leftLowerArm = 'severed';
      partStates.leftHand = 'severed';
      break;
    case 'crawl_stumpWalk':
      crawling = true;
      crawlMode = 'stumpWalk';
      crawlHeightStage = 'knees';
      crawlArmStateL = 'stump';
      crawlArmStateR = 'stump';
      speed = 6;
      partStates.leftLowerLeg = 'severed';
      partStates.leftFoot = 'severed';
      partStates.rightLowerLeg = 'severed';
      partStates.rightFoot = 'severed';
      partStates.leftLowerArm = 'severed';
      partStates.leftHand = 'severed';
      partStates.rightLowerArm = 'severed';
      partStates.rightHand = 'severed';
      break;
    case 'crawl_inchworm':
    case 'crawl_inchworm_nolegs':
      crawling = true;
      crawlMode = 'inchworm';
      crawlHeightStage = 'knees';
      crawlArmStateL = 'none';
      crawlArmStateR = 'none';
      speed = 4.8;
      partStates.leftUpperArm = 'severed';
      partStates.leftLowerArm = 'severed';
      partStates.leftHand = 'severed';
      partStates.rightUpperArm = 'severed';
      partStates.rightLowerArm = 'severed';
      partStates.rightHand = 'severed';
      partStates.leftLowerLeg = 'severed';
      partStates.leftFoot = 'severed';
      partStates.rightLowerLeg = 'severed';
      partStates.rightFoot = 'severed';
      break;
    case 'crawl_chest':
      crawling = true;
      crawlMode = 'normal';
      crawlHeightStage = 'chest';
      crawlArmStateL = 'full';
      crawlArmStateR = 'full';
      speed = 5;
      partStates.lowerTorso = 'severed';
      partStates.leftUpperLeg = 'severed';
      partStates.leftLowerLeg = 'severed';
      partStates.leftFoot = 'severed';
      partStates.rightUpperLeg = 'severed';
      partStates.rightLowerLeg = 'severed';
      partStates.rightFoot = 'severed';
      break;
    case 'crawl_immobile':
      crawling = true;
      crawlMode = 'immobile';
      canCrawl = false;
      crawlHeightStage = 'chest';
      crawlArmStateL = 'none';
      crawlArmStateR = 'none';
      speed = 0;
      partStates.leftUpperArm = 'severed';
      partStates.leftLowerArm = 'severed';
      partStates.leftHand = 'severed';
      partStates.rightUpperArm = 'severed';
      partStates.rightLowerArm = 'severed';
      partStates.rightHand = 'severed';
      partStates.lowerTorso = 'severed';
      partStates.leftUpperLeg = 'severed';
      partStates.leftLowerLeg = 'severed';
      partStates.leftFoot = 'severed';
      partStates.rightUpperLeg = 'severed';
      partStates.rightLowerLeg = 'severed';
      partStates.rightFoot = 'severed';
      break;
    case 'freefall':
      grounded = false;
      airborne = true;
      freeFall = true;
      freeFallDive = 0.35;
      break;
    case 'freefall_dive':
      grounded = false;
      airborne = true;
      freeFall = true;
      freeFallDive = 1.0;
      break;
    case 'formation':
      formationProgress = Math.max(0.02, p);
      break;
    case 'kneel_exit':
      kneelAmount = Math.min(1, p * 1.4);
      napeCutAmount = Math.min(1, Math.max(0, (p - 0.2) * 1.5));
      break;
    case 'stand_hold':
      standHold = true;
      holdingSide = 'right';
      break;
    case 'legCaught':
      combatMode = 'combat';
      attackAction = 'legCaught';
      attackProgress = p;
      break;
    case 'legBuckle':
      legBuckle = Math.min(1, p * 1.3);
      break;
    case 'hardening':
      combatMode = 'combat';
      hardened = true;
      hardeningProgress = Math.min(1, p * 1.35);
      break;
    case 'death':
      kneelAmount = Math.min(1, p * 1.25);
      break;
    case 'decompose':
      kneelAmount = 1;
      decomposeProgress = p;
      break;
    case 'freeze':
      kneelAmount = Math.min(1, p / 0.48);
      crystalFreeze = p > 0.35 ? Math.min(1, (p - 0.35) / 0.55) : 0;
      break;
  }

  return {
    dt,
    time,
    speed,
    grounded,
    verticalVel: airborne ? -28 : 0,
    formationProgress,
    roarAmount,
    kneelAmount,
    napeCutAmount,
    decomposeProgress,
    boneDecayProgress: 0,
    airborne,
    freeFall,
    freeFallDive,
    legBuckle,
    tripping,
    crawling,
    crawlArms: crawlArmStateL === 'full' && crawlArmStateR === 'full' ? 2 : crawlArmStateL === 'full' || crawlArmStateR === 'full' ? 1 : 0,
    crawlHeightStage,
    crawlArmStateL,
    crawlArmStateR,
    crawlMode,
    canCrawl,
    limping,
    limpSide,
    titanPartStates: Object.keys(partStates).length > 0 ? partStates : undefined,
    combatMode,
    blocking,
    attackAction,
    attackProgress,
    holdingSide,
    holdGripActive: holdingSide !== 'none',
    standHold,
    hardened,
    hardeningProgress,
    jawTear,
    rearLegArmorBroken,
    crystalFreeze,
  };
}

/** Exact live Scout updatePose() params driving the REAL in-game human animations! */
export function buildRealScoutPoseParams(
  actionId: string,
  time: number,
  duration: number,
  dt: number
): Parameters<ScoutRig['updatePose']>[0] {
  const safeDur = Math.max(0.1, duration);
  const p = Math.max(0, Math.min(1, time / safeDur));

  const isAtk =
    actionId === 'ground1' ||
    actionId === 'ground2' ||
    actionId === 'ground3' ||
    actionId === 'airHorizLR' ||
    actionId === 'airHorizRL' ||
    actionId === 'airVert' ||
    actionId === 'slideSpinLR' ||
    actionId === 'slideSpinRL';

  const isAir =
    actionId === 'jump' ||
    actionId === 'odmFly' ||
    actionId === 'megadash' ||
    actionId.startsWith('freefall') ||
    actionId.startsWith('air');

  return {
    dt,
    time,
    speed:
      actionId === 'walk'
        ? 8.5
        : actionId === 'run'
          ? 21
          : actionId === 'jump'
            ? 12
            : actionId === 'odmFly'
              ? 38
              : actionId === 'megadash'
                ? 56
                : actionId === 'slide'
                  ? 22
                  : actionId === 'hop'
                    ? 8
                    : actionId.startsWith('crawl')
                      ? 4
                      : 0,
    grounded: !isAir,
    sliding: actionId === 'slide' || actionId.startsWith('slideSpin'),
    leftHooked: actionId === 'odmFly' || actionId === 'megadash',
    rightHooked: actionId === 'odmFly' || actionId === 'megadash',
    boosting: actionId === 'odmFly' || actionId === 'megadash',
    megadashing: actionId === 'megadash',
    dodgeTilt: 0,
    strafeInput: 0,
    forwardInput:
      actionId === 'walk' ||
      actionId === 'run' ||
      actionId === 'jump' ||
      actionId === 'odmFly' ||
      actionId === 'megadash'
        ? 1
        : 0,
    verticalVel: actionId.startsWith('freefall')
      ? -30
      : actionId === 'jump'
        ? 18 - p * 32
        : 0,
    camPitch: 0,
    freeFall: actionId.startsWith('freefall'),
    freeFallDive: actionId === 'freefall_dive' ? 1.0 : actionId === 'freefall' ? 0.35 : 0,
    airBoosting: actionId === 'odmFly' || actionId === 'megadash',
    weaponMode: actionId.startsWith('spear') ? 'spears' : 'swords',
    attackType: isAtk ? (actionId as Parameters<ScoutRig['updatePose']>[0]['attackType']) : 'none',
    attackProgress: isAtk ? p : 0,
    reloading: actionId === 'reload',
    reloadProgress: actionId === 'reload' ? p : 0,
    ejectAnim: actionId === 'ejectBlade' ? p : 0,
    bladeSegments: 8,
    leftBladeSegments: 8,
    rightBladeSegments: 8,
    leftBagBlades: 6,
    rightBagBlades: 6,
    leftSpears: actionId.startsWith('spear') ? 2 : 0,
    rightSpears: actionId.startsWith('spear') ? 2 : 0,
    spearAimTimer: actionId.startsWith('spear') ? 1 : 0,
    spearAimSide: 1,
    spearAimElev: 0.08,
    spearCharging: actionId === 'spearFire' && p < 0.35,
    spearRecoil: actionId === 'spearFire' && p >= 0.35 ? Math.sin(((p - 0.35) / 0.65) * Math.PI) : 0,
    headState: 'ok',
    upperTorsoState: 'ok',
    lowerTorsoState: actionId === 'crawl_fatal' ? 'severed' : 'ok',
    leftArmState: 'ok',
    rightArmState: 'ok',
    leftLegState: actionId.startsWith('crawl') || actionId === 'hop' ? 'severed' : 'ok',
    rightLegState: actionId.startsWith('crawl') ? 'severed' : 'ok',
    canLeftWeapon: true,
    canRightWeapon: true,
    hopping: actionId === 'hop',
    crawling: actionId.startsWith('crawl'),
    lowerTorsoFatalCrawl: actionId === 'crawl_fatal',
    dead: actionId === 'death',
    deathFallProgress: actionId === 'death' ? Math.min(1, p * 1.15) : 0,
    legsToppleAngle: 0,
    legsToppleDirX: 0,
    legsToppleDirZ: 1,
    showGear: true,
    biteProgress: actionId === 'bite' ? p : 0,
    pilotMode: actionId === 'pilotPeek' ? 'peek' : actionId === 'pilotEmerge' ? 'emerge' : 'none',
    pilotPull: actionId === 'pilotEmerge' ? p : 0,
  };
}

function readJointsSnapshot(
  joints: Record<string, THREE.Object3D | undefined>,
  bones: BoneMeta[]
): Partial<Record<BoneTrackKey, BoneTransform>> {
  const snap: Partial<Record<BoneTrackKey, BoneTransform>> = {};
  for (const bm of bones) {
    const obj = joints[bm.key];
    if (!obj) continue;
    snap[bm.key] = {
      rx: round1(obj.rotation.x * RAD2DEG),
      ry: round1(obj.rotation.y * RAD2DEG),
      rz: round1(obj.rotation.z * RAD2DEG),
      px: round2(obj.position.x),
      py: round2(obj.position.y),
      pz: round2(obj.position.z),
    };
  }
  return snap;
}

function shortestAngleDiffDeg(target: number, source: number): number {
  let d = ((target - source + 180) % 360 + 360) % 360 - 180;
  if (d < -180) d += 360;
  return d;
}

/**
 * Seamlessly closes a looping clip so frame[0] === frame[last] with zero kink or jump.
 * Distributes the closure drift smoothly across the cycle and locks the final keyframe
 * to an exact clone of the starting keyframe.
 */
export function closeLoopKeyframes(
  kfs: AnimKeyframe[],
  duration: number,
  bones: BoneMeta[]
): AnimKeyframe[] {
  if (kfs.length < 2) return kfs;
  const sorted = [...kfs]
    .sort((a, b) => a.time - b.time)
    .map((f) => ({
      time: f.time,
      bones: { ...f.bones },
    }));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const span = Math.max(0.001, duration);

  for (const bm of bones) {
    const k = bm.key;
    const f0 = first.bones[k];
    const f1 = last.bones[k];
    if (!f0) continue;
    const start: BoneTransform = { ...f0 };
    if (!f1) {
      last.bones[k] = { ...start };
      continue;
    }

    const errRx = shortestAngleDiffDeg(f1.rx, start.rx);
    const errRy = shortestAngleDiffDeg(f1.ry, start.ry);
    const errRz = shortestAngleDiffDeg(f1.rz, start.rz);
    const errPx = f1.px !== undefined && start.px !== undefined ? f1.px - start.px : 0;
    const errPy = f1.py !== undefined && start.py !== undefined ? f1.py - start.py : 0;
    const errPz = f1.pz !== undefined && start.pz !== undefined ? f1.pz - start.pz : 0;

    for (let i = 1; i < sorted.length - 1; i++) {
      const cur = sorted[i].bones[k];
      if (!cur) continue;
      const w = easeInOut(Math.max(0, Math.min(1, sorted[i].time / span)));
      sorted[i].bones[k] = {
        rx: round1(cur.rx - errRx * w),
        ry: round1(cur.ry - errRy * w),
        rz: round1(cur.rz - errRz * w),
        px: cur.px !== undefined ? round2(cur.px - errPx * w) : undefined,
        py: cur.py !== undefined ? round2(cur.py - errPy * w) : undefined,
        pz: cur.pz !== undefined ? round2(cur.pz - errPz * w) : undefined,
      };
    }

    // Lock final keyframe strictly equal to starting keyframe
    last.time = round2(duration);
    last.bones[k] = { ...start };
  }
  return sorted;
}

export function captureRealKeyframes(
  char: AnimCharacterType,
  clip: CustomAnimClip,
  titanRig: TitanRig | null,
  scoutRig: ScoutRig | null,
  sampleCount = 13
): AnimKeyframe[] {
  const joints =
    char === 'human'
      ? (scoutRig?.animJoints as Record<string, THREE.Object3D | undefined> | undefined)
      : (titanRig?.animJoints as Record<string, THREE.Object3D | undefined> | undefined);
  if (!joints) return [];

  const bones = getBonesForCharacter(char);
  const kfs: AnimKeyframe[] = [];

  // Reset Scout rig pose state before capture so previous clips (freefall/spins/crawl) never poison keyframes!
  if (char === 'human' && scoutRig) {
    scoutRig.resetPoseState?.();
  }

  // Warm up for an exact integer cycle on looping clips so phase settles cleanly without warping!
  const warmSteps = clip.loop ? 24 : 18;
  const warmDt = clip.loop ? clip.duration / warmSteps : 0.05;
  for (let w = 0; w < warmSteps; w++) {
    const wt = clip.loop ? ((w + 1) / warmSteps) * clip.duration : 0;
    if (char === 'human' && scoutRig) {
      scoutRig.updatePose(buildRealScoutPoseParams(clip.actionId, wt, clip.duration, warmDt));
    } else if (titanRig && char !== 'human') {
      titanRig.updatePose(buildRealTitanPoseParams(clip.actionId, char, wt, clip.duration, warmDt));
    }
  }

  const subSteps = 3;
  const totalSteps = Math.max(2, sampleCount - 1);
  const stepDt = clip.duration / (totalSteps * subSteps);

  for (let i = 0; i <= totalSteps; i++) {
    const t = (i / totalSteps) * clip.duration;
    if (i > 0) {
      for (let s = 1; s <= subSteps; s++) {
        const subT = ((i - 1) / totalSteps) * clip.duration + s * stepDt;
        if (char === 'human' && scoutRig) {
          scoutRig.updatePose(buildRealScoutPoseParams(clip.actionId, subT, clip.duration, stepDt));
        } else if (titanRig && char !== 'human') {
          titanRig.updatePose(buildRealTitanPoseParams(clip.actionId, char, subT, clip.duration, stepDt));
        }
      }
    }
    kfs.push({
      time: round2(t),
      bones: readJointsSnapshot(joints, bones),
    });
  }
  // Only gently close small residual drift (never warp a large phase offset!)
  if (clip.loop && kfs.length >= 2) {
    const first = kfs[0];
    const last = kfs[kfs.length - 1];
    let maxErr = 0;
    for (const bm of bones) {
      const a = first.bones[bm.key];
      const b = last.bones[bm.key];
      if (!a || !b) continue;
      maxErr = Math.max(
        maxErr,
        Math.abs(shortestAngleDiffDeg(b.rx, a.rx)),
        Math.abs(shortestAngleDiffDeg(b.ry, a.ry)),
        Math.abs(shortestAngleDiffDeg(b.rz, a.rz))
      );
    }
    if (maxErr > 0.1 && maxErr <= 35) {
      return closeLoopKeyframes(kfs, clip.duration, bones);
    }
  }
  return kfs;
}

const STORAGE_KEY = 'aot_custom_animations_v2';
export const CUSTOM_ANIMS_UPDATED_EVENT = 'aot-custom-anims-updated';

let _overridesCache: Record<string, CustomAnimClip> | null = null;

export function reloadCustomAnimationsCache(): Record<string, CustomAnimClip> {
  _overridesCache = loadCustomAnimations();
  return _overridesCache;
}

export function getCustomAnimationOverride(
  character: AnimCharacterType,
  actionId: string
): CustomAnimClip | null {
  if (!_overridesCache) {
    _overridesCache = loadCustomAnimations();
  }
  const clip = _overridesCache[`${character}_${actionId}`];
  if (!clip || !clip.keyframes || clip.keyframes.length === 0) {
    return null;
  }
  return clip;
}

export function loadCustomAnimations(): Record<string, CustomAnimClip> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCustomAnimations(overrides: Record<string, CustomAnimClip>): boolean {
  _overridesCache = overrides;
  let persisted = false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
    persisted = true;
  } catch (err) {
    console.error('[AnimationStudio] Failed to save custom animations:', err);
    persisted = false;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CUSTOM_ANIMS_UPDATED_EVENT));
  }
  return persisted;
}

export function clearCustomAnimation(clipId: string): Record<string, CustomAnimClip> {
  const cur = loadCustomAnimations();
  delete cur[clipId];
  saveCustomAnimations(cur);
  return cur;
}

export function getMergedAnimations(overrides: Record<string, CustomAnimClip>): CustomAnimClip[] {
  const defaults = createDefaultAnimationLibrary();
  return defaults.map((d) => (overrides[d.id] ? { ...overrides[d.id], isUserEdited: true } : d));
}

export function applyClipPoseToRig(
  clip: CustomAnimClip,
  time: number,
  character: AnimCharacterType,
  animJoints: Record<string, THREE.Object3D | undefined>,
  blendAlpha = 1
): void {
  const dur = Math.max(0.05, clip.duration);
  const t = clip.loop ? ((time % dur) + dur) % dur : Math.max(0, Math.min(dur, time));
  const pose = sampleClipPose(clip, t, character);
  const bones = getBonesForCharacter(character);
  const deg2rad = Math.PI / 180;
  const alpha = Math.max(0, Math.min(1, blendAlpha));
  const wrapAngle = (from: number, to: number) =>
    from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * alpha;
  // Determine which bones actually have keyframes in this clip so we only override authored bones
  const authoredBones = new Set<BoneTrackKey>();
  for (const kf of clip.keyframes) {
    for (const k of Object.keys(kf.bones) as BoneTrackKey[]) {
      authoredBones.add(k);
    }
  }
  for (const bm of bones) {
    if (!authoredBones.has(bm.key)) continue;
    const obj = animJoints[bm.key];
    if (!obj) continue;
    const tr = pose[bm.key];
    if (!tr) continue;
    const tx = tr.rx * deg2rad;
    const ty = tr.ry * deg2rad;
    const tz = tr.rz * deg2rad;
    if (alpha >= 0.999) {
      obj.rotation.set(tx, ty, tz);
    } else {
      obj.rotation.set(
        wrapAngle(obj.rotation.x, tx),
        wrapAngle(obj.rotation.y, ty),
        wrapAngle(obj.rotation.z, tz)
      );
    }
    if (bm.key === 'body') {
      if (tr.px !== undefined && Math.abs(tr.px) > 0.0001) {
        obj.position.x = alpha >= 0.999 ? tr.px : obj.position.x + (tr.px - obj.position.x) * alpha;
      }
      if (tr.py !== undefined && Math.abs(tr.py) > 0.0001) {
        obj.position.y = alpha >= 0.999 ? tr.py : obj.position.y + (tr.py - obj.position.y) * alpha;
      }
      if (tr.pz !== undefined && Math.abs(tr.pz) > 0.0001) {
        obj.position.z = alpha >= 0.999 ? tr.pz : obj.position.z + (tr.pz - obj.position.z) * alpha;
      }
    }
  }
}

interface RigBoneSnap {
  rx: number;
  ry: number;
  rz: number;
  px: number;
  py: number;
  pz: number;
}

interface RigSmoothState {
  lastClipId: string;
  lastActionId: string;
  lastDuration: number;
  clipTime: number;
  lastWrapped: number;
  blendElapsed: number;
  blendDur: number;
  lastCallMs: number;
  fromBones: Record<string, RigBoneSnap>;
  currentBones: Record<string, RigBoneSnap>;
}

const _rigSmoothStates = new WeakMap<object, RigSmoothState>();

function captureLiveJoints(
  animJoints: Record<string, THREE.Object3D | undefined>,
  bones: BoneMeta[]
): Record<string, RigBoneSnap> {
  const out: Record<string, RigBoneSnap> = {};
  for (const bm of bones) {
    const obj = animJoints[bm.key];
    if (!obj) continue;
    out[bm.key] = {
      rx: obj.rotation.x,
      ry: obj.rotation.y,
      rz: obj.rotation.z,
      px: obj.position.x,
      py: obj.position.y,
      pz: obj.position.z,
    };
  }
  return out;
}

function isMatchingStrideSwap(prevAction: string, nextAction: string): boolean {
  const a = new Set([prevAction, nextAction]);
  return (
    (a.has('walk') && a.has('run')) ||
    (a.has('walk') && a.has('sprint_grab')) ||
    (a.has('walk_combat') && a.has('sprint'))
  );
}

export interface SmoothClipOptions {
  /** Override playback time (seconds) for progress-driven actions like punches, kicks, jump, roar, formation. */
  explicitTime?: number;
  /** Crossfade duration in seconds when entering or switching to this clip. */
  fadeDuration?: number;
}

/**
 * Applies a saved custom animation clip with smoothstep crossfading from the rig's
 * previous rendered pose (or live procedural pose when entering from an unedited action),
 * plus gentle loop-seam blending so saved clips never snap on start or wrap.
 */
export function applyClipPoseToRigSmooth(
  clip: CustomAnimClip,
  dt: number,
  character: AnimCharacterType,
  animJoints: Record<string, THREE.Object3D | undefined>,
  opts?: SmoothClipOptions
): void {
  const bones = getBonesForCharacter(character);
  const dur = Math.max(0.05, clip.duration);
  const safeDt = Math.max(0, Math.min(0.1, dt));
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const fadeDefault = opts?.explicitTime !== undefined ? 0.11 : 0.22;
  const targetFade = Math.max(0.04, opts?.fadeDuration ?? fadeDefault);

  let st = _rigSmoothStates.get(animJoints);
  const isStaleGap = !st || nowMs - st.lastCallMs > 90;

  if (!st) {
    const live = captureLiveJoints(animJoints, bones);
    st = {
      lastClipId: clip.id,
      lastActionId: clip.actionId,
      lastDuration: dur,
      clipTime: opts?.explicitTime ?? 0,
      lastWrapped: 0,
      blendElapsed: 0,
      blendDur: targetFade,
      lastCallMs: nowMs,
      fromBones: live,
      currentBones: { ...live },
    };
    _rigSmoothStates.set(animJoints, st);
  } else if (isStaleGap) {
    // Re-entering custom clip after procedural pose or studio pause: fade in from live pose!
    const live = captureLiveJoints(animJoints, bones);
    st.fromBones = live;
    st.currentBones = { ...live };
    st.lastClipId = clip.id;
    st.lastActionId = clip.actionId;
    st.lastDuration = dur;
    st.clipTime = opts?.explicitTime ?? 0;
    st.lastWrapped = 0;
    st.blendElapsed = 0;
    st.blendDur = targetFade;
  } else if (clip.id !== st.lastClipId) {
    const preservePhase =
      opts?.explicitTime === undefined && isMatchingStrideSwap(st.lastActionId, clip.actionId);
    const nextTime =
      opts?.explicitTime !== undefined
        ? opts.explicitTime
        : preservePhase && st.lastDuration > 0.01
          ? ((st.clipTime % st.lastDuration) / st.lastDuration) * dur
          : 0;
    st.fromBones = { ...st.currentBones };
    // Ensure any newly authored bone not yet in currentBones seeds from live joint pose
    const live = captureLiveJoints(animJoints, bones);
    for (const k of Object.keys(live)) {
      if (!st.fromBones[k]) st.fromBones[k] = live[k];
    }
    st.lastClipId = clip.id;
    st.lastActionId = clip.actionId;
    st.lastDuration = dur;
    st.clipTime = nextTime;
    st.lastWrapped = clip.loop ? ((nextTime % dur) + dur) % dur : Math.max(0, Math.min(dur, nextTime));
    st.blendElapsed = 0;
    st.blendDur = targetFade;
  } else if (opts?.explicitTime !== undefined) {
    // Progress-driven clip restarting from near 0 -> fade smoothly from last rendered pose!
    if (opts.explicitTime < st.lastWrapped - dur * 0.35) {
      st.fromBones = { ...st.currentBones };
      st.blendElapsed = 0;
      st.blendDur = targetFade;
    }
    st.clipTime = opts.explicitTime;
  } else {
    st.clipTime += safeDt;
  }

  st.lastCallMs = nowMs;

  const rawTime = opts?.explicitTime !== undefined ? opts.explicitTime : st.clipTime;
  const wrappedT = clip.loop ? ((rawTime % dur) + dur) % dur : Math.max(0, Math.min(dur, rawTime));

  // If a looping clip wraps around, apply a gentle mini crossfade so unclosed loop seams never pop!
  if (
    clip.loop &&
    opts?.explicitTime === undefined &&
    !isStaleGap &&
    st.blendElapsed >= st.blendDur &&
    wrappedT < st.lastWrapped - dur * 0.25
  ) {
    st.fromBones = { ...st.currentBones };
    st.blendElapsed = 0;
    st.blendDur = 0.1;
  }
  st.lastWrapped = wrappedT;

  st.blendElapsed = Math.min(st.blendDur, st.blendElapsed + safeDt);
  const rawFrac = st.blendDur > 0.001 ? Math.min(1, st.blendElapsed / st.blendDur) : 1;
  const w = rawFrac * rawFrac * (3 - 2 * rawFrac); // Smooth ease-in / ease-out!

  const pose = sampleClipPose(clip, wrappedT, character);
  const deg2rad = Math.PI / 180;
  const wrapAngle = (from: number, to: number) =>
    from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * w;

  const authoredBones = new Set<BoneTrackKey>();
  for (const kf of clip.keyframes) {
    for (const k of Object.keys(kf.bones) as BoneTrackKey[]) {
      authoredBones.add(k);
    }
  }

  for (const bm of bones) {
    const obj = animJoints[bm.key];
    if (!obj) continue;
    if (!authoredBones.has(bm.key)) {
      st.currentBones[bm.key] = {
        rx: obj.rotation.x,
        ry: obj.rotation.y,
        rz: obj.rotation.z,
        px: obj.position.x,
        py: obj.position.y,
        pz: obj.position.z,
      };
      continue;
    }
    const tr = pose[bm.key];
    if (!tr) continue;
    const from = st.fromBones[bm.key] ?? {
      rx: obj.rotation.x,
      ry: obj.rotation.y,
      rz: obj.rotation.z,
      px: obj.position.x,
      py: obj.position.y,
      pz: obj.position.z,
    };
    const tx = tr.rx * deg2rad;
    const ty = tr.ry * deg2rad;
    const tz = tr.rz * deg2rad;

    const fx = w >= 0.999 ? tx : wrapAngle(from.rx, tx);
    const fy = w >= 0.999 ? ty : wrapAngle(from.ry, ty);
    const fz = w >= 0.999 ? tz : wrapAngle(from.rz, tz);
    obj.rotation.set(fx, fy, fz);

    let px = obj.position.x;
    let py = obj.position.y;
    let pz = obj.position.z;
    if (bm.key === 'body') {
      if (tr.px !== undefined && Math.abs(tr.px) > 0.0001) {
        px = w >= 0.999 ? tr.px : from.px + (tr.px - from.px) * w;
        obj.position.x = px;
      }
      if (tr.py !== undefined && Math.abs(tr.py) > 0.0001) {
        py = w >= 0.999 ? tr.py : from.py + (tr.py - from.py) * w;
        obj.position.y = py;
      }
      if (tr.pz !== undefined && Math.abs(tr.pz) > 0.0001) {
        pz = w >= 0.999 ? tr.pz : from.pz + (tr.pz - from.pz) * w;
        obj.position.z = pz;
      }
    }
    st.currentBones[bm.key] = { rx: fx, ry: fy, rz: fz, px, py, pz };
  }
}

function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}

export function sampleClipPose(
  clip: CustomAnimClip,
  time: number,
  character: AnimCharacterType
): Record<BoneTrackKey, BoneTransform> {
  const out = {} as Record<BoneTrackKey, BoneTransform>;
  const bones = getBonesForCharacter(character);
  const kfs = [...clip.keyframes].sort((a, b) => a.time - b.time);

  for (const bm of bones) {
    const key = bm.key;
    const track: Array<{ t: number; v: BoneTransform }> = [];
    for (const f of kfs) {
      const val = f.bones[key];
      if (val) track.push({ t: f.time, v: val });
    }
    if (track.length === 0) {
      out[key] = { rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 };
      continue;
    }
    if (track.length === 1 || time <= track[0].t) {
      const v = track[0].v;
      out[key] = {
        rx: v.rx,
        ry: v.ry,
        rz: v.rz,
        px: v.px,
        py: v.py,
        pz: v.pz,
      };
      continue;
    }
    const last = track[track.length - 1];
    if (time >= last.t) {
      // Smoothly interpolate wrap gap if last keyframe ends before clip duration on a looping clip
      if (clip.loop && last.t < clip.duration - 0.02) {
        const wrapSpan = Math.max(0.0001, clip.duration - last.t + track[0].t);
        const alpha = Math.max(0, Math.min(1, (time - last.t) / wrapSpan));
        const a = last.v;
        const b = track[0].v;
        out[key] = {
          rx: a.rx + shortestAngleDiffDeg(b.rx, a.rx) * alpha,
          ry: a.ry + shortestAngleDiffDeg(b.ry, a.ry) * alpha,
          rz: a.rz + shortestAngleDiffDeg(b.rz, a.rz) * alpha,
          px: a.px !== undefined && b.px !== undefined ? a.px + (b.px - a.px) * alpha : a.px,
          py: a.py !== undefined && b.py !== undefined ? a.py + (b.py - a.py) * alpha : a.py,
          pz: a.pz !== undefined && b.pz !== undefined ? a.pz + (b.pz - a.pz) * alpha : a.pz,
        };
      } else {
        const v = last.v;
        out[key] = {
          rx: v.rx,
          ry: v.ry,
          rz: v.rz,
          px: v.px,
          py: v.py,
          pz: v.pz,
        };
      }
      continue;
    }
    let a = track[0];
    let b = last;
    for (let i = 0; i < track.length - 1; i++) {
      if (time >= track[i].t && time <= track[i + 1].t) {
        a = track[i];
        b = track[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, b.t - a.t);
    const rawFrac = (time - a.t) / span;
    // Dense real captured curves stay silky-constant with linear interp; sparse hand keys use smooth easeInOut
    const alpha = track.length >= 6 ? rawFrac : easeInOut(rawFrac);
    out[key] = {
      rx: a.v.rx + shortestAngleDiffDeg(b.v.rx, a.v.rx) * alpha,
      ry: a.v.ry + shortestAngleDiffDeg(b.v.ry, a.v.ry) * alpha,
      rz: a.v.rz + shortestAngleDiffDeg(b.v.rz, a.v.rz) * alpha,
      px: a.v.px !== undefined && b.v.px !== undefined ? a.v.px + (b.v.px - a.v.px) * alpha : a.v.px,
      py: a.v.py !== undefined && b.v.py !== undefined ? a.v.py + (b.v.py - a.v.py) * alpha : a.v.py,
      pz: a.v.pz !== undefined && b.v.pz !== undefined ? a.v.pz + (b.v.pz - a.v.pz) * alpha : a.v.pz,
    };
  }
  return out;
}

export function mirrorPoseLR(
  pose: Record<BoneTrackKey, BoneTransform>,
  character: AnimCharacterType
): Record<BoneTrackKey, BoneTransform> {
  const next: Record<BoneTrackKey, BoneTransform> = { ...pose };
  const bones = getBonesForCharacter(character);
  for (const bm of bones) {
    if (bm.mirrorKey && bm.key.startsWith('l')) {
      const lv = pose[bm.key] ?? ZERO_BONE;
      const rv = pose[bm.mirrorKey] ?? ZERO_BONE;
      next[bm.key] = { ...rv, rx: rv.rx, ry: -rv.ry, rz: -rv.rz };
      next[bm.mirrorKey] = { ...lv, rx: lv.rx, ry: -lv.ry, rz: -lv.rz };
    } else if (!bm.mirrorKey) {
      const v = pose[bm.key] ?? ZERO_BONE;
      next[bm.key] = { ...v, ry: -v.ry, rz: -v.rz };
    }
  }
  return next;
}

export function upsertKeyframeBone(
  clip: CustomAnimClip,
  time: number,
  bone: BoneTrackKey,
  value: BoneTransform
): CustomAnimClip {
  const rounded = Math.round(time * 30) / 30;
  const eps = 0.025;
  const nextKfs = clip.keyframes.map((k) => ({ ...k, bones: { ...k.bones } }));
  const idx = nextKfs.findIndex((k) => Math.abs(k.time - rounded) <= eps);
  if (idx >= 0) {
    nextKfs[idx].bones[bone] = { ...value };
  } else {
    nextKfs.push({ time: rounded, bones: { [bone]: { ...value } } });
    nextKfs.sort((a, b) => a.time - b.time);
  }
  return { ...clip, keyframes: nextKfs, isUserEdited: true, updatedAt: Date.now() };
}

export function upsertFullPoseKeyframe(
  clip: CustomAnimClip,
  time: number,
  pose: Record<BoneTrackKey, BoneTransform>
): CustomAnimClip {
  const rounded = Math.round(time * 30) / 30;
  const eps = 0.025;
  const cloned: Partial<Record<BoneTrackKey, BoneTransform>> = {};
  for (const k of Object.keys(pose) as BoneTrackKey[]) {
    cloned[k] = { ...pose[k] };
  }
  const nextKfs = clip.keyframes.map((k) => ({ ...k, bones: { ...k.bones } }));
  const idx = nextKfs.findIndex((k) => Math.abs(k.time - rounded) <= eps);
  if (idx >= 0) {
    nextKfs[idx].bones = cloned;
  } else {
    nextKfs.push({ time: rounded, bones: cloned });
    nextKfs.sort((a, b) => a.time - b.time);
  }
  return { ...clip, keyframes: nextKfs, isUserEdited: true, updatedAt: Date.now() };
}

export function deleteKeyframeBone(
  clip: CustomAnimClip,
  time: number,
  bone: BoneTrackKey
): CustomAnimClip {
  const eps = 0.03;
  const nextKfs = clip.keyframes
    .map((k) => {
      if (Math.abs(k.time - time) > eps) return k;
      const nb = { ...k.bones };
      delete nb[bone];
      return { ...k, bones: nb };
    })
    .filter((k) => Object.keys(k.bones).length > 0);
  return { ...clip, keyframes: nextKfs, isUserEdited: true, updatedAt: Date.now() };
}

/** Delete multiple keyframes across any bones & timestamps in one atomic operation. */
export function deleteKeyframesBulk(
  clip: CustomAnimClip,
  targets: Array<{ bone: BoneTrackKey; time: number }>
): CustomAnimClip {
  if (targets.length === 0) return clip;
  const eps = 0.015;
  const nextKfs = clip.keyframes
    .map((k) => {
      let changed = false;
      const nb = { ...k.bones };
      for (const t of targets) {
        if (Math.abs(k.time - t.time) <= eps && nb[t.bone]) {
          delete nb[t.bone];
          changed = true;
        }
      }
      return changed ? { ...k, bones: nb } : k;
    })
    .filter((k) => Object.keys(k.bones).length > 0);
  return { ...clip, keyframes: nextKfs, isUserEdited: true, updatedAt: Date.now() };
}

export interface CopiedKeyframeItem {
  bone: BoneTrackKey;
  dt: number; // relative offset from earliest copied keyframe
  value: BoneTransform;
}

/** Paste copied keyframes anchored at targetTime (auto-extending clip duration if needed, up to 10s). */
export function pasteKeyframesAtTime(
  clip: CustomAnimClip,
  items: CopiedKeyframeItem[],
  targetTime: number,
  character: AnimCharacterType
): { clip: CustomAnimClip; pastedIds: Array<{ bone: BoneTrackKey; time: number }> } {
  if (items.length === 0) return { clip, pastedIds: [] };
  const validBones = new Set(getBonesForCharacter(character).map((b) => b.key));
  const eps = 0.015;
  const nextKfs = clip.keyframes.map((k) => ({ time: k.time, bones: { ...k.bones } }));
  const pastedIds: Array<{ bone: BoneTrackKey; time: number }> = [];
  let maxTime = clip.duration;

  for (const item of items) {
    if (!validBones.has(item.bone)) continue;
    const rawT = Math.max(0, Math.min(10, targetTime + item.dt));
    const snapped = Math.round(rawT * 30) / 30;
    if (snapped > maxTime) maxTime = snapped;
    const idx = nextKfs.findIndex((k) => Math.abs(k.time - snapped) <= eps);
    if (idx >= 0) {
      nextKfs[idx].bones[item.bone] = { ...item.value };
      pastedIds.push({ bone: item.bone, time: nextKfs[idx].time });
    } else {
      nextKfs.push({ time: snapped, bones: { [item.bone]: { ...item.value } } });
      pastedIds.push({ bone: item.bone, time: snapped });
    }
  }
  nextKfs.sort((a, b) => a.time - b.time);
  return {
    clip: {
      ...clip,
      duration: Math.max(clip.duration, Math.round(maxTime * 100) / 100),
      keyframes: nextKfs,
      isUserEdited: true,
      updatedAt: Date.now(),
    },
    pastedIds,
  };
}

/** Atomically move multiple keyframes from their original timestamps to new timestamps (snapped to 30fps). */
export function moveKeyframesBulk(
  clip: CustomAnimClip,
  moves: Array<{ bone: BoneTrackKey; fromTime: number; toTime: number }>
): { clip: CustomAnimClip; newIds: Array<{ bone: BoneTrackKey; time: number }> } {
  if (moves.length === 0) return { clip, newIds: [] };
  const eps = 0.015;
  const extracted: Array<{ bone: BoneTrackKey; toTime: number; value: BoneTransform }> = [];
  const nextKfs = clip.keyframes.map((k) => ({ time: k.time, bones: { ...k.bones } }));

  // First extract all moving bone keys so swaps/overlaps never destroy data
  for (const m of moves) {
    const idx = nextKfs.findIndex((k) => Math.abs(k.time - m.fromTime) <= eps && Boolean(k.bones[m.bone]));
    if (idx >= 0) {
      const val = nextKfs[idx].bones[m.bone]!;
      extracted.push({ bone: m.bone, toTime: Math.max(0, Math.min(clip.duration, Math.round(m.toTime * 30) / 30)), value: { ...val } });
      delete nextKfs[idx].bones[m.bone];
    }
  }
  const cleaned = nextKfs.filter((k) => Object.keys(k.bones).length > 0);
  const newIds: Array<{ bone: BoneTrackKey; time: number }> = [];

  for (const ex of extracted) {
    const idx = cleaned.findIndex((k) => Math.abs(k.time - ex.toTime) <= eps);
    if (idx >= 0) {
      cleaned[idx].bones[ex.bone] = ex.value;
      newIds.push({ bone: ex.bone, time: cleaned[idx].time });
    } else {
      cleaned.push({ time: ex.toTime, bones: { [ex.bone]: ex.value } });
      newIds.push({ bone: ex.bone, time: ex.toTime });
    }
  }
  cleaned.sort((a, b) => a.time - b.time);
  return {
    clip: { ...clip, keyframes: cleaned, isUserEdited: true, updatedAt: Date.now() },
    newIds,
  };
}

/** Copy all keyframes, duration, and loop flag from sourceClip onto targetClip (filtering to bones valid on target character). */
export function copyClipContentToTarget(
  sourceClip: CustomAnimClip,
  targetClip: CustomAnimClip
): CustomAnimClip {
  const validBones = new Set(getBonesForCharacter(targetClip.character).map((b) => b.key));
  const copiedKfs: AnimKeyframe[] = sourceClip.keyframes
    .map((k) => {
      const bones: Partial<Record<BoneTrackKey, BoneTransform>> = {};
      for (const bk of Object.keys(k.bones) as BoneTrackKey[]) {
        if (validBones.has(bk) && k.bones[bk]) {
          bones[bk] = { ...k.bones[bk]! };
        }
      }
      return { time: k.time, bones };
    })
    .filter((k) => Object.keys(k.bones).length > 0);

  return {
    ...targetClip,
    duration: sourceClip.duration,
    loop: sourceClip.loop,
    keyframes: copiedKfs,
    isUserEdited: true,
    updatedAt: Date.now(),
  };
}
