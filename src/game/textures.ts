import * as THREE from 'three';

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TextureSet {
  grassColor: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  stoneColor: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  roofColor: THREE.CanvasTexture;
  roofBump: THREE.CanvasTexture;
  woodColor: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  metalColor: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  skyEquirect: THREE.CanvasTexture;
  setAnisotropy: (level: number) => void;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createGrassTextures(anisotropy: number) {
  const size = 512;
  const cColor = document.createElement('canvas');
  cColor.width = cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const btx = cBump.getContext('2d')!;

  const rng = mulberry32(1042);

  // Muted warm-olive European meadow base
  ctx.fillStyle = '#6f7e52';
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = '#7f7f7f';
  btx.fillRect(0, 0, size, size);

  // Soft mottled patches
  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 12 + rng() * 44;
    const tone = rng();
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    if (tone < 0.35) {
      g.addColorStop(0, 'rgba(90, 108, 62, 0.22)');
    } else if (tone < 0.7) {
      g.addColorStop(0, 'rgba(132, 141, 86, 0.18)');
    } else {
      g.addColorStop(0, 'rgba(124, 114, 78, 0.14)');
    }
    g.addColorStop(1, 'rgba(111, 126, 82, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle turf blades for high-speed motion readability
  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 3 + rng() * 8;
    const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.1;
    const shade = 85 + Math.floor(rng() * 55);
    ctx.strokeStyle = `rgba(${shade - 6}, ${shade + 12}, ${shade - 32}, 0.28)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();

    const bv = 100 + Math.floor(rng() * 90);
    btx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    btx.beginPath();
    btx.moveTo(x, y);
    btx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    btx.stroke();
  }

  return {
    color: finalizeTexture(cColor, true, anisotropy, 64, 64),
    bump: finalizeTexture(cBump, false, anisotropy, 64, 64),
  };
}

function createStoneTextures(anisotropy: number) {
  const size = 512;
  const cColor = document.createElement('canvas');
  cColor.width = cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const btx = cBump.getContext('2d')!;

  const rng = mulberry32(2087);

  // Mortar base
  ctx.fillStyle = '#8b857b';
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = '#383838';
  btx.fillRect(0, 0, size, size);

  const rows = 12;
  const rowH = size / rows;
  const mortar = 3;

  for (let r = 0; r < rows; r++) {
    const cols = 4 + (r % 2);
    const colW = size / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const w = colW - mortar;
      const h = rowH - mortar;

      const base = 176 + Math.floor((rng() - 0.5) * 34);
      const warm = Math.floor((rng() - 0.35) * 14);
      ctx.fillStyle = `rgb(${base + warm}, ${base + Math.floor(warm * 0.4)}, ${base - 8})`;
      ctx.fillRect(bx + mortar * 0.5, by + mortar * 0.5, w, h);

      // Slight bevel highlight & underside shadow
      ctx.fillStyle = 'rgba(255,250,238,0.12)';
      ctx.fillRect(bx + mortar * 0.5, by + mortar * 0.5, w, 3);
      ctx.fillStyle = 'rgba(30,28,24,0.16)';
      ctx.fillRect(bx + mortar * 0.5, by + mortar * 0.5 + h - 3, w, 3);

      const bv = 165 + Math.floor(rng() * 65);
      btx.fillStyle = `rgb(${bv},${bv},${bv})`;
      btx.fillRect(bx + mortar * 0.5, by + mortar * 0.5, w, h);

      // Weathering speckles
      for (let s = 0; s < 14; s++) {
        const sx = bx + rng() * colW;
        const sy = by + rng() * rowH;
        const sr = 1 + rng() * 3.5;
        ctx.fillStyle = rng() > 0.5 ? 'rgba(65,60,52,0.12)' : 'rgba(235,230,218,0.1)';
        ctx.fillRect(sx, sy, sr, sr);
      }
    }
  }

  // Subtle vertical grime streaks
  for (let i = 0; i < 40; i++) {
    const x = rng() * size;
    const w = 4 + rng() * 14;
    const g = ctx.createLinearGradient(x, 0, x, size);
    g.addColorStop(0, 'rgba(60,56,48,0.08)');
    g.addColorStop(0.5, 'rgba(60,56,48,0.02)');
    g.addColorStop(1, 'rgba(55,60,44,0.14)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, size);
  }

  return {
    color: finalizeTexture(cColor, true, anisotropy, 2, 4),
    bump: finalizeTexture(cBump, false, anisotropy, 2, 4),
  };
}

function createRoofTextures(anisotropy: number) {
  const size = 256;
  const cColor = document.createElement('canvas');
  cColor.width = cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const btx = cBump.getContext('2d')!;

  const rng = mulberry32(3391);
  ctx.fillStyle = '#3e4752';
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = '#303030';
  btx.fillRect(0, 0, size, size);

  const rows = 10;
  const rowH = size / rows;
  const cols = 8;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + off;
      const y = r * rowH;
      const d = Math.floor((rng() - 0.5) * 24);
      // Slate blue-grey with subtle weathered patina
      ctx.fillStyle = `rgb(${64 + d}, ${74 + d}, ${86 + d})`;
      ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
      ctx.fillStyle = 'rgba(20,24,30,0.3)';
      ctx.fillRect(x + 1, y + rowH - 3, colW - 2, 2);

      const bv = 160 + d * 2;
      btx.fillStyle = `rgb(${bv},${bv},${bv})`;
      btx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
    }
  }

  return {
    color: finalizeTexture(cColor, true, anisotropy, 3, 2),
    bump: finalizeTexture(cBump, false, anisotropy, 3, 2),
  };
}

function createWoodTextures(anisotropy: number) {
  const size = 256;
  const cColor = document.createElement('canvas');
  cColor.width = cColor.height = size;
  const ctx = cColor.getContext('2d')!;
  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const btx = cBump.getContext('2d')!;
  const rng = mulberry32(4421);

  ctx.fillStyle = '#5c4632';
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const y = rng() * size;
    const h = 1 + rng() * 3;
    const tone = Math.floor((rng() - 0.5) * 32);
    ctx.fillStyle = `rgba(${88 + tone}, ${64 + tone}, ${42 + tone}, 0.5)`;
    ctx.fillRect(0, y, size, h);
    const bv = 128 + tone * 2;
    btx.fillStyle = `rgb(${bv},${bv},${bv})`;
    btx.fillRect(0, y, size, h);
  }

  return {
    color: finalizeTexture(cColor, true, anisotropy, 1, 2),
    bump: finalizeTexture(cBump, false, anisotropy, 1, 2),
  };
}

function createBrushedMetalTexture(anisotropy: number) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = mulberry32(5512);

  ctx.fillStyle = '#aeb6bd';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    const v = 160 + Math.floor((rng() - 0.5) * 32);
    ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 9})`;
    ctx.fillRect(0, y, size, 1);
  }
  return finalizeTexture(c, true, anisotropy, 1, 1);
}

function createContactShadowTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(22, 26, 18, 0.58)');
  g.addColorStop(0.55, 'rgba(22, 26, 18, 0.28)');
  g.addColorStop(1, 'rgba(22, 26, 18, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSkyEquirectTexture(anisotropy: number) {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Crisp late-afternoon Attack on Titan sky: cool steel-azure zenith to warm hazy horizon
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0.0, '#4f769d');
  skyGrad.addColorStop(0.26, '#7da1be');
  skyGrad.addColorStop(0.46, '#c8d6e0');
  skyGrad.addColorStop(0.51, '#e6dfd0');
  skyGrad.addColorStop(0.58, '#c5ccbe');
  skyGrad.addColorStop(1.0, '#788464');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft sun glow
  const sunX = w * 0.68;
  const sunY = h * 0.34;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 170);
  sunGlow.addColorStop(0, 'rgba(255, 250, 230, 0.92)');
  sunGlow.addColorStop(0.18, 'rgba(255, 236, 194, 0.45)');
  sunGlow.addColorStop(0.5, 'rgba(255, 224, 175, 0.14)');
  sunGlow.addColorStop(1, 'rgba(255, 224, 175, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  // Painted wispy high clouds
  const rng = mulberry32(9912);
  for (let i = 0; i < 65; i++) {
    const cx = rng() * w;
    const cy = h * (0.14 + rng() * 0.31);
    const rw = 40 + rng() * 140;
    const rh = 6 + rng() * 20;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rw);
    g.addColorStop(0, `rgba(252, 249, 242, ${0.12 + rng() * 0.18})`);
    g.addColorStop(1, 'rgba(252, 249, 242, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, rh / rw);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rw, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): TextureSet {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const grass = createGrassTextures(anisotropy);
  const stone = createStoneTextures(anisotropy);
  const roof = createRoofTextures(anisotropy);
  const wood = createWoodTextures(anisotropy);
  const metalColor = createBrushedMetalTexture(anisotropy);
  const contactShadow = createContactShadowTexture();
  const skyEquirect = createSkyEquirectTexture(anisotropy);

  const allFilteredTex = [
    grass.color,
    grass.bump,
    stone.color,
    stone.bump,
    roof.color,
    roof.bump,
    wood.color,
    wood.bump,
    metalColor,
    skyEquirect,
  ];
  const maxHardwareAniso = Math.max(1, renderer.capabilities.getMaxAnisotropy());

  return {
    grassColor: grass.color,
    grassBump: grass.bump,
    stoneColor: stone.color,
    stoneBump: stone.bump,
    roofColor: roof.color,
    roofBump: roof.bump,
    woodColor: wood.color,
    woodBump: wood.bump,
    metalColor,
    contactShadow,
    skyEquirect,
    setAnisotropy: (level: number) => {
      const clamped = Math.max(1, Math.min(maxHardwareAniso, Math.round(level)));
      for (let i = 0; i < allFilteredTex.length; i++) {
        const tex = allFilteredTex[i];
        if (tex.anisotropy !== clamped) {
          tex.anisotropy = clamped;
          tex.needsUpdate = true;
        }
      }
    },
    dispose: () => {
      grass.color.dispose();
      grass.bump.dispose();
      stone.color.dispose();
      stone.bump.dispose();
      roof.color.dispose();
      roof.bump.dispose();
      wood.color.dispose();
      wood.bump.dispose();
      metalColor.dispose();
      contactShadow.dispose();
      skyEquirect.dispose();
    },
  };
}
