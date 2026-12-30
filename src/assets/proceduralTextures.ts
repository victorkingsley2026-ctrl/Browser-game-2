import * as THREE from 'three';

export interface ProceduralTextureSet {
  sandAlbedo: THREE.CanvasTexture;
  sandNormal: THREE.CanvasTexture;
  sandRoughness: THREE.CanvasTexture;
  asphaltAlbedo: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  concreteAlbedo: THREE.CanvasTexture;
  stuccoAlbedo: THREE.CanvasTexture;
  corrugatedAlbedo: THREE.CanvasTexture;
  rockAlbedo: THREE.CanvasTexture;
  rockNormal: THREE.CanvasTexture;
  rockRoughness: THREE.CanvasTexture;
  tireTread: THREE.CanvasTexture;
  buggyPlate: THREE.CanvasTexture;
  buggyPlateRust: THREE.CanvasTexture;
  dashboardGauges: THREE.CanvasTexture;
  roadSignWarn: THREE.CanvasTexture;
  dustPuff: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  tireTrack: THREE.CanvasTexture;
  stormWall: THREE.CanvasTexture;
  cityGlassAlbedo: THREE.CanvasTexture;
  cityGlassNormal: THREE.CanvasTexture;
  cityGlassRoughness: THREE.CanvasTexture;
  brickFacadeAlbedo: THREE.CanvasTexture;
  brickFacadeNormal: THREE.CanvasTexture;
  cottageWallAlbedo: THREE.CanvasTexture;
  roofTileAlbedo: THREE.CanvasTexture;
  roofTileNormal: THREE.CanvasTexture;
  woodPlankAlbedo: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  fabricAlbedo: THREE.CanvasTexture;
  tireNormal: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  metalRoughness: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  options: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
    maxAnisotropy?: number;
    clamp?: boolean;
  }
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = options.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = options.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (options.repeatX || options.repeatY) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.anisotropy = options.maxAnisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

