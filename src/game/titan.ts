import * as THREE from 'three';

export interface TitanPoseParams {
  dt: number;
  time: number;
  speed: number;
  grounded: boolean;
  verticalVel: number;
  formationProgress: number; // 0..1 (bones -> muscle/tendons -> skin outward from chest!)
  roarAmount: number; // 0..1 jaw open + head back + chest heave
  kneelAmount: number; // 0..1 sinks onto both knees + eyes close
  napeOpenAmount: number; // 0..1 splits nape flaps open + exposes spine!
  fadeOpacity: number; // 1 -> 0 slowly dissolving during 10s post-exit
}

export interface TitanRig {
  root: THREE.Group;
  body: THREE.Group;
  napeSocket: THREE.Object3D;
  exitSocket: THREE.Object3D;
  mouthSocket: THREE.Object3D;
  chestSocket: THREE.Object3D;
  leftFootSocket: THREE.Object3D;
  rightFootSocket: THREE.Object3D;
  leftHandSocket: THREE.Object3D;
  rightHandSocket: THREE.Object3D;
  updatePose: (params: TitanPoseParams) => { footstepSide: 'left' | 'right' | null };
  dispose: () => void;
}

interface FormationItem {
  mesh: THREE.Object3D;
  layer: 'bone' | 'muscle' | 'skin';
  distFromChest: number; // 0 (sternum) .. 1 (extremities)
  baseScale: THREE.Vector3;
}

function makeMuscleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * 256;
    const w = 2 + (i % 3);
    ctx.fillStyle = i % 4 === 0 ? '#dc2626' : i % 2 === 0 ? '#991b1b' : '#581111';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + Math.sin(i * 0.7) * 8, 85, x - Math.cos(i * 0.5) * 8, 170, x, 256);
    ctx.lineTo(x + w, 256);
    ctx.lineTo(x + w, 0);
    ctx.closePath();
    ctx.fill();
  }
  // Pale sinew striations
  ctx.strokeStyle = 'rgba(255, 224, 210, 0.25)';
  ctx.lineWidth = 1.5;
  for (let j = 0; j < 26; j++) {
    const x = Math.random() * 256;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 12, 90, x - 12, 160, x, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeTitanSkinTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cfab88';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle muscular shading and organic mottling
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 4 + Math.random() * 14;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(176, 128, 96, 0.08)' : 'rgba(232, 206, 178, 0.08)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint surface veins/striations
  ctx.strokeStyle = 'rgba(130, 56, 48, 0.14)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 18; i++) {
    const sx = Math.random() * 256;
    const sy = Math.random() * 256;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + 20, sy + (Math.random() - 0.5) * 40, sx + 45, sy + (Math.random() - 0.5) * 50);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smooth(x: number): number {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}

/**
 * 15-meter Articulated Attack Titan Shifter Rig.
 * Built with 3 true concentric anatomical layers radiating outward from the chest center:
 *   1) Bone skeleton (spine, curved ribcage, skull, jaw, clavicles, pelvis, limb bones)
 *   2) Muscle & glowing crimson blood tendons weaving over bones
 *   3) Titan skin, shaggy dark hair, glowing eyes with closing eyelids, and openable nape/spine!
 */
