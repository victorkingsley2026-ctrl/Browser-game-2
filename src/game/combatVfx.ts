import * as THREE from 'three';
import { groundHeightAt } from './terrainMath';

// Lightweight pooled combat & destruction VFX module:
//  - Directional muzzle flash cone + brief point light glow at weapon barrel
//  - Spinning brass shell casings with gravity bounce
//  - Bullet hole decals oriented to impact normal on walls/buildings/cars
//  - Expanding frag grenade explosion shockwave ring, fireball core & flying debris chunks
//  - Destructible barricades/crates that shatter when rammed by cars or hit by explosions

export interface DestructibleProp {
  id: string;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  radius: number;
  hp: number;
  broken: boolean;
  respawnTimer: number;
}

export interface CombatVfxSystem {
  root: THREE.Group;
  destructibles: DestructibleProp[];
  triggerMuzzleFlash: (pos: THREE.Vector3, dir: THREE.Vector3) => void;
  ejectShellCasing: (pos: THREE.Vector3, rightDir: THREE.Vector3) => void;
  spawnBulletHole: (pos: THREE.Vector3, normal: THREE.Vector3) => void;
  spawnExplosion: (pos: THREE.Vector3, radius?: number) => void;
  damageDestructiblesInRadius: (x: number, z: number, radius: number, dmg: number) => number;
  checkVehicleSmash: (x: number, z: number, speed: number, radius?: number) => number;
  damageDestructibleAtRay: (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, dmg: number) => THREE.Vector3 | null;
  update: (dt: number) => void;
  dispose: () => void;
}

interface ShellItem {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  ttl: number;
  active: boolean;
}

interface DebrisItem {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  ttl: number;
  active: boolean;
}

interface ExplosionItem {
  ring: THREE.Mesh;
  core: THREE.Mesh;
  elapsed: number;
  duration: number;
  maxRadius: number;
  active: boolean;
}

const MAX_HOLES = 48;
const MAX_SHELLS = 24;
const MAX_DEBRIS = 40;
const MAX_EXPLOSIONS = 6;

