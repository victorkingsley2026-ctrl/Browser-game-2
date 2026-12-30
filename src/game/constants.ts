import type {
  ArmorTierId,
  BuggyLoadout,
  CheckpointConfig,
  DecalId,
  FuelNodeConfig,
  GraphicsPreset,
  GraphicsQuality,
  LandmarkMapItem,
  LoadoutStats,
  NitroTierId,
  PaintWearId,
  SupplyCacheConfig,
  TireTreadId,
} from './types';
import { crossRoadTangentAngle, crossRoadZ, highwayCenterX, highwayTangentAngle } from './terrainMath';

export const WORLD_RADIUS = 740;
export const PLAYABLE_RADIUS = 350;
export const HIGHWAY_HALF_WIDTH = 5.8;
export const CROSSROAD_HALF_WIDTH = 4.9;
export const HIGHWAY_Z_MIN = -380;
export const HIGHWAY_Z_MAX = 340;
export const CROSSROAD_X_MIN = -305;
export const CROSSROAD_X_MAX = 305;

export const STORM_START_Z = 285;
export const STORM_END_Z = -310;
export const STORM_DURATION_SEC = 195;
export const STORM_SPEED = (STORM_START_Z - STORM_END_Z) / STORM_DURATION_SEC;

export const START_POS = {
  x: highwayCenterX(185),
  z: 185,
  yaw: Math.PI, // Facing north (-Z) toward South Petrol Station & Overpass
};

export const LANDMARKS: LandmarkMapItem[] = [
  {
    id: 'station-south',
    label: 'Apex Fuel Depot',
    kind: 'station',
    x: highwayCenterX(92) + 21,
    z: 92,
    w: 22,
    d: 18,
  },
  {
    id: 'overpass',
    label: 'Collapsed Overpass',
    kind: 'overpass',
    x: highwayCenterX(-58),
    z: -58,
    w: 26,
    d: 8,
  },
  {
    id: 'station-north',
    label: 'Mesa Petrol Station',
    kind: 'station',
    x: highwayCenterX(-138) - 23,
    z: -138,
    w: 22,
    d: 18,
  },
  {
    id: 'settlement-west',
    label: 'Dustwater Settlement',
    kind: 'settlement',
    x: -132,
    z: crossRoadZ(-132) + 20,
    w: 36,
    d: 26,
  },
  {
    id: 'settlement-east',
    label: 'Relay Outpost East',
    kind: 'settlement',
    x: 148,
    z: crossRoadZ(148) - 18,
    w: 32,
    d: 24,
  },
  {
    id: 'canyon-north',
    label: 'Iron Canyon Pass',
    kind: 'canyon',
    x: highwayCenterX(-248),
    z: -248,
    w: 34,
    d: 58,
  },
];

// Core 5 Fuel Container Mission Objectives spread across landmarks & dunes
export const FUEL_NODES: FuelNodeConfig[] = [
  {
    id: 'fuel-1',
    label: 'Apex Fuel Depot',
    x: highwayCenterX(92) + 12,
    z: 92,
  },
  {
    id: 'fuel-2',
    label: 'Dustwater Settlement',
    x: -124,
    z: crossRoadZ(-124) + 12,
  },
  {
    id: 'fuel-3',
    label: 'Collapsed Overpass',
    x: highwayCenterX(-58) + 8,
    z: -58,
  },
  {
    id: 'fuel-4',
    label: 'Relay Outpost East',
    x: 142,
    z: crossRoadZ(142) - 11,
  },
  {
    id: 'fuel-5',
    label: 'Iron Canyon North',
    x: highwayCenterX(-256),
    z: -256,
  },
];

// Hidden Bonus Supply Locations (repair + fuel + boost)
export const SUPPLY_CACHES: SupplyCacheConfig[] = [
  {
    id: 'supply-1',
    label: 'Mesa Station Backlot',
    x: highwayCenterX(-138) - 29,
    z: -146,
  },
  {
    id: 'supply-2',
    label: 'South Dune Hollow',
    x: -88,
    z: 118,
  },
  {
    id: 'supply-3',
    label: 'East Ridge Cache',
    x: 108,
    z: -126,
  },
];

