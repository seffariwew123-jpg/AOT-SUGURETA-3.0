import * as THREE from 'three';
import { TextureSet } from './textures';
import { TowerCollider } from './types';

export interface WorldBuildResult {
  group: THREE.Group;
  towersGroup: THREE.Group;
  humanStationsGroup: THREE.Group;
  rulerGroup: THREE.Group;
  colliders: TowerCollider[];
  /** Raycast targets strictly on layer 1 (stone towers + ground) */
  hookTargets: THREE.Mesh[];
  groundMesh: THREE.Mesh;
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
  tint: string;
}

const BLOCK_SPECS: BlockSpec[] = [
  // Front twin stone towers facing spawn (spawn at z=58 looking -Z)
  { id: 'b-gate-l', x: -26, z: 6, w: 12, d: 12, h: 42, tint: '#dfd8ca' },
  { id: 'b-gate-r', x: 26, z: 0, w: 12, d: 12, h: 48, tint: '#d4ccbe' },

  // Tall center stone keep tower
  { id: 'b-center', x: 0, z: -58, w: 14, d: 14, h: 66, tint: '#c8c0b4' },

  // Side swing stone towers
  { id: 'b-nw', x: -68, z: -50, w: 13, d: 13, h: 52, tint: '#dad2c4' },
  { id: 'b-ne', x: 70, z: -46, w: 13, d: 13, h: 54, tint: '#d2cabd' },
  { id: 'b-w', x: -78, z: 22, w: 11, d: 11, h: 38, tint: '#e2dbd0' },
  { id: 'b-e', x: 80, z: 26, w: 11, d: 11, h: 40, tint: '#dcd5c8' },

  // Far lane stone towers
  { id: 'b-far-nw', x: -46, z: -130, w: 14, d: 14, h: 58, tint: '#d0c8bc' },
  { id: 'b-far-ne', x: 48, z: -134, w: 14, d: 14, h: 56, tint: '#d8d1c5' },
  { id: 'b-far-n', x: 0, z: -190, w: 16, d: 16, h: 74, tint: '#c2bbb0' },

  // Behind spawn
  { id: 'b-sw', x: -50, z: 80, w: 12, d: 12, h: 36, tint: '#d9d2c5' },
  { id: 'b-se', x: 52, z: 82, w: 12, d: 12, h: 38, tint: '#cfc8bc' },
];

/** Lush sunlit green meadow grass texture (replaces white/grey prototype floor!) */
function createGrassMeadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#4e7c38';
  ctx.fillRect(0, 0, size, size);

  // Soft organic meadow light/shadow patches
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 18 + Math.random() * 52;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const bright = i % 3 === 0;
    const dark = i % 3 === 1;
    g.addColorStop(
      0,
      bright
        ? 'rgba(112, 162, 68, 0.24)'
        : dark
          ? 'rgba(46, 80, 32, 0.26)'
          : 'rgba(92, 134, 54, 0.18)'
    );
    g.addColorStop(1, 'rgba(78, 124, 56, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine crisp grass blade strokes
  const bladeColors = ['#3d662b', '#4d7f36', '#5e9242', '#70a44f', '#365b26'];
  ctx.lineCap = 'round';
  for (let i = 0; i < 3800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 4 + Math.random() * 9;
    const tilt = (Math.random() - 0.5) * 4.5;
    ctx.strokeStyle = bladeColors[i % bladeColors.length];
    ctx.lineWidth = 0.9 + Math.random() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + tilt, y - len);
    ctx.stroke();
  }

  // Sparse tiny dry grass/clover flecks for natural realism
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(225, 214, 152, 0.25)' : 'rgba(148, 186, 88, 0.26)';
    ctx.beginPath();
    ctx.arc(x, y, 1 + Math.random() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 90);
  tex.anisotropy = 4;
  return tex;
}

