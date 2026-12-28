import type { MapId } from './types';

// Shared deterministic terrain heightfield math + exact triangle barycentric sampling.
// Guarantees 0.000m mismatch between the rendered Three.js PlaneGeometry and vehicle wheel physics!

export interface TerrainHeightfield {
  mapId: MapId;
  size: number;
  halfSize: number;
  segments: number;
  stride: number; // segments + 1
  cellSize: number;
  heights: Float32Array;
}

let activeMapId: MapId = 'dustland';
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
    case 'iron_canyon':
      return Math.sin(z * 0.011 + 0.4) * 52 + Math.cos(z * 0.0052) * 28;
    case 'dead_city':
      // Straight boulevard avenue with gentle outer bend
      return Math.abs(z) < 220 ? 0 : Math.sin((z - Math.sign(z) * 220) * 0.012) * 28;
    case 'coastal_run':
      // Sweeping cliffside coastal highway on the east edge of the ocean
      return 34 + Math.sin(z * 0.0092) * 24 + Math.cos(z * 0.0042) * 14;
    case 'countryside':
      return Math.sin(z * 0.0074 + 0.25) * 44 + Math.cos(z * 0.0036) * 18;
    case 'dustland':
    default:
      return Math.sin(z * 0.0088) * 38 + Math.sin(z * 0.0038 + 0.6) * 24;
  }
}

export function highwayTangentAngle(z: number, mapId: MapId = activeMapId): number {
  const dz = 0.5;
  const dx = highwayCenterX(z + dz, mapId) - highwayCenterX(z - dz, mapId);
  return Math.atan2(dx, dz * 2);
}

export function crossRoadZ(x: number, mapId: MapId = activeMapId): number {
  switch (mapId) {
    case 'iron_canyon':
      return 12 + Math.sin(x * 0.0095 - 0.5) * 32;
    case 'dead_city':
      // Clean urban cross-avenue grid
      return -20;
    case 'coastal_run':
      return -65 + Math.sin(x * 0.0085) * 18;
    case 'countryside':
      return 8 + Math.sin(x * 0.0068 - 0.3) * 24;
    case 'dustland':
    default:
      return -24 + Math.sin(x * 0.0072 + 0.35) * 28;
  }
}

export function crossRoadTangentAngle(x: number, mapId: MapId = activeMapId): number {
  const dx = 0.5;
  const dz = crossRoadZ(x + dx, mapId) - crossRoadZ(x - dx, mapId);
  return Math.atan2(dz, dx * 2);
}

export function roadBlendFactor(x: number, z: number, mapId: MapId = activeMapId): number {
  let blend = 0;

  if (z >= -385 && z <= 345) {
    const dist = Math.abs(x - highwayCenterX(z, mapId));
    const inner = mapId === 'dead_city' ? 8.2 : mapId === 'iron_canyon' ? 5.6 : 6.4;
    const outer = mapId === 'dead_city' ? 16.5 : 18.0;
    if (dist <= inner) {
      blend = 1;
    } else if (dist < outer) {
      const t = (dist - inner) / (outer - inner);
      blend = Math.max(blend, 1 - t * t * (3 - 2 * t));
    }
  }

  // Secondary cross-roads
  if (mapId === 'dead_city') {
    // Urban boulevard grid along z = -20, z = -125, z = 95 and x = -95, x = 95
    for (const rz of [-125, -20, 95]) {
      const dist = Math.abs(z - rz);
      if (dist <= 6.8 && Math.abs(x) < 250) blend = 1;
      else if (dist < 14 && Math.abs(x) < 250) {
        const t = (dist - 6.8) / 7.2;
        blend = Math.max(blend, 1 - t * t * (3 - 2 * t));
      }
    }
    for (const rx of [-95, 95]) {
      const dist = Math.abs(x - rx);
      if (dist <= 6.2 && z > -210 && z < 210) blend = 1;
      else if (dist < 13 && z > -210 && z < 210) {
        const t = (dist - 6.2) / 6.8;
        blend = Math.max(blend, 1 - t * t * (3 - 2 * t));
      }
    }
  } else if (x >= -310 && x <= 310) {
    const skipForOcean = mapId === 'coastal_run' && x < -10;
    if (!skipForOcean) {
      const dist = Math.abs(z - crossRoadZ(x, mapId));
      const inner = 5.6;
      const outer = 16.0;
      if (dist <= inner) {
        blend = 1;
      } else if (dist < outer) {
        const t = (dist - inner) / (outer - inner);
        blend = Math.max(blend, 1 - t * t * (3 - 2 * t));
      }
    }
  }

  return blend;
}

