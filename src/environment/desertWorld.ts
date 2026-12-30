import * as THREE from 'three';
import {
  ASSET_PATHS,
  cloneSkinnedGltf,
  loadLocalGltf,
  loadPbrTextureSet,
} from '../assets/assetLoader';
import type { ProceduralTextureSet } from '../assets/proceduralTextures';
import {
  CROSSROAD_HALF_WIDTH,
  CROSSROAD_X_MAX,
  CROSSROAD_X_MIN,
  HIGHWAY_HALF_WIDTH,
  HIGHWAY_Z_MAX,
  HIGHWAY_Z_MIN,
} from '../game/constants';
import {
  AIRPORT_CENTER,
  crossRoadTangentAngle,
  crossRoadZ,
  groundHeightAt,
  highwayCenterX,
  highwayTangentAngle,
  isPointInWater,
  roadBlendFactor,
  seededRandom,
  type TerrainHeightfield,
} from '../game/terrainMath';
import type { GraphicsPreset, ObstacleCollider, WeatherId, WorldMapDef } from '../game/types';
import { buildExtraBiomeArchitecture } from './biomeProps';

export interface FuelVisualNode {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  group: THREE.Group;
  beacon: THREE.Mesh;
  canister: THREE.Group;
  ring: THREE.Mesh;
}

export interface SupplyVisualNode {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  group: THREE.Group;
  crate: THREE.Group;
  ring: THREE.Mesh;
}

export interface CheckpointVisualNode {
  id: string;
  index: number;
  x: number;
  z: number;
  reached: boolean;
  bannerMat: THREE.MeshStandardMaterial;
}

export interface DesertWorld {
  root: THREE.Group;
  colliders: ObstacleCollider[];
  fuelVisuals: FuelVisualNode[];
  supplyVisuals: SupplyVisualNode[];
  checkpointVisuals: CheckpointVisualNode[];
  update: (elapsed: number) => void;
  setWeather: (weather: WeatherId) => void;
  resetPickups: () => void;
  dispose: () => void;
}

