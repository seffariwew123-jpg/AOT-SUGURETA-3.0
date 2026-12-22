import * as THREE from 'three';
import { TextureSet } from './textures';
import { TowerCollider } from './types';

export interface WorldBuildResult {
  group: THREE.Group;
  colliders: TowerCollider[];
  /** Raycast targets strictly on layer 1 (test blocks + ground) */
  hookTargets: THREE.Mesh[];
  /** Articulated training dummy pivot (tilts on hit!) */
  dummyPivot: THREE.Group;
  dummyPos: THREE.Vector3;
  resupplyPos: THREE.Vector3;
  resupplyRadius: number;
  medStationPos: THREE.Vector3;
  medStationRadius: number;
  wardrobePos: THREE.Vector3;
  wardrobeRadius: number;
  dispose: () => void;
}

interface BlockSpec {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
}

// Clean spaced-out prototype monolith blocks for pure ODM testing
const BLOCK_SPECS: BlockSpec[] = [
  // Front twin test pillars facing spawn (spawn at z=58 looking -Z)
  { id: 'b-gate-l', x: -26, z: 6, w: 12, d: 12, h: 42, color: '#9aa3ac' },
  { id: 'b-gate-r', x: 26, z: 0, w: 12, d: 12, h: 48, color: '#8d97a1' },

  // Tall center test monolith
  { id: 'b-center', x: 0, z: -58, w: 14, d: 14, h: 66, color: '#7e8894' },

  // Side swing pillars
  { id: 'b-nw', x: -68, z: -50, w: 13, d: 13, h: 52, color: '#9aa3ac' },
  { id: 'b-ne', x: 70, z: -46, w: 13, d: 13, h: 54, color: '#8d97a1' },
  { id: 'b-w', x: -78, z: 22, w: 11, d: 11, h: 38, color: '#a5aeb6' },
  { id: 'b-e', x: 80, z: 26, w: 11, d: 11, h: 40, color: '#a5aeb6' },

  // Far lane pillars
  { id: 'b-far-nw', x: -46, z: -130, w: 14, d: 14, h: 58, color: '#8e98a3' },
  { id: 'b-far-ne', x: 48, z: -134, w: 14, d: 14, h: 56, color: '#99a2ab' },
  { id: 'b-far-n', x: 0, z: -190, w: 16, d: 16, h: 74, color: '#727d89' },

  // Behind spawn
  { id: 'b-sw', x: -50, z: 80, w: 12, d: 12, h: 36, color: '#9ca5ae' },
  { id: 'b-se', x: 52, z: 82, w: 12, d: 12, h: 38, color: '#939ca6' },
];

function createPrototypeGridTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8d0c8';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(70, 82, 78, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(70, 82, 78, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(140, 140);
  return tex;
}

function createBlockFaceTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(40, 48, 56, 0.18)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(40, 48, 56, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  return tex;
}