export function createTitanRig(): TitanRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const localTex: THREE.Texture[] = [];
  const formationItems: FormationItem[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const muscleTex = makeMuscleTexture();
  const skinTex = makeTitanSkinTexture();
  localTex.push(muscleTex, skinTex);

  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ece2cc',
      roughness: 0.72,
      metalness: 0.04,
      transparent: true,
      opacity: 1,
    })
  );
  const muscleMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: muscleTex,
      color: '#b83228',
      roughness: 0.55,
      metalness: 0.08,
      emissive: new THREE.Color('#3b0a0a'),
      emissiveIntensity: 0.32,
      transparent: true,
      opacity: 1,
    })
  );
  const tendonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.32,
      metalness: 0.1,
      emissive: new THREE.Color('#7f1d1d'),
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 1,
    })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: skinTex,
      color: '#d4b08e',
      roughness: 0.68,
      metalness: 0.02,
      transparent: true,
      opacity: 1,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#181412',
      roughness: 0.85,
      metalness: 0.0,
      transparent: true,
      opacity: 1,
    })
  );
  const eyeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#34d399', // iconic fierce emerald-jade Attack Titan glow!
      transparent: true,
      opacity: 1,
    })
  );
  const teethMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f3ede0',
      roughness: 0.42,
      metalness: 0.05,
      transparent: true,
      opacity: 1,
    })
  );
  const mouthDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#3b0c0e',
      roughness: 0.9,
      transparent: true,
      opacity: 1,
    })
  );

  const reg = <T extends THREE.Object3D>(
    obj: T,
    layer: 'bone' | 'muscle' | 'skin',
    distFromChest: number
  ): T => {
    formationItems.push({
      mesh: obj,
      layer,
      distFromChest: clamp01(distFromChest),
      baseScale: obj.scale.clone(),
    });
    return obj;
  };

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Dimensions (~15.2m tall Attack Titan!)
  // Pelvis pivot at y = 7.4m
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 7.4, 0);
  body.add(pelvis);

  // Torso pivot mounted on pelvis
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.7, 0);
  pelvis.add(torsoPivot);

  // ── Pelvis / Hips ──
  const pelvisBone = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 1.0, 1.35)), boneMat),
    'bone',
    0.26
  );
  pelvis.add(pelvisBone);
  const pelvisMuscle = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.0, 1.35, 1.7)), muscleMat),
    'muscle',
    0.32
  );
  pelvis.add(pelvisMuscle);
  const pelvisSkin = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.35, 1.6, 2.05)), skinMat),
    'skin',
    0.36
  );
  pelvis.add(pelvisSkin);

  // ── Lower Abdomen & Waist ──
  const abBoneSpine = reg(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 4.6, 8)), boneMat),
    'bone',
    0.04
  );
  abBoneSpine.position.set(0, 2.2, 0.38);
  torsoPivot.add(abBoneSpine);

  const abMuscle = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.75, 2.1, 1.65)), muscleMat),
    'muscle',
    0.16
  );
  abMuscle.position.set(0, 1.2, 0);
  torsoPivot.add(abMuscle);

  const abSkin = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.0, 2.25, 1.9)), skinMat),
    'skin',
    0.22
  );
  abSkin.position.set(0, 1.2, 0);
  torsoPivot.add(abSkin);

  // Sculpted abdominal muscle slabs
  const absGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.56, 0.28));
  for (let row = 0; row < 3; row++) {
    for (const s of [-1, 1]) {
      const ab = reg(new THREE.Mesh(absGeo, skinMat), 'skin', 0.26);
      ab.position.set(s * 0.62, 0.62 + row * 0.68, -0.95);
      torsoPivot.add(ab);
    }
  }

  // ── Chest / Ribcage Core (FORMATION ORIGIN!) ──
  const chestSocket = new THREE.Object3D();
  chestSocket.position.set(0, 3.2, -0.2);
  torsoPivot.add(chestSocket);

  const sternum = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 2.4, 0.38)), boneMat),
    'bone',
    0.0
  );
  sternum.position.set(0, 3.25, -0.82);
  torsoPivot.add(sternum);

  // Curved anatomical ribs wrapping around spine -> sternum!
  const ribGeo = trackGeo(new THREE.TorusGeometry(1.38, 0.14, 6, 16, Math.PI * 1.15));
  for (let r = 0; r < 6; r++) {
    const ry = 2.0 + r * 0.44;
    const scaleX = 0.85 + Math.sin((r / 5) * Math.PI) * 0.32;
    const ribL = reg(new THREE.Mesh(ribGeo, boneMat), 'bone', 0.05 + r * 0.025);
    ribL.position.set(0, ry, -0.05);
    ribL.rotation.x = Math.PI / 2 + 0.12;
    ribL.rotation.z = Math.PI * 0.42;
    ribL.scale.set(scaleX, 0.72, 1);
    torsoPivot.add(ribL);
  }

  // Clavicles
  const clavGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 4.1, 8));
  clavGeo.rotateZ(Math.PI / 2);
  const clavicle = reg(new THREE.Mesh(clavGeo, boneMat), 'bone', 0.14);
  clavicle.position.set(0, 4.55, -0.35);
  torsoPivot.add(clavicle);

  // Dramatic radiating crimson blood tendons bursting across the chest!
  const tendonOffsets = [
    [new THREE.Vector3(0, 3.2, -0.7), new THREE.Vector3(-2.1, 4.4, -0.4)],
    [new THREE.Vector3(0, 3.2, -0.7), new THREE.Vector3(2.1, 4.4, -0.4)],
    [new THREE.Vector3(0, 3.1, -0.7), new THREE.Vector3(-1.5, 1.4, -0.6)],
    [new THREE.Vector3(0, 3.1, -0.7), new THREE.Vector3(1.5, 1.4, -0.6)],
    [new THREE.Vector3(0, 3.5, 0.5), new THREE.Vector3(-1.9, 4.5, 0.7)],
    [new THREE.Vector3(0, 3.5, 0.5), new THREE.Vector3(1.9, 4.5, 0.7)],
    [new THREE.Vector3(0, 2.4, 0.6), new THREE.Vector3(0, 4.8, 0.9)],
  ];
  for (let i = 0; i < tendonOffsets.length; i++) {
    const [a, b] = tendonOffsets[i];
    const mid = new THREE.Vector3().lerpVectors(a, b, 0.5);
    mid.z += (a.z < 0 ? -0.32 : 0.32);
    const curve = new THREE.CatmullRomCurve3([a, mid, b]);
    const tMesh = reg(
      new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 8, 0.13, 6, false)), tendonMat),
      'muscle',
      0.08 + i * 0.03
    );
    torsoPivot.add(tMesh);
  }

  const chestMuscle = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.85, 2.75, 2.1)), muscleMat),
    'muscle',
    0.1
  );
  chestMuscle.position.set(0, 3.35, 0);
  torsoPivot.add(chestMuscle);

  const chestSkin = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.25, 2.85, 2.45)), skinMat),
    'skin',
    0.16
  );
  chestSkin.position.set(0, 3.35, 0);
  torsoPivot.add(chestSkin);

  // Broad muscular pectoral plates
  const pecGeo = trackGeo(new THREE.BoxGeometry(1.78, 1.32, 0.42));
  for (const s of [-1, 1]) {
    const pec = reg(new THREE.Mesh(pecGeo, skinMat), 'skin', 0.2);
    pec.position.set(s * 1.0, 3.65, -1.16);
    pec.rotation.y = s * -0.1;
    torsoPivot.add(pec);
  }

  // ── OPENABLE NAPE & EXPOSED SPINAL CORD (behind neck/upper back!) ──
  const napeGroup = new THREE.Group();
  napeGroup.position.set(0, 4.45, 1.15);
  torsoPivot.add(napeGroup);

  const napeCavity = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.4, 2.2, 0.55)),
    mouthDarkMat
  );
  napeCavity.position.set(0, 0, -0.05);
  napeCavity.visible = false;
  napeGroup.add(napeCavity);

  // Exposed pale glowing spine vertebrae inside nape
  const exposedSpineGroup = new THREE.Group();
  const vertGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.22, 8));
  for (let v = 0; v < 7; v++) {
    const vertebra = new THREE.Mesh(vertGeo, boneMat);
    vertebra.position.set(0, -0.82 + v * 0.28, 0.08);
    exposedSpineGroup.add(vertebra);
  }
  exposedSpineGroup.visible = false;
  napeGroup.add(exposedSpineGroup);

  const flapGeo = trackGeo(new THREE.BoxGeometry(0.76, 2.25, 0.24));
  const napeFlapL = new THREE.Mesh(flapGeo, muscleMat);
  napeFlapL.position.set(-0.38, 0, 0.14);
  const napeFlapR = new THREE.Mesh(flapGeo, muscleMat);
  napeFlapR.position.set(0.38, 0, 0.14);
  napeGroup.add(napeFlapL, napeFlapR);

  const napeSocket = new THREE.Object3D();
  napeSocket.position.set(0, 0.3, 0.55);
  napeGroup.add(napeSocket);

  const exitSocket = new THREE.Object3D();
  exitSocket.position.set(0, -0.5, 2.4);
  napeGroup.add(exitSocket);

  // ── Neck & Articulated Titan Head ──
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 4.95, -0.15);
  torsoPivot.add(headPivot);

  const neckBone = reg(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.34, 0.4, 1.3, 8)), boneMat),
    'bone',
    0.22
  );
  neckBone.position.set(0, 0.45, 0.15);
  headPivot.add(neckBone);
  const neckMuscle = reg(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.82, 1.0, 1.35, 10)), muscleMat),
    'muscle',
    0.28
  );
  neckMuscle.position.set(0, 0.42, 0.05);
  headPivot.add(neckMuscle);
  const neckSkin = reg(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.92, 1.15, 1.25, 10)), skinMat),
    'skin',
    0.34
  );
  neckSkin.position.set(0, 0.42, 0.05);
  headPivot.add(neckSkin);

  // Cranium / skull
  const skullBone = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.72, 1.65, 1.95)), boneMat),
    'bone',
    0.34
  );
  skullBone.position.set(0, 1.65, -0.05);
  headPivot.add(skullBone);

  const headMuscle = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.96, 1.72, 2.15)), muscleMat),
    'muscle',
    0.4
  );
  headMuscle.position.set(0, 1.7, -0.06);
  headPivot.add(headMuscle);

  const headSkin = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.78, 2.25)), skinMat),
    'skin',
    0.48
  );
  headSkin.position.set(0, 1.76, -0.08);
  headPivot.add(headSkin);

  // Inner mouth cavity
  const mouthCavity = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.65, 1.3)), mouthDarkMat),
    'muscle',
    0.42
  );
  mouthCavity.position.set(0, 1.08, -0.62);
  headPivot.add(mouthCavity);

  // Upper teeth row
  const upperTeeth = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.24, 0.22)), teethMat),
    'bone',
    0.4
  );
  upperTeeth.position.set(0, 1.15, -1.16);
  headPivot.add(upperTeeth);

  // Articulated Lower Jaw (hinges down wide during roar!)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 1.15, 0.2);
  headPivot.add(jawPivot);

  const jawBone = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, 0.45, 1.5)), boneMat),
    'bone',
    0.38
  );
  jawBone.position.set(0, -0.32, -0.78);
  jawPivot.add(jawBone);

  const jawSkin = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.86, 0.56, 1.62)), skinMat),
    'skin',
    0.5
  );
  jawSkin.position.set(0, -0.34, -0.82);
  jawPivot.add(jawSkin);

  const lowerTeeth = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.22, 0.2)), teethMat),
    'bone',
    0.42
  );
  lowerTeeth.position.set(0, -0.06, -1.36);
  jawPivot.add(lowerTeeth);

  const mouthSocket = new THREE.Object3D();
  mouthSocket.position.set(0, 1.05, -1.4);
  headPivot.add(mouthSocket);

  // Fierce glowing Attack Titan eyes + articulated closing eyelids!
  const brow = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.16, 0.34, 0.38)), skinMat),
    'skin',
    0.52
  );
  brow.position.set(0, 2.02, -1.2);
  headPivot.add(brow);

  const eyeGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.24, 0.14));
  const lidGeo = trackGeo(new THREE.BoxGeometry(0.54, 0.28, 0.18));
  const leftLid = new THREE.Mesh(lidGeo, skinMat);
  const rightLid = new THREE.Mesh(lidGeo, skinMat);
  leftLid.position.set(-0.56, 1.9, -1.24);
  rightLid.position.set(0.56, 1.9, -1.24);
  leftLid.scale.set(1, 0.05, 1);
  rightLid.scale.set(1, 0.05, 1);

  const leftEye = reg(new THREE.Mesh(eyeGeo, eyeMat), 'skin', 0.52);
  leftEye.position.set(-0.56, 1.76, -1.21);
  const rightEye = reg(new THREE.Mesh(eyeGeo, eyeMat), 'skin', 0.52);
  rightEye.position.set(0.56, 1.76, -1.21);
  headPivot.add(leftEye, rightEye, leftLid, rightLid);

  // Pointed titan ears
  const earGeo = trackGeo(new THREE.ConeGeometry(0.24, 0.72, 5));
  for (const s of [-1, 1]) {
    const ear = reg(new THREE.Mesh(earGeo, skinMat), 'skin', 0.54);
    ear.position.set(s * 1.18, 1.85, 0.1);
    ear.rotation.z = s * -1.15;
    ear.rotation.x = -0.2;
    headPivot.add(ear);
  }

  // Shaggy layered dark hair (classic Attack Titan mane!)
  const hairTop = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.36, 0.72, 2.52)), hairMat),
    'skin',
    0.58
  );
  hairTop.position.set(0, 2.68, 0.02);
  const hairBack = reg(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.38, 2.35, 0.72)), hairMat),
    'skin',
    0.6
  );
  hairBack.position.set(0, 1.72, 1.05);
  headPivot.add(hairTop, hairBack);

  // Jagged front bangs hanging over forehead
  const bangGeo = trackGeo(new THREE.ConeGeometry(0.28, 1.1, 4));
  for (let b = -2; b <= 2; b++) {
    const bang = reg(new THREE.Mesh(bangGeo, hairMat), 'skin', 0.6);
    bang.rotation.x = Math.PI + 0.25;
    bang.position.set(b * 0.42, 2.22, -1.16);
    headPivot.add(bang);
  }

  // ── Muscular Arms (Shoulder -> Forearm -> Hand) ──
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 2.85, 4.15, 0);
    torsoPivot.add(shoulder);

    const upperBone = reg(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.24, 3.2, 8)), boneMat),
      'bone',
      0.34
    );
    upperBone.position.y = -1.45;
    shoulder.add(upperBone);

    const deltMuscle = reg(
      new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.95, 10, 8)), muscleMat),
      'muscle',
      0.36
    );
    deltMuscle.position.y = -0.15;
    shoulder.add(deltMuscle);

    const upperMuscle = reg(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 3.0, 1.2)), muscleMat),
      'muscle',
      0.42
    );
    upperMuscle.position.y = -1.6;
    shoulder.add(upperMuscle);

    const deltSkin = reg(
      new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.06, 10, 8)), skinMat),
      'skin',
      0.44
    );
    deltSkin.position.y = -0.15;
    shoulder.add(deltSkin);

    const upperSkin = reg(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, 3.2, 1.38)), skinMat),
      'skin',
      0.52
    );
    upperSkin.position.y = -1.65;
    shoulder.add(upperSkin);

    const elbow = new THREE.Group();
    elbow.position.set(0, -3.2, 0);
    shoulder.add(elbow);

    const foreBone = reg(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.18, 3.0, 8)), boneMat),
      'bone',
      0.54
    );
    foreBone.position.y = -1.5;
    elbow.add(foreBone);

    const foreMuscle = reg(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 2.9, 1.05)), muscleMat),
      'muscle',
      0.64
    );
    foreMuscle.position.y = -1.55;
    elbow.add(foreMuscle);

    const foreSkin = reg(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 3.05, 1.24)), skinMat),
      'skin',
      0.74
    );
    foreSkin.position.y = -1.58;
    elbow.add(foreSkin);

    const fist = reg(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.16, 1.12, 1.16)), skinMat),
      'skin',
      0.86
    );
    fist.position.y = -3.45;
    elbow.add(fist);

    const handSock = new THREE.Object3D();
    handSock.position.set(0, -3.8, 0);
    elbow.add(handSock);

    return { shoulder, elbow, handSock };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ── Towering Heavy Legs (Hip -> Knee -> Shin/Foot) ──
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 1.12, -0.4, 0);
    pelvis.add(hip);

    const femur = reg(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.3, 3.5, 8)), boneMat),
      'bone',
      0.42
    );
    femur.position.y = -1.75;
    hip.add(femur);

    const thighMuscle = reg(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 3.45, 1.6)), muscleMat),
      'muscle',
      0.52
    );
    thighMuscle.position.y = -1.75;
    hip.add(thighMuscle);

    const thighSkin = reg(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.74, 3.6, 1.84)), skinMat),
      'skin',
      0.6
    );
    thighSkin.position.y = -1.78;
    hip.add(thighSkin);

    const knee = new THREE.Group();
    knee.position.set(0, -3.55, 0);
    hip.add(knee);

    const tibia = reg(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.24, 3.25, 8)), boneMat),
      'bone',
      0.64
    );
    tibia.position.y = -1.6;
    knee.add(tibia);

    const shinMuscle = reg(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.24, 3.15, 1.32)), muscleMat),
      'muscle',
      0.76
    );
    shinMuscle.position.y = -1.62;
    knee.add(shinMuscle);

    const shinSkin = reg(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 3.25, 1.5)), skinMat),
      'skin',
      0.86
    );
    shinSkin.position.y = -1.64;
    knee.add(shinSkin);

    const foot = reg(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.68, 2.35)), skinMat),
      'skin',
      0.94
    );
    foot.position.set(0, -3.14, -0.45);
    knee.add(foot);

    const footSock = new THREE.Object3D();
    footSock.position.set(0, -3.45, -0.45);
    knee.add(footSock);

    return { hip, knee, footSock };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  let walkPhase = 0;
  let lastStepSign = 0;
  let curPelvisY = 7.4;
  let curTorsoPitch = 0;
  let curHeadPitch = 0;
  let curJawAngle = 0;

  const updatePose: TitanRig['updatePose'] = ({
    dt,
    time,
    speed,
    grounded,
    verticalVel,
    formationProgress,
    roarAmount,
    kneelAmount,
    napeOpenAmount,
    fadeOpacity,
  }) => {
    const fp = clamp01(formationProgress);
    const fade = clamp01(fadeOpacity);

    // Apply opacity dissolve during the final 10s cooldown fade-out
    for (let i = 0; i < materials.length; i++) {
      materials[i].opacity = fade;
    }

    // 3-layer anatomical formation radiating outward from chest sternum!
    for (let i = 0; i < formationItems.length; i++) {
      const item = formationItems[i];
      let start = 0;
      let dur = 0.28;
      if (item.layer === 'bone') {
        start = item.distFromChest * 0.36;
        dur = 0.16;
      } else if (item.layer === 'muscle') {
        start = 0.22 + item.distFromChest * 0.36;
        dur = 0.22;
      } else {
        start = 0.48 + item.distFromChest * 0.38;
        dur = 0.2;
      }
      const p = smooth((fp - start) / dur);
      item.mesh.visible = p > 0.01;
      if (item.mesh.visible) {
        const s = 0.15 + 0.85 * p;
        item.mesh.scale.set(item.baseScale.x * s, item.baseScale.y * s, item.baseScale.z * s);
      }
    }

    // Nape flaps split open + exposed glowing spine during exit!
    const nOpen = clamp01(napeOpenAmount);
    napeCavity.visible = nOpen > 0.02;
    exposedSpineGroup.visible = nOpen > 0.05;
    napeFlapL.position.x = -0.38 - nOpen * 0.62;
    napeFlapL.rotation.y = nOpen * 0.95;
    napeFlapR.position.x = 0.38 + nOpen * 0.62;
    napeFlapR.rotation.y = -nOpen * 0.95;

    // Eyelids smoothly close as Titan kneels & powers down!
    const lidClose = clamp01(kneelAmount * 1.15);
    leftLid.scale.y = 0.05 + lidClose * 0.98;
    rightLid.scale.y = 0.05 + lidClose * 0.98;
    eyeMat.opacity = fade * (1 - lidClose * 0.85);

    // Kinematic walking / kneeling / roaring pose
    let footstepSide: 'left' | 'right' | null = null;
    const moving = grounded && speed > 1.5 && kneelAmount < 0.25 && roarAmount < 0.4;
    const moveBlend = moving ? Math.min(1, speed / 18) : 0;

    if (moving) {
      walkPhase += dt * (4.2 + moveBlend * 2.8);
      const s = Math.sin(walkPhase);
      const sign = s >= 0 ? 1 : -1;
      if (sign !== lastStepSign && Math.abs(s) > 0.2) {
        lastStepSign = sign;
        footstepSide = sign > 0 ? 'right' : 'left';
      }
    }

    const walkSin = Math.sin(walkPhase) * moveBlend;
    const walkCos = Math.cos(walkPhase) * moveBlend;
    const breathe = Math.sin(time * 2.0) * 0.14;

    // Target pelvis height & kneel override
    const walkBob = Math.abs(walkCos) * 0.42 * moveBlend;
    const basePelvisY = 7.4 + walkBob + breathe * 0.35;
    const targetPelvisY = THREE.MathUtils.lerp(basePelvisY, 3.65, kneelAmount);
    const targetTorsoPitch =
      THREE.MathUtils.lerp(-0.14 * moveBlend + breathe * 0.03, -0.52, kneelAmount) + roarAmount * 0.44;
    const targetHeadPitch =
      THREE.MathUtils.lerp(0.05, 0.48, kneelAmount) + roarAmount * 0.56;
    const targetJaw = roarAmount * 0.78 + kneelAmount * 0.06;

    curPelvisY = THREE.MathUtils.damp(curPelvisY, targetPelvisY, 10, dt);
    curTorsoPitch = THREE.MathUtils.damp(curTorsoPitch, targetTorsoPitch, 9, dt);
    curHeadPitch = THREE.MathUtils.damp(curHeadPitch, targetHeadPitch, 9, dt);
    curJawAngle = THREE.MathUtils.damp(curJawAngle, targetJaw, 12, dt);

    pelvis.position.y = curPelvisY;
    torsoPivot.rotation.x = curTorsoPitch;
    torsoPivot.rotation.y = -walkSin * 0.1;
    headPivot.rotation.x = curHeadPitch;
    jawPivot.rotation.x = curJawAngle;

    // Legs: walking vs airborne vs kneeling on both knees!
    let lHipX = walkSin * 0.58;
    let rHipX = -walkSin * 0.58;
    let lKneeX = Math.max(0, -walkSin) * -0.55;
    let rKneeX = Math.max(0, walkSin) * -0.55;

    if (!grounded && kneelAmount < 0.1) {
      const rising = verticalVel > 2;
      lHipX = rising ? 0.32 : -0.18;
      rHipX = rising ? -0.22 : -0.34;
      lKneeX = -0.35;
      rKneeX = -0.45;
    }

    if (kneelAmount > 0.01) {
      lHipX = THREE.MathUtils.lerp(lHipX, 0.12, kneelAmount);
      rHipX = THREE.MathUtils.lerp(rHipX, 0.12, kneelAmount);
      lKneeX = THREE.MathUtils.lerp(lKneeX, -1.62, kneelAmount);
      rKneeX = THREE.MathUtils.lerp(rKneeX, -1.62, kneelAmount);
    }

    leftLeg.hip.rotation.x = THREE.MathUtils.damp(leftLeg.hip.rotation.x, lHipX, 12, dt);
    rightLeg.hip.rotation.x = THREE.MathUtils.damp(rightLeg.hip.rotation.x, rHipX, 12, dt);
    leftLeg.knee.rotation.x = THREE.MathUtils.damp(leftLeg.knee.rotation.x, lKneeX, 12, dt);
    rightLeg.knee.rotation.x = THREE.MathUtils.damp(rightLeg.knee.rotation.x, rKneeX, 12, dt);

    // Arms: heavy sway vs wide roaring flare vs resting on thighs while kneeling!
    let lShX = -walkSin * 0.52;
    let rShX = walkSin * 0.52;
    let lShZ = -0.14 - roarAmount * 0.85;
    let rShZ = 0.14 + roarAmount * 0.85;
    let lElX = 0.25 + Math.max(0, -walkSin) * 0.35 + roarAmount * 0.45;
    let rElX = 0.25 + Math.max(0, walkSin) * 0.35 + roarAmount * 0.45;

    if (kneelAmount > 0.01) {
      lShX = THREE.MathUtils.lerp(lShX, 0.52, kneelAmount);
      rShX = THREE.MathUtils.lerp(rShX, 0.52, kneelAmount);
      lShZ = THREE.MathUtils.lerp(lShZ, -0.32, kneelAmount);
      rShZ = THREE.MathUtils.lerp(rShZ, 0.32, kneelAmount);
      lElX = THREE.MathUtils.lerp(lElX, 0.18, kneelAmount);
      rElX = THREE.MathUtils.lerp(rElX, 0.18, kneelAmount);
    }

    leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, lShX, 10, dt);
    rightArm.shoulder.rotation.x = THREE.MathUtils.damp(rightArm.shoulder.rotation.x, rShX, 10, dt);
    leftArm.shoulder.rotation.z = THREE.MathUtils.damp(leftArm.shoulder.rotation.z, lShZ, 10, dt);
    rightArm.shoulder.rotation.z = THREE.MathUtils.damp(rightArm.shoulder.rotation.z, rShZ, 10, dt);
    leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, lElX, 10, dt);
    rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, rElX, 10, dt);

    return { footstepSide };
  };

  return {
    root,
    body,
    napeSocket,
    exitSocket,
    mouthSocket,
    chestSocket,
    leftFootSocket: leftLeg.footSock,
    rightFootSocket: rightLeg.footSock,
    leftHandSocket: leftArm.handSock,
    rightHandSocket: rightArm.handSock,
    updatePose,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      localTex.forEach((t) => t.dispose());
    },
  };
}