export function isPointOnRoad(x: number, z: number, mapId: MapId = activeMapId): boolean {
  if (z >= -380 && z <= 340) {
    const hw = mapId === 'dead_city' ? 7.8 : mapId === 'iron_canyon' ? 5.2 : 6.0;
    if (Math.abs(x - highwayCenterX(z, mapId)) < hw) {
      return true;
    }
  }
  if (mapId === 'dead_city') {
    for (const rz of [-125, -20, 95]) {
      if (Math.abs(x) < 245 && Math.abs(z - rz) < 6.4) return true;
    }
    for (const rx of [-95, 95]) {
      if (z > -205 && z < 205 && Math.abs(x - rx) < 5.8) return true;
    }
    return false;
  }
  if (mapId === 'coastal_run' && x < -6) return false;
  if (x >= -305 && x <= 305 && Math.abs(z - crossRoadZ(x, mapId)) < 5.2) {
    return true;
  }
  return false;
}

// Flat landmark pads for Dustland Desert
const DUSTLAND_PADS: Array<{ x: number; z: number; inner: number; outer: number }> = [
  { x: highwayCenterX(185, 'dustland'), z: 185, inner: 18, outer: 32 },
  { x: highwayCenterX(92, 'dustland') + 21, z: 92, inner: 17, outer: 32 },
  { x: highwayCenterX(-138, 'dustland') - 23, z: -138, inner: 18, outer: 34 },
  { x: -132, z: crossRoadZ(-132, 'dustland') + 20, inner: 23, outer: 40 },
  { x: 148, z: crossRoadZ(148, 'dustland') - 18, inner: 21, outer: 36 },
];

function dustlandHeight(x: number, z: number): number {
  const roadGrade = Math.sin(z * 0.0095) * 1.45 + Math.cos(x * 0.0075) * 0.85;
  const duneA = Math.sin(x * 0.017 + Math.cos(z * 0.012) * 1.35) * 4.0;
  const duneB = Math.cos(z * 0.015 - x * 0.008) * 2.9;
  const ridgeRaw = Math.sin(x * 0.029 + z * 0.024);
  const ridge = (1.0 - Math.abs(ridgeRaw)) * 1.75 - 0.8;
  const micro = Math.sin(x * 0.088 + z * 0.062) * 0.16;

  const duneHeight = roadGrade + duneA + duneB + ridge + micro;
  const rBlend = roadBlendFactor(x, z, 'dustland');
  let h = duneHeight * (1 - rBlend) + (roadGrade + 0.08) * rBlend;

  for (let i = 0; i < DUSTLAND_PADS.length; i++) {
    const p = DUSTLAND_PADS[i];
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.outer) {
      const s = 1 - smoothstep(p.inner, p.outer, d);
      const padBase = Math.sin(p.z * 0.0095) * 1.45 + Math.cos(p.x * 0.0075) * 0.85 + 0.08;
      h = h * (1 - s) + padBase * s;
    }
  }

  // Canyon walls flanking northern corridor
  const canyonZ = smoothstep(-320, -255, z) * (1 - smoothstep(-215, -170, z));
  if (canyonZ > 0.001) {
    const cx = highwayCenterX(z, 'dustland');
    const distFromCenter = Math.abs(x - cx);
    const wallT = smoothstep(22, 54, distFromCenter) * (1 - smoothstep(95, 138, distFromCenter));
    const strata = Math.sin(x * 0.065) * 2.6 + Math.cos(z * 0.085) * 2.2;
    h += canyonZ * wallT * (25 + Math.max(0, strata));
  }

  // Outer mountain ring
  const radial = Math.hypot(x, z);
  if (radial > 348) {
    const rimT = smoothstep(348, 520, radial);
    const outerPeak = smoothstep(405, 710, radial);
    const angle = Math.atan2(z, x);
    const massif =
      Math.sin(angle * 7 + 0.4) * 22 +
      Math.cos(angle * 13 - 1.2) * 16 +
      Math.sin(angle * 23 + radial * 0.015) * 9.5 +
      Math.abs(Math.sin(angle * 5 - 0.8)) * 26;
    const ridgeDetail =
      Math.sin(x * 0.032) * Math.cos(z * 0.036) * 10.5 +
      Math.abs(Math.sin((x + z) * 0.021)) * 8.0;
    h += rimT * (48 + massif * 0.72) + outerPeak * (68 + ridgeDetail + Math.max(0, massif));
  }

  return h;
}

