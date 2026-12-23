import * as THREE from 'three';
import { PartState, TitanPartKey } from './types';
import type { TitanPoseParams, TitanRig } from './titan';
import { computeCrawlTargets, type CrawlArmState, type CrawlHeightStage } from './titanMath';

interface LayerItem {
  obj: THREE.Object3D;
  layer: 'bone' | 'muscle' | 'skin';
  part: TitanPartKey;
  distFromChest: number;
  heightNorm: number;
  baseScale: THREE.Vector3;
  origMat?: THREE.Material | THREE.Material[];
  baseCaptured: boolean;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  fallSeed: number;
  detached: boolean;
  settled: boolean;
  detachTime: number;
  physPos: THREE.Vector3;
  physQuat: THREE.Quaternion;
  physVel: THREE.Vector3;
  physRotVel: THREE.Vector3;
}

const _fParentQ = new THREE.Quaternion();
const _fWPos = new THREE.Vector3();
const _fWQuat = new THREE.Quaternion();
const _fRotAxis = new THREE.Vector3();
const _fDeltaQ = new THREE.Quaternion();

function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeTex(canvas: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Draw subtle organic fibrous grain onto any muscle/skin region */
function paintMicroGrain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, alpha = 0.06) {
  const rng = makeRng(seed);
  for (let i = 0; i < 180; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 4 + rng() * 16;
    ctx.fillStyle = rng() > 0.5 ? `rgba(255, 240, 232, ${alpha})` : `rgba(52, 10, 12, ${alpha * 1.15})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Deep burgundy-crimson organic striated skeletal muscle (arms, legs, torso sides, neck) */
function makeMuscleTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(101);

  const bg = ctx.createLinearGradient(0, 0, s, 0);
  bg.addColorStop(0, '#44090c');
  bg.addColorStop(0.2, '#6d1216');
  bg.addColorStop(0.5, '#86191b');
  bg.addColorStop(0.8, '#661014');
  bg.addColorStop(1, '#44090c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  // Layered organic longitudinal muscle fiber bundles
  const bundles = 22;
  for (let i = 0; i < bundles; i++) {
    const baseX = (i / bundles) * s + (s / bundles) * 0.5;
    const sway1 = (rng() - 0.5) * 14;
    const sway2 = (rng() - 0.5) * 14;
    const width = 5 + rng() * 7;

    // Deep maroon inter-bundle groove
    ctx.strokeStyle = 'rgba(36, 4, 7, 0.72)';
    ctx.lineWidth = width + 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(baseX, -8);
    ctx.bezierCurveTo(baseX + sway1, s * 0.33, baseX + sway2, s * 0.66, baseX, s + 8);
    ctx.stroke();

    // Rich crimson muscle belly
    const tone = i % 3 === 0 ? '#a82a25' : i % 3 === 1 ? '#8f1b1d' : '#b8352d';
    ctx.strokeStyle = tone;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(baseX, -8);
    ctx.bezierCurveTo(baseX + sway1, s * 0.33, baseX + sway2, s * 0.66, baseX, s + 8);
    ctx.stroke();

    // Soft coral-pink tendon sheen running along belly crest
    ctx.strokeStyle = `rgba(232, 134, 118, ${0.22 + rng() * 0.24})`;
    ctx.lineWidth = Math.max(1.2, width * 0.28);
    ctx.beginPath();
    ctx.moveTo(baseX - 0.8, -6);
    ctx.bezierCurveTo(baseX + sway1 - 0.8, s * 0.33, baseX + sway2 - 0.8, s * 0.66, baseX - 0.8, s + 6);
    ctx.stroke();
  }

  // Ultra-fine secondary fiber striations
  for (let i = 0; i < 65; i++) {
    const x = rng() * s;
    const drift = (rng() - 0.5) * 10;
    ctx.strokeStyle = rng() > 0.45 ? 'rgba(40, 5, 8, 0.28)' : 'rgba(244, 186, 168, 0.16)';
    ctx.lineWidth = 0.9 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + drift, s * 0.5, x, s);
    ctx.stroke();
  }

  // Soft pale tendon glow near top & bottom joint ends (tapers smoothly, no hard bars)
  for (const top of [true, false]) {
    const tg = ctx.createLinearGradient(0, top ? 0 : s, 0, top ? 46 : s - 46);
    tg.addColorStop(0, 'rgba(22, 3, 5, 0.52)');
    tg.addColorStop(0.5, 'rgba(218, 164, 148, 0.14)');
    tg.addColorStop(1, 'rgba(218, 164, 148, 0)');
    ctx.fillStyle = tg;
    ctx.fillRect(0, top ? 0 : s - 46, s, 46);
  }

  return finalizeTex(c, true);
}

/** Upper chest: sculpted ivory collarbone fascia, pale Y-sternum & feathered radiating rib bands */
function makeUpperChestTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(202);

  // Deep crimson exposed chest muscle base
  const baseGrad = ctx.createLinearGradient(0, 0, 0, s);
  baseGrad.addColorStop(0, '#5a1014');
  baseGrad.addColorStop(0.45, '#7e1a1d');
  baseGrad.addColorStop(1, '#43090c');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, s, s);

  // Subtle radial crimson fibers fanning outward from sternum
  for (let i = 0; i < 48; i++) {
    const y = 18 + (i / 48) * (s - 22);
    const dir = i % 2 === 0 ? -1 : 1;
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(235, 145, 130, 0.18)' : 'rgba(35, 5, 8, 0.35)';
    ctx.lineWidth = 1.6 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, y);
    ctx.quadraticCurveTo(s * 0.5 + dir * 56, y - 6 + rng() * 8, dir < 0 ? 0 : s, y + 6);
    ctx.stroke();
  }

  // Broad pale-rosy collarbone fascia shelf spanning top edge (visible above bust wedges!)
  const clavGrad = ctx.createLinearGradient(0, 0, 0, 40);
  clavGrad.addColorStop(0, '#c69887');
  clavGrad.addColorStop(0.32, '#f1dfd3');
  clavGrad.addColorStop(0.76, '#deb8a6');
  clavGrad.addColorStop(1, 'rgba(130, 44, 42, 0)');
  ctx.fillStyle = clavGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(s, 0);
  ctx.lineTo(s, 28);
  ctx.quadraticCurveTo(s * 0.72, 40, s * 0.5, 32);
  ctx.quadraticCurveTo(s * 0.28, 40, 0, 28);
  ctx.closePath();
  ctx.fill();

  // Soft shadowed clavicle groove
  ctx.strokeStyle = 'rgba(78, 18, 20, 0.56)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(8, 24);
  ctx.quadraticCurveTo(s * 0.3, 33, s * 0.48, 26);
  ctx.moveTo(s - 8, 24);
  ctx.quadraticCurveTo(s * 0.7, 33, s * 0.52, 26);
  ctx.stroke();

  // Feathered curved ivory-rose pectoral & intercostal bands concentrated in visible upper chest (y=36..210)
  for (let i = 0; i < 8; i++) {
    const yCenter = 40 + i * 24;
    const span = 114 - i * 3.5;
    const thick = 9.5 - i * 0.28;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(s * 0.5 + side * 8, yCenter);
      ctx.quadraticCurveTo(
        s * 0.5 + side * (span * 0.48),
        yCenter - 8,
        s * 0.5 + side * span,
        yCenter - 3 + i * 1.1
      );
      ctx.lineTo(s * 0.5 + side * span, yCenter + thick - 2 + i * 1.1);
      ctx.quadraticCurveTo(
        s * 0.5 + side * (span * 0.48),
        yCenter + thick - 5,
        s * 0.5 + side * 8,
        yCenter + thick + 1.5
      );
      ctx.closePath();

      const fg = ctx.createLinearGradient(s * 0.5, yCenter - 6, s * 0.5 + side * span, yCenter + thick);
      fg.addColorStop(0, '#f3e1d6');
      fg.addColorStop(0.55, '#dfb7a4');
      fg.addColorStop(0.88, '#a64d44');
      fg.addColorStop(1, '#581115');
      ctx.fillStyle = fg;
      ctx.fill();

      // Delicate dark crimson recess right underneath each rib fascia strip
      ctx.strokeStyle = 'rgba(40, 5, 8, 0.72)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(s * 0.5 + side * 12, yCenter + thick + 2.5);
      ctx.quadraticCurveTo(
        s * 0.5 + side * (span * 0.5),
        yCenter + thick - 3,
        s * 0.5 + side * (span - 4),
        yCenter + thick + 1 + i
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  // Sculpted pale Y-shaped sternum centerpiece descending cleanly between bust wedges
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 0.5 - 32, 8);
  ctx.quadraticCurveTo(s * 0.5 - 15, 34, s * 0.5 - 13, 56);
  ctx.lineTo(s * 0.5 - 11, s);
  ctx.lineTo(s * 0.5 + 11, s);
  ctx.lineTo(s * 0.5 + 13, 56);
  ctx.quadraticCurveTo(s * 0.5 + 15, 34, s * 0.5 + 32, 8);
  ctx.closePath();
  const stg = ctx.createLinearGradient(s * 0.5 - 18, 0, s * 0.5 + 18, 0);
  stg.addColorStop(0, '#8d3632');
  stg.addColorStop(0.28, '#edd8cc');
  stg.addColorStop(0.5, '#f6e7dd');
  stg.addColorStop(0.72, '#edd8cc');
  stg.addColorStop(1, '#8d3632');
  ctx.fillStyle = stg;
  ctx.fill();
  ctx.restore();

  // Subtle central sternum valley line
  const cg = ctx.createLinearGradient(s * 0.5 - 4, 0, s * 0.5 + 4, 0);
  cg.addColorStop(0, 'rgba(92, 22, 24, 0)');
  cg.addColorStop(0.5, 'rgba(72, 14, 17, 0.72)');
  cg.addColorStop(1, 'rgba(92, 22, 24, 0)');
  ctx.fillStyle = cg;
  ctx.fillRect(s * 0.5 - 4, 24, 8, s - 24);

  // Soft outer edge ambient occlusion
  for (const side of [0, 1]) {
    const eg = ctx.createLinearGradient(side === 0 ? 0 : s, 0, side === 0 ? 34 : s - 34, 0);
    eg.addColorStop(0, 'rgba(38, 6, 8, 0.6)');
    eg.addColorStop(1, 'rgba(38, 6, 8, 0)');
    ctx.fillStyle = eg;
    ctx.fillRect(side === 0 ? 0 : s - 34, 0, 34, s);
  }
  const botAO = ctx.createLinearGradient(0, s, 0, s - 28);
  botAO.addColorStop(0, 'rgba(40, 6, 8, 0.62)');
  botAO.addColorStop(1, 'rgba(40, 6, 8, 0)');
  ctx.fillStyle = botAO;
  ctx.fillRect(0, s - 28, s, 28);

  paintMicroGrain(ctx, s, s, 209, 0.035);
  return finalizeTex(c);
}

/** Sculpted porcelain-ivory / rosy-peach bust front with delicate radial tendon seams */
function makeBustFrontTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;

  // Soft warm rosy-peach edge fading smoothly to luminous porcelain-ivory center
  const base = ctx.createRadialGradient(s * 0.5, s * 0.44, 12, s * 0.5, s * 0.5, s * 0.72);
  base.addColorStop(0, '#f5e4da');
  base.addColorStop(0.46, '#ebd1c3');
  base.addColorStop(0.76, '#cfa08e');
  base.addColorStop(0.94, '#9c4e46');
  base.addColorStop(1, '#681c1d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);

  // Soft directional facet highlights matching angled bust planes
  const topSheen = ctx.createLinearGradient(0, 0, 0, s * 0.48);
  topSheen.addColorStop(0, 'rgba(255, 246, 240, 0.34)');
  topSheen.addColorStop(1, 'rgba(255, 246, 240, 0)');
  ctx.fillStyle = topSheen;
  ctx.fillRect(0, 0, s, s * 0.48);

  const botShade = ctx.createLinearGradient(0, s, 0, s * 0.55);
  botShade.addColorStop(0, 'rgba(110, 32, 30, 0.46)');
  botShade.addColorStop(1, 'rgba(110, 32, 30, 0)');
  ctx.fillStyle = botShade;
  ctx.fillRect(0, s * 0.55, s, s * 0.45);

  // Delicate curved anatomical fascia crease arcs (matching image_497e5388 & image_fa47d2bd!)
  const drawTendonArc = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w: number) => {
    ctx.lineCap = 'round';
    // Soft wide rosy shadow
    ctx.strokeStyle = 'rgba(146, 68, 60, 0.24)';
    ctx.lineWidth = w * 3.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();

    // Subtle crisp inner crease
    ctx.strokeStyle = 'rgba(116, 44, 40, 0.46)';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();

    // Thin ivory highlight rim offset slightly upward
    ctx.strokeStyle = 'rgba(255, 244, 238, 0.36)';
    ctx.lineWidth = Math.max(1.2, w * 0.6);
    ctx.beginPath();
    ctx.moveTo(x0, y0 - 2.5);
    ctx.quadraticCurveTo(cx, cy - 2.5, x1, y1 - 2.5);
    ctx.stroke();
  };

  drawTendonArc(16, 36, s * 0.5, 92, s - 16, 36, 2.8);
  drawTendonArc(20, s - 28, s * 0.5, 134, s - 20, s - 28, 3.0);
  drawTendonArc(s * 0.5, 18, s * 0.5, s * 0.5, s * 0.5, s - 18, 2.2);
  drawTendonArc(14, s * 0.42, 78, s * 0.5, 14, s * 0.72, 2.0);
  drawTendonArc(s - 14, s * 0.42, s - 78, s * 0.5, s - 14, s * 0.72, 2.0);

  // Subtle fine radiating fascia shimmer (no square sticker highlights!)
  const peakGlow = ctx.createRadialGradient(s * 0.5, s * 0.43, 2, s * 0.5, s * 0.43, 56);
  peakGlow.addColorStop(0, 'rgba(255, 248, 242, 0.42)');
  peakGlow.addColorStop(0.6, 'rgba(248, 224, 212, 0.12)');
  peakGlow.addColorStop(1, 'rgba(248, 224, 212, 0)');
  ctx.fillStyle = peakGlow;
  ctx.fillRect(0, 0, s, s);

  paintMicroGrain(ctx, s, s, 303, 0.03);
  return finalizeTex(c);
}

/** Seamless rosy-ivory side/top fascia for bust wedges */
function makeBustSideTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#ebd3c6');
  g.addColorStop(0.55, '#d3a898');
  g.addColorStop(1, '#9d5148');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  paintMicroGrain(ctx, s, s, 319, 0.035);
  return finalizeTex(c);
}

/** Sculpted hourglass abdomen: deep crimson obliques, tapered rosy-ivory 4-row abs & pale linea alba */
function makeFemaleAbsTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(404);

  // Deep burgundy muscle crevice base
  ctx.fillStyle = '#3b080b';
  ctx.fillRect(0, 0, s, s);

  // Diagonal crimson external obliques along left & right flanks
  for (const side of [-1, 1]) {
    const xOuter = side < 0 ? 0 : s;
    const xInner = side < 0 ? 64 : s - 64;
    const og = ctx.createLinearGradient(xOuter, 0, xInner, 0);
    og.addColorStop(0, '#460a0d');
    og.addColorStop(0.55, '#8f1e1f');
    og.addColorStop(1, '#4c0c0f');
    ctx.fillStyle = og;
    ctx.fillRect(Math.min(xOuter, xInner), 0, 64, s);

    for (let i = 0; i < 6; i++) {
      const y = 18 + i * 42;
      ctx.strokeStyle = 'rgba(235, 162, 142, 0.24)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(xOuter + (side < 0 ? 4 : -4), y - 10);
      ctx.quadraticCurveTo((xOuter + xInner) * 0.5, y + 4, xInner - side * 4, y + 18);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(30, 4, 6, 0.72)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(xOuter + (side < 0 ? 4 : -4), y - 2);
      ctx.quadraticCurveTo((xOuter + xInner) * 0.5, y + 12, xInner - side * 4, y + 26);
      ctx.stroke();
    }
  }

  // Central sculpted 4-row rounded abdominal muscle bellies (tapered subtly toward lower waist!)
  const rows = [
    { y: 12, h: 52, w: 54, pale: '#ecd2c3', mid: '#b54a42' },
    { y: 72, h: 52, w: 52, pale: '#e6c4b3', mid: '#aa3f39' },
    { y: 132, h: 50, w: 48, pale: '#ddae9b', mid: '#99332f' },
    { y: 190, h: 56, w: 42, pale: '#cc907f', mid: '#862524' },
  ];
  for (const r of rows) {
    for (const side of [-1, 1]) {
      const cx = s * 0.5 + side * (11 + r.w * 0.5);
      const cy = r.y + r.h * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(cx - r.w * 0.5, r.y, r.w, r.h, 14);
      ctx.clip();

      const ag = ctx.createRadialGradient(cx - side * 4, cy - 6, 4, cx, cy, Math.max(r.w, r.h) * 0.7);
      ag.addColorStop(0, r.pale);
      ag.addColorStop(0.55, r.mid);
      ag.addColorStop(0.92, '#5a1014');
      ag.addColorStop(1, '#360609');
      ctx.fillStyle = ag;
      ctx.fillRect(cx - r.w * 0.5, r.y, r.w, r.h);

      // Subtle vertical muscle fibers inside each ab pad
      for (let f = 0; f < 5; f++) {
        ctx.fillStyle = f % 2 === 0 ? 'rgba(255, 232, 218, 0.14)' : 'rgba(54, 10, 12, 0.18)';
        ctx.fillRect(cx - r.w * 0.4 + f * (r.w * 0.18) + (rng() - 0.5) * 2, r.y + 4, 2, r.h - 8);
      }
      ctx.restore();
    }
  }

  // Softly shaded pale-ivory central linea alba tendon line
  const la = ctx.createLinearGradient(s * 0.5 - 10, 0, s * 0.5 + 10, 0);
  la.addColorStop(0, 'rgba(42, 6, 8, 0)');
  la.addColorStop(0.28, 'rgba(42, 6, 8, 0.85)');
  la.addColorStop(0.5, '#e8cdc0');
  la.addColorStop(0.72, 'rgba(42, 6, 8, 0.85)');
  la.addColorStop(1, 'rgba(42, 6, 8, 0)');
  ctx.fillStyle = la;
  ctx.fillRect(s * 0.5 - 10, 0, 20, s);

  // Top under-bust shadow and subtle bottom pelvis blend
  const topAO = ctx.createLinearGradient(0, 0, 0, 24);
  topAO.addColorStop(0, 'rgba(32, 4, 6, 0.72)');
  topAO.addColorStop(1, 'rgba(32, 4, 6, 0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, s, 24);

  const botAO = ctx.createLinearGradient(0, s, 0, s - 24);
  botAO.addColorStop(0, 'rgba(38, 6, 8, 0.62)');
  botAO.addColorStop(1, 'rgba(38, 6, 8, 0)');
  ctx.fillStyle = botAO;
  ctx.fillRect(0, s - 24, s, 24);

  paintMicroGrain(ctx, s, s, 411, 0.035);
  return finalizeTex(c);
}

/** Smoothly shaded porcelain-ivory Female Titan face skin aligned cleanly beneath 3D eyes/nose/lips */
function makeFaceFrontTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;

  // Soft warm ivory face base with temple/jaw contouring
  const base = ctx.createRadialGradient(s * 0.5, s * 0.44, 16, s * 0.5, s * 0.5, s * 0.68);
  base.addColorStop(0, '#f3e0d5');
  base.addColorStop(0.58, '#e3c3b3');
  base.addColorStop(0.88, '#c59283');
  base.addColorStop(1, '#9d6258');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);

  // Soft forehead shading under blonde bob bangs
  const fg = ctx.createLinearGradient(0, 0, 0, 74);
  fg.addColorStop(0, 'rgba(130, 72, 62, 0.42)');
  fg.addColorStop(1, 'rgba(130, 72, 62, 0)');
  ctx.fillStyle = fg;
  ctx.fillRect(0, 0, s, 74);

  // Soft feathered eye socket hollows aligned precisely behind 3D sockets (headSkin y=0.68..2.14, eyes y=1.15 -> canvas y=174)
  for (const cx of [59, 197]) {
    const eg = ctx.createRadialGradient(cx, 174, 6, cx, 174, 50);
    eg.addColorStop(0, 'rgba(68, 14, 17, 0.68)');
    eg.addColorStop(0.55, 'rgba(128, 36, 36, 0.28)');
    eg.addColorStop(1, 'rgba(128, 36, 36, 0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.ellipse(cx, 174, 48, 30, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft striated rust-red tear muscle wisps descending gracefully beneath eyes onto cheekbones (y=188..236)
    for (let i = 0; i < 9; i++) {
      const lx = cx - 32 + i * 8;
      const len = 26 + Math.sin(i * 0.9) * 12;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(92, 20, 22, 0.48)' : 'rgba(186, 82, 72, 0.36)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lx, 188);
      ctx.quadraticCurveTo(lx + (cx < 128 ? 3 : -3), 188 + len * 0.5, lx, 188 + len);
      ctx.stroke();
    }
  }

  // Subtle sculpted nose-bridge side shadows aligned with 3D noseBridge (y=0.92 -> canvas y=214)
  for (const side of [-1, 1]) {
    const ng = ctx.createLinearGradient(s * 0.5 + side * 8, 212, s * 0.5 + side * 26, 212);
    ng.addColorStop(0, 'rgba(110, 48, 42, 0.32)');
    ng.addColorStop(1, 'rgba(110, 48, 42, 0)');
    ctx.fillStyle = ng;
    ctx.fillRect(side < 0 ? s * 0.5 - 28 : s * 0.5 + 8, 172, 20, 74);
  }

  // Subtle cheek-hollow shading near lower jaw corners
  for (const side of [-1, 1]) {
    const x = side < 0 ? 0 : s;
    const chg = ctx.createLinearGradient(x, 0, x - side * 56, 0);
    chg.addColorStop(0, 'rgba(112, 32, 34, 0.44)');
    chg.addColorStop(1, 'rgba(112, 32, 34, 0)');
    ctx.fillStyle = chg;
    ctx.fillRect(side < 0 ? 0 : s - 56, 186, 56, 70);
  }

  paintMicroGrain(ctx, s, s, 505, 0.03);
  return finalizeTex(c);
}

/** Fine striated rust-red under-eye tear pouch muscle */
function makeUnderEyeTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#441013');
  grad.addColorStop(0.45, '#8a2726');
  grad.addColorStop(1, '#581618');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 16; i++) {
    const x = 6 + i * 7.6;
    ctx.strokeStyle = 'rgba(34, 5, 7, 0.68)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + (i < 8 ? 2 : -2), h * 0.5, x, h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(222, 126, 108, 0.42)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x + 3, 4);
    ctx.quadraticCurveTo(x + 3 + (i < 8 ? 2 : -2), h * 0.5, x + 3, h - 4);
    ctx.stroke();
  }
  return finalizeTex(c);
}

/** Smooth porcelain-ivory titan fascia skin texture (zero ugly vertical stripes!) */
function makeSkinTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(606);

  const grad = ctx.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0, '#f0dcd0');
  grad.addColorStop(0.52, '#e3c5b5');
  grad.addColorStop(1, '#cc9f8e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Subtle organic cloudy skin tone variation
  for (let i = 0; i < 70; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const r = 14 + rng() * 34;
    const mg = ctx.createRadialGradient(x, y, 1, x, y, r);
    const warm = rng() > 0.48;
    mg.addColorStop(0, warm ? 'rgba(255, 244, 236, 0.14)' : 'rgba(156, 86, 74, 0.11)');
    mg.addColorStop(1, warm ? 'rgba(255, 244, 236, 0)' : 'rgba(156, 86, 74, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ultra-soft ambient occlusion border shading so plates feel sculpted, not flat
  for (const edge of [
    [0, 0, 0, 22, 0, 0, s, 22],
    [0, s, 0, s - 22, 0, s - 22, s, 22],
    [0, 0, 22, 0, 0, 0, 22, s],
    [s, 0, s - 22, 0, s - 22, 0, 22, s],
  ]) {
    const eg = ctx.createLinearGradient(edge[0], edge[1], edge[2], edge[3]);
    eg.addColorStop(0, 'rgba(116, 48, 42, 0.24)');
    eg.addColorStop(1, 'rgba(116, 48, 42, 0)');
    ctx.fillStyle = eg;
    ctx.fillRect(edge[4], edge[5], edge[6], edge[7]);
  }

  return finalizeTex(c, true);
}

/** Silky painted golden-wheat blonde hair locks (layered multi-width strands + sheen band) */
function makeBlondeHairTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(707);

  // Warm honey-gold base gradient (rich roots -> sunlit body -> deeper tips)
  const bg = ctx.createLinearGradient(0, 0, 0, s);
  bg.addColorStop(0, '#96722c');
  bg.addColorStop(0.28, '#c9a44b');
  bg.addColorStop(0.65, '#cfa94e');
  bg.addColorStop(1, '#8c6826');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  // Broad soft hair clump shading
  for (let i = 0; i < 18; i++) {
    const x = (i / 18) * s + rng() * 10;
    const w = 10 + rng() * 14;
    const sway = (rng() - 0.5) * 14;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(112, 82, 28, 0.42)' : 'rgba(242, 222, 146, 0.36)';
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, -10);
    ctx.quadraticCurveTo(x + sway, s * 0.5, x - sway * 0.4, s + 10);
    ctx.stroke();
  }

  // Fine silky individual painted strands
  for (let i = 0; i < 95; i++) {
    const x = rng() * s;
    const sway = (rng() - 0.5) * 12;
    const pick = rng();
    ctx.strokeStyle =
      pick < 0.28
        ? 'rgba(92, 66, 20, 0.48)'
        : pick < 0.65
          ? 'rgba(232, 205, 118, 0.42)'
          : 'rgba(255, 244, 194, 0.52)';
    ctx.lineWidth = 1.2 + rng() * 2.6;
    ctx.beginPath();
    ctx.moveTo(x, -4);
    ctx.bezierCurveTo(x + sway, s * 0.32, x - sway * 0.6, s * 0.68, x, s + 4);
    ctx.stroke();
  }

  // Soft anime/painterly golden halo sheen band across upper-middle hair
  const sheen = ctx.createLinearGradient(0, s * 0.16, 0, s * 0.46);
  sheen.addColorStop(0, 'rgba(255, 246, 200, 0)');
  sheen.addColorStop(0.5, 'rgba(255, 248, 212, 0.28)');
  sheen.addColorStop(1, 'rgba(255, 246, 200, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, s * 0.16, s, s * 0.3);

  // Subtle depth shadows at root & tips
  const tipAO = ctx.createLinearGradient(0, s, 0, s - 46);
  tipAO.addColorStop(0, 'rgba(72, 50, 14, 0.52)');
  tipAO.addColorStop(1, 'rgba(72, 50, 14, 0)');
  ctx.fillStyle = tipAO;
  ctx.fillRect(0, s - 46, s, 46);

  return finalizeTex(c, true);
}

/** Organic aged ivory bone texture */
function makeBoneTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(808);
  const bg = ctx.createLinearGradient(0, 0, s, s);
  bg.addColorStop(0, '#eee7d9');
  bg.addColorStop(0.6, '#e2d8c5');
  bg.addColorStop(1, '#cfc0a8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);
  paintMicroGrain(ctx, s, s, 811, 0.05);
  for (let i = 0; i < 20; i++) {
    ctx.strokeStyle = 'rgba(138, 120, 96, 0.16)';
    ctx.lineWidth = 1.2 + rng() * 1.4;
    const y = rng() * s;
    ctx.beginPath();
    ctx.moveTo(rng() * s * 0.5, y);
    ctx.lineTo(s * 0.5 + rng() * s * 0.5, y + (rng() - 0.5) * 14);
    ctx.stroke();
  }
  return finalizeTex(c, true);
}

/** Torn diagonal crimson inner-cheek muscle split with stretched tendon filaments */
function makeCheekSplitTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#a63834');
  bg.addColorStop(0.5, '#3b070a');
  bg.addColorStop(1, '#9c2c2b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Stretched vertical/slanted pale-pink fascia threads across the dark slit
  for (let i = 0; i < 14; i++) {
    const x = 6 + i * 8.8;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(232, 188, 174, 0.62)' : 'rgba(196, 74, 68, 0.7)';
    ctx.lineWidth = 1.8 + (i % 3) * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, 2);
    ctx.quadraticCurveTo(x + 3, h * 0.5, x - 2, h - 2);
    ctx.stroke();
  }

  // Deep moist center fissure shadow
  const fis = ctx.createLinearGradient(0, h * 0.35, 0, h * 0.65);
  fis.addColorStop(0, 'rgba(26, 3, 5, 0)');
  fis.addColorStop(0.5, 'rgba(22, 2, 4, 0.88)');
  fis.addColorStop(1, 'rgba(26, 3, 5, 0)');
  ctx.fillStyle = fis;
  ctx.fillRect(0, h * 0.35, w, h * 0.3);
  return finalizeTex(c);
}

/** Layered rosy-tan tendon wrist wrap cuff matching image_fa47d2bd! */
function makeWristCuffTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#9a5f4c');
  g.addColorStop(0.25, '#d9b59c');
  g.addColorStop(0.52, '#ebd2c0');
  g.addColorStop(0.8, '#c89b82');
  g.addColorStop(1, '#7e4337');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical tendon striations inside wrist band
  for (let x = 4; x < w; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(92, 34, 28, 0.24)' : 'rgba(255, 240, 228, 0.2)';
    ctx.fillRect(x, 4, 2, h - 8);
  }
  // Crisp top & bottom cuff seam creases
  ctx.fillStyle = 'rgba(58, 16, 16, 0.52)';
  ctx.fillRect(0, 0, w, 4);
  ctx.fillRect(0, h - 4, w, 4);
  return finalizeTex(c, true);
}

function makeCocoonBackdropTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const rad = ctx.createRadialGradient(s * 0.5, s * 0.48, s * 0.04, s * 0.5, s * 0.5, s * 0.58);
  rad.addColorStop(0.0, '#ff8e53');
  rad.addColorStop(0.24, '#e04224');
  rad.addColorStop(0.55, '#8c1111');
  rad.addColorStop(0.84, '#360406');
  rad.addColorStop(1.0, '#120102');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, s, s);
  ctx.save();
  ctx.translate(s * 0.5, s * 0.48);
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2 + (Math.random() - 0.5) * 0.04;
    ctx.rotate(a);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 130, 75, 0.34)' : 'rgba(42, 4, 5, 0.48)';
    ctx.fillRect(36 + Math.random() * 28, -1.5, 240, 2.2 + Math.random() * 4.2);
    ctx.rotate(-a);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function easeOutCubic(t: number): number {
  const u = 1 - THREE.MathUtils.clamp(t, 0, 1);
  return 1 - u * u * u;
}

function smoothRange(val: number, start: number, end: number): number {
  return THREE.MathUtils.clamp((val - start) / Math.max(0.0001, end - start), 0, 1);
}

/**
 * High-Detail Crisp Blocky Female Titan Rig (Annie Leonhart — Roblox-style matching Attack Titan & Scout!):
 * - 100% crisp BoxGeometry anatomy (ZERO lumpy spheres or cylinders!)
 * - Straight, symmetric hourglass athletic silhouette with rich layered porcelain-ivory skin plates
 *   vs deep crimson striated raw muscle fibers matching all reference images.
 * - Faithful sculpted blocky mouth: muted-rose Cupid's bow lips, crisp parting line,
 *   exposed crimson cheek-split muscle bands with alternating vertical fiber hashes,
 *   under-lip vertical crease blocks, and articulated jaw revealing normal tight teeth on roar!
 * - Layered blocky blonde chin-length bob hair framing deep shadowed icy-blue eyes.
 * - Full 15-part bloody stumps, damage states (limp/crawl/trip/legBuckle/exploded), and dramatic
 *   kneel -> slump prone -> skin melt -> muscle melt -> bone skeleton -> ash decay death!
 */
export function createFemaleTitanRig(): TitanRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const layers: LayerItem[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const muscleTex = makeMuscleTexture();
  const upperChestTex = makeUpperChestTexture();
  const bustFrontTex = makeBustFrontTexture();
  const bustSideTex = makeBustSideTexture();
  const femaleAbsTex = makeFemaleAbsTexture();
  const faceFrontTex = makeFaceFrontTexture();
  const underEyeTex = makeUnderEyeTexture();
  const skinTex = makeSkinTexture();
  const hairTex = makeBlondeHairTexture();
  const boneTex = makeBoneTexture();
  const cheekSplitTex = makeCheekSplitTexture();
  const wristCuffTex = makeWristCuffTexture();
  const cocoonTex = makeCocoonBackdropTexture();
  textures.push(
    muscleTex,
    upperChestTex,
    bustFrontTex,
    bustSideTex,
    femaleAbsTex,
    faceFrontTex,
    underEyeTex,
    skinTex,
    hairTex,
    boneTex,
    cheekSplitTex,
    wristCuffTex,
    cocoonTex
  );

  // Materials — clean un-muddied tints preserving rich painted 256px anatomy detail
  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: boneTex, roughness: 0.72, metalness: 0.04 })
  );
  const muscleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: muscleTex, roughness: 0.5, metalness: 0.05 })
  );
  const muscleBrightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ee9284', map: muscleTex, roughness: 0.48, metalness: 0.05 })
  );
  const upperChestFrontMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: upperChestTex, roughness: 0.62, metalness: 0.04 })
  );
  const bustFrontMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: bustFrontTex, roughness: 0.6, metalness: 0.04 })
  );
  const bustSideMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: bustSideTex, roughness: 0.62, metalness: 0.03 })
  );
  const femaleAbsFrontMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: femaleAbsTex, roughness: 0.58, metalness: 0.04 })
  );
  const faceFrontMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: faceFrontTex, roughness: 0.66, metalness: 0.03 })
  );
  const underEyeMuscleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: underEyeTex, roughness: 0.56, metalness: 0.03 })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#fff7f2', map: skinTex, roughness: 0.64, metalness: 0.03 })
  );
  const skinLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: skinTex, roughness: 0.58, metalness: 0.03 })
  );
  const skinShadowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#e2c2b4', map: skinTex, roughness: 0.68, metalness: 0.03 })
  );
  const skinCreviceMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#5c1418', roughness: 0.78, metalness: 0.02 })
  );
  const knuckleWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f4ebe5', roughness: 0.5, metalness: 0.06 })
  );
  const wristCuffMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: wristCuffTex, roughness: 0.64, metalness: 0.04 })
  );
  // Crisp sunlit golden-wheat blonde locks without olive double-tinting
  const blondeHairMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: hairTex, roughness: 0.62, metalness: 0.04 })
  );
  const blondeLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#fffbe6', map: hairTex, roughness: 0.56, metalness: 0.04 })
  );
  const blondeDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#dbc285', map: hairTex, roughness: 0.68, metalness: 0.03 })
  );
  const socketDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#240709', roughness: 0.88, metalness: 0.02 })
  );
  const scleraMat = trackMat(new THREE.MeshBasicMaterial({ color: '#f4fafc' }));
  const irisRingMat = trackMat(new THREE.MeshBasicMaterial({ color: '#1b2f3d' }));
  const icyIrisMat = trackMat(new THREE.MeshBasicMaterial({ color: '#8ad4ec' }));
  const pupilMat = trackMat(new THREE.MeshBasicMaterial({ color: '#0d1921' }));
  const lipUpperMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#7a2b32', roughness: 0.36, metalness: 0.05 })
  );
  const lipLowerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#a84d54', roughness: 0.34, metalness: 0.05 })
  );
  const lipCreaseMat = trackMat(new THREE.MeshBasicMaterial({ color: '#260609' }));
  const cheekSeamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#6b2226', roughness: 0.62, metalness: 0.03 })
  );
  const cheekSplitMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: cheekSplitTex, roughness: 0.42, metalness: 0.06 })
  );
  const gumsMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#6d1a20', roughness: 0.42, metalness: 0.06 })
  );
  const regenSeamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f2c8bc',
      emissive: '#ffcdc2',
      emissiveIntensity: 0,
      roughness: 0.38,
      metalness: 0.04,
      transparent: true,
      opacity: 0.9,
    })
  );
  const mouthCavityMat = trackMat(new THREE.MeshBasicMaterial({ color: '#1a0205' }));
  const teethMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f0ece2', roughness: 0.3, metalness: 0.04 })
  );
  const stumpBloodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#8f131b', emissive: '#3f0609', emissiveIntensity: 0.35, roughness: 0.36, metalness: 0.1 })
  );
  const chamberDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#4a0b0e', map: muscleTex, roughness: 0.55, side: THREE.BackSide })
  );

  // BoxGeometry / makeTaperedGeo face order: [+X, -X, +Y, -Y, +Z back, -Z front]
  const chestBoxMats = [muscleMat, muscleMat, skinMat, skinCreviceMat, muscleBrightMat, upperChestFrontMat];
  const waistBoxMats = [muscleMat, muscleMat, skinCreviceMat, skinCreviceMat, muscleMat, femaleAbsFrontMat];
  const bustBoxMats = [bustSideMat, bustSideMat, bustSideMat, skinCreviceMat, muscleMat, bustFrontMat];
  const headBoxMats = [skinShadowMat, skinShadowMat, skinMat, skinShadowMat, skinShadowMat, faceFrontMat];

  const registerLayer = <T extends THREE.Object3D>(
    obj: T,
    layer: 'bone' | 'muscle' | 'skin',
    distFromChest: number,
    heightNorm: number,
    part: TitanPartKey
  ): T => {
    const origMat = obj instanceof THREE.Mesh ? (obj.material as THREE.Material | THREE.Material[]) : undefined;
    layers.push({
      obj,
      layer,
      part,
      distFromChest: THREE.MathUtils.clamp(distFromChest, 0, 1),
      heightNorm: THREE.MathUtils.clamp(heightNorm, 0, 1),
      baseScale: obj.scale.clone(),
      origMat,
      baseCaptured: false,
      basePos: new THREE.Vector3(),
      baseRot: new THREE.Euler(),
      fallSeed: (layers.length + 1) * 1.6180339,
      detached: false,
      settled: false,
      detachTime: -1,
      physPos: new THREE.Vector3(),
      physQuat: new THREE.Quaternion(),
      physVel: new THREE.Vector3(),
      physRotVel: new THREE.Vector3(),
    });
    return obj;
  };

  const makeBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    layer: 'bone' | 'muscle' | 'skin',
    distFromChest: number,
    heightNorm: number,
    part: TitanPartKey
  ) =>
    registerLayer(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat),
      layer,
      distFromChest,
      heightNorm,
      part
    );

  /** Custom faceted trapezoidal frustum prism (hard normals, crisp per-face [0..1] UVs, outward CCW winding) */
  const makeTaperedGeo = (
    wTop: number,
    dTop: number,
    wBot: number,
    dBot: number,
    h: number,
    topOffZ = 0,
    botOffZ = 0,
    topOffX = 0,
    botOffX = 0
  ): THREE.BufferGeometry => {
    const hy = h * 0.5;
    const tx0 = topOffX - wTop * 0.5;
    const tx1 = topOffX + wTop * 0.5;
    const tz0 = topOffZ - dTop * 0.5;
    const tz1 = topOffZ + dTop * 0.5;
    const bx0 = botOffX - wBot * 0.5;
    const bx1 = botOffX + wBot * 0.5;
    const bz0 = botOffZ - dBot * 0.5;
    const bz1 = botOffZ + dBot * 0.5;

    const tbl = [tx0, hy, tz0];
    const tbr = [tx1, hy, tz0];
    const tfl = [tx0, hy, tz1];
    const tfr = [tx1, hy, tz1];
    const bbl = [bx0, -hy, bz0];
    const bbr = [bx1, -hy, bz0];
    const bfl = [bx0, -hy, bz1];
    const bfr = [bx1, -hy, bz1];

    const positions: number[] = [];
    const uvs: number[] = [];
    const geo = new THREE.BufferGeometry();
    const addFace = (a: number[], b: number[], c: number[], d: number[], matIdx: number) => {
      const start = positions.length / 3;
      positions.push(
        a[0], a[1], a[2],
        b[0], b[1], b[2],
        c[0], c[1], c[2],
        a[0], a[1], a[2],
        c[0], c[1], c[2],
        d[0], d[1], d[2]
      );
      uvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
      geo.addGroup(start, 6, matIdx);
    };
    addFace(bfr, bbr, tbr, tfr, 0); // +X right
    addFace(bbl, bfl, tfl, tbl, 1); // -X left
    addFace(tfl, tfr, tbr, tbl, 2); // +Y top
    addFace(bbl, bbr, bfr, bfl, 3); // -Y bottom
    addFace(bfl, bfr, tfr, tfl, 4); // +Z back
    addFace(bbr, bbl, tbl, tbr, 5); // -Z front

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return trackGeo(geo);
  };

  const makeTapered = (
    wTop: number,
    dTop: number,
    wBot: number,
    dBot: number,
    h: number,
    mat: THREE.Material | THREE.Material[],
    layer: 'bone' | 'muscle' | 'skin',
    dist: number,
    heightNorm: number,
    part: TitanPartKey,
    topOffZ = 0,
    botOffZ = 0,
    topOffX = 0,
    botOffX = 0
  ) =>
    registerLayer(
      new THREE.Mesh(makeTaperedGeo(wTop, dTop, wBot, dBot, h, topOffZ, botOffZ, topOffX, botOffX), mat),
      layer,
      dist,
      heightNorm,
      part
    );

  const makeStump = (w: number, h: number, d: number) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), stumpBloodMat);
    m.visible = false;
    return m;
  };

  // Straight symmetric ~14m height matching Attack Titan's scale language (2.74 vs 2.90)
  const SCALE = 2.74;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(SCALE);
  root.add(body);

  // ── 1. PELVIS / HIPS (y = 7.4) -> sculpted hourglass flared hips (image_cb2b9ff1!) ──
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 7.4, 0);
  body.add(pelvis);

  const lowerTorsoSocket = new THREE.Object3D();
  pelvis.add(lowerTorsoSocket);

  pelvis.add(makeBox(2.42, 0.88, 1.18, boneMat, 'bone', 0.22, 0.49, 'lowerTorso'));
  for (const s of [-1, 1] as const) {
    const hipSocketBone = makeBox(0.68, 0.68, 0.72, boneMat, 'bone', 0.26, 0.46, 'lowerTorso');
    hipSocketBone.position.set(s * 0.94, -0.32, 0);
    pelvis.add(hipSocketBone);
  }
  pelvis.add(makeBox(2.82, 1.18, 1.48, muscleMat, 'muscle', 0.24, 0.49, 'lowerTorso'));

  // Flared hourglass ivory pelvis frustum
  pelvis.add(makeTapered(2.78, 1.56, 3.24, 1.72, 1.24, skinMat, 'skin', 0.26, 0.49, 'lowerTorso'));

  const frontShield = makeTapered(1.16, 0.24, 0.94, 0.2, 1.26, skinLightMat, 'skin', 0.26, 0.48, 'lowerTorso');
  frontShield.position.set(0, -0.06, -0.84);
  pelvis.add(frontShield);

  for (const s of [-1, 1] as const) {
    const hipFlare = makeTapered(0.42, 1.46, 0.56, 1.62, 1.22, skinMat, 'skin', 0.27, 0.49, 'lowerTorso');
    hipFlare.position.set(s * 1.58, -0.08, 0.04);
    pelvis.add(hipFlare);

    const iliacCut = makeTapered(0.24, 0.22, 0.16, 0.18, 1.06, muscleMat, 'skin', 0.27, 0.5, 'lowerTorso');
    iliacCut.position.set(s * 0.86, 0.14, -0.86);
    iliacCut.rotation.z = s * 0.34;
    pelvis.add(iliacCut);

    const glutePlate = makeTapered(1.18, 0.32, 1.38, 0.42, 1.26, skinLightMat, 'skin', 0.27, 0.49, 'lowerTorso');
    glutePlate.position.set(s * 0.74, -0.06, 0.84);
    pelvis.add(glutePlate);
  }
  const gluteSplit = makeBox(0.14, 1.24, 0.2, skinCreviceMat, 'skin', 0.28, 0.49, 'lowerTorso');
  gluteSplit.position.set(0, -0.08, 0.98);
  pelvis.add(gluteSplit);

  const leftHipStump = makeStump(1.36, 0.34, 1.46);
  leftHipStump.position.set(-0.98, -0.58, 0);
  pelvis.add(leftHipStump);
  const rightHipStump = makeStump(1.36, 0.34, 1.46);
  rightHipStump.position.set(0.98, -0.58, 0);
  pelvis.add(rightHipStump);

  // ── 2. UPPER TORSO (pivot y = 7.9, shoulders ~12.0) -> crisp tapered hourglass + bust wedges! ──
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 7.9, 0);
  body.add(upperBody);

  const chestSocket = new THREE.Object3D();
  chestSocket.position.set(0, 2.75, 0);
  upperBody.add(chestSocket);

  const waistSeverStump = makeStump(2.68, 0.48, 1.62);
  waistSeverStump.position.set(0, 0.08, 0);
  upperBody.add(waistSeverStump);
  const waistSpineStump = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.54, 0.58)), boneMat);
  waistSpineStump.position.set(0, -0.16, 0.32);
  waistSpineStump.visible = false;
  upperBody.add(waistSpineStump);

  // Internal skeleton (visible during lightning formation & bone-only death decomposition!)
  for (let i = 0; i < 6; i++) {
    const vert = makeBox(0.46, 0.42, 0.46, boneMat, 'bone', Math.abs(i - 2) * 0.05, 0.51 + i * 0.055, 'upperTorso');
    vert.position.set(0, 0.25 + i * 0.64, 0.28);
    upperBody.add(vert);
  }
  for (const ny of [4.15, 4.72, 5.26, 5.75]) {
    const nv = makeBox(0.44, 0.46, 0.44, boneMat, 'bone', 0.24, 0.82, 'upperTorso');
    nv.position.set(0, ny, 0.14);
    upperBody.add(nv);
  }
  const sternumBone = makeBox(0.44, 2.18, 0.26, boneMat, 'bone', 0.03, 0.68, 'upperTorso');
  sternumBone.position.set(0, 2.95, -0.66);
  upperBody.add(sternumBone);

  for (let r = 0; r < 6; r++) {
    const ry = 1.56 + r * 0.43;
    const rw = 1.18 + Math.sin((r / 5) * Math.PI * 0.85) * 0.34;
    for (const s of [-1, 1] as const) {
      const ribF = makeBox(rw, 0.2, 0.22, boneMat, 'bone', 0.05 + Math.abs(r - 3) * 0.03, 0.59 + r * 0.035, 'upperTorso');
      ribF.position.set(s * rw * 0.52, ry, -0.62);
      upperBody.add(ribF);
      const ribS = makeBox(0.22, 0.2, 1.05, boneMat, 'bone', 0.09, 0.59 + r * 0.035, 'upperTorso');
      ribS.position.set(s * rw * 0.94, ry, -0.06);
      upperBody.add(ribS);
      const ribB = makeBox(rw * 0.86, 0.2, 0.22, boneMat, 'bone', 0.1, 0.59 + r * 0.035, 'upperTorso');
      ribB.position.set(s * rw * 0.44, ry, 0.4);
      upperBody.add(ribB);
    }
  }
  for (const s of [-1, 1] as const) {
    const clav = makeBox(2.26, 0.24, 0.26, boneMat, 'bone', 0.14, 0.8, 'upperTorso');
    clav.position.set(s * 1.14, 4.18, -0.38);
    upperBody.add(clav);
    const scapula = makeBox(1.24, 0.86, 0.24, boneMat, 'bone', 0.16, 0.77, 'upperTorso');
    scapula.position.set(s * 1.48, 3.74, 0.42);
    upperBody.add(scapula);
    const sBridge = makeBox(0.76, 0.78, 0.78, boneMat, 'bone', 0.22, 0.78, 'upperTorso');
    sBridge.position.set(s * 2.1, 4.04, 0);
    upperBody.add(sBridge);
  }

  // Bloody shoulder stumps (when upper arm severed)
  const leftShoulderStump = makeStump(0.32, 1.24, 1.32);
  leftShoulderStump.position.set(-1.92, 4.04, 0);
  upperBody.add(leftShoulderStump);
  const rightShoulderStump = makeStump(0.32, 1.24, 1.32);
  rightShoulderStump.position.set(1.92, 4.04, 0);
  upperBody.add(rightShoulderStump);

  // Muscle core
  const abMuscle = makeBox(2.18, 2.22, 1.4, muscleMat, 'muscle', 0.12, 0.57, 'upperTorso');
  abMuscle.position.set(0, 1.12, -0.02);
  upperBody.add(abMuscle);
  const chestMuscle = makeBox(3.56, 2.38, 1.62, muscleMat, 'muscle', 0.06, 0.72, 'upperTorso');
  chestMuscle.position.set(0, 3.16, -0.06);
  upperBody.add(chestMuscle);

  // Tapered hourglass waist with crisp segmented crimson/pale-center 6-pack abs texture (image_497e5388 & image_cb2b9ff1!)
  const waistCore = makeTapered(
    2.62, 1.54, 2.36, 1.48, 2.2,
    waistBoxMats, 'skin', 0.13, 0.57, 'upperTorso'
  );
  waistCore.position.set(0, 1.08, -0.02);
  upperBody.add(waistCore);

  // Sculpted upper chest ribcage frustum with pale fascia & Y-sternum pattern!
  const chestCore = makeTapered(
    4.02, 1.84, 2.66, 1.58, 2.42,
    chestBoxMats, 'skin', 0.08, 0.72, 'upperTorso',
    -0.06, 0
  );
  chestCore.position.set(0, 3.24, -0.06);
  upperBody.add(chestCore);

  // Iconic angular faceted bust wedges with pale rosy-ivory radial tendon texture (image_497e5388 & image_fa47d2bd!)
  for (const s of [-1, 1] as const) {
    const bustMain = makeTapered(
      1.36, 0.54, 1.52, 0.86, 1.24,
      bustBoxMats, 'skin', 0.08, 0.75, 'upperTorso',
      0.08, -0.14
    );
    bustMain.position.set(s * 0.86, 3.46, -1.04);
    bustMain.rotation.y = s * -0.06;
    upperBody.add(bustMain);

    const underBustCut = makeBox(1.48, 0.12, 0.44, skinCreviceMat, 'skin', 0.09, 0.7, 'upperTorso');
    underBustCut.position.set(s * 0.86, 2.82, -1.1);
    upperBody.add(underBustCut);

    // Subtle crisp collarbone highlight bar along top edge
    const clavBar = makeTapered(1.56, 0.24, 1.44, 0.18, 0.16, skinLightMat, 'skin', 0.1, 0.8, 'upperTorso');
    clavBar.position.set(s * 0.96, 4.44, -0.88);
    clavBar.rotation.z = s * 0.08;
    upperBody.add(clavBar);

    // Side serratus notches stepping down crimson waist sides
    for (let r = 0; r < 3; r++) {
      const ser = makeTapered(0.24, 0.98, 0.16, 0.88, 0.2, muscleBrightMat, 'skin', 0.14, 0.58 + r * 0.04, 'upperTorso');
      ser.position.set(s * (1.28 + r * 0.04), 1.38 + r * 0.38, -0.06);
      ser.rotation.z = s * 0.24;
      upperBody.add(ser);
    }
  }

  // Sculpted back anatomy: tapered pale scapula plates + crimson lats + sloping trapezius wedges!
  for (const s of [-1, 1] as const) {
    const scapPlate = makeTapered(1.36, 0.28, 0.88, 0.2, 1.46, skinMat, 'skin', 0.17, 0.76, 'upperTorso');
    scapPlate.position.set(s * 1.06, 3.68, 0.82);
    upperBody.add(scapPlate);
    const latStrip = makeTapered(1.06, 0.24, 0.74, 0.18, 2.38, muscleBrightMat, 'skin', 0.16, 0.68, 'upperTorso');
    latStrip.position.set(s * 0.94, 1.98, 0.76);
    upperBody.add(latStrip);
    const trap = makeTapered(0.72, 1.32, 1.82, 1.66, 0.68, muscleBrightMat, 'skin', 0.18, 0.81, 'upperTorso', 0.04, -0.04, -s * 0.36, 0);
    trap.position.set(s * 1.18, 4.62, 0.02);
    upperBody.add(trap);
  }
  const spineStrip = makeTapered(0.32, 0.24, 0.22, 0.2, 3.85, skinMat, 'skin', 0.17, 0.68, 'upperTorso');
  spineStrip.position.set(0, 2.38, 0.82);
  upperBody.add(spineStrip);
  const spineLine = makeBox(0.08, 3.82, 0.26, skinCreviceMat, 'skin', 0.17, 0.68, 'upperTorso');
  spineLine.position.set(0, 2.38, 0.83);
  upperBody.add(spineLine);

  // Slender athletic tapered crimson neck with pale vertical front tendon cords!
  const neckMuscle = makeTapered(1.08, 1.04, 1.32, 1.24, 1.38, muscleMat, 'muscle', 0.26, 0.84, 'upperTorso', -0.08, 0.06);
  neckMuscle.position.set(0, 4.88, 0.14);
  upperBody.add(neckMuscle);
  const neckSkin = makeTapered(1.18, 1.1, 1.44, 1.32, 1.38, muscleMat, 'skin', 0.28, 0.84, 'upperTorso', -0.08, 0.06);
  neckSkin.position.set(0, 4.88, 0.14);
  upperBody.add(neckSkin);
  for (const s of [-1, 1] as const) {
    const neckCord = makeTapered(0.18, 0.2, 0.26, 0.24, 1.34, skinLightMat, 'skin', 0.28, 0.84, 'upperTorso');
    neckCord.position.set(s * 0.4, 4.86, -0.38);
    neckCord.rotation.z = s * 0.12;
    upperBody.add(neckCord);
    const napeCord = makeBox(0.24, 1.28, 0.2, skinMat, 'skin', 0.28, 0.83, 'upperTorso');
    napeCord.position.set(s * 0.34, 4.84, 0.7);
    upperBody.add(napeCord);
  }

  // Razor-cut vertical nape slit (opens cleanly when peeking/exiting via G or F!)
  const napeSlitGroup = new THREE.Group();
  napeSlitGroup.position.set(0, 4.25, 0.86);
  napeSlitGroup.visible = false;
  upperBody.add(napeSlitGroup);
  const slitBacking = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 1.88, 0.22)), chamberDarkMat);
  slitBacking.position.set(0, 0, -0.06);
  napeSlitGroup.add(slitBacking);
  const slitLeftDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 1.88, 0.2)), skinMat);
  slitLeftDoor.position.set(-0.22, 0, 0.04);
  napeSlitGroup.add(slitLeftDoor);
  const slitRightDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 1.88, 0.2)), skinMat);
  slitRightDoor.position.set(0.22, 0, 0.04);
  napeSlitGroup.add(slitRightDoor);

  // ── Sleek Glossy Diamond Hardening & Full-Body Crystal Materials (T & Z!) ──
  const hardCrystalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.3,
      roughness: 0.04,
      metalness: 0.56,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.92,
    })
  );
  const hardCrystalBrightMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#f0f9ff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.44,
      roughness: 0.03,
      metalness: 0.62,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.94,
    })
  );
  const diamondSkinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      emissive: '#0284c7',
      emissiveIntensity: 0.22,
      roughness: 0.05,
      metalness: 0.58,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.9,
    })
  );
  const diamondMuscleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#7dd3fc',
      emissive: '#0369a1',
      emissiveIntensity: 0.28,
      roughness: 0.06,
      metalness: 0.54,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.92,
    })
  );
  const diamondBoneMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 0.36,
      roughness: 0.04,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
    })
  );
  const diamondWaveFrontMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#f0f9ff',
      emissive: '#7dd3fc',
      emissiveIntensity: 1.45,
      roughness: 0.02,
      metalness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
    })
  );

  // Smooth diamond spine armor plate sealing the Female Titan nape (T ability)
  const napeHardGroup = new THREE.Group();
  napeHardGroup.position.set(0, 4.25, 0.98);
  napeHardGroup.visible = false;
  upperBody.add(napeHardGroup);
  const napeOuterPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 2.16, 0.3)), hardCrystalMat);
  const napeInnerCore = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.98, 1.82, 0.38)), hardCrystalBrightMat);
  napeInnerCore.position.set(0, 0, 0.04);
  napeHardGroup.add(napeOuterPlate, napeInnerCore);

  // Expanding diamond crest radiating from chest center when Z crystal freeze begins
  const chestCrystalBurst = new THREE.Group();
  chestCrystalBurst.position.set(0, 2.75, -0.96);
  chestCrystalBurst.visible = false;
  upperBody.add(chestCrystalBurst);
  const chestCoreOcta = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.64, 0)), diamondWaveFrontMat);
  chestCoreOcta.scale.set(1.25, 1.2, 0.4);
  chestCrystalBurst.add(chestCoreOcta);
  const chestPlateRing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 1.42, 0.14)), hardCrystalBrightMat);
  chestCrystalBurst.add(chestPlateRing);

  // Spiderweb fracture lines spread across torso/shoulders/back during 60s crystal shatter collapse!
  const crystalCrackDarkMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#03253a', transparent: true, opacity: 0.92 })
  );
  const crystalCrackEdgeMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.85 })
  );
  const crackLinesGroup = new THREE.Group();
  crackLinesGroup.visible = false;
  upperBody.add(crackLinesGroup);
  const crackSpecs = [
    { x: -0.58, y: 2.95, z: -1.04, h: 2.1, rz: 0.48, w: 0.08 },
    { x: 0.52, y: 2.75, z: -1.06, h: 2.3, rz: -0.56, w: 0.085 },
    { x: 0.06, y: 2.25, z: -1.02, h: 1.75, rz: 0.16, w: 0.07 },
    { x: -1.12, y: 3.45, z: -0.96, h: 1.4, rz: 0.92, w: 0.065 },
    { x: 1.18, y: 3.3, z: -0.96, h: 1.5, rz: -0.82, w: 0.065 },
    { x: -0.4, y: 2.9, z: 1.06, h: 2.2, rz: -0.42, w: 0.08 },
    { x: 0.65, y: 3.05, z: 1.04, h: 1.95, rz: 0.62, w: 0.075 },
    { x: 0.05, y: 1.45, z: -0.88, h: 1.45, rz: -0.32, w: 0.07 },
    { x: -0.78, y: 1.5, z: 0.84, h: 1.35, rz: 0.54, w: 0.065 },
    { x: 0.86, y: 1.55, z: 0.84, h: 1.45, rz: -0.48, w: 0.065 },
  ];
  for (let i = 0; i < crackSpecs.length; i++) {
    const cs = crackSpecs[i];
    const bar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(cs.w, cs.h, 0.08)),
      i % 3 === 0 ? crystalCrackEdgeMat : crystalCrackDarkMat
    );
    bar.position.set(cs.x, cs.y, cs.z);
    bar.rotation.z = cs.rz;
    crackLinesGroup.add(bar);
    const branch = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(cs.w * 0.65, cs.h * 0.45, 0.07)),
      crystalCrackEdgeMat
    );
    branch.position.set(cs.x + (i % 2 === 0 ? 0.22 : -0.22), cs.y + 0.18, cs.z + (cs.z < 0 ? -0.02 : 0.02));
    branch.rotation.z = cs.rz + (i % 2 === 0 ? 0.9 : -0.85);
    crackLinesGroup.add(branch);
  }

  // Inside Person fiery crimson cocoon backdrop
  const insideCocoon = new THREE.Group();
  insideCocoon.position.set(0, 3.3, 0.32);
  insideCocoon.visible = false;
  upperBody.add(insideCocoon);
  const cocoonBackDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(5.6, 4.4)),
    trackMat(new THREE.MeshBasicMaterial({ map: cocoonTex, side: THREE.DoubleSide }))
  );
  cocoonBackDisc.position.set(0, 1.48, 0.65);
  cocoonBackDisc.rotation.y = Math.PI;
  insideCocoon.add(cocoonBackDisc);
  const cocoonWallL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 4.4, 3.2)), chamberDarkMat);
  cocoonWallL.position.set(-2.3, 1.48, -0.35);
  const cocoonWallR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 4.4, 3.2)), chamberDarkMat);
  cocoonWallR.position.set(2.3, 1.48, -0.35);
  const cocoonTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.3, 3.2)), chamberDarkMat);
  cocoonTop.position.set(0, 3.45, -0.35);
  const cocoonBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.3, 3.2)), chamberDarkMat);
  cocoonBot.position.set(0, -0.5, -0.35);
  insideCocoon.add(cocoonWallL, cocoonWallR, cocoonTop, cocoonBot);
  const cocoonRimLight = new THREE.PointLight('#ff5a2a', 0, 14, 0.7);
  cocoonRimLight.position.set(0, 1.55, 0.35);
  const cocoonFaceKey = new THREE.PointLight('#ffe8d6', 0, 10, 0.9);
  cocoonFaceKey.position.set(0.28, 1.66, -1.25);
  insideCocoon.add(cocoonRimLight, cocoonFaceKey);

  // Shifter sockets matching Attack Titan conventions
  const napeSeatSocket = new THREE.Object3D();
  napeSeatSocket.position.set(0, 3.3, 0.32);
  upperBody.add(napeSeatSocket);
  const napePeekSocket = new THREE.Object3D();
  napePeekSocket.position.set(0, 3.52, 1.28);
  upperBody.add(napePeekSocket);
  const napeSocket = new THREE.Object3D();
  napeSocket.position.set(0, 4.25, 1.0);
  upperBody.add(napeSocket);
  const exitSocket = new THREE.Object3D();
  exitSocket.position.set(0, 4.45, 3.0);
  upperBody.add(exitSocket);
  const insideCamSocket = new THREE.Object3D();
  insideCamSocket.position.set(0.08, 4.85, -1.35);
  upperBody.add(insideCamSocket);

  // ── 3. CRISP BLOCKY FEMALE TITAN HEAD, BLONDE BOB HAIR & ICONIC MOUTH (100% BoxGeometry!) ──
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 5.45, -0.14);
  upperBody.add(headGroup);

  const headSocket = new THREE.Object3D();
  headSocket.position.set(0, 1.25, 0);
  headGroup.add(headSocket);

  const firstPersonCamSocket = new THREE.Object3D();
  firstPersonCamSocket.position.set(0, 1.48, -1.28);
  headGroup.add(firstPersonCamSocket);

  // Inner skull bone & muscle layers (strictly tucked inside cranium above the mouth cavity!)
  const skullUpper = makeBox(1.42, 1.18, 1.38, boneMat, 'bone', 0.34, 0.92, 'head');
  skullUpper.position.set(0, 1.34, -0.02);
  headGroup.add(skullUpper);

  const headMuscle = makeBox(1.36, 1.22, 1.38, muscleMat, 'muscle', 0.35, 0.92, 'head');
  headMuscle.position.set(0, 1.34, 0.02);
  headGroup.add(headMuscle);

  // Back jaw-hinge muscle wall strictly behind the throat cavity
  const backThroatMuscle = makeBox(1.12, 0.62, 0.38, muscleMat, 'muscle', 0.35, 0.89, 'head');
  backThroatMuscle.position.set(0, 0.44, 0.38);
  headGroup.add(backThroatMuscle);

  // Crisp gaunt sculpted feminine upper cranium skin (bottom y=0.68, cleanly above mouth & lips!)
  const headSkin = makeTapered(
    1.68, 1.66, 1.42, 1.50, 1.46,
    headBoxMats, 'skin', 0.38, 0.93, 'head',
    -0.02, -0.04
  );
  headSkin.position.set(0, 1.41, -0.02);
  headGroup.add(headSkin);

  // Upper maxilla / philtrum skin shelf cleanly connecting cranium bottom (y=0.68) to small upper lip (y=0.51)
  const upperFaceBand = makeTapered(1.38, 0.48, 1.32, 0.48, 0.16, skinMat, 'skin', 0.39, 0.9, 'head');
  upperFaceBand.position.set(0, 0.61, -0.58);
  headGroup.add(upperFaceBand);

  // Rear cheek hinge frame & ears (cleanly behind the tearing cheek zone z: -0.78..+0.06)
  for (const s of [-1, 1] as const) {
    const backCheek = makeTapered(0.24, 0.62, 0.22, 0.56, 0.64, skinShadowMat, 'skin', 0.4, 0.89, 'head');
    backCheek.position.set(s * 0.62, 0.46, 0.36);
    headGroup.add(backCheek);

    const ear = makeTapered(0.16, 0.3, 0.12, 0.22, 0.46, skinShadowMat, 'skin', 0.42, 0.93, 'head');
    ear.position.set(s * 0.84, 1.12, 0.08);
    headGroup.add(ear);
  }

  // Deep unobstructed dark mouth interior cavity (behind teeth & closed lips, opens wide like Attack Titan!)
  const mouthCavity = makeBox(1.06, 0.44, 0.72, mouthCavityMat, 'skin', 0.4, 0.88, 'head');
  mouthCavity.position.set(0, 0.36, -0.22);
  headGroup.add(mouthCavity);

  // Sculpted primary SMALL closed feminine upper lip (distinct from maxilla & lower lip)
  const uLipCenter = makeBox(0.24, 0.056, 0.08, lipUpperMat, 'skin', 0.4, 0.9, 'head');
  uLipCenter.position.set(0, 0.506, -0.85);
  headGroup.add(uLipCenter);
  for (const s of [-1, 1] as const) {
    const uLipSide = makeBox(0.24, 0.052, 0.08, lipUpperMat, 'skin', 0.4, 0.9, 'head');
    uLipSide.position.set(s * 0.21, 0.514, -0.84);
    uLipSide.rotation.z = s * -0.1;
    headGroup.add(uLipSide);
  }

  // Full Attack-Titan-style UPPER teeth arch tucked safely behind closed lips/cheek skin!
  const upperGums = makeBox(1.04, 0.06, 0.12, gumsMat, 'skin', 0.4, 0.89, 'head');
  upperGums.position.set(0, 0.54, -0.74);
  headGroup.add(upperGums);
  for (let i = 0; i < 8; i++) {
    const tx = -0.42 + i * 0.12;
    const isCanine = i === 1 || i === 6;
    const h = isCanine ? 0.135 : 0.12;
    const tooth = makeBox(0.088, h, 0.072, teethMat, 'skin', 0.41, 0.89, 'head');
    tooth.position.set(tx, 0.515 - h * 0.5, -0.76);
    headGroup.add(tooth);
  }
  const sideTeethUpperGroups: THREE.Group[] = [];
  for (const s of [-1, 1] as const) {
    const sideGrp = new THREE.Group();
    headGroup.add(sideGrp);
    sideTeethUpperGroups.push(sideGrp);

    const sideGumUpper = makeBox(0.075, 0.06, 0.72, gumsMat, 'skin', 0.4, 0.89, 'head');
    sideGumUpper.position.set(s * 0.55, 0.535, -0.32);
    sideGrp.add(sideGumUpper);
    for (let i = 0; i < 4; i++) {
      const tz = -0.60 + i * 0.18;
      const h = i === 0 ? 0.13 : 0.115;
      const tooth = makeBox(0.072, h, 0.105, teethMat, 'skin', 0.41, 0.89, 'head');
      tooth.position.set(s * 0.565, 0.51 - h * 0.5, tz);
      sideGrp.add(tooth);
    }
  }

  // Articulated clean tapered lower jaw & chin (pivoting at TMJ hinge z=+0.06, y=0.46)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.46, 0.06);
  headGroup.add(jawPivot);

  // Bone & muscle lower jaw cores safely inside jaw skin, pivoting together with jaw!
  const skullJawBone = makeBox(0.98, 0.22, 0.86, boneMat, 'bone', 0.37, 0.87, 'head');
  skullJawBone.position.set(0, -0.22, -0.44);
  jawPivot.add(skullJawBone);
  const jawMuscle = makeBox(1.08, 0.24, 0.9, muscleMat, 'muscle', 0.35, 0.87, 'head');
  jawMuscle.position.set(0, -0.22, -0.44);
  jawPivot.add(jawMuscle);

  const lowerJawBlock = makeTapered(1.3, 0.88, 1.0, 0.72, 0.3, skinMat, 'skin', 0.41, 0.86, 'head');
  lowerJawBlock.position.set(0, -0.23, -0.44);
  jawPivot.add(lowerJawBlock);

  // Subtle dark under-lip shadow separating lower lip cleanly from sculpted chin
  const chinShadow = makeBox(0.54, 0.056, 0.1, skinShadowMat, 'skin', 0.42, 0.85, 'head');
  chinShadow.position.set(0, -0.115, -0.88);
  jawPivot.add(chinShadow);

  const chinBlock = makeTapered(0.76, 0.24, 0.48, 0.2, 0.24, skinLightMat, 'skin', 0.42, 0.85, 'head');
  chinBlock.position.set(0, -0.25, -0.82);
  jawPivot.add(chinBlock);

  const chinTip = makeBox(0.42, 0.075, 0.18, skinShadowMat, 'skin', 0.42, 0.84, 'head');
  chinTip.position.set(0, -0.39, -0.79);
  jawPivot.add(chinTip);

  // Sculpted primary SMALL lower lip + crisp narrow mouth parting line
  const lowerLipMid = makeBox(0.56, 0.066, 0.09, lipLowerMat, 'skin', 0.42, 0.87, 'head');
  lowerLipMid.position.set(0, -0.015, -0.9);
  jawPivot.add(lowerLipMid);
  const lipPartLine = makeBox(0.62, 0.024, 0.085, lipCreaseMat, 'skin', 0.42, 0.87, 'head');
  lipPartLine.position.set(0, 0.022, -0.908);
  jawPivot.add(lipPartLine);

  // Full Attack-Titan-style LOWER teeth arch + inner tongue tucked safely inside!
  const lowerGums = makeBox(1.0, 0.06, 0.12, gumsMat, 'skin', 0.41, 0.87, 'head');
  lowerGums.position.set(0, -0.065, -0.8);
  jawPivot.add(lowerGums);
  for (let i = 0; i < 8; i++) {
    const tx = -0.42 + i * 0.12;
    const isCanine = i === 1 || i === 6;
    const h = isCanine ? 0.13 : 0.115;
    const tooth = makeBox(0.088, h, 0.072, teethMat, 'skin', 0.42, 0.87, 'head');
    tooth.position.set(tx, -0.04 + h * 0.5, -0.82);
    jawPivot.add(tooth);
  }
  const sideTeethLowerGroups: THREE.Group[] = [];
  for (const s of [-1, 1] as const) {
    const sideGrp = new THREE.Group();
    jawPivot.add(sideGrp);
    sideTeethLowerGroups.push(sideGrp);

    const sideGumLower = makeBox(0.075, 0.06, 0.72, gumsMat, 'skin', 0.41, 0.87, 'head');
    sideGumLower.position.set(s * 0.54, -0.065, -0.38);
    sideGrp.add(sideGumLower);
    for (let i = 0; i < 4; i++) {
      const tz = -0.66 + i * 0.18;
      const h = i === 0 ? 0.125 : 0.11;
      const tooth = makeBox(0.072, h, 0.105, teethMat, 'skin', 0.42, 0.87, 'head');
      tooth.position.set(s * 0.555, -0.04 + h * 0.5, tz);
      sideGrp.add(tooth);
    }
  }
  const innerTongue = makeTapered(0.62, 0.54, 0.5, 0.46, 0.1, gumsMat, 'skin', 0.41, 0.86, 'head');
  innerTongue.position.set(0, -0.08, -0.48);
  jawPivot.add(innerTongue);

  // Seamless split cheek panels + dynamic muscle-tear / snapped-tendon / healing-seam rig!
  interface CheekTearRig {
    side: -1 | 1;
    frontCornerUpper: THREE.Mesh;
    frontCornerLower: THREE.Mesh;
    flapUpper: THREE.Mesh;
    flapLower: THREE.Mesh;
    seamLine: THREE.Mesh;
    tearGroup: THREE.Group;
    rawMuscle: THREE.Mesh;
    bloodRimUpper: THREE.Mesh;
    bloodRimLower: THREE.Mesh;
    regenEdgeUpper: THREE.Mesh;
    regenEdgeLower: THREE.Mesh;
    strands: THREE.Mesh[];
    strandZs: number[];
    stubUpper: THREE.Mesh[];
    stubLower: THREE.Mesh[];
  }
  const cheekTearRigs: CheekTearRig[] = [];
  const strandZs = [-0.66, -0.50, -0.34, -0.18, -0.03];
  for (const s of [-1, 1] as const) {
    // Intact front mouth-corner skin masks (keep normal mouth unmistakably SMALL; peel outward during tear!)
    const frontCornerUpper = makeBox(0.36, 0.095, 0.09, skinMat, 'skin', 0.4, 0.9, 'head');
    frontCornerUpper.position.set(s * 0.49, 0.505, -0.81);
    headGroup.add(frontCornerUpper);

    const frontCornerLower = makeBox(0.39, 0.105, 0.09, skinMat, 'skin', 0.41, 0.87, 'head');
    frontCornerLower.position.set(s * 0.47, -0.015, -0.86);
    jawPivot.add(frontCornerLower);

    // Flush upper & lower cheek skin panels (zero overlap at rest: upper y=0.51..0.74, lower world y=0.285..0.505)
    const flapUpper = makeTapered(0.1, 0.84, 0.09, 0.82, 0.23, skinMat, 'skin', 0.4, 0.9, 'head');
    flapUpper.position.set(s * 0.665, 0.625, -0.36);
    headGroup.add(flapUpper);

    const flapLower = makeTapered(0.09, 0.82, 0.1, 0.8, 0.22, skinShadowMat, 'skin', 0.41, 0.87, 'head');
    flapLower.position.set(s * 0.64, -0.065, -0.43);
    jawPivot.add(flapLower);

    // Single delicate hairline seam where the cheek splits open
    const seamLine = makeBox(0.024, 0.026, 0.78, cheekSeamMat, 'skin', 0.41, 0.89, 'head');
    seamLine.position.set(s * 0.71, 0.508, -0.36);
    seamLine.rotation.x = 0.04;
    headGroup.add(seamLine);

    // Dynamic torn flesh cavity, blood rims, glowing healing edges, & snapping/re-knitting tendon strands
    const tearGroup = new THREE.Group();
    tearGroup.visible = false;
    headGroup.add(tearGroup);

    const rawMuscleGeo = new THREE.BoxGeometry(0.09, 0.28, 0.72);
    geometries.push(rawMuscleGeo);
    const rawMuscle = new THREE.Mesh(rawMuscleGeo, cheekSplitMat);
    rawMuscle.position.set(s * 0.55, 0.44, -0.34);
    tearGroup.add(rawMuscle);

    const rimGeo = new THREE.BoxGeometry(0.085, 0.06, 0.76);
    geometries.push(rimGeo);
    const bloodRimUpper = new THREE.Mesh(rimGeo, stumpBloodMat);
    bloodRimUpper.position.set(s * 0.64, 0.52, -0.36);
    tearGroup.add(bloodRimUpper);

    const bloodRimLower = new THREE.Mesh(rimGeo, stumpBloodMat);
    bloodRimLower.position.set(s * 0.64, 0.42, -0.36);
    tearGroup.add(bloodRimLower);

    const regenGeo = new THREE.BoxGeometry(0.095, 0.038, 0.78);
    geometries.push(regenGeo);
    const regenEdgeUpper = new THREE.Mesh(regenGeo, regenSeamMat);
    regenEdgeUpper.position.set(s * 0.65, 0.515, -0.36);
    regenEdgeUpper.visible = false;
    tearGroup.add(regenEdgeUpper);

    const regenEdgeLower = new THREE.Mesh(regenGeo, regenSeamMat);
    regenEdgeLower.position.set(s * 0.65, 0.43, -0.36);
    regenEdgeLower.visible = false;
    tearGroup.add(regenEdgeLower);

    const strands: THREE.Mesh[] = [];
    const stubUpper: THREE.Mesh[] = [];
    const stubLower: THREE.Mesh[] = [];
    for (let st = 0; st < strandZs.length; st++) {
      const sGeo = new THREE.BoxGeometry(0.042, 1.0, 0.046);
      geometries.push(sGeo);
      const strand = new THREE.Mesh(sGeo, st % 2 === 0 ? muscleBrightMat : stumpBloodMat);
      tearGroup.add(strand);
      strands.push(strand);

      const stGeo = new THREE.BoxGeometry(0.042, 0.14, 0.046);
      geometries.push(stGeo);
      const su = new THREE.Mesh(stGeo, stumpBloodMat);
      su.visible = false;
      tearGroup.add(su);
      stubUpper.push(su);

      const sl = new THREE.Mesh(stGeo, muscleBrightMat);
      sl.visible = false;
      tearGroup.add(sl);
      stubLower.push(sl);
    }

    cheekTearRigs.push({
      side: s,
      frontCornerUpper,
      frontCornerLower,
      flapUpper,
      flapLower,
      seamLine,
      tearGroup,
      rawMuscle,
      bloodRimUpper,
      bloodRimLower,
      regenEdgeUpper,
      regenEdgeLower,
      strands,
      strandZs,
      stubUpper,
      stubLower,
    });
  }

  const mouthSocket = new THREE.Object3D();
  mouthSocket.position.set(0, 0.38, -1.04);
  headGroup.add(mouthSocket);

  // Sharp tapered nose bridge & dark under-shadow (cleanly above upperFaceBand y=0.69)
  const noseBridge = makeTapered(0.14, 0.16, 0.22, 0.26, 0.44, skinLightMat, 'skin', 0.4, 0.91, 'head');
  noseBridge.position.set(0, 0.94, -0.9);
  headGroup.add(noseBridge);
  const noseUnder = makeBox(0.2, 0.072, 0.18, socketDarkMat, 'skin', 0.4, 0.9, 'head');
  noseUnder.position.set(0, 0.72, -0.88);
  headGroup.add(noseUnder);

  // ── INTENSE ICY-BLUE EYES + STRIATED UNDER-EYE TEAR POUCHES (image_497e5388 & image_fa47d2bd!) ──
  const upperLids: THREE.Mesh[] = [];
  const lowerLids: THREE.Mesh[] = [];
  for (const s of [-1, 1] as const) {
    const socket = makeBox(0.58, 0.3, 0.1, socketDarkMat, 'skin', 0.4, 0.93, 'head');
    socket.position.set(s * 0.4, 1.15, -0.86);
    socket.rotation.z = s * 0.14;
    headGroup.add(socket);

    const underPouch = makeBox(0.54, 0.22, 0.11, underEyeMuscleMat, 'skin', 0.4, 0.92, 'head');
    underPouch.position.set(s * 0.4, 0.96, -0.865);
    underPouch.rotation.z = s * 0.15;
    headGroup.add(underPouch);

    const sclera = makeBox(0.44, 0.18, 0.08, scleraMat, 'skin', 0.4, 0.93, 'head');
    sclera.position.set(s * 0.4, 1.13, -0.905);
    sclera.rotation.z = s * 0.1;
    headGroup.add(sclera);

    const irisRing = makeBox(0.21, 0.17, 0.06, irisRingMat, 'skin', 0.4, 0.93, 'head');
    irisRing.position.set(s * 0.38, 1.13, -0.93);
    headGroup.add(irisRing);

    const iris = makeBox(0.15, 0.13, 0.06, icyIrisMat, 'skin', 0.4, 0.93, 'head');
    iris.position.set(s * 0.38, 1.13, -0.94);
    headGroup.add(iris);

    const pupil = makeBox(0.06, 0.06, 0.06, pupilMat, 'skin', 0.4, 0.93, 'head');
    pupil.position.set(s * 0.38, 1.13, -0.952);
    headGroup.add(pupil);

    const uLid = makeBox(0.52, 0.13, 0.1, socketDarkMat, 'skin', 0.4, 0.94, 'head');
    uLid.position.set(s * 0.4, 1.24, -0.925);
    uLid.rotation.z = s * 0.18;
    headGroup.add(uLid);
    upperLids.push(uLid);

    const lLid = makeBox(0.48, 0.08, 0.09, socketDarkMat, 'skin', 0.4, 0.92, 'head');
    lLid.position.set(s * 0.4, 1.01, -0.915);
    lLid.rotation.z = s * 0.12;
    headGroup.add(lLid);
    lowerLids.push(lLid);

    const brow = makeBox(0.58, 0.11, 0.12, blondeDarkMat, 'skin', 0.41, 0.95, 'head');
    brow.position.set(s * 0.38, 1.36, -0.93);
    brow.rotation.z = s * 0.26;
    headGroup.add(brow);
  }

  // ── FACETED BLONDE CHIN-LENGTH BOB HAIR (top-pivoted smooth curtains, zero gaps!) ──
  const addHangingLock = (
    parent: THREE.Object3D,
    px: number,
    py: number,
    pz: number,
    wTop: number,
    dTop: number,
    wBot: number,
    dBot: number,
    h: number,
    rx: number,
    rz: number,
    mat: THREE.Material
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    pivot.rotation.set(rx, 0, rz);
    const mesh = makeTapered(wTop, dTop, wBot, dBot, h, mat, 'skin', 0.435, 0.94, 'head');
    mesh.position.set(0, -h * 0.5, 0);
    pivot.add(mesh);
    parent.add(pivot);
    return pivot;
  };

  // Faceted tapered bob crown cap (matches rounded-top trapezoid silhouette in images 1 & 2!)
  const hairTop = makeTapered(1.48, 1.62, 1.98, 2.02, 0.44, blondeHairMat, 'skin', 0.42, 0.98, 'head');
  hairTop.position.set(0, 2.18, 0.02);
  headGroup.add(hairTop);

  const hairCrownHi = makeTapered(1.18, 1.32, 1.56, 1.68, 0.16, blondeLightMat, 'skin', 0.42, 0.99, 'head');
  hairCrownHi.position.set(0, 2.46, 0.04);
  headGroup.add(hairCrownHi);

  const hairFrontCap = makeTapered(1.66, 0.24, 1.88, 0.2, 0.22, blondeHairMat, 'skin', 0.43, 0.97, 'head');
  hairFrontCap.position.set(0, 2.02, -0.84);
  headGroup.add(hairFrontCap);

  // Cohesive layered back bob mane
  const hairBackGroup = new THREE.Group();
  hairBackGroup.position.set(0, 2.02, 0.88);
  headGroup.add(hairBackGroup);

  const hairBackSheet = makeTapered(1.94, 0.42, 1.72, 0.24, 1.88, blondeHairMat, 'skin', 0.43, 0.93, 'head');
  hairBackSheet.position.set(0, -0.92, 0.04);
  hairBackGroup.add(hairBackSheet);

  for (const bx of [-0.56, -0.18, 0.2, 0.56]) {
    addHangingLock(
      hairBackGroup, bx, -1.62, 0.02,
      0.52, 0.24, 0.28, 0.12, 0.68,
      0.06, -bx * 0.14, bx === -0.18 || bx === 0.56 ? blondeDarkMat : blondeLightMat
    );
  }

  // Smooth curving chin-length side bob curtains hugging face cleanly (image_497e5388 & image_fa47d2bd!)
  for (const s of [-1, 1] as const) {
    const sideShell = makeTapered(0.28, 1.72, 0.34, 1.88, 0.64, blondeHairMat, 'skin', 0.43, 0.95, 'head');
    sideShell.position.set(s * 0.88, 1.82, 0.04);
    headGroup.add(sideShell);

    // Front face-framing bob blade curving slightly inward past the jaw to chin!
    addHangingLock(
      headGroup, s * 0.88, 2.02, -0.58,
      0.34, 0.44, 0.18, 0.26, 2.02,
      0.04, -s * 0.08, blondeLightMat
    );

    // Outer thick bob curtain hugging side cleanly
    addHangingLock(
      headGroup, s * 0.98, 2.0, -0.1,
      0.32, 0.68, 0.18, 0.34, 1.98,
      0.02, -s * 0.05, blondeHairMat
    );

    // Rear cheek/neck curtain blending seamlessly into back bob
    addHangingLock(
      headGroup, s * 0.92, 1.98, 0.48,
      0.3, 0.58, 0.18, 0.32, 1.92,
      0.04, -s * 0.04, blondeDarkMat
    );
  }

  // Signature parted bangs + slender center blonde strand draping cleanly down over nose bridge!
  addHangingLock(headGroup, -0.74, 2.02, -0.84, 0.28, 0.18, 0.14, 0.1, 1.18, 0.05, -0.06, blondeHairMat);
  addHangingLock(headGroup, -0.44, 2.02, -0.88, 0.26, 0.16, 0.12, 0.1, 0.58, 0.06, 0.04, blondeLightMat);
  // Center lock sweeping softly forward (rx > 0) past nose bridge without hiding icy-blue eyes
  addHangingLock(headGroup, 0.02, 2.04, -0.94, 0.16, 0.14, 0.08, 0.07, 1.18, 0.08, 0.12, blondeLightMat);
  addHangingLock(headGroup, 0.44, 2.02, -0.88, 0.26, 0.16, 0.12, 0.1, 0.58, 0.06, -0.04, blondeLightMat);
  addHangingLock(headGroup, 0.74, 2.02, -0.84, 0.28, 0.18, 0.14, 0.1, 1.18, 0.05, 0.06, blondeDarkMat);

  // ── 4. SLENDER ATHLETIC TAPERED ARMS + ARTICULATED PALE-KNUCKLE FISTS (image_497e5388 & image_fa47d2bd!) ──
  const buildArm = (side: -1 | 1) => {
    const upperPart: TitanPartKey = side === -1 ? 'leftUpperArm' : 'rightUpperArm';
    const lowerPart: TitanPartKey = side === -1 ? 'leftLowerArm' : 'rightLowerArm';
    const handPart: TitanPartKey = side === -1 ? 'leftHand' : 'rightHand';

    const shoulder = new THREE.Group();
    shoulder.position.set(side * 2.48, 4.0, 0);
    upperBody.add(shoulder);

    const upperArmSocket = new THREE.Object3D();
    upperArmSocket.position.set(0, -1.25, 0);
    shoulder.add(upperArmSocket);

    shoulder.add(makeBox(0.76, 0.92, 0.76, boneMat, 'bone', 0.32, 0.78, upperPart));
    shoulder.add(makeBox(1.18, 1.18, 1.22, muscleMat, 'muscle', 0.34, 0.78, upperPart));
    // Flat-topped flared ivory deltoid cap
    const dCap = makeTapered(1.18, 1.24, 1.54, 1.52, 1.26, skinLightMat, 'skin', 0.36, 0.78, upperPart, 0, 0, -side * 0.1, 0);
    dCap.position.set(0, 0.1, 0);
    shoulder.add(dCap);

    const dSeam = makeBox(1.42, 0.1, 1.44, skinCreviceMat, 'skin', 0.37, 0.76, upperPart);
    dSeam.position.set(0, -0.54, 0);
    shoulder.add(dSeam);

    // Tapered slender crimson striated upper arm
    const uaBone = makeBox(0.44, 2.66, 0.44, boneMat, 'bone', 0.42, 0.7, upperPart);
    uaBone.position.set(0, -1.42, 0);
    shoulder.add(uaBone);
    const uaMuscle = makeBox(0.96, 2.58, 1.0, muscleMat, 'muscle', 0.45, 0.7, upperPart);
    uaMuscle.position.set(0, -1.42, 0);
    shoulder.add(uaMuscle);
    const uaSkin = makeTapered(1.18, 1.22, 0.94, 0.98, 2.62, muscleMat, 'skin', 0.48, 0.7, upperPart);
    uaSkin.position.set(0, -1.42, 0);
    shoulder.add(uaSkin);

    const uaStripe = makeTapered(0.2, 0.62, 0.14, 0.46, 2.02, skinMat, 'skin', 0.49, 0.7, upperPart);
    uaStripe.position.set(side * 0.56, -1.42, -0.02);
    shoulder.add(uaStripe);

    const elbowStump = makeStump(1.16, 0.28, 1.2);
    elbowStump.position.set(0, -2.72, 0);
    shoulder.add(elbowStump);

    const elbow = new THREE.Group();
    elbow.position.set(0, -2.74, 0);
    shoulder.add(elbow);

    const lowerArmSocket = new THREE.Object3D();
    lowerArmSocket.position.set(0, -1.22, 0);
    elbow.add(lowerArmSocket);

    elbow.add(makeBox(0.6, 0.56, 0.6, boneMat, 'bone', 0.5, 0.61, lowerPart));
    const elbowCap = makeTapered(0.76, 0.24, 0.64, 0.2, 0.58, skinLightMat, 'skin', 0.52, 0.6, lowerPart);
    elbowCap.position.set(0, 0, 0.48);
    elbow.add(elbowCap);

    const faBone = makeBox(0.4, 2.58, 0.4, boneMat, 'bone', 0.56, 0.57, lowerPart);
    faBone.position.set(0, -1.26, 0);
    elbow.add(faBone);
    const faMuscle = makeBox(0.92, 2.54, 0.94, muscleMat, 'muscle', 0.6, 0.57, lowerPart);
    faMuscle.position.set(0, -1.22, 0);
    elbow.add(faMuscle);
    // Reverse-taper slender elbow -> flared forearm wrist (image_fa47d2bd!)
    const faSkin = makeTapered(0.94, 0.98, 1.12, 1.14, 2.58, muscleMat, 'skin', 0.64, 0.57, lowerPart);
    faSkin.position.set(0, -1.22, 0);
    elbow.add(faSkin);
    const faStripe = makeTapered(0.16, 0.48, 0.22, 0.56, 2.02, skinMat, 'skin', 0.65, 0.57, lowerPart);
    faStripe.position.set(side * 0.52, -1.22, -0.06);
    elbow.add(faStripe);

    const wristStump = makeStump(1.0, 0.26, 1.02);
    wristStump.position.set(0, -2.48, 0);
    elbow.add(wristStump);

    // Distinct wrist tendon band cuff (image_fa47d2bd!) + articulated 4 curled pale-knuckle fingers + thumb
    const wristCuff = makeTapered(1.14, 1.16, 1.02, 1.06, 0.24, wristCuffMat, 'skin', 0.74, 0.49, handPart);
    wristCuff.position.set(0, -2.52, 0);
    elbow.add(wristCuff);
    const handBone = makeBox(0.58, 0.84, 0.7, boneMat, 'bone', 0.76, 0.47, handPart);
    handBone.position.set(0, -2.84, -0.04);
    elbow.add(handBone);
    const handMuscle = makeBox(0.88, 0.92, 0.96, muscleMat, 'muscle', 0.79, 0.47, handPart);
    handMuscle.position.set(0, -2.9, -0.04);
    elbow.add(handMuscle);

    const palmSkin = makeTapered(0.98, 1.04, 0.86, 0.96, 0.64, muscleMat, 'skin', 0.82, 0.47, handPart);
    palmSkin.position.set(0, -2.86, -0.04);
    elbow.add(palmSkin);

    // Pale dorsal metacarpal knuckle bar
    const knuckleBar = makeBox(0.24, 0.44, 0.96, knuckleWhiteMat, 'skin', 0.83, 0.47, handPart);
    knuckleBar.position.set(side * 0.44, -2.92, -0.04);
    elbow.add(knuckleBar);

    // 4 separated articulated curled boxing fingers (pale white-ivory knuckles!)
    for (let f = 0; f < 4; f++) {
      const fz = -0.38 + f * 0.245;
      const prox = makeBox(0.18, 0.34, 0.17, knuckleWhiteMat, 'skin', 0.84, 0.46, handPart);
      prox.position.set(side * 0.36, -3.22, fz);
      prox.rotation.z = side * -0.45;
      elbow.add(prox);
      const mid = makeBox(0.16, 0.28, 0.15, muscleBrightMat, 'skin', 0.84, 0.45, handPart);
      mid.position.set(side * 0.14, -3.32, fz);
      mid.rotation.z = side * -1.18;
      elbow.add(mid);
    }
    const thumb = makeBox(0.28, 0.44, 0.26, knuckleWhiteMat, 'skin', 0.84, 0.47, handPart);
    thumb.position.set(-side * 0.48, -2.88, -0.44);
    thumb.rotation.x = 0.28;
    elbow.add(thumb);

    const handSocket = new THREE.Object3D();
    handSocket.position.set(0, -3.14, -0.16);
    elbow.add(handSocket);

    // Diamond-plated hardening wrapping fist + wrist->forearm upward (Female T!)
    const handHardGroup = new THREE.Group();
    handHardGroup.position.set(0, -2.9, -0.04);
    handHardGroup.visible = false;
    const hPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 1.16, 1.28)), hardCrystalMat);
    const hKnuck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.72, 1.16)), hardCrystalBrightMat);
    hKnuck.position.set(side * 0.56, -0.06, 0);
    handHardGroup.add(hPlate, hKnuck);
    elbow.add(handHardGroup);

    const forearmHardGroup = new THREE.Group();
    forearmHardGroup.position.set(0, -2.48, 0);
    forearmHardGroup.visible = false;
    const faPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 2.58, 1.22)), hardCrystalMat);
    faPlate.position.set(0, 1.26, 0);
    const faFacet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 2.24, 0.72)), hardCrystalBrightMat);
    faFacet.position.set(side * 0.56, 1.24, -0.04);
    forearmHardGroup.add(faPlate, faFacet);
    elbow.add(forearmHardGroup);

    return {
      shoulder,
      elbow,
      upperArmSocket,
      lowerArmSocket,
      handSocket,
      elbowStump,
      wristStump,
      handHardGroup,
      forearmHardGroup,
    };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ── 5. LONG SHAPELY TAPERED ATHLETIC LEGS (crimson striated muscle + bold ivory thigh plates — image_cb2b9ff1!) ──
  const buildLeg = (side: -1 | 1) => {
    const upperPart: TitanPartKey = side === -1 ? 'leftUpperLeg' : 'rightUpperLeg';
    const lowerPart: TitanPartKey = side === -1 ? 'leftLowerLeg' : 'rightLowerLeg';
    const footPart: TitanPartKey = side === -1 ? 'leftFoot' : 'rightFoot';

    const hip = new THREE.Group();
    hip.position.set(side * 1.04, 7.1, 0);
    body.add(hip);

    const upperLegSocket = new THREE.Object3D();
    upperLegSocket.position.set(0, -1.65, 0);
    hip.add(upperLegSocket);

    const tBone = makeBox(0.56, 3.16, 0.56, boneMat, 'bone', 0.42, 0.36, upperPart);
    tBone.position.set(0, -1.65, 0);
    hip.add(tBone);
    const tMuscle = makeBox(1.36, 3.38, 1.44, muscleMat, 'muscle', 0.46, 0.36, upperPart);
    tMuscle.position.set(0, -1.65, 0);
    hip.add(tMuscle);
    const tSkin = makeTapered(1.66, 1.72, 1.32, 1.38, 3.46, muscleMat, 'skin', 0.5, 0.36, upperPart);
    tSkin.position.set(0, -1.65, 0);
    hip.add(tSkin);

    // Bold pale ivory outer thigh band + tapered front quad plate
    const thighOuter = makeTapered(0.36, 1.24, 0.24, 0.96, 3.12, skinLightMat, 'skin', 0.51, 0.36, upperPart);
    thighOuter.position.set(side * 0.72, -1.6, -0.04);
    hip.add(thighOuter);
    const thighFrontStripe = makeTapered(0.76, 0.28, 0.48, 0.22, 2.98, skinLightMat, 'skin', 0.51, 0.36, upperPart);
    thighFrontStripe.position.set(side * 0.22, -1.62, -0.78);
    hip.add(thighFrontStripe);
    const thighSeam = makeBox(0.1, 2.92, 0.3, skinCreviceMat, 'skin', 0.51, 0.36, upperPart);
    thighSeam.position.set(-side * 0.14, -1.64, -0.78);
    hip.add(thighSeam);

    const kneeStump = makeStump(1.42, 0.3, 1.48);
    kneeStump.position.set(0, -3.34, 0);
    hip.add(kneeStump);

    const knee = new THREE.Group();
    knee.position.set(0, -3.4, 0);
    hip.add(knee);

    const lowerLegSocket = new THREE.Object3D();
    lowerLegSocket.position.set(0, -1.52, 0);
    knee.add(lowerLegSocket);

    const cBone = makeBox(0.46, 3.06, 0.46, boneMat, 'bone', 0.64, 0.18, lowerPart);
    cBone.position.set(0, -1.52, 0);
    knee.add(cBone);
    const cMuscle = makeBox(1.1, 3.24, 1.18, muscleMat, 'muscle', 0.68, 0.18, lowerPart);
    cMuscle.position.set(0, -1.52, 0);
    knee.add(cMuscle);
    const cSkin = makeTapered(1.32, 1.38, 0.96, 1.04, 3.32, muscleMat, 'skin', 0.72, 0.18, lowerPart);
    cSkin.position.set(0, -1.52, 0);
    knee.add(cSkin);

    const kneeCap = makeTapered(0.92, 0.28, 0.76, 0.24, 0.72, skinLightMat, 'skin', 0.72, 0.27, lowerPart);
    kneeCap.position.set(0, -0.18, -0.68);
    knee.add(kneeCap);
    const shinStripe = makeTapered(0.42, 0.22, 0.28, 0.18, 2.74, skinLightMat, 'skin', 0.73, 0.17, lowerPart);
    shinStripe.position.set(0, -1.82, -0.62);
    knee.add(shinStripe);
    const calfOuterStripe = makeTapered(0.28, 0.82, 0.18, 0.56, 2.58, skinMat, 'skin', 0.73, 0.18, lowerPart);
    calfOuterStripe.position.set(side * 0.56, -1.66, 0.04);
    knee.add(calfOuterStripe);
    const ankleCuff = makeTapered(1.06, 1.12, 1.12, 1.18, 0.3, skinLightMat, 'skin', 0.78, 0.07, lowerPart);
    ankleCuff.position.set(0, -3.02, 0);
    knee.add(ankleCuff);

    const ankleStump = makeStump(1.16, 0.26, 1.24);
    ankleStump.position.set(0, -3.14, 0);
    knee.add(ankleStump);

    // Slender sloped wedge crimson foot with separated ivory toes
    const fBone = makeBox(0.86, 0.44, 1.72, boneMat, 'bone', 0.88, 0.03, footPart);
    fBone.position.set(0, -3.42, -0.34);
    knee.add(fBone);
    const fMuscle = makeBox(1.06, 0.56, 2.02, muscleMat, 'muscle', 0.92, 0.03, footPart);
    fMuscle.position.set(0, -3.42, -0.36);
    knee.add(fMuscle);
    const fSkin = makeTapered(1.08, 1.88, 1.22, 2.28, 0.62, muscleMat, 'skin', 0.96, 0.03, footPart, 0.18, 0);
    fSkin.position.set(0, -3.42, -0.36);
    knee.add(fSkin);
    for (let t = 0; t < 4; t++) {
      const toe = makeBox(0.22, 0.26, 0.38, skinLightMat, 'skin', 0.97, 0.02, footPart);
      toe.position.set(-0.4 + t * 0.265, -3.56, -1.42);
      knee.add(toe);
    }

    const footSocket = new THREE.Object3D();
    footSocket.position.set(0, -3.72, -0.4);
    knee.add(footSocket);

    // Diamond-plated hardening wrapping BOTH foot AND shin/lower leg upward (Female T special!)
    const footHardGroup = new THREE.Group();
    footHardGroup.position.set(0, -3.44, -0.38);
    footHardGroup.visible = false;
    const ftPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, 0.84, 2.54)), hardCrystalMat);
    const ftToe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.52, 0.58)), hardCrystalBrightMat);
    ftToe.position.set(0, -0.08, -1.08);
    footHardGroup.add(ftPlate, ftToe);
    knee.add(footHardGroup);

    const shinHardGroup = new THREE.Group();
    shinHardGroup.position.set(0, -3.1, 0);
    shinHardGroup.visible = false;
    const shPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 3.24, 1.5)), hardCrystalMat);
    shPlate.position.set(0, 1.6, 0);
    const shCrest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 2.98, 0.32)), hardCrystalBrightMat);
    shCrest.position.set(0, 1.54, -0.74);
    const shKnee = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.16, 0.86, 0.42)), hardCrystalBrightMat);
    shKnee.position.set(0, 2.92, -0.76);
    shinHardGroup.add(shPlate, shCrest, shKnee);
    knee.add(shinHardGroup);

    return {
      hip,
      knee,
      upperLegSocket,
      lowerLegSocket,
      footSocket,
      kneeStump,
      ankleStump,
      footHardGroup,
      shinHardGroup,
    };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const partSockets: Record<TitanPartKey, THREE.Object3D> = {
    head: headSocket,
    upperTorso: chestSocket,
    lowerTorso: lowerTorsoSocket,
    leftUpperArm: leftArm.upperArmSocket,
    leftLowerArm: leftArm.lowerArmSocket,
    leftHand: leftArm.handSocket,
    rightUpperArm: rightArm.upperArmSocket,
    rightLowerArm: rightArm.lowerArmSocket,
    rightHand: rightArm.handSocket,
    leftUpperLeg: leftLeg.upperLegSocket,
    leftLowerLeg: leftLeg.lowerLegSocket,
    leftFoot: leftLeg.footSocket,
    rightUpperLeg: rightLeg.upperLegSocket,
    rightLowerLeg: rightLeg.lowerLegSocket,
    rightFoot: rightLeg.footSocket,
  };

  let runCycle = 0;
  let lastStepHalf = 0;

  // Smoothed pose channels matching Attack Titan heavy realistic motion & death collapse
  let smPoseInit = false;
  let smBodyY = 0;
  let smBodyZ = 0;
  let smBodyRotX = 0;
  let smBodyRotY = 0;
  let smBodyRotZ = 0;
  let smTorsoX = 0;
  let smTorsoY = 0;
  let smTorsoZ = 0;
  let smLShX = 0;
  let smRShX = 0;
  let smLShZ = 0;
  let smRShZ = 0;
  let smLElbX = 0;
  let smRElbX = 0;
  let smLHipX = 0;
  let smRHipX = 0;
  let smLHipZ = 0;
  let smRHipZ = 0;
  let smLKneeX = 0;
  let smRKneeX = 0;
  let smHeadX = 0;
  let smHeadY = 0;
  let smHeadZ = 0;
  let smJawX = 0;
  let smJawTear = 0;
  let smJawHealing = 0;
  let smHairBackX = 0;
  let wasCrystalFrozen = false;

  // Reusable math scratch objects for quaternion Muay Thai roundhouse kick solver (zero per-frame allocs)
  const _mtInvBodyQ = new THREE.Quaternion();
  const _mtTargetQ = new THREE.Quaternion();
  const _mtRestQ = new THREE.Quaternion();
  const _mtMat = new THREE.Matrix4();
  const _mtThighW = new THREE.Vector3();
  const _mtBackW = new THREE.Vector3();
  const _mtThighL = new THREE.Vector3();
  const _mtBackL = new THREE.Vector3();
  const _mtX = new THREE.Vector3();
  const _mtY = new THREE.Vector3();
  const _mtZ = new THREE.Vector3();
  const _mtEul = new THREE.Euler(0, 0, 0, 'XYZ');
  const setLimbDirQuat = (
    hipObj: THREE.Object3D,
    invBodyQ: THREE.Quaternion,
    worldDir: THREE.Vector3,
    worldBackDir: THREE.Vector3,
    blend: number,
    restX: number,
    restZ: number
  ) => {
    _mtThighL.copy(worldDir).applyQuaternion(invBodyQ).normalize();
    _mtBackL.copy(worldBackDir).applyQuaternion(invBodyQ);
    _mtY.copy(_mtThighL).negate().normalize(); // local -Y points down the leg
    _mtZ.copy(_mtBackL).addScaledVector(_mtY, -_mtBackL.dot(_mtY));
    if (_mtZ.lengthSq() < 1e-5) {
      _mtZ.set(0, 0, 1).addScaledVector(_mtY, -_mtY.z);
      if (_mtZ.lengthSq() < 1e-5) _mtZ.set(1, 0, 0);
    }
    _mtZ.normalize();
    _mtX.crossVectors(_mtY, _mtZ).normalize();
    _mtMat.makeBasis(_mtX, _mtY, _mtZ);
    _mtTargetQ.setFromRotationMatrix(_mtMat);
    if (blend >= 0.999) {
      hipObj.quaternion.copy(_mtTargetQ);
    } else {
      _mtEul.set(restX, 0, restZ, 'XYZ');
      _mtRestQ.setFromEuler(_mtEul);
      hipObj.quaternion.copy(_mtRestQ).slerp(_mtTargetQ, THREE.MathUtils.clamp(blend, 0, 1));
    }
  };

  const isPartVisible = (part: TitanPartKey, states?: Partial<Record<TitanPartKey, PartState>>) => {
    if (!states) return true;
    const st = states[part];
    return st !== 'severed' && st !== 'bandaged';
  };

  const updatePose = (p: TitanPoseParams): { footstepSide: 'left' | 'right' | null } => {
    const dt = p.dt;
    let footstepSide: 'left' | 'right' | null = null;

    const fp = THREE.MathUtils.clamp(p.formationProgress, 0, 1);
    const decomp = THREE.MathUtils.clamp(p.decomposeProgress, 0, 1);
    const bDecay = THREE.MathUtils.clamp(p.boneDecayProgress, 0, 1);
    const states = p.titanPartStates;
    const regens = p.titanRegenProgress;

    const hasUpperL = isPartVisible('leftUpperArm', states);
    const hasLowerL = hasUpperL && isPartVisible('leftLowerArm', states);
    const hasHandL = hasLowerL && isPartVisible('leftHand', states);
    const hasUpperR = isPartVisible('rightUpperArm', states);
    const hasLowerR = hasUpperR && isPartVisible('rightLowerArm', states);
    const hasHandR = hasLowerR && isPartVisible('rightHand', states);
    const hasLowerTorso = !p.exploded && isPartVisible('lowerTorso', states);
    const hasUpperLegL = hasLowerTorso && isPartVisible('leftUpperLeg', states);
    const hasLowerLegL = hasUpperLegL && isPartVisible('leftLowerLeg', states);
    const hasFootL = hasLowerLegL && isPartVisible('leftFoot', states);
    const hasUpperLegR = hasLowerTorso && isPartVisible('rightUpperLeg', states);
    const hasLowerLegR = hasUpperLegR && isPartVisible('rightLowerLeg', states);
    const hasFootR = hasLowerLegR && isPartVisible('rightFoot', states);

    // Update bloody stumps cleanly when parts are severed
    waistSeverStump.visible = !hasLowerTorso;
    waistSpineStump.visible = !hasLowerTorso;
    leftShoulderStump.visible = !hasUpperL && decomp < 0.8;
    rightShoulderStump.visible = !hasUpperR && decomp < 0.8;
    leftArm.elbowStump.visible = hasUpperL && !hasLowerL && decomp < 0.8;
    rightArm.elbowStump.visible = hasUpperR && !hasLowerR && decomp < 0.8;
    leftArm.wristStump.visible = hasLowerL && !hasHandL && decomp < 0.8;
    rightArm.wristStump.visible = hasLowerR && !hasHandR && decomp < 0.8;
    leftHipStump.visible = hasLowerTorso && !hasUpperLegL && decomp < 0.8;
    rightHipStump.visible = hasLowerTorso && !hasUpperLegR && decomp < 0.8;
    leftLeg.kneeStump.visible = hasUpperLegL && !hasLowerLegL && decomp < 0.8;
    rightLeg.kneeStump.visible = hasUpperLegR && !hasLowerLegR && decomp < 0.8;
    leftLeg.ankleStump.visible = hasLowerLegL && !hasFootL && decomp < 0.8;
    rightLeg.ankleStump.visible = hasLowerLegR && !hasFootR && decomp < 0.8;

    // Pre-compute cascaded bone detachment during Stage 2 skeleton collapse so NO lower bone ever floats!
    const bonePartDetached: Partial<Record<TitanPartKey, boolean>> = {};
    if (bDecay > 0.001) {
      for (let i = 0; i < layers.length; i++) {
        const e = layers[i];
        if (e.layer !== 'bone') continue;
        const st = states?.[e.part];
        if (st === 'severed' || st === 'bandaged') continue;
        const seed01 = Math.sin(e.fallSeed * 3.17) * 0.5 + 0.5;
        const natAt = (1 - e.heightNorm) * 0.28 + seed01 * 0.14;
        if (e.detached || bDecay >= natAt) {
          bonePartDetached[e.part] = true;
        }
      }
      if (bonePartDetached.upperTorso) {
        bonePartDetached.head = true;
        bonePartDetached.leftUpperArm = true;
        bonePartDetached.rightUpperArm = true;
      }
      if (bonePartDetached.lowerTorso) {
        bonePartDetached.leftUpperLeg = true;
        bonePartDetached.rightUpperLeg = true;
      }
      if (bonePartDetached.leftUpperArm) bonePartDetached.leftLowerArm = true;
      if (bonePartDetached.leftLowerArm) bonePartDetached.leftHand = true;
      if (bonePartDetached.rightUpperArm) bonePartDetached.rightLowerArm = true;
      if (bonePartDetached.rightLowerArm) bonePartDetached.rightHand = true;
      if (bonePartDetached.leftUpperLeg) bonePartDetached.leftLowerLeg = true;
      if (bonePartDetached.leftLowerLeg) bonePartDetached.leftFoot = true;
      if (bonePartDetached.rightUpperLeg) bonePartDetached.rightLowerLeg = true;
      if (bonePartDetached.rightLowerLeg) bonePartDetached.rightFoot = true;
    }

    const dtPhys = Math.min(0.05, Math.max(0.001, dt));
    // Layer reveal (bone -> muscle -> skin on lightning formation, top-down skin->muscle->bone collapse on death!)
    for (let i = 0; i < layers.length; i++) {
      const it = layers[i];
      if (!it.baseCaptured) {
        it.baseCaptured = true;
        it.basePos.copy(it.obj.position);
        it.baseRot.copy(it.obj.rotation);
      }
      if (it.part === 'head' && p.hideHead) {
        it.obj.visible = false;
        continue;
      }
      if (p.exploded && it.part !== 'head' && it.part !== 'upperTorso' && !it.part.includes('Arm') && !it.part.includes('Hand')) {
        it.obj.visible = false;
        continue;
      }
      const isParentGoneOrUnformed = (pk: TitanPartKey): boolean => {
        const pst = states?.[pk];
        if (pst === 'severed' || pst === 'bandaged') return true;
        if (pst === 'regenerating') return (regens?.[pk] ?? 0) < 0.44;
        return false;
      };
      const pt = it.part;
      const parentBlocked =
        (pt === 'leftLowerArm' && isParentGoneOrUnformed('leftUpperArm')) ||
        (pt === 'leftHand' && (isParentGoneOrUnformed('leftUpperArm') || isParentGoneOrUnformed('leftLowerArm'))) ||
        (pt === 'rightLowerArm' && isParentGoneOrUnformed('rightUpperArm')) ||
        (pt === 'rightHand' && (isParentGoneOrUnformed('rightUpperArm') || isParentGoneOrUnformed('rightLowerArm'))) ||
        ((pt === 'leftUpperLeg' || pt === 'rightUpperLeg') && isParentGoneOrUnformed('lowerTorso')) ||
        (pt === 'leftLowerLeg' && (isParentGoneOrUnformed('lowerTorso') || isParentGoneOrUnformed('leftUpperLeg'))) ||
        (pt === 'leftFoot' &&
          (isParentGoneOrUnformed('lowerTorso') ||
            isParentGoneOrUnformed('leftUpperLeg') ||
            isParentGoneOrUnformed('leftLowerLeg'))) ||
        (pt === 'rightLowerLeg' && (isParentGoneOrUnformed('lowerTorso') || isParentGoneOrUnformed('rightUpperLeg'))) ||
        (pt === 'rightFoot' &&
          (isParentGoneOrUnformed('lowerTorso') ||
            isParentGoneOrUnformed('rightUpperLeg') ||
            isParentGoneOrUnformed('rightLowerLeg')));

      // Check active part regeneration (if regenerating 0..1 -> bone shoots out from stump -> muscle wraps -> skin covers!)
      const pState = states?.[pt];
      let partVis = !parentBlocked;
      let regenScale = 1;
      let regenLen = 1;
      let regenRad = 1;
      let isRegenLimb = false;
      if (parentBlocked || pState === 'severed' || pState === 'bandaged') {
        partVis = false;
      } else if (pState === 'regenerating') {
        const rp = THREE.MathUtils.clamp(regens?.[pt] ?? 0, 0, 1);
        isRegenLimb = true;
        if (it.layer === 'bone') {
          regenLen = easeOutCubic(smoothRange(rp, 0.0, 0.42));
          regenRad = regenLen <= 0.02 ? 0 : Math.max(0.45, Math.min(1, regenLen * 1.3));
        } else if (it.layer === 'muscle') {
          regenLen = easeOutCubic(smoothRange(rp, 0.28, 0.72));
          regenRad = regenLen <= 0.02 ? 0 : THREE.MathUtils.lerp(0.42, 1, regenLen);
        } else {
          regenLen = easeOutCubic(smoothRange(rp, 0.58, 1.0));
          regenRad = regenLen <= 0.02 ? 0 : THREE.MathUtils.lerp(0.55, 1, regenLen);
        }
        partVis = regenLen > 0.02;
        regenScale = regenLen;
      }

      // Formation animation
      let formVis = true;
      let formScale = 1;
      if (fp < 0.999) {
        const delay = it.layer === 'bone' ? 0 : it.layer === 'muscle' ? 0.24 : 0.44;
        const start = delay + it.distFromChest * 0.34;
        const t = smoothRange(fp, start, start + 0.22);
        formVis = t > 0.01;
        formScale = easeOutCubic(t);
      }

      // Stage 1: skin melts -> muscle melts -> pure white skeleton left kneeling!
      let s = formScale * regenScale;
      let partVisible = partVis && formVis;
      if (partVisible && decomp > 0.001) {
        const heightLag = (1 - it.heightNorm) * 0.38;
        if (it.layer === 'skin') {
          const melt = smoothRange(decomp, heightLag, heightLag + 0.32);
          s *= 1 - melt;
        } else if (it.layer === 'muscle') {
          const melt = smoothRange(decomp, heightLag + 0.22, heightLag + 0.54);
          s *= 1 - melt;
        }
      }
      // Stage 2: bare skeleton bones detach, tumble under gravity & bounce on the floor like Armored Titan!
      if (partVisible && bDecay > 0.001 && it.layer === 'bone') {
        const seed01 = Math.sin(it.fallSeed * 3.17) * 0.5 + 0.5;
        const detachAt = (1 - it.heightNorm) * 0.28 + seed01 * 0.14;
        if (bDecay >= detachAt || bonePartDetached[pt]) {
          if (!it.detached) {
            root.updateMatrixWorld(true);
            it.detached = true;
            it.settled = false;
            it.detachTime = bDecay;
            it.obj.getWorldPosition(it.physPos);
            it.obj.getWorldQuaternion(it.physQuat);
            it.physVel.set(
              Math.sin(it.fallSeed * 2.31) * (2.6 + seed01 * 3.6),
              0.4 + seed01 * 2.2,
              Math.cos(it.fallSeed * 1.97) * (2.6 + seed01 * 3.6)
            );
            it.physRotVel.set(
              Math.sin(it.fallSeed * 1.7) * 3.6,
              Math.cos(it.fallSeed * 2.9) * 3.0,
              Math.sin(it.fallSeed * 3.4) * 3.6
            );
          }
          if (!it.settled) {
            it.physVel.y -= 38.0 * dtPhys;
            it.physPos.addScaledVector(it.physVel, dtPhys);
            const rLen = it.physRotVel.length();
            if (rLen > 0.001) {
              _fRotAxis.copy(it.physRotVel).multiplyScalar(1 / rLen);
              _fDeltaQ.setFromAxisAngle(_fRotAxis, rLen * dtPhys);
              it.physQuat.premultiply(_fDeltaQ).normalize();
            }
            const floorY = 0.72;
            if (it.physPos.y <= floorY) {
              it.physPos.y = floorY;
              if (Math.abs(it.physVel.y) > 4.2) {
                it.physVel.y *= -0.26;
                it.physVel.x *= 0.52;
                it.physVel.z *= 0.52;
                it.physRotVel.multiplyScalar(0.45);
              } else {
                it.physVel.set(0, 0, 0);
                it.physRotVel.set(0, 0, 0);
                it.settled = true;
              }
            }
          }
          const par = it.obj.parent;
          if (par) {
            _fWPos.copy(it.physPos);
            par.worldToLocal(_fWPos);
            it.obj.position.copy(_fWPos);
            par.getWorldQuaternion(_fParentQ);
            _fWQuat.copy(_fParentQ).invert().multiply(it.physQuat);
            it.obj.quaternion.copy(_fWQuat);
          }
          const dStart = it.detachTime >= 0 ? it.detachTime : detachAt;
          const decay = smoothRange(bDecay, dStart + 0.16, Math.min(1, dStart + 0.62));
          s *= 1 - decay;
        }
      } else if (it.detached) {
        it.detached = false;
        it.settled = false;
        it.detachTime = -1;
        it.obj.position.copy(it.basePos);
        it.obj.rotation.copy(it.baseRot);
      }

      if (!partVisible || s <= 0.02) {
        it.obj.visible = false;
      } else {
        it.obj.visible = true;
        if (isRegenLimb && !it.detached) {
          // Grow strictly OUTWARD from the proximal joint/stump end (NEVER floating from the middle!)
          const isFoot = pt === 'leftFoot' || pt === 'rightFoot';
          const isHand = pt === 'leftHand' || pt === 'rightHand';
          const isUpperArm = pt === 'leftUpperArm' || pt === 'rightUpperArm';
          const isLowerArm = pt === 'leftLowerArm' || pt === 'rightLowerArm';
          const isUpperLeg = pt === 'leftUpperLeg' || pt === 'rightUpperLeg';
          const isLowerLeg = pt === 'leftLowerLeg' || pt === 'rightLowerLeg';
          const isLowerTorso = pt === 'lowerTorso';
          const isHead = pt === 'head';
          if (isUpperArm || isLowerArm || isUpperLeg || isLowerLeg || isHand || isLowerTorso || isHead) {
            const anchorY = isHand ? -2.48 : isLowerTorso ? 0.56 : 0;
            it.obj.position.set(
              it.basePos.x,
              anchorY + (it.basePos.y - anchorY) * regenLen,
              it.basePos.z
            );
            it.obj.scale.set(
              it.baseScale.x * regenRad,
              it.baseScale.y * regenLen,
              it.baseScale.z * regenRad
            );
          } else if (isFoot) {
            const anchorY = -3.14;
            const anchorZ = 0.25;
            it.obj.position.set(
              it.basePos.x,
              anchorY + (it.basePos.y - anchorY) * regenLen,
              anchorZ + (it.basePos.z - anchorZ) * regenLen
            );
            it.obj.scale.set(
              it.baseScale.x * regenRad,
              it.baseScale.y * regenRad,
              it.baseScale.z * regenLen
            );
          } else {
            it.obj.position.copy(it.basePos);
            it.obj.scale.set(it.baseScale.x * s, it.baseScale.y * s, it.baseScale.z * s);
          }
        } else {
          if (!it.detached) {
            it.obj.position.copy(it.basePos);
          }
          if (s < 0.999) {
            it.obj.scale.set(it.baseScale.x * s, it.baseScale.y * s, it.baseScale.z * s);
          } else {
            it.obj.scale.copy(it.baseScale);
          }
        }
      }
    }

    // Dynamic bone ash darkening during final skeleton collapse
    if (bDecay > 0.01) {
      boneMat.color.setRGB(
        THREE.MathUtils.lerp(0.92, 0.40, bDecay),
        THREE.MathUtils.lerp(0.89, 0.37, bDecay),
        THREE.MathUtils.lerp(0.83, 0.33, bDecay)
      );
    } else {
      boneMat.color.setRGB(0.92, 0.89, 0.83);
    }

    // Nape slit opening when peeking/exiting
    const napeOpen = THREE.MathUtils.clamp(p.napeCutAmount, 0, 1);
    napeSlitGroup.visible = napeOpen > 0.02 && decomp < 0.6;
    slitLeftDoor.position.x = -0.22 - napeOpen * 0.34;
    slitRightDoor.position.x = 0.22 + napeOpen * 0.34;

    // Inside cockpit cocoon mode
    insideCocoon.visible = Boolean(p.insideView);
    cocoonRimLight.intensity = p.insideView ? 5.2 : 0;
    cocoonFaceKey.intensity = p.insideView ? 2.6 : 0;

    const breathe = Math.sin(p.time * 2.1);
    const kneel = THREE.MathUtils.clamp(p.kneelAmount, 0, 1);
    const roar = THREE.MathUtils.clamp(p.roarAmount, 0, 1);
    const buckle = THREE.MathUtils.clamp(p.legBuckle ?? 0, 0, 1);
    const trip = THREE.MathUtils.clamp(p.tripping ?? 0, 0, 1);
    const exploded = Boolean(p.exploded);
    const crawling = Boolean(p.crawling) && !exploded;
    const limping = Boolean(p.limping) && !crawling && !exploded;
    const limpSide = p.limpSide ?? 0;
    const freeFall = Boolean(p.freeFall) && !exploded;
    const freeFallDive = THREE.MathUtils.clamp(p.freeFallDive ?? 0, 0, 1);
    const airborne = Boolean(p.airborne) && !exploded;

    // Eyes shut cleanly over the lowered eyes during kneel/death collapse (unless peeking!)
    const eyesShut =
      p.eyesClosedOverride || (!p.eyesOpenOverride && (kneel > 0.5 || decomp > 0.05))
        ? 1
        : 0;
    for (let i = 0; i < upperLids.length; i++) {
      upperLids[i].scale.y = 1 + eyesShut * 1.3;
      upperLids[i].position.y = 1.24 - eyesShut * 0.08;
      lowerLids[i].position.y = 1.01 + eyesShut * 0.06;
    }

    // Kneel & bow forward while skin/muscle dissolve; bones physically detach & collapse separately in bDecay!
    const standHold = Boolean(p.standHold);
    const slump = standHold ? 0 : decomp > 0 ? smoothRange(decomp, 0.1, 0.85) : 0;
    const fall = 0;

    const applyHardeningAndCrystalFX = () => {
      const hProg = THREE.MathUtils.clamp(p.hardeningProgress ?? (p.hardened ? 1 : 0), 0, 1);
      const showHard = hProg > 0.01 && !p.insideView && decomp < 0.45;
      const limbGrow = easeOutCubic(smoothRange(hProg, 0.05, 0.46));
      const upperGrow = easeOutCubic(smoothRange(hProg, 0.34, 0.84));
      const napeGrow = easeOutCubic(smoothRange(hProg, 0.56, 1.0));

      leftArm.handHardGroup.visible = showHard && limbGrow > 0.02 && hasHandL;
      if (leftArm.handHardGroup.visible) leftArm.handHardGroup.scale.set(THREE.MathUtils.lerp(0.65, 1, limbGrow), THREE.MathUtils.lerp(0.15, 1, limbGrow), THREE.MathUtils.lerp(0.65, 1, limbGrow));
      leftArm.forearmHardGroup.visible = showHard && upperGrow > 0.02 && hasLowerL;
      if (leftArm.forearmHardGroup.visible) leftArm.forearmHardGroup.scale.set(THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)), Math.max(0.02, upperGrow), THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)));

      rightArm.handHardGroup.visible = showHard && limbGrow > 0.02 && hasHandR;
      if (rightArm.handHardGroup.visible) rightArm.handHardGroup.scale.set(THREE.MathUtils.lerp(0.65, 1, limbGrow), THREE.MathUtils.lerp(0.15, 1, limbGrow), THREE.MathUtils.lerp(0.65, 1, limbGrow));
      rightArm.forearmHardGroup.visible = showHard && upperGrow > 0.02 && hasLowerR;
      if (rightArm.forearmHardGroup.visible) rightArm.forearmHardGroup.scale.set(THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)), Math.max(0.02, upperGrow), THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)));

      leftLeg.footHardGroup.visible = showHard && limbGrow > 0.02 && hasFootL;
      if (leftLeg.footHardGroup.visible) leftLeg.footHardGroup.scale.set(THREE.MathUtils.lerp(0.65, 1, limbGrow), THREE.MathUtils.lerp(0.18, 1, limbGrow), THREE.MathUtils.lerp(0.65, 1, limbGrow));
      leftLeg.shinHardGroup.visible = showHard && upperGrow > 0.02 && hasLowerLegL;
      if (leftLeg.shinHardGroup.visible) leftLeg.shinHardGroup.scale.set(THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)), Math.max(0.02, upperGrow), THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)));

      rightLeg.footHardGroup.visible = showHard && limbGrow > 0.02 && hasFootR;
      if (rightLeg.footHardGroup.visible) rightLeg.footHardGroup.scale.set(THREE.MathUtils.lerp(0.65, 1, limbGrow), THREE.MathUtils.lerp(0.18, 1, limbGrow), THREE.MathUtils.lerp(0.65, 1, limbGrow));
      rightLeg.shinHardGroup.visible = showHard && upperGrow > 0.02 && hasLowerLegR;
      if (rightLeg.shinHardGroup.visible) rightLeg.shinHardGroup.scale.set(THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)), Math.max(0.02, upperGrow), THREE.MathUtils.lerp(0.84, 1, Math.min(1, upperGrow * 1.4)));

      napeHardGroup.visible = showHard && napeGrow > 0.02;
      if (napeHardGroup.visible) {
        napeHardGroup.scale.set(THREE.MathUtils.lerp(0.42, 1, napeGrow), THREE.MathUtils.lerp(0.12, 1, napeGrow), THREE.MathUtils.lerp(0.5, 1, napeGrow));
      }

      // Full-Body Crystal Freeze Statue (Z): exact Attack Titan smooth outward diamond wave, pulse & crack collapse!
      const cFreeze = THREE.MathUtils.clamp(p.crystalFreeze ?? 0, 0, 1);
      const cCrack = THREE.MathUtils.clamp(p.crystalCrack ?? 0, 0, 1);
      chestCrystalBurst.visible = cFreeze > 0.01 && cFreeze < 0.78 && cCrack < 0.1;
      if (chestCrystalBurst.visible) {
        const pulse = Math.sin(Math.min(1, cFreeze / 0.65) * Math.PI);
        const bScale = 0.25 + pulse * 1.45;
        chestCrystalBurst.scale.set(bScale * 1.05, bScale, 0.35 + pulse * 0.6);
        chestCrystalBurst.rotation.z = p.time * 0.9;
      }
      crackLinesGroup.visible = cCrack > 0.02;
      if (crackLinesGroup.visible) {
        const crScale = THREE.MathUtils.lerp(0.55, 1.18, Math.min(1, cCrack * 1.8));
        crackLinesGroup.scale.set(crScale, crScale, 1 + cCrack * 0.12);
      }
      if (cFreeze > 0.005) {
        wasCrystalFrozen = true;
        const frontWidth = cFreeze < 0.985 ? 0.085 : 0;
        for (let i = 0; i < layers.length; i++) {
          const item = layers[i];
          const m = item.obj as THREE.Mesh;
          if (!m.isMesh || !item.origMat) continue;
          if (item.distFromChest <= cFreeze) {
            if (frontWidth > 0 && cFreeze - item.distFromChest < frontWidth) {
              m.material = diamondWaveFrontMat;
            } else {
              m.material =
                item.layer === 'bone' ? diamondBoneMat : item.layer === 'muscle' ? diamondMuscleMat : diamondSkinMat;
            }
          } else {
            m.material = item.origMat;
          }
        }
        diamondSkinMat.emissiveIntensity = 0.22 + (cFreeze < 0.99 ? 0.18 : 0.04) - cCrack * 0.14;
        diamondMuscleMat.emissiveIntensity = 0.28 + (cFreeze < 0.99 ? 0.18 : 0.05) - cCrack * 0.14;
        if (cCrack > 0.02) {
          const shakeAmp = cCrack < 0.3 ? cCrack * 0.72 : 0.24 * (1 - cCrack * 0.35);
          body.position.x = Math.sin(p.time * 54) * shakeAmp;
          body.position.z = Math.cos(p.time * 41) * shakeAmp * 0.65;
          if (cCrack > 0.28) {
            const dropT = (cCrack - 0.28) / 0.72;
            body.position.y -= dropT * dropT * 5.2 * SCALE;
          }
        }
        if (cCrack > 0.24) {
          const dropFrac = (cCrack - 0.24) / 0.76;
          for (let i = 0; i < layers.length; i++) {
            const item = layers[i];
            const jitter = ((i * 37) % 11) * 0.015;
            if (item.heightNorm + jitter > 1.08 - dropFrac * 1.24) item.obj.visible = false;
          }
        }
      } else if (wasCrystalFrozen) {
        wasCrystalFrozen = false;
        body.position.x = 0;
        body.position.z = 0;
        for (let i = 0; i < layers.length; i++) {
          const item = layers[i];
          const m = item.obj as THREE.Mesh;
          if (m.isMesh && item.origMat) m.material = item.origMat;
        }
      }
    };

    if (exploded) {
      // Catastrophic slam: matches Attack Titan forward prone collapse (-Z forward!)
      const flatY = THREE.MathUtils.lerp(-7.15, -7.32, fall);
      body.position.set(0, flatY * SCALE, 0);
      body.rotation.set(THREE.MathUtils.lerp(-1.32, -1.52, fall), 0, 0.08);
      pelvis.rotation.set(0, 0, 0);
      upperBody.rotation.set(THREE.MathUtils.lerp(-0.14, 0.0, fall), 0, 0);
      headGroup.rotation.set(THREE.MathUtils.lerp(-0.22, 0.06, fall), 0.38, 0);
      jawPivot.rotation.set(-0.14, 0, 0);
      leftArm.shoulder.rotation.set(0.32, 0, -0.78);
      rightArm.shoulder.rotation.set(0.24, 0, 0.85);
      leftArm.elbow.rotation.set(0.35, 0, 0);
      rightArm.elbow.rotation.set(0.28, 0, 0);
      hairBackGroup.rotation.set(-0.05, 0, 0);
      applyHardeningAndCrystalFX();
      return { footstepSide: null };
    }

    const moving = p.grounded && p.speed > 1.2 && kneel < 0.1 && trip < 0.1 && buckle < 0.1 && !exploded;
    const sprintBlend = moving ? THREE.MathUtils.clamp((p.speed - 20) / 14, 0, 1) : 0;
    if (moving) {
      const rate = crawling
        ? THREE.MathUtils.clamp(p.speed * 0.36, 1.8, 5.2)
        : limping
          ? THREE.MathUtils.clamp(p.speed * 0.28, 2.2, 4.6)
          : THREE.MathUtils.clamp(p.speed * 0.24, 2.0, 8.0);
      runCycle += dt * rate;
      if (!crawling) {
        const cosP = Math.cos(runCycle);
        if (lastStepHalf !== 0) {
          if (cosP < 0 && lastStepHalf >= 0) footstepSide = 'left';
          else if (cosP >= 0 && lastStepHalf < 0) footstepSide = 'right';
        }
        lastStepHalf = cosP >= 0 ? 1 : -1;
      } else {
        lastStepHalf = 0;
      }
    } else {
      lastStepHalf = 0;
    }

    // Progressive limb-loss crawl posture applied before damping below so dropping down & standing up are silky smooth!
    let crawlTargets: ReturnType<typeof computeCrawlTargets> | null = null;
    if (crawling) {
      const armLState: CrawlArmState = p.crawlArmStateL ?? (!hasUpperL ? 'none' : hasLowerL ? 'full' : 'stump');
      const armRState: CrawlArmState = p.crawlArmStateR ?? (!hasUpperR ? 'none' : hasLowerR ? 'full' : 'stump');
      const heightStage: CrawlHeightStage = p.crawlHeightStage ?? (!hasLowerTorso ? 'chest' : (hasUpperLegL || hasUpperLegR) ? 'knees' : 'belly');
      crawlTargets = computeCrawlTargets({
        heightStage,
        armL: armLState,
        armR: armRState,
        moving,
        phase: runCycle,
        time: p.time,
        breathe,
        rigType: 'female',
        crawlMode: p.crawlMode,
      });
    }

    const walkAmp = moving ? THREE.MathUtils.clamp(p.speed / 15, 0.3, 1.0) : 0;
    const sw = Math.sin(runCycle) * walkAmp;

    const limpDrop = limping ? Math.max(0, Math.sin(runCycle + (limpSide < 0 ? Math.PI : 0))) * 0.65 * walkAmp : 0;
    const walkBob = moving
      ? Math.abs(Math.sin(runCycle)) * (0.36 + sprintBlend * 0.2) * walkAmp - limpDrop
      : breathe * 0.07;

    const kPhaseA = smoothRange(kneel, 0.0, 0.48);
    const kPhaseB = smoothRange(kneel, 0.45, 1.0);
    let baseBodyY = walkBob;
    if (kneel > 0.001) {
      // Drop smoothly straight onto both knees (shins flat behind, knees flush on y=0 — NO belly-flop jump!)
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, -3.38, easeOutCubic(kPhaseA));
    }
    if (buckle > 0) baseBodyY = THREE.MathUtils.lerp(baseBodyY, -2.6, easeOutCubic(buckle));
    if (trip > 0) baseBodyY = THREE.MathUtils.lerp(baseBodyY, 0.95, easeOutCubic(trip));
    const targetBodyY = THREE.MathUtils.lerp(baseBodyY, 0.34, fall) * SCALE;

    // -Z forward: negative body.rotation.x pitches FORWARD onto chest/stomach!
    const tripRotX = -trip * 1.48;
    const fallRotX = -fall * 1.52;
    const diveRotX = freeFall ? -freeFallDive * 0.42 : 0;
    // Stay upright at pelvis on knees (leaning back happens naturally at upper torso + slumped neck!)
    const kneelRotX = kneel > 0.001 ? 0.04 * kPhaseB : 0;
    const targetBodyRotX = fall > 0 ? fallRotX : trip > 0 ? tripRotX : kneel > 0.001 ? kneelRotX : diveRotX;
    const targetBodyRotZ =
      fall * 0.05 +
      (limping ? Math.sin(runCycle) * 0.16 * walkAmp + limpSide * 0.08 * walkAmp : 0);

    // Legs: +X swings leg FORWARD, -X bends knee BACKWARD (matches titan.ts!)
    const stride = 0.62 + sprintBlend * 0.22;
    const kneeFlex = (0.64 + sprintBlend * 0.42) * walkAmp;
    let lHipX = moving ? sw * stride : 0.03;
    let rHipX = moving ? -sw * stride : -0.03;
    let lKneeX = moving ? -Math.max(0, Math.cos(runCycle)) * kneeFlex : -0.06;
    let rKneeX = moving ? -Math.max(0, -Math.cos(runCycle)) * kneeFlex : -0.06;

    if (airborne && !freeFall) {
      const rise = THREE.MathUtils.clamp(p.verticalVel / 18, -1, 1);
      lHipX = 0.42 + rise * 0.22;
      rHipX = -0.22 - rise * 0.1;
      lKneeX = -0.78;
      rKneeX = -0.42;
    } else if (freeFall) {
      lHipX = -0.18 + freeFallDive * 0.28;
      rHipX = 0.12 + freeFallDive * 0.24;
      lKneeX = -0.35;
      rKneeX = -0.28;
    }

    if (limping) {
      if (limpSide < 0) {
        lHipX *= 0.35;
        lKneeX = -0.22;
      } else {
        rHipX *= 0.35;
        rKneeX = -0.22;
      }
    }

    const lHipBuckle = buckle > 0 ? THREE.MathUtils.lerp(lHipX, 1.38, buckle) : lHipX;
    const rHipBuckle = buckle > 0 ? THREE.MathUtils.lerp(rHipX, 1.38, buckle) : rHipX;
    const lKneeBuckle = buckle > 0 ? THREE.MathUtils.lerp(lKneeX, -2.55, buckle) : lKneeX;
    const rKneeBuckle = buckle > 0 ? THREE.MathUtils.lerp(rKneeX, -2.55, buckle) : rKneeX;

    const kHip = THREE.MathUtils.lerp(lHipBuckle, 0.42, easeOutCubic(kPhaseA));
    const kHipR = THREE.MathUtils.lerp(rHipBuckle, 0.42, easeOutCubic(kPhaseA));
    const kKnee = THREE.MathUtils.lerp(lKneeBuckle, -1.99, easeOutCubic(kPhaseA));
    const kKneeR = THREE.MathUtils.lerp(rKneeBuckle, -1.99, easeOutCubic(kPhaseA));
    const targetLHipX = THREE.MathUtils.lerp(kHip, 0.04, fall);
    const targetRHipX = THREE.MathUtils.lerp(kHipR, 0.04, fall);
    const targetLHipZ = freeFall ? -0.22 : buckle * -0.28 - kPhaseA * 0.1;
    const targetRHipZ = freeFall ? 0.22 : buckle * 0.28 + kPhaseA * 0.1;
    const targetLKneeX = THREE.MathUtils.lerp(kKnee, -0.08, fall);
    const targetRKneeX = THREE.MathUtils.lerp(kKneeR, -0.08, fall);

    // Torso: negative X bows FORWARD, positive X arches BACK (roar!)
    const baseTorsoX = THREE.MathUtils.lerp(
      -0.04 -
        walkAmp * 0.14 -
        sprintBlend * 0.08 +
        roar * 0.34 +
        (freeFall ? 0.18 - freeFallDive * 0.25 : 0) +
        (airborne && !freeFall ? -0.14 : 0),
      0.34,
      kneel
    );
    const buckledTorsoX = buckle > 0 ? THREE.MathUtils.lerp(baseTorsoX, -0.45, buckle) : baseTorsoX;
    // Lean BACK while kneeling & dissolving (never flop face-down into the dirt!)
    const slumpedTorsoX = THREE.MathUtils.lerp(buckledTorsoX, 0.52, slump);
    const targetTorsoX = THREE.MathUtils.lerp(slumpedTorsoX, -0.05, Math.max(fall, trip));
    const targetTorsoY = moving ? -sw * (0.14 + sprintBlend * 0.06) : 0;

    // Arms: +X swings FORWARD, +elbowX bends FORWARD/UP (matches titan.ts!)
    let lShoulderX = moving ? -sw * 0.72 + sprintBlend * 0.08 : 0.06 + breathe * 0.02;
    let rShoulderX = moving ? sw * 0.72 + sprintBlend * 0.08 : 0.06 + breathe * 0.02;
    let lShoulderZ = -0.08 - moveZOffset(roar) - (roar * 0.42);
    let rShoulderZ = 0.08 + moveZOffset(roar) + (roar * 0.42);
    let lElbowX = moving ? 0.72 + Math.max(0, -sw) * 0.35 + sprintBlend * 0.25 : 0.18;
    let rElbowX = moving ? 0.72 + Math.max(0, sw) * 0.35 + sprintBlend * 0.25 : 0.18;

    function moveZOffset(r: number) {
      return (1 - r) * (moving ? 0.04 : 0);
    }

    if (roar > 0.05) {
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 0.56, roar);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 0.56, roar);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.88, roar);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.88, roar);
    }

    if (airborne && !freeFall) {
      lShoulderX = 0.55;
      rShoulderX = 0.32;
      lShoulderZ = -0.45;
      rShoulderZ = 0.45;
      lElbowX = 0.55;
      rElbowX = 0.62;
    } else if (freeFall) {
      lShoulderX = 0.22 - freeFallDive * 0.2;
      rShoulderX = 0.22 - freeFallDive * 0.2;
      lShoulderZ = -1.24 - Math.sin(p.time * 10.0) * 0.05;
      rShoulderZ = 1.24 + Math.sin(p.time * 10.0) * 0.05;
      lElbowX = 0.24;
      rElbowX = 0.24;
    }

    // ── Full Combat / Grab / High Neck Kick / Leg-Caught Spin Animation System ──
    const combatMode = p.combatMode ?? 'grab';
    const blocking = Boolean(p.blocking) && combatMode === 'combat';
    const attackAction = p.attackAction ?? 'none';
    const ap = THREE.MathUtils.clamp(p.attackProgress ?? 0, 0, 1);
    const holdingSide = p.holdingSide ?? 'none';
    const holdGripActive = Boolean(p.holdGripActive);
    const activeStance =
      kneel < 0.1 && roar < 0.1 && !airborne && !freeFall && buckle < 0.1 && trip < 0.1 && fall < 0.05;

    const isKickL = attackAction === 'kickL';
    const isKickR = attackAction === 'kickR';
    const isHighKick = attackAction === 'highKick';
    const isLegCaught = attackAction === 'legCaught';
    const isPunchAction = attackAction === 'punchR' || attackAction === 'punchL';
    const isGrabAction = attackAction === 'grabL' || attackAction === 'grabR' || attackAction === 'grab';

    const kickWind = (isKickL || isKickR) ? (ap < 0.28 ? easeOutCubic(ap / 0.28) : ap < 0.4 ? 1 - (ap - 0.28) / 0.12 : 0) : 0;
    const kickSnap = (isKickL || isKickR) ? (ap < 0.28 ? 0 : ap < 0.46 ? easeOutCubic((ap - 0.28) / 0.18) : Math.max(0, 1 - (ap - 0.46) / 0.54)) : 0;
    const grabReach = isGrabAction
      ? ap < 0.38
        ? easeOutCubic(ap / 0.38)
        : ap < 0.62
          ? 1
          : Math.max(0, 1 - easeOutCubic((ap - 0.62) / 0.38))
      : 0;
    const throwWind = (attackAction === 'throwL' || attackAction === 'throwR') ? (ap < 0.36 ? easeOutCubic(ap / 0.36) : Math.max(0, 1 - (ap - 0.36) / 0.16)) : 0;
    const throwWhip = (attackAction === 'throwL' || attackAction === 'throwR') ? (ap < 0.36 ? 0 : ap < 0.56 ? easeOutCubic((ap - 0.36) / 0.2) : Math.max(0, 1 - (ap - 0.56) / 0.44)) : 0;
    const eatLift = (attackAction === 'eatL' || attackAction === 'eatR') ? (ap < 0.4 ? easeOutCubic(ap / 0.4) : ap < 0.72 ? 1 : Math.max(0, 1 - (ap - 0.72) / 0.28)) : 0;

    // Legs override for kick / grab crouch / high neck kick / caught leg!
    let effLHipX = targetLHipX;
    let effRHipX = targetRHipX;
    let effLKneeX = targetLKneeX;
    let effRKneeX = targetRKneeX;
    let effLHipZ = targetLHipZ;
    let effRHipZ = targetRHipZ;
    let effTorsoX = targetTorsoX;
    let effTorsoY = targetTorsoY;
    let effTorsoZ = 0;
    let effBodyY = targetBodyY;
    let effBodyRotX = targetBodyRotX;
    let effBodyRotY = 0;
    let effBodyRotZ = targetBodyRotZ;
    let kickHeadYawOffset = 0;
    let kickHeadRollOffset = 0;
    let mtKickBlend = 0;
    let mtStandBlend = 0;
    let mtKickKneeX = 0;
    let mtStandKneeX = 0;

    if (grabReach > 0 && kneel < 0.1 && !airborne) {
      effBodyY = THREE.MathUtils.lerp(effBodyY, -4.05 * SCALE, grabReach);
      effTorsoX -= grabReach * 0.76;
      if (attackAction === 'grabR') {
        effLHipX = THREE.MathUtils.lerp(effLHipX, 1.15, grabReach);
        effLKneeX = THREE.MathUtils.lerp(effLKneeX, -1.88, grabReach);
        effRHipX = THREE.MathUtils.lerp(effRHipX, 0.5, grabReach);
        effRKneeX = THREE.MathUtils.lerp(effRKneeX, -1.35, grabReach);
      } else {
        effRHipX = THREE.MathUtils.lerp(effRHipX, 1.15, grabReach);
        effRKneeX = THREE.MathUtils.lerp(effRKneeX, -1.88, grabReach);
        effLHipX = THREE.MathUtils.lerp(effLHipX, 0.5, grabReach);
        effLKneeX = THREE.MathUtils.lerp(effLKneeX, -1.35, grabReach);
      }
    }
    if (isKickL) {
      effLHipX = THREE.MathUtils.lerp(effLHipX, -0.58, kickWind);
      effLKneeX = THREE.MathUtils.lerp(effLKneeX, -1.25, kickWind);
      effLHipX = THREE.MathUtils.lerp(effLHipX, 1.62, kickSnap);
      effLKneeX = THREE.MathUtils.lerp(effLKneeX, -0.02, kickSnap);
      effRHipX = THREE.MathUtils.lerp(effRHipX, -0.28, kickSnap);
      effTorsoX += kickSnap * 0.34 - kickWind * 0.12;
      effTorsoY += kickWind * 0.16 - kickSnap * 0.32;
    } else if (isKickR) {
      effRHipX = THREE.MathUtils.lerp(effRHipX, -0.58, kickWind);
      effRKneeX = THREE.MathUtils.lerp(effRKneeX, -1.25, kickWind);
      effRHipX = THREE.MathUtils.lerp(effRHipX, 1.62, kickSnap);
      effRKneeX = THREE.MathUtils.lerp(effRKneeX, -0.02, kickSnap);
      effLHipX = THREE.MathUtils.lerp(effLHipX, -0.28, kickSnap);
      effTorsoX += kickSnap * 0.34 - kickWind * 0.12;
      effTorsoY += kickSnap * 0.32 - kickWind * 0.16;
    } else if (isHighKick) {
      // Authentic 5-phase Muay Thai Right Roundhouse Kick (Te Kaa / Neck High Kick):
      // 0.00..0.20: Step out left, load knees, tight Muay Thai jaw guard
      // 0.20..0.42: Pivot on ball of left foot, swing right leg wide OUT-right with horizontal trailing shin
      // 0.42..0.58: Full hip turnover (~95°), whip shin lightning-straight high to neck height + chop right arm back
      // 0.58..0.74: Slice follow-through across target's neck with diagonal left torso counterbalance
      // 0.74..1.00: Recoil bend & smooth athletic untwist back to stance
      const easeInOut = (t: number) => t * t * (3 - 2 * t);
      const tIn = easeOutCubic(THREE.MathUtils.clamp(ap / 0.16, 0, 1));
      const tOut = ap > 0.76 ? Math.max(0, 1 - easeInOut((ap - 0.76) / 0.24)) : 1.0;
      const env = Math.min(tIn, tOut);
      mtKickBlend = env;
      mtStandBlend = env;

      // Keyframe helper over ap in [0..1]
      const sample = (pts: ReadonlyArray<[number, number]>) => {
        if (ap <= pts[0][0]) return pts[0][1];
        for (let i = 0; i < pts.length - 1; i++) {
          const [t0, v0] = pts[i];
          const [t1, v1] = pts[i + 1];
          if (ap <= t1) {
            const u = easeInOut((ap - t0) / Math.max(0.0001, t1 - t0));
            return THREE.MathUtils.lerp(v0, v1, u);
          }
        }
        return pts[pts.length - 1][1];
      };

      // Body yaw pivots LEFT (positive Y drives RIGHT hip straight FORWARD toward target -Z!)
      effBodyRotY = sample([
        [0.0, 0.0],
        [0.18, 0.32],
        [0.36, 0.96],
        [0.54, 1.48],
        [0.64, 1.62],
        [0.76, 1.68],
        [1.0, 0.0],
      ]);
      // POSITIVE Z tilts right hip UP and leans upper body AWAY to her LEFT (-X)!
      effBodyRotZ = sample([
        [0.0, 0.0],
        [0.18, 0.04],
        [0.36, 0.18],
        [0.56, 0.26],
        [0.74, 0.24],
        [1.0, 0.0],
      ]);
      effBodyRotX = sample([
        [0.0, 0.0],
        [0.2, -0.05],
        [0.56, 0.04],
        [0.74, 0.02],
        [1.0, 0.0],
      ]);

      // Exact ground-lock on standing left hip so left foot NEVER sinks or floats!
      const crouchDip = sample([
        [0.0, 0.0],
        [0.18, -0.34],
        [0.38, -0.14],
        [0.58, 0.12],
        [0.76, 0.08],
        [1.0, 0.0],
      ]);
      effBodyY = (7.1 * (1 - Math.cos(effBodyRotZ)) + 1.04 * Math.sin(effBodyRotZ) + crouchDip) * SCALE;

      // Exact world-space kicking thigh direction (sweeps WIDE right -> HIGH straight across neck!)
      _mtThighW.set(
        sample([
          [0.0, 0.08],
          [0.18, 0.46],
          [0.36, 0.94],
          [0.50, 0.56],
          [0.60, 0.04],
          [0.74, -0.44],
          [0.86, 0.28],
          [1.0, 0.06],
        ]),
        sample([
          [0.0, -0.99],
          [0.18, -0.76],
          [0.36, 0.16],
          [0.50, 0.42],
          [0.60, 0.52],
          [0.74, 0.44],
          [0.86, -0.26],
          [1.0, -0.99],
        ]),
        sample([
          [0.0, -0.06],
          [0.18, 0.45],
          [0.36, -0.30],
          [0.50, -0.72],
          [0.60, -0.85],
          [0.74, -0.78],
          [0.86, -0.42],
          [1.0, -0.04],
        ])
      ).normalize();

      // Back-of-calf direction: trails HORIZONTALLY behind swing arc (true Muay Thai whip lag!)
      _mtBackW.set(
        sample([
          [0.0, 0.0],
          [0.18, 0.22],
          [0.36, 0.28],
          [0.52, 0.58],
          [0.62, 0.46],
          [0.76, 0.34],
          [1.0, 0.0],
        ]),
        sample([
          [0.0, 0.0],
          [0.18, -0.18],
          [0.36, -0.24],
          [0.52, -0.68],
          [0.62, -0.78],
          [0.76, -0.72],
          [1.0, 0.0],
        ]),
        sample([
          [0.0, 1.0],
          [0.18, 0.96],
          [0.36, 0.93],
          [0.52, 0.45],
          [0.62, 0.42],
          [0.76, 0.60],
          [1.0, 1.0],
        ])
      ).normalize();

      // Coiled horizontal knee bend during wide windup -> razor-straight snap at neck impact!
      mtKickKneeX = sample([
        [0.0, -0.08],
        [0.18, -0.78],
        [0.36, -1.26],
        [0.48, -0.68],
        [0.58, -0.03],
        [0.74, -0.02],
        [0.86, -0.72],
        [1.0, -0.06],
      ]);
      // Standing left leg braced athletic spring (pivoted outward on ball of foot!)
      mtStandKneeX = sample([
        [0.0, -0.08],
        [0.18, -0.32],
        [0.38, -0.18],
        [0.60, -0.04],
        [0.76, -0.06],
        [1.0, -0.06],
      ]);

      // Dramatic diagonal torso counterbalance leaning AWAY toward her left hip (+Z)!
      effTorsoZ = sample([
        [0.0, 0.0],
        [0.18, 0.06],
        [0.36, 0.28],
        [0.56, 0.44],
        [0.74, 0.40],
        [1.0, 0.0],
      ]);
      effTorsoX = sample([
        [0.0, 0.0],
        [0.18, -0.12],
        [0.36, 0.08],
        [0.56, 0.14],
        [0.74, 0.10],
        [1.0, 0.0],
      ]);
      effTorsoY = sample([
        [0.0, 0.0],
        [0.18, -0.14],
        [0.36, -0.18],
        [0.56, 0.16],
        [0.74, 0.12],
        [1.0, 0.0],
      ]);

      // Keep head locked upright staring STRAIGHT forward at target (-Z) over her right shoulder!
      kickHeadYawOffset = THREE.MathUtils.clamp(-(effBodyRotY + effTorsoY), -1.32, 1.32) * env;
      kickHeadRollOffset = -(effBodyRotZ + effTorsoZ) * 0.72 * env;

      // Iconic Muay Thai arms: RIGHT (kicking-side) arm chops HARD down-back; LEFT arm guards jaw & balances!
      rShoulderX = sample([
        [0.0, 1.52],
        [0.18, 1.82],
        [0.36, 0.28],
        [0.56, -0.48],
        [0.74, -0.58],
        [1.0, 1.48],
      ]);
      rShoulderZ = sample([
        [0.0, 0.24],
        [0.18, 0.22],
        [0.36, 0.92],
        [0.56, 0.86],
        [0.74, 0.72],
        [1.0, 0.24],
      ]);
      rElbowX = sample([
        [0.0, 1.65],
        [0.18, 1.88],
        [0.36, 0.88],
        [0.56, 0.44],
        [0.74, 0.36],
        [1.0, 1.65],
      ]);

      lShoulderX = sample([
        [0.0, 1.52],
        [0.18, 1.84],
        [0.36, 1.48],
        [0.56, 1.18],
        [0.74, 1.02],
        [1.0, 1.48],
      ]);
      lShoulderZ = sample([
        [0.0, -0.24],
        [0.18, -0.20],
        [0.36, -0.68],
        [0.56, -0.96],
        [0.74, -0.88],
        [1.0, -0.24],
      ]);
      lElbowX = sample([
        [0.0, 1.65],
        [0.18, 1.92],
        [0.36, 1.32],
        [0.56, 0.82],
        [0.74, 0.76],
        [1.0, 1.65],
      ]);
    } else if (isLegCaught) {
      // Leg caught by armored Titan -> spun sideways -> flung through air!
      effRHipX = 1.65;
      effRKneeX = -0.08;
      effLHipX = -0.32;
      effBodyRotX = ap < 0.65 ? -0.38 : -1.05;
      effBodyRotZ = 0.45;
      lShoulderZ = -1.25;
      rShoulderZ = 1.25;
      lElbowX = 0.4;
      rElbowX = 0.4;
    } else if (attackAction === 'pinnedDown' || attackAction === 'shoveOff') {
      effBodyY = 1.05 * SCALE;
      effBodyRotX = 1.52;
      effLHipX = 0.14;
      effRHipX = 0.14;
      effLKneeX = -0.22;
      effRKneeX = -0.22;
    }

    // Combat guard stance & blocking X-guard!
    const useCombatGuard =
      activeStance && combatMode === 'combat' && !isPunchAction && !isKickL && !isKickR && !isHighKick && !isLegCaught;
    if (activeStance && blocking) {
      lShoulderX = 1.92;
      rShoulderX = 1.92;
      lShoulderZ = 0.42;
      rShoulderZ = -0.42;
      lElbowX = 1.48;
      rElbowX = 1.48;
      effTorsoX -= 0.18;
    } else if (useCombatGuard) {
      const bob = Math.sin(p.time * 4.4) * 0.04;
      lShoulderX = 1.28 + bob - sw * 0.16;
      rShoulderX = 1.38 - bob + sw * 0.16;
      lShoulderZ = -0.24;
      rShoulderZ = 0.24;
      lElbowX = 1.88;
      rElbowX = 1.78;
      effTorsoX -= 0.1;
    }

    // Carry held captive in clenched hand
    if (holdingSide === 'left') {
      lShoulderX = 0.94 - sw * 0.08;
      lShoulderZ = -0.24;
      lElbowX = 1.05;
    } else if (holdingSide === 'right') {
      rShoulderX = 0.94 + sw * 0.08;
      rShoulderZ = 0.24;
      rElbowX = 1.05;
    }

    // Explosive punches, grabs, throws & eats matching Attack Titan!
    if (isPunchAction) {
      const pCoil = ap < 0.28 ? easeOutCubic(ap / 0.28) : ap < 0.34 ? 1 - (ap - 0.28) / 0.06 : 0;
      const pDrive = ap < 0.28 ? 0 : ap < 0.44 ? easeOutCubic((ap - 0.28) / 0.16) : ap < 0.66 ? 1 : Math.max(0, 1 - easeOutCubic((ap - 0.66) / 0.34));
      const driveT = ap < 0.28 ? 0 : ap < 0.44 ? easeOutCubic((ap - 0.28) / 0.16) : 1;
      const recT = ap < 0.66 ? 0 : easeOutCubic((ap - 0.66) / 0.34);
      const atkShX = ap < 0.28 ? THREE.MathUtils.lerp(1.25, -0.58, pCoil) : ap < 0.44 ? THREE.MathUtils.lerp(-0.58, 1.66, driveT) : ap < 0.66 ? 1.66 : THREE.MathUtils.lerp(1.66, 1.25, recT);
      const atkElbX = ap < 0.28 ? THREE.MathUtils.lerp(1.72, 1.85, pCoil) : ap < 0.44 ? THREE.MathUtils.lerp(1.85, 0.04, driveT) : ap < 0.66 ? 0.04 : THREE.MathUtils.lerp(0.04, 1.72, recT);
      if (attackAction === 'punchR') {
        rShoulderX = atkShX;
        rShoulderZ = ap < 0.28 ? THREE.MathUtils.lerp(0.24, 0.72, pCoil) : -0.14;
        rElbowX = atkElbX;
        lShoulderX = ap < 0.28 ? 1.44 : THREE.MathUtils.lerp(1.44, 0.14, driveT);
        lElbowX = THREE.MathUtils.lerp(1.45, 2.0, pDrive);
        effTorsoY += -pCoil * 0.8 + pDrive * 0.88;
      } else {
        lShoulderX = atkShX;
        lShoulderZ = ap < 0.28 ? THREE.MathUtils.lerp(-0.24, -0.72, pCoil) : 0.14;
        lElbowX = atkElbX;
        rShoulderX = ap < 0.28 ? 1.44 : THREE.MathUtils.lerp(1.44, 0.14, driveT);
        rElbowX = THREE.MathUtils.lerp(1.45, 2.0, pDrive);
        effTorsoY += pCoil * 0.8 - pDrive * 0.88;
      }
      effTorsoX += pCoil * 0.14 - pDrive * 0.34;
    } else if (attackAction === 'grabL') {
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 0.92, grabReach);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.1, grabReach);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, -0.42, grabReach);
    } else if (attackAction === 'grabR') {
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 0.92, grabReach);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.1, grabReach);
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, -0.42, grabReach);
    } else if (attackAction === 'throwL') {
      lShoulderX = throwWhip > 0 ? THREE.MathUtils.lerp(lShoulderX, 1.85, throwWhip) : THREE.MathUtils.lerp(lShoulderX, 0.45, throwWind);
      lShoulderZ = throwWhip > 0 ? 0.12 : -1.05 * throwWind;
      lElbowX = throwWhip > 0 ? 0.08 : 0.9;
      effTorsoY += throwWind * 0.56 - throwWhip * 0.64;
    } else if (attackAction === 'throwR') {
      rShoulderX = throwWhip > 0 ? THREE.MathUtils.lerp(rShoulderX, 1.85, throwWhip) : THREE.MathUtils.lerp(rShoulderX, 0.45, throwWind);
      rShoulderZ = throwWhip > 0 ? -0.12 : 1.05 * throwWind;
      rElbowX = throwWhip > 0 ? 0.08 : 0.9;
      effTorsoY += -throwWind * 0.56 + throwWhip * 0.64;
    } else if (attackAction === 'eatL') {
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 1.98, eatLift);
      lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, 0.62, eatLift);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 1.88, eatLift);
    } else if (attackAction === 'eatR') {
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 1.98, eatLift);
      rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, -0.62, eatLift);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 1.88, eatLift);
    } else if (isKickL || isKickR) {
      const k = Math.max(kickSnap, kickWind * 0.65);
      lShoulderZ = THREE.MathUtils.lerp(lShoulderZ, -0.78, k);
      rShoulderZ = THREE.MathUtils.lerp(rShoulderZ, 0.78, k);
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, 0.52, k);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, 0.52, k);
    } else if (attackAction === 'pinnedDown') {
      lShoulderX = 1.45;
      rShoulderX = 1.45;
      lElbowX = 1.1;
      rElbowX = 1.1;
    } else if (attackAction === 'shoveOff') {
      const shove = Math.sin(Math.min(1, ap * 1.4) * Math.PI);
      lShoulderX = THREE.MathUtils.lerp(1.4, 2.95, shove);
      rShoulderX = THREE.MathUtils.lerp(1.4, 2.95, shove);
      lElbowX = THREE.MathUtils.lerp(1.2, 0.08, shove);
      rElbowX = THREE.MathUtils.lerp(1.2, 0.08, shove);
    }

    const holdL = holdGripActive && holdingSide === 'left';
    const holdR = holdGripActive && holdingSide === 'right';
    const targetLShX = THREE.MathUtils.lerp(
      holdL ? 0.92 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lShoulderX, -0.26, kneel), -0.44, slump),
      0.16,
      holdL ? 0 : fall
    );
    const targetRShX = THREE.MathUtils.lerp(
      holdR ? 0.92 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rShoulderX, -0.26, kneel), -0.44, slump),
      0.16,
      holdR ? 0 : fall
    );
    const targetLShZ = holdL ? -0.26 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lShoulderZ, -0.22, kneel), -0.44, fall);
    const targetRShZ = holdR ? 0.26 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rShoulderZ, 0.22, kneel), 0.44, fall);
    const targetLElbX = holdL ? 1.05 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(lElbowX, 0.28, kneel), 0.14, fall);
    const targetRElbX = holdR ? 1.05 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(rElbowX, 0.28, kneel), 0.14, fall);

    // Head: negative X looks DOWN, positive X tilts UP (roar!)
    const baseHeadX = THREE.MathUtils.lerp(
      0.04 + walkAmp * 0.06 + sprintBlend * 0.08 + roar * 0.36 + (freeFall ? -0.25 * freeFallDive : 0),
      -0.62,
      kneel
    );
    const slumpedHeadX = THREE.MathUtils.lerp(baseHeadX, -0.82, slump);
    const targetHeadX = THREE.MathUtils.lerp(slumpedHeadX, 0.04, fall);
    const targetHeadY = isHighKick
      ? kickHeadYawOffset
      : Math.sin(p.time * 0.9) * 0.04 * (1 - kneel) - kneel * 0.18 + fall * 0.42;
    const targetHeadZ = isHighKick ? kickHeadRollOffset : kneel * 0.16;

    // Jaw: negative X opens jaw DOWNWARD (never upward into her nose!)
    //  - Normal roar (X): opens only her small central mouth (~-0.18), cheek skin stays intact!
    //  - Eating (eatL/eatR) or roaring while cheeks are torn open: unhinges WIDE open (~-0.84) like Attack Titan!
    const isEatingNow = attackAction === 'eatL' || attackAction === 'eatR';
    const eatJawOpen = isEatingNow
      ? THREE.MathUtils.clamp((ap - 0.10) / 0.24, 0, 1) * (ap > 0.78 ? THREE.MathUtils.clamp((1 - ap) / 0.22, 0, 1) : 1)
      : 0;
    const tearTarget = THREE.MathUtils.clamp(Math.max(p.jawTear ?? 0, eatJawOpen), 0, 1);
    const roarWideOpen = roar * tearTarget;
    // Also hold jaw slightly parted while still torn after eating so the player clearly sees the ripped cheeks & healing!
    const postEatHoldOpen = tearTarget > 0.08 && !isEatingNow ? tearTarget * 0.28 : 0;
    const targetJawX = THREE.MathUtils.lerp(
      -0.015 - roar * 0.17 - (freeFall ? 0.11 : 0) - Math.max(eatJawOpen * 0.80, roarWideOpen * 0.62, postEatHoldOpen),
      -0.015,
      kneel
    );
    // Keep wide-jaw tear state driven directly by eating / post-eat hold / regeneration curve
    const activeCheekRip = THREE.MathUtils.clamp(Math.max(eatJawOpen, tearTarget), 0, 1);

    // Back hair trails behind (-X) while running / roaring / falling / whipping kick!
    const targetHairBackX =
      -0.06 - walkAmp * 0.16 - sprintBlend * 0.18 - roar * 0.2 - (freeFall ? 0.28 : 0) - mtKickBlend * 0.18 - Math.sin(p.time * 2.4) * 0.03;

    // Blend progressive crawl targets directly into smoothed channels (slower push-up when rising from crawl!)
    const fBodyY = crawlTargets ? crawlTargets.bodyY * SCALE : effBodyY;
    const fBodyZ = crawlTargets ? crawlTargets.bodyZ * SCALE : 0;
    const fBodyRotX = crawlTargets ? crawlTargets.bodyRotX : effBodyRotX;
    const fBodyRotZ = crawlTargets ? crawlTargets.bodyRotZ : targetBodyRotZ;
    const fTorsoX = crawlTargets ? crawlTargets.torsoX : effTorsoX;
    const fTorsoY = crawlTargets ? crawlTargets.torsoY : effTorsoY;
    const fLShX = crawlTargets ? crawlTargets.lShX : targetLShX;
    const fRShX = crawlTargets ? crawlTargets.rShX : targetRShX;
    const fLShZ = crawlTargets ? crawlTargets.lShZ : targetLShZ;
    const fRShZ = crawlTargets ? crawlTargets.rShZ : targetRShZ;
    const fLElbX = crawlTargets ? crawlTargets.lElbX : targetLElbX;
    const fRElbX = crawlTargets ? crawlTargets.rElbX : targetRElbX;
    const fLHipX = crawlTargets ? crawlTargets.lHipX : effLHipX;
    const fRHipX = crawlTargets ? crawlTargets.rHipX : effRHipX;
    const fLKneeX = crawlTargets ? crawlTargets.lKneeX : isHighKick ? mtStandKneeX : effLKneeX;
    const fRKneeX = crawlTargets ? crawlTargets.rKneeX : isHighKick ? mtKickKneeX : effRKneeX;
    const fHeadX = crawlTargets ? crawlTargets.headX : targetHeadX;
    const fHeadY = crawlTargets ? crawlTargets.headY : targetHeadY;
    const fHeadZ = crawlTargets ? crawlTargets.headZ : targetHeadZ;
    const fJawX = crawlTargets ? crawlTargets.jawX - roar * 0.17 : targetJawX;

    // Silky damped interpolation (ultra-crisp during Muay Thai whip, slower push-up when rising from crawl!)
    const wasDown = smBodyRotX < -0.22 || smBodyY < -1.8 * SCALE;
    const risingFromCrawl = !crawling && kneel < 0.05 && wasDown;
    const damp = risingFromCrawl ? 3.2 : crawling ? 5.6 : isHighKick ? 22.0 : 7.5;
    const legDamp = risingFromCrawl ? 3.4 : crawling ? 5.6 : isHighKick ? 26.0 : 9.5;
    const dtSafe = Math.max(0.001, dt);
    if (!smPoseInit) {
      smPoseInit = true;
      smBodyY = fBodyY;
      smBodyZ = fBodyZ;
      smBodyRotX = fBodyRotX;
      smBodyRotY = effBodyRotY;
      smBodyRotZ = fBodyRotZ;
      smTorsoX = fTorsoX;
      smTorsoY = fTorsoY;
      smTorsoZ = effTorsoZ;
      smLShX = fLShX;
      smRShX = fRShX;
      smLShZ = fLShZ;
      smRShZ = fRShZ;
      smLElbX = fLElbX;
      smRElbX = fRElbX;
      smLHipX = fLHipX;
      smRHipX = fRHipX;
      smLHipZ = effLHipZ;
      smRHipZ = effRHipZ;
      smLKneeX = fLKneeX;
      smRKneeX = fRKneeX;
      smHeadX = fHeadX;
      smHeadY = fHeadY;
      smHeadZ = fHeadZ;
      smJawX = fJawX;
      smJawTear = activeCheekRip;
      smHairBackX = targetHairBackX;
    } else {
      smBodyY = THREE.MathUtils.damp(smBodyY, fBodyY, legDamp, dtSafe);
      smBodyZ = THREE.MathUtils.damp(smBodyZ, fBodyZ, legDamp, dtSafe);
      smBodyRotX = THREE.MathUtils.damp(smBodyRotX, fBodyRotX, damp, dtSafe);
      smBodyRotY = THREE.MathUtils.damp(smBodyRotY, effBodyRotY, damp, dtSafe);
      smBodyRotZ = THREE.MathUtils.damp(smBodyRotZ, fBodyRotZ, damp, dtSafe);
      smTorsoX = THREE.MathUtils.damp(smTorsoX, fTorsoX, damp, dtSafe);
      smTorsoY = THREE.MathUtils.damp(smTorsoY, fTorsoY, damp, dtSafe);
      smTorsoZ = THREE.MathUtils.damp(smTorsoZ, effTorsoZ, damp, dtSafe);
      smLShX = THREE.MathUtils.damp(smLShX, fLShX, damp, dtSafe);
      smRShX = THREE.MathUtils.damp(smRShX, fRShX, damp, dtSafe);
      smLShZ = THREE.MathUtils.damp(smLShZ, fLShZ, damp, dtSafe);
      smRShZ = THREE.MathUtils.damp(smRShZ, fRShZ, damp, dtSafe);
      smLElbX = THREE.MathUtils.damp(smLElbX, fLElbX, damp, dtSafe);
      smRElbX = THREE.MathUtils.damp(smRElbX, fRElbX, damp, dtSafe);
      smLHipX = THREE.MathUtils.damp(smLHipX, fLHipX, legDamp, dtSafe);
      smRHipX = THREE.MathUtils.damp(smRHipX, fRHipX, legDamp, dtSafe);
      smLHipZ = THREE.MathUtils.damp(smLHipZ, effLHipZ, legDamp, dtSafe);
      smRHipZ = THREE.MathUtils.damp(smRHipZ, effRHipZ, legDamp, dtSafe);
      smLKneeX = THREE.MathUtils.damp(smLKneeX, fLKneeX, legDamp, dtSafe);
      smRKneeX = THREE.MathUtils.damp(smRKneeX, fRKneeX, legDamp, dtSafe);
      smHeadX = THREE.MathUtils.damp(smHeadX, fHeadX, damp, dtSafe);
      smHeadY = THREE.MathUtils.damp(smHeadY, fHeadY, damp, dtSafe);
      smHeadZ = THREE.MathUtils.damp(smHeadZ, fHeadZ, damp, dtSafe);
      smJawX = THREE.MathUtils.damp(smJawX, fJawX, 16, dtSafe);
      const prevTear = smJawTear;
      smJawTear = THREE.MathUtils.damp(smJawTear, activeCheekRip, activeCheekRip > smJawTear ? 11 : 4.5, dtSafe);
      const isClosing = smJawTear < prevTear - 0.0005 && smJawTear > 0.015;
      smJawHealing = THREE.MathUtils.damp(smJawHealing, isClosing ? 1 : 0, 6.0, dtSafe);
      smHairBackX = THREE.MathUtils.damp(smHairBackX, targetHairBackX, 10, dtSafe);
    }

    body.position.set(0, smBodyY, smBodyZ);
    body.rotation.set(smBodyRotX, smBodyRotY, smBodyRotZ);
    pelvis.position.set(0, 7.4, 0);
    pelvis.rotation.set(0, 0, 0);
    upperBody.rotation.set(smTorsoX, smTorsoY, smTorsoZ);
    leftArm.shoulder.rotation.set(smLShX, 0, smLShZ);
    rightArm.shoulder.rotation.set(smRShX, 0, smRShZ);
    leftArm.elbow.rotation.set(smLElbX, 0, 0);
    rightArm.elbow.rotation.set(smRElbX, 0, 0);
    if (isHighKick && mtKickBlend > 0.001) {
      _mtInvBodyQ.copy(body.quaternion).invert();
      // Planted standing LEFT leg strictly vertical on y=0, toes pivoted out left ~32°!
      const sDx = 0.0, sDy = -0.996, sDz = -0.085;
      const sBx = 0.52, sBy = 0.0, sBz = 0.854;
      setLimbDirQuat(rightLeg.hip, _mtInvBodyQ, _mtThighW, _mtBackW, mtKickBlend, smRHipX, smRHipZ);
      _mtThighW.set(sDx, sDy, sDz).normalize();
      _mtBackW.set(sBx, sBy, sBz).normalize();
      setLimbDirQuat(leftLeg.hip, _mtInvBodyQ, _mtThighW, _mtBackW, mtStandBlend, smLHipX, smLHipZ);
    } else {
      leftLeg.hip.rotation.set(smLHipX, 0, smLHipZ);
      rightLeg.hip.rotation.set(smRHipX, 0, smRHipZ);
    }
    leftLeg.knee.rotation.set(smLKneeX, 0, 0);
    rightLeg.knee.rotation.set(smRKneeX, 0, 0);
    headGroup.rotation.set(smHeadX, smHeadY, smHeadZ);
    jawPivot.rotation.set(smJawX, 0, 0);
    hairBackGroup.rotation.set(smHairBackX, 0, 0);

    applyHardeningAndCrystalFX();

    // Update clean cheek-panel peeling, snapped/re-knitting sinew strands, Attack-Titan side teeth reveal, & healing rim!
    const jawGapFactor = THREE.MathUtils.clamp((-smJawX - 0.10) / 0.72, 0, 1);
    const intactHead = headSkin.visible && (p.crystalFreeze ?? 0) < 0.08;
    const tearVis = intactHead && smJawTear > 0.02;
    const rip = intactHead ? smJawTear : 0;

    // Expand unobstructed dark mouth cavern cleanly downward as jaw unhinges wide
    mouthCavity.scale.set(1 + rip * 0.16, 1 + jawGapFactor * 0.95 + rip * 0.25, 1 + rip * 0.12);
    mouthCavity.position.y = 0.36 - jawGapFactor * 0.22 - rip * 0.06;
    innerTongue.visible = headSkin.visible && (jawGapFactor > 0.1 || rip > 0.1);

    // Reveal full Attack-Titan side cheek teeth rows ONLY as cheeks actually tear apart!
    const showSideTeeth = headSkin.visible && rip > 0.14;
    for (let i = 0; i < sideTeethUpperGroups.length; i++) {
      sideTeethUpperGroups[i].visible = showSideTeeth;
    }
    for (let i = 0; i < sideTeethLowerGroups.length; i++) {
      sideTeethLowerGroups[i].visible = showSideTeeth;
    }

    // Pulse luminous rose regeneration rim along closing tear borders during active healing
    const healGlow = smJawHealing * Math.min(1, rip * 3.0);
    regenSeamMat.emissiveIntensity = healGlow * (0.75 + Math.sin(p.time * 12) * 0.25);

    const cosJ = Math.cos(smJawX);
    const sinJ = Math.sin(smJawX);
    for (let i = 0; i < cheekTearRigs.length; i++) {
      const r = cheekTearRigs[i];
      const s = r.side;

      // Front mouth-corner masks keep normal mouth small at rip=0, peel sideways/back as cheeks split!
      r.frontCornerUpper.position.set(s * (0.49 + rip * 0.19), 0.505 + rip * 0.10, -0.81 + rip * 0.14);
      r.frontCornerUpper.rotation.set(0.18 * rip, s * -0.42 * rip, s * 0.34 * rip);
      r.frontCornerUpper.scale.set(1 - rip * 0.28, 1 - rip * 0.12, 1);

      r.frontCornerLower.position.set(s * (0.47 + rip * 0.20), -0.015 - rip * 0.08, -0.86 + rip * 0.15);
      r.frontCornerLower.rotation.set(-0.18 * rip, s * -0.44 * rip, s * -0.36 * rip);
      r.frontCornerLower.scale.set(1 - rip * 0.28, 1 - rip * 0.12, 1);

      // Smooth cheek skin flaps sit flush at rip=0 and peel dramatically upward/downward/back as jaw rips open!
      r.flapUpper.position.set(s * (0.665 + rip * 0.15), 0.625 + rip * 0.12, -0.36 + rip * 0.14);
      r.flapUpper.rotation.set(0.14 * rip, s * -0.28 * rip, s * 0.52 * rip);

      r.flapLower.position.set(s * (0.64 + rip * 0.16), -0.065 - rip * 0.10, -0.43 + rip * 0.16);
      r.flapLower.rotation.set(-0.18 * rip, s * -0.30 * rip, s * -0.56 * rip);

      // Single hairline seam fades away once the actual crimson tear gap opens
      r.seamLine.visible = intactHead && rip < 0.16;

      r.tearGroup.visible = tearVis;
      if (!tearVis) continue;

      // Exact lower jaw anchor transformed from jawPivot(0, 0.46, 0.06) by smJawX around X axis
      const lyLocal = -0.055;
      const lzMidLocal = -0.42;
      const midLowerY = 0.46 + (lyLocal * cosJ - lzMidLocal * sinJ);
      const midLowerZ = 0.06 + (lyLocal * sinJ + lzMidLocal * cosJ);
      const midUpperY = 0.52;
      const gapY = Math.max(0.06, midUpperY - midLowerY);

      r.rawMuscle.scale.set(0.6 + rip * 0.45, Math.min(2.6, gapY / 0.26), 0.45 + rip * 0.55);
      r.rawMuscle.position.set(s * (0.55 + rip * 0.04), (midUpperY + midLowerY) * 0.5, (midLowerZ - 0.36) * 0.5);

      r.bloodRimUpper.position.set(s * (0.65 + rip * 0.10), 0.525 + rip * 0.09, -0.36 + rip * 0.10);
      r.bloodRimUpper.rotation.set(0.12 * rip, s * -0.22 * rip, s * 0.36 * rip);
      r.bloodRimUpper.scale.set(1, 0.5 + rip * 0.8, 0.5 + rip * 0.55);

      r.bloodRimLower.position.set(s * (0.64 + rip * 0.11), midLowerY + 0.02 - rip * 0.04, midLowerZ + rip * 0.08);
      r.bloodRimLower.rotation.set(smJawX - 0.12 * rip, s * -0.22 * rip, s * -0.36 * rip);
      r.bloodRimLower.scale.set(1, 0.5 + rip * 0.8, 0.5 + rip * 0.55);

      const showRegen = healGlow > 0.06;
      r.regenEdgeUpper.visible = showRegen;
      r.regenEdgeLower.visible = showRegen;
      if (showRegen) {
        r.regenEdgeUpper.position.set(s * (0.68 + rip * 0.08), 0.515 + rip * 0.07, -0.36 + rip * 0.09);
        r.regenEdgeUpper.rotation.copy(r.bloodRimUpper.rotation);
        r.regenEdgeLower.position.set(s * (0.67 + rip * 0.09), midLowerY + 0.03 - rip * 0.02, midLowerZ + rip * 0.07);
        r.regenEdgeLower.rotation.copy(r.bloodRimLower.rotation);
      }

      // 5 physical tendon strands: anchor strictly between upper cheek & rotated lower jaw!
      // Front 2 strands snap apart into elastic stubs at peak tear (>0.72), then visibly re-bridge as jaw heals!
      for (let st = 0; st < r.strands.length; st++) {
        const tz = r.strandZs[st];
        const uY = 0.515 + rip * 0.05;
        const uZ = tz;
        const dLocalZ = tz - 0.06;
        const lY = 0.46 + (lyLocal * cosJ - dLocalZ * sinJ);
        const lZ = 0.06 + (lyLocal * sinJ + dLocalZ * cosJ);
        const dy = lY - uY;
        const dz = lZ - uZ;
        const dist = Math.max(0.05, Math.hypot(dy, dz));
        const snapped = st <= 1 && rip > 0.72 && jawGapFactor > 0.42;

        const strand = r.strands[st];
        const su = r.stubUpper[st];
        const sl = r.stubLower[st];
        if (snapped) {
          strand.visible = false;
          su.visible = true;
          sl.visible = true;
          const sway = Math.sin(p.time * 16 + st * 2.1 + s) * 0.16;
          su.position.set(s * (0.62 + rip * 0.06), uY - 0.06, uZ + 0.02);
          su.rotation.set(sway, 0, s * 0.16);
          sl.position.set(s * (0.62 + rip * 0.07), lY + 0.06, lZ + 0.02);
          sl.rotation.set(-sway + smJawX * 0.4, 0, s * -0.16);
        } else {
          strand.visible = true;
          su.visible = false;
          sl.visible = false;
          const thin = THREE.MathUtils.clamp(1.15 - dist * 0.9 - rip * 0.25, 0.36, 1.0);
          strand.scale.set(thin, dist, thin);
          strand.position.set(s * (0.60 + rip * 0.06 + (st % 2) * 0.015), (uY + lY) * 0.5, (uZ + lZ) * 0.5);
          // Align cylinder/box +Y axis directly along (0, dy, dz)
          strand.rotation.set(Math.atan2(dz, -dy), 0, s * (0.12 * rip));
        }
      }
    }
    return { footstepSide };
  };

  return {
    root,
    body,
    napeSeatSocket,
    napePeekSocket,
    napeSocket,
    exitSocket,
    insideCamSocket,
    firstPersonCamSocket,
    mouthSocket,
    chestSocket,
    headSocket,
    lowerTorsoSocket,
    partSockets,
    leftFootSocket: leftLeg.footSocket,
    rightFootSocket: rightLeg.footSocket,
    leftHandSocket: leftArm.handSocket,
    rightHandSocket: rightArm.handSocket,
    worldHeight: 15.1 * SCALE,
    animJoints: {
      body,
      torso: upperBody,
      head: headGroup,
      jaw: jawPivot,
      lShoulder: leftArm.shoulder,
      rShoulder: rightArm.shoulder,
      lElbow: leftArm.elbow,
      rElbow: rightArm.elbow,
      lHip: leftLeg.hip,
      rHip: rightLeg.hip,
      lKnee: leftLeg.knee,
      rKnee: rightLeg.knee,
    },
    updatePose,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