export function buildWorld(_textures: TextureSet): WorldBuildResult {
  const group = new THREE.Group();
  const colliders: TowerCollider[] = [];
  const hookTargets: THREE.Mesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const localTextures: THREE.Texture[] = [];

  const gridTex = createPrototypeGridTexture();
  const blockTex = createBlockFaceTexture();
  localTextures.push(gridTex, blockTex);

  // Ultra-fast flat prototype grid floor
  const groundGeo = new THREE.PlaneGeometry(1400, 1400, 1, 1);
  groundGeo.rotateX(-Math.PI / 2);
  geometries.push(groundGeo);

  const groundMat = new THREE.MeshLambertMaterial({ map: gridTex });
  materials.push(groundMat);

  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.layers.enable(1); // Directly grappleable on layer 1!
  ground.userData.isGround = true;
  ground.name = 'ground';
  group.add(ground);
  hookTargets.push(ground);

  // Subtle spawn ring marker
  const padGeo = new THREE.RingGeometry(2.6, 3.1, 24);
  padGeo.rotateX(-Math.PI / 2);
  geometries.push(padGeo);
  const padMat = new THREE.MeshBasicMaterial({ color: '#475569', transparent: true, opacity: 0.45 });
  materials.push(padMat);
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.set(0, 0.04, 58);
  group.add(pad);

  // ── Training Dummy right ahead of spawn ("دمية صغيرة نتنمر عليها") ──
  const dummyPos = new THREE.Vector3(0, 0, 36);
  const woodMat = new THREE.MeshLambertMaterial({ color: '#9c7144' });
  const darkWoodMat = new THREE.MeshLambertMaterial({ color: '#5c3f24' });
  const burlapMat = new THREE.MeshLambertMaterial({ color: '#d4be96' });
  const napePadMat = new THREE.MeshLambertMaterial({ color: '#b9382e' });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#aeb7c0',
    roughness: 0.3,
    metalness: 0.85,
  });
  materials.push(woodMat, darkWoodMat, burlapMat, napePadMat, steelMat);

  const dummyBase = new THREE.Group();
  dummyBase.position.copy(dummyPos);
  group.add(dummyBase);

  const baseRingGeo = new THREE.RingGeometry(1.5, 1.85, 24);
  baseRingGeo.rotateX(-Math.PI / 2);
  geometries.push(baseRingGeo);
  const baseRingMat = new THREE.MeshBasicMaterial({
    color: '#dc2626',
    transparent: true,
    opacity: 0.32,
  });
  materials.push(baseRingMat);
  const dummyRing = new THREE.Mesh(baseRingGeo, baseRingMat);
  dummyRing.position.y = 0.04;
  dummyBase.add(dummyRing);

  const crossGeoA = new THREE.BoxGeometry(2.1, 0.2, 0.32);
  const crossGeoB = new THREE.BoxGeometry(0.32, 0.2, 2.1);
  geometries.push(crossGeoA, crossGeoB);
  const crossA = new THREE.Mesh(crossGeoA, darkWoodMat);
  crossA.position.y = 0.1;
  const crossB = new THREE.Mesh(crossGeoB, darkWoodMat);
  crossB.position.y = 0.1;
  dummyBase.add(crossA, crossB);

  const dummyPivot = new THREE.Group();
  dummyPivot.position.y = 0.2;
  dummyBase.add(dummyPivot);

  const poleGeo = new THREE.CylinderGeometry(0.14, 0.16, 2.35, 8);
  geometries.push(poleGeo);
  const pole = new THREE.Mesh(poleGeo, darkWoodMat);
  pole.position.y = 1.18;
  dummyPivot.add(pole);

  const dummyTorsoGeo = new THREE.BoxGeometry(1.1, 1.32, 0.72);
  geometries.push(dummyTorsoGeo);
  const dummyTorso = new THREE.Mesh(dummyTorsoGeo, burlapMat);
  dummyTorso.position.y = 1.65;
  dummyPivot.add(dummyTorso);

  const chestStrapGeo = new THREE.BoxGeometry(1.15, 0.14, 0.76);
  geometries.push(chestStrapGeo);
  const chestStrap = new THREE.Mesh(chestStrapGeo, darkWoodMat);
  chestStrap.position.y = 1.65;
  dummyPivot.add(chestStrap);

  const bullseyeGeo = new THREE.BoxGeometry(0.46, 0.46, 0.08);
  geometries.push(bullseyeGeo);
  const frontPad = new THREE.Mesh(bullseyeGeo, napePadMat);
  frontPad.position.set(0, 1.72, 0.38);
  const backPad = new THREE.Mesh(bullseyeGeo, napePadMat);
  backPad.position.set(0, 1.85, -0.38);
  dummyPivot.add(frontPad, backPad);

  const armBeamGeo = new THREE.BoxGeometry(2.6, 0.24, 0.24);
  geometries.push(armBeamGeo);
  const armBeam = new THREE.Mesh(armBeamGeo, woodMat);
  armBeam.position.y = 2.02;
  dummyPivot.add(armBeam);

  const dummyHeadGeo = new THREE.BoxGeometry(0.68, 0.68, 0.68);
  geometries.push(dummyHeadGeo);
  const dummyHead = new THREE.Mesh(dummyHeadGeo, burlapMat);
  dummyHead.position.y = 2.75;
  dummyPivot.add(dummyHead);

  // ── Blade Resupply Station near spawn (auto-refills spare bags to 6/6 = 12!) ──
  const resupplyPos = new THREE.Vector3(-13, 0, 48);
  const resupplyRadius = 4.6;
  const station = new THREE.Group();
  station.position.copy(resupplyPos);
  group.add(station);

  const supplyRingGeo = new THREE.RingGeometry(resupplyRadius - 0.35, resupplyRadius, 36);
  supplyRingGeo.rotateX(-Math.PI / 2);
  geometries.push(supplyRingGeo);
  const supplyRingMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });
  materials.push(supplyRingMat);
  const supplyRing = new THREE.Mesh(supplyRingGeo, supplyRingMat);
  supplyRing.position.y = 0.05;
  station.add(supplyRing);

  const supplyFillGeo = new THREE.CircleGeometry(resupplyRadius - 0.35, 32);
  supplyFillGeo.rotateX(-Math.PI / 2);
  geometries.push(supplyFillGeo);
  const supplyFillMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.14,
  });
  materials.push(supplyFillMat);
  const supplyFill = new THREE.Mesh(supplyFillGeo, supplyFillMat);
  supplyFill.position.y = 0.04;
  station.add(supplyFill);

  // Wooden Survey Corps crate + racked fresh steel blades
  const crateGeo = new THREE.BoxGeometry(2.8, 1.35, 1.55);
  geometries.push(crateGeo);
  const crate = new THREE.Mesh(crateGeo, darkWoodMat);
  crate.position.set(0, 0.675, 0);
  station.add(crate);

  const lidTrimGeo = new THREE.BoxGeometry(2.92, 0.16, 1.66);
  geometries.push(lidTrimGeo);
  const lidTrim = new THREE.Mesh(lidTrimGeo, steelMat);
  lidTrim.position.set(0, 1.38, 0);
  station.add(lidTrim);

  // Two open steel blade rack boxes on top with gleaming spare blades sticking up
  const spareBladeGeo = new THREE.BoxGeometry(0.06, 1.15, 0.18);
  geometries.push(spareBladeGeo);
  for (let side of [-0.75, 0.75]) {
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(spareBladeGeo, steelMat);
      b.position.set(side + (i - 2.5) * 0.16, 1.9, 0);
      b.rotation.z = side < 0 ? 0.06 : -0.06;
      station.add(b);
    }
  }

  // Glowing cyan beacon pole behind crate so station is visible from the sky
  const beaconGeo = new THREE.CylinderGeometry(0.07, 0.07, 8, 8);
  geometries.push(beaconGeo);
  const beaconMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.45,
  });
  materials.push(beaconMat);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, 4.0, -0.75);
  station.add(beacon);

  // ── Separate Medical / Bandage Station opposite spawn (stops bleeding ONLY!) ──
  const medStationPos = new THREE.Vector3(13, 0, 48);
  const medStationRadius = 4.8;
  const medStation = new THREE.Group();
  medStation.position.copy(medStationPos);
  group.add(medStation);

  const medRingGeo = new THREE.RingGeometry(medStationRadius - 0.36, medStationRadius, 36);
  medRingGeo.rotateX(-Math.PI / 2);
  geometries.push(medRingGeo);
  const medRingMat = new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  materials.push(medRingMat);
  const medRing = new THREE.Mesh(medRingGeo, medRingMat);
  medRing.position.y = 0.05;
  medStation.add(medRing);

  const medFillGeo = new THREE.CircleGeometry(medStationRadius - 0.36, 32);
  medFillGeo.rotateX(-Math.PI / 2);
  geometries.push(medFillGeo);
  const medFillMat = new THREE.MeshBasicMaterial({
    color: '#fee2e2',
    transparent: true,
    opacity: 0.2,
  });
  materials.push(medFillMat);
  const medFill = new THREE.Mesh(medFillGeo, medFillMat);
  medFill.position.y = 0.04;
  medStation.add(medFill);

  const medCrateMat = new THREE.MeshLambertMaterial({ color: '#f1f5f9' });
  const medCrossMat = new THREE.MeshBasicMaterial({ color: '#dc2626' });
  const medBeaconMat = new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0.5,
  });
  materials.push(medCrateMat, medCrossMat, medBeaconMat);

  // Ground cross emblem
  const floorCrossHGeo = new THREE.BoxGeometry(2.6, 0.04, 0.65);
  const floorCrossVGeo = new THREE.BoxGeometry(0.65, 0.04, 2.6);
  geometries.push(floorCrossHGeo, floorCrossVGeo);
  const floorCrossH = new THREE.Mesh(floorCrossHGeo, medCrossMat);
  floorCrossH.position.set(0, 0.055, 1.55);
  const floorCrossV = new THREE.Mesh(floorCrossVGeo, medCrossMat);
  floorCrossV.position.set(0, 0.055, 1.55);
  medStation.add(floorCrossH, floorCrossV);

  // White medical kit table / chest
  const medBoxGeo = new THREE.BoxGeometry(2.5, 1.25, 1.45);
  geometries.push(medBoxGeo);
  const medBox = new THREE.Mesh(medBoxGeo, medCrateMat);
  medBox.position.set(0, 0.625, -0.35);
  medStation.add(medBox);

  // Red cross on front & top of medical chest
  const boxCrossHGeo = new THREE.BoxGeometry(0.85, 0.22, 0.08);
  const boxCrossVGeo = new THREE.BoxGeometry(0.22, 0.85, 0.08);
  geometries.push(boxCrossHGeo, boxCrossVGeo);
  const boxCrossFrontH = new THREE.Mesh(boxCrossHGeo, medCrossMat);
  boxCrossFrontH.position.set(0, 0.68, 0.4);
  const boxCrossFrontV = new THREE.Mesh(boxCrossVGeo, medCrossMat);
  boxCrossFrontV.position.set(0, 0.68, 0.4);
  medStation.add(boxCrossFrontH, boxCrossFrontV);

  // Bandage roll props sitting on top of the medical table
  const rollGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.34, 12);
  geometries.push(rollGeo);
  const rollMat = new THREE.MeshLambertMaterial({ color: '#e2e8f0' });
  materials.push(rollMat);
  for (let i = -1; i <= 1; i++) {
    const roll = new THREE.Mesh(rollGeo, rollMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(i * 0.65, 1.42, -0.35);
    medStation.add(roll);
  }

  // Tall glowing red medical beacon pole with floating cross
  const medBeacon = new THREE.Mesh(beaconGeo, medBeaconMat);
  medBeacon.position.set(0, 4.0, -1.05);
  medStation.add(medBeacon);

  const floatCrossHGeo = new THREE.BoxGeometry(1.1, 0.28, 0.14);
  const floatCrossVGeo = new THREE.BoxGeometry(0.28, 1.1, 0.14);
  geometries.push(floatCrossHGeo, floatCrossVGeo);
  const floatCrossH = new THREE.Mesh(floatCrossHGeo, medCrossMat);
  floatCrossH.position.set(0, 7.2, -1.05);
  const floatCrossV = new THREE.Mesh(floatCrossVGeo, medCrossMat);
  floatCrossV.position.set(0, 7.2, -1.05);
  medStation.add(floatCrossH, floatCrossV);

  // ── Separate Clothing / Uniform Station (restores torn clothes after Titan shifting!) ──
  const wardrobePos = new THREE.Vector3(24, 0, 56);
  const wardrobeRadius = 4.6;
  const wardrobe = new THREE.Group();
  wardrobe.position.copy(wardrobePos);
  group.add(wardrobe);

  const wardRingGeo = new THREE.RingGeometry(wardrobeRadius - 0.35, wardrobeRadius, 36);
  wardRingGeo.rotateX(-Math.PI / 2);
  geometries.push(wardRingGeo);
  const wardRingMat = new THREE.MeshBasicMaterial({
    color: '#d97706',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  materials.push(wardRingMat);
  const wardRing = new THREE.Mesh(wardRingGeo, wardRingMat);
  wardRing.position.y = 0.05;
  wardrobe.add(wardRing);

  const wardFillGeo = new THREE.CircleGeometry(wardrobeRadius - 0.35, 32);
  wardFillGeo.rotateX(-Math.PI / 2);
  geometries.push(wardFillGeo);
  const wardFillMat = new THREE.MeshBasicMaterial({
    color: '#fde68a',
    transparent: true,
    opacity: 0.16,
  });
  materials.push(wardFillMat);
  const wardFill = new THREE.Mesh(wardFillGeo, wardFillMat);
  wardFill.position.y = 0.04;
  wardrobe.add(wardFill);

  const jacketPropMat = new THREE.MeshLambertMaterial({ color: '#8b613c' });
  const shirtPropMat = new THREE.MeshLambertMaterial({ color: '#e6e0d4' });
  const wardBeaconMat = new THREE.MeshBasicMaterial({
    color: '#f59e0b',
    transparent: true,
    opacity: 0.48,
  });
  materials.push(jacketPropMat, shirtPropMat, wardBeaconMat);

  // Wooden wardrobe cabinet + open clothing rack
  const cabinetGeo = new THREE.BoxGeometry(2.6, 2.3, 1.1);
  geometries.push(cabinetGeo);
  const cabinet = new THREE.Mesh(cabinetGeo, darkWoodMat);
  cabinet.position.set(-0.6, 1.15, -0.5);
  wardrobe.add(cabinet);

  const cabDoorGeo = new THREE.BoxGeometry(1.15, 2.05, 0.1);
  geometries.push(cabDoorGeo);
  const cabDoorL = new THREE.Mesh(cabDoorGeo, woodMat);
  cabDoorL.position.set(-1.22, 1.15, 0.08);
  const cabDoorR = new THREE.Mesh(cabDoorGeo, woodMat);
  cabDoorR.position.set(0.02, 1.15, 0.08);
  wardrobe.add(cabDoorL, cabDoorR);

  // Hanging Survey Corps jacket & folded uniform display on side rack
  const rackPoleGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.3, 6);
  const rackBarGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6);
  rackBarGeo.rotateZ(Math.PI / 2);
  geometries.push(rackPoleGeo, rackBarGeo);
  const rackPole = new THREE.Mesh(rackPoleGeo, steelMat);
  rackPole.position.set(1.5, 1.15, -0.35);
  const rackBar = new THREE.Mesh(rackBarGeo, steelMat);
  rackBar.position.set(1.1, 2.25, -0.35);
  wardrobe.add(rackPole, rackBar);

  const hangJacketGeo = new THREE.BoxGeometry(0.92, 0.95, 0.34);
  const hangShirtGeo = new THREE.BoxGeometry(0.46, 0.85, 0.36);
  geometries.push(hangJacketGeo, hangShirtGeo);
  const hangJacket = new THREE.Mesh(hangJacketGeo, jacketPropMat);
  hangJacket.position.set(1.25, 1.62, -0.35);
  const hangShirt = new THREE.Mesh(hangShirtGeo, shirtPropMat);
  hangShirt.position.set(1.25, 1.56, -0.35);
  wardrobe.add(hangJacket, hangShirt);

  const wardBeacon = new THREE.Mesh(beaconGeo, wardBeaconMat);
  wardBeacon.position.set(0, 4.0, -1.05);
  wardrobe.add(wardBeacon);

  // Plain fast cube/pillar test blocks
  for (const spec of BLOCK_SPECS) {
    const geo = new THREE.BoxGeometry(spec.w, spec.h, spec.d);
    geometries.push(geo);

    const mat = new THREE.MeshLambertMaterial({
      color: spec.color,
      map: blockTex,
    });
    materials.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(spec.x, spec.h * 0.5, spec.z);
    mesh.layers.enable(1); // Directly grappleable on layer 1!
    mesh.name = spec.id;
    group.add(mesh);
    hookTargets.push(mesh);

    colliders.push({
      id: spec.id,
      x: spec.x,
      z: spec.z,
      halfW: spec.w * 0.5,
      halfD: spec.d * 0.5,
      height: spec.h,
    });
  }

  return {
    group,
    colliders,
    hookTargets,
    dummyPivot,
    dummyPos,
    resupplyPos,
    resupplyRadius,
    medStationPos,
    medStationRadius,
    wardrobePos,
    wardrobeRadius,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      localTextures.forEach((t) => t.dispose());
    },
  };
}