function ironCanyonHeight(x: number, z: number): number {
  const cx = highwayCenterX(z, 'iron_canyon');
  const distRoad = Math.abs(x - cx);
  const roadGrade = Math.sin(z * 0.0085) * 2.4 + Math.cos(z * 0.004) * 1.2;

  // Dramatic terraced red-rock gorge walls hugging the curving highway
  const gorgeWall = smoothstep(14, 58, distRoad);
  const strata =
    Math.sin(x * 0.045) * Math.cos(z * 0.038) * 6.5 +
    Math.floor(smoothstep(0, 1, (Math.sin(x * 0.019 + z * 0.014) + 1) * 0.5) * 4) * 2.6;
  const mesaHeight = gorgeWall * (28 + Math.max(0, strata));

  // Cross-road passage carved through the eastern/western canyon
  const crossDist = Math.abs(z - crossRoadZ(x, 'iron_canyon'));
  const crossCarve = 1 - smoothstep(10, 34, crossDist);

  // Subtle floor undulations along canyon bed
  const floorRough = Math.sin(x * 0.04 + z * 0.035) * 1.25 + Math.cos(z * 0.028) * 0.9;
  const rBlend = roadBlendFactor(x, z, 'iron_canyon');
  let h =
    (roadGrade + floorRough + mesaHeight * (1 - crossCarve * 0.88)) * (1 - rBlend) +
    (roadGrade + 0.08) * rBlend;

  // High outer peaks
  const radial = Math.hypot(x, z);
  if (radial > 335) {
    const rimT = smoothstep(335, 530, radial);
    const angle = Math.atan2(z, x);
    const peaks = 45 + Math.abs(Math.sin(angle * 9 + 0.7)) * 42 + Math.cos(x * 0.028) * 12;
    h += rimT * peaks;
  }
  return h;
}

function deadCityHeight(x: number, z: number): number {
  // Mostly flat asphalt urban basin with cracked elevation shifts and rubble perimeter hills
  const cityUndulation =
    Math.sin(x * 0.012) * 0.42 +
    Math.cos(z * 0.014) * 0.36;
  const rBlend = roadBlendFactor(x, z, 'dead_city');
  let h = cityUndulation * (1 - rBlend * 0.92);

  // Highway ramps & slight overpass depression near north edge
  const radial = Math.hypot(x, z);
  if (radial > 305) {
    const rimT = smoothstep(305, 520, radial);
    const angle = Math.atan2(z, x);
    const hills =
      34 +
      Math.sin(angle * 11) * 14 +
      Math.abs(Math.cos(angle * 6 + 1.1)) * 24 +
      Math.sin(x * 0.025) * 6;
    h += rimT * hills;
  }
  return h;
}

