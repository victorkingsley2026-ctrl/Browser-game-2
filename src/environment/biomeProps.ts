import * as THREE from 'three';
import { ASSET_PATHS, loadLocalGltf } from '../assets/assetLoader';
import type { ProceduralTextureSet } from '../assets/proceduralTextures';
import {
  crossRoadTangentAngle,
  crossRoadZ,
  groundHeightAt,
  highwayCenterX,
  highwayTangentAngle,
  seededRandom,
} from '../game/terrainMath';
import type { GraphicsPreset, ObstacleCollider, WorldMapDef } from '../game/types';

export interface BiomeUpdateHandle {
  update: (elapsed: number) => void;
  dispose?: () => void;
}

export function buildExtraBiomeArchitecture(
  root: THREE.Group,
  mapDef: WorldMapDef,
  textures: ProceduralTextureSet,
  preset: GraphicsPreset,
  colliders: ObstacleCollider[],
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): BiomeUpdateHandle {
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concreteAlbedo,
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#34383d',
      roughness: 0.62,
      metalness: 0.62,
    })
  );
  const rustSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#6b3e2e',
      roughness: 0.78,
      metalness: 0.48,
    })
  );
  const windowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#181e24',
      roughness: 0.22,
      metalness: 0.55,
    })
  );
  const brickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#735344',
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const corrugatedMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.corrugatedAlbedo,
      roughness: 0.64,
      metalness: 0.5,
    })
  );
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltAlbedo,
      normalMap: preset.useNormalMaps ? textures.asphaltNormal : undefined,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: preset.useNormalMaps ? textures.asphaltRoughness : undefined,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  let oceanMesh: THREE.Mesh | null = null;
  let oceanMat: THREE.MeshStandardMaterial | null = null;

  // --- MAP 2: IRON CANYON — Steel Truss Bridges & Gorge Arches ---
  if (mapDef.id === 'iron_canyon') {
    for (const bz of [80, -165]) {
      const bx = highwayCenterX(bz, 'iron_canyon');
      const by = groundHeightAt(bx, bz);
      const yaw = highwayTangentAngle(bz, 'iron_canyon');
      const bridge = new THREE.Group();
      bridge.position.set(bx, by, bz);
      bridge.rotation.y = yaw;

      // Side steel guard rails + overhead truss frame
      for (const side of [-1, 1]) {
        const girder = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 5.8, 22)), rustSteelMat);
        girder.position.set(side * 6.4, 2.9, 0);
        girder.castShadow = preset.shadows;
        bridge.add(girder);

        const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, 1.0, 22)), darkSteelMat);
        rail.position.set(side * 6.0, 0.85, 0);
        bridge.add(rail);

        for (let iz = -9; iz <= 9; iz += 4.5) {
          const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 6.4, 0.42)), darkSteelMat);
          post.position.set(side * 6.4, 3.2, iz);
          bridge.add(post);

          const cwx = bx + Math.cos(yaw) * (side * 6.7) + Math.sin(yaw) * iz;
          const cwz = bz - Math.sin(yaw) * (side * 6.7) + Math.cos(yaw) * iz;
          colliders.push({
            id: `br-${bz}-${side}-${iz}`,
            x: cwx,
            z: cwz,
            radius: 0.9,
            height: 6,
            kind: 'bridge_rail',
          });
        }
      }
      // Overhead cross braces
      for (let iz = -9; iz <= 9; iz += 6) {
        const cross = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.2, 0.45, 0.45)), rustSteelMat);
        cross.position.set(0, 6.0, iz);
        bridge.add(cross);
      }
      root.add(bridge);
    }

    // Small Gorge Fuel Post canopy at z = -35
    const sx = highwayCenterX(-35, 'iron_canyon') + 19;
    const sz = -35;
    const sy = groundHeightAt(sx, sz);
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10, 0.6, 14)), concreteMat);
    canopy.position.set(sx, sy + 4.8, sz);
    canopy.castShadow = preset.shadows;
    root.add(canopy);
    for (const dx of [-4, 4]) {
      for (const dz of [-5.5, 5.5]) {
        const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 4.9, 6)), rustSteelMat);
        col.position.set(sx + dx, sy + 2.45, sz + dz);
        root.add(col);
      }
    }
    const office = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 3.8, 9.5)), brickMat);
    office.position.set(sx + 6.5, sy + 1.9, sz);
    office.castShadow = preset.shadows;
    root.add(office);
    colliders.push({ id: 'ic-office', x: sx + 6.5, z: sz, radius: 5.1, height: 4, kind: 'building' });
  }

  // --- MAP 3: DEAD CITY — Urban Boulevard Grid, Warehouses & Damaged Mid-Rise Blocks ---
  if (mapDef.id === 'dead_city') {
    const buildStreetStrip = (x0: number, z0: number, x1: number, z1: number, width: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const geo = trackGeo(new THREE.PlaneGeometry(width, len, 1, 16));
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, roadMat);
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      mesh.position.set(mx, groundHeightAt(mx, mz) + 0.08, mz);
      mesh.rotation.y = Math.atan2(x1 - x0, z1 - z0);
      mesh.receiveShadow = true;
      root.add(mesh);
    };

    for (const rz of [-125, -20, 95]) {
      buildStreetStrip(-245, rz, 245, rz, 12.6);
    }
    for (const rx of [-95, 95]) {
      buildStreetStrip(rx, -205, rx, 205, 11.4);
    }

    const rng = seededRandom(4049);
    // City block grid positions safely clear of streets (x ∈ {-95, 0, 95}, z ∈ {-125, -20, 95})
    const blockSpots: Array<{ x: number; z: number; w: number; d: number; h: number; ware?: boolean }> = [
      { x: -46, z: 145, w: 22, d: 18, h: 14 },
      { x: 46, z: 145, w: 22, d: 16, h: 10, ware: true },
      { x: -145, z: 140, w: 28, d: 20, h: 9, ware: true },
      { x: 145, z: 140, w: 26, d: 20, h: 19 },
      { x: -46, z: 42, w: 22, d: 22, h: 24 },
      { x: 48, z: 40, w: 22, d: 18, h: 18 },
      { x: -148, z: 42, w: 30, d: 22, h: 11, ware: true },
      { x: 148, z: 42, w: 26, d: 22, h: 22 },
      { x: -48, z: -72, w: 22, d: 20, h: 28 },
      { x: 48, z: -74, w: 24, d: 20, h: 16 },
      { x: -148, z: -74, w: 28, d: 22, h: 18 },
      { x: 148, z: -72, w: 30, d: 24, h: 10, ware: true },
      { x: -48, z: -175, w: 24, d: 18, h: 12, ware: true },
      { x: 48, z: -175, w: 24, d: 20, h: 21 },
    ];

    blockSpots.forEach((b, idx) => {
      const by = groundHeightAt(b.x, b.z);
      const mat = b.ware ? corrugatedMat : idx % 2 === 0 ? concreteMat : brickMat;
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(b.w, b.h, b.d)), mat);
      body.position.set(b.x, by + b.h * 0.5, b.z);
      body.castShadow = preset.shadows;
      body.receiveShadow = true;
      root.add(body);

      // Roofline parapet trim
      const cap = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(b.w + 0.6, 0.7, b.d + 0.6)),
        darkSteelMat
      );
      cap.position.set(b.x, by + b.h + 0.35, b.z);
      root.add(cap);

      // Dark recessed window rows for realistic multi-story scale
      if (!b.ware) {
        const floors = Math.floor(b.h / 4.2);
        for (let f = 1; f < floors; f++) {
          const strip = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(b.w - 2.4, 1.35, b.d + 0.16)),
            windowMat
          );
          strip.position.set(b.x, by + f * 4.0, b.z);
          root.add(strip);
        }
      } else {
        // Warehouse loading bay door
        const bay = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(6.2, 4.4, b.d + 0.2)),
          darkSteelMat
        );
        bay.position.set(b.x, by + 2.2, b.z);
        root.add(bay);
      }

      // Scattered concrete jersey barriers near corners
      if (rng() > 0.35) {
        const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.9, 0.5)), concreteMat);
        bar.position.set(b.x + (b.w * 0.5 + 3.4) * (b.x > 0 ? -1 : 1), by + 0.45, b.z + b.d * 0.4);
        bar.rotation.y = (rng() - 0.5) * 0.5;
        root.add(bar);
      }

      colliders.push({
        id: `dc-bldg-${idx}`,
        x: b.x,
        z: b.z,
        radius: Math.max(b.w, b.d) * 0.48,
        height: b.h,
        kind: 'building',
      });
    });

    // North Ring Overpass Arch
    const over = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(32, 1.6, 8.5)), concreteMat);
    over.position.set(0, 7.6, -168);
    over.castShadow = preset.shadows;
    root.add(over);
    for (const px of [-13.5, 13.5]) {
      const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 8.0, 6.2)), concreteMat);
      pier.position.set(px, 4.0, -168);
      root.add(pier);
      colliders.push({ id: `dc-pier-${px}`, x: px, z: -168, radius: 3.1, height: 8, kind: 'pillar' });
    }
  }

  // --- MAP 4: COASTAL RUN — Wide Ocean Plane, Concrete Tunnel & North Lighthouse ---
  if (mapDef.id === 'coastal_run') {
    const oceanGeo = trackGeo(new THREE.PlaneGeometry(880, 1480, 12, 24));
    oceanGeo.rotateX(-Math.PI / 2);
    oceanMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: mapDef.atmosphere.oceanColor,
        roughness: 0.16,
        metalness: 0.42,
        transparent: true,
        opacity: 0.88,
      })
    );
    oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(-462, -2.0, 0);
    oceanMesh.receiveShadow = true;
    root.add(oceanMesh);

    // Sea Cliff Concrete Tunnel around z = -115
    const tx = highwayCenterX(-115, 'coastal_run');
    const ty = groundHeightAt(tx, -115);
    const tyaw = highwayTangentAngle(-115, 'coastal_run');
    const tunnel = new THREE.Group();
    tunnel.position.set(tx, ty, -115);
    tunnel.rotation.y = tyaw;

    const archGeo = trackGeo(
      new THREE.CylinderGeometry(8.6, 8.6, 36, 18, 1, true, 0, Math.PI)
    );
    archGeo.rotateZ(Math.PI / 2);
    archGeo.rotateY(Math.PI / 2);
    const archMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.concreteAlbedo,
        roughness: 0.9,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
    );
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.position.set(0, 0.2, 0);
    arch.scale.set(1.0, 0.95, 1.0);
    tunnel.add(arch);

    // Thick rock hood over tunnel mouth
    const hood = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22, 4.5, 34)), concreteMat);
    hood.position.set(0, 9.2, 0);
    hood.castShadow = preset.shadows;
    tunnel.add(hood);
    root.add(tunnel);

    for (const side of [-1, 1]) {
      for (let iz = -14; iz <= 14; iz += 7) {
        const cwx = tx + Math.cos(tyaw) * (side * 8.4) + Math.sin(tyaw) * iz;
        const cwz = -115 - Math.sin(tyaw) * (side * 8.4) + Math.cos(tyaw) * iz;
        colliders.push({
          id: `cr-tun-${side}-${iz}`,
          x: cwx,
          z: cwz,
          radius: 1.4,
          height: 8,
          kind: 'tunnel_wall',
        });
      }
    }

    // North Coastal Lighthouse landmark
    const lx = highwayCenterX(-235, 'coastal_run') - 18;
    const lz = -235;
    const ly = groundHeightAt(lx, lz);
    const tower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.6, 3.0, 18, 12)), concreteMat);
    tower.position.set(lx, ly + 9, lz);
    tower.castShadow = preset.shadows;
    root.add(tower);
    const stripeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.6 }));
    const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.05, 2.4, 4.5, 12)), stripeMat);
    band.position.set(lx, ly + 11.5, lz);
    root.add(band);
    const lantern = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.4, 1.4, 2.2, 10)),
      trackMat(new THREE.MeshBasicMaterial({ color: '#fff3c4' }))
    );
    lantern.position.set(lx, ly + 18.8, lz);
    root.add(lantern);
    colliders.push({ id: 'cr-lighthouse', x: lx, z: lz, radius: 3.1, height: 18, kind: 'pillar' });

    // Cross road signpost for Ridge Lookout
    const rx = 145;
    const rz = crossRoadZ(rx, 'coastal_run');
    const ry = groundHeightAt(rx, rz);
    const shed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9, 4.2, 7)), concreteMat);
    shed.position.set(rx + 10, ry + 2.1, rz + 6);
    shed.rotation.y = crossRoadTangentAngle(rx, 'coastal_run');
    root.add(shed);
    colliders.push({ id: 'cr-shed', x: rx + 10, z: rz + 6, radius: 5.2, height: 4.5, kind: 'building' });
  }

  let disposed = false;

  // --- MAP 5: GREEN OUTPOST — Military Outpost in Green Countryside ---
  if (mapDef.id === 'countryside') {
    const oliveMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#4c5741', roughness: 0.84, metalness: 0.08 })
    );
    const khakiMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#8f846b', roughness: 0.9, metalness: 0.04 })
    );
    const hazardYellowMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#d4a32f', roughness: 0.72, metalness: 0.08 })
    );
    const whiteLineMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#e5e2d8', roughness: 0.88, metalness: 0.02 })
    );
    const grassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#4e6f33',
        roughness: 0.95,
        metalness: 0.0,
        side: THREE.DoubleSide,
      })
    );
    const pineDarkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#2b4a26', roughness: 0.92, metalness: 0.0 })
    );
    const trunkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#4f3a28', roughness: 0.95, metalness: 0.0 })
    );
    const beaconGlowMat = trackMat(
      new THREE.MeshBasicMaterial({ color: '#fbbf24' })
    );

    const placeRealModel = (
      path: string,
      targetHeight: number,
      placements: Array<{ x: number; y?: number; z: number; yaw: number; scale?: number }>
    ) => {
      loadLocalGltf(path).then((gltf) => {
        if (disposed || !gltf) return;
        const base = gltf.scene.clone(true);
        base.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.castShadow = preset.shadows;
            m.receiveShadow = true;
          }
        });
        const box = new THREE.Box3().setFromObject(base);
        const size = new THREE.Vector3();
        box.getSize(size);
        const normScale = size.y > 0.001 ? targetHeight / size.y : 1.0;

        for (const p of placements) {
          const inst = base.clone(true);
          const s = normScale * (p.scale ?? 1.0);
          inst.scale.setScalar(s);
          inst.updateMatrixWorld(true);
          const instBox = new THREE.Box3().setFromObject(inst);
          const instCenter = new THREE.Vector3();
          instBox.getCenter(instCenter);
          const py = p.y !== undefined ? p.y : groundHeightAt(p.x, p.z);
          inst.position.set(p.x - instCenter.x, py - instBox.min.y, p.z - instCenter.z);
          inst.rotation.y = p.yaw;
          root.add(inst);
        }
      });
    };

    const buildWatchtower = (id: string, x: number, z: number, yaw: number) => {
      const y = groundHeightAt(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = yaw;

      // 4 angled steel legs with concrete footings
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.55, 0.9)), concreteMat);
          pad.position.set(sx * 2.0, 0.27, sz * 2.0);
          g.add(pad);

          const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 7.6, 0.28)), darkSteelMat);
          leg.position.set(sx * 1.85, 3.8, sz * 1.85);
          leg.rotation.z = sx * 0.04;
          leg.rotation.x = -sz * 0.04;
          leg.castShadow = preset.shadows;
          g.add(leg);
        }
      }

      // Cross-bracing horizontal girts
      for (const h of [2.5, 5.0]) {
        for (const s of [-1, 1]) {
          const barX = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.16, 0.16)), rustSteelMat);
          barX.position.set(0, h, s * 1.85);
          g.add(barX);
          const barZ = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.16, 3.8)), rustSteelMat);
          barZ.position.set(s * 1.85, h, 0);
          g.add(barZ);
        }
      }

      // Elevated deck + guard railings + sloped roof
      const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.35, 4.8)), concreteMat);
      deck.position.y = 7.45;
      deck.castShadow = preset.shadows;
      deck.receiveShadow = true;
      g.add(deck);

      for (const s of [-1, 1]) {
        const wallZ = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.6, 1.05, 0.22)), oliveMat);
        wallZ.position.set(0, 8.15, s * 2.25);
        g.add(wallZ);
        const wallX = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 1.05, 4.6)), oliveMat);
        wallX.position.set(s * 2.25, 8.15, 0);
        g.add(wallX);

        for (const sz of [-1, 1]) {
          const rPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 2.7, 0.16)), darkSteelMat);
          rPost.position.set(s * 2.2, 8.95, sz * 2.2);
          g.add(rPost);
        }
      }

      const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.5, 0.25, 5.5)), corrugatedMat);
      roof.position.y = 10.35;
      roof.rotation.x = 0.08;
      roof.castShadow = preset.shadows;
      g.add(roof);

      // Subtle aviation beacon on tower roof
      const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 8, 6)), beaconGlowMat);
      beacon.position.set(0, 10.75, 0);
      g.add(beacon);

      // Diagonal ladder rail
      const ladder = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 8.0, 0.12)), darkSteelMat);
      ladder.position.set(0, 3.85, 2.35);
      ladder.rotation.x = 0.16;
      g.add(ladder);

      root.add(g);
      colliders.push({ id, x, z, radius: 2.3, height: 10.5, kind: 'pillar' });
    };

    // Main Military Outpost Alpha centered right off the main highway at z = 92
    const opX = highwayCenterX(92, 'countryside') + 24;
    const opZ = 92;
    const opY = groundHeightAt(opX, opZ);
    const opYaw = highwayTangentAngle(92, 'countryside');

    // Asphalt Motor Pool apron connecting highway to outpost
    const apronGeo = trackGeo(new THREE.PlaneGeometry(42, 46));
    apronGeo.rotateX(-Math.PI / 2);
    const apron = new THREE.Mesh(apronGeo, roadMat);
    apron.position.set(opX - 3, opY + 0.09, opZ);
    apron.receiveShadow = true;
    root.add(apron);

    // Painted parking stall lines on the motor pool bay
    for (let i = 0; i < 4; i++) {
      const line = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.03, 5.6)), whiteLineMat);
      line.position.set(opX - 16 + i * 3.8, opY + 0.11, opZ + 14.5);
      root.add(line);
    }

    // Concrete Helipad with H mark
    const heliSlab = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.2, 7.6, 0.28, 16)), concreteMat);
    heliSlab.position.set(opX + 7.5, opY + 0.12, opZ - 14.5);
    heliSlab.receiveShadow = true;
    root.add(heliSlab);
    const hRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(5.3, 5.8, 24)),
      hazardYellowMat
    );
    hRing.rotation.x = -Math.PI / 2;
    hRing.position.set(opX + 7.5, opY + 0.27, opZ - 14.5);
    root.add(hRing);
    for (const dx of [-1.7, 1.7]) {
      const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 0.04, 4.6)), whiteLineMat);
      bar.position.set(opX + 7.5 + dx, opY + 0.27, opZ - 14.5);
      root.add(bar);
    }
    const hCross = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.04, 0.75)), whiteLineMat);
    hCross.position.set(opX + 7.5, opY + 0.27, opZ - 14.5);
    root.add(hCross);

    // 1. Command Headquarters Building
    const hqX = opX + 8.5;
    const hqZ = opZ + 2.5;
    const hqY = groundHeightAt(hqX, hqZ);
    const hq = new THREE.Group();
    hq.position.set(hqX, hqY, hqZ);
    hq.rotation.y = opYaw;
    const hqBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.5, 5.2, 10.5)), concreteMat);
    hqBase.position.y = 2.6;
    hqBase.castShadow = preset.shadows;
    hqBase.receiveShadow = true;
    hq.add(hqBase);
    const hqStripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.7, 0.65, 10.7)), oliveMat);
    hqStripe.position.y = 4.95;
    hq.add(hqStripe);
    const hqParapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.1, 0.55, 11.1)), darkSteelMat);
    hqParapet.position.y = 5.45;
    hq.add(hqParapet);
    const hqDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 2.8, 0.24)), darkSteelMat);
    hqDoor.position.set(0, 1.4, 5.3);
    hq.add(hqDoor);
    const hqWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.4, 1.4, 10.66)), windowMat);
    hqWin.position.set(0, 3.25, 0);
    hq.add(hqWin);
    // Comms mast + dish on HQ roof
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 6.2, 8)), darkSteelMat);
    mast.position.set(-4.2, 8.6, -2.5);
    hq.add(mast);
    const dish = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(1.15, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45)),
      concreteMat
    );
    dish.position.set(3.5, 6.3, -2.4);
    dish.rotation.x = Math.PI * 0.35;
    hq.add(dish);
    // Front awning
    const awning = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.8, 0.22, 2.2)), khakiMat);
    awning.position.set(0, 3.15, 6.1);
    hq.add(awning);
    root.add(hq);
    colliders.push({ id: 'op-hq', x: hqX, z: hqZ, radius: 7.1, height: 5.8, kind: 'building' });

    // 2. Storage Depot / Vehicle Maintenance Hangar (contains Mission Item!)
    const stX = opX + 8.5;
    const stZ = opZ + 14.5;
    const stY = groundHeightAt(stX, stZ);
    const hangar = new THREE.Group();
    hangar.position.set(stX, stY, stZ);
    hangar.rotation.y = opYaw;
    const hWallBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.0, 4.6, 0.45)), corrugatedMat);
    hWallBack.position.set(0, 2.3, -4.6);
    hWallBack.castShadow = preset.shadows;
    hangar.add(hWallBack);
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 4.6, 9.6)), corrugatedMat);
      sideWall.position.set(side * 5.3, 2.3, 0);
      sideWall.castShadow = preset.shadows;
      hangar.add(sideWall);
    }
    const hangarRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.8, 0.4, 10.6)), oliveMat);
    hangarRoof.position.set(0, 4.75, 0);
    hangarRoof.castShadow = preset.shadows;
    hangar.add(hangarRoof);
    const hazTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.4, 0.28, 0.35)), hazardYellowMat);
    hazTrim.position.set(0, 4.42, 4.95);
    hangar.add(hazTrim);
    root.add(hangar);
    colliders.push({ id: 'op-hangar-back', x: stX, z: stZ - 4.8, radius: 5.1, height: 4.8, kind: 'building' });

    // 3. Two Steel Watchtowers flanking the compound entrance & helipad
    const tw1X = opX - 18;
    const tw1Z = opZ + 18;
    const tw2X = opX + 19;
    const tw2Z = opZ - 18;
    buildWatchtower('op-tower-sw', tw1X, tw1Z, opYaw + Math.PI * 0.25);
    buildWatchtower('op-tower-ne', tw2X, tw2Z, opYaw - Math.PI * 0.75);

    // 4. Perimeter concrete guard walls & checkpoint gate pillars along the highway
    for (const wz of [opZ - 21, opZ + 21]) {
      for (let i = 0; i < 4; i++) {
        const wx = opX - 6 + i * 7.2;
        const wy = groundHeightAt(wx, wz);
        const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 2.2, 0.65)), concreteMat);
        wall.position.set(wx, wy + 1.1, wz);
        wall.castShadow = preset.shadows;
        wall.receiveShadow = true;
        root.add(wall);
        colliders.push({ id: `op-wall-${wz}-${i}`, x: wx, z: wz, radius: 3.1, height: 2.3, kind: 'concrete' });
      }
    }
    // Road checkpoint gantry gate across highway entrance (z = 114)
    const gateZ = 114;
    const gateX = highwayCenterX(gateZ, 'countryside');
    const gateY = groundHeightAt(gateX, gateZ);
    const gateYaw = highwayTangentAngle(gateZ, 'countryside');
    const gate = new THREE.Group();
    gate.position.set(gateX, gateY, gateZ);
    gate.rotation.y = gateYaw;
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 6.2, 1.1)), concreteMat);
      pillar.position.set(side * 8.2, 3.1, 0);
      pillar.castShadow = preset.shadows;
      gate.add(pillar);
      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 0.55, 1.22)), hazardYellowMat);
      stripe.position.set(side * 8.2, 1.4, 0);
      gate.add(stripe);
      const wx = gateX + Math.cos(gateYaw) * (side * 8.2);
      const wz = gateZ - Math.sin(gateYaw) * (side * 8.2);
      colliders.push({ id: `op-gate-${side}`, x: wx, z: wz, radius: 0.9, height: 6.2, kind: 'pillar' });
    }
    const crossbar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(18.0, 0.72, 0.85)), darkSteelMat);
    crossbar.position.set(0, 6.1, 0);
    gate.add(crossbar);
    const gateSign = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.2, 1.1, 0.25)), oliveMat);
    gateSign.position.set(0, 6.95, 0);
    gate.add(gateSign);
    root.add(gate);

    // Secondary Outpost Stations (Watchtower Relay east & West Supply Post)
    const erX = 138;
    const erZ = crossRoadZ(138, 'countryside') - 22;
    buildWatchtower('op-tower-east', erX, erZ, 0.2);
    const erBldg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.5, 4.2, 7.6)), oliveMat);
    erBldg.position.set(erX + 9, groundHeightAt(erX + 9, erZ) + 2.1, erZ);
    erBldg.castShadow = preset.shadows;
    root.add(erBldg);
    colliders.push({ id: 'op-east-bldg', x: erX + 9, z: erZ, radius: 5.0, height: 4.2, kind: 'building' });

    const wsX = -128;
    const wsZ = crossRoadZ(-128, 'countryside') + 20;
    const wsBldg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5, 4.5, 8.2)), concreteMat);
    wsBldg.position.set(wsX, groundHeightAt(wsX, wsZ) + 2.25, wsZ);
    wsBldg.castShadow = preset.shadows;
    root.add(wsBldg);
    colliders.push({ id: 'op-west-bldg', x: wsX, z: wsZ, radius: 5.4, height: 4.5, kind: 'building' });

    // North Fuel Depot Canopy (Delivery destination!)
    const sx = highwayCenterX(-40, 'countryside') - 22;
    const sz = -40;
    const sy = groundHeightAt(sx, sz);
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12, 0.6, 14)), concreteMat);
    canopy.position.set(sx, sy + 4.9, sz);
    canopy.castShadow = preset.shadows;
    root.add(canopy);
    for (const dx of [-4.6, 4.6]) {
      for (const dz of [-5.6, 5.6]) {
        const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 4.9, 6)), darkSteelMat);
        col.position.set(sx + dx, sy + 2.45, sz + dz);
        root.add(col);
      }
    }
    const office = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 3.6, 8.8)), oliveMat);
    office.position.set(sx - 6.8, sy + 1.8, sz);
    office.castShadow = preset.shadows;
    root.add(office);
    colliders.push({ id: 'cs-office', x: sx - 6.8, z: sz, radius: 5.0, height: 4, kind: 'building' });

    // --- Real Poly Haven CC0 Military Outpost 3D Props (async, zero leaks) ---
    placeRealModel(ASSET_PATHS.propMilitaryCrate, 0.92, [
      { x: stX - 2.6, z: stZ - 1.2, yaw: 0.14 },
      { x: stX - 2.3, z: stZ - 2.6, yaw: 0.08, scale: 1.05 },
      { x: stX + 2.8, z: stZ - 1.4, yaw: -0.22 },
      { x: hqX - 5.2, z: hqZ + 4.2, yaw: 0.35 },
      { x: sx - 1.5, z: sz + 3.2, yaw: 0.18 },
      { x: erX + 4.0, z: erZ + 4.5, yaw: -0.3 },
    ]);

    placeRealModel(ASSET_PATHS.propAmmoBox, 0.38, [
      { x: stX + 1.2, z: stZ + 0.8, yaw: 0.32, scale: 1.35 },
      { x: stX + 1.8, z: stZ + 0.9, yaw: -0.18, scale: 1.35 },
      { x: hqX + 2.4, z: hqZ + 6.4, yaw: 0.4, scale: 1.4 },
      { x: opX - 11, z: opZ + 18, yaw: 0.12, scale: 1.35 },
    ]);

    placeRealModel(ASSET_PATHS.propMedicalBox, 0.45, [
      { x: hqX - 2.1, z: hqZ + 6.2, yaw: 0.06, scale: 1.25 },
      { x: stX - 1.8, z: stZ + 2.1, yaw: -0.25, scale: 1.25 },
      { x: sx + 2.4, z: sz - 2.2, yaw: 0.5, scale: 1.25 },
    ]);

    placeRealModel(ASSET_PATHS.propBarrel01, 0.96, [
      { x: opX - 12.5, z: opZ + 4.5, yaw: 0.2 },
      { x: opX - 11.4, z: opZ + 5.2, yaw: 1.1 },
      { x: opX - 13.0, z: opZ + 5.8, yaw: 2.3 },
      { x: sx + 3.8, z: sz + 2.4, yaw: 0.7 },
      { x: sx + 4.5, z: sz + 1.5, yaw: 1.8 },
    ]);

    placeRealModel(ASSET_PATHS.propRoadBarrier, 1.05, [
      { x: gateX - 6.8, z: gateZ + 3.8, yaw: gateYaw + 0.25 },
      { x: gateX + 6.8, z: gateZ + 3.8, yaw: gateYaw - 0.25 },
      { x: opX - 18.5, z: opZ + 8.5, yaw: Math.PI / 2 },
      { x: opX - 18.5, z: opZ + 3.5, yaw: Math.PI / 2 },
      { x: opX - 18.5, z: opZ - 6.0, yaw: Math.PI / 2 },
      { x: sx + 6.2, z: sz - 5.5, yaw: 0.1 },
    ]);

    placeRealModel(ASSET_PATHS.propSearchlight, 1.45, [
      { x: tw1X, y: groundHeightAt(tw1X, tw1Z) + 7.62, z: tw1Z, yaw: Math.PI * 0.75 },
      { x: tw2X, y: groundHeightAt(tw2X, tw2Z) + 7.62, z: tw2Z, yaw: -Math.PI * 0.25 },
      { x: opX - 12, z: opZ - 14.5, yaw: Math.PI * 0.45 },
    ]);

    // --- Lush Countryside Pine Grove & Multi-Layer Grass Tufts (InstancedMesh, low draw calls) ---
    const rng = seededRandom(8842);
    const treeCount = Math.min(110, Math.round(preset.vegetationCount * 0.95) + 45);
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 3.0, 6));
    const coneLowGeo = trackGeo(new THREE.ConeGeometry(2.1, 4.4, 7));
    const coneTopGeo = trackGeo(new THREE.ConeGeometry(1.45, 3.4, 7));
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const conesL = new THREE.InstancedMesh(coneLowGeo, pineDarkMat, treeCount);
    const conesT = new THREE.InstancedMesh(coneTopGeo, pineDarkMat, treeCount);
    const dummy = new THREE.Object3D();
    let placedTrees = 0;

    for (let attempt = 0; attempt < treeCount * 4 && placedTrees < treeCount; attempt++) {
      const ang = rng() * Math.PI * 2;
      const dist = 34 + rng() * 245;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      if (Math.abs(tx - highwayCenterX(tz, 'countryside')) < 18) continue;
      if (Math.abs(tz - crossRoadZ(tx, 'countryside')) < 16) continue;
      if (Math.hypot(tx - opX, tz - opZ) < 38) continue;
      if (Math.hypot(tx - sx, tz - sz) < 22) continue;

      const ty = groundHeightAt(tx, tz);
      const sc = 0.8 + rng() * 0.85;
      dummy.position.set(tx, ty + 1.4 * sc, tz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(placedTrees, dummy.matrix);

      dummy.position.set(tx, ty + 4.1 * sc, tz);
      dummy.updateMatrix();
      conesL.setMatrixAt(placedTrees, dummy.matrix);

      dummy.position.set(tx, ty + 6.1 * sc, tz);
      dummy.updateMatrix();
      conesT.setMatrixAt(placedTrees, dummy.matrix);
      placedTrees++;
    }
    trunks.count = placedTrees;
    conesL.count = placedTrees;
    conesT.count = placedTrees;
    trunks.instanceMatrix.needsUpdate = true;
    conesL.instanceMatrix.needsUpdate = true;
    conesT.instanceMatrix.needsUpdate = true;
    root.add(trunks, conesL, conesT);

    // Grass tufts around outpost & hills
    const tuftCount = 220;
    const tuftGeo = trackGeo(new THREE.PlaneGeometry(0.95, 0.72));
    const tufts = new THREE.InstancedMesh(tuftGeo, grassMat, tuftCount);
    let placedTufts = 0;
    for (let i = 0; i < tuftCount * 2 && placedTufts < tuftCount; i++) {
      const gx = opX + (rng() - 0.5) * 210;
      const gz = opZ + (rng() - 0.5) * 240;
      if (Math.abs(gx - highwayCenterX(gz, 'countryside')) < 9.5) continue;
      if (Math.hypot(gx - opX, gz - opZ) < 24) continue;
      const gy = groundHeightAt(gx, gz);
      dummy.position.set(gx, gy + 0.3, gz);
      dummy.rotation.set(0, rng() * Math.PI, 0);
      dummy.scale.setScalar(0.75 + rng() * 0.9);
      dummy.updateMatrix();
      tufts.setMatrixAt(placedTufts++, dummy.matrix);
    }
    tufts.count = placedTufts;
    tufts.instanceMatrix.needsUpdate = true;
    root.add(tufts);
  }

  return {
    update(elapsed) {
      if (oceanMesh && oceanMat) {
        oceanMesh.position.y = -2.0 + Math.sin(elapsed * 1.15) * 0.16;
        oceanMat.roughness = 0.14 + Math.sin(elapsed * 0.7) * 0.03;
      }
    },
    dispose() {
      disposed = true;
    },
  };
}
