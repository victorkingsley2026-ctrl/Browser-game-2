import type { MapId } from './types';

// Shared deterministic terrain heightfield math + exact triangle barycentric sampling.
// Guarantees 0.000m mismatch between rendered Three.js terrain and Jolt/ground physics!
// All 4 maps (city, village, desert, snow) feature:
//   - A coastal western sea/bay basin (x < -98) below WATER_LEVEL = -2.0m for working Seaport, boats & ships.
//   - A flat eastern Airport runway plateau centered at (155, -40) for planes & fighter jets.
//   - Flat smooth asphalt highways/streets & town pads.

export const WATER_LEVEL = -2.0;
export const AIRPORT_CENTER = { x: 155, z: -40 };
export const SEAPORT_CENTER = { x: -102, z: 20 };

export interface TerrainHeightfield {
  mapId: MapId;
  size: number;
  halfSize: number;
  segments: number;
  stride: number; // segments + 1
  cellSize: number;
  heights: Float32Array;
}

let activeMapId: MapId = 'city';
let activeHeightfield: TerrainHeightfield | null = null;

export function setActiveTerrainMap(mapId: MapId): void {
  activeMapId = mapId;
}

export function getActiveTerrainMap(): MapId {
  return activeMapId;
}

export function setActiveHeightfield(hf: TerrainHeightfield | null): void {
  activeHeightfield = hf;
}

export function getActiveHeightfield(): TerrainHeightfield | null {
  return activeHeightfield;
}

function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function highwayCenterX(z: number, mapId: MapId = activeMapId): number {
  switch (mapId) {
    case 'city':
      return Math.abs(z) < 220 ? 0 : Math.sin((z - Math.sign(z) * 220) * 0.012) * 22;
    case 'snow':
      return Math.sin(z * 0.0072 + 0.15) * 28 + Math.cos(z * 0.0038) * 10;
    case 'desert':
      return Math.sin(z * 0.008 + 0.3) * 26 + Math.cos(z * 0.0035) * 12;
    case 'village':
    default:
      return Math.sin(z * 0.0068 + 0.2) * 24 + Math.cos(z * 0.0036) * 10;
  }
}

export function highwayTangentAngle(z: number, mapId: MapId = activeMapId): number {
  const dz = 0.5;
  const dx = highwayCenterX(z + dz, mapId) - highwayCenterX(z - dz, mapId);
  return Math.atan2(dx, dz * 2);
}

export function crossRoadZ(x: number, mapId: MapId = activeMapId): number {
  switch (mapId) {
    case 'city':
      return -20;
    case 'snow':
      return 8 + Math.sin(x * 0.0065 - 0.2) * 14;
    case 'desert':
      return -16 + Math.sin(x * 0.007 + 0.25) * 16;
    case 'village':
    default:
      return 12 + Math.sin(x * 0.0065 - 0.2) * 14;
  }
}

export function crossRoadTangentAngle(x: number, mapId: MapId = activeMapId): number {
  const dx = 0.5;
  const dz = crossRoadZ(x + dx, mapId) - crossRoadZ(x - dx, mapId);
  return Math.atan2(dz, dx * 2);
}

export function isPointInWater(x: number, z: number, mapId: MapId = activeMapId): boolean {
  return analyticGroundHeightAt(x, z, mapId) < WATER_LEVEL - 0.08;
}

export function roadBlendFactor(x: number, z: number, mapId: MapId = activeMapId): number {
  let blend = 0;

  if (z >= -360 && z <= 330) {
    const dist = Math.abs(x - highwayCenterX(z, mapId));
    const inner = mapId === 'city' ? 7.8 : 6.0;
    const outer = mapId === 'city' ? 14.5 : 14.0;
    if (dist <= inner) blend = 1;
    else if (dist < outer) {
      const t = (dist - inner) / (outer - inner);
      blend = Math.max(blend, 1 - t * t * (3 - 2 * t));
    }
  }

  if (mapId === 'city') {
    for (const rz of [-125, -20, 95]) {
      const dist = Math.abs(z - rz);
      if (x > -96 && x < 185) {
        if (dist <= 6.2) blend = 1;
        else if (dist < 13) {
          const t = (dist - 6.2) / 6.8;
          blend = Math.max(blend, 1 - t * t * (3 - 2 * t));
        }
      }
    }
    for (const rx of [-72, 72]) {
      const dist = Math.abs(x - rx);
      if (z > -205 && z < 205) {
        if (dist <= 5.6) blend = 1;
        else if (dist < 12) {
          const t = (dist - 5.6) / 6.4;
          blend = Math.max(blend, 1 - t * t * (3 - 2 * t));
        }
      }
    }
  } else if (x >= -96 && x <= 210) {
    const dist = Math.abs(z - crossRoadZ(x, mapId));
    if (dist <= 5.2) blend = 1;
    else if (dist < 12.5) {
      const t = (dist - 5.2) / 7.3;
      blend = Math.max(blend, 1 - t * t * (3 - 2 * t));
    }
  }

  return blend;
}

