import * as THREE from 'three';
import { groundHeightAt, isPointInWater } from './terrainMath';
import type { ObstacleCollider, WantedHudState, WorldChaosId } from './types';

// Payback 2 style Police Chase & Roadblock system:
//  - Wanted Stars (0..5) escalate from combat, hijacking, ramming traffic, explosions, or evading taxi fare.
//  - Flashing red/blue Police Interceptor cruisers spawn & actively chase the player on land.
//  - At 3+ stars, roadside concrete roadblock barricades deploy ahead to test evasive driving.
//  - Respects WorldChaos ('calm' | 'standard' | 'chaos') and decays cleanly when player stays out of sight.

interface PoliceUnit {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  mesh: THREE.Group;
  redMat: THREE.MeshBasicMaterial;
  blueMat: THREE.MeshBasicMaterial;
  ramCooldown: number;
}

interface RoadblockBarricade {
  mesh: THREE.Group;
  x: number;
  z: number;
  ttl: number;
}

export interface WantedSystem {
  root: THREE.Group;
  addHeat: (amount: number, chaosMode: WorldChaosId) => void;
  update: (
    elapsed: number,
    dt: number,
    playerX: number,
    playerZ: number,
    playerYaw: number,
    playerSpeed: number,
    mapId: string,
    chaosMode: WorldChaosId,
    colliders: ObstacleCollider[],
    onPlayerRam?: (dmg: number) => void
  ) => { disabledBonusCash: number; disabledBonusGold: number; eventText: string | null };
  damageUnitsInRadius: (x: number, z: number, radius: number, damage: number) => number;
  damageAtRay: (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, damage: number) => boolean;
  getHud: () => WantedHudState;
  getMapMarkers: () => Array<{ id: string; x: number; z: number }>;
  reset: () => void;
  dispose: () => void;
}

