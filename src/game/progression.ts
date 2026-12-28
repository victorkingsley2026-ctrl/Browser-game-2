import { WORLD_MAPS } from './maps';
import type { CharacterId, MapId, PlayModeId, ProgressionState } from './types';

const STORAGE_KEY = 'desert_outrun_progression_v4';

export function createDefaultProgression(): ProgressionState {
  return {
    selectedCharacter: 'nomad',
    selectedMap: 'countryside',
    selectedVehicle: 'buggy',
    unlockedMaps: ['countryside', 'dustland', 'iron_canyon'],
    unlockAllFreeRoam: false,
    totalFuelCollected: 0,
    totalCheckpointsCleared: 0,
    bestTimesSec: {},
  };
}

export function loadProgression(): ProgressionState {
  if (typeof window === 'undefined') return createDefaultProgression();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgression();
    const parsed = JSON.parse(raw) as Partial<ProgressionState>;
    const def = createDefaultProgression();
    const unlocked = Array.isArray(parsed.unlockedMaps)
      ? Array.from(new Set([...def.unlockedMaps, ...parsed.unlockedMaps]))
      : def.unlockedMaps;
    return {
      selectedCharacter: (parsed.selectedCharacter && ['nomad', 'ranger', 'mechanic', 'volt_mech'].includes(parsed.selectedCharacter)
        ? parsed.selectedCharacter
        : def.selectedCharacter) as CharacterId,
      selectedMap: (parsed.selectedMap && parsed.selectedMap in WORLD_MAPS
        ? parsed.selectedMap
        : def.selectedMap) as MapId,
      selectedVehicle: parsed.selectedVehicle === 'truck' ? 'truck' : 'buggy',
      unlockedMaps: unlocked.filter((m): m is MapId => m in WORLD_MAPS),
      unlockAllFreeRoam: Boolean(parsed.unlockAllFreeRoam),
      totalFuelCollected: Math.max(0, Number(parsed.totalFuelCollected) || 0),
      totalCheckpointsCleared: Math.max(0, Number(parsed.totalCheckpointsCleared) || 0),
      bestTimesSec: parsed.bestTimesSec && typeof parsed.bestTimesSec === 'object' ? parsed.bestTimesSec : {},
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

export function isMapUnlocked(prog: ProgressionState, mapId: MapId): boolean {
  if (prog.unlockAllFreeRoam) return true;
  if (prog.unlockedMaps.includes(mapId)) return true;
  const def = WORLD_MAPS[mapId];
  return (
    prog.totalCheckpointsCleared >= def.unlockCheckpointsNeeded ||
    prog.totalFuelCollected >= def.unlockFuelNeeded
  );
}

export function evaluateNewUnlocks(prog: ProgressionState): MapId[] {
  const newlyUnlocked: MapId[] = [];
  (Object.keys(WORLD_MAPS) as MapId[]).forEach((id) => {
    const def = WORLD_MAPS[id];
    if (prog.unlockedMaps.includes(id)) return;
    if (
      prog.totalCheckpointsCleared >= def.unlockCheckpointsNeeded ||
      prog.totalFuelCollected >= def.unlockFuelNeeded
    ) {
      prog.unlockedMaps.push(id);
      newlyUnlocked.push(id);
    }
  });
  return newlyUnlocked;
}

export function recordBestTimeKey(mapId: MapId, mode: PlayModeId): string {
  return `${mapId}:${mode}`;
}