export function isPointOnRoad(x: number, z: number, mapId: MapId = activeMapId): boolean {
  if (z >= -355 && z <= 325) {
    const hw = mapId === 'city' ? 7.4 : 5.6;
    if (Math.abs(x - highwayCenterX(z, mapId)) < hw) return true;
  }
  if (mapId === 'city') {
    for (const rz of [-125, -20, 95]) {
      if (x > -96 && x < 185 && Math.abs(z - rz) < 6.0) return true;
    }
    for (const rx of [-72, 72]) {
      if (z > -200 && z < 200 && Math.abs(x - rx) < 5.4) return true;
    }
  } else if (x >= -94 && x <= 205 && Math.abs(z - crossRoadZ(x, mapId)) < 5.0) {
    return true;
  }
  // Airport runway is paved tarmac
  if (Math.abs(x - AIRPORT_CENTER.x) < 26 && Math.abs(z - AIRPORT_CENTER.z) < 68) {
    return true;
  }
  return false;
}

function applySharedInfrastructure(x: number, z: number, rawH: number, mapId: MapId): number {
  let h = rawH;

  // 1. Flat elevated pad for the eastern Airport runway & apron (y = 0.85m)
  const apDx = Math.abs(x - AIRPORT_CENTER.x);
  const apDz = Math.abs(z - AIRPORT_CENTER.z);
  const apBlendX = 1 - smoothstep(34, 62, apDx);
  const apBlendZ = 1 - smoothstep(66, 98, apDz);
  const apBlend = apBlendX * apBlendZ;
  if (apBlend > 0.001) {
    h = h * (1 - apBlend) + 0.85 * apBlend;
  }

  // 2. Flatten central town/facility corridor so buildings/garages/weapon stores sit cleanly
  if (x > -78 && x < 82 && z > -155 && z < 155) {
    const cBlend =
      (1 - smoothstep(54, 82, Math.abs(x))) * (1 - smoothstep(115, 155, Math.abs(z)));
    const targetTownY = mapId === 'city' ? 0.35 : mapId === 'desert' ? 0.8 : 0.65;
    h = h * (1 - cBlend * 0.88) + targetTownY * (cBlend * 0.88);
  }

  // 3. Western coastal bay & ocean basin for Seaport, boats, ships & swimming (x < -88 drops cleanly below WATER_LEVEL = -2.0m)
  if (x < -74) {
    const seaT = smoothstep(-108, -74, x); // 0 = deep water, 1 = shoreline
    const floor = -6.8 + Math.sin(z * 0.024) * 0.55;
    h = floor * (1 - seaT) + h * seaT;
    if (x < -104) {
      h = Math.min(h, -3.4);
    }
  }

  // 4. Outer perimeter mountain / cliff ring (landward side only so sea opens cleanly to horizon!)
  if (x > -95) {
    const radial = Math.hypot(x - 10, z);
    if (radial > 320) {
      const rimT = smoothstep(320, 520, radial);
      const angle = Math.atan2(z, x);
      const ridge =
        (mapId === 'snow' ? 62 : mapId === 'desert' ? 42 : 36) +
        Math.sin(angle * 7 + 0.4) * 18 +
        Math.abs(Math.cos(angle * 5 - 0.8)) * 22;
      const shoreFade = smoothstep(-95, -20, x);
      h += rimT * ridge * shoreFade;
    }
  }

  return h;
}