export function createWantedSystem(): WantedSystem {
  const root = new THREE.Group();
  const units: PoliceUnit[] = [];
  const roadblocks: RoadblockBarricade[] = [];

  const bodyGeo = new THREE.BoxGeometry(1.92, 0.72, 4.48);
  const cabGeo = new THREE.BoxGeometry(1.62, 0.56, 2.25);
  const barBaseGeo = new THREE.BoxGeometry(1.05, 0.1, 0.24);
  const lampGeo = new THREE.BoxGeometry(0.42, 0.12, 0.22);
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const barricadeGeo = new THREE.BoxGeometry(3.4, 0.95, 0.55);

  const blackMat = new THREE.MeshStandardMaterial({ color: '#181a1f', roughness: 0.42, metalness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.38, metalness: 0.42 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#15222c', roughness: 0.12, metalness: 0.72 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1a1a1c', roughness: 0.9 });
  const barrierMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.88 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.55 });

  let heat = 0; // 0..100
  let stars = 0;
  let decayTimer = 0;
  let unitSeq = 0;
  let inSight = false;
  let roadblockCooldown = 14;

  const spawnUnit = (px: number, pz: number, mapId: string) => {
    const angle = Math.random() * Math.PI * 2;
    const dist = 54 + Math.random() * 24;
    const sx = px + Math.sin(angle) * dist;
    const sz = pz + Math.cos(angle) * dist;
    if (isPointInWater(sx, sz, mapId as 'city' | 'village' | 'desert' | 'snow')) return;
    const sy = groundHeightAt(sx, sz);

    const g = new THREE.Group();
    const hull = new THREE.Mesh(bodyGeo, blackMat);
    hull.position.y = 0.72;
    hull.castShadow = true;
    g.add(hull);

    const cab = new THREE.Mesh(cabGeo, whiteMat);
    cab.position.set(0, 1.32, -0.22);
    cab.castShadow = true;
    g.add(cab);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.38, 2.28), glassMat);
    win.position.set(0, 1.32, -0.22);
    g.add(win);

    const barBase = new THREE.Mesh(barBaseGeo, blackMat);
    barBase.position.set(0, 1.66, -0.05);
    g.add(barBase);

    const redMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    const blueMat = new THREE.MeshBasicMaterial({ color: '#3b82f6' });
    const rLamp = new THREE.Mesh(lampGeo, redMat);
    rLamp.position.set(-0.26, 1.68, -0.05);
    const bLamp = new THREE.Mesh(lampGeo, blueMat);
    bLamp.position.set(0.26, 1.68, -0.05);
    g.add(rLamp, bLamp);

    for (const [wx, wz] of [[-0.92, 1.42], [0.92, 1.42], [-0.92, -1.42], [0.92, -1.42]]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.36, wz);
      g.add(w);
    }

    g.position.set(sx, sy, sz);
    root.add(g);

    units.push({
      id: `cop-${++unitSeq}`,
      x: sx,
      y: sy,
      z: sz,
      yaw: Math.atan2(px - sx, pz - sz),
      speed: 10,
      hp: 100,
      maxHp: 100,
      alive: true,
      mesh: g,
      redMat,
      blueMat,
      ramCooldown: 1.5,
    });
  };

  const spawnRoadblock = (px: number, pz: number, playerYaw: number, mapId: string) => {
    const dist = 56;
    const rx = px + Math.sin(playerYaw) * dist;
    const rz = pz + Math.cos(playerYaw) * dist;
    if (isPointInWater(rx, rz, mapId as 'city' | 'village' | 'desert' | 'snow')) return;
    const ry = groundHeightAt(rx, rz);

    const g = new THREE.Group();
    const rightX = Math.cos(playerYaw);
    const rightZ = -Math.sin(playerYaw);
    for (const offset of [-3.6, 3.6]) {
      const b = new THREE.Mesh(barricadeGeo, barrierMat);
      b.position.set(rightX * offset, 0.48, rightZ * offset);
      b.rotation.y = playerYaw;
      b.castShadow = true;
      const st = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.22, 0.58), stripeMat);
      st.position.set(rightX * offset, 0.72, rightZ * offset);
      st.rotation.y = playerYaw;
      g.add(b, st);
    }
    g.position.set(rx, ry, rz);
    root.add(g);
    roadblocks.push({ mesh: g, x: rx, z: rz, ttl: 26 });
  };

  const removeUnitAt = (i: number) => {
    const u = units[i];
    root.remove(u.mesh);
    u.redMat.dispose();
    u.blueMat.dispose();
    units.splice(i, 1);
  };

  return {
    root,
    addHeat(amount, chaosMode) {
      if (chaosMode === 'calm') {
        heat = Math.min(20, heat + amount * 0.2);
      } else {
        const mul = chaosMode === 'chaos' ? 1.65 : 1.0;
        heat = Math.min(100, heat + amount * mul);
      }
      decayTimer = chaosMode === 'chaos' ? 24 : 15;
      stars = Math.min(5, Math.floor(heat / 20));
    },
    update(elapsed, dt, playerX, playerZ, playerYaw, playerSpeed, mapId, chaosMode, _colliders, onPlayerRam) {
      let disabledBonusCash = 0;
      let disabledBonusGold = 0;
      let eventText: string | null = null;

      // Update roadblock lifetimes
      for (let i = roadblocks.length - 1; i >= 0; i--) {
        roadblocks[i].ttl -= dt;
        if (roadblocks[i].ttl <= 0 || stars === 0) {
          root.remove(roadblocks[i].mesh);
          roadblocks.splice(i, 1);
        }
      }

      const desiredUnits =
        chaosMode === 'calm' ? 0 : stars === 0 ? 0 : Math.min(chaosMode === 'chaos' ? 5 : 4, stars);

      if (units.length < desiredUnits) {
        spawnUnit(playerX, playerZ, mapId);
      }

      if (stars >= 3 && chaosMode !== 'calm') {
        roadblockCooldown -= dt;
        if (roadblockCooldown <= 0 && roadblocks.length < 2 && Math.abs(playerSpeed) > 6) {
          spawnRoadblock(playerX, playerZ, playerYaw, mapId);
          roadblockCooldown = 18;
          eventText = 'Police Roadblock ahead!';
        }
      }

      inSight = false;
      const flashRed = Math.floor(elapsed * 8) % 2 === 0;

      for (let i = units.length - 1; i >= 0; i--) {
        const u = units[i];
        if (!u.alive || u.hp <= 0) {
          disabledBonusCash += 180;
          disabledBonusGold += 2;
          eventText = 'Interceptor disabled (+$180, +2G)';
          removeUnitAt(i);
          continue;
        }

        u.redMat.color.set(flashRed ? '#ff2424' : '#4a0c0c');
        u.blueMat.color.set(!flashRed ? '#2563eb' : '#0b1e4a');

        const dx = playerX - u.x;
        const dz = playerZ - u.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 42) inSight = true;

        if (dist > 145 || desiredUnits === 0) {
          removeUnitAt(i);
          continue;
        }

        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - u.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        u.yaw += THREE.MathUtils.clamp(diff, -2.4 * dt, 2.4 * dt);

        const maxSpd = (18 + stars * 3.8) * (chaosMode === 'chaos' ? 1.15 : 1.0);
        const wantSpd = dist > 7 ? maxSpd : maxSpd * 0.45;
        u.speed = THREE.MathUtils.lerp(u.speed, wantSpd, 2.8 * dt);

        const nx = u.x + Math.sin(u.yaw) * u.speed * dt;
        const nz = u.z + Math.cos(u.yaw) * u.speed * dt;
        if (!isPointInWater(nx, nz, mapId as 'city' | 'village' | 'desert' | 'snow')) {
          u.x = nx;
          u.z = nz;
        } else {
          u.yaw += 1.4 * dt;
        }
        u.y = groundHeightAt(u.x, u.z);
        u.mesh.position.set(u.x, u.y, u.z);
        u.mesh.rotation.y = u.yaw;

        u.ramCooldown = Math.max(0, u.ramCooldown - dt);
        if (dist < 3.5 && u.ramCooldown <= 0) {
          u.ramCooldown = 1.9;
          onPlayerRam?.(6 + stars * 2);
          if (Math.abs(playerSpeed) > 10) {
            u.hp -= 35;
          }
        }
      }

      if (stars > 0) {
        if (inSight) {
          decayTimer = Math.max(decayTimer, 8);
        } else {
          decayTimer -= dt;
          if (decayTimer <= 0) {
            heat = Math.max(0, heat - dt * 11);
            const nextStars = Math.min(5, Math.floor(heat / 20));
            if (nextStars < stars) {
              stars = nextStars;
              if (stars === 0) eventText = 'Evaded police chase!';
            }
          }
        }
      }

      return { disabledBonusCash, disabledBonusGold, eventText };
    },
    damageUnitsInRadius(x, z, radius, damage) {
      let hits = 0;
      for (const u of units) {
        if (!u.alive) continue;
        if (Math.hypot(u.x - x, u.z - z) <= radius) {
          u.hp -= damage;
          hits++;
          if (u.hp <= 0) u.alive = false;
        }
      }
      return hits;
    },
    damageAtRay(origin, dir, maxDist, damage) {
      for (const u of units) {
        if (!u.alive) continue;
        const toU = new THREE.Vector3(u.x - origin.x, u.y + 0.9 - origin.y, u.z - origin.z);
        const proj = toU.dot(dir);
        if (proj > 0 && proj < maxDist && toU.lengthSq() - proj * proj < 2.3 * 2.3) {
          u.hp -= damage;
          if (u.hp <= 0) u.alive = false;
          return true;
        }
      }
      return false;
    },
    getHud() {
      return {
        stars,
        heatPct: Math.round(heat),
        activeChasers: units.length,
        inSight,
        bustedRisk: stars >= 2 && inSight,
      };
    },
    getMapMarkers() {
      return units.map((u) => ({ id: u.id, x: u.x, z: u.z }));
    },
    reset() {
      heat = 0;
      stars = 0;
      decayTimer = 0;
      inSight = false;
      while (units.length > 0) removeUnitAt(units.length - 1);
      while (roadblocks.length > 0) {
        const rb = roadblocks.pop()!;
        root.remove(rb.mesh);
      }
    },
    dispose() {
      this.reset();
      bodyGeo.dispose();
      cabGeo.dispose();
      barBaseGeo.dispose();
      lampGeo.dispose();
      wheelGeo.dispose();
      barricadeGeo.dispose();
      blackMat.dispose();
      whiteMat.dispose();
      glassMat.dispose();
      tireMat.dispose();
      barrierMat.dispose();
      stripeMat.dispose();
    },
  };
}