// Open-World Rally Racing Route Checkpoints (loop visible on terrain & mini-map)
export const RACE_CHECKPOINTS: CheckpointConfig[] = [
  { id: 'cp-1', index: 1, x: highwayCenterX(140), z: 140, yaw: highwayTangentAngle(140) },
  { id: 'cp-2', index: 2, x: highwayCenterX(35), z: 35, yaw: highwayTangentAngle(35) },
  { id: 'cp-3', index: 3, x: highwayCenterX(-24), z: crossRoadZ(highwayCenterX(-24)), yaw: crossRoadTangentAngle(0) + Math.PI / 2 },
  { id: 'cp-4', index: 4, x: 96, z: crossRoadZ(96), yaw: crossRoadTangentAngle(96) + Math.PI / 2 },
  { id: 'cp-5', index: 5, x: highwayCenterX(-110), z: -110, yaw: highwayTangentAngle(-110) },
  { id: 'cp-6', index: 6, x: highwayCenterX(-205), z: -205, yaw: highwayTangentAngle(-205) },
];

export const DEFAULT_LOADOUT: BuggyLoadout = {
  paintWear: 'sunbleached',
  armorPlates: 'reinforced',
  tireTread: 'allterrain',
  nitroTier: 'stock',
  decal: 'stripes',
};

export const PAINT_WEAR_OPTIONS: Array<{
  id: PaintWearId;
  label: string;
  desc: string;
  color: string;
  accent: string;
  roughness: number;
  metalness: number;
  swatch: string;
}> = [
  {
    id: 'factory',
    label: 'Desert Gold',
    desc: 'Fresh metallic clearcoat with minimal wear.',
    color: '#c98e46',
    accent: '#23201d',
    roughness: 0.34,
    metalness: 0.72,
    swatch: '#c98e46',
  },
  {
    id: 'sunbleached',
    label: 'Sun-Bleached',
    desc: 'Dust-dusted ochre steel tuned for desert heat.',
    color: '#b8875a',
    accent: '#2e2923',
    roughness: 0.56,
    metalness: 0.48,
    swatch: '#b8875a',
  },
  {
    id: 'gunmetal',
    label: 'Gunmetal Ops',
    desc: 'Tactical matte charcoal with ember stripes.',
    color: '#3e4246',
    accent: '#d96f24',
    roughness: 0.46,
    metalness: 0.82,
    swatch: '#3e4246',
  },
  {
    id: 'rust',
    label: 'Rust Survivor',
    desc: 'Heavily oxidized iron plates & battle scars.',
    color: '#7c4329',
    accent: '#1e1915',
    roughness: 0.78,
    metalness: 0.42,
    swatch: '#7c4329',
  },
];

export const ARMOR_OPTIONS: Array<{
  id: ArmorTierId;
  label: string;
  desc: string;
  damageTakenMul: number;
  accelMul: number;
  massLabel: string;
}> = [
  {
    id: 'lightweight',
    label: 'Lightweight',
    desc: 'Stripped chassis for peak launch & agility.',
    damageTakenMul: 1.18,
    accelMul: 1.12,
    massLabel: '1,180 kg',
  },
  {
    id: 'reinforced',
    label: 'Reinforced',
    desc: 'Bolted side armor & bullbar protection.',
    damageTakenMul: 0.85,
    accelMul: 1.0,
    massLabel: '1,420 kg',
  },
  {
    id: 'heavy',
    label: 'Heavy Siege',
    desc: 'Ramming plow & armored flank shielding.',
    damageTakenMul: 0.56,
    accelMul: 0.9,
    massLabel: '1,690 kg',
  },
  {
    id: 'warlord',
    label: 'Warlord Cage',
    desc: 'Welded spike plow, window slats & max plating.',
    damageTakenMul: 0.38,
    accelMul: 0.86,
    massLabel: '1,840 kg',
  },
];

export const NITRO_OPTIONS: Array<{
  id: NitroTierId;
  label: string;
  desc: string;
  powerMul: number;
  drainMul: number;
  regenMul: number;
}> = [
  {
    id: 'stock',
    label: 'Stock',
    desc: 'Standard single-stage boost bottle.',
    powerMul: 1.0,
    drainMul: 1.0,
    regenMul: 1.0,
  },
  {
    id: 'twinstage',
    label: 'Twin-Stage',
    desc: 'Dual rear canisters for harder surge.',
    powerMul: 1.32,
    drainMul: 0.92,
    regenMul: 1.25,
  },
  {
    id: 'overdrive',
    label: 'Overdrive',
    desc: 'Supercharged wasteland injector.',
    powerMul: 1.65,
    drainMul: 0.78,
    regenMul: 1.55,
  },
];

export const DECAL_OPTIONS: Array<{
  id: DecalId;
  label: string;
  swatch: string;
}> = [
  { id: 'clean', label: 'Clean', swatch: '#64748b' },
  { id: 'stripes', label: 'Stripes', swatch: '#d97706' },
  { id: 'hazard', label: 'Hazard', swatch: '#eab308' },
  { id: 'warband', label: 'Warband', swatch: '#b91c1c' },
  { id: 'scorched', label: 'Scorched', swatch: '#57534e' },
];