/** Weathered ashlar masonry stone texture for Human mode towers */
function createStoneTowerTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Mortar base
  ctx.fillStyle = '#4e4b45';
  ctx.fillRect(0, 0, w, h);

  const rows = 18;
  const rowH = h / rows;
  const tones = ['#948e82', '#868075', '#a0998b', '#7b766c', '#8c8578', '#989083'];

  for (let r = 0; r < rows; r++) {
    const cols = r % 2 === 0 ? 4 : 5;
    const offset = r % 2 === 0 ? 0 : -w / (cols * 2);
    const colW = w / cols;
    for (let col = -1; col <= cols; col++) {
      const bx = col * colW + offset + 2;
      const by = r * rowH + 2;
      const bw = colW - 4;
      const bh = rowH - 4;

      const baseTone = tones[(r * 7 + col * 3 + 20) % tones.length];
      ctx.fillStyle = baseTone;
      ctx.fillRect(bx, by, bw, bh);

      // Subtle bevel highlight top / shadow bottom
      ctx.fillStyle = 'rgba(255, 248, 232, 0.14)';
      ctx.fillRect(bx, by, bw, 3);
      ctx.fillStyle = 'rgba(32, 30, 26, 0.24)';
      ctx.fillRect(bx, by + bh - 4, bw, 4);

      // Speckled stone pitting
      for (let p = 0; p < 14; p++) {
        ctx.fillStyle = p % 2 === 0 ? 'rgba(35,32,28,0.12)' : 'rgba(240,234,220,0.09)';
        ctx.fillRect(
          bx + Math.random() * Math.max(1, bw - 3),
          by + Math.random() * Math.max(1, bh - 3),
          2 + Math.random() * 4,
          1.5 + Math.random() * 2.5
        );
      }
    }
  }

  // Subtle green moss creeping up the lower courses
  const mossGrad = ctx.createLinearGradient(0, h, 0, h * 0.72);
  mossGrad.addColorStop(0, 'rgba(62, 92, 42, 0.42)');
  mossGrad.addColorStop(1, 'rgba(62, 92, 42, 0)');
  ctx.fillStyle = mossGrad;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  // Subtle weathered vertical dark stains from top edge
  const stainGrad = ctx.createLinearGradient(0, 0, 0, h * 0.2);
  stainGrad.addColorStop(0, 'rgba(30, 28, 24, 0.28)');
  stainGrad.addColorStop(1, 'rgba(30, 28, 24, 0)');
  ctx.fillStyle = stainGrad;
  ctx.fillRect(0, 0, w, h * 0.2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = 4;
  return tex;
}

/** Rough stone cap / trim texture */
function createDarkStoneTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5a564f';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 360; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(32,30,26,0.18)' : 'rgba(210,204,190,0.11)';
    ctx.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 6, 2 + Math.random() * 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Crisp 0m–60m Height Ruler Wall texture (exact 1m = 1.55 world units vs 1.8m = 2.79 Scout!) */
function createHeightRulerTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 2400; // 40 px per meter -> crystal-clear every-1m ticks & labels!
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Clean light limestone background so ticks pop clearly at all distances
  ctx.fillStyle = '#e8e4da';
  ctx.fillRect(0, 0, w, h);

  // Alternating subtle 1m bands for effortless visual counting
  for (let m = 0; m < 60; m++) {
    const yTop = h - (m + 1) * 40;
    if (m % 2 === 1) {
      ctx.fillStyle = 'rgba(40, 48, 56, 0.055)';
      ctx.fillRect(0, yTop, w, 40);
    }
  }

  // Vertical ruler spine stripes
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 18, h);
  ctx.fillRect(w - 18, 0, 18, h);

  // Special benchmark bands: 1.8m Human, 15m Attack Titan, 60m Colossal Wall
  const yHuman = h - 1.8 * 40;
  ctx.fillStyle = 'rgba(14, 165, 233, 0.28)';
  ctx.fillRect(18, yHuman - 4, w - 36, 8);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(18, yHuman - 2, w - 36, 4);

  const yTitan = h - 15 * 40;
  ctx.fillStyle = 'rgba(245, 158, 11, 0.34)';
  ctx.fillRect(18, yTitan - 14, w - 36, 28);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(18, yTitan - 3, w - 36, 6);

  // Every-1m horizontal tick lines & numeric labels (0m..60m)
  ctx.textBaseline = 'middle';
  for (let m = 1; m <= 60; m++) {
    const y = h - m * 40;
    const is10 = m % 10 === 0;
    const is5 = m % 5 === 0;

    ctx.fillStyle = m === 15 ? '#92400e' : is10 ? '#0f172a' : is5 ? '#1e293b' : '#475569';
    const lineH = m === 15 || is10 ? 5 : is5 ? 3.5 : 2;
    const tickW = is10 ? w - 36 : is5 ? 190 : 110;
    ctx.fillRect(18, y - lineH * 0.5, tickW, lineH);
    ctx.fillRect(w - 18 - tickW, y - lineH * 0.5, tickW, lineH);

    // Label every single 1m!
    ctx.font = m === 15 || is10 ? 'bold 26px monospace' : is5 ? 'bold 23px monospace' : 'bold 19px monospace';
    ctx.textAlign = 'center';
    const textY = Math.max(18, Math.min(h - 18, y));
    ctx.fillText(
      m === 15 ? '15m TITAN' : m === 60 ? '60m WALL' : `${m}m`,
      w * 0.5,
      textY
    );
  }

  // Human 1.8m label right beside the cyan line
  ctx.fillStyle = '#0369a1';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('1.8m HUMAN', 34, yHuman - 14);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildWorld(_textures: TextureSet): WorldBuildResult {
  const group = new THREE.Group();
  const towersGroup = new THREE.Group();
  const humanStationsGroup = new THREE.Group();
  group.add(towersGroup, humanStationsGroup);

  const colliders: TowerCollider[] = [];
  const hookTargets: THREE.Mesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const localTextures: THREE.Texture[] = [];

  const grassTex = createGrassMeadowTexture();
  const stoneTex = createStoneTowerTexture();
  const darkStoneTex = createDarkStoneTexture();
  const rulerTex = createHeightRulerTexture();
  localTextures.push(grassTex, stoneTex, darkStoneTex, rulerTex);

  // Lush open green grassy meadow floor
  const groundGeo = new THREE.PlaneGeometry(1400, 1400, 1, 1);
  groundGeo.rotateX(-Math.PI / 2);
  geometries.push(groundGeo);

  const groundMat = new THREE.MeshLambertMaterial({ map: grassTex });
  materials.push(groundMat);

  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.layers.enable(1); // Directly grappleable on layer 1!
  groundMesh.userData.isGround = true;
  groundMesh.name = 'ground';
  group.add(groundMesh);
  hookTargets.push(groundMesh);

  // Subtle spawn ring marker blended naturally into the grass
  const padGeo = new THREE.RingGeometry(2.6, 3.1, 24);
  padGeo.rotateX(-Math.PI / 2);
  geometries.push(padGeo);
  const padMat = new THREE.MeshBasicMaterial({ color: '#e7e2d4', transparent: true, opacity: 0.35 });
  materials.push(padMat);
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.set(0, 0.04, 58);
  group.add(pad);

  // ── Training Dummy right ahead of spawn (Human mode) ──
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
  humanStationsGroup.add(dummyBase);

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

  // ── Blade Resupply Station near spawn (Human mode) ──
  const resupplyPos = new THREE.Vector3(-13, 0, 48);
  const resupplyRadius = 4.6;
  const station = new THREE.Group();
  station.position.copy(resupplyPos);
  humanStationsGroup.add(station);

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

  const spareBladeGeo = new THREE.BoxGeometry(0.06, 1.15, 0.18);
  geometries.push(spareBladeGeo);
  for (const side of [-0.75, 0.75]) {
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(spareBladeGeo, steelMat);
      b.position.set(side + (i - 2.5) * 0.16, 1.9, 0);
      b.rotation.z = side < 0 ? 0.06 : -0.06;
      station.add(b);
    }
  }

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

  // ── Separate Medical / Bandage Station (Human mode) ──
  const medStationPos = new THREE.Vector3(13, 0, 48);
  const medStationRadius = 4.8;
  const medStation = new THREE.Group();
  medStation.position.copy(medStationPos);
  humanStationsGroup.add(medStation);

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

  const floorCrossHGeo = new THREE.BoxGeometry(2.6, 0.04, 0.65);
  const floorCrossVGeo = new THREE.BoxGeometry(0.65, 0.04, 2.6);
  geometries.push(floorCrossHGeo, floorCrossVGeo);
  const floorCrossH = new THREE.Mesh(floorCrossHGeo, medCrossMat);
  floorCrossH.position.set(0, 0.055, 1.55);
  const floorCrossV = new THREE.Mesh(floorCrossVGeo, medCrossMat);
  floorCrossV.position.set(0, 0.055, 1.55);
  medStation.add(floorCrossH, floorCrossV);

  const medBoxGeo = new THREE.BoxGeometry(2.5, 1.25, 1.45);
  geometries.push(medBoxGeo);
  const medBox = new THREE.Mesh(medBoxGeo, medCrateMat);
  medBox.position.set(0, 0.625, -0.35);
  medStation.add(medBox);

  const boxCrossHGeo = new THREE.BoxGeometry(0.85, 0.22, 0.08);
  const boxCrossVGeo = new THREE.BoxGeometry(0.22, 0.85, 0.08);
  geometries.push(boxCrossHGeo, boxCrossVGeo);
  const boxCrossFrontH = new THREE.Mesh(boxCrossHGeo, medCrossMat);
  boxCrossFrontH.position.set(0, 0.68, 0.4);
  const boxCrossFrontV = new THREE.Mesh(boxCrossVGeo, medCrossMat);
  boxCrossFrontV.position.set(0, 0.68, 0.4);
  medStation.add(boxCrossFrontH, boxCrossFrontV);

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

  // ── Separate Clothing / Uniform Station (visible in BOTH modes!) ──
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

  // ── 60m Height Ruler Wall (1m = 1.55 world units, visible in BOTH Human & Shifter modes!) ──
  const rulerWallH = 60 * 1.55; // exact 93.0 world units = 60.0m!
  const rulerWallW = 12.0;
  const rulerWallD = 3.2;
  const rulerWallPos = new THREE.Vector3(-24, 0, 22);
  const rulerGroup = new THREE.Group();
  rulerGroup.position.copy(rulerWallPos);
  group.add(rulerGroup);

  const rulerFaceMat = new THREE.MeshLambertMaterial({ map: rulerTex });
  const rulerSideMat = new THREE.MeshLambertMaterial({ color: '#64748b' });
  const rulerCapMat = new THREE.MeshLambertMaterial({ color: '#334155' });
  materials.push(rulerFaceMat, rulerSideMat, rulerCapMat);

  const rulerWallGeo = new THREE.BoxGeometry(rulerWallW, rulerWallH, rulerWallD);
  geometries.push(rulerWallGeo);
  const rulerWallMesh = new THREE.Mesh(rulerWallGeo, [
    rulerSideMat, // +X
    rulerSideMat, // -X
    rulerCapMat,  // +Y
    rulerCapMat,  // -Y
    rulerFaceMat, // +Z (facing spawn!)
    rulerFaceMat, // -Z (back side readable too!)
  ]);
  rulerWallMesh.position.y = rulerWallH * 0.5;
  rulerWallMesh.name = 'height-ruler-wall-60m';
  rulerGroup.visible = false;
  rulerGroup.add(rulerWallMesh);

  // Ground stone base slab & 60m top cornice cap
  const rulerBaseGeo = new THREE.BoxGeometry(rulerWallW + 2.4, 0.5, rulerWallD + 2.4);
  geometries.push(rulerBaseGeo);
  const rulerBase = new THREE.Mesh(rulerBaseGeo, rulerCapMat);
  rulerBase.position.y = 0.25;
  rulerGroup.add(rulerBase);

  const rulerTopGeo = new THREE.BoxGeometry(rulerWallW + 1.4, 1.0, rulerWallD + 1.2);
  geometries.push(rulerTopGeo);
  const rulerTop = new THREE.Mesh(rulerTopGeo, rulerCapMat);
  rulerTop.position.y = rulerWallH + 0.5;
  rulerGroup.add(rulerTop);

  // Physical side markers protruding at 1.8m (Human) & 15m (Attack Titan) for instant 3D reading
  const marker18Geo = new THREE.BoxGeometry(rulerWallW + 1.2, 0.14, rulerWallD + 0.45);
  const marker18Mat = new THREE.MeshBasicMaterial({ color: '#0ea5e9' });
  const marker15Geo = new THREE.BoxGeometry(rulerWallW + 1.8, 0.28, rulerWallD + 0.55);
  const marker15Mat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
  geometries.push(marker18Geo, marker15Geo);
  materials.push(marker18Mat, marker15Mat);

  const marker18 = new THREE.Mesh(marker18Geo, marker18Mat);
  marker18.position.y = 1.8 * 1.55;
  const marker15 = new THREE.Mesh(marker15Geo, marker15Mat);
  marker15.position.y = 15 * 1.55;
  rulerGroup.add(marker18, marker15);

  colliders.push({
    id: 'height-ruler-wall-60m',
    x: rulerWallPos.x,
    z: rulerWallPos.z,
    halfW: rulerWallW * 0.5,
    halfD: rulerWallD * 0.5,
    height: rulerWallH,
  });

  // ── Authentic Weathered Stone Towers (Human mode ONLY — hidden in Shifter mode!) ──
  const darkStoneMat = new THREE.MeshLambertMaterial({ map: darkStoneTex });
  const slitMat = new THREE.MeshBasicMaterial({ color: '#1b1d20' });
  materials.push(darkStoneMat, slitMat);

  for (const spec of BLOCK_SPECS) {
    const towerGrp = new THREE.Group();
    towerGrp.position.set(spec.x, 0, spec.z);
    towersGroup.add(towerGrp);

    // Main masonry shaft (layer 1 grapple target!)
    const shaftGeo = new THREE.BoxGeometry(spec.w, spec.h, spec.d);
    geometries.push(shaftGeo);
    const shaftMat = new THREE.MeshLambertMaterial({
      color: spec.tint,
      map: stoneTex,
    });
    materials.push(shaftMat);
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(0, spec.h * 0.5, 0);
    shaft.layers.enable(1);
    shaft.name = spec.id;
    towerGrp.add(shaft);
    hookTargets.push(shaft);

    // Heavy stepped stone foundation plinth
    const plinthGeo = new THREE.BoxGeometry(spec.w + 1.4, 2.2, spec.d + 1.4);
    geometries.push(plinthGeo);
    const plinth = new THREE.Mesh(plinthGeo, darkStoneMat);
    plinth.position.y = 1.1;
    towerGrp.add(plinth);

    // Mid-height stone cornice ring band
    const bandGeo = new THREE.BoxGeometry(spec.w + 0.7, 1.1, spec.d + 0.7);
    geometries.push(bandGeo);
    const midBand = new THREE.Mesh(bandGeo, darkStoneMat);
    midBand.position.y = spec.h * 0.52;
    towerGrp.add(midBand);

    // Top overhanging stone parapet & crenellations (battlements)
    const rimGeo = new THREE.BoxGeometry(spec.w + 1.6, 1.8, spec.d + 1.6);
    geometries.push(rimGeo);
    const rim = new THREE.Mesh(rimGeo, darkStoneMat);
    rim.position.y = spec.h - 0.85;
    towerGrp.add(rim);

    const merlonGeo = new THREE.BoxGeometry(2.1, 1.75, 1.15);
    geometries.push(merlonGeo);
    const halfW = (spec.w + 0.5) * 0.5;
    const halfD = (spec.d + 0.5) * 0.5;
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      const t = steps > 1 ? -1 + (i / (steps - 1)) * 2 : 0;
      const mFront = new THREE.Mesh(merlonGeo, darkStoneMat);
      mFront.position.set(t * (halfW - 1.1), spec.h + 0.85, halfD);
      const mBack = new THREE.Mesh(merlonGeo, darkStoneMat);
      mBack.position.set(t * (halfW - 1.1), spec.h + 0.85, -halfD);
      const mLeft = new THREE.Mesh(merlonGeo, darkStoneMat);
      mLeft.rotation.y = Math.PI / 2;
      mLeft.position.set(-halfW, spec.h + 0.85, t * (halfD - 1.1));
      const mRight = new THREE.Mesh(merlonGeo, darkStoneMat);
      mRight.rotation.y = Math.PI / 2;
      mRight.position.set(halfW, spec.h + 0.85, t * (halfD - 1.1));
      towerGrp.add(mFront, mBack, mLeft, mRight);
    }

    // Narrow dark medieval arrow-slit windows on all 4 sides
    const slitGeo = new THREE.BoxGeometry(0.9, 3.8, 0.14);
    geometries.push(slitGeo);
    for (const wy of [spec.h * 0.34, spec.h * 0.72]) {
      for (let side = 0; side < 4; side++) {
        const slit = new THREE.Mesh(slitGeo, slitMat);
        if (side === 0) slit.position.set(0, wy, spec.d * 0.5 + 0.04);
        else if (side === 1) slit.position.set(0, wy, -spec.d * 0.5 - 0.04);
        else if (side === 2) {
          slit.rotation.y = Math.PI / 2;
          slit.position.set(-spec.w * 0.5 - 0.04, wy, 0);
        } else {
          slit.rotation.y = Math.PI / 2;
          slit.position.set(spec.w * 0.5 + 0.04, wy, 0);
        }
        towerGrp.add(slit);
      }
    }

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
    towersGroup,
    humanStationsGroup,
    rulerGroup,
    colliders,
    hookTargets,
    groundMesh,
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
