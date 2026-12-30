import * as THREE from 'three';
import type { ObstacleCollider, WorldMapDef } from './types';

// Legacy trafficSystem shim retained for compatibility — utility_truck.glb has been removed.
// Multi-brand bot-driven traffic cars & taxis now live inside src/game/worldEntities.ts.

export interface TrafficSystem {
  root: THREE.Group;
  update: (dt: number) => void;
  getTruckCount: () => number;
  dispose: () => void;
}

export function createTrafficSystem(
  _mapDef: WorldMapDef,
  _colliders: ObstacleCollider[]
): TrafficSystem {
  const root = new THREE.Group();
  return {
    root,
    update: () => {},
    getTruckCount: () => 0,
    dispose: () => {},
  };
}