function tileHash(x: number, y: number, period: number): number {
  const xi = ((x % period) + period) % period;
  const yi = ((y % period) + period) % period;
  const n = Math.sin(xi * 127.1 + yi * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoiseTile(u: number, v: number, freq: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = tileHash(ix, iy, freq);
  const b = tileHash(ix + 1, iy, freq);
  const c = tileHash(ix, iy + 1, freq);
  const d = tileHash(ix + 1, iy + 1, freq);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function heightToNormalCanvas(
  heightField: Float32Array,
  w: number,
  h: number,
  strength: number
): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const yUp = (y - 1 + h) % h;
    const yDn = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xL = (x - 1 + w) % w;
      const xR = (x + 1) % w;
      const dx = (heightField[y * w + xR] - heightField[y * w + xL]) * strength;
      const dy = (heightField[yDn * w + x] - heightField[yUp * w + x]) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * w + x) * 4;
      img.data[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function createSandTextures(size: number, maxAniso: number) {
  const [cA, ctxA] = makeCanvas(size, size);
  const [cR, ctxR] = makeCanvas(size, size);
  const imgA = ctxA.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const vr = v * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const ur = u * Math.PI * 2;
      const n1 = valueNoiseTile(u, v, 8);
      const n2 = valueNoiseTile(u, v, 16);
      const n3 = valueNoiseTile(u, v, 32);
      const warp = Math.sin(ur * 2 + n1 * 2.9) * 0.48 + Math.cos(ur * 3 - n2 * 1.9) * 0.24;
      const ripple = Math.pow(Math.sin(vr * 15 + warp * 2.0) * 0.5 + 0.5, 0.8);
      const microRipple = Math.sin(vr * 34 - ur * 3 + warp * 1.5) * 0.12;
      const spark = tileHash(x, y, size);

      const h = Math.max(
        0,
        Math.min(1, ripple * 0.52 + n1 * 0.2 + n2 * 0.15 + n3 * 0.09 + microRipple + spark * 0.09)
      );
      heightField[y * size + x] = h;

      // Natural sunlit Mojave / Sahara pale desert sand (balanced beige-ochre, never red!)
      const shift = (n1 - 0.5) * 18;
      const r = 192 + h * 36 + shift + (spark - 0.5) * 14;
      const g = 168 + h * 32 + shift * 0.85 + (spark - 0.5) * 12;
      const b = 132 + h * 26 + shift * 0.65 + (spark - 0.5) * 10;

      const idx = (y * size + x) * 4;
      imgA.data[idx] = Math.min(255, Math.max(0, r));
      imgA.data[idx + 1] = Math.min(255, Math.max(0, g));
      imgA.data[idx + 2] = Math.min(255, Math.max(0, b));
      imgA.data[idx + 3] = 255;

      // Roughness: mostly matte dry sand (0.86..0.98) with rare tiny quartz glints
      const rough = spark > 0.985 ? 120 : 218 + (1 - h) * 32;
      imgR.data[idx] = rough;
      imgR.data[idx + 1] = rough;
      imgR.data[idx + 2] = rough;
      imgR.data[idx + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);
  const cN = heightToNormalCanvas(heightField, size, size, 3.2);

  return {
    albedo: finalizeTexture(cA, { srgb: true, repeatX: 68, repeatY: 68, maxAnisotropy: maxAniso }),
    normal: finalizeTexture(cN, { srgb: false, repeatX: 68, repeatY: 68, maxAnisotropy: maxAniso }),
    roughness: finalizeTexture(cR, { srgb: false, repeatX: 68, repeatY: 68, maxAnisotropy: maxAniso }),
  };
}

function createAsphaltTextures(size: number, maxAniso: number) {
  const w = Math.max(256, size);
  const h = Math.max(512, size);
  const [cA, ctxA] = makeCanvas(w, h);
  const [cR, ctxR] = makeCanvas(w, h);
  const heightField = new Float32Array(w * h);

  const imgA = ctxA.createImageData(w, h);
  const imgR = ctxR.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const grit = tileHash(x, y, w);
      const patch = valueNoiseTile(u, v, 8);
      const base = 56 + grit * 26 + patch * 16;
      const rutL = Math.exp(-Math.pow((u - 0.29) / 0.1, 2));
      const rutR = Math.exp(-Math.pow((u - 0.71) / 0.1, 2));
      const rutDark = (rutL + rutR) * 14;
      const sandBleed = Math.pow(Math.max(0, 1 - Math.min(u, 1 - u) * 5.6), 1.6);

      const ar = base + 3 - rutDark;
      const ag = base + 2 - rutDark;
      const ab = base + 1 - rutDark;

      const sr = 202 + grit * 16;
      const sg = 178 + grit * 14;
      const sb = 140 + grit * 10;

      const mix = sandBleed * (0.65 + patch * 0.35);
      const idx = (y * w + x) * 4;
      imgA.data[idx] = ar * (1 - mix) + sr * mix;
      imgA.data[idx + 1] = ag * (1 - mix) + sg * mix;
      imgA.data[idx + 2] = ab * (1 - mix) + sb * mix;
      imgA.data[idx + 3] = 255;

      // Wheel tracks slightly smoother than coarse aggregate
      const rough = Math.min(255, Math.max(150, 212 - (rutL + rutR) * 38 + mix * 34 + (grit - 0.5) * 18));
      imgR.data[idx] = rough;
      imgR.data[idx + 1] = rough;
      imgR.data[idx + 2] = rough;
      imgR.data[idx + 3] = 255;

      heightField[y * w + x] = grit * 0.45 + patch * 0.25 + sandBleed * 0.2;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  // Sun-bleached white edge lines
  ctxA.fillStyle = 'rgba(232, 228, 218, 0.56)';
  ctxA.fillRect(Math.round(w * 0.085), 0, Math.round(w * 0.018), h);
  ctxA.fillRect(Math.round(w * 0.897), 0, Math.round(w * 0.018), h);

  // Faded yellow center dashes
  ctxA.fillStyle = 'rgba(220, 176, 78, 0.82)';
  const dashW = Math.round(w * 0.028);
  ctxA.fillRect(Math.round(w / 2 - dashW / 2), Math.round(h * 0.08), dashW, Math.round(h * 0.34));
  ctxA.fillRect(Math.round(w / 2 - dashW / 2), Math.round(h * 0.58), dashW, Math.round(h * 0.34));

  ctxA.fillStyle = '#484540';
  for (let i = 0; i < 620; i++) {
    ctxA.fillRect(w / 2 - dashW + Math.random() * dashW * 2, Math.random() * h, 2.5, 2.5);
  }

  ctxA.strokeStyle = 'rgba(20, 18, 16, 0.78)';
  ctxA.lineWidth = 1.6;
  for (let c = 0; c < 14; c++) {
    let cx = w * (0.14 + Math.random() * 0.72);
    let cy = Math.random() * h;
    ctxA.beginPath();
    ctxA.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      const nx = Math.max(2, Math.min(w - 2, cx + (Math.random() - 0.5) * 32));
      const ny = Math.max(2, Math.min(h - 2, cy + 8 + Math.random() * 24));
      ctxA.lineTo(nx, ny);
      const steps = 12;
      for (let k = 0; k <= steps; k++) {
        const px = Math.round(cx + (nx - cx) * (k / steps));
        const py = Math.round(cy + (ny - cy) * (k / steps));
        heightField[py * w + px] = Math.max(0, heightField[py * w + px] - 0.55);
      }
      cx = nx;
      cy = ny;
    }
    ctxA.stroke();
  }

  const cN = heightToNormalCanvas(heightField, w, h, 2.8);

  return {
    albedo: finalizeTexture(cA, { srgb: true, repeatX: 1, repeatY: 42, maxAnisotropy: maxAniso }),
    normal: finalizeTexture(cN, { srgb: false, repeatX: 1, repeatY: 42, maxAnisotropy: maxAniso }),
    roughness: finalizeTexture(cR, { srgb: false, repeatX: 1, repeatY: 42, maxAnisotropy: maxAniso }),
  };
}

function createRockTextures(size: number, maxAniso: number) {
  const [cA, ctxA] = makeCanvas(size, size);
  const [cR, ctxR] = makeCanvas(size, size);
  const imgA = ctxA.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = valueNoiseTile(u, v, 8);
      const n2 = valueNoiseTile(u, v, 16);
      const strataWarp = v * 12 + n1 * 1.9;
      const strata = Math.sin(strataWarp * Math.PI) * 0.5 + 0.5;
      const crack = Math.abs(Math.sin((u * 6 + n2 * 1.4) * Math.PI));
      const crackCut = crack < 0.08 ? 0.35 : 1.0;

      const h = (strata * 0.52 + n1 * 0.28 + n2 * 0.2) * crackCut;
      heightField[y * size + x] = h;

      // Natural desert limestone & warm gray-sandstone strata
      const r = (126 + strata * 46 + (n2 - 0.5) * 28) * (0.76 + crackCut * 0.24);
      const g = (104 + strata * 40 + (n2 - 0.5) * 24) * (0.76 + crackCut * 0.24);
      const b = (84 + strata * 32 + (n2 - 0.5) * 20) * (0.76 + crackCut * 0.24);

      const idx = (y * size + x) * 4;
      imgA.data[idx] = Math.min(255, Math.max(0, r));
      imgA.data[idx + 1] = Math.min(255, Math.max(0, g));
      imgA.data[idx + 2] = Math.min(255, Math.max(0, b));
      imgA.data[idx + 3] = 255;

      const rough = Math.round(205 + (1 - h) * 48);
      imgR.data[idx] = rough;
      imgR.data[idx + 1] = rough;
      imgR.data[idx + 2] = rough;
      imgR.data[idx + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);
  const cN = heightToNormalCanvas(heightField, size, size, 4.0);

  return {
    albedo: finalizeTexture(cA, { srgb: true, repeatX: 2, repeatY: 2, maxAnisotropy: maxAniso }),
    normal: finalizeTexture(cN, { srgb: false, repeatX: 2, repeatY: 2, maxAnisotropy: maxAniso }),
    roughness: finalizeTexture(cR, { srgb: false, repeatX: 2, repeatY: 2, maxAnisotropy: maxAniso }),
  };
}

function createConcreteTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#aba396';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 4600; i++) {
    const v = 128 + Math.random() * 58;
    ctx.fillStyle = `rgba(${v + 4},${v},${v - 6},0.4)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 3, 2);
  }
  ctx.strokeStyle = 'rgba(54, 48, 42, 0.34)';
  ctx.lineWidth = 2;
  for (let y = 64; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  const dust = ctx.createLinearGradient(0, size * 0.65, 0, size);
  dust.addColorStop(0, 'rgba(196, 170, 134, 0)');
  dust.addColorStop(1, 'rgba(196, 170, 134, 0.56)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * size;
    const grad = ctx.createLinearGradient(x, 0, x, 90 + Math.random() * 140);
    grad.addColorStop(0, 'rgba(104, 72, 48, 0.28)');
    grad.addColorStop(1, 'rgba(104, 72, 48, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - 3, 0, 6, 200);
  }
  return finalizeTexture(c, { srgb: true, repeatX: 2, repeatY: 2, maxAnisotropy: maxAniso });
}

function createStuccoTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#c8b8a2';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 3600; i++) {
    const d = Math.random() > 0.5 ? 20 : -20;
    ctx.fillStyle = `rgba(${192 + d},${176 + d},${154 + d},0.28)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 3, 3);
  }
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = 'rgba(128, 114, 96, 0.22)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 18 + Math.random() * 40, 12 + Math.random() * 24);
  }
  return finalizeTexture(c, { srgb: true, repeatX: 2, repeatY: 1, maxAnisotropy: maxAniso });
}

function createCorrugatedTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  for (let x = 0; x < size; x += 12) {
    const g = ctx.createLinearGradient(x, 0, x + 12, 0);
    g.addColorStop(0, '#5a5652');
    g.addColorStop(0.5, '#8e8880');
    g.addColorStop(1, '#46433e');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 12, size);
  }
  for (let i = 0; i < 20; i++) {
    const rx = Math.random() * size;
    const rg = ctx.createLinearGradient(rx, 0, rx, size);
    rg.addColorStop(0, 'rgba(122, 68, 38, 0.36)');
    rg.addColorStop(0.6, 'rgba(108, 60, 32, 0.08)');
    rg.addColorStop(1, 'rgba(108, 60, 32, 0.42)');
    ctx.fillStyle = rg;
    ctx.fillRect(rx - 4, 0, 8, size);
  }
  return finalizeTexture(c, { srgb: true, repeatX: 2, repeatY: 1, maxAnisotropy: maxAniso });
}

function createTireTreadTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  ctx.fillStyle = '#191817';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#2e2c29';
  for (let y = 0; y < h; y += 16) {
    ctx.fillRect(4, y + 2, 34, 10);
    ctx.fillRect(46, y + 6, 36, 10);
    ctx.fillRect(90, y + 2, 34, 10);
  }
  ctx.fillStyle = 'rgba(196, 174, 142, 0.24)';
  for (let y = 0; y < h; y += 16) {
    ctx.fillRect(0, y + 12, w, 3);
  }
  return finalizeTexture(c, { srgb: true, repeatX: 1, repeatY: 4, maxAnisotropy: maxAniso });
}

