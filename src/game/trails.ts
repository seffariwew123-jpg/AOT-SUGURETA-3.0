import * as THREE from 'three';

const _tangent = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _side = new THREE.Vector3();

/**
 * True continuous tapered ribbon trail (dynamic triangle-strip BufferGeometry).
 * Zero allocations per frame, ultra-fast even on integrated/software GPUs.
 */
export class RibbonTrail {
  public readonly mesh: THREE.Mesh;
  private readonly maxPoints: number;
  private readonly headWidth: number;
  private readonly maxAge: number;
  private readonly points: THREE.Vector3[];
  private readonly ages: Float32Array;
  private readonly active: Uint8Array;
  private readonly positions: Float32Array;
  private readonly alphas: Float32Array;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.ShaderMaterial;
  private sampleAccum = 0;
  private count = 0;
  private headIdx = 0;

  constructor(options: {
    maxPoints?: number;
    width?: number;
    maxAge?: number;
    color?: string;
    opacity?: number;
  }) {
    this.maxPoints = options.maxPoints ?? 22;
    this.headWidth = options.width ?? 0.24;
    this.maxAge = options.maxAge ?? 0.36;

    this.points = Array.from({ length: this.maxPoints }, () => new THREE.Vector3());
    this.ages = new Float32Array(this.maxPoints);
    this.active = new Uint8Array(this.maxPoints);

    // 2 vertices per spine point
    this.positions = new Float32Array(this.maxPoints * 2 * 3);
    this.alphas = new Float32Array(this.maxPoints * 2);

    const indices: number[] = [];
    for (let i = 0; i < this.maxPoints - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    this.geo.setIndex(indices);
    this.geo.setDrawRange(0, 0);

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(options.color ?? '#ffffff') },
        uOpacity: { value: options.opacity ?? 0.72 },
      },
      vertexShader: `
        attribute float aAlpha;
        varying float vAlpha;
        void main() {
          vAlpha = aAlpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          float a = vAlpha * uOpacity;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  public setOpacity(opacity: number) {
    this.mat.uniforms.uOpacity.value = opacity;
  }

  public clear() {
    this.count = 0;
    this.headIdx = 0;
    this.active.fill(0);
    this.geo.setDrawRange(0, 0);
  }

  public update(dt: number, emitting: boolean, worldPos: THREE.Vector3, camPos: THREE.Vector3) {
    // Age existing points
    for (let i = 0; i < this.maxPoints; i++) {
      if (!this.active[i]) continue;
      this.ages[i] += dt;
      if (this.ages[i] >= this.maxAge) {
        this.active[i] = 0;
      }
    }

    // Emit new head sample
    this.sampleAccum += dt;
    if (emitting) {
      if (this.count === 0 || this.sampleAccum >= 0.016) {
        this.sampleAccum = 0;
        this.headIdx = (this.headIdx + 1) % this.maxPoints;
        this.points[this.headIdx].copy(worldPos);
        this.ages[this.headIdx] = 0;
        this.active[this.headIdx] = 1;
        this.count = Math.min(this.count + 1, this.maxPoints);
      } else {
        // Keep newest tip pinned smoothly to moving nozzle
        this.points[this.headIdx].copy(worldPos);
        this.ages[this.headIdx] = 0;
      }
    }

    // Collect ordered live points from newest -> oldest
    let segs = 0;
    let prevX = 0;
    let prevY = 0;
    let prevZ = 0;
    let hasPrev = false;

    for (let step = 0; step < this.count; step++) {
      const idx = (this.headIdx - step + this.maxPoints) % this.maxPoints;
      if (!this.active[idx]) break;
      const p = this.points[idx];
      const lifeFrac = Math.max(0, 1 - this.ages[idx] / this.maxAge);
      const width = this.headWidth * lifeFrac * 0.5;

      // Tangent from previous -> current
      if (hasPrev) {
        _tangent.set(p.x - prevX, p.y - prevY, p.z - prevZ);
      } else {
        // Look ahead to next point for head orientation
        const nextIdx = (idx - 1 + this.maxPoints) % this.maxPoints;
        if (this.active[nextIdx]) {
          const np = this.points[nextIdx];
          _tangent.set(np.x - p.x, np.y - p.y, np.z - p.z);
        } else {
          _tangent.set(0, 1, 0);
        }
      }
      if (_tangent.lengthSq() < 0.00001) _tangent.set(0, 0, 1);
      _tangent.normalize();

      // Billboard ribbon perpendicular to view vector
      _toCam.subVectors(camPos, p).normalize();
      _side.crossVectors(_tangent, _toCam);
      if (_side.lengthSq() < 0.0001) _side.set(1, 0, 0);
      _side.normalize().multiplyScalar(width);

      const vBase = segs * 6;
      this.positions[vBase] = p.x - _side.x;
      this.positions[vBase + 1] = p.y - _side.y;
      this.positions[vBase + 2] = p.z - _side.z;
      this.positions[vBase + 3] = p.x + _side.x;
      this.positions[vBase + 4] = p.y + _side.y;
      this.positions[vBase + 5] = p.z + _side.z;

      const aBase = segs * 2;
      const fade = lifeFrac * lifeFrac;
      this.alphas[aBase] = fade;
      this.alphas[aBase + 1] = fade;

      prevX = p.x;
      prevY = p.y;
      prevZ = p.z;
      hasPrev = true;
      segs++;
    }

    if (segs >= 2) {
      this.geo.setDrawRange(0, (segs - 1) * 6);
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aAlpha.needsUpdate = true;
    } else {
      this.geo.setDrawRange(0, 0);
    }
  }

  public dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

/**
 * Non-camera-facing true 3D sword slash ribbon spanning EXACT blade base -> tip!
 * Zero billboarding: lies strictly along the swept 3D blade plane and shrinks
 * automatically whenever blade segments snap off!
 */
export class BladeArcTrail {
  public readonly mesh: THREE.Mesh;
  private readonly maxPoints: number;
  private readonly maxAge: number;
  private readonly basePts: THREE.Vector3[];
  private readonly tipPts: THREE.Vector3[];
  private readonly ages: Float32Array;
  private readonly active: Uint8Array;
  private readonly positions: Float32Array;
  private readonly alphas: Float32Array;
  private readonly edges: Float32Array; // 0 = base (hilt), 1 = sharp tip
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.ShaderMaterial;
  private sampleAccum = 0;
  private count = 0;
  private headIdx = 0;

  constructor(options: {
    maxPoints?: number;
    maxAge?: number;
    baseColor?: string;
    tipColor?: string;
    opacity?: number;
  }) {
    this.maxPoints = options.maxPoints ?? 36;
    this.maxAge = options.maxAge ?? 0.22;

    this.basePts = Array.from({ length: this.maxPoints }, () => new THREE.Vector3());
    this.tipPts = Array.from({ length: this.maxPoints }, () => new THREE.Vector3());
    this.ages = new Float32Array(this.maxPoints);
    this.active = new Uint8Array(this.maxPoints);

    this.positions = new Float32Array(this.maxPoints * 2 * 3);
    this.alphas = new Float32Array(this.maxPoints * 2);
    this.edges = new Float32Array(this.maxPoints * 2);

    const indices: number[] = [];
    for (let i = 0; i < this.maxPoints - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    this.geo.setAttribute('aEdge', new THREE.BufferAttribute(this.edges, 1));
    this.geo.setIndex(indices);
    this.geo.setDrawRange(0, 0);

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uBaseColor: { value: new THREE.Color(options.baseColor ?? '#38bdf8') },
        uTipColor: { value: new THREE.Color(options.tipColor ?? '#e0f2fe') },
        uOpacity: { value: options.opacity ?? 0.85 },
      },
      vertexShader: `
        attribute float aAlpha;
        attribute float aEdge;
        varying float vAlpha;
        varying float vEdge;
        void main() {
          vAlpha = aAlpha;
          vEdge = aEdge;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uBaseColor;
        uniform vec3 uTipColor;
        uniform float uOpacity;
        varying float vAlpha;
        varying float vEdge;
        void main() {
          // Bright razor sky-blue edge tapering softly toward hilt base
          float edgeFade = mix(0.22, 1.0, vEdge);
          float a = vAlpha * edgeFade * uOpacity;
          if (a < 0.01) discard;
          vec3 col = mix(uBaseColor, uTipColor, smoothstep(0.45, 1.0, vEdge));
          gl_FragColor = vec4(col, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  public clear() {
    this.count = 0;
    this.headIdx = 0;
    this.active.fill(0);
    this.geo.setDrawRange(0, 0);
  }

  public setColors(baseColor: string, tipColor: string, opacity?: number) {
    this.mat.uniforms.uBaseColor.value.set(baseColor);
    this.mat.uniforms.uTipColor.value.set(tipColor);
    if (opacity !== undefined) this.mat.uniforms.uOpacity.value = opacity;
  }

  public update(dt: number, emitting: boolean, basePos: THREE.Vector3, tipPos: THREE.Vector3) {
    for (let i = 0; i < this.maxPoints; i++) {
      if (!this.active[i]) continue;
      this.ages[i] += dt;
      if (this.ages[i] >= this.maxAge) this.active[i] = 0;
    }

    this.sampleAccum += dt;
    if (emitting) {
      if (this.count === 0 || this.sampleAccum >= 0.008) {
        this.sampleAccum = 0;
        this.headIdx = (this.headIdx + 1) % this.maxPoints;
        this.basePts[this.headIdx].copy(basePos);
        this.tipPts[this.headIdx].copy(tipPos);
        this.ages[this.headIdx] = 0;
        this.active[this.headIdx] = 1;
        this.count = Math.min(this.count + 1, this.maxPoints);
      } else {
        this.basePts[this.headIdx].copy(basePos);
        this.tipPts[this.headIdx].copy(tipPos);
        this.ages[this.headIdx] = 0;
      }
    }

    let segs = 0;
    for (let step = 0; step < this.count; step++) {
      const idx = (this.headIdx - step + this.maxPoints) % this.maxPoints;
      if (!this.active[idx]) break;
      const bp = this.basePts[idx];
      const tp = this.tipPts[idx];
      const lifeFrac = Math.max(0, 1 - this.ages[idx] / this.maxAge);
      const fade = lifeFrac * lifeFrac;

      const vBase = segs * 6;
      this.positions[vBase] = bp.x;
      this.positions[vBase + 1] = bp.y;
      this.positions[vBase + 2] = bp.z;
      this.positions[vBase + 3] = tp.x;
      this.positions[vBase + 4] = tp.y;
      this.positions[vBase + 5] = tp.z;

      const aBase = segs * 2;
      this.alphas[aBase] = fade;
      this.alphas[aBase + 1] = fade;
      this.edges[aBase] = 0.0;
      this.edges[aBase + 1] = 1.0;

      segs++;
    }

    if (segs >= 2) {
      this.geo.setDrawRange(0, (segs - 1) * 6);
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aAlpha.needsUpdate = true;
      this.geo.attributes.aEdge.needsUpdate = true;
    } else {
      this.geo.setDrawRange(0, 0);
    }
  }

  public dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

/** Rich layered wispy billowing steam puff texture (zero cube look, true volume!) */
export function createSoftSmokeTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Soft shaded outer rim lobes for 3D cloud thickness
  const outerLobes = [
    { x: 64, y: 72, r: 52, a: 0.34, col: '205, 214, 224' },
    { x: 46, y: 66, r: 42, a: 0.32, col: '214, 222, 232' },
    { x: 82, y: 64, r: 40, a: 0.3, col: '214, 222, 232' },
    { x: 56, y: 46, r: 38, a: 0.36, col: '245, 248, 252' },
    { x: 76, y: 48, r: 36, a: 0.34, col: '245, 248, 252' },
  ];
  for (const l of outerLobes) {
    const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
    g.addColorStop(0.0, `rgba(${l.col}, ${l.a})`);
    g.addColorStop(0.55, `rgba(${l.col}, ${l.a * 0.45})`);
    g.addColorStop(1.0, `rgba(${l.col}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp bright white steam core puffs for unmistakable AoT gas bursts
  const coreLobes = [
    { x: 64, y: 60, r: 38, a: 0.72 },
    { x: 52, y: 58, r: 28, a: 0.56 },
    { x: 75, y: 60, r: 26, a: 0.52 },
  ];
  for (const l of coreLobes) {
    const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
    g.addColorStop(0.0, `rgba(255, 255, 255, ${l.a})`);
    g.addColorStop(0.42, `rgba(244, 248, 252, ${l.a * 0.52})`);
    g.addColorStop(1.0, 'rgba(225, 232, 240, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft warm spark glow dot sprite texture (zero cube look!) */
export function createSoftSparkTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255, 252, 220, 1)');
  g.addColorStop(0.3, 'rgba(255, 198, 72, 0.9)');
  g.addColorStop(0.7, 'rgba(245, 130, 32, 0.28)');
  g.addColorStop(1.0, 'rgba(245, 130, 32, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Sharp jagged turbulent RPG flame texture (white-hot core -> molten gold -> licking fiery crimson tongues) */
export function createRealFireTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Paint organic curling flame wisps radially using stretched elliptical petals
  const cx = 64;
  const cy = 64;
  const tongues = 13;
  for (let i = 0; i < tongues; i++) {
    const ang = (i / tongues) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.18);
    const len = 36 + (i % 3) * 10;
    const width = 15 + (i % 2) * 6;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const g = ctx.createRadialGradient(len * 0.25, 0, 2, len * 0.35, 0, len);
    g.addColorStop(0.0, 'rgba(255, 224, 120, 0.85)');
    g.addColorStop(0.32, 'rgba(255, 118, 22, 0.72)');
    g.addColorStop(0.68, 'rgba(196, 36, 8, 0.42)');
    g.addColorStop(1.0, 'rgba(60, 8, 2, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(len * 0.24, 0, len * 0.76, width, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Hot swirling golden-orange inner body
  const midLobes = [
    { x: 64, y: 60, r: 36, a: 0.92 },
    { x: 52, y: 52, r: 24, a: 0.8 },
    { x: 76, y: 54, r: 22, a: 0.78 },
    { x: 60, y: 74, r: 22, a: 0.7 },
    { x: 64, y: 42, r: 20, a: 0.76 },
  ];
  for (const l of midLobes) {
    const g = ctx.createRadialGradient(l.x, l.y, 1, l.x, l.y, l.r);
    g.addColorStop(0.0, `rgba(255, 250, 205, ${l.a})`);
    g.addColorStop(0.38, `rgba(255, 174, 42, ${l.a * 0.85})`);
    g.addColorStop(0.75, `rgba(255, 76, 12, ${l.a * 0.4})`);
    g.addColorStop(1.0, 'rgba(180, 28, 6, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Blinding incandescent detonation core
  const core = ctx.createRadialGradient(64, 62, 1, 64, 62, 24);
  core.addColorStop(0.0, 'rgba(255, 255, 252, 1)');
  core.addColorStop(0.42, 'rgba(255, 240, 158, 0.85)');
  core.addColorStop(1.0, 'rgba(255, 156, 30, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(64, 62, 24, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Heavy volumetric billowing black/charcoal smoke texture with sculpted sunlit 3D billow rims */
export function createRealSmokeTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Sculpted dense soot cloud lobes
  const base = [
    { x: 64, y: 74, r: 52, a: 0.8, col: '18, 20, 25' },
    { x: 38, y: 68, r: 42, a: 0.75, col: '22, 24, 30' },
    { x: 90, y: 66, r: 40, a: 0.74, col: '20, 22, 28' },
    { x: 48, y: 44, r: 38, a: 0.7, col: '32, 36, 44' },
    { x: 80, y: 46, r: 36, a: 0.68, col: '28, 32, 39' },
    { x: 64, y: 32, r: 30, a: 0.62, col: '44, 48, 56' },
    { x: 64, y: 60, r: 38, a: 0.82, col: '24, 26, 32' },
  ];
  for (const l of base) {
    const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
    g.addColorStop(0.0, `rgba(${l.col}, ${l.a})`);
    g.addColorStop(0.55, `rgba(${l.col}, ${l.a * 0.72})`);
    g.addColorStop(1.0, `rgba(${l.col}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sunlit upper billow highlights so smoke reads as thick cauliflower clouds
  const rim = [
    { x: 56, y: 36, r: 28, a: 0.44 },
    { x: 78, y: 40, r: 23, a: 0.36 },
    { x: 42, y: 50, r: 21, a: 0.3 },
    { x: 68, y: 52, r: 18, a: 0.22 },
  ];
  for (const l of rim) {
    const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
    g.addColorStop(0.0, `rgba(138, 144, 154, ${l.a})`);
    g.addColorStop(0.55, `rgba(74, 79, 88, ${l.a * 0.48})`);
    g.addColorStop(1.0, 'rgba(26, 28, 34, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Dramatic electric blue-cyan-emerald Thunder Spear plasma flare with licking jets & star spikes */
export function createBlueFlameTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = 64;
  const cy = 64;

  // Jagged electric plasma tongues (vibrant royal-blue -> cyan -> emerald tips)
  const jets = 12;
  for (let i = 0; i < jets; i++) {
    const ang = (i / jets) * Math.PI * 2 + (i % 2 === 0 ? 0.08 : -0.12);
    const len = 38 + (i % 3) * 9;
    const width = i % 2 === 0 ? 11 : 17;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const g = ctx.createRadialGradient(len * 0.2, 0, 1, len * 0.3, 0, len);
    g.addColorStop(0.0, 'rgba(220, 252, 255, 0.9)');
    g.addColorStop(0.32, 'rgba(34, 211, 238, 0.78)');
    g.addColorStop(0.68, i % 3 === 0 ? 'rgba(16, 185, 129, 0.48)' : 'rgba(29, 78, 216, 0.5)');
    g.addColorStop(1.0, 'rgba(6, 78, 130, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(len * 0.22, 0, len * 0.78, width, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crisp 4-point hyper-bright optical plasma flare cross
  for (const ang of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
    const isMajor = ang === 0 || ang === Math.PI / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const rx = isMajor ? 58 : 34;
    const ry = isMajor ? 5.5 : 3.2;
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, rx);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
    g.addColorStop(0.35, 'rgba(125, 249, 255, 0.72)');
    g.addColorStop(1.0, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Blinding white-cyan ionized center
  const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, 24);
  core.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  core.addColorStop(0.38, 'rgba(165, 243, 252, 0.92)');
  core.addColorStop(0.76, 'rgba(14, 165, 233, 0.45)');
  core.addColorStop(1.0, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Razor-sharp electric blue-white star spark texture for Thunder Spear charge & ignition showers */
export function createElectricSparkTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = 32;
  const cy = 32;
  // Bright elongated streak spikes
  for (const [rx, ry, ang] of [
    [29, 3.2, 0],
    [29, 3.2, Math.PI / 2],
    [16, 2.0, Math.PI / 4],
    [16, 2.0, -Math.PI / 4],
  ]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const g = ctx.createRadialGradient(0, 0, 0.5, 0, 0, rx);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.35, 'rgba(103, 232, 249, 0.85)');
    g.addColorStop(1.0, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const halo = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, 18);
  halo.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  halo.addColorStop(0.35, 'rgba(56, 189, 248, 0.85)');
  halo.addColorStop(0.7, 'rgba(16, 185, 129, 0.25)');
  halo.addColorStop(1.0, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Custom GLSL animated turbulent rocket flame plume ShaderMaterial!
 * Produces roaring licking flames, pulsing supersonic Mach shock diamonds,
 * and Fresnel-softened glowing edges (never looks like a hard plastic cone).
 */
export function createFlamePlumeMaterial(palette: 'outer' | 'inner'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uIsInner: { value: palette === 'inner' ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      uniform float uTime;
      uniform float uIntensity;
      void main() {
        vUv = uv;
        // Organic flickering ripple expanding down the exhaust tail (vUv.y = 1 near nozzle, 0 at tail tip)
        float tail = 1.0 - uv.y;
        float wobble = sin(uTime * 52.0 - tail * 14.0 + position.x * 9.0) * 0.14 * tail * uIntensity;
        float flutter = cos(uTime * 68.0 - tail * 22.0 + position.z * 9.0) * 0.11 * tail;
        vec3 displaced = position;
        displaced.x += wobble + flutter * 0.5;
        displaced.y += wobble * 0.5 - flutter;
        // Gently breathe radius with Mach waves
        float breath = 1.0 + sin(uTime * 44.0 - tail * 18.0) * 0.16 * tail;
        displaced.xy *= mix(1.0, breath, clamp(tail * 1.4, 0.0, 1.0));
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vViewPos = -mvPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uIsInner;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // vUv.y = 1 near spear nozzle, 0 at far tail tip
        float axial = 1.0 - vUv.y;
        float scroll1 = noise(vec2(vUv.x * 7.5, axial * 5.0 - uTime * 11.0));
        float scroll2 = noise(vec2(vUv.x * 13.0 + 3.1, axial * 9.5 - uTime * 17.5));
        float turb = scroll1 * 0.62 + scroll2 * 0.38;

        // Supersonic pulsing Mach shock diamonds down the core!
        float diamonds = pow(max(0.0, sin(axial * 24.0 - uTime * 22.0)), 4.0) * (1.0 - axial);

        // Soft silhouette fade so edges glow like gas instead of a rigid cone
        vec3 V = normalize(vViewPos);
        float rim = abs(dot(normalize(vNormal), V));
        float edgeFade = smoothstep(0.02, 0.55, rim);

        // Taper smoothly toward tail tip with ragged flame breakup
        float tailMask = smoothstep(0.0, 0.92, vUv.y + (turb - 0.5) * 0.42);
        float nozzleFade = smoothstep(0.0, 0.12, axial + 0.05);
        float alpha = edgeFade * tailMask * nozzleFade * (0.68 + turb * 0.42) * clamp(uIntensity, 0.0, 1.4);
        if (alpha < 0.02) discard;

        vec3 col;
        if (uIsInner > 0.5) {
          // Blinding white-cyan plasma core with electric diamond flashes
          vec3 cHot = vec3(1.0, 1.0, 1.0);
          vec3 cMid = vec3(0.32, 0.95, 1.0);
          vec3 cTip = vec3(0.06, 0.85, 0.62);
          col = mix(cHot, cMid, smoothstep(0.08, 0.62, axial));
          col = mix(col, cTip, smoothstep(0.55, 0.98, axial + (turb - 0.5) * 0.2));
          col += vec3(0.45, 0.78, 1.0) * diamonds * 0.9;
        } else {
          // Outer electric royal-blue -> turquoise -> emerald plasma sheath
          vec3 cNozzle = vec3(0.65, 0.96, 1.0);
          vec3 cMid = vec3(0.06, 0.58, 1.0);
          vec3 cTail = vec3(0.06, 0.86, 0.58);
          col = mix(cNozzle, cMid, smoothstep(0.05, 0.45, axial));
          col = mix(col, cTail, smoothstep(0.42, 0.95, axial + (turb - 0.5) * 0.28));
          col += vec3(0.18, 0.85, 0.95) * diamonds * 0.55;
        }

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Custom Fresnel incandescent shockwave dome ShaderMaterial for RPG detonations!
 * Renders a blazing white-gold rim & molten orange heat shell that burns away cleanly.
 */
export function createShockDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0.0 },
      uOpacity: { value: 1.0 },
      uColorHot: { value: new THREE.Color('#fff9d6') },
      uColorEdge: { value: new THREE.Color('#ff6b14') },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      uniform float uProgress;
      uniform float uOpacity;
      uniform vec3 uColorHot;
      uniform vec3 uColorEdge;
      void main() {
        vec3 V = normalize(vViewPos);
        float ndv = abs(dot(normalize(vNormal), V));
        float fresnel = pow(1.0 - ndv, 2.2);
        // Starts as blinding solid core sphere, transitions into scorching hollow blast shell!
        float coreFill = (1.0 - smoothstep(0.0, 0.52, uProgress)) * 0.92;
        float shell = clamp(coreFill + fresnel * 1.15, 0.0, 1.0);
        vec3 col = mix(uColorHot, uColorEdge, smoothstep(0.15, 0.85, fresnel + uProgress * 0.45));
        float a = shell * uOpacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Clean, thin, feathered radial shockwave pressure ring ShaderMaterial.
 * Unlike a 3D TorusGeometry (which turns into a thick solid donut when scaled up),
 * this stays razor-crisp and thins smoothly as it expands — even when spammed!
 */
export function createShockRingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0.0 },
      uOpacity: { value: 0.0 },
      uColor: { value: new THREE.Color('#ffffff') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uProgress;
      uniform float uOpacity;
      uniform vec3 uColor;
      void main() {
        vec2 centered = (vUv - 0.5) * 2.0;
        float r = length(centered);
        if (r > 1.0) discard;

        // Ring radius rides close to outer edge (0.94) so mesh scale directly controls blast size.
        float angle = atan(centered.y, centered.x);
        float ripple = sin(angle * 10.0) * 0.008 + sin(angle * 18.0 + 1.3) * 0.004;
        float edge = 0.91 + ripple * (1.0 - uProgress);

        // Thins gracefully as the wave expands outward (never chunky!).
        float innerWidth = mix(0.16, 0.055, uProgress);
        float outerWidth = 0.032;

        float trail = smoothstep(edge - innerWidth, edge, r);
        float front = 1.0 - smoothstep(edge, edge + outerWidth, r);
        float ring = trail * front;

        // Subtle bright shock-front rim highlight.
        float rim = smoothstep(edge - 0.025, edge, r) * front;
        vec3 col = mix(uColor, vec3(1.0), rim * 0.35);

        float a = ring * uOpacity;
        if (a < 0.008) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
