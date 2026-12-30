import { AIRPORT_CENTER, SEAPORT_CENTER, crossRoadZ, highwayCenterX } from './terrainMath';
import type { MissionHudState, MissionTypeId, WorldMapDef } from './types';

// Payback 2 style open-world sandbox missions (completable, rewarded in $ and G):
//   1. Military Outpost Assault — Clear hostile raiders across depot & checkpoints
//   2. Street Checkpoint Race — Drive fast through 4 highway & crossroad gates
//   3. Survivor Rescue — Reach & extract stranded civilians back to the safe zone
//   4. Vehicle Delivery — Deliver an intact rig from town to Airport / Seaport

export interface MissionDef {
  id: MissionTypeId;
  title: string;
  shortLabel: string;
  desc: string;
  rewardCash: number;
  rewardGold: number;
  timeLimitSec: number;
}

export const MISSION_CATALOG: MissionDef[] = [
  {
    id: 'military_outpost',
    title: 'Military Outpost Clear',
    shortLabel: 'Outpost',
    desc: 'Eliminate 3 hostile raiders holding the northern sector.',
    rewardCash: 950,
    rewardGold: 10,
    timeLimitSec: 180,
  },
  {
    id: 'street_race',
    title: 'Highway Gate Run',
    shortLabel: 'Race',
    desc: 'Blast through 4 highway & crossroad checkpoints before time expires.',
    rewardCash: 800,
    rewardGold: 8,
    timeLimitSec: 95,
  },
  {
    id: 'rescue',
    title: 'Survivor Extraction',
    shortLabel: 'Rescue',
    desc: 'Reach the stranded survivor near the Seaport and bring them to the safe pad.',
    rewardCash: 900,
    rewardGold: 9,
    timeLimitSec: 140,
  },
  {
    id: 'delivery',
    title: 'Airfield Cargo Run',
    shortLabel: 'Delivery',
    desc: 'Deliver your vehicle swiftly to the eastern Airport runway tarmac.',
    rewardCash: 750,
    rewardGold: 7,
    timeLimitSec: 110,
  },
  {
    id: 'convoy_intercept',
    title: 'Sector Convoy Intercept',
    shortLabel: 'Intercept',
    desc: 'Take down 4 hostile raiders or patrol units across the open road.',
    rewardCash: 1200,
    rewardGold: 12,
    timeLimitSec: 165,
  },
  {
    id: 'checkpoint_blitz',
    title: 'Grand Circuit Blitz',
    shortLabel: 'Blitz',
    desc: 'Hit 5 high-speed checkpoints linking highway, coast, and airfield.',
    rewardCash: 1100,
    rewardGold: 11,
    timeLimitSec: 125,
  },
];

export interface ActiveMissionState {
  activeId: MissionTypeId | null;
  step: number;
  total: number;
  timerSec: number;
  elapsedSec: number;
  killsAtStart: number;
  waypoints: Array<{ x: number; z: number; label: string }>;
  completedCount: number;
}

export function createInitialMissionState(): ActiveMissionState {
  return {
    activeId: null,
    step: 0,
    total: 0,
    timerSec: 0,
    elapsedSec: 0,
    killsAtStart: 0,
    waypoints: [],
    completedCount: 0,
  };
}

export function startMission(
  state: ActiveMissionState,
  missionId: MissionTypeId,
  mapDef: WorldMapDef,
  currentKills: number
): MissionDef {
  const def = MISSION_CATALOG.find((m) => m.id === missionId) ?? MISSION_CATALOG[0];
  state.activeId = def.id;
  state.step = 0;
  state.timerSec = def.timeLimitSec;
  state.elapsedSec = 0;
  state.killsAtStart = currentKills;

  if (def.id === 'street_race') {
    const z1 = 110;
    const z2 = 20;
    const z3 = -75;
    state.waypoints = [
      { x: highwayCenterX(z1, mapDef.id), z: z1, label: 'Gate 1' },
      { x: highwayCenterX(z2, mapDef.id), z: z2, label: 'Gate 2' },
      { x: 64, z: crossRoadZ(64, mapDef.id), label: 'Gate 3' },
      { x: highwayCenterX(z3, mapDef.id), z: z3, label: 'Finish Gate' },
    ];
    state.total = state.waypoints.length;
  } else if (def.id === 'rescue') {
    state.waypoints = [
      { x: SEAPORT_CENTER.x + 14, z: SEAPORT_CENTER.z + 2, label: 'Stranded Survivor' },
      { x: mapDef.startPos.x, z: mapDef.startPos.z - 8, label: 'Safe Zone' },
    ];
    state.total = state.waypoints.length;
  } else if (def.id === 'delivery') {
    state.waypoints = [
      { x: AIRPORT_CENTER.x - 10, z: AIRPORT_CENTER.z, label: 'Airport Runway' },
    ];
    state.total = state.waypoints.length;
  } else if (def.id === 'checkpoint_blitz') {
    state.waypoints = [
      { x: highwayCenterX(80, mapDef.id), z: 80, label: 'Point 1' },
      { x: SEAPORT_CENTER.x + 18, z: SEAPORT_CENTER.z, label: 'Harbor Gate' },
      { x: 0, z: crossRoadZ(0, mapDef.id), label: 'Center Cross' },
      { x: AIRPORT_CENTER.x - 14, z: AIRPORT_CENTER.z, label: 'Tarmac Entry' },
      { x: highwayCenterX(-125, mapDef.id), z: -125, label: 'North Finish' },
    ];
    state.total = state.waypoints.length;
  } else if (def.id === 'convoy_intercept') {
    const f1 = mapDef.fuelNodes[1] ?? { x: mapDef.startPos.x + 40, z: mapDef.startPos.z - 40 };
    state.waypoints = [{ x: f1.x, z: f1.z, label: 'Hostile Sector' }];
    state.total = 4;
  } else {
    // military_outpost
    const f0 = mapDef.fuelNodes[0] ?? { x: mapDef.startPos.x, z: mapDef.startPos.z - 60 };
    state.waypoints = [{ x: f0.x, z: f0.z - 16, label: 'Raider Outpost' }];
    state.total = 3; // 3 raiders
  }
  return def;
}