function createBuggyPlateTexture(maxAniso: number, rusty: boolean): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = rusty ? '#7e523a' : '#e2dcd3';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < (rusty ? 2600 : 1000); i++) {
    ctx.fillStyle = rusty
      ? Math.random() > 0.4 ? 'rgba(92,42,20,0.22)' : 'rgba(176,120,74,0.12)'
      : Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(30,26,22,0.06)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 8, 1.5);
  }
  ctx.fillStyle = rusty ? 'rgba(24, 18, 14, 0.48)' : 'rgba(30, 32, 36, 0.55)';
  ctx.fillRect(0, 98, size, 12);
  ctx.fillStyle = 'rgba(34, 28, 22, 0.36)';
  for (let x = 14; x < size; x += 28) {
    ctx.fillRect(x, 8, 2.5, 2.5);
    ctx.fillRect(x, size - 11, 2.5, 2.5);
  }
  return finalizeTexture(c, { srgb: true, maxAnisotropy: maxAniso });
}

function createDashboardGaugesTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#141618';
  ctx.fillRect(0, 0, 256, 64);
  // Left RPM dial
  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(64, 34, 22, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();
  ctx.strokeStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(64, 34);
  ctx.lineTo(78, 22);
  ctx.stroke();
  // Center digital readout block
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(102, 16, 52, 32);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(108, 24, 40, 4);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(108, 34, 26, 4);
  // Right Speed dial
  ctx.strokeStyle = '#9ca3af';
  ctx.beginPath();
  ctx.arc(192, 34, 22, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();
  ctx.strokeStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(192, 34);
  ctx.lineTo(176, 20);
  ctx.stroke();
  return finalizeTexture(c, { srgb: true, clamp: true });
}

function createRoadSignWarnTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#d49d28';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#181614';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 112, 112);
  // Subtle desert weathering scratches
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = 'rgba(180, 155, 118, 0.25)';
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 4, 2);
  }
  ctx.fillStyle = '#181614';
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 64, 68);
  return finalizeTexture(c, { srgb: true, clamp: true });
}

function createDustPuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(224, 202, 168, 0.85)');
  g.addColorStop(0.45, 'rgba(208, 182, 146, 0.48)');
  g.addColorStop(0.76, 'rgba(188, 162, 128, 0.14)');
  g.addColorStop(1, 'rgba(188, 162, 128, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return finalizeTexture(c, { srgb: true, clamp: true });
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 14, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(18, 15, 12, 0.82)');
  g.addColorStop(0.55, 'rgba(22, 18, 14, 0.42)');
  g.addColorStop(1, 'rgba(22, 18, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return finalizeTexture(c, { srgb: true, clamp: true });
}

function createTireTrackTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 64;
  const [c, ctx] = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(92, 74, 52, 0.52)';
  ctx.fillRect(10, 5, 18, 15);
  ctx.fillRect(36, 13, 18, 15);
  ctx.fillRect(10, 34, 18, 15);
  ctx.fillRect(36, 42, 18, 15);
  return finalizeTexture(c, { srgb: true, clamp: true });
}

function createStormWallTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  // Natural dusty tan-khaki desert haboob (no glowing red wall!)
  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0, 'rgba(128, 102, 74, 0.96)');
  grad.addColorStop(0.36, 'rgba(164, 134, 98, 0.86)');
  grad.addColorStop(0.7, 'rgba(196, 170, 136, 0.52)');
  grad.addColorStop(0.92, 'rgba(218, 200, 174, 0.16)');
  grad.addColorStop(1, 'rgba(218, 200, 174, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 110; i++) {
    const px = Math.random() * w;
    const py = h * (0.18 + Math.random() * 0.8);
    const pr = 32 + Math.random() * 76;
    const pg = ctx.createRadialGradient(px, py, 6, px, py, pr);
    const dark = Math.random() > 0.48;
    pg.addColorStop(0, dark ? 'rgba(98, 76, 54, 0.36)' : 'rgba(216, 194, 162, 0.3)');
    pg.addColorStop(1, 'rgba(154, 128, 96, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, { srgb: true, repeatX: 2, repeatY: 1 });
}

function createCityGlassFacade(size: number, maxAniso: number) {
  const s = Math.min(512, Math.max(256, size));
  const [cA, ctxA] = makeCanvas(s, s);
  const [cR, ctxR] = makeCanvas(s, s);
  const hf = new Float32Array(s * s);
  hf.fill(0.8);

  // Dark anodized aluminum frame mullions
  ctxA.fillStyle = '#333b44';
  ctxA.fillRect(0, 0, s, s);
  ctxR.fillStyle = 'rgb(165,165,165)';
  ctxR.fillRect(0, 0, s, s);

  const cols = 4;
  const rows = 4;
  const cw = s / cols;
  const rh = s / rows;

  for (let r = 0; r < rows; r++) {
    // Subtle spandrel band between floors
    ctxA.fillStyle = '#47515c';
    ctxA.fillRect(0, r * rh, s, rh * 0.22);
    ctxR.fillStyle = 'rgb(190,190,190)';
    ctxR.fillRect(0, r * rh, s, rh * 0.22);

    for (let c = 0; c < cols; c++) {
      const gx = Math.round(c * cw + 4);
      const gy = Math.round(r * rh + rh * 0.25);
      const gw = Math.round(cw - 8);
      const gh = Math.round(rh * 0.7);
      const tone = Math.random();
      const grad = ctxA.createLinearGradient(gx, gy, gx + gw, gy + gh);
      if (tone > 0.74) {
        // Warm interior blinds / subtle daytime room depth
        grad.addColorStop(0, '#4f6270');
        grad.addColorStop(0.55, '#6e7b80');
        grad.addColorStop(1, '#364450');
      } else if (tone > 0.35) {
        grad.addColorStop(0, '#3a5870');
        grad.addColorStop(0.5, '#273c4f');
        grad.addColorStop(1, '#1d2d3b');
      } else {
        grad.addColorStop(0, '#49667d');
        grad.addColorStop(0.6, '#2f4556');
        grad.addColorStop(1, '#20303d');
      }
      ctxA.fillStyle = grad;
      ctxA.fillRect(gx, gy, gw, gh);

      // Subtle horizontal curtain / interior floor slab shadow
      ctxA.fillStyle = 'rgba(15,22,28,0.28)';
      ctxA.fillRect(gx, gy, gw, Math.round(gh * (0.14 + Math.random() * 0.22)));

      // Glass is smooth (low roughness)
      ctxR.fillStyle = 'rgb(28,28,28)';
      ctxR.fillRect(gx, gy, gw, gh);

      // Recessed glass in normal map
      for (let yy = gy; yy < gy + gh && yy < s; yy++) {
        for (let xx = gx; xx < gx + gw && xx < s; xx++) {
          hf[yy * s + xx] = 0.22;
        }
      }
    }
  }
  const cN = heightToNormalCanvas(hf, s, s, 3.0);
  return {
    albedo: finalizeTexture(cA, { srgb: true, repeatX: 1, repeatY: 1, maxAnisotropy: maxAniso }),
    normal: finalizeTexture(cN, { srgb: false, repeatX: 1, repeatY: 1, maxAnisotropy: maxAniso }),
    roughness: finalizeTexture(cR, { srgb: false, repeatX: 1, repeatY: 1, maxAnisotropy: maxAniso }),
  };
}

function createBrickFacade(size: number, maxAniso: number) {
  const s = Math.min(512, Math.max(256, size));
  const [cA, ctxA] = makeCanvas(s, s);
  const hf = new Float32Array(s * s);
  hf.fill(0.42);

  // Mortar background
  ctxA.fillStyle = '#9c9286';
  ctxA.fillRect(0, 0, s, s);

  const brickH = Math.max(8, Math.round(s / 32));
  const brickW = brickH * 2;
  for (let y = 0; y < s; y += brickH) {
    const row = Math.floor(y / brickH);
    const offset = row % 2 === 0 ? 0 : Math.floor(brickW / 2);
    for (let x = -brickW; x < s + brickW; x += brickW) {
      const shade = Math.random();
      const r = Math.round(118 + shade * 38);
      const g = Math.round(80 + shade * 24);
      const b = Math.round(66 + shade * 18);
      ctxA.fillStyle = `rgb(${r},${g},${b})`;
      const bx = x + offset + 1;
      const by = y + 1;
      const bw = brickW - 2;
      const bh = brickH - 2;
      ctxA.fillRect(bx, by, bw, bh);
      for (let yy = Math.max(0, by); yy < Math.min(s, by + bh); yy++) {
        for (let xx = Math.max(0, bx); xx < Math.min(s, bx + bw); xx++) {
          hf[yy * s + xx] = 0.72 + (shade - 0.5) * 0.14;
        }
      }
    }
  }

  // Subtle grime & weathering streak from top
  const grime = ctxA.createLinearGradient(0, 0, 0, s);
  grime.addColorStop(0, 'rgba(38,30,24,0.28)');
  grime.addColorStop(0.25, 'rgba(38,30,24,0.04)');
  grime.addColorStop(0.85, 'rgba(42,36,28,0.08)');
  grime.addColorStop(1, 'rgba(42,36,28,0.34)');
  ctxA.fillStyle = grime;
  ctxA.fillRect(0, 0, s, s);

  const cN = heightToNormalCanvas(hf, s, s, 3.2);
  return {
    albedo: finalizeTexture(cA, { srgb: true, repeatX: 2, repeatY: 2, maxAnisotropy: maxAniso }),
    normal: finalizeTexture(cN, { srgb: false, repeatX: 2, repeatY: 2, maxAnisotropy: maxAniso }),
  };
}

function createCottageWallTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const [c, ctx] = makeCanvas(s, s);
  ctx.fillStyle = '#d3cbbd';
  ctx.fillRect(0, 0, s, s);
  // Subtle plaster troweling grain
  for (let i = 0; i < 4200; i++) {
    const v = 185 + Math.round((Math.random() - 0.5) * 34);
    ctx.fillStyle = `rgba(${v},${v - 5},${v - 14},0.28)`;
    ctx.fillRect(Math.random() * s, Math.random() * s, 4, 2);
  }
  // Stone base plinth at bottom
  ctx.fillStyle = '#756f66';
  ctx.fillRect(0, s * 0.78, s, s * 0.22);
  for (let y = Math.round(s * 0.78); y < s; y += 14) {
    for (let x = 0; x < s; x += 26) {
      const sh = 95 + Math.round(Math.random() * 42);
      ctx.fillStyle = `rgb(${sh},${sh - 4},${sh - 10})`;
      ctx.fillRect(x + 2, y + 2, 22, 10);
    }
  }
  return finalizeTexture(c, { srgb: true, repeatX: 1, repeatY: 1, maxAnisotropy: maxAniso });
}