export function createCombatVfx(basePositions?: Array<{ x: number; z: number; kind?: 'crate' | 'barrier' }>): CombatVfxSystem {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };

  // 1. Muzzle Flash (shared cone + warm light)
  const flashGeo = tg(new THREE.ConeGeometry(0.14, 0.52, 8));
  flashGeo.rotateX(Math.PI / 2);
  const flashMat = tm(
    new THREE.MeshBasicMaterial({
      color: '#ffdd88',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const muzzleMesh = new THREE.Mesh(flashGeo, flashMat);
  muzzleMesh.visible = false;
  root.add(muzzleMesh);

  const muzzleLight = new THREE.PointLight('#ffbb55', 0, 9, 2);
  root.add(muzzleLight);
  let muzzleTtl = 0;

  // 2. Brass Shell Casing Pool
  const shellGeo = tg(new THREE.CylinderGeometry(0.018, 0.018, 0.075, 6));
  const shellMat = tm(new THREE.MeshStandardMaterial({ color: '#c8a14a', roughness: 0.28, metalness: 0.88 }));
  const shells: ShellItem[] = [];
  for (let i = 0; i < MAX_SHELLS; i++) {
    const m = new THREE.Mesh(shellGeo, shellMat);
    m.visible = false;
    root.add(m);
    shells.push({ mesh: m, vel: new THREE.Vector3(), rotVel: new THREE.Vector3(), ttl: 0, active: false });
  }
  let shellIdx = 0;

  // 3. Bullet Hole Decal Pool (ringed dark crater texture generated procedurally)
  const holeCanvas = document.createElement('canvas');
  holeCanvas.width = 64;
  holeCanvas.height = 64;
  const hctx = holeCanvas.getContext('2d')!;
  const grad = hctx.createRadialGradient(32, 32, 3, 32, 32, 28);
  grad.addColorStop(0, 'rgba(8,8,8,0.98)');
  grad.addColorStop(0.28, 'rgba(20,18,16,0.9)');
  grad.addColorStop(0.55, 'rgba(72,66,58,0.55)');
  grad.addColorStop(1, 'rgba(72,66,58,0)');
  hctx.fillStyle = grad;
  hctx.fillRect(0, 0, 64, 64);
  const holeTex = new THREE.CanvasTexture(holeCanvas);
  holeTex.colorSpace = THREE.SRGBColorSpace;

  const holeGeo = tg(new THREE.PlaneGeometry(0.22, 0.22));
  const holeMat = tm(
    new THREE.MeshBasicMaterial({
      map: holeTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const holes: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_HOLES; i++) {
    const h = new THREE.Mesh(holeGeo, holeMat);
    h.visible = false;
    root.add(h);
    holes.push(h);
  }
  let holeIdx = 0;

  // 4. Flying Debris Chunk Pool
  const debrisGeo = tg(new THREE.BoxGeometry(0.26, 0.18, 0.24));
  const debrisMat = tm(new THREE.MeshStandardMaterial({ color: '#6b533b', roughness: 0.9, metalness: 0.05 }));
  const debris: DebrisItem[] = [];
  for (let i = 0; i < MAX_DEBRIS; i++) {
    const m = new THREE.Mesh(debrisGeo, debrisMat);
    m.visible = false;
    m.castShadow = true;
    root.add(m);
    debris.push({ mesh: m, vel: new THREE.Vector3(), rotVel: new THREE.Vector3(), ttl: 0, active: false });
  }
  let debrisIdx = 0;

  // 5. Explosion Shockwave Ring + Fireball Pool
  const ringGeo = tg(new THREE.RingGeometry(0.6, 1.0, 28));
  ringGeo.rotateX(-Math.PI / 2);
  const coreGeo = tg(new THREE.SphereGeometry(1.0, 14, 12));
  const explosions: ExplosionItem[] = [];
  for (let i = 0; i < MAX_EXPLOSIONS; i++) {
    const ringMat = tm(
      new THREE.MeshBasicMaterial({
        color: '#ffb74d',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const coreMat = tm(
      new THREE.MeshBasicMaterial({
        color: '#ff6f00',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    const core = new THREE.Mesh(coreGeo, coreMat);
    ring.visible = false;
    core.visible = false;
    root.add(ring, core);
    explosions.push({ ring, core, elapsed: 0, duration: 0.72, maxRadius: 11, active: false });
  }
  let expIdx = 0;

  // 6. Destructible wooden crates & road barricades
  const destructibles: DestructibleProp[] = [];
  const crateGeo = tg(new THREE.BoxGeometry(1.2, 1.1, 1.2));
  const barrierGeo = tg(new THREE.BoxGeometry(2.6, 1.0, 0.45));
  const crateMat = tm(new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.88, metalness: 0.04 }));
  const barrierMat = tm(new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.75, metalness: 0.12 }));

  const spawnList = basePositions ?? [];
  spawnList.forEach((bp, idx) => {
    const isBarrier = bp.kind === 'barrier';
    const mesh = new THREE.Mesh(isBarrier ? barrierGeo : crateGeo, isBarrier ? barrierMat : crateMat);
    const gy = groundHeightAt(bp.x, bp.z);
    const halfH = isBarrier ? 0.5 : 0.55;
    mesh.position.set(bp.x, gy + halfH, bp.z);
    mesh.rotation.y = (idx * 0.47) % (Math.PI * 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    destructibles.push({
      id: `destr-${idx}`,
      mesh,
      x: bp.x,
      y: gy + halfH,
      z: bp.z,
      radius: isBarrier ? 1.35 : 0.78,
      hp: isBarrier ? 55 : 40,
      broken: false,
      respawnTimer: 0,
    });
  });

  const spawnDebrisBurst = (x: number, y: number, z: number, count: number, power: number) => {
    for (let i = 0; i < count; i++) {
      const d = debris[debrisIdx % MAX_DEBRIS];
      debrisIdx++;
      d.active = true;
      d.ttl = 1.4 + Math.random() * 0.9;
      d.mesh.visible = true;
      d.mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + 0.3, z + (Math.random() - 0.5) * 0.6);
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * power;
      d.vel.set(Math.cos(ang) * spd, (0.6 + Math.random() * 0.9) * power, Math.sin(ang) * spd);
      d.rotVel.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
    }
  };

  const _up = new THREE.Vector3(0, 0, 1);
  const _quat = new THREE.Quaternion();
  const _toP = new THREE.Vector3();

  return {
    root,
    destructibles,

    triggerMuzzleFlash(pos, dir) {
      muzzleMesh.position.copy(pos).addScaledVector(dir, 0.25);
      _quat.setFromUnitVectors(_up, dir);
      muzzleMesh.quaternion.copy(_quat);
      muzzleMesh.rotateZ(Math.random() * Math.PI);
      const s = 0.85 + Math.random() * 0.5;
      muzzleMesh.scale.set(s, s, s * 1.3);
      muzzleMesh.visible = true;
      muzzleLight.position.copy(pos);
      muzzleLight.intensity = 6.5;
      muzzleTtl = 0.048;
    },

    ejectShellCasing(pos, rightDir) {
      const sh = shells[shellIdx % MAX_SHELLS];
      shellIdx++;
      sh.active = true;
      sh.ttl = 2.2;
      sh.mesh.visible = true;
      sh.mesh.position.copy(pos);
      sh.vel.copy(rightDir).multiplyScalar(2.4 + Math.random() * 1.1);
      sh.vel.y += 2.6 + Math.random() * 0.9;
      sh.rotVel.set(14 + Math.random() * 10, 8, (Math.random() - 0.5) * 18);
    },

    spawnBulletHole(pos, normal) {
      const h = holes[holeIdx % MAX_HOLES];
      holeIdx++;
      h.visible = true;
      h.position.copy(pos).addScaledVector(normal, 0.025);
      _quat.setFromUnitVectors(_up, normal);
      h.quaternion.copy(_quat);
      h.rotateZ(Math.random() * Math.PI * 2);
      const sc = 0.75 + Math.random() * 0.5;
      h.scale.setScalar(sc);
    },

    spawnExplosion(pos, radius = 11.5) {
      const ex = explosions[expIdx % MAX_EXPLOSIONS];
      expIdx++;
      ex.active = true;
      ex.elapsed = 0;
      ex.duration = 0.78;
      ex.maxRadius = radius;
      ex.ring.visible = true;
      ex.core.visible = true;
      ex.ring.position.set(pos.x, Math.max(groundHeightAt(pos.x, pos.z) + 0.14, pos.y), pos.z);
      ex.core.position.set(pos.x, pos.y + 0.4, pos.z);
      spawnDebrisBurst(pos.x, pos.y + 0.4, pos.z, 14, 11.5);
    },

    damageDestructiblesInRadius(x, z, radius, dmg) {
      let brokenCount = 0;
      for (const prop of destructibles) {
        if (prop.broken) continue;
        if (Math.hypot(prop.x - x, prop.z - z) <= radius + prop.radius) {
          prop.hp -= dmg;
          if (prop.hp <= 0) {
            prop.broken = true;
            prop.respawnTimer = 45;
            prop.mesh.visible = false;
            brokenCount++;
            spawnDebrisBurst(prop.x, prop.y, prop.z, 7, 6.8);
          }
        }
      }
      return brokenCount;
    },

    checkVehicleSmash(x, z, speed, radius = 2.0) {
      if (Math.abs(speed) < 6.5) return 0;
      let brokenCount = 0;
      for (const prop of destructibles) {
        if (prop.broken) continue;
        if (Math.hypot(prop.x - x, prop.z - z) <= radius + prop.radius) {
          prop.broken = true;
          prop.respawnTimer = 45;
          prop.mesh.visible = false;
          brokenCount++;
          spawnDebrisBurst(prop.x, prop.y, prop.z, 8, Math.min(12, Math.abs(speed) * 0.55));
        }
      }
      return brokenCount;
    },

    damageDestructibleAtRay(origin, dir, maxDist, dmg) {
      for (const prop of destructibles) {
        if (prop.broken) continue;
        _toP.set(prop.x - origin.x, prop.y - origin.y, prop.z - origin.z);
        const proj = _toP.dot(dir);
        if (proj < 0 || proj > maxDist) continue;
        if (_toP.lengthSq() - proj * proj <= prop.radius * prop.radius) {
          prop.hp -= dmg;
          const hitPos = origin.clone().addScaledVector(dir, proj);
          if (prop.hp <= 0) {
            prop.broken = true;
            prop.respawnTimer = 45;
            prop.mesh.visible = false;
            spawnDebrisBurst(prop.x, prop.y, prop.z, 6, 5.2);
          }
          return hitPos;
        }
      }
      return null;
    },

    update(dt) {
      if (muzzleTtl > 0) {
        muzzleTtl -= dt;
        if (muzzleTtl <= 0) {
          muzzleMesh.visible = false;
          muzzleLight.intensity = 0;
        }
      }

      for (const sh of shells) {
        if (!sh.active) continue;
        sh.ttl -= dt;
        if (sh.ttl <= 0) {
          sh.active = false;
          sh.mesh.visible = false;
          continue;
        }
        sh.vel.y -= 15 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += sh.rotVel.x * dt;
        sh.mesh.rotation.z += sh.rotVel.z * dt;
        const gy = groundHeightAt(sh.mesh.position.x, sh.mesh.position.z) + 0.03;
        if (sh.mesh.position.y < gy) {
          sh.mesh.position.y = gy;
          sh.vel.y *= -0.35;
          sh.vel.x *= 0.55;
          sh.vel.z *= 0.55;
          sh.rotVel.multiplyScalar(0.5);
        }
      }

      for (const d of debris) {
        if (!d.active) continue;
        d.ttl -= dt;
        if (d.ttl <= 0) {
          d.active = false;
          d.mesh.visible = false;
          continue;
        }
        d.vel.y -= 18 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        d.mesh.rotation.z += d.rotVel.z * dt;
        const gy = groundHeightAt(d.mesh.position.x, d.mesh.position.z) + 0.1;
        if (d.mesh.position.y < gy) {
          d.mesh.position.y = gy;
          d.vel.y *= -0.32;
          d.vel.x *= 0.65;
          d.vel.z *= 0.65;
        }
      }

      for (const ex of explosions) {
        if (!ex.active) continue;
        ex.elapsed += dt;
        const t = Math.min(1, ex.elapsed / ex.duration);
        const eased = 1 - (1 - t) * (1 - t);
        const rScale = 0.6 + eased * ex.maxRadius;
        ex.ring.scale.setScalar(rScale);
        (ex.ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;

        const cScale = 0.5 + eased * (ex.maxRadius * 0.42);
        ex.core.scale.setScalar(cScale);
        (ex.core.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t * 1.35) * 0.92);

        if (t >= 1) {
          ex.active = false;
          ex.ring.visible = false;
          ex.core.visible = false;
        }
      }

      for (const prop of destructibles) {
        if (!prop.broken) continue;
        prop.respawnTimer -= dt;
        if (prop.respawnTimer <= 0) {
          prop.broken = false;
          prop.hp = 45;
          prop.mesh.visible = true;
        }
      }
    },

    dispose() {
      holeTex.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
