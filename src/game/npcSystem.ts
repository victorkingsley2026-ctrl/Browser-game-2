import * as THREE from 'three';
import { createCharacterModel, type CharacterAppearance, type CharacterRig } from '../vehicles/characterModel';
import { groundHeightAt } from './terrainMath';
import type {
  CharacterAnimState,
  MapOpponentMarker,
  NpcCategory,
  ObstacleCollider,
  WorldMapDef,
} from './types';

// Visible, animated, mobile-friendly NPC population across all 5 requested categories:
// Friendly Survivors, Hostile Raiders, Civilians, Racing Opponents, and Mission Characters.

export interface NpcEntity {
  id: string;
  name: string;
  category: NpcCategory;
  dialogue: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  fireCooldown: number;
  alertState: 'patrol' | 'alert' | 'evade' | 'disabled';
  waypoints: Array<{ x: number; z: number }>;
  wpIndex: number;
  waitTimer: number;
  boardedTimer?: number;
  boardsVehicleAt?: { x: number; z: number };
  rig: CharacterRig;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
}

export interface NpcSystem {
  root: THREE.Group;
  npcs: NpcEntity[];
  update: (
    elapsed: number,
    dt: number,
    playerX: number,
    playerZ: number,
    playerAlive: boolean,
    colliders: ObstacleCollider[],
    onRaiderShot?: (dmg: number, fromName: string) => void
  ) => void;
  applyDamageAtRay: (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    damage: number
  ) => { hitNpc: NpcEntity; hitPos: THREE.Vector3; defeated: boolean } | null;
  stunNearbyRaiders: (x: number, z: number, radius: number) => number;
  findNearestInteractable: (x: number, z: number, radius: number) => NpcEntity | null;
  toMapMarkers: () => MapOpponentMarker[];
  resetAll: () => void;
  dispose: () => void;
}

const APPEARANCES: Record<NpcCategory, CharacterAppearance> = {
  survivor: {
    suitColor: '#3f624e',
    accentColor: '#34d399',
    gearColor: '#292524',
    skinColor: '#c99776',
    hairColor: '#272019',
    modelPath: '/assets/characters/cesium_man.glb',
    hasBackpack: true,
    hasScarf: true,
  },
  raider: {
    suitColor: '#6d2d28',
    accentColor: '#ef4444',
    gearColor: '#1f1d1d',
    skinColor: '#b98362',
    hairColor: '#181412',
    modelPath: '/assets/characters/soldier.glb',
    hasHelmet: true,
    hasVest: true,
  },
  civilian: {
    suitColor: '#6b6f78',
    accentColor: '#cbd5e1',
    gearColor: '#3a3835',
    skinColor: '#d4a684',
    hairColor: '#453121',
    modelPath: '/assets/characters/cesium_man.glb',
    hasBackpack: false,
    hasVest: false,
  },
  racer: {
    suitColor: '#1e4a73',
    accentColor: '#22d3ee',
    gearColor: '#1c232b',
    skinColor: '#cfa080',
    hairColor: '#291e16',
    modelPath: '/assets/characters/soldier.glb',
    hasHelmet: true,
    hasBackpack: false,
  },
  mission: {
    suitColor: '#9c7834',
    accentColor: '#f59e0b',
    gearColor: '#2b2620',
    skinColor: '#c6916d',
    hairColor: '#2e241b',
    modelPath: '/assets/characters/soldier.glb',
    hasScarf: true,
    hasBackpack: true,
  },
};