function createRoofTileTextures(maxAniso: number) {
  const s = 256;
  const [cA, ctxA] = makeCanvas(s, s);
  const hf = new Float32Array(s * s);
  ctxA.fillStyle = '#5c3123';
  ctxA.fillRect(0, 0, s, s);

  const rw = 24;
  const rh = 18;
  for (let y = 0; y < s; y += rh) {
    const off = (Math.floor(y / rh) % 2) * (rw / 2);
    for (let x = -rw; x < s + rw; x += rw) {
      const shade = Math.random();
      const grad = ctxA.createLinearGradient(x + off, y, x + off, y + rh);
      grad.addColorStop(0, `rgb(${112 + shade * 24},${58 + shade * 14},${42 + shade * 10})`);
      grad.addColorStop(0.75, `rgb(${84 + shade * 18},${42 + shade * 10},${30 + shade * 8})`);
      grad.addColorStop(1, '#2f1912');
      ctxA.fillStyle = grad;
      ctxA.fillRect(x + off + 1, y + 1, rw - 2, rh - 1);
      for (let yy = y; yy < Math.min(s, y + rh); yy++) {
        const t = (yy - y) / rh;
        for (let xx = Math.max(0, x + off); xx < Math.min(s, x + off + rw); xx++) {
          hf[yy * s + xx] = 0.25 + t * 0.65;
        }
      }
    }
  }
  const cN = heightToNormalCanvas(hf, s, s, 3.6);
  return {
    albedo: finalizeTexture(cA, { srgb: true, repeatX: 3, repeatY: 2, maxAnisotropy: maxAniso }),
    normal: finalizeTexture(cN, { srgb: false, repeatX: 3, repeatY: 2, maxAnisotropy: maxAniso }),
  };
}

function createWoodPlankTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const [c, ctx] = makeCanvas(s, s);
  ctx.fillStyle = '#5c4632';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 22) {
    const shade = Math.random();
    ctx.fillStyle = `rgb(${88 + shade * 26},${66 + shade * 18},${48 + shade * 14})`;
    ctx.fillRect(0, y + 1, s, 20);
    ctx.fillStyle = 'rgba(32,20,12,0.28)';
    for (let g = 0; g < 18; g++) {
      ctx.fillRect(0, y + 2 + Math.random() * 16, s, 1);
    }
    ctx.fillStyle = '#291c12';
    ctx.fillRect(0, y, s, 1.5);
  }
  return finalizeTexture(c, { srgb: true, repeatX: 2, repeatY: 2, maxAnisotropy: maxAniso });
}

function createFabricTextures(maxAniso: number) {
  const s = 256;
  const [cA, ctxA] = makeCanvas(s, s);
  const hf = new Float32Array(s * s);
  const imgA = ctxA.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const warp = Math.sin((x / s) * Math.PI * 64) * 0.5 + 0.5;
      const weft = Math.sin((y / s) * Math.PI * 64) * 0.5 + 0.5;
      const over = ((x >> 2) + (y >> 2)) & 1 ? warp : weft;
      const grain = valueNoiseTile(x / s, y / s, 16) * 0.2;
      const h = 0.25 + over * 0.55 + grain;
      hf[y * s + x] = h;
      const shade = Math.round(212 + (h - 0.55) * 44);
      const idx = (y * s + x) * 4;
      imgA.data[idx] = shade;
      imgA.data[idx + 1] = shade;
      imgA.data[idx + 2] = shade;
      imgA.data[idx + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  const cN = heightToNormalCanvas(hf, s, s, 2.2);
  return {
    albedo: finalizeTexture(cA, { srgb: true, repeatX: 3, repeatY: 3, maxAnisotropy: maxAniso }),
    normal: finalizeTexture(cN, { srgb: false, repeatX: 3, repeatY: 3, maxAnisotropy: maxAniso }),
  };
}

function createTireNormalTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const hf = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / 16);
    const localY = y % 16;
    for (let x = 0; x < w; x++) {
      const inGroove =
        (x > 38 && x < 46) ||
        (x > 82 && x < 90) ||
        localY < 3 ||
        (localY > 13 && (row % 2 === 0 ? x < 46 || x > 82 : x >= 46 && x <= 82));
      hf[y * w + x] = inGroove ? 0.12 : 0.88;
    }
  }
  const cN = heightToNormalCanvas(hf, w, h, 3.8);
  return finalizeTexture(cN, { srgb: false, repeatX: 1, repeatY: 4, maxAnisotropy: maxAniso });
}

function createWaterNormalTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const hf = new Float32Array(s * s);
  for (let y = 0; y < s; y++) {
    const v = y / s;
    const vr = v * Math.PI * 2;
    for (let x = 0; x < s; x++) {
      const u = x / s;
      const ur = u * Math.PI * 2;
      const w1 = Math.sin(ur * 3 + vr * 2) * 0.3;
      const w2 = Math.cos(ur * 5 - vr * 4) * 0.22;
      const w3 = Math.sin(ur * 9 + vr * 7) * 0.14;
      const n1 = valueNoiseTile(u, v, 8) * 0.25;
      const n2 = valueNoiseTile(u, v, 16) * 0.14;
      hf[y * s + x] = 0.5 + (w1 + w2 + w3) * 0.45 + n1 + n2;
    }
  }
  const cN = heightToNormalCanvas(hf, s, s, 2.8);
  return finalizeTexture(cN, { srgb: false, repeatX: 18, repeatY: 24, maxAnisotropy: maxAniso });
}

function createMetalRoughnessTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const [c, ctx] = makeCanvas(s, s);
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    const v = y / s;
    for (let x = 0; x < s; x++) {
      const u = x / s;
      const streak = valueNoiseTile(u, v * 0.18, 24);
      const grime = valueNoiseTile(u, v, 8);
      const val = Math.round(THREE.MathUtils.clamp(75 + streak * 55 + grime * 48, 40, 210));
      const idx = (y * s + x) * 4;
      img.data[idx] = val;
      img.data[idx + 1] = val;
      img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, { srgb: false, repeatX: 2, repeatY: 2, maxAnisotropy: maxAniso });
}

