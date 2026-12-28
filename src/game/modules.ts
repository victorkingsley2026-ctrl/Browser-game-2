// Modular extension registries for future expansion:
// Action Missions, Racing Competitions, Adventure Expeditions, Vehicle Selection, and Multiplayer hooks.
// None of the unrequested multiplayer systems are activated yet.

export type GameModeKind = 'survival' | 'race' | 'action' | 'adventure';

export interface MissionBlueprint {
  id: string;
  title: string;
  mode: GameModeKind;
  description: string;
  status: 'active' | 'planned';
}

export interface VehicleBlueprint {
  id: string;
  name: string;
  category: 'buggy' | 'truck' | 'interceptor';
  modelUrl?: string; // Drop-in future GLB path in /public/models/
  available: boolean;
}

export interface MultiplayerSessionHook {
  enabled: false;
  syncIntervalMs: number;
  maxPlayers: number;
}

export const MISSION_REGISTRY: MissionBlueprint[] = [
  {
    id: 'last-fuel',
    title: 'Last Fuel',
    mode: 'survival',
    description: 'Recover five fuel containers ahead of the approaching sandstorm.',
    status: 'active',
  },
  {
    id: 'canyon-circuit',
    title: 'Iron Canyon Circuit',
    mode: 'race',
    description: 'Six-gate rally route across the highways and canyon pass.',
    status: 'planned',
  },
  {
    id: 'convoy-intercept',
    title: 'Convoy Intercept',
    mode: 'action',
    description: 'Escort or intercept desert runners through the basin.',
    status: 'planned',
  },
  {
    id: 'sector-survey',
    title: 'Dustwater Recon',
    mode: 'adventure',
    description: 'Locate hidden supply bunkers and relay beacons.',
    status: 'planned',
  },
];

export const VEHICLE_REGISTRY: VehicleBlueprint[] = [
  {
    id: 'nomad-buggy',
    name: 'Nomad Mk-II Buggy',
    category: 'buggy',
    available: true,
  },
  {
    id: 'ridge-runner',
    name: 'Ridge Runner 4x4',
    category: 'truck',
    modelUrl: '/models/ridge_runner.glb',
    available: false,
  },
  {
    id: 'mirage-v8',
    name: 'Mirage V8 Interceptor',
    category: 'interceptor',
    modelUrl: '/models/mirage_v8.glb',
    available: false,
  },
];

export const MULTIPLAYER_HOOK: MultiplayerSessionHook = {
  enabled: false,
  syncIntervalMs: 50,
  maxPlayers: 8,
};
