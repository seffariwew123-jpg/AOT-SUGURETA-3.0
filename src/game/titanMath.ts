import type {
  BodyPartsMap,
  TitanPartKey,
  TitanPartsMap,
  TitanType,
  TowerCollider,
} from './types';

export type CrawlHeightStage = 'knees' | 'belly' | 'chest';
export type CrawlArmState = 'full' | 'stump' | 'none';
export type CrawlMode = 'normal' | 'oneArm' | 'stumpWalk' | 'inchworm' | 'immobile';

export interface TitanMovePenalty {
  crawling: boolean;
  crawlArms: number;
  crawlHeightStage: CrawlHeightStage;
  crawlArmStateL: CrawlArmState;
  crawlArmStateR: CrawlArmState;
  crawlMode: CrawlMode;
  canCrawl: boolean;
  limping: boolean;
  missingLeg: boolean;
  footOnlyInjured: boolean;
  bothFeetLost: boolean;
  bothHandsLost: boolean;
  limpSide: -1 | 0 | 1;
  armless: boolean;
}

export interface TitanCombatCaps {
  canLeftArmPunch: boolean;
  canRightArmPunch: boolean;
  canBlock: boolean;
  canLeftKick: boolean;
  canRightKick: boolean;
  canGrab: boolean;
}

export type TitanHighFallOutcome =
  | 'armoredBreakArmor'
  | 'armoredExplodeLegs'
  | 'femaleBreakFootIce'
  | 'explodeLegs'
  | 'pendingRoar'
  | 'softLand';

