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
const _tmpTop = new THREE.Vector3();
const _tmpBot = new THREE.Vector3();
const _tmpForkA = new THREE.Vector3();
const _tmpForkB = new THREE.Vector3();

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
      uColorCore: { value: new THREE.Color('#fffef0') },
      uColorGlow: { value: new THREE.Color(isCore ? '#ffe26a' : '#ffae00') },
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
        float core = pow(max(0.0, 1.0 - across), ${isCore ? '2.2' : '1.25'});
        float endFade = smoothstep(0.0, 0.04, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        float surge = 0.72 + 0.28 * sin(vUv.y * 34.0 - uTime * 75.0);
        float alpha = core * endFade * surge * uOpacity;
        vec3 col = mix(uColorGlow, uColorCore, pow(core, 1.7));
        gl_FragColor = vec4(col * (1.45 + core * 1.15), alpha);
      }
    `,
  });
}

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
      const kink = (i % 2 === 0 ? 1 : -1) * jitter * 0.28 * env * Math.random();
      p.addScaledVector(_perp1, sharp + kink);
      p.addScaledVector(_perp2, side);
    }
    pts[i] = p;
  }
  return pts;
}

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
 * Advanced AoT Golden Lightning & Continuous Animated Sky Pillar System:
 * - Sustained animated sky-to-player thunder pillar with glowing volumetric yellow sheath
 * - Ground halo glow disc that blazes golden during the entire transformation
 * - Rapid continuous re-striking jagged bolts + recursive branching arcs
 */
export class TitanLightningSystem {
  public readonly group = new THREE.Group();
  private bolts: Bolt[] = [];
  private time = 0;

  // Sustained continuous animated golden sky beam & glow halo
  private pillarOuter: THREE.Mesh;
  private pillarCore: THREE.Mesh;
  private pillarOuterMat: THREE.ShaderMaterial;
  private pillarCoreMat: THREE.ShaderMaterial;
  private groundGlow: THREE.Mesh;
  private groundGlowMat: THREE.ShaderMaterial;
  private pillarActive = false;
  private pillarIntensity = 0;
  private pillarTarget = new THREE.Vector3();
  private pillarHeight = 290;
  private pillarArcTimer = 0;
  private pillarGeoOuter: THREE.CylinderGeometry;
  private pillarGeoCore: THREE.CylinderGeometry;
  private groundGlowGeo: THREE.CircleGeometry;

  constructor(private readonly maxBolts = 84) {
    this.group.frustumCulled = false;

    this.pillarGeoOuter = new THREE.CylinderGeometry(10.5, 16.5, 1, 20, 1, true);
    this.pillarGeoOuter.translate(0, 0.5, 0);
    this.pillarGeoCore = new THREE.CylinderGeometry(3.2, 5.2, 1, 16, 1, true);
    this.pillarGeoCore.translate(0, 0.5, 0);

    const makePillarMat = (isCore: boolean) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0 },
          uColorLow: { value: new THREE.Color(isCore ? '#fffef0' : '#ffba08') },
          uColorHigh: { value: new THREE.Color(isCore ? '#ffe169' : '#f59e0b') },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vNormal = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mv.xyz;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uIntensity;
          uniform vec3 uColorLow;
          uniform vec3 uColorHigh;
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewPos;

          void main() {
            vec3 n = normalize(vNormal);
            vec3 v = normalize(vViewPos);
            float rim = abs(dot(n, v));
            float core = pow(rim, ${isCore ? '1.3' : '2.1'});
            float flow = 0.65 + 0.35 * sin(vUv.y * 42.0 + uTime * 38.0) * sin(vUv.x * 22.0 - uTime * 18.0);
            float strobe = 0.78 + 0.22 * sin(uTime * 68.0);
            float vFade = smoothstep(1.0, 0.85, vUv.y);
            float baseBoost = 1.0 + 0.85 * smoothstep(0.18, 0.0, vUv.y);
            vec3 col = mix(uColorHigh, uColorLow, core * 0.85);
            float alpha = core * flow * strobe * vFade * uIntensity * ${isCore ? '0.92' : '0.48'} * baseBoost;
            gl_FragColor = vec4(col * (1.2 + core * 0.8), clamp(alpha, 0.0, 1.0));
          }
        `,
      });

    this.pillarOuterMat = makePillarMat(false);
    this.pillarCoreMat = makePillarMat(true);
    this.pillarOuter = new THREE.Mesh(this.pillarGeoOuter, this.pillarOuterMat);
    this.pillarCore = new THREE.Mesh(this.pillarGeoCore, this.pillarCoreMat);
    this.pillarOuter.visible = false;
    this.pillarCore.visible = false;
    this.pillarOuter.frustumCulled = false;
    this.pillarCore.frustumCulled = false;
    this.pillarOuter.renderOrder = 9;
    this.pillarCore.renderOrder = 10;

    this.groundGlowGeo = new THREE.CircleGeometry(34, 32);
    this.groundGlowGeo.rotateX(-Math.PI / 2);
    this.groundGlowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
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
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float d = length(vUv - vec2(0.5)) * 2.0;
          float glow = pow(max(0.0, 1.0 - d), 1.9);
          float ring = exp(-pow((d - (0.35 + 0.12 * sin(uTime * 18.0))) * 9.0, 2.0)) * 0.6;
          vec3 col = mix(vec3(1.0, 0.68, 0.08), vec3(1.0, 0.98, 0.85), glow);
          float a = (glow * 0.72 + ring) * uIntensity;
          gl_FragColor = vec4(col * 1.4, clamp(a, 0.0, 1.0));
        }
      `,
    });
    this.groundGlow = new THREE.Mesh(this.groundGlowGeo, this.groundGlowMat);
    this.groundGlow.visible = false;
    this.groundGlow.renderOrder = 8;

    this.group.add(this.groundGlow, this.pillarOuter, this.pillarCore);
  }

  /** Activate/drive continuous roaring golden thunder pillar until transformation completes! */
  public setSkyPillar(active: boolean, target: THREE.Vector3, skyHeight = 290, intensity = 1.0) {
    this.pillarActive = active;
    this.pillarTarget.copy(target);
    this.pillarHeight = skyHeight;
    if (active) {
      this.pillarIntensity = Math.min(1.2, Math.max(this.pillarIntensity, intensity));
      this.pillarOuter.position.set(target.x, target.y, target.z);
      this.pillarCore.position.set(target.x, target.y, target.z);
      this.groundGlow.position.set(target.x, target.y + 0.08, target.z);
      const pulse = 0.88 + 0.24 * Math.sin(this.time * 52);
      this.pillarOuter.scale.set(pulse, skyHeight, pulse);
      this.pillarCore.scale.set(0.9 + 0.3 * Math.sin(this.time * 74), skyHeight, 0.9 + 0.3 * Math.sin(this.time * 74));
      this.pillarOuter.visible = true;
      this.pillarCore.visible = true;
      this.groundGlow.visible = true;
    }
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
    this.pushBolt(pts, width, life, options.colorGlow ?? '#ffb703', isSkyPillar);

    for (let b = 0; b < branches; b++) {
      const idx = 1 + Math.floor(Math.random() * Math.max(1, pts.length - 3));
      const root = pts[idx];
      _segStart.copy(root);
      const len = from.distanceTo(to) * (0.28 + Math.random() * 0.38);
      const next = pts[Math.min(pts.length - 1, idx + 1)];
      _tangent.subVectors(next, root).normalize();
      _segEnd.set(
        root.x + (_tangent.x + (Math.random() - 0.5) * 1.75) * len,
        root.y + (_tangent.y + (Math.random() - 0.5) * 1.2) * len,
        root.z + (_tangent.z + (Math.random() - 0.5) * 1.75) * len
      );
      if (_segEnd.y < 0.05) _segEnd.y = 0.05;
      const bPts = buildJaggedPoints(_segStart, _segEnd, Math.max(4, Math.floor(segments * 0.6)), jitter * 0.58);
      this.pushBolt(bPts, width * 0.52, life * 0.85, options.colorGlow ?? '#ffd166', isSkyPillar);
    }
  }

  /** Massive towering sky-to-ground golden lightning burst + radial ground forks */
  public spawnSkyStrike(target: THREE.Vector3, skyHeight = 290, life = 0.58) {
    const top = new THREE.Vector3(
      target.x + (Math.random() - 0.5) * 16,
      target.y + skyHeight,
      target.z + (Math.random() - 0.5) * 16
    );
    this.spawnArc(top, target, {
      width: 7.2,
      jitter: 11.5,
      segments: 20,
      branches: 5,
      life,
      colorGlow: '#ffba08',
      isSkyPillar: true,
    });
    for (let s = 0; s < 2; s++) {
      const offTop = top.clone().add(new THREE.Vector3((Math.random() - 0.5) * 20, 0, (Math.random() - 0.5) * 20));
      const offBot = target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6.5, 0, (Math.random() - 0.5) * 6.5));
      this.spawnArc(offTop, offBot, {
        width: 3.1,
        jitter: 15,
        segments: 16,
        branches: 2,
        life: life * 0.82,
        colorGlow: '#ffe169',
        isSkyPillar: true,
      });
    }
    for (let g = 0; g < 6; g++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 18 + Math.random() * 28;
      const end = new THREE.Vector3(
        target.x + Math.cos(ang) * dist,
        target.y + 0.3 + Math.random() * 7.5,
        target.z + Math.sin(ang) * dist
      );
      this.spawnArc(target.clone().add(new THREE.Vector3(0, 1.4, 0)), end, {
        width: 1.15,
        jitter: 3.8,
        segments: 9,
        branches: 1,
        life: life * 0.65,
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
      reJitterTimer: 0.036,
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
    if (!this.pillarActive && this.pillarIntensity <= 0.005 && this.bolts.length === 0) {
      return;
    }
    this.time += dt;

    // Continuous animated golden thunder pillar + periodic re-strikes!
    if (this.pillarActive) {
      this.pillarArcTimer -= dt;
      if (this.pillarArcTimer <= 0) {
        this.pillarArcTimer = 0.14;
        _tmpTop.set(
          this.pillarTarget.x + (Math.random() - 0.5) * 18,
          this.pillarTarget.y + this.pillarHeight,
          this.pillarTarget.z + (Math.random() - 0.5) * 18
        );
        _tmpBot.set(
          this.pillarTarget.x + (Math.random() - 0.5) * 7,
          this.pillarTarget.y + 0.5,
          this.pillarTarget.z + (Math.random() - 0.5) * 7
        );
        this.spawnArc(_tmpTop, _tmpBot, {
          width: 4.4 + Math.random() * 2.8,
          jitter: 12.5,
          segments: 18,
          branches: 3,
          life: 0.22,
          colorGlow: Math.random() > 0.35 ? '#ffba08' : '#ffe169',
          isSkyPillar: true,
        });
        // Spiraling ground crawl fork
        const ang = Math.random() * Math.PI * 2;
        const dist = 14 + Math.random() * 26;
        _tmpForkA.set(
          this.pillarTarget.x,
          this.pillarTarget.y + 1.2 + Math.random() * 14,
          this.pillarTarget.z
        );
        _tmpForkB.set(
          this.pillarTarget.x + Math.cos(ang) * dist,
          this.pillarTarget.y + 0.3 + Math.random() * 6,
          this.pillarTarget.z + Math.sin(ang) * dist
        );
        this.spawnArc(_tmpForkA, _tmpForkB, {
          width: 1.05,
          jitter: 3.2,
          segments: 8,
          branches: 1,
          life: 0.18,
          colorGlow: '#ffcb47',
          isSkyPillar: true,
        });
      }
    } else if (this.pillarIntensity > 0.005) {
      this.pillarIntensity = Math.max(0, this.pillarIntensity - dt * 2.1);
      if (this.pillarIntensity <= 0.005) {
        this.pillarOuter.visible = false;
        this.pillarCore.visible = false;
        this.groundGlow.visible = false;
      }
    }

    if (this.pillarOuter.visible) {
      this.pillarOuterMat.uniforms.uTime.value = this.time;
      this.pillarOuterMat.uniforms.uIntensity.value = this.pillarIntensity;
      this.pillarCoreMat.uniforms.uTime.value = this.time;
      this.pillarCoreMat.uniforms.uIntensity.value = this.pillarIntensity;
      this.groundGlowMat.uniforms.uTime.value = this.time;
      this.groundGlowMat.uniforms.uIntensity.value = this.pillarIntensity;
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.age += dt;
      if (b.age >= b.life) {
        this.disposeBolt(b);
        this.bolts.splice(i, 1);
        continue;
      }

      b.reJitterTimer -= dt;
      if (b.reJitterTimer <= 0 && b.points.length > 2) {
        b.reJitterTimer = b.isSkyPillar ? 0.032 : 0.028;
        const amp = b.isSkyPillar ? 1.1 : 0.09;
        for (let k = 1; k < b.points.length - 1; k++) {
          b.points[k].x += (Math.random() - 0.5) * amp;
          b.points[k].y += (Math.random() - 0.5) * amp * 0.5;
          b.points[k].z += (Math.random() - 0.5) * amp;
        }
      }

      const p = b.age / b.life;
      const flicker = Math.sin(this.time * 105 + b.jitterSeed) > -0.6 ? 1.0 : 0.45;
      const fade = Math.pow(1 - p, 1.2) * flicker;

      b.coreMat.uniforms.uTime.value = this.time;
      b.coreMat.uniforms.uOpacity.value = Math.min(1, fade * 1.35);
      b.glowMat.uniforms.uTime.value = this.time;
      b.glowMat.uniforms.uOpacity.value = fade * 0.85;

      const widthMul = b.isSkyPillar ? 1.0 - p * 0.38 : 1.0 - p * 0.3;
      writeRibbonGeometry(b.coreMesh.geometry, b.points, b.baseWidth * 0.46 * widthMul, camPos, !b.isSkyPillar);
      writeRibbonGeometry(b.glowMesh.geometry, b.points, b.baseWidth * 2.0 * widthMul, camPos, !b.isSkyPillar);
    }
  }

  public clear() {
    this.pillarActive = false;
    this.pillarIntensity = 0;
    this.pillarOuter.visible = false;
    this.pillarCore.visible = false;
    this.groundGlow.visible = false;
    for (let i = 0; i < this.bolts.length; i++) {
      this.disposeBolt(this.bolts[i]);
    }
    this.bolts.length = 0;
  }

  public dispose() {
    this.clear();
    this.pillarGeoOuter.dispose();
    this.pillarGeoCore.dispose();
    this.groundGlowGeo.dispose();
    this.pillarOuterMat.dispose();
    this.pillarCoreMat.dispose();
    this.groundGlowMat.dispose();
  }
}