export function stepMission(
  state: ActiveMissionState,
  dt: number,
  px: number,
  pz: number,
  currentKills: number,
  inVehicle: boolean
): {
  event: 'none' | 'checkpoint' | 'completed' | 'failed';
  def?: MissionDef;
  text?: string;
  elapsedSec?: number;
} {
  if (!state.activeId) return { event: 'none' };
  const def = MISSION_CATALOG.find((m) => m.id === state.activeId);
  if (!def) return { event: 'none' };

  state.elapsedSec += dt;
  state.timerSec = Math.max(0, state.timerSec - dt);
  if (state.timerSec <= 0) {
    state.activeId = null;
    return { event: 'failed', def, text: `${def.title} failed — time expired!` };
  }

  if (def.id === 'military_outpost' || def.id === 'convoy_intercept') {
    const eliminated = Math.min(state.total, Math.max(0, currentKills - state.killsAtStart));
    if (eliminated > state.step) {
      state.step = eliminated;
      if (state.step >= state.total) {
        const elapsed = state.elapsedSec;
        state.activeId = null;
        state.completedCount++;
        return {
          event: 'completed',
          def,
          elapsedSec: elapsed,
          text: `${def.title} Complete! +$${def.rewardCash} +${def.rewardGold}G`,
        };
      }
      return { event: 'checkpoint', def, text: `Target ${state.step}/${state.total} neutralized!` };
    }
    return { event: 'none' };
  }

  const target = state.waypoints[state.step];
  if (!target) return { event: 'none' };
  const reachRadius = def.id === 'delivery' ? 18 : def.id === 'street_race' || def.id === 'checkpoint_blitz' ? 16 : 11;
  if (def.id === 'delivery' && !inVehicle) return { event: 'none' };

  if (Math.hypot(px - target.x, pz - target.z) <= reachRadius) {
    state.step++;
    if (state.step >= state.total) {
      const elapsed = state.elapsedSec;
      state.activeId = null;
      state.completedCount++;
      return {
        event: 'completed',
        def,
        elapsedSec: elapsed,
        text: `${def.title} Complete! +$${def.rewardCash} +${def.rewardGold}G`,
      };
    }
    return {
      event: 'checkpoint',
      def,
      text:
        def.id === 'rescue'
          ? 'Survivor aboard! Return to Safe Zone!'
          : `${target.label} reached (${state.step}/${state.total})`,
    };
  }
  return { event: 'none' };
}

export function buildMissionHud(
  state: ActiveMissionState,
  px: number,
  pz: number
): MissionHudState {
  if (!state.activeId) {
    return {
      activeId: null,
      title: '',
      objectiveText: '',
      step: 0,
      total: 0,
      timerSec: 0,
      rewardCash: 0,
      rewardGold: 0,
      targetX: 0,
      targetZ: 0,
      targetDist: 0,
      completedCount: state.completedCount,
    };
  }
  const def = MISSION_CATALOG.find((m) => m.id === state.activeId) ?? MISSION_CATALOG[0];
  const wp = state.waypoints[Math.min(state.step, Math.max(0, state.waypoints.length - 1))] ?? {
    x: px,
    z: pz,
    label: 'Target',
  };
  return {
    activeId: def.id,
    title: def.title,
    objectiveText:
      def.id === 'military_outpost' || def.id === 'convoy_intercept'
        ? `Neutralize targets (${state.step}/${state.total})`
        : def.id === 'delivery'
        ? `Drive to ${wp.label}`
        : `Reach ${wp.label} (${state.step}/${state.total})`,
    step: state.step,
    total: state.total,
    timerSec: Math.ceil(state.timerSec),
    rewardCash: def.rewardCash,
    rewardGold: def.rewardGold,
    targetX: wp.x,
    targetZ: wp.z,
    targetDist: Math.round(Math.hypot(wp.x - px, wp.z - pz)),
    completedCount: state.completedCount,
  };
}