export function analyticGroundHeightAt(x: number, z: number, mapId: MapId = activeMapId): number {
  let rawH = 0.6;
  const rBlend = roadBlendFactor(x, z, mapId);

  if (mapId === 'city') {
    const cityBase = 0.35 + Math.sin(x * 0.011) * 0.25 + Math.cos(z * 0.012) * 0.25;
    rawH = cityBase * (1 - rBlend * 0.9) + 0.35 * (rBlend * 0.9);
  } else if (mapId === 'desert') {
    const dune =
      0.85 +
      Math.sin(x * 0.018 + Math.cos(z * 0.012) * 1.1) * 2.8 +
      Math.cos(z * 0.015 - x * 0.008) * 1.9 +
      Math.sin(x * 0.06 + z * 0.05) * 0.14;
    rawH = dune * (1 - rBlend) + 0.85 * rBlend;
  } else if (mapId === 'snow') {
    const alpine =
      0.95 +
      Math.sin(x * 0.014 + Math.cos(z * 0.011)) * 3.8 +
      Math.cos(z * 0.013 - x * 0.01) * 2.6 +
      Math.sin(x * 0.04) * 0.3;
    rawH = alpine * (1 - rBlend) + 0.85 * rBlend;
  } else {
    // village
    const meadow =
      0.7 +
      Math.sin(x * 0.012 + Math.cos(z * 0.01) * 1.0) * 2.5 +
      Math.cos(z * 0.014 - x * 0.009) * 1.8 +
      Math.sin(x * 0.032 + z * 0.028) * 0.25;
    rawH = meadow * (1 - rBlend) + 0.7 * rBlend;
  }

  return applySharedInfrastructure(x, z, rawH, mapId);
}

export function buildTerrainHeightfield(
  mapId: MapId,
  size: number,
  segments: number
): TerrainHeightfield {
  const stride = segments + 1;
  const heights = new Float32Array(stride * stride);
  const halfSize = size * 0.5;
  const cellSize = size / segments;

  for (let iz = 0; iz < stride; iz++) {
    const z = -halfSize + iz * cellSize;
    for (let ix = 0; ix < stride; ix++) {
      const x = -halfSize + ix * cellSize;
      heights[iz * stride + ix] = analyticGroundHeightAt(x, z, mapId);
    }
  }

  return { mapId, size, halfSize, segments, stride, cellSize, heights };
}

export function sampleHeightfield(hf: TerrainHeightfield, x: number, z: number): number {
  const fx = (x + hf.halfSize) / hf.cellSize;
  const fz = (z + hf.halfSize) / hf.cellSize;

  if (fx <= 0 || fx >= hf.segments || fz <= 0 || fz >= hf.segments) {
    return analyticGroundHeightAt(x, z, hf.mapId);
  }

  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const u = fx - ix;
  const v = fz - iz;
  const row0 = iz * hf.stride;
  const row1 = row0 + hf.stride;

  const h00 = hf.heights[row0 + ix];
  const h10 = hf.heights[row0 + ix + 1];
  const h01 = hf.heights[row1 + ix];
  const h11 = hf.heights[row1 + ix + 1];

  if (u + v <= 1.0) {
    return h00 + (h10 - h00) * u + (h01 - h00) * v;
  }
  return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}

export function groundHeightAt(x: number, z: number): number {
  if (activeHeightfield && activeHeightfield.mapId === activeMapId) {
    return sampleHeightfield(activeHeightfield, x, z);
  }
  return analyticGroundHeightAt(x, z, activeMapId);
}

export function drivableSurfaceHeightAt(x: number, z: number): number {
  const base = groundHeightAt(x, z);
  if (isPointOnRoad(x, z, activeMapId)) {
    return Math.max(WATER_LEVEL + 0.35, base + 0.08);
  }
  return base;
}

export function groundNormalAt(
  x: number,
  z: number,
  out: { x: number; y: number; z: number }
): { x: number; y: number; z: number } {
  const eps = 0.65;
  const hL = drivableSurfaceHeightAt(x - eps, z);
  const hR = drivableSurfaceHeightAt(x + eps, z);
  const hD = drivableSurfaceHeightAt(x, z - eps);
  const hU = drivableSurfaceHeightAt(x, z + eps);

  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const invLen = 1 / Math.hypot(nx, ny, nz);

  out.x = nx * invLen;
  out.y = ny * invLen;
  out.z = nz * invLen;
  return out;
}

export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export { hash2 };