function coastalRunHeight(x: number, z: number): number {
  // Ocean lies west of x ≈ -26 at water level y = -2.2
  const roadX = highwayCenterX(z, 'coastal_run');
  const seaSlope = smoothstep(-58, 12, x); // 0 = seafloor, 1 = beach & coastal cliff base
  const beachBase = -6.2 + seaSlope * 8.6; // -6.2 under water -> +2.4 on coastal shelf

  // Eastern coastal mountains rising inland east of the highway
  const inland = smoothstep(roadX + 18, roadX + 145, x);
  const mountainWaves =
    Math.sin(z * 0.016 + x * 0.01) * 12 +
    Math.cos(x * 0.024 - z * 0.014) * 10 +
    Math.abs(Math.sin(z * 0.009)) * 24;
  const cliffHeight = inland * (36 + Math.max(0, mountainWaves));

  // Gentle dunes/shoreline variation along beach
  const shoreDetail = Math.sin(z * 0.032) * 0.9 + Math.cos(x * 0.055 + z * 0.04) * 0.45;
  const rBlend = roadBlendFactor(x, z, 'coastal_run');
  const roadElev = 3.2 + Math.sin(z * 0.01) * 1.45;

  let h = (beachBase + cliffHeight + shoreDetail * (0.3 + 0.7 * seaSlope)) * (1 - rBlend) + roadElev * rBlend;

  // Keep western seafloor low so water plane cleanly forms the ocean
  if (x < -12) {
    const seaFlatten = 1 - smoothstep(-60, -12, x);
    h = Math.min(h, -1.6 - seaFlatten * 4.5);
  }

  // Far north/south headlands closing the map naturally
  if (Math.abs(z) > 335 && x > -25) {
    const endT = smoothstep(335, 510, Math.abs(z));
    h += endT * (48 + Math.abs(Math.sin(x * 0.02)) * 28);
  }
  return h;
}

function countrysideHeight(x: number, z: number): number {
  // Gentle sunlit green meadow hills with flat smooth asphalt country road
  const roadGrade = Math.sin(z * 0.0065) * 1.4 + Math.cos(x * 0.006) * 0.9;
  const meadow =
    Math.sin(x * 0.012 + Math.cos(z * 0.01) * 1.1) * 3.4 +
    Math.cos(z * 0.014 - x * 0.009) * 2.5 +
    Math.sin(x * 0.032 + z * 0.028) * 0.45;
  const rBlend = roadBlendFactor(x, z, 'countryside');
  let h = (roadGrade + meadow) * (1 - rBlend) + (roadGrade + 0.08) * rBlend;

  // Soft green valley foothills circling the perimeter
  const radial = Math.hypot(x, z);
  if (radial > 335) {
    const rimT = smoothstep(335, 560, radial);
    const angle = Math.atan2(z, x);
    const hills =
      38 +
      Math.sin(angle * 8 + 0.5) * 18 +
      Math.abs(Math.cos(angle * 5 - 0.9)) * 22 +
      Math.sin(x * 0.022) * 8;
    h += rimT * hills;
  }
  return h;
}

export function analyticGroundHeightAt(x: number, z: number, mapId: MapId = activeMapId): number {
  switch (mapId) {
    case 'iron_canyon':
      return ironCanyonHeight(x, z);
    case 'dead_city':
      return deadCityHeight(x, z);
    case 'coastal_run':
      return coastalRunHeight(x, z);
    case 'countryside':
      return countrysideHeight(x, z);
    case 'dustland':
    default:
      return dustlandHeight(x, z);
  }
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

/**
 * Samples the EXACT rendered Three.js PlaneGeometry triangle surface at (x, z).
 * Three.js PlaneGeometry splits each quad (ix, iz) along the diagonal from (ix+1, iz) to (ix, iz+1):
 *   Triangle A: (0,0), (0,1), (1,0)  when u + v <= 1
 *   Triangle B: (1,0), (0,1), (1,1)  when u + v > 1
 * Because physics and visuals both read this exact heightfield, vehicles NEVER sink into terrain!
 */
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

/**
 * Primary terrain height query used across physics, props, pickups, and camera.
 * Uses the active triangle heightfield when loaded so wheels rest flush on the exact rendered triangles.
 */
export function groundHeightAt(x: number, z: number): number {
  if (activeHeightfield && activeHeightfield.mapId === activeMapId) {
    return sampleHeightfield(activeHeightfield, x, z);
  }
  return analyticGroundHeightAt(x, z, activeMapId);
}

/**
 * Exact drivable surface height including asphalt road ribbon lift (+0.08m)
 * so tires rest directly on top of the asphalt road surface rather than sinking 8cm inside it.
 */
export function drivableSurfaceHeightAt(x: number, z: number): number {
  const base = groundHeightAt(x, z);
  if (isPointOnRoad(x, z, activeMapId)) {
    return base + 0.08;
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