export function createProceduralTextures(
  size: number,
  maxAnisotropy: number
): ProceduralTextureSet {
  const sand = createSandTextures(size, maxAnisotropy);
  const asphalt = createAsphaltTextures(size, maxAnisotropy);
  const rock = createRockTextures(Math.min(size, 512), maxAnisotropy);
  const concreteAlbedo = createConcreteTexture(maxAnisotropy);
  const stuccoAlbedo = createStuccoTexture(maxAnisotropy);
  const corrugatedAlbedo = createCorrugatedTexture(maxAnisotropy);
  const tireTread = createTireTreadTexture(maxAnisotropy);
  const buggyPlate = createBuggyPlateTexture(maxAnisotropy, false);
  const buggyPlateRust = createBuggyPlateTexture(maxAnisotropy, true);
  const dashboardGauges = createDashboardGaugesTexture();
  const roadSignWarn = createRoadSignWarnTexture();
  const dustPuff = createDustPuffTexture();
  const contactShadow = createContactShadowTexture();
  const tireTrack = createTireTrackTexture();
  const stormWall = createStormWallTexture();
  const cityGlass = createCityGlassFacade(size, maxAnisotropy);
  const brickFacade = createBrickFacade(size, maxAnisotropy);
  const cottageWallAlbedo = createCottageWallTexture(maxAnisotropy);
  const roofTile = createRoofTileTextures(maxAnisotropy);
  const woodPlankAlbedo = createWoodPlankTexture(maxAnisotropy);
  const fabric = createFabricTextures(maxAnisotropy);
  const tireNormal = createTireNormalTexture(maxAnisotropy);
  const waterNormal = createWaterNormalTexture(maxAnisotropy);
  const metalRoughness = createMetalRoughnessTexture(maxAnisotropy);

  return {
    sandAlbedo: sand.albedo,
    sandNormal: sand.normal,
    sandRoughness: sand.roughness,
    asphaltAlbedo: asphalt.albedo,
    asphaltNormal: asphalt.normal,
    asphaltRoughness: asphalt.roughness,
    concreteAlbedo,
    stuccoAlbedo,
    corrugatedAlbedo,
    rockAlbedo: rock.albedo,
    rockNormal: rock.normal,
    rockRoughness: rock.roughness,
    tireTread,
    buggyPlate,
    buggyPlateRust,
    dashboardGauges,
    roadSignWarn,
    dustPuff,
    contactShadow,
    tireTrack,
    stormWall,
    cityGlassAlbedo: cityGlass.albedo,
    cityGlassNormal: cityGlass.normal,
    cityGlassRoughness: cityGlass.roughness,
    brickFacadeAlbedo: brickFacade.albedo,
    brickFacadeNormal: brickFacade.normal,
    cottageWallAlbedo,
    roofTileAlbedo: roofTile.albedo,
    roofTileNormal: roofTile.normal,
    woodPlankAlbedo,
    fabricNormal: fabric.normal,
    fabricAlbedo: fabric.albedo,
    tireNormal,
    waterNormal,
    metalRoughness,
    dispose() {
      sand.albedo.dispose();
      sand.normal.dispose();
      sand.roughness.dispose();
      asphalt.albedo.dispose();
      asphalt.normal.dispose();
      asphalt.roughness.dispose();
      concreteAlbedo.dispose();
      stuccoAlbedo.dispose();
      corrugatedAlbedo.dispose();
      rock.albedo.dispose();
      rock.normal.dispose();
      rock.roughness.dispose();
      tireTread.dispose();
      buggyPlate.dispose();
      buggyPlateRust.dispose();
      dashboardGauges.dispose();
      roadSignWarn.dispose();
      dustPuff.dispose();
      contactShadow.dispose();
      tireTrack.dispose();
      stormWall.dispose();
      cityGlass.albedo.dispose();
      cityGlass.normal.dispose();
      cityGlass.roughness.dispose();
      brickFacade.albedo.dispose();
      brickFacade.normal.dispose();
      cottageWallAlbedo.dispose();
      roofTile.albedo.dispose();
      roofTile.normal.dispose();
      woodPlankAlbedo.dispose();
      fabric.albedo.dispose();
      fabric.normal.dispose();
      tireNormal.dispose();
      waterNormal.dispose();
      metalRoughness.dispose();
    },
  };
}
