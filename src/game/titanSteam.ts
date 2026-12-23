import * as THREE from 'three';
import type { CharacterRole, TitanPartKey, TitanPartsMap, TitanPhase } from './types';
import type { MindlessTitanInstance } from './mindlessTitan';

export interface SteamSampleInput {
  role: CharacterRole;
  titanPhase: TitanPhase;
  titanPos?: THREE.Vector3;
  titanFaceDamaged: boolean;
  titanFallCrystalState: 'none' | 'encased' | 'cracking' | 'thawing';
  titanParts: TitanPartsMap;
  carcassActive: boolean;
  carcassPos: THREE.Vector3;
  carcassBoneDecayProg?: number;
  cameraPos: THREE.Vector3;
  mindlessTitans: ReadonlyArray<MindlessTitanInstance>;
}

/**
 * Computes normalized (0..1) continuous Titan steam audio intensity from REAL
 * active flesh-steam sources with smooth 3D distance attenuation from the camera.
 * Sharply drops off once a carcass transitions into skeleton-only decay, and
 * Armored Titan lower-leg armor regeneration remains intentionally SILENT.
 */
export function computeContinuousTitanSteam(input: SteamSampleInput): number {
  let titanSteam = 0;

  if (input.role === 'shifter') {
    let playerSteam = 0;
    if (input.titanPhase === 'forming') {
      playerSteam = 0.68;
    } else if (input.titanPhase === 'emerging' || input.titanPhase === 'napePeek') {
      playerSteam = 0.56;
    } else if (
      input.titanPhase === 'kneeling' ||
      input.titanPhase === 'fallingExit' ||
      input.titanPhase === 'explodeExit'
    ) {
      playerSteam = 0.52;
    } else if (input.titanPhase === 'titan') {
      if (input.titanFaceDamaged || input.titanFallCrystalState === 'thawing') {
        playerSteam = Math.max(playerSteam, 0.24);
      }
      const tKeys = Object.keys(input.titanParts) as TitanPartKey[];
      let regenCount = 0;
      for (let i = 0; i < tKeys.length; i++) {
        const st = input.titanParts[tKeys[i]].state;
        if (st === 'regenerating' || st === 'severed') regenCount++;
      }
      if (regenCount > 0) {
        playerSteam = Math.max(playerSteam, Math.min(0.48, 0.18 + regenCount * 0.07));
      }
    }
    if (playerSteam > 0 && input.titanPos) {
      const dTitan = input.cameraPos.distanceTo(input.titanPos);
      const tAtten = THREE.MathUtils.clamp(1 - (dTitan - 24) / 145, 0, 1);
      titanSteam = Math.max(titanSteam, playerSteam * tAtten * tAtten);
    } else if (playerSteam > 0) {
      titanSteam = Math.max(titanSteam, playerSteam);
    }

    if (input.carcassActive) {
      const boneDecay = THREE.MathUtils.clamp(input.carcassBoneDecayProg ?? 0, 0, 1);
      // Almost silent once flesh is gone and only bones remain!
      const stageFactor = boneDecay > 0 ? THREE.MathUtils.clamp((1 - boneDecay * 1.65) * 0.14, 0, 0.14) : 1.0;
      if (stageFactor > 0.005) {
        const dCarcass = input.cameraPos.distanceTo(input.carcassPos);
        const atten = THREE.MathUtils.clamp(1 - (dCarcass - 22) / 120, 0, 1);
        titanSteam = Math.max(titanSteam, atten * atten * 0.54 * stageFactor);
      }
    }
  }

  for (let i = 0; i < input.mindlessTitans.length; i++) {
    const mt = input.mindlessTitans[i];
    const mtSteaming =
      mt.aiState === 'dying' ||
      mt.steamTimer > 0 ||
      mt.bodySteamTimer > 0 ||
      mt.blindTimer > 0 ||
      mt.parts.leftUpperArm.state === 'severed' ||
      mt.parts.rightUpperArm.state === 'severed' ||
      mt.parts.leftLowerArm.state === 'severed' ||
      mt.parts.rightLowerArm.state === 'severed' ||
      mt.parts.leftUpperLeg.state === 'severed' ||
      mt.parts.rightUpperLeg.state === 'severed' ||
      mt.parts.leftLowerLeg.state === 'severed' ||
      mt.parts.rightLowerLeg.state === 'severed';
    if (mtSteaming) {
      const dm = input.cameraPos.distanceTo(mt.pos);
      const att = THREE.MathUtils.clamp(1 - (dm - 16) / 88, 0, 1);
      if (att > 0.02) {
        titanSteam = Math.max(titanSteam, att * att * (mt.aiState === 'dying' ? 0.44 : 0.28));
      }
    }
  }

  return titanSteam;
}