export function createNpcSystem(mapDef: WorldMapDef): NpcSystem {
  const root = new THREE.Group();
  const npcs: NpcEntity[] = [];

  const barBgGeo = new THREE.PlaneGeometry(0.9, 0.11);
  const barFillGeo = new THREE.PlaneGeometry(0.84, 0.065);
  const barBgMat = new THREE.MeshBasicMaterial({
    color: '#14100d',
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  const sp = mapDef.startPos;
  const f0 = mapDef.fuelNodes[0];
  const f1 = mapDef.fuelNodes[1] ?? f0;
  const f2 = mapDef.fuelNodes[2] ?? f0;
  const c1 = mapDef.checkpoints[1] ?? mapDef.checkpoints[0];
  const c3 = mapDef.checkpoints[3] ?? mapDef.checkpoints[0];

  const parkedTruckZ = f0.z + 8;
  const parkedTruckX =
    mapDef.id === 'countryside'
      ? f0.x - 9.0
      : f0.x - 7.6;

  // Compact 6-NPC population spread naturally across each map for smooth 30 FPS on 3GB Android phones
  const specs: Array<{
    id: string;
    name: string;
    category: NpcCategory;
    dialogue: string;
    waypoints: Array<{ x: number; z: number }>;
    boardsVehicleAt?: { x: number; z: number };
  }> = [
    {
      id: 'npc-mission',
      name: 'Warden Reyes',
      category: 'mission',
      dialogue:
        mapDef.id === 'countryside'
          ? 'Intel crate is inside the Storage Bay. Recover it, then haul supplies north to Fuel Depot.'
          : 'Secure all five fuel drums before the storm front sweeps north.',
      waypoints:
        mapDef.id === 'countryside'
          ? [
              { x: f0.x + 12, z: f0.z + 6 },
              { x: f0.x + 16, z: f0.z + 10 },
            ]
          : [
              { x: sp.x + 8, z: sp.z - 16 },
              { x: sp.x + 12, z: sp.z - 22 },
            ],
    },
    {
      id: 'npc-survivor',
      name: 'Scout Mara',
      category: 'survivor',
      dialogue: 'Just checking the utility truck cargo before our next supply run.',
      waypoints: [
        { x: parkedTruckX + 1.8, z: parkedTruckZ },
        { x: f0.x - 10, z: f0.z - 8 },
      ],
      boardsVehicleAt: { x: parkedTruckX + 1.8, z: parkedTruckZ },
    },
    {
      id: 'npc-civilian',
      name: 'Drifter Cole',
      category: 'civilian',
      dialogue: 'Roads are clear north of the checkpoint. Drive steady over the crests.',
      waypoints: [
        { x: f1.x + 6, z: f1.z + 6 },
        { x: f1.x - 10, z: f1.z - 8 },
      ],
    },
    {
      id: 'npc-raider-1',
      name: 'Iron Raider',
      category: 'raider',
      dialogue: 'Hostile sector raider.',
      waypoints: [
        { x: f0.x + 10, z: f0.z - 18 },
        { x: f0.x - 8, z: f0.z - 28 },
      ],
    },
    {
      id: 'npc-raider-2',
      name: 'Dune Marauder',
      category: 'raider',
      dialogue: 'Hostile sector raider.',
      waypoints: [
        { x: f2.x + 14, z: f2.z + 8 },
        { x: f2.x - 12, z: f2.z - 12 },
      ],
    },
    {
      id: 'npc-racer',
      name: 'Apex Driver',
      category: 'racer',
      dialogue: 'Beat my checkpoint split if you can!',
      waypoints: [
        { x: c1.x + 5, z: c1.z },
        { x: c3.x + 5, z: c3.z },
      ],
    },
  ];

  for (const spec of specs) {
    const startWp = spec.waypoints[0];
    const startY = groundHeightAt(startWp.x, startWp.z);
    const rig = createCharacterModel(APPEARANCES[spec.category]);
    rig.root.position.set(startWp.x, startY, startWp.z);
    rig.setToolVisible(spec.category === 'raider' || spec.category === 'survivor');

    const fillMat = new THREE.MeshBasicMaterial({
      color:
        spec.category === 'raider'
          ? '#ef4444'
          : spec.category === 'mission'
          ? '#f59e0b'
          : spec.category === 'racer'
          ? '#22d3ee'
          : '#34d399',
      side: THREE.DoubleSide,
    });
    const hpBarBg = new THREE.Mesh(barBgGeo, barBgMat);
    hpBarBg.position.set(0, 1.98, 0);
    const hpBarFill = new THREE.Mesh(barFillGeo, fillMat);
    hpBarFill.position.set(0, 1.98, 0.01);
    hpBarBg.visible = spec.category === 'raider';
    hpBarFill.visible = spec.category === 'raider';
    rig.root.add(hpBarBg);
    rig.root.add(hpBarFill);

    root.add(rig.root);

    npcs.push({
      id: spec.id,
      name: spec.name,
      category: spec.category,
      dialogue: spec.dialogue,
      x: startWp.x,
      y: startY,
      z: startWp.z,
      yaw: 0,
      hp: 100,
      maxHp: 100,
      alive: true,
      respawnTimer: 0,
      fireCooldown: 1.8,
      alertState: 'patrol',
      waypoints: spec.waypoints,
      wpIndex: 1 % spec.waypoints.length,
      waitTimer: 0,
      boardedTimer: 0,
      boardsVehicleAt: spec.boardsVehicleAt,
      rig,
      hpBarBg,
      hpBarFill,
    });
  }

  return {
    root,
    npcs,
    update(elapsed, dt, playerX, playerZ, playerAlive, colliders, onRaiderShot) {
      for (const npc of npcs) {
        if (!npc.alive) {
          npc.respawnTimer -= dt;
          if (npc.respawnTimer <= 0) {
            const wp = npc.waypoints[0];
            npc.alive = true;
            npc.hp = npc.maxHp;
            npc.x = wp.x;
            npc.z = wp.z;
            npc.y = groundHeightAt(wp.x, wp.z);
            npc.alertState = 'patrol';
            npc.rig.root.visible = true;
            npc.hpBarFill.scale.x = 1;
          }
          continue;
        }

        const dxP = playerX - npc.x;
        const dzP = playerZ - npc.z;
        const distP = Math.hypot(dxP, dzP);
        let animState: CharacterAnimState = 'idle';

        if (npc.alertState === 'disabled') {
          npc.waitTimer -= dt;
          if (npc.waitTimer <= 0) npc.alertState = 'patrol';
          npc.rig.updateAnimation(elapsed, 'crouch', dt);
          continue;
        }

        if (npc.category === 'raider' && playerAlive && distP < 42) {
          npc.alertState = 'alert';
          npc.yaw = Math.atan2(dxP, dzP);
          animState = 'aim';
          npc.hpBarBg.visible = true;
          npc.hpBarFill.visible = true;

          // Strafe gently while engaging
          if (distP > 14 && distP < 38) {
            const moveSpd = 3.2;
            npc.x += (dxP / distP) * moveSpd * dt;
            npc.z += (dzP / distP) * moveSpd * dt;
            animState = 'run';
          }

          npc.fireCooldown -= dt;
          if (npc.fireCooldown <= 0 && distP < 34) {
            npc.fireCooldown = 2.4 + Math.random() * 0.9;
            onRaiderShot?.(6, npc.name);
          }
        } else if (distP < 10 && (npc.category === 'mission' || npc.category === 'survivor' || npc.category === 'civilian')) {
          // Friendly NPCs pause and face player politely
          npc.yaw = Math.atan2(dxP, dzP);
          animState = 'idle';
        } else {
          npc.alertState = 'patrol';
          if (npc.category === 'raider') {
            npc.hpBarBg.visible = npc.hp < npc.maxHp;
            npc.hpBarFill.visible = npc.hp < npc.maxHp;
          }

          // Handle NPC temporarily boarding parked roadside utility truck
          if (npc.boardedTimer && npc.boardedTimer > 0) {
            npc.boardedTimer -= dt;
            npc.rig.root.visible = false;
            if (npc.boardedTimer <= 0) {
              npc.rig.root.visible = true;
              npc.waitTimer = 0.8;
            }
            continue;
          }

          if (npc.waitTimer > 0) {
            npc.waitTimer -= dt;
            animState = 'idle';
          } else {
            const target = npc.waypoints[npc.wpIndex];
            const dx = target.x - npc.x;
            const dz = target.z - npc.z;
            const d = Math.hypot(dx, dz);
            if (d < 1.8) {
              // Board parked truck briefly if arriving at vehicle door waypoint
              if (
                npc.boardsVehicleAt &&
                Math.hypot(target.x - npc.boardsVehicleAt.x, target.z - npc.boardsVehicleAt.z) < 2.2
              ) {
                npc.boardedTimer = 4.2;
                npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
                npc.rig.root.visible = false;
                continue;
              }
              npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
              npc.waitTimer = 1.6 + Math.random() * 2.0;
            } else {
              const spd = npc.category === 'racer' ? 5.2 : 2.1;
              npc.yaw = Math.atan2(dx, dz);
              const nx = npc.x + (dx / d) * spd * dt;
              const nz = npc.z + (dz / d) * spd * dt;
              // Simple obstacle avoidance so NPCs don't walk straight through buildings/rocks
              let blocked = false;
              for (let i = 0; i < colliders.length; i++) {
                const c = colliders[i];
                if (Math.hypot(nx - c.x, nz - c.z) < c.radius + 0.7) {
                  blocked = true;
                  break;
                }
              }
              if (!blocked) {
                npc.x = nx;
                npc.z = nz;
              } else {
                npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
              }
              animState = npc.category === 'racer' ? 'run' : 'walk';
            }
          }
        }

        npc.y = groundHeightAt(npc.x, npc.z);
        npc.rig.root.position.set(npc.x, npc.y, npc.z);
        npc.rig.root.rotation.y = npc.yaw;
        npc.rig.updateAnimation(elapsed, animState, dt);
        // Billboard health bar toward player roughly
        const barYaw = Math.atan2(playerX - npc.x, playerZ - npc.z) - npc.yaw;
        npc.hpBarBg.rotation.y = barYaw;
        npc.hpBarFill.rotation.y = barYaw;
      }
    },
    applyDamageAtRay(origin, dir, maxDist, damage) {
      let bestNpc: NpcEntity | null = null;
      let bestT = maxDist;
      const toNpc = new THREE.Vector3();

      for (const npc of npcs) {
        if (!npc.alive || npc.category !== 'raider') continue;
        toNpc.set(npc.x - origin.x, npc.y + 1.05 - origin.y, npc.z - origin.z);
        const proj = toNpc.dot(dir);
        if (proj < 0 || proj > bestT) continue;
        const perpSq = toNpc.lengthSq() - proj * proj;
        if (perpSq < 1.15 * 1.15) {
          bestT = proj;
          bestNpc = npc;
        }
      }

      if (!bestNpc) return null;
      bestNpc.hp = Math.max(0, bestNpc.hp - damage);
      bestNpc.alertState = 'alert';
      bestNpc.hpBarBg.visible = true;
      bestNpc.hpBarFill.visible = true;
      bestNpc.hpBarFill.scale.x = Math.max(0.02, bestNpc.hp / bestNpc.maxHp);
      const hitPos = origin.clone().addScaledVector(dir, bestT);
      let defeated = false;
      if (bestNpc.hp <= 0) {
        bestNpc.alive = false;
        bestNpc.respawnTimer = 28;
        bestNpc.rig.root.visible = false;
        defeated = true;
      }
      return { hitNpc: bestNpc, hitPos, defeated };
    },
    stunNearbyRaiders(x, z, radius) {
      let count = 0;
      for (const npc of npcs) {
        if (!npc.alive || npc.category !== 'raider') continue;
        if (Math.hypot(npc.x - x, npc.z - z) < radius) {
          npc.alertState = 'disabled';
          npc.waitTimer = 6.5;
          count++;
        }
      }
      return count;
    },
    findNearestInteractable(x, z, radius) {
      let best: NpcEntity | null = null;
      let bestDist = radius;
      for (const npc of npcs) {
        if (!npc.alive || npc.category === 'raider') continue;
        const d = Math.hypot(npc.x - x, npc.z - z);
        if (d < bestDist) {
          bestDist = d;
          best = npc;
        }
      }
      return best;
    },
    toMapMarkers() {
      return npcs
        .filter((n) => n.alive)
        .map((n) => ({
          id: n.id,
          name: n.name,
          category: n.category,
          x: n.x,
          z: n.z,
          yaw: n.yaw,
          alertState: n.alertState,
        }));
    },
    resetAll() {
      for (const npc of npcs) {
        const wp = npc.waypoints[0];
        npc.alive = true;
        npc.hp = npc.maxHp;
        npc.x = wp.x;
        npc.z = wp.z;
        npc.y = groundHeightAt(wp.x, wp.z);
        npc.wpIndex = 1 % npc.waypoints.length;
        npc.alertState = 'patrol';
        npc.hpBarFill.scale.x = 1;
        npc.rig.root.visible = true;
      }
    },
    dispose() {
      for (const npc of npcs) {
        npc.rig.dispose();
        (npc.hpBarFill.material as THREE.Material).dispose();
      }
      barBgGeo.dispose();
      barFillGeo.dispose();
      barBgMat.dispose();
    },
  };
}