export const TIRE_OPTIONS: Array<{
  id: TireTreadId;
  label: string;
  desc: string;
  sandGripMul: number;
  roadGripMul: number;
  topSpeedMul: number;
  fuelDrainMul: number;
}> = [
  {
    id: 'allterrain',
    label: 'All-Terrain',
    desc: 'Balanced traction across highway & dunes.',
    sandGripMul: 1.0,
    roadGripMul: 1.0,
    topSpeedMul: 1.0,
    fuelDrainMul: 1.0,
  },
  {
    id: 'dunepaddle',
    label: 'Dune Paddle',
    desc: 'Deep sand scoops boost off-road bite.',
    sandGripMul: 1.28,
    roadGripMul: 0.88,
    topSpeedMul: 0.96,
    fuelDrainMul: 1.04,
  },
  {
    id: 'rallyslick',
    label: 'Rally Hard',
    desc: 'Higher highway top speed & razor handling.',
    sandGripMul: 0.88,
    roadGripMul: 1.24,
    topSpeedMul: 1.08,
    fuelDrainMul: 0.95,
  },
];

export function computeLoadoutStats(loadout: BuggyLoadout): LoadoutStats {
  const armor = ARMOR_OPTIONS.find((a) => a.id === loadout.armorPlates) ?? ARMOR_OPTIONS[1];
  const tire = TIRE_OPTIONS.find((t) => t.id === loadout.tireTread) ?? TIRE_OPTIONS[0];
  const nitro = NITRO_OPTIONS.find((n) => n.id === loadout.nitroTier) ?? NITRO_OPTIONS[0];
  const tireRadiusScale =
    loadout.tireTread === 'dunepaddle'
      ? 1.05
      : loadout.tireTread === 'rallyslick'
      ? 0.96
      : 1.0;
  return {
    accelMul: armor.accelMul,
    topSpeedMul: tire.topSpeedMul,
    sandGripMul: tire.sandGripMul,
    roadGripMul: tire.roadGripMul,
    damageTakenMul: armor.damageTakenMul,
    fuelDrainMul: tire.fuelDrainMul,
    tireRadiusScale,
    nitroPowerMul: nitro.powerMul,
    nitroDrainMul: nitro.drainMul,
    nitroRegenMul: nitro.regenMul,
    massLabel: armor.massLabel,
  };
}

export const VEHICLE_SPEC = {
  maxSpeed: 39,
  boostMaxSpeed: 52,
  reverseMaxSpeed: 14,
  acceleration: 19.5,
  boostAcceleration: 31,
  brakeDecel: 30,
  coastDragSand: 0.39,
  coastDragRoad: 0.22,
  steerMaxAngle: 0.54,
  steerSpeed: 4.8,
  wheelBase: 2.94,
  trackWidth: 2.18,
  wheelRadius: 0.54,
  collisionRadius: 1.62,
  fuelDrainIdle: 0.12,
  fuelDrainDrive: 0.62,
  fuelDrainBoost: 1.65,
  fuelPickupAmount: 36,
  boostPickupAmount: 45,
  supplyFuelAmount: 24,
  supplyHealAmount: 28,
  supplyBoostAmount: 40,
  boostDrainRate: 24,
  boostRegenRate: 8.5,
  stormDamagePerSec: 8.5,
};

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPreset> = {
  low: {
    maxPixelRatio: 1.0,
    shadows: false,
    shadowMapSize: 512,
    useNormalMaps: false,
    textureSize: 256,
    rockCount: 115,
    vegetationCount: 95,
    dustPoolSize: 95,
    tireTrackCount: 180,
    ambientWindCount: 90,
    terrainSegments: 96,
    fogDensity: 0.0033,
  },
  medium: {
    maxPixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    useNormalMaps: true,
    textureSize: 512,
    rockCount: 205,
    vegetationCount: 165,
    dustPoolSize: 160,
    tireTrackCount: 280,
    ambientWindCount: 155,
    terrainSegments: 132,
    fogDensity: 0.0029,
  },
  high: {
    maxPixelRatio: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    useNormalMaps: true,
    textureSize: 512,
    rockCount: 280,
    vegetationCount: 230,
    dustPoolSize: 220,
    tireTrackCount: 380,
    ambientWindCount: 220,
    terrainSegments: 160,
    fogDensity: 0.0026,
  },
};

export function detectDefaultQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'medium';
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches;
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const lowMemory =
    typeof (navigator as Navigator & { deviceMemory?: number }).deviceMemory === 'number' &&
    ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
  if (coarsePointer || mobileUa || lowMemory) {
    return 'low';
  }
  return 'high';
}

export function isSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}
