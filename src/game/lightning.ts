import * as THREE from 'three';

const _dir = new THREE.Vector3();
const _perp1 = new THREE.Vector3();
const _perp2 = new THREE.Vector3();
const _upRef = new THREE.Vector3(0, 1, 0);
const _altRef = new THREE.Vector3(1, 0, 0);
const _segStart = new THREE.Vector3();
const _segEnd = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _side = new THREE.Vector3();
const _viewDir = new THREE.Vector3();

interface Bolt {
  age: number;
  life: number;
  coreMesh: THREE.Mesh;
  glowMesh: THREE.Mesh;
  coreMat: THREE.ShaderMaterial;
  glowMat: THREE.ShaderMaterial;
  baseWidth: number;
  points: THREE.Vector3[];
  jitterSeed: number;
  reJitterTimer: number;
  isSkyPillar: boolean;
}

function makeBoltShader(isCore: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uColorCore: { value: new THREE.Color('#fffdf2') },
      uColorGlow: { value: new THREE.Color(isCore ? '#ffdf6b' : '#f59e0b') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColorCore;
      uniform vec3 uColorGlow;
      varying vec2 vUv;

      void main() {
        float across = abs(vUv.x - 0.5) * 2.0;
        float core = pow(max(0.0, 1.0 - across), ${isCore ? '2.4' : '1.4'});
        float endFade = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        float pulse = 0.78 + 0.22 * sin(vUv.y * 28.0 - uTime * 55.0);
        float alpha = core * endFade * pulse * uOpacity;
        vec3 col = mix(uColorGlow, uColorCore, pow(core, 1.8));
        gl_FragColor = vec4(col * (1.25 + core * 0.85), alpha);
      }
    `,
  });
}

/** Build a smooth jagged polyline between two 3D points via midpoint displacement. */
function buildJaggedPoints(
  from: THREE.Vector3,
  to: THREE.Vector3,
  segments: number,
  jitter: number
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = new Array(segments + 1);
  _dir.subVectors(to, from);
  const len = _dir.length();
  if (len < 0.001) {
    for (let i = 0; i <= segments; i++) pts[i] = from.clone();
    return pts;
  }
  _dir.divideScalar(len);
  const ref = Math.abs(_dir.dot(_upRef)) > 0.92 ? _altRef : _upRef;
  _perp1.crossVectors(_dir, ref).normalize();
  _perp2.crossVectors(_dir, _perp1).normalize();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(from, to, t);
    if (i > 0 && i < segments) {
      const env = Math.sin(t * Math.PI);
      const sharp = (Math.random() - 0.5) * 2.0 * jitter * env;
      const side = (Math.random() - 0.5) * 2.0 * jitter * env;
      // Add secondary high-frequency kink
      const kink = (i % 2 === 0 ? 1 : -1) * jitter * 0.22 * env * Math.random();
      p.addScaledVector(_perp1, sharp + kink);
      p.addScaledVector(_perp2, side);
    }
    pts[i] = p;
  }
  return pts;
}

/** Write a camera-facing tapered ribbon strip from polyline points directly into a BufferGeometry. */
function writeRibbonGeometry(
  geo: THREE.BufferGeometry,
  pts: THREE.Vector3[],
  width: number,
  camPos: THREE.Vector3,
  taperEnds: boolean
) {
  const n = pts.length;
  const vertCount = n * 2;
  let posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  let uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!posAttr || !uvAttr || posAttr.count !== vertCount) {
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    posAttr = new THREE.BufferAttribute(positions, 3);
    uvAttr = new THREE.BufferAttribute(uvs, 2);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('uv', uvAttr);
    geo.setIndex(indices);
  }

  const posArr = posAttr.array as Float32Array;
  const uvArr = uvAttr.array as Float32Array;

  for (let i = 0; i < n; i++) {
    const curr = pts[i];
    if (i === 0) _tangent.subVectors(pts[1], curr);
    else if (i === n - 1) _tangent.subVectors(curr, pts[n - 2]);
    else _tangent.subVectors(pts[i + 1], pts[i - 1]);
    if (_tangent.lengthSq() < 1e-6) _tangent.set(0, 1, 0);
    _tangent.normalize();

    _viewDir.subVectors(camPos, curr);
    if (_viewDir.lengthSq() < 1e-6) _viewDir.set(0, 0, 1);
    _viewDir.normalize();

    _side.crossVectors(_tangent, _viewDir);
    if (_side.lengthSq() < 1e-6) _side.set(1, 0, 0);
    _side.normalize();

    const v = i / (n - 1);
    const profile = taperEnds ? Math.pow(Math.sin(v * Math.PI), 0.35) * 0.8 + 0.2 : 1.0;
    const halfW = width * 0.5 * profile;

    const idx = i * 6;
    posArr[idx] = curr.x - _side.x * halfW;
    posArr[idx + 1] = curr.y - _side.y * halfW;
    posArr[idx + 2] = curr.z - _side.z * halfW;
    posArr[idx + 3] = curr.x + _side.x * halfW;
    posArr[idx + 4] = curr.y + _side.y * halfW;
    posArr[idx + 5] = curr.z + _side.z * halfW;

    const uvIdx = i * 4;
    uvArr[uvIdx] = 0;
    uvArr[uvIdx + 1] = v;
    uvArr[uvIdx + 2] = 1;
    uvArr[uvIdx + 3] = v;
  }

  posAttr.needsUpdate = true;
  uvAttr.needsUpdate = true;
  geo.computeBoundingSphere();
}

/**
 * Advanced multi-layer procedural AoT golden lightning system:
 * - Fractal midpoint-displacement jagged bolts with recursive secondary branches
 * - Dual-layer additive GLSL shaders (blinding white core + incandescent amber plasma halo)
 * - Live rapid re-jittering for authentic crackling electricity
 */
export class TitanLightningSystem {
  public readonly group = new THREE.Group();
  private bolts: Bolt[] = [];
  private time = 0;

  constructor(private readonly maxBolts = 64) {
    this.group.frustumCulled = false;
  }

  public spawnArc(
    from: THREE.Vector3,
    to: THREE.Vector3,
    options: {
      width?: number;
      jitter?: number;
      segments?: number;
      branches?: number;
      life?: number;
      colorGlow?: string;
      isSkyPillar?: boolean;
    } = {}
  ) {
    const width = options.width ?? 0.22;
    const jitter = options.jitter ?? Math.min(1.4, from.distanceTo(to) * 0.18);
    const segments = options.segments ?? 10;
    const branches = options.branches ?? 0;
    const life = options.life ?? 0.16;
    const isSkyPillar = options.isSkyPillar ?? false;

    const pts = buildJaggedPoints(from, to, segments, jitter);
    this.pushBolt(pts, width, life, options.colorGlow ?? '#f59e0b', isSkyPillar);

    // Recursive branching forks off random intermediate vertices!
    for (let b = 0; b < branches; b++) {
      const idx = 1 + Math.floor(Math.random() * Math.max(1, pts.length - 3));
      const root = pts[idx];
      _segStart.copy(root);
      const len = from.distanceTo(to) * (0.28 + Math.random() * 0.36);
      const next = pts[Math.min(pts.length - 1, idx + 1)];
      _tangent.subVectors(next, root).normalize();
      _segEnd.set(
        root.x + (_tangent.x + (Math.random() - 0.5) * 1.65) * len,
        root.y + (_tangent.y + (Math.random() - 0.5) * 1.2) * len,
        root.z + (_tangent.z + (Math.random() - 0.5) * 1.65) * len
      );
      if (_segEnd.y < 0.05) _segEnd.y = 0.05;
      const bPts = buildJaggedPoints(_segStart, _segEnd, Math.max(4, Math.floor(segments * 0.6)), jitter * 0.55);
      this.pushBolt(bPts, width * 0.52, life * 0.85, options.colorGlow ?? '#fbbf24', isSkyPillar);
    }
  }

  /** Massive towering sky-to-ground golden lightning pillar + wild radial ground arcs! */
  public spawnSkyStrike(target: THREE.Vector3, skyHeight = 250, life = 0.68) {
    const top = new THREE.Vector3(
      target.x + (Math.random() - 0.5) * 14,
      target.y + skyHeight,
      target.z + (Math.random() - 0.5) * 14
    );
    // Primary thick core pillar
    this.spawnArc(top, target, {
      width: 5.8,
      jitter: 9.5,
      segments: 22,
      branches: 6,
      life,
      colorGlow: '#ffae00',
      isSkyPillar: true,
    });
    // Twin secondary intertwined lightning strands
    for (let s = 0; s < 3; s++) {
      const offTop = top.clone().add(new THREE.Vector3((Math.random() - 0.5) * 16, 0, (Math.random() - 0.5) * 16));
      const offBot = target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4.5, 0, (Math.random() - 0.5) * 4.5));
      this.spawnArc(offTop, offBot, {
        width: 2.4,
        jitter: 14,
        segments: 18,
        branches: 3,
        life: life * (0.7 + Math.random() * 0.25),
        colorGlow: '#ffd24d',
        isSkyPillar: true,
      });
    }
    // Wild ground-crawling forks shooting outward from impact
    for (let g = 0; g < 8; g++) {
      const ang = (g / 8) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const dist = 16 + Math.random() * 24;
      const end = new THREE.Vector3(
        target.x + Math.cos(ang) * dist,
        target.y + 0.3 + Math.random() * 5.5,
        target.z + Math.sin(ang) * dist
      );
      this.spawnArc(target.clone().add(new THREE.Vector3(0, 1.2, 0)), end, {
        width: 0.95,
        jitter: 3.4,
        segments: 10,
        branches: 1,
        life: life * 0.72,
        colorGlow: '#f59e0b',
        isSkyPillar: true,
      });
    }
  }

  private pushBolt(
    points: THREE.Vector3[],
    baseWidth: number,
    life: number,
    colorGlow: string,
    isSkyPillar: boolean
  ) {
    while (this.bolts.length >= this.maxBolts) {
      const old = this.bolts.shift()!;
      this.disposeBolt(old);
    }

    const coreGeo = new THREE.BufferGeometry();
    const glowGeo = new THREE.BufferGeometry();
    const coreMat = makeBoltShader(true);
    const glowMat = makeBoltShader(false);
    coreMat.uniforms.uColorGlow.value.set(colorGlow);
    glowMat.uniforms.uColorGlow.value.set(colorGlow);

    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    coreMesh.frustumCulled = false;
    glowMesh.frustumCulled = false;
    coreMesh.renderOrder = 12;
    glowMesh.renderOrder = 11;

    this.group.add(glowMesh, coreMesh);

    this.bolts.push({
      age: 0,
      life,
      coreMesh,
      glowMesh,
      coreMat,
      glowMat,
      baseWidth,
      points,
      jitterSeed: Math.random() * 100,
      reJitterTimer: 0.045,
      isSkyPillar,
    });
  }

  private disposeBolt(b: Bolt) {
    this.group.remove(b.coreMesh, b.glowMesh);
    b.coreMesh.geometry.dispose();
    b.glowMesh.geometry.dispose();
    b.coreMat.dispose();
    b.glowMat.dispose();
  }

  public update(dt: number, camPos: THREE.Vector3) {
    this.time += dt;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.age += dt;
      if (b.age >= b.life) {
        this.disposeBolt(b);
        this.bolts.splice(i, 1);
        continue;
      }

      // Micro-crackle jitter on active bolts!
      b.reJitterTimer -= dt;
      if (b.reJitterTimer <= 0 && b.points.length > 2) {
        b.reJitterTimer = b.isSkyPillar ? 0.04 : 0.032;
        const amp = b.isSkyPillar ? 0.85 : 0.08;
        for (let k = 1; k < b.points.length - 1; k++) {
          b.points[k].x += (Math.random() - 0.5) * amp;
          b.points[k].y += (Math.random() - 0.5) * amp * 0.5;
          b.points[k].z += (Math.random() - 0.5) * amp;
        }
      }

      const p = b.age / b.life;
      const flicker = Math.sin(this.time * 90 + b.jitterSeed) > -0.65 ? 1.0 : 0.45;
      const fade = Math.pow(1 - p, 1.3) * flicker;

      b.coreMat.uniforms.uTime.value = this.time;
      b.coreMat.uniforms.uOpacity.value = Math.min(1, fade * 1.25);
      b.glowMat.uniforms.uTime.value = this.time;
      b.glowMat.uniforms.uOpacity.value = fade * 0.72;

      const widthMul = b.isSkyPillar ? 1.0 - p * 0.45 : 1.0 - p * 0.35;
      writeRibbonGeometry(b.coreMesh.geometry, b.points, b.baseWidth * 0.45 * widthMul, camPos, !b.isSkyPillar);
      writeRibbonGeometry(b.glowMesh.geometry, b.points, b.baseWidth * 1.85 * widthMul, camPos, !b.isSkyPillar);
    }
  }

  public clear() {
    for (let i = 0; i < this.bolts.length; i++) {
      this.disposeBolt(this.bolts[i]);
    }
    this.bolts.length = 0;
  }

  public dispose() {
    this.clear();
  }
}
