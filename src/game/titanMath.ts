import type {
  BodyPartsMap,
  TitanPartKey,
  TitanPartsMap,
  TitanType,
  TowerCollider,
} from './types';

export interface TitanMovePenalty {
  crawling: boolean;
  crawlArms: number;
  limping: boolean;
  missingLeg: boolean;
  footOnlyInjured: boolean;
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

export function isTitanPartWaitingForParent(
  parts: TitanPartsMap,
  regenTimers: Partial<Record<TitanPartKey, number>>,
  regenDuration: number,
  part: TitanPartKey
): boolean {
  const lowerTorsoBlocked =
    parts.lowerTorso.state === 'severed' ||
    (parts.lowerTorso.state === 'regenerating' &&
      (regenTimers.lowerTorso ?? 0) / regenDuration < 0.35);

  const parentIncomplete = (pk: TitanPartKey): boolean => {
    const st = parts[pk].state;
    if (st === 'severed') return true;
    if (st === 'regenerating') {
      return (regenTimers[pk] ?? 0) / regenDuration < 0.35;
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

export function computeTitanMovePenalty(parts: TitanPartsMap): TitanMovePenalty {
  const armL = isTitanPartIntact(parts, 'leftUpperArm');
  const armR = isTitanPartIntact(parts, 'rightUpperArm');
  const legL = isTitanPartIntact(parts, 'leftUpperLeg') && isTitanPartIntact(parts, 'leftLowerLeg');
  const legR = isTitanPartIntact(parts, 'rightUpperLeg') && isTitanPartIntact(parts, 'rightLowerLeg');
  const footL = isTitanPartIntact(parts, 'leftFoot');
  const footR = isTitanPartIntact(parts, 'rightFoot');
  const lowerOk = isTitanPartIntact(parts, 'lowerTorso');

  const crawling = !lowerOk || (!legL && !legR);
  const crawlArms = (armL ? 1 : 0) + (armR ? 1 : 0);
  const missingLeg = !legL || !legR;
  const footOnlyInjured = !crawling && !missingLeg && (!footL || !footR);
  const limping = !crawling && (missingLeg || footOnlyInjured);
  const limpSide: -1 | 0 | 1 = !limping ? 0 : !legL || !footL ? -1 : 1;
  const armless = !armL && !armR;
  return { crawling, crawlArms, limping, missingLeg, footOnlyInjured, limpSide, armless };
}

export function computeTitanCombatCaps(parts: TitanPartsMap): TitanCombatCaps {
  const canLeftArmPunch = isTitanPartIntact(parts, 'leftUpperArm') && isTitanPartIntact(parts, 'leftLowerArm');
  const canRightArmPunch = isTitanPartIntact(parts, 'rightUpperArm') && isTitanPartIntact(parts, 'rightLowerArm');
  const canBlock = canLeftArmPunch && canRightArmPunch;
  const canLeftKick = isTitanPartIntact(parts, 'leftUpperLeg') && isTitanPartIntact(parts, 'leftLowerLeg');
  const canRightKick = isTitanPartIntact(parts, 'rightUpperLeg') && isTitanPartIntact(parts, 'rightLowerLeg');
  const canGrab = canLeftArmPunch || canRightArmPunch;
  return { canLeftArmPunch, canRightArmPunch, canBlock, canLeftKick, canRightKick, canGrab };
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