export function createInitialBodyParts(): BodyPartsMap {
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

export function createInitialTitanParts(): TitanPartsMap {
  return {
    head: { hp: 100, maxHp: 100, state: 'ok' },
    upperTorso: { hp: 100, maxHp: 100, state: 'ok' },
    lowerTorso: { hp: 100, maxHp: 100, state: 'ok' },
    leftUpperArm: { hp: 100, maxHp: 100, state: 'ok' },
    leftLowerArm: { hp: 100, maxHp: 100, state: 'ok' },
    leftHand: { hp: 100, maxHp: 100, state: 'ok' },
    rightUpperArm: { hp: 100, maxHp: 100, state: 'ok' },
    rightLowerArm: { hp: 100, maxHp: 100, state: 'ok' },
    rightHand: { hp: 100, maxHp: 100, state: 'ok' },
    leftUpperLeg: { hp: 100, maxHp: 100, state: 'ok' },
    leftLowerLeg: { hp: 100, maxHp: 100, state: 'ok' },
    leftFoot: { hp: 100, maxHp: 100, state: 'ok' },
    rightUpperLeg: { hp: 100, maxHp: 100, state: 'ok' },
    rightLowerLeg: { hp: 100, maxHp: 100, state: 'ok' },
    rightFoot: { hp: 100, maxHp: 100, state: 'ok' },
  };
}

export function isTitanPartIntact(parts: TitanPartsMap, part: TitanPartKey): boolean {
  const st = parts[part].state;
  return st === 'ok' || st === 'damaged';
}

/** Realistic functional check: a nearly reformed limb (bone+muscle+skin >= 72%) can already bear weight or pull! */
export function isTitanPartUsable(
  parts: TitanPartsMap,
  part: TitanPartKey,
  regenTimers?: Partial<Record<TitanPartKey, number>>,
  regenDuration = 30,
  threshold = 0.72
): boolean {
  const st = parts[part].state;
  if (st === 'ok' || st === 'damaged') return true;
  if (st === 'regenerating' && regenTimers && regenDuration > 0) {
    return (regenTimers[part] ?? 0) / regenDuration >= threshold;
  }
  return false;
}

export function isTitanPartWaitingForParent(
  parts: TitanPartsMap,
  regenTimers: Partial<Record<TitanPartKey, number>>,
  regenDuration: number,
  part: TitanPartKey
): boolean {
  const lowerTorsoBlocked =
    parts.lowerTorso.state === 'severed' ||
    (parts.lowerTorso.state === 'regenerating' &&
      (regenTimers.lowerTorso ?? 0) / regenDuration < 0.44);

  const parentIncomplete = (pk: TitanPartKey): boolean => {
    const st = parts[pk].state;
    if (st === 'severed') return true;
    if (st === 'regenerating') {
      return (regenTimers[pk] ?? 0) / regenDuration < 0.44;
    }
    return false;
  };

  if (part === 'leftLowerArm') return parentIncomplete('leftUpperArm');
  if (part === 'leftHand') return parentIncomplete('leftUpperArm') || parentIncomplete('leftLowerArm');
  if (part === 'rightLowerArm') return parentIncomplete('rightUpperArm');
  if (part === 'rightHand') return parentIncomplete('rightUpperArm') || parentIncomplete('rightLowerArm');
  if (part === 'leftUpperLeg' || part === 'rightUpperLeg') return lowerTorsoBlocked;
  if (part === 'leftLowerLeg') return lowerTorsoBlocked || parentIncomplete('leftUpperLeg');
  if (part === 'leftFoot') {
    return lowerTorsoBlocked || parentIncomplete('leftUpperLeg') || parentIncomplete('leftLowerLeg');
  }
  if (part === 'rightLowerLeg') return lowerTorsoBlocked || parentIncomplete('rightUpperLeg');
  if (part === 'rightFoot') {
    return lowerTorsoBlocked || parentIncomplete('rightUpperLeg') || parentIncomplete('rightLowerLeg');
  }
  return false;
}

export function computeTitanMovePenalty(
  parts: TitanPartsMap,
  regenTimers?: Partial<Record<TitanPartKey, number>>,
  regenDuration = 30
): TitanMovePenalty {
  const u = (k: TitanPartKey, thresh = 0.72) => isTitanPartUsable(parts, k, regenTimers, regenDuration, thresh);
  const lowerOk = u('lowerTorso', 0.65);

  const upperArmL = u('leftUpperArm', 0.65);
  const lowerArmL = upperArmL && u('leftLowerArm', 0.70);
  const upperArmR = u('rightUpperArm', 0.65);
  const lowerArmR = upperArmR && u('rightLowerArm', 0.70);

  const upperLegL = lowerOk && u('leftUpperLeg', 0.68);
  const lowerLegL = upperLegL && u('leftLowerLeg', 0.72);
  const upperLegR = lowerOk && u('rightUpperLeg', 0.68);
  const lowerLegR = upperLegR && u('rightLowerLeg', 0.72);

  const footL = lowerLegL && u('leftFoot', 0.68);
  const footR = lowerLegR && u('rightFoot', 0.68);
  const handL = lowerArmL && u('leftHand', 0.68);
  const handR = lowerArmR && u('rightHand', 0.68);

  const hasAnyLowerLeg = lowerLegL || lowerLegR;
  const armless = !upperArmL && !upperArmR;

  const crawlArmStateL: CrawlArmState = !upperArmL ? 'none' : lowerArmL ? 'full' : 'stump';
  const crawlArmStateR: CrawlArmState = !upperArmR ? 'none' : lowerArmR ? 'full' : 'stump';
  const fullArms = (crawlArmStateL === 'full' ? 1 : 0) + (crawlArmStateR === 'full' ? 1 : 0);
  const stumpArms = (crawlArmStateL === 'stump' ? 1 : 0) + (crawlArmStateR === 'stump' ? 1 : 0);

  // Crawl triggers ONLY when lower torso or BOTH lower legs are gone.
  // If armless but still has lower legs -> stays upright and walks on its legs!
  const crawling = !lowerOk || !hasAnyLowerLeg;

  // Progressive body-ground contact height:
  const crawlHeightStage: CrawlHeightStage = !lowerOk
    ? 'chest'
    : upperLegL || upperLegR
      ? 'knees'
      : 'belly';

  let crawlMode: CrawlMode = 'normal';
  let canCrawl = false;
  if (!crawling) {
    crawlMode = 'normal';
    canCrawl = false;
  } else if (armless) {
    if (lowerOk && (upperLegL || upperLegR)) {
      // Lost BOTH entire arms AND BOTH lower legs, only upper thighs remain -> true inchworm crawl!
      crawlMode = 'inchworm';
      canCrawl = true;
    } else {
      crawlMode = 'immobile';
      canCrawl = false;
    }
  } else if (fullArms >= 2) {
    crawlMode = 'normal';
    canCrawl = true;
  } else if (fullArms === 1) {
    // Lost 1 lower arm OR 1 upper arm -> drags using the single remaining full arm!
    crawlMode = 'oneArm';
    canCrawl = true;
  } else if (stumpArms >= 2) {
    // Lost BOTH lower arms (upper arms remain) -> drops back lower & shuffles forward on upper-arm stumps!
    crawlMode = 'stumpWalk';
    canCrawl = true;
  } else {
    crawlMode = 'immobile';
    canCrawl = false;
  }

  const crawlArms = fullArms;
  const missingLeg = !lowerLegL || !lowerLegR;
  const bothFeetLost = !crawling && !missingLeg && !footL && !footR;
  const bothHandsLost = !handL && !handR;
  const footOnlyInjured = !crawling && !missingLeg && (!footL || !footR);
  const limping = !crawling && (missingLeg || footOnlyInjured);
  const limpSide: -1 | 0 | 1 = !limping ? 0 : !lowerLegL || !footL ? -1 : 1;

  return {
    crawling,
    crawlArms,
    crawlHeightStage,
    crawlArmStateL,
    crawlArmStateR,
    crawlMode,
    canCrawl,
    limping,
    missingLeg,
    footOnlyInjured,
    bothFeetLost,
    bothHandsLost,
    limpSide,
    armless,
  };
}

export function computeTitanCombatCaps(
  parts: TitanPartsMap,
  regenTimers?: Partial<Record<TitanPartKey, number>>,
  regenDuration = 30
): TitanCombatCaps {
  const u = (k: TitanPartKey, thresh = 0.72) => isTitanPartUsable(parts, k, regenTimers, regenDuration, thresh);
  const canLeftArmPunch = u('leftUpperArm', 0.65) && u('leftLowerArm', 0.72);
  const canRightArmPunch = u('rightUpperArm', 0.65) && u('rightLowerArm', 0.72);
  const canBlock = canLeftArmPunch && canRightArmPunch;
  const canLeftKick = u('lowerTorso', 0.65) && u('leftUpperLeg', 0.68) && u('leftLowerLeg', 0.72);
  const canRightKick = u('lowerTorso', 0.65) && u('rightUpperLeg', 0.68) && u('rightLowerLeg', 0.72);
  const canGrab = canLeftArmPunch || canRightArmPunch;
  return { canLeftArmPunch, canRightArmPunch, canBlock, canLeftKick, canRightKick, canGrab };
}

export interface CrawlTargets {
  bodyY: number;
  bodyZ: number;
  bodyRotX: number;
  bodyRotZ: number;
  torsoX: number;
  torsoY: number;
  lShX: number;
  rShX: number;
  lShZ: number;
  rShZ: number;
  lElbX: number;
  rElbX: number;
  lHipX: number;
  rHipX: number;
  lKneeX: number;
  rKneeX: number;
  headX: number;
  headY: number;
  headZ: number;
  jawX: number;
}

/**
 * Mathematically exact FK progressive limb-loss crawl posture in unscaled Titan local units (-Z forward):
 *  - 'knees': true quadrupedal knee-crawl (bodyRotX = -1.16), knee stumps touch y=0, chest lifted ~4.4 units, hands pull on ground
 *  - 'belly': upper legs gone (bodyRotX = -1.34), belly rests flush on y=0, chest slightly propped up, arms pull ahead along dirt
 *  - 'chest': lowerTorso gone (bodyRotX = -1.52), chest lies flat flush on y=0, elbows splayed out pulling along dirt
 * Arm states:
 *  - 2 full: symmetric alternating crawl with hand staying cleanly above dirt
 *  - 1 full + 1 stump: tilts down toward stump side, slower labored pull with stump
 *  - 1 full + 1 none: heavy tilt toward missing side, cheek/head drops & drags low on ground, slow single-arm drag
 *  - 0 full: collapsed flat/low onto ground, immobile (only tiny weak twitch)
 */
export function computeCrawlTargets(params: {
  heightStage: CrawlHeightStage;
  armL: CrawlArmState;
  armR: CrawlArmState;
  moving: boolean;
  phase: number;
  time: number;
  breathe: number;
  punchL?: number;
  punchR?: number;
  rigType?: 'attack' | 'female' | 'armored';
  crawlMode?: CrawlMode;
}): CrawlTargets {
  const { heightStage, armL, armR, moving, phase, time, breathe } = params;
  const isArmored = params.rigType === 'armored';
  const punchL = params.punchL ?? 0;
  const punchR = params.punchR ?? 0;
  const fullL = armL === 'full';
  const fullR = armR === 'full';
  const mode = params.crawlMode;
  const canMove = (fullL || fullR || mode === 'stumpWalk' || mode === 'inchworm') && moving;
  const pull = canMove ? Math.sin(phase) : 0;
  const liftBob = canMove ? Math.abs(Math.sin(phase)) * 0.14 : breathe * 0.03;
  const twoFull = fullL && fullR;
  const oneFullOneStump = (fullL && armR === 'stump') || (fullR && armL === 'stump');
  const oneFullOneNone = (fullL && armR === 'none') || (fullR && armL === 'none');
  const twoStumps = armL === 'stump' && armR === 'stump';
  const noFull = !fullL && !fullR;

  // Rig joint dimensions matching titan.ts / femaleTitan.ts / armoredTitan.ts verbatim
  const pelvisY = 7.4;
  const hipY = isArmored ? 6.96 : 7.1;
  const waistY = isArmored ? 8.25 : 7.9;
  const thighLen = isArmored ? 3.28 : 3.4;
  const chestLocalY = isArmored ? 2.8 : 2.6;
  const bellyFrontZ = isArmored ? -1.02 : -0.82;
  const chestFrontZ = isArmored ? -1.32 : -1.1;
  const kneeBotOff = 0.36;

  // Right-handed rotation around +X: (0, y, z) -> (0, y*cos(a) - z*sin(a), y*sin(a) + z*cos(a))
  const rotY = (y: number, z: number, a: number) => y * Math.cos(a) - z * Math.sin(a);

  let bodyRotX = -1.28;
  let torsoX = 0.08;
  let headX = 0.92;
  let lHipX = 0.62;
  let rHipX = 0.62;
  let lKneeX = -1.15;
  let rKneeX = -1.15;
  let bodyZ = 8.4;
  let armBaseX = 1.32;
  let armSwingX = 0.28;
  let elbBaseX = 0.22;
  let elbBendX = 0.22;
  let shSplayZ = 0.35;

  if (heightStage === 'belly') {
    bodyRotX = -1.42;
    torsoX = 0.08;
    headX = 0.88;
    lHipX = 0.14;
    rHipX = 0.14;
    lKneeX = -0.2;
    rKneeX = -0.2;
    bodyZ = 9.5;
    armBaseX = 2.04;
    armSwingX = 0.26;
    elbBaseX = 0.32;
    elbBendX = 0.26;
    shSplayZ = 0.56;
  } else if (heightStage === 'chest') {
    bodyRotX = -1.52;
    torsoX = 0.02;
    headX = 1.06;
    lHipX = 0.08;
    rHipX = 0.08;
    lKneeX = -0.1;
    rKneeX = -0.1;
    bodyZ = 10.6;
    armBaseX = 2.52;
    armSwingX = 0.22;
    elbBaseX = 0.26;
    elbBendX = 0.22;
    shSplayZ = 0.72;
  }

  let bodyRotZ = 0;
  let torsoY = 0;
  let headY = Math.sin(time * 1.1) * 0.05;
  let headZ = 0;
  let lShX = armBaseX;
  let rShX = armBaseX;
  let lShZ = -shSplayZ;
  let rShZ = shSplayZ;
  let lElbX = elbBaseX;
  let rElbX = elbBaseX;
  let jawX = -0.05;
  let extraDropY = 0;
  let inchArchBlend = -1; // >= 0 overrides bodyY solve with smooth flat-belly <-> knee-arch FK lerp

  if (mode === 'inchworm') {
    // Lost BOTH entire upper arms, still has legs -> true face-down inchworm crawl!
    // Cycle: extend legs straight back & drop belly/chest flat on dirt -> tuck knees under & arch belly UP -> repeat!
    const wave = canMove ? Math.sin(phase) : 1.0; // +1 = flat extended on belly, -1 = knees tucked & belly arched up
    const arch = canMove ? Math.max(0, Math.min(1, (1 - wave) * 0.5)) : 0; // 0 = flat extended, 1 = arched tucked
    inchArchBlend = arch;
    bodyRotX = -1.55 + arch * 0.19; // -1.55 flat -> -1.36 arched
    bodyRotZ = canMove ? Math.sin(phase * 0.5) * 0.05 : 0;
    torsoX = -0.02 - arch * 0.2; // keep head & chest sliding LOW during arch!
    torsoY = 0;
    bodyZ = 9.4 + (1 - arch) * 0.75;
    // Head stays low resting/sliding forward near the ground!
    headX = 0.28 + arch * 0.14;
    headY = Math.sin(time * 1.4) * 0.08;
    headZ = 0.14;
    lShX = 0;
    rShX = 0;
    lShZ = -0.3;
    rShZ = 0.3;
    lElbX = 0;
    rElbX = 0;
    // Extend legs straight back flat on dirt (arch=0) -> tuck knees sharply under (arch=1)
    lHipX = -0.06 + arch * 0.8;
    rHipX = -0.06 + arch * 0.8;
    lKneeX = -0.04 - arch * 1.56;
    rKneeX = -0.04 - arch * 1.56;
    jawX = -0.14;
  } else if (twoFull) {
    bodyRotZ = canMove ? pull * 0.09 : 0;
    torsoY = canMove ? -pull * 0.14 : 0;
    lShX = armBaseX + pull * armSwingX;
    rShX = armBaseX - pull * armSwingX;
    lElbX = elbBaseX + Math.max(0, -pull) * elbBendX;
    rElbX = elbBaseX + Math.max(0, pull) * elbBendX;
  } else if (oneFullOneStump) {
    // Lost lower arm on one side + both lower legs -> drops low, tilts to stump side, drags strictly with the ONE full arm!
    const stumpLeft = armL === 'stump';
    const sideSign = stumpLeft ? 1 : -1;
    if (heightStage === 'knees') {
      bodyRotX = -1.42;
      lHipX = 0.42;
      rHipX = 0.42;
      lKneeX = -0.98;
      rKneeX = -0.98;
      torsoX = 0.02;
    }
    bodyRotZ = sideSign * 0.18 + (canMove ? pull * 0.14 : 0);
    torsoY = canMove ? -pull * 0.24 - sideSign * 0.12 : -sideSign * 0.08;
    headX = Math.max(0.32, headX - 0.38);
    headY = -sideSign * 0.18 + Math.sin(time * 1.2) * 0.04;
    const oneReachX = heightStage === 'knees' ? 1.82 : armBaseX + 0.08;
    const oneSplay = heightStage === 'knees' ? 0.78 : shSplayZ + 0.1;
    if (stumpLeft) {
      lShX = heightStage === 'knees' ? 1.48 : armBaseX - 0.24;
      lElbX = 0.0;
      lShZ = -(heightStage === 'knees' ? 0.62 : shSplayZ + 0.2);
      rShX = oneReachX + pull * 0.28;
      rElbX = 0.14 + Math.max(0, -pull) * 0.22;
      rShZ = oneSplay;
    } else {
      rShX = heightStage === 'knees' ? 1.48 : armBaseX - 0.24;
      rElbX = 0.0;
      rShZ = heightStage === 'knees' ? 0.62 : shSplayZ + 0.2;
      lShX = oneReachX + pull * 0.28;
      lElbX = 0.14 + Math.max(0, pull) * 0.22;
      lShZ = -oneSplay;
    }
    jawX = -0.1;
  } else if (twoStumps || mode === 'stumpWalk') {
    // Lost BOTH lower arms (upper arms remain) -> back DROPS FLAT HORIZONTAL & shuffles forward directly on upper-arm elbow stumps!
    if (heightStage === 'knees') {
      bodyRotX = -1.48;
      lHipX = 0.36;
      rHipX = 0.36;
      lKneeX = -0.95;
      rKneeX = -0.95;
    } else if (heightStage === 'belly') {
      bodyRotX = -1.52;
    } else {
      bodyRotX = -1.55;
    }
    torsoX = 0.0;
    bodyRotZ = canMove ? pull * 0.14 : 0;
    torsoY = canMove ? -pull * 0.22 : 0;
    const stumpBase = heightStage === 'knees' ? 1.48 : heightStage === 'belly' ? 1.58 : 1.62;
    const stumpSplay = heightStage === 'knees' ? 0.6 : heightStage === 'belly' ? 0.92 : 1.04;
    lShX = stumpBase + pull * 0.28;
    rShX = stumpBase - pull * 0.28;
    lShZ = -stumpSplay;
    rShZ = stumpSplay;
    lElbX = 0.0;
    rElbX = 0.0;
    headX = 0.42;
    headY = canMove ? pull * 0.1 : 0;
    extraDropY = 0;
    jawX = -0.09;
  } else if (oneFullOneNone) {
    // Missing an ENTIRE upper arm -> body & head drop very low onto the dirt, heavy tilt toward missing side, drags on the 1 remaining arm!
    const missingLeft = armL === 'none';
    const sideSign = missingLeft ? 1 : -1;
    bodyRotZ = sideSign * 0.22 + (canMove ? pull * 0.14 : 0);
    if (heightStage === 'knees') {
      bodyRotX = -1.44;
      lHipX = 0.4;
      rHipX = 0.4;
      lKneeX = -0.96;
      rKneeX = -0.96;
      torsoX = 0.0;
    } else {
      torsoX = 0.0;
    }
    torsoY = canMove ? -pull * 0.24 - sideSign * 0.14 : -sideSign * 0.12;
    headX = 0.3;
    headY = sideSign * 0.4;
    headZ = -sideSign * 0.24;
    const armDragBase = heightStage === 'knees' ? 1.84 : armBaseX + 0.06;
    const armDragSplay = heightStage === 'knees' ? 0.8 : shSplayZ + 0.12;
    if (missingLeft) {
      lShX = 0;
      lElbX = 0;
      rShX = armDragBase + pull * 0.28;
      rElbX = 0.14 + Math.max(0, -pull) * 0.22;
      rShZ = armDragSplay;
    } else {
      rShX = 0;
      rElbX = 0;
      lShX = armDragBase + pull * 0.28;
      lElbX = 0.14 + Math.max(0, pull) * 0.22;
      lShZ = -armDragSplay;
    }
    jawX = -0.12;
  } else if (noFull) {
    // Immobile collapsed flat face-down on the ground!
    const twitch = Math.sin(time * 2.1) * 0.035;
    if (heightStage === 'knees') {
      bodyRotX = -1.5;
      lHipX = 0.34;
      rHipX = 0.34;
      lKneeX = -0.9;
      rKneeX = -0.9;
    }
    torsoX = 0.0;
    bodyRotZ = 0.1 + twitch * 0.4;
    headX = 0.24;
    headY = 0.36;
    headZ = -0.22;
    lShX = armL === 'stump' ? 1.52 + twitch : 0;
    rShX = armR === 'stump' ? 1.52 - twitch : 0;
    lShZ = -0.78;
    rShZ = 0.78;
    lElbX = 0.0;
    rElbX = 0.0;
    jawX = -0.1;
  }

  // Exact FK solve for bodyY so the actual contact point sits dead flush on y = 0!
  let solvedBodyY = 0;
  if (inchArchBlend >= 0) {
    const extBellyY = -(rotY(pelvisY, bellyFrontZ, bodyRotX) - 0.38);
    const archKneeY = -(rotY(hipY, 0, bodyRotX) + rotY(-thighLen, 0, bodyRotX + lHipX) - kneeBotOff);
    solvedBodyY = extBellyY + (archKneeY - extBellyY) * inchArchBlend;
  } else if (heightStage === 'knees') {
    const hipWorldY = rotY(hipY, 0, bodyRotX);
    const kneeRelY = hipWorldY + rotY(-thighLen, 0, bodyRotX + lHipX);
    solvedBodyY = -(kneeRelY - kneeBotOff);
  } else if (heightStage === 'belly') {
    const bellyWorldY = rotY(pelvisY, bellyFrontZ, bodyRotX);
    solvedBodyY = -(bellyWorldY - 0.22);
  } else {
    const chestWorldY = rotY(waistY, 0, bodyRotX) + rotY(chestLocalY, chestFrontZ, bodyRotX + torsoX);
    solvedBodyY = -(chestWorldY - 0.18);
  }
  const bodyY = solvedBodyY + (inchArchBlend >= 0 ? 0 : liftBob) + extraDropY;

  // Optional low crawl punch overlay when swinging a remaining full arm
  if (punchL > 0.01 && fullL) {
    lShX += punchL * 0.42;
    lShZ += punchL * 0.22;
    lElbX = Math.max(0.06, lElbX - punchL * 0.28);
    torsoY -= punchL * 0.34;
    jawX -= punchL * 0.2;
  }
  if (punchR > 0.01 && fullR) {
    rShX += punchR * 0.42;
    rShZ -= punchR * 0.22;
    rElbX = Math.max(0.06, rElbX - punchR * 0.28);
    torsoY += punchR * 0.34;
    jawX -= punchR * 0.2;
  }

  return {
    bodyY,
    bodyZ,
    bodyRotX,
    bodyRotZ,
    torsoX,
    torsoY,
    lShX,
    rShX,
    lShZ,
    rShZ,
    lElbX,
    rElbX,
    lHipX,
    rHipX,
    lKneeX,
    rKneeX,
    headX,
    headY,
    headZ,
    jawX,
  };
}

/**
 * Single source of truth for Titan high-freefall landing consequences.
 * High-slam damage ALWAYS takes priority over pending mid-air transform roar!
 */
export function resolveTitanLandingOutcome(params: {
  titanType: TitanType;
  armoredLegArmorBroken: boolean;
  titanHardened: boolean;
  wasPendingRoar: boolean;
  fallDrop: number;
  prevVelY: number;
}): TitanHighFallOutcome {
  const isHighSlam = params.fallDrop >= 68 || params.prevVelY <= -88;
  if (isHighSlam) {
    if (params.titanType === 'armored') {
      return params.armoredLegArmorBroken ? 'armoredExplodeLegs' : 'armoredBreakArmor';
    }
    if (params.titanType === 'female' && params.titanHardened) {
      return 'femaleBreakFootIce';
    }
    return 'explodeLegs';
  }
  if (params.wasPendingRoar) {
    return 'pendingRoar';
  }
  return 'softLand';
}

/** Fast 2D segment-vs-AABB line-of-sight check so Mindless Titans cannot see through walls/buildings! */
export function hasSegmentLineOfSight2D(
  colliders: ReadonlyArray<TowerCollider>,
  ax: number,
  az: number,
  eyeY: number,
  bx: number,
  bz: number,
  targetY: number,
  crystalActive: boolean,
  crystalId: string,
  crystalBridgePrefix: string
): boolean {
  const segDx = bx - ax;
  const segDz = bz - az;
  const minSightH = Math.min(eyeY, targetY) + 1.2;

  for (let i = 0; i < colliders.length; i++) {
    const col = colliders[i];
    const isCrystal = col.id === crystalId || col.id.startsWith(crystalBridgePrefix);
    if (isCrystal && !crystalActive) continue;
    if (col.height < minSightH && col.height < 6.0) continue;

    const minX = col.x - col.halfW;
    const maxX = col.x + col.halfW;
    const minZ = col.z - col.halfD;
    const maxZ = col.z + col.halfD;

    let tMin = 0.0;
    let tMax = 1.0;

    if (Math.abs(segDx) < 1e-6) {
      if (ax < minX || ax > maxX) continue;
    } else {
      let tx1 = (minX - ax) / segDx;
      let tx2 = (maxX - ax) / segDx;
      if (tx1 > tx2) {
        const tmp = tx1;
        tx1 = tx2;
        tx2 = tmp;
      }
      tMin = Math.max(tMin, tx1);
      tMax = Math.min(tMax, tx2);
      if (tMin > tMax) continue;
    }

    if (Math.abs(segDz) < 1e-6) {
      if (az < minZ || az > maxZ) continue;
    } else {
      let tz1 = (minZ - az) / segDz;
      let tz2 = (maxZ - az) / segDz;
      if (tz1 > tz2) {
        const tmp = tz1;
        tz1 = tz2;
        tz2 = tmp;
      }
      tMin = Math.max(tMin, tz1);
      tMax = Math.min(tMax, tz2);
      if (tMin > tMax) continue;
    }

    const hitT = tMin > 0 ? tMin : tMax;
    if (hitT > 0.02 && hitT < 0.98) {
      const yAtHit = eyeY + (targetY - eyeY) * hitT;
      if (yAtHit < col.height) {
        return false;
      }
    }
  }
  return true;
}
