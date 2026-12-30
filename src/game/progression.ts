import { WORLD_MAPS } from './maps';
import type { CharacterId, GenderId, MapId, OutfitId, PlayModeId, ProgressionState, VehicleId } from './types';

const STORAGE_KEY = 'frontline_horizon_progression_v6';

const VALID_VEHICLES: VehicleId[] = [
  'valkyrie_gt',
  'kestrel_sedan',
  'horizon_suv',
  'ironclad_4x4',
  'apex_v8',
  'nordic_rally',
];

const VALID_OUTFITS: OutfitId[] = [
  'civilian',
  'street_jacket',
  'desert_nomad',
  'winter_parka',
  'medic_vest',
  'army',
];
const FREE_OUTFITS: OutfitId[] = ['civilian', 'street_jacket', 'desert_nomad'];

export function createDefaultProgression(): ProgressionState {
  return {
    selectedCharacter: 'nomad',
    selectedGender: 'male',
    selectedOutfit: 'civilian',
    ownedOutfits: [...FREE_OUTFITS],
    selectedMap: 'city',
    selectedVehicle: 'valkyrie_gt',
    ownedVehicles: ['valkyrie_gt'],
    cash: 2200, // Starter Cash ($)
    gold: 25, // Starter Gold (G)
    unlockedMaps: ['city', 'village', 'desert', 'snow'],
    unlockAllFreeRoam: true,
    totalFuelCollected: 0,
    totalCheckpointsCleared: 0,
    totalKills: 0,
    challenges: {},
    bestTimesSec: {},
    missionStats: {},
  };
}

export function loadProgression(): ProgressionState {
  if (typeof window === 'undefined') return createDefaultProgression();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgression();
    const parsed = JSON.parse(raw) as Partial<ProgressionState>;
    const def = createDefaultProgression();

    const ownedVehicles = Array.isArray(parsed.ownedVehicles)
      ? Array.from(
          new Set([
            'valkyrie_gt' as VehicleId,
            ...parsed.ownedVehicles.filter((v): v is VehicleId => VALID_VEHICLES.includes(v as VehicleId)),
          ])
        )
      : def.ownedVehicles;

    const ownedOutfits = Array.isArray(parsed.ownedOutfits)
      ? Array.from(
          new Set([
            ...FREE_OUTFITS,
            ...parsed.ownedOutfits.filter((o): o is OutfitId => VALID_OUTFITS.includes(o as OutfitId)),
          ])
        )
      : def.ownedOutfits;

    const selectedVehicle =
      parsed.selectedVehicle && VALID_VEHICLES.includes(parsed.selectedVehicle as VehicleId)
        ? (parsed.selectedVehicle as VehicleId)
        : def.selectedVehicle;

    const selectedMap =
      parsed.selectedMap && parsed.selectedMap in WORLD_MAPS
        ? (parsed.selectedMap as MapId)
        : def.selectedMap;

    const selectedOutfit: OutfitId =
      parsed.selectedOutfit && ownedOutfits.includes(parsed.selectedOutfit as OutfitId)
        ? (parsed.selectedOutfit as OutfitId)
        : 'civilian';

    return {
      selectedCharacter: (parsed.selectedCharacter &&
      ['nomad', 'ranger', 'mechanic', 'volt_mech'].includes(parsed.selectedCharacter)
        ? parsed.selectedCharacter
        : def.selectedCharacter) as CharacterId,
      selectedGender: (parsed.selectedGender === 'female' ? 'female' : 'male') as GenderId,
      selectedOutfit,
      ownedOutfits,
      selectedMap,
      selectedVehicle,
      ownedVehicles,
      cash: Math.max(0, Number.isFinite(parsed.cash) ? Math.floor(parsed.cash as number) : def.cash),
      gold: Math.max(0, Number.isFinite(parsed.gold) ? Math.floor(parsed.gold as number) : def.gold),
      unlockedMaps: ['city', 'village', 'desert', 'snow'],
      unlockAllFreeRoam: true,
      totalFuelCollected: Math.max(0, Number(parsed.totalFuelCollected) || 0),
      totalCheckpointsCleared: Math.max(0, Number(parsed.totalCheckpointsCleared) || 0),
      totalKills: Math.max(0, Number(parsed.totalKills) || 0),
      challenges:
        parsed.challenges && typeof parsed.challenges === 'object' ? parsed.challenges : {},
      bestTimesSec:
        parsed.bestTimesSec && typeof parsed.bestTimesSec === 'object' ? parsed.bestTimesSec : {},
      missionStats:
        parsed.missionStats && typeof parsed.missionStats === 'object' ? parsed.missionStats : {},
    };
  } catch {
    return createDefaultProgression();
  }
}

export function saveProgression(prog: ProgressionState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prog));
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

export function isMapUnlocked(_prog: ProgressionState, _mapId: MapId): boolean {
  return true;
}

export function evaluateNewUnlocks(_prog: ProgressionState): MapId[] {
  return [];
}

export function recordBestTimeKey(mapId: MapId, mode: PlayModeId): string {
  return `${mapId}:${mode}`;
}