export function createDesertWorld(
  textures: ProceduralTextureSet,
  preset: GraphicsPreset,
  mapDef: WorldMapDef,
  heightfield: TerrainHeightfield
): DesertWorld {
  const FUEL_NODES = mapDef.fuelNodes;
  const SUPPLY_CACHES = mapDef.supplyCaches;
  const RACE_CHECKPOINTS = mapDef.checkpoints;
  const PLAYABLE_RADIUS = mapDef.playableRadius;
  const START_POS = mapDef.startPos;
  const root = new THREE.Group();
  const colliders: ObstacleCollider[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  let disposed = false;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Realistic weathered desert materials
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concreteAlbedo,
      roughness: 0.92,
      metalness: 0.04,
    })
  );
  const stuccoMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stuccoAlbedo,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const corrugatedMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.corrugatedAlbedo,
      roughness: 0.66,
      metalness: 0.52,
    })
  );
  const rustMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#5a3b2a',
      roughness: 0.8,
      metalness: 0.5,
    })
  );
  const woodPoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#634f3c',
      roughness: 0.95,
      metalness: 0.02,
    })
  );
  const fadedTealMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#3f6264',
      roughness: 0.64,
      metalness: 0.25,
    })
  );
  const fadedRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#8e3d2d',
      roughness: 0.58,
      metalness: 0.28,
    })
  );
  const darkWindowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b1d1f',
      roughness: 0.2,
      metalness: 0.35,
    })
  );
  const warnSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roadSignWarn,
      roughness: 0.55,
      metalness: 0.22,
    })
  );

  // --- 1. Exact Shared Heightfield Mesh (bit-for-bit identical to wheel collision triangles!) ---
  const terrainSize = heightfield.size;
  const segs = heightfield.segments;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs));
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cSand = new THREE.Color(mapDef.palette.groundBase);
  const cDuneCrest = new THREE.Color(mapDef.palette.groundHigh);
  const cDustyBase = new THREE.Color(mapDef.palette.dustBase);
  const cCanyon = new THREE.Color(mapDef.palette.slopeRock);
  const cMountain = new THREE.Color(mapDef.palette.mountain);
  const cHighRock = new THREE.Color(mapDef.palette.highRock);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = heightfield.heights[i];
    posAttr.setY(i, y);

    const radial = Math.hypot(x, z);
    const roadBlend = roadBlendFactor(x, z, mapDef.id);

    if (x < -76) {
      // Coastal beach sand & seabed tint along western ocean bay
      tmpColor.set('#c4b494').lerp(new THREE.Color('#6b7f82'), THREE.MathUtils.clamp((-76 - x) / 36, 0, 1));
    } else if (radial > mapDef.playableRadius - 10) {
      const mT = THREE.MathUtils.clamp((radial - (mapDef.playableRadius - 10)) / 185, 0, 1);
      tmpColor.copy(cSand).lerp(cMountain, mT);
      if (y > 38) {
        tmpColor.lerp(cHighRock, THREE.MathUtils.clamp((y - 38) / 60, 0, 0.76));
      }
    } else if (y > 8) {
      const cT = THREE.MathUtils.clamp((y - 8) / 18, 0, 1);
      tmpColor.copy(cSand).lerp(cCanyon, cT);
    } else {
      const crestT = THREE.MathUtils.clamp((y + 2) / 9, 0, 1);
      tmpColor.copy(cDustyBase).lerp(cSand, 0.62).lerp(cDuneCrest, crestT * 0.36);
      tmpColor.lerp(cDustyBase, roadBlend * 0.44);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sandAlbedo,
      normalMap: preset.useNormalMaps ? textures.sandNormal : undefined,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: preset.useNormalMaps ? textures.sandRoughness : undefined,
      roughness: mapDef.id === 'snow' ? 0.88 : 0.95,
      metalness: 0.02,
      vertexColors: true,
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Async upgrade terrain surface with REAL Poly Haven CC0 1K PBR textures
  const realTerrainTexFolder =
    mapDef.id === 'village' ? ASSET_PATHS.texAerialGrass : ASSET_PATHS.texAerialSand;
  loadPbrTextureSet(realTerrainTexFolder, 26, 26, preset.useNormalMaps ? 4 : 2).then((pbr) => {
    if (disposed) return;
    if (pbr.map) {
      terrainMat.map = pbr.map;
      if (preset.useNormalMaps && pbr.normalMap) terrainMat.normalMap = pbr.normalMap;
      if (preset.useNormalMaps && pbr.roughnessMap) terrainMat.roughnessMap = pbr.roughnessMap;
      terrainMat.needsUpdate = true;
    }
  });

  const biomeHandle = buildExtraBiomeArchitecture(
    root,
    mapDef,
    textures,
    preset,
    colliders,
    trackGeo,
    trackMat
  );

  // --- 2. Intersecting Weathered Asphalt Highways ---
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltAlbedo,
      normalMap: preset.useNormalMaps ? textures.asphaltNormal : undefined,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: preset.useNormalMaps ? textures.asphaltRoughness : undefined,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Async upgrade asphalt roads with REAL Poly Haven CC0 asphalt_01 1K PBR textures
  loadPbrTextureSet(ASSET_PATHS.texAsphalt01, 1, 42, preset.useNormalMaps ? 4 : 2).then((pbr) => {
    if (disposed) return;
    if (pbr.map) {
      roadMat.map = pbr.map;
      if (preset.useNormalMaps && pbr.normalMap) roadMat.normalMap = pbr.normalMap;
      if (preset.useNormalMaps && pbr.roughnessMap) roadMat.roughnessMap = pbr.roughnessMap;
      roadMat.needsUpdate = true;
    }
  });

  const buildRoadRibbon = (
    steps: number,
    sampleFn: (t: number) => { cx: number; cz: number; nx: number; nz: number },
    halfW: number,
    yLift: number
  ) => {
    const verts = new Float32Array((steps + 1) * 2 * 3);
    const uvs = new Float32Array((steps + 1) * 2 * 2);
    const indices: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const { cx, cz, nx, nz } = sampleFn(t);
      const lx = cx - nx * halfW;
      const lz = cz - nz * halfW;
      const rx = cx + nx * halfW;
      const rz = cz + nz * halfW;
      const vi = i * 6;
      verts[vi] = lx;
      verts[vi + 1] = groundHeightAt(lx, lz) + yLift;
      verts[vi + 2] = lz;
      verts[vi + 3] = rx;
      verts[vi + 4] = groundHeightAt(rx, rz) + yLift;
      verts[vi + 5] = rz;
      const ui = i * 4;
      uvs[ui] = 0;
      uvs[ui + 1] = t;
      uvs[ui + 2] = 1;
      uvs[ui + 3] = t;
      if (i < steps) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const g = trackGeo(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, roadMat);
    m.receiveShadow = true;
    root.add(m);
  };

  buildRoadRibbon(
    120,
    (t) => {
      const z = THREE.MathUtils.lerp(HIGHWAY_Z_MAX, HIGHWAY_Z_MIN, t);
      const ang = highwayTangentAngle(z, mapDef.id);
      return { cx: highwayCenterX(z, mapDef.id), cz: z, nx: Math.cos(ang), nz: -Math.sin(ang) };
    },
    mapDef.id === 'city' ? 7.8 : HIGHWAY_HALF_WIDTH,
    0.08
  );

  if (mapDef.id !== 'city') {
    buildRoadRibbon(
      96,
      (t) => {
        const minX = -72;
        const x = THREE.MathUtils.lerp(minX, CROSSROAD_X_MAX, t);
        const ang = crossRoadTangentAngle(x, mapDef.id);
        return { cx: x, cz: crossRoadZ(x, mapDef.id), nx: -Math.sin(ang), nz: Math.cos(ang) };
      },
      CROSSROAD_HALF_WIDTH,
      0.08
    );
  }

  // --- 3. Roadside Wooden Utility Poles, Sagging Power Lines & Warning Signs ---
  if (mapDef.id === 'desert' || mapDef.id === 'village') {
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 7.6, 6));
    const armGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.14, 0.14));
    const wireMat = trackMat(new THREE.LineBasicMaterial({ color: '#2b2926' }));
    const poleSide = -8.6;
    const poleTops: THREE.Vector3[] = [];
    for (let z = 210; z >= -270; z -= 48) {
      const px = highwayCenterX(z, mapDef.id) + poleSide;
      const py = groundHeightAt(px, z);
      const pole = new THREE.Mesh(poleGeo, woodPoleMat);
      pole.position.set(px, py + 3.6, z);
      pole.castShadow = preset.shadows;
      root.add(pole);
      const arm = new THREE.Mesh(armGeo, woodPoleMat);
      arm.position.set(px, py + 6.9, z);
      arm.rotation.y = highwayTangentAngle(z, mapDef.id);
      root.add(arm);
      poleTops.push(new THREE.Vector3(px, py + 6.9, z));
    }
    for (let i = 0; i < poleTops.length - 1; i++) {
      const a = poleTops[i];
      const b = poleTops[i + 1];
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      mid.y -= 1.05;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const lineGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(curve.getPoints(10)));
      root.add(new THREE.Line(lineGeo, wireMat));
    }
  }

  // Yellow weathered warning signs along highway curves
  if (mapDef.id !== 'city') {
    const signPostGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.055, 2.5, 5));
    const signBoardGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.92, 0.04));
    for (const sz of [148, 48, -22, -108, -198]) {
      const side = sz % 4 === 0 ? 1 : -1;
      const sx = highwayCenterX(sz, mapDef.id) + side * 7.2;
      const sy = groundHeightAt(sx, sz);
      const sp = new THREE.Mesh(signPostGeo, rustMetalMat);
      sp.position.set(sx, sy + 1.2, sz);
      root.add(sp);
      const sb = new THREE.Mesh(signBoardGeo, warnSignMat);
      sb.position.set(sx, sy + 2.3, sz);
      sb.rotation.z = Math.PI / 4;
      sb.rotation.y = highwayTangentAngle(sz, mapDef.id);
      root.add(sb);
    }
  }

  if (mapDef.id === 'desert') {

  // --- 4. Abandoned Petrol Stations with Oil Drums & AC Roof Units ---
  const drumGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 10));
  const buildPetrolStation = (id: string, x: number, z: number, yaw: number) => {
    const gy = groundHeightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, gy, z);
    g.rotation.y = yaw;

    const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22, 0.24, 18)), concreteMat);
    slab.position.y = 0.08;
    slab.receiveShadow = true;
    g.add(slab);

    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.6, 0.56, 8.2)), concreteMat);
    canopy.position.set(0, 5.2, 1.5);
    canopy.castShadow = preset.shadows;
    canopy.receiveShadow = true;
    g.add(canopy);

    const fascia = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.9, 0.52, 8.5)), fadedRedMat);
    fascia.position.set(0, 5.62, 1.5);
    g.add(fascia);

    // Subtle recessed canopy down-light strips
    const stripGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.08, 0.35));
    const stripMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ece7dc' }));
    for (const lx of [-3.4, 0, 3.4]) {
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(lx, 4.91, 1.5);
      g.add(strip);
    }

    const colGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 5.1, 12));
    const colBaseGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.4, 0.38, 12));
    for (const [cx, cz] of [
      [-4.6, -1.4],
      [4.6, -1.4],
      [-4.6, 4.4],
      [4.6, 4.4],
    ]) {
      const col = new THREE.Mesh(colGeo, rustMetalMat);
      col.position.set(cx, 2.6, cz);
      col.castShadow = preset.shadows;
      const cBase = new THREE.Mesh(colBaseGeo, concreteMat);
      cBase.position.set(cx, 0.28, cz);
      g.add(col, cBase);
    }

    const islandGeo = trackGeo(new THREE.BoxGeometry(3.4, 0.28, 1.4));
    const pumpBodyGeo = trackGeo(new THREE.BoxGeometry(0.76, 1.38, 0.48));
    const pumpTopGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.42, 0.54));
    const screenGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.32, 0.52));
    const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.92, 10));
    const hoseMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b1d1f', roughness: 0.88 }));
    for (const px of [-2.4, 2.4]) {
      const island = new THREE.Mesh(islandGeo, concreteMat);
      island.position.set(px, 0.26, 1.5);
      island.receiveShadow = true;
      g.add(island);
      const pump = new THREE.Mesh(pumpBodyGeo, fadedTealMat);
      pump.position.set(px, 1.06, 1.5);
      pump.castShadow = preset.shadows;
      const pumpTop = new THREE.Mesh(pumpTopGeo, fadedRedMat);
      pumpTop.position.set(px, 1.92, 1.5);
      const screen = new THREE.Mesh(screenGeo, darkWindowMat);
      screen.position.set(px, 1.38, 1.5);
      const hose = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.24, 0.032, 8, 14, Math.PI)), hoseMat);
      hose.position.set(px + 0.42, 1.08, 1.5);
      hose.rotation.z = Math.PI * 0.5;
      const bolL = new THREE.Mesh(bollardGeo, warnSignMat);
      bolL.position.set(px - 1.45, 0.72, 1.5);
      const bolR = new THREE.Mesh(bollardGeo, warnSignMat);
      bolR.position.set(px + 1.45, 0.72, 1.5);
      g.add(pump, pumpTop, screen, hose, bolL, bolR);
    }

    const bldg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.5, 4.3, 5.6)), stuccoMat);
    bldg.position.set(0, 2.25, -5.8);
    bldg.castShadow = preset.shadows;
    bldg.receiveShadow = true;
    g.add(bldg);

    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.0, 0.3, 6.2)), corrugatedMat);
    roof.position.set(0, 4.5, -5.8);
    g.add(roof);

    // Rooftop AC unit & side oil drums for realistic environmental storytelling
    const acUnit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.9, 1.4)), concreteMat);
    acUnit.position.set(3.2, 5.05, -5.8);
    g.add(acUnit);
    const drumAnchors: Array<{ x: number; z: number }> = [];
    for (const [dx, dz] of [
      [-7.4, -4.6],
      [-7.9, -3.9],
      [-7.1, -3.7],
    ]) {
      const drum = new THREE.Mesh(drumGeo, fadedRedMat);
      drum.position.set(dx, 0.54, dz);
      g.add(drum);
      drumAnchors.push({ x: dx, z: dz });
    }

    // Async replace procedural drums with REAL Poly Haven CC0 Barrel_01_1k.gltf
    loadLocalGltf(ASSET_PATHS.propBarrel01).then((gltf) => {
      if (disposed || !gltf) return;
      for (let idx = 0; idx < drumAnchors.length; idx++) {
        const a = drumAnchors[idx];
        const b = cloneSkinnedGltf(gltf);
        b.position.set(a.x, 0.2, a.z);
        b.rotation.y = idx * 1.4;
        b.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            (o as THREE.Mesh).castShadow = preset.shadows;
            (o as THREE.Mesh).receiveShadow = true;
          }
        });
        g.add(b);
      }
      // Remove stand-in cylinder drums once real models attach
      for (let ci = g.children.length - 1; ci >= 0; ci--) {
        const child = g.children[ci] as THREE.Mesh;
        if (child.isMesh && child.geometry === drumGeo) {
          g.remove(child);
        }
      }
    });

    const bay = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 2.9, 0.2)), darkWindowMat);
    bay.position.set(-3.4, 1.55, -2.96);
    g.add(bay);
    const win = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 1.4, 0.2)), darkWindowMat);
    win.position.set(2.8, 2.1, -2.96);
    g.add(win);

    const pylonPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 9.2, 7)), rustMetalMat);
    pylonPole.position.set(-9.4, 4.6, 7.2);
    g.add(pylonPole);
    const signBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 1.8, 0.36)), fadedRedMat);
    signBox.position.set(-9.4, 8.6, 7.2);
    signBox.rotation.z = -0.05;
    g.add(signBox);

    root.add(g);

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const addLocalCollider = (lx: number, lz: number, rad: number, h: number, kind: ObstacleCollider['kind']) => {
      colliders.push({
        id: `${id}-${lx}-${lz}`,
        x: x + cosY * lx + sinY * lz,
        z: z - sinY * lx + cosY * lz,
        radius: rad,
        height: h,
        kind,
      });
    };
    addLocalCollider(-4.0, -5.8, 3.3, 4.5, 'building');
    addLocalCollider(3.8, -5.8, 3.3, 4.5, 'building');
    addLocalCollider(-2.4, 1.5, 1.2, 1.9, 'pump');
    addLocalCollider(2.4, 1.5, 1.2, 1.9, 'pump');
    addLocalCollider(-9.4, 7.2, 0.7, 9, 'pillar');
  };

  buildPetrolStation('station-south', highwayCenterX(92) + 21, 92, highwayTangentAngle(92) - Math.PI / 2);
  buildPetrolStation('station-north', highwayCenterX(-138) - 23, -138, highwayTangentAngle(-138) + Math.PI / 2);

  // --- 5. Abandoned Desert Settlements ---
  const buildSettlement = (id: string, cx: number, cz: number) => {
    const gy = groundHeightAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, gy, cz);

    const houses = [
      { lx: -9, lz: -5, w: 9.5, h: 4.2, d: 6.4, rot: 0.08, mat: stuccoMat },
      { lx: 7, lz: -7, w: 8.2, h: 3.6, d: 5.8, rot: -0.14, mat: stuccoMat },
      { lx: 11, lz: 6, w: 6.8, h: 3.2, d: 5.2, rot: 0.35, mat: concreteMat },
    ];
    houses.forEach((h, i) => {
      const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(h.w, h.h, h.d)), h.mat);
      box.position.set(h.lx, h.h * 0.48, h.lz);
      box.rotation.y = h.rot;
      box.castShadow = preset.shadows;
      box.receiveShadow = true;
      g.add(box);
      const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(h.w + 0.6, 0.24, h.d + 0.6)), corrugatedMat);
      roof.position.set(h.lx, h.h + 0.06, h.lz);
      roof.rotation.y = h.rot;
      roof.rotation.z = i === 1 ? 0.08 : 0.02;
      g.add(roof);

      colliders.push({
        id: `${id}-bldg-${i}`,
        x: cx + h.lx,
        z: cz + h.lz,
        radius: Math.max(h.w, h.d) * 0.46,
        height: h.h,
        kind: 'building',
      });
    });

    // Water tower
    const towerGroup = new THREE.Group();
    towerGroup.position.set(-14, 0, 8);
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 8.8, 6));
    for (const [lx, lz] of [
      [-1.3, -1.3],
      [1.3, -1.3],
      [-1.3, 1.3],
      [1.3, 1.3],
    ]) {
      const leg = new THREE.Mesh(legGeo, rustMetalMat);
      leg.position.set(lx, 4.3, lz);
      towerGroup.add(leg);
    }
    const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.1, 2.1, 3.2, 12)), corrugatedMat);
    tank.position.y = 9.4;
    towerGroup.add(tank);
    const cone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.25, 1.4, 12)), rustMetalMat);
    cone.position.y = 11.7;
    towerGroup.add(cone);
    g.add(towerGroup);
    colliders.push({ id: `${id}-tower`, x: cx - 14, z: cz + 8, radius: 2.1, height: 12, kind: 'pillar' });

    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.28, 17, 6)), rustMetalMat);
    mast.position.set(16, 8.5, -2);
    g.add(mast);
    root.add(g);
  };

  buildSettlement('settlement-east', 102, crossRoadZ(102) + 46);
  } // end if (mapDef.id === 'desert')

  // --- 7. Detailed Limestone & Sandstone Rocks (with Roughness + Normal Maps) ---
  const rng = seededRandom(71829);
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1.0, 2));
  const rPos = rockGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const strata = 0.8 + 0.24 * Math.sin(vy * 5.2) + 0.16 * Math.cos(vx * 3.1 + vz * 2.4);
    const yScale = vy < 0 ? 0.56 : 0.78;
    rPos.setXYZ(i, vx * strata, vy * strata * yScale, vz * strata);
  }
  rockGeo.computeVertexNormals();

  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.rockAlbedo,
      normalMap: preset.useNormalMaps ? textures.rockNormal : undefined,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: preset.useNormalMaps ? textures.rockRoughness : undefined,
      roughness: 0.94,
      metalness: 0.03,
    })
  );

  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, preset.rockCount);
  rockInst.castShadow = preset.shadows;
  rockInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placedRocks = 0;

  const isNearReservedSpot = (x: number, z: number): boolean => {
    if (x < -74 || isPointInWater(x, z, mapDef.id)) return true;
    // Keep Airport runway & apron totally clear
    if (Math.abs(x - AIRPORT_CENTER.x) < 58 && Math.abs(z - AIRPORT_CENTER.z) < 88) return true;
    if (roadBlendFactor(x, z, mapDef.id) > 0.12) return true;
    if (Math.hypot(x - START_POS.x, z - START_POS.z) < 24) return true;
    // Keep central garage / weapon store / town pad clear
    if (Math.abs(x) < 58 && Math.abs(z) < 110 && mapDef.id === 'city') return true;
    if (Math.hypot(x - 18, z - 28) < 22) return true;
    if (Math.hypot(x + 22, z - 44) < 22) return true;
    if (mapDef.id === 'desert') {
      if (Math.hypot(x - (highwayCenterX(92, 'desert') + 21), z - 92) < 24) return true;
      if (Math.hypot(x - (highwayCenterX(-138, 'desert') - 23), z + 138) < 26) return true;
      if (Math.hypot(x - 102, z - (crossRoadZ(102, 'desert') + 46)) < 26) return true;
    }
    for (const fn of FUEL_NODES) if (Math.hypot(x - fn.x, z - fn.z) < 10.5) return true;
    for (const sc of SUPPLY_CACHES) if (Math.hypot(x - sc.x, z - sc.z) < 7) return true;
    for (const cp of RACE_CHECKPOINTS) if (Math.hypot(x - cp.x, z - cp.z) < 12) return true;
    return false;
  };

  for (let a = 0; a < preset.rockCount * 10 && placedRocks < preset.rockCount; a++) {
    const angle = rng() * Math.PI * 2;
    const dist = 28 + Math.pow(rng(), 0.72) * (PLAYABLE_RADIUS - 10);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (isNearReservedSpot(x, z)) continue;

    const scaleBase = dist > 235 ? 3.2 + rng() * 6.5 : 1.1 + rng() * 3.1;
    const sx = scaleBase * (0.85 + rng() * 0.52);
    const sy = scaleBase * (0.55 + rng() * 0.62);
    const sz = scaleBase * (0.85 + rng() * 0.52);
    const y = groundHeightAt(x, z);

    dummy.position.set(x, y + sy * 0.24, z);
    dummy.rotation.set(rng() * 0.35, rng() * Math.PI * 2, rng() * 0.35);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);

    const shade = 0.78 + rng() * 0.34;
    tint.setRGB(shade, shade * (0.96 + rng() * 0.06), shade * 0.92);
    rockInst.setColorAt(placedRocks, tint);

    if (scaleBase >= 1.3 && placedRocks < 180) {
      colliders.push({
        id: `rock-${placedRocks}`,
        x,
        z,
        radius: Math.max(sx, sz) * 0.76,
        height: sy,
        kind: 'rock',
      });
    }
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  root.add(rockInst);

  // --- 8. Multi-Branch Desert Scrub & Joshua Tree Clusters ---
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.16, 2.4, 6));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b5a46', roughness: 0.96 }));
  const branchGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.09, 1.3, 5));
  const tuftGeo = trackGeo(new THREE.DodecahedronGeometry(0.56, 1));
  const tuftMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6d7452', roughness: 0.94 }));

  const treeCount = Math.floor(preset.vegetationCount * 0.35);
  const bushCount = preset.vegetationCount - treeCount;

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const branchInst = new THREE.InstancedMesh(branchGeo, trunkMat, treeCount * 2);
  const leafInst = new THREE.InstancedMesh(tuftGeo, tuftMat, treeCount * 2);
  const bushInst = new THREE.InstancedMesh(tuftGeo, tuftMat, bushCount);

  let pt = 0;
  for (let i = 0; i < treeCount * 6 && pt < treeCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = 24 + rng() * (PLAYABLE_RADIUS - 22);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (isNearReservedSpot(x, z)) continue;
    const y = groundHeightAt(x, z);
    const s = 0.72 + rng() * 0.72;
    const rotY = rng() * Math.PI * 2;

    dummy.position.set(x, y + 1.05 * s, z);
    dummy.rotation.set((rng() - 0.5) * 0.1, rotY, (rng() - 0.5) * 0.1);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(pt, dummy.matrix);

    // Two angled side limbs + foliage tufts per tree
    for (let b = 0; b < 2; b++) {
      const bSide = b === 0 ? 1 : -1;
      const bAngle = rotY + bSide * 1.1;
      const bx = x + Math.cos(bAngle) * 0.42 * s;
      const bz = z + Math.sin(bAngle) * 0.42 * s;
      dummy.position.set(bx, y + (1.75 + b * 0.25) * s, bz);
      dummy.rotation.set(0.55 * bSide, bAngle, 0.45 * bSide);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      branchInst.setMatrixAt(pt * 2 + b, dummy.matrix);

      dummy.position.set(
        x + Math.cos(bAngle) * 0.72 * s,
        y + (2.3 + b * 0.22) * s,
        z + Math.sin(bAngle) * 0.72 * s
      );
      dummy.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
      dummy.scale.set(s * 0.95, s * 0.52, s * 0.95);
      dummy.updateMatrix();
      leafInst.setMatrixAt(pt * 2 + b, dummy.matrix);
      if (mapDef.id === 'village') {
        tint.setHSL(0.28 + rng() * 0.06, 0.44 + rng() * 0.12, 0.28 + rng() * 0.1);
      } else if (mapDef.id === 'snow') {
        tint.setHSL(0.36 + rng() * 0.04, 0.18, 0.34 + rng() * 0.14);
      } else {
        tint.setHSL(0.18 + rng() * 0.05, 0.2, 0.34 + rng() * 0.1);
      }
      leafInst.setColorAt(pt * 2 + b, tint);
    }
    pt++;
  }
  trunkInst.count = pt;
  branchInst.count = pt * 2;
  leafInst.count = pt * 2;
  trunkInst.instanceMatrix.needsUpdate = true;
  branchInst.instanceMatrix.needsUpdate = true;
  leafInst.instanceMatrix.needsUpdate = true;
  if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  branchInst.computeBoundingSphere();
  leafInst.computeBoundingSphere();
  root.add(trunkInst);
  root.add(branchInst);
  root.add(leafInst);

  let pb = 0;
  for (let i = 0; i < bushCount * 4 && pb < bushCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = 16 + rng() * (PLAYABLE_RADIUS - 16);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (isNearReservedSpot(x, z)) continue;
    const y = groundHeightAt(x, z);
    const s = 0.55 + rng() * 0.85;
    dummy.position.set(x, y + s * 0.22, z);
    dummy.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
    dummy.scale.set(s * (1 + rng() * 0.5), s * 0.46, s * (1 + rng() * 0.5));
    dummy.updateMatrix();
    bushInst.setMatrixAt(pb, dummy.matrix);
    if (mapDef.id === 'village') {
      tint.setHSL(0.26 + rng() * 0.08, 0.42 + rng() * 0.12, 0.26 + rng() * 0.1);
    } else if (mapDef.id === 'snow') {
      tint.setHSL(0.55, 0.08, 0.72 + rng() * 0.14);
    } else {
      tint.setHSL(0.15 + rng() * 0.06, 0.18 + rng() * 0.1, 0.32 + rng() * 0.12);
    }
    bushInst.setColorAt(pb, tint);
    pb++;
  }
  bushInst.count = pb;
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.computeBoundingSphere();
  root.add(bushInst);

  // --- 9. Fuel Container Pickups (Realistic Red Steel Jerry Cans + Smoke Signal Plume) ---
  const redCanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b83222',
      roughness: 0.42,
      metalness: 0.44,
    })
  );
  const steelPadMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4b4c4e', roughness: 0.56, metalness: 0.66 }));
  const capGoldMat = trackMat(new THREE.MeshStandardMaterial({ color: '#d49d30', roughness: 0.36, metalness: 0.65 }));
  const smokeColumnMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#f2eadc',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const ringMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#d97706',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );

  const crateGeo = trackGeo(new THREE.BoxGeometry(1.7, 0.24, 1.35));
  const canGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.96, 0.72));
  const handleGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.16, 0.44));
  const spoutGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 0.24, 6));
  const smokeGeo = trackGeo(new THREE.CylinderGeometry(1.9, 0.35, 58, 10, 1, true));
  const ringGeo = trackGeo(new THREE.RingGeometry(1.85, 2.22, 28));

  const fuelVisuals: FuelVisualNode[] = FUEL_NODES.map((fn) => {
    const y = groundHeightAt(fn.x, fn.z);
    const group = new THREE.Group();
    group.position.set(fn.x, y, fn.z);

    const pad = new THREE.Mesh(crateGeo, steelPadMat);
    pad.position.y = 0.12;
    group.add(pad);

    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.09;
    group.add(ring);

    const canister = new THREE.Group();
    canister.position.y = 0.72;
    const c1 = new THREE.Mesh(canGeo, redCanMat);
    c1.position.set(-0.26, 0, 0);
    c1.castShadow = preset.shadows;
    canister.add(c1);
    const c2 = new THREE.Mesh(canGeo, redCanMat);
    c2.position.set(0.26, 0, 0.08);
    c2.rotation.y = 0.35;
    c2.castShadow = preset.shadows;
    canister.add(c2);
    const h1 = new THREE.Mesh(handleGeo, steelPadMat);
    h1.position.set(-0.26, 0.56, 0);
    canister.add(h1);
    const h2 = new THREE.Mesh(handleGeo, steelPadMat);
    h2.position.set(0.26, 0.56, 0.08);
    h2.rotation.y = 0.35;
    canister.add(h2);
    const s1 = new THREE.Mesh(spoutGeo, capGoldMat);
    s1.position.set(-0.14, 0.62, 0.12);
    canister.add(s1);
    const s2 = new THREE.Mesh(spoutGeo, capGoldMat);
    s2.position.set(0.36, 0.62, 0.18);
    canister.add(s2);
    group.add(canister);

    // Clean marker beacon hidden (no smoke particle plume per user request)
    const beacon = new THREE.Mesh(smokeGeo, smokeColumnMat);
    beacon.visible = false;
    group.add(beacon);

    root.add(group);
    return {
      id: fn.id,
      label: fn.label,
      x: fn.x,
      y,
      z: fn.z,
      collected: false,
      group,
      beacon,
      canister,
      ring,
    };
  });

  // Async upgrade all fuel objective canisters with REAL Poly Haven CC0 metal_jerrycan_1k.gltf
  loadLocalGltf(ASSET_PATHS.propMetalJerrycan).then((gltf) => {
    if (disposed || !gltf) return;
    for (const fv of fuelVisuals) {
      while (fv.canister.children.length > 0) {
        fv.canister.remove(fv.canister.children[0]);
      }
      fv.canister.position.y = 0.24;
      const canA = cloneSkinnedGltf(gltf);
      canA.scale.setScalar(2.15);
      canA.position.set(-0.34, 0, 0);
      canA.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          (o as THREE.Mesh).castShadow = preset.shadows;
          (o as THREE.Mesh).receiveShadow = true;
        }
      });
      const canB = cloneSkinnedGltf(gltf);
      canB.scale.setScalar(2.15);
      canB.position.set(0.36, 0, 0.08);
      canB.rotation.y = 0.42;
      canB.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          (o as THREE.Mesh).castShadow = preset.shadows;
          (o as THREE.Mesh).receiveShadow = true;
        }
      });
      fv.canister.add(canA, canB);
    }
  });

  // Async place REAL Poly Haven CC0 street_lamp_01_1k.gltf along highway / avenues / stations
  loadLocalGltf(ASSET_PATHS.envStreetLamp01).then((gltf) => {
    if (disposed || !gltf) return;
    const lampZList =
      mapDef.id === 'city'
        ? [150, 90, 30, -30, -90, -150]
        : [155, 92, 20, -40, -138];
    const sideOffset = mapDef.id === 'city' ? 9.2 : 8.6;
    for (let i = 0; i < lampZList.length; i++) {
      const lz = lampZList[i];
      const side = i % 2 === 0 ? 1 : -1;
      const lx = highwayCenterX(lz, mapDef.id) + side * sideOffset;
      const ly = groundHeightAt(lx, lz);
      const lamp = cloneSkinnedGltf(gltf);
      lamp.position.set(lx, ly, lz);
      lamp.rotation.y = highwayTangentAngle(lz, mapDef.id) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);
      lamp.scale.setScalar(1.32);
      lamp.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          (o as THREE.Mesh).castShadow = preset.shadows;
        }
      });
      root.add(lamp);
    }
  });

  // --- 10. Hidden Bonus Supply Caches ---
  const supplyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#3c6e4e',
      roughness: 0.62,
      metalness: 0.25,
    })
  );
  const supplyRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#22c55e',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  const supplyVisuals: SupplyVisualNode[] = SUPPLY_CACHES.map((sc) => {
    const y = groundHeightAt(sc.x, sc.z);
    const group = new THREE.Group();
    group.position.set(sc.x, y, sc.z);
    const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.5, 1.8, 24)), supplyRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.09;
    group.add(ring);
    const crate = new THREE.Group();
    crate.position.y = 0.42;
    const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.25, 0.72, 0.9)), supplyMat);
    box.castShadow = preset.shadows;
    crate.add(box);
    group.add(crate);
    root.add(group);
    return {
      id: sc.id,
      label: sc.label,
      x: sc.x,
      y,
      z: sc.z,
      collected: false,
      group,
      crate,
      ring,
    };
  });

  // --- 11. Open-World Rally Racing Checkpoints ---
  const gatePoleGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 6));
  const bannerGeo = trackGeo(new THREE.BoxGeometry(11.6, 0.72, 0.18));

  const checkpointVisuals: CheckpointVisualNode[] = RACE_CHECKPOINTS.map((cp) => {
    const y = groundHeightAt(cp.x, cp.z);
    const gate = new THREE.Group();
    gate.position.set(cp.x, y, cp.z);
    gate.rotation.y = cp.yaw;
    const pLeft = new THREE.Mesh(gatePoleGeo, rustMetalMat);
    pLeft.position.set(-5.8, 3.0, 0);
    gate.add(pLeft);
    const pRight = new THREE.Mesh(gatePoleGeo, rustMetalMat);
    pRight.position.set(5.8, 3.0, 0);
    gate.add(pRight);

    const bannerMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0e7490',
        roughness: 0.72,
        metalness: 0.12,
      })
    );
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 5.7, 0);
    gate.add(banner);
    root.add(gate);

    return {
      id: cp.id,
      index: cp.index,
      x: cp.x,
      z: cp.z,
      reached: false,
      bannerMat,
    };
  });

  return {
    root,
    colliders,
    fuelVisuals,
    supplyVisuals,
    checkpointVisuals,
    update(elapsed) {
      biomeHandle.update(elapsed);
      for (let i = 0; i < fuelVisuals.length; i++) {
        const fv = fuelVisuals[i];
        if (fv.collected) continue;
        fv.canister.rotation.y = elapsed * 0.9 + i * 1.2;
        fv.beacon.rotation.y = elapsed * 0.18 + i;
      }
      for (let i = 0; i < supplyVisuals.length; i++) {
        const sv = supplyVisuals[i];
        if (sv.collected) continue;
        sv.crate.rotation.y = elapsed * 0.65 + i;
      }
    },
    setWeather(weather) {
      biomeHandle.setWeather(weather);
      const isRain = weather === 'rain';
      const isSnow = weather === 'snow';
      const isSand = weather === 'sandstorm';
      const isMuted = weather === 'overcast' || weather === 'fog';

      roadMat.roughness = isRain ? 0.16 : isSnow ? 0.58 : 0.88;
      roadMat.metalness = isRain ? 0.28 : 0.04;
      roadMat.color.set(isRain ? '#9ca6b0' : isSnow ? '#d4dee8' : isSand ? '#c8b08c' : isMuted ? '#d8dde2' : '#ffffff');

      terrainMat.roughness = isRain ? 0.34 : isSnow ? 0.72 : mapDef.id === 'snow' ? 0.84 : 0.94;
      terrainMat.color.set(isRain ? '#b8bec4' : isSnow ? '#dce6f0' : isSand ? '#ccb28c' : isMuted ? '#dde0e2' : '#ffffff');

      concreteMat.roughness = isRain ? 0.28 : 0.88;
      concreteMat.color.set(isRain ? '#9ea4aa' : isSnow ? '#dce2e8' : isSand ? '#c9b08e' : '#ffffff');

      stuccoMat.roughness = isRain ? 0.34 : 0.92;
      stuccoMat.color.set(isRain ? '#a9adb0' : isSnow ? '#e2e6ea' : isSand ? '#ccb089' : '#ffffff');

      rockMat.roughness = isRain ? 0.38 : 0.92;
      rockMat.color.set(isRain ? '#a8afb5' : isSnow ? '#dce2e6' : isSand ? '#c8ac88' : '#ffffff');
    },
    resetPickups() {
      for (const fv of fuelVisuals) {
        fv.collected = false;
        fv.group.visible = true;
      }
      for (const sv of supplyVisuals) {
        sv.collected = false;
        sv.group.visible = true;
      }
      for (const cv of checkpointVisuals) {
        cv.reached = false;
        cv.bannerMat.color.set('#0e7490');
      }
    },
    dispose() {
      disposed = true;
      biomeHandle.dispose?.();
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
