import { groundHeightAt } from './terrainMath';
import type {
  ActionOpponentState,
  FictionalWeaponItem,
  MapOpponentMarker,
  WorldMapDef,
} from './types';

// Cleanly decoupled Action Gameplay Foundation:
// Fictional tools/weapons inventory, opponent patrol/awareness AI, health/repair hooks,
// and vehicle/on-foot architecture. Kept completely separate from driving physics.

export interface ActionSystemState {
  weapons: FictionalWeaponItem[];
  activeWeaponIndex: number;
  cooldowns: Record<string, number>;
  opponents: ActionOpponentState[];
  lastEffectText: string;
}

export function createInitialWeapons(): FictionalWeaponItem[] {
  return [
    {
      id: 'flare',
      name: 'Signal Flare Launcher',
      shortName: 'Flare',
      charges: 3,
      maxCharges: 3,
      cooldownSec: 4,
      description: 'Marks nearby supplies and alerts sector scouts.',
    },
    {
      id: 'emp',
      name: 'EMP Pulse Emitter',
      shortName: 'EMP',
      charges: 2,
      maxCharges: 2,
      cooldownSec: 8,
      description: 'Fictional pulse that temporarily stalls pursuing scout rigs.',
    },
    {
      id: 'wrench',
      name: 'Field Repair Wrench',
      shortName: 'Repair',
      charges: 2,
      maxCharges: 2,
      cooldownSec: 6,
      description: 'Patches chassis damage on the move (+25 hull + character bonus).',
    },
    {
      id: 'scanner',
      name: 'Scrap Supply Scanner',
      shortName: 'Scan',
      charges: 9,
      maxCharges: 9,
      cooldownSec: 3,
      description: 'Pings the nearest fuel or hidden cache bearing.',
    },
  ];
}

export function createInitialOpponents(mapDef: WorldMapDef): ActionOpponentState[] {
  // Two lightweight AI scout markers patrolling between checkpoints/landmarks
  const cps = mapDef.checkpoints;
  if (cps.length < 4) return [];
  return [
    {
      id: 'scout-1',
      name: 'Dust Runner 01',
      x: cps[1].x + 12,
      y: groundHeightAt(cps[1].x + 12, cps[1].z),
      z: cps[1].z,
      yaw: cps[1].yaw,
      hp: 100,
      maxHp: 100,
      alertState: 'patrol',
      patrolIndex: 2,
    },
    {
      id: 'scout-2',
      name: 'Canyon Scout 02',
      x: cps[3].x - 10,
      y: groundHeightAt(cps[3].x - 10, cps[3].z),
      z: cps[3].z,
      yaw: cps[3].yaw,
      hp: 100,
      maxHp: 100,
      alertState: 'patrol',
      patrolIndex: 4 % cps.length,
    },
  ];
}

export function createActionState(mapDef: WorldMapDef): ActionSystemState {
  return {
    weapons: createInitialWeapons(),
    activeWeaponIndex: 2, // Field Repair Wrench ready
    cooldowns: {},
    opponents: createInitialOpponents(mapDef),
    lastEffectText: '',
  };
}

export function stepActionSystem(
  state: ActionSystemState,
  mapDef: WorldMapDef,
  playerX: number,
  playerZ: number,
  dt: number
): void {
  for (const key of Object.keys(state.cooldowns)) {
    state.cooldowns[key] = Math.max(0, state.cooldowns[key] - dt);
  }

  const cps = mapDef.checkpoints;
  if (cps.length === 0) return;

  for (const opp of state.opponents) {
    if (opp.alertState === 'disabled') continue;
    const distPlayer = Math.hypot(playerX - opp.x, playerZ - opp.z);
    if (distPlayer < 48) {
      opp.alertState = 'alert';
    } else if (distPlayer > 78) {
      opp.alertState = 'patrol';
    }

    const target = cps[opp.patrolIndex % cps.length];
    const dx = target.x - opp.x;
    const dz = target.z - opp.z;
    const d = Math.hypot(dx, dz);
    if (d < 8) {
      opp.patrolIndex = (opp.patrolIndex + 1) % cps.length;
    } else {
      const speed = opp.alertState === 'alert' ? 14.5 : 10.5;
      opp.yaw = Math.atan2(dx, dz);
      opp.x += (dx / d) * speed * dt;
      opp.z += (dz / d) * speed * dt;
      opp.y = groundHeightAt(opp.x, opp.z);
    }
  }
}

export function toOpponentMapMarkers(state: ActionSystemState): MapOpponentMarker[] {
  return state.opponents.map((o) => ({
    id: o.id,
    name: o.name,
    x: o.x,
    z: o.z,
    yaw: o.yaw,
    alertState: o.alertState,
  }));
}
