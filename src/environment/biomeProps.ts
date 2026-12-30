import * as THREE from 'three';
import { ASSET_PATHS, loadLocalGltf } from '../assets/assetLoader';
import type { ProceduralTextureSet } from '../assets/proceduralTextures';
import {
  AIRPORT_CENTER,
  groundHeightAt,
  highwayCenterX,
  seededRandom,
  WATER_LEVEL,
} from '../game/terrainMath';
import type { GraphicsPreset, ObstacleCollider, WeatherId, WorldMapDef } from '../game/types';

export interface BiomeUpdateHandle {
  update: (elapsed: number) => void;
  setWeather: (weather: WeatherId) => void;
  dispose?: () => void;
}

// Smooth, multi-part realistic architectural buildings & organic foliage for all 4 maps,
// with dynamic weather reactivity (rain wetness/sheen, snow roof caps, sandstorm dust,
// overcast & fog shading). Zero blocky single-box buildings!

export function buildExtraBiomeArchitecture(
  root: THREE.Group,
  mapDef: WorldMapDef,
  textures: ProceduralTextureSet,
  preset: GraphicsPreset,
  colliders: ObstacleCollider[],
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): BiomeUpdateHandle {
  let disposed = false;

  // Shared weather-reactive PBR materials
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concreteAlbedo,
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  const brickMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.brickFacadeAlbedo,
      normalMap: preset.useNormalMaps ? textures.brickFacadeNormal : undefined,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.86,
      metalness: 0.04,
    })
  );
  const glassCurtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cityGlassAlbedo,
      normalMap: preset.useNormalMaps ? textures.cityGlassNormal : undefined,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: textures.cityGlassRoughness,
      roughness: 0.36,
      metalness: 0.62,
      envMapIntensity: 1.15,
    })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2c333a',
      roughness: 0.48,
      metalness: 0.65,
    })
  );
  const trimStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#a8a298',
      roughness: 0.82,
      metalness: 0.04,
    })
  );
  const awningMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#34495e',
      roughness: 0.76,
      metalness: 0.08,
    })
  );
  const windowGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#263a49',
      roughness: 0.14,
      metalness: 0.35,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.2,
    })
  );
  const windowFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e0dad0',
      roughness: 0.72,
      metalness: 0.08,
    })
  );
  const doorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#4f3524',
      roughness: 0.74,
      metalness: 0.05,
    })
  );
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltAlbedo,
      normalMap: preset.useNormalMaps ? textures.asphaltNormal : undefined,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: preset.useNormalMaps ? textures.asphaltRoughness : undefined,
      roughness: 0.86,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const cottageWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: mapDef.id === 'snow' ? textures.woodPlankAlbedo : textures.cottageWallAlbedo,
      roughness: 0.88,
      metalness: 0.03,
    })
  );
  const roofTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roofTileAlbedo,
      normalMap: preset.useNormalMaps ? textures.roofTileNormal : undefined,
      normalScale: new THREE.Vector2(0.9, 0.9),
      color: mapDef.id === 'snow' ? '#7b8792' : '#ffffff',
      roughness: 0.78,
      metalness: 0.06,
    })
  );
  const snowCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e6ecf2',
      roughness: 0.82,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const snowCapMeshes: THREE.Object3D[] = [];

  const weatheredWalls: Array<{ mat: THREE.MeshStandardMaterial; baseColor: THREE.Color; baseRough: number }> = [
    { mat: concreteMat, baseColor: new THREE.Color('#ffffff'), baseRough: 0.88 },
    { mat: brickMat, baseColor: new THREE.Color('#ffffff'), baseRough: 0.86 },
    { mat: cottageWallMat, baseColor: new THREE.Color('#ffffff'), baseRough: 0.88 },
    { mat: roofTileMat, baseColor: new THREE.Color(mapDef.id === 'snow' ? '#7b8792' : '#ffffff'), baseRough: 0.78 },
    { mat: trimStoneMat, baseColor: new THREE.Color('#a8a298'), baseRough: 0.82 },
    { mat: roadMat, baseColor: new THREE.Color('#ffffff'), baseRough: 0.86 },
    { mat: darkSteelMat, baseColor: new THREE.Color('#2c333a'), baseRough: 0.48 },
    { mat: glassCurtainMat, baseColor: new THREE.Color('#ffffff'), baseRough: 0.36 },
  ];

  // Wet road puddle strips (visible during rain!)
  const puddleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#1e2c36',
      roughness: 0.04,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  const isClearOfFacilities = (x: number, z: number) => {
    if (x < -74) return false;
    if (Math.abs(x - AIRPORT_CENTER.x) < 48 && Math.abs(z - AIRPORT_CENTER.z) < 82) return false;
    if (Math.abs(x - highwayCenterX(z, mapDef.id)) < 13.5) return false;
    for (const lm of mapDef.landmarks) {
      if (Math.hypot(x - lm.x, z - lm.z) < 18) return false;
    }
    return true;
  };

  // --- Helper: Build realistic City Mid-Rise / Skyscraper ---
  const buildCityBuilding = (b: { x: number; z: number; w: number; d: number; h: number }, i: number) => {
    const by = groundHeightAt(b.x, b.z);
    const group = new THREE.Group();
    group.position.set(b.x, by, b.z);

    // 1. Stone sidewalk plinth + ground-floor lobby podium
    const sidewalk = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(b.w + 3.4, 0.24, b.d + 3.4)),
      trimStoneMat
    );
    sidewalk.position.y = 0.12;
    sidewalk.receiveShadow = true;
    group.add(sidewalk);

    const podiumH = 4.1;
    const podium = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(b.w + 0.5, podiumH, b.d + 0.5)),
      concreteMat
    );
    podium.position.y = podiumH * 0.5 + 0.18;
    podium.castShadow = preset.shadows;
    podium.receiveShadow = true;
    group.add(podium);

    // Storefront glass bays & awning canopy
    const storeGlass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(b.w - 1.6, 2.7, b.d + 0.62)),
      windowGlassMat
    );
    storeGlass.position.y = 1.8;
    group.add(storeGlass);

    const awning = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(b.w + 1.4, 0.24, b.d + 2.2)),
      awningMat
    );
    awning.position.y = 3.55;
    awning.castShadow = preset.shadows;
    group.add(awning);

    // 2. Main architectural shaft (glass curtain-wall OR textured brick with pilasters & recessed windows)
    const shaftH = b.h - podiumH;
    const isGlassTower = i % 2 === 0;
    const shaftMat = isGlassTower ? glassCurtainMat : brickMat;
    const shaft = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(b.w, shaftH, b.d)),
      shaftMat
    );
    shaft.position.y = podiumH + shaftH * 0.5;
    shaft.castShadow = preset.shadows;
    shaft.receiveShadow = true;
    group.add(shaft);

    // Architectural corner pilasters & horizontal stone belt courses
    const pilasterGeo = trackGeo(new THREE.BoxGeometry(0.65, shaftH + 0.4, 0.65));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pil = new THREE.Mesh(pilasterGeo, isGlassTower ? darkSteelMat : trimStoneMat);
        pil.position.set(sx * (b.w * 0.5 - 0.12), podiumH + shaftH * 0.5, sz * (b.d * 0.5 - 0.12));
        group.add(pil);
      }
    }

    // Recessed framed windows & small balconies on brick buildings
    const floors = Math.floor(shaftH / 3.5);
    if (!isGlassTower) {
      const colsX = Math.max(2, Math.floor((b.w - 3) / 3.4));
      for (let f = 0; f < floors; f++) {
        const wy = podiumH + 1.8 + f * 3.5;
        // Thin stone ledge band
        const ledge = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(b.w + 0.35, 0.22, b.d + 0.35)),
          trimStoneMat
        );
        ledge.position.y = wy - 1.05;
        group.add(ledge);

        for (let c = 0; c < colsX; c++) {
          const wx = -b.w * 0.5 + 2.2 + (c / Math.max(1, colsX - 1)) * (b.w - 4.4);
          for (const side of [-1, 1]) {
            const win = new THREE.Mesh(
              trackGeo(new THREE.BoxGeometry(1.45, 1.85, 0.14)),
              windowGlassMat
            );
            win.position.set(wx, wy, side * (b.d * 0.5 + 0.04));
            group.add(win);
            const sill = new THREE.Mesh(
              trackGeo(new THREE.BoxGeometry(1.68, 0.14, 0.26)),
              windowFrameMat
            );
            sill.position.set(wx, wy - 0.96, side * (b.d * 0.5 + 0.1));
            group.add(sill);
            // Alternate Juliette balcony rails
            if (f % 2 === 1 && c === Math.floor(colsX / 2)) {
              const balc = new THREE.Mesh(
                trackGeo(new THREE.BoxGeometry(2.1, 0.16, 0.9)),
                trimStoneMat
              );
              balc.position.set(wx, wy - 0.95, side * (b.d * 0.5 + 0.45));
              group.add(balc);
              const rail = new THREE.Mesh(
                trackGeo(new THREE.BoxGeometry(2.1, 0.72, 0.08)),
                darkSteelMat
              );
              rail.position.set(wx, wy - 0.55, side * (b.d * 0.5 + 0.85));
              group.add(rail);
            }
          }
        }
      }
    }

    // 3. Cornice parapet wall, rooftop penthouse mechanical box, HVAC unit & antenna mast
    const topY = b.h + 0.2;
    const cornice = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(b.w + 0.85, 0.65, b.d + 0.85)),
      trimStoneMat
    );
    cornice.position.y = topY;
    cornice.castShadow = preset.shadows;
    group.add(cornice);

    const hvac = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.2, 1.45, 2.4)),
      darkSteelMat
    );
    hvac.position.set(-b.w * 0.18, topY + 1.0, b.d * 0.12);
    hvac.castShadow = preset.shadows;
    group.add(hvac);

    const stairBulkhead = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.0, 2.6, 3.8)),
      concreteMat
    );
    stairBulkhead.position.set(b.w * 0.22, topY + 1.5, -b.d * 0.18);
    stairBulkhead.castShadow = preset.shadows;
    group.add(stairBulkhead);

    if (b.h >= 16) {
      const mast = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 5.2, 8)),
        darkSteelMat
      );
      mast.position.set(b.w * 0.22, topY + 5.2, -b.d * 0.18);
      group.add(mast);
    }

    // Snow accumulation cap on flat roof & awning (hidden unless snow weather!)
    const roofSnow = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(b.w + 0.5, 0.3, b.d + 0.5)),
      snowCapMat
    );
    roofSnow.position.y = topY + 0.42;
    roofSnow.visible = false;
    group.add(roofSnow);
    snowCapMeshes.push(roofSnow);

    const awningSnow = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(b.w + 1.3, 0.16, b.d + 2.1)),
      snowCapMat
    );
    awningSnow.position.y = 3.74;
    awningSnow.visible = false;
    group.add(awningSnow);
    snowCapMeshes.push(awningSnow);

    root.add(group);
    colliders.push({
      id: `cty-b-${i}`,
      x: b.x,
      z: b.z,
      radius: Math.max(b.w, b.d) * 0.48,
      height: b.h,
      kind: 'building',
    });
  };

  // --- Helper: Build realistic pitched-roof Village Cottage / Alpine Cabin ---
  const buildGabledHouse = (x: number, z: number, yaw: number, idx: number) => {
    const sy = groundHeightAt(x, z);
    const house = new THREE.Group();
    house.position.set(x, sy, z);
    house.rotation.y = yaw;

    const w = 8.4;
    const d = 6.6;
    const h = 3.6;

    // 1. Stone foundation plinth + front porch steps
    const foundation = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w + 0.5, 0.55, d + 0.5)),
      trimStoneMat
    );
    foundation.position.y = 0.27;
    foundation.receiveShadow = true;
    house.add(foundation);

    const porch = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.4, 0.36, 1.9)),
      trimStoneMat
    );
    porch.position.set(0, 0.18, d * 0.5 + 0.95);
    house.add(porch);

    // 2. Main walls
    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, h, d)),
      cottageWallMat
    );
    body.position.y = 0.5 + h * 0.5;
    body.castShadow = preset.shadows;
    body.receiveShadow = true;
    house.add(body);

    // Corner timber trims
    const cTrimGeo = trackGeo(new THREE.BoxGeometry(0.26, h + 0.1, 0.26));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const ct = new THREE.Mesh(cTrimGeo, doorMat);
        ct.position.set(sx * (w * 0.5 + 0.02), 0.5 + h * 0.5, sz * (d * 0.5 + 0.02));
        house.add(ct);
      }
    }

    // 3. True Gabled Roof using ExtrudeGeometry (NOT a pyramid ConeGeometry!)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-d * 0.5 - 0.65, 0);
    gableShape.lineTo(0, 2.55);
    gableShape.lineTo(d * 0.5 + 0.65, 0);
    gableShape.lineTo(d * 0.5 + 0.45, -0.2);
    gableShape.lineTo(0, 2.2);
    gableShape.lineTo(-d * 0.5 - 0.45, -0.2);
    gableShape.closePath();

    const roofGeo = trackGeo(
      new THREE.ExtrudeGeometry(gableShape, {
        depth: w + 1.1,
        bevelEnabled: true,
        bevelSize: 0.06,
        bevelThickness: 0.06,
        bevelSegments: 2,
      })
    );
    roofGeo.rotateY(Math.PI / 2);
    roofGeo.translate(-(w + 1.1) * 0.5, 0.5 + h, 0);
    const roof = new THREE.Mesh(roofGeo, roofTileMat);
    roof.castShadow = preset.shadows;
    roof.receiveShadow = true;
    house.add(roof);

    // Solid gable end triangles
    const endShape = new THREE.Shape();
    endShape.moveTo(-d * 0.5, 0);
    endShape.lineTo(0, 2.35);
    endShape.lineTo(d * 0.5, 0);
    endShape.closePath();
    const endGeo = trackGeo(new THREE.ExtrudeGeometry(endShape, { depth: w, bevelEnabled: false }));
    endGeo.rotateY(Math.PI / 2);
    endGeo.translate(-w * 0.5, 0.5 + h - 0.05, 0);
    house.add(new THREE.Mesh(endGeo, cottageWallMat));

    // Brick chimney
    const chimney = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.85, 2.2, 0.85)),
      brickMat
    );
    chimney.position.set(w * 0.28, 0.5 + h + 1.85, -d * 0.22);
    chimney.castShadow = preset.shadows;
    house.add(chimney);

    // Porch canopy + posts + front door + framed windows
    const door = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.15, 2.15, 0.14)),
      doorMat
    );
    door.position.set(0, 1.56, d * 0.5 + 0.06);
    house.add(door);

    const doorFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.36, 2.3, 0.09)),
      windowFrameMat
    );
    doorFrame.position.set(0, 1.6, d * 0.5 + 0.03);
    house.add(doorFrame);

    const porchRoof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.4, 0.18, 1.95)),
      roofTileMat
    );
    porchRoof.position.set(0, 2.95, d * 0.5 + 0.95);
    porchRoof.rotation.x = 0.12;
    porchRoof.castShadow = preset.shadows;
    house.add(porchRoof);

    const postGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 2.65, 8));
    for (const px of [-1.4, 1.4]) {
      const post = new THREE.Mesh(postGeo, windowFrameMat);
      post.position.set(px, 1.65, d * 0.5 + 1.72);
      house.add(post);
    }

    const addWindow = (wx: number, wy: number, wz: number, rotY: number) => {
      const wg = new THREE.Group();
      const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.35, 1.35, 0.12)), windowFrameMat);
      const glass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 1.1, 0.16)), windowGlassMat);
      const mullH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.07, 0.19)), windowFrameMat);
      const mullV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 1.15, 0.19)), windowFrameMat);
      const sill = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 0.14, 0.28)), trimStoneMat);
      sill.position.y = -0.68;
      wg.add(frame, glass, mullH, mullV, sill);
      wg.position.set(wx, wy, wz);
      wg.rotation.y = rotY;
      house.add(wg);
    };

    addWindow(-2.6, 2.25, d * 0.5 + 0.04, 0);
    addWindow(2.6, 2.25, d * 0.5 + 0.04, 0);
    addWindow(-2.4, 2.25, -d * 0.5 - 0.04, Math.PI);
    addWindow(2.4, 2.25, -d * 0.5 - 0.04, Math.PI);
    addWindow(w * 0.5 + 0.04, 2.25, 0, Math.PI / 2);
    addWindow(-w * 0.5 - 0.04, 2.25, 0, -Math.PI / 2);

    // Snow blanket caps for snow weather (or always on Snow map)
    const roofSnowShape = new THREE.Shape();
    roofSnowShape.moveTo(-d * 0.5 - 0.65, 0.16);
    roofSnowShape.lineTo(0, 2.75);
    roofSnowShape.lineTo(d * 0.5 + 0.65, 0.16);
    roofSnowShape.lineTo(d * 0.5 + 0.55, 0.02);
    roofSnowShape.lineTo(0, 2.52);
    roofSnowShape.lineTo(-d * 0.5 - 0.55, 0.02);
    roofSnowShape.closePath();
    const snowRoofGeo = trackGeo(
      new THREE.ExtrudeGeometry(roofSnowShape, { depth: w + 1.16, bevelEnabled: false })
    );
    snowRoofGeo.rotateY(Math.PI / 2);
    snowRoofGeo.translate(-(w + 1.16) * 0.5, 0.5 + h, 0);
    const snowRoof = new THREE.Mesh(snowRoofGeo, snowCapMat);
    snowRoof.visible = mapDef.id === 'snow';
    house.add(snowRoof);
    snowCapMeshes.push(snowRoof);

    root.add(house);
    colliders.push({
      id: `vil-h-${idx}`,
      x,
      z,
      radius: 4.9,
      height: 6.2,
      kind: 'building',
    });
  };

  // --- CITY Streets, Puddles & Multi-part Buildings ---
  if (mapDef.id === 'city') {
    const buildStreet = (x0: number, z0: number, x1: number, z1: number, width: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const geo = trackGeo(new THREE.PlaneGeometry(width, len, 1, 8));
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, roadMat);
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      m.position.set(mx, groundHeightAt(mx, mz) + 0.08, mz);
      m.rotation.y = Math.atan2(x1 - x0, z1 - z0);
      m.receiveShadow = true;
      root.add(m);

      // Glossy rain puddle strip
      const pGeo = trackGeo(new THREE.PlaneGeometry(width * 0.58, len * 0.84));
      pGeo.rotateX(-Math.PI / 2);
      const pm = new THREE.Mesh(pGeo, puddleMat);
      pm.position.set(mx, groundHeightAt(mx, mz) + 0.1, mz);
      pm.rotation.y = m.rotation.y;
      root.add(pm);
    };
    for (const rz of [-125, -20, 95]) buildStreet(-88, rz, 145, rz, 11.4);
    for (const rx of [-72, 72]) buildStreet(rx, -180, rx, 180, 10.6);

    const blocks = [
      { x: -36, z: 36, w: 18, d: 16, h: 16 },
      { x: 36, z: 36, w: 18, d: 15, h: 12 },
      { x: -36, z: -56, w: 16, d: 16, h: 21 },
      { x: 38, z: -56, w: 18, d: 18, h: 18 },
      { x: -36, z: -156, w: 20, d: 16, h: 14 },
      { x: 38, z: -156, w: 18, d: 16, h: 17 },
      { x: 36, z: 148, w: 18, d: 15, h: 11 },
      { x: -36, z: 148, w: 18, d: 15, h: 13 },
    ];
    blocks.forEach((b, i) => buildCityBuilding(b, i));
  }

  // --- VILLAGE & SNOW: Multi-part Gabled Cottages / Alpine Cabins ---
  if (mapDef.id === 'village' || mapDef.id === 'snow') {
    const spots = [
      { x: 26, z: 76, yaw: 0.15 },
      { x: 42, z: 68, yaw: -0.35 },
      { x: 28, z: 54, yaw: 0.08 },
      { x: -30, z: -20, yaw: Math.PI * 0.45 },
      { x: 46, z: -24, yaw: -0.2 },
      { x: -24, z: -98, yaw: 0.3 },
    ];
    spots.forEach((s, i) => {
      if (!isClearOfFacilities(s.x, s.z)) return;
      buildGabledHouse(s.x, s.z, s.yaw, i);
    });
  }

  // --- Realistic Multi-Tier Organic Trees (smooth rounded clusters or 3-tier conifers, NOT single cones!) ---
  const rng = seededRandom(mapDef.id === 'snow' ? 7711 : 4421);
  const treeCount = mapDef.id === 'desert' ? 14 : mapDef.id === 'city' ? 28 : 76;
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#473628', roughness: 0.94 }));
  const leafColor = mapDef.id === 'snow' ? '#2c423c' : mapDef.id === 'desert' ? '#4f5a38' : '#35522c';
  const leafMat = trackMat(new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.88 }));

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.28, 3.8, 10));
  const usePine = mapDef.id === 'snow';
  const tier1Geo = usePine
    ? trackGeo(new THREE.ConeGeometry(2.35, 3.4, 12))
    : trackGeo(new THREE.SphereGeometry(1.75, 12, 10));
  const tier2Geo = usePine
    ? trackGeo(new THREE.ConeGeometry(1.8, 3.0, 12))
    : trackGeo(new THREE.SphereGeometry(1.38, 12, 10));
  const tier3Geo = usePine
    ? trackGeo(new THREE.ConeGeometry(1.18, 2.5, 10))
    : trackGeo(new THREE.SphereGeometry(1.05, 10, 8));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const tier1 = new THREE.InstancedMesh(tier1Geo, leafMat, treeCount);
  const tier2 = new THREE.InstancedMesh(tier2Geo, leafMat, treeCount);
  const tier3 = new THREE.InstancedMesh(tier3Geo, leafMat, treeCount);
  const treeSnowGeo = usePine
    ? trackGeo(new THREE.ConeGeometry(1.22, 1.4, 10))
    : trackGeo(new THREE.SphereGeometry(1.02, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45));
  const treeSnow = new THREE.InstancedMesh(treeSnowGeo, snowCapMat, treeCount);
  treeSnow.visible = mapDef.id === 'snow';
  snowCapMeshes.push(treeSnow);

  trunks.castShadow = preset.shadows;
  tier1.castShadow = preset.shadows;
  tier2.castShadow = preset.shadows;
  tier1.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;

  for (let i = 0; i < treeCount * 6 && placed < treeCount; i++) {
    const tx = -70 + rng() * 310;
    const tz = -220 + rng() * 440;
    if (!isClearOfFacilities(tx, tz)) continue;
    const ty = groundHeightAt(tx, tz);
    if (ty < WATER_LEVEL + 0.6) continue;
    const sc = 0.85 + rng() * 0.48; // Real-life height ~7–10.5m
    const rot = rng() * Math.PI * 2;

    dummy.position.set(tx, ty + 1.85 * sc, tz);
    dummy.rotation.set((rng() - 0.5) * 0.04, rot, (rng() - 0.5) * 0.04);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    if (usePine) {
      dummy.position.set(tx, ty + 3.8 * sc, tz);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      tier1.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx, ty + 5.7 * sc, tz);
      dummy.updateMatrix();
      tier2.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx, ty + 7.4 * sc, tz);
      dummy.updateMatrix();
      tier3.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx, ty + 8.05 * sc, tz);
      dummy.updateMatrix();
      treeSnow.setMatrixAt(placed, dummy.matrix);
    } else {
      dummy.position.set(tx + Math.cos(rot) * 0.45 * sc, ty + 4.4 * sc, tz + Math.sin(rot) * 0.45 * sc);
      dummy.scale.set(sc * 1.15, sc * 0.85, sc * 1.05);
      dummy.updateMatrix();
      tier1.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx - Math.cos(rot) * 0.65 * sc, ty + 4.9 * sc, tz - Math.sin(rot) * 0.45 * sc);
      dummy.scale.set(sc, sc * 0.9, sc);
      dummy.updateMatrix();
      tier2.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx, ty + 5.95 * sc, tz);
      dummy.scale.set(sc * 1.1, sc * 0.82, sc * 1.1);
      dummy.updateMatrix();
      tier3.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx, ty + 6.08 * sc, tz);
      dummy.scale.set(sc * 1.16, sc * 0.72, sc * 1.16);
      dummy.updateMatrix();
      treeSnow.setMatrixAt(placed, dummy.matrix);
    }

    const vShade = 0.82 + rng() * 0.34;
    tint.setRGB(vShade, vShade * (0.95 + rng() * 0.08), vShade * 0.9);
    tier1.setColorAt(placed, tint);
    tier2.setColorAt(placed, tint);
    tier3.setColorAt(placed, tint);
    placed++;
  }
  [trunks, tier1, tier2, tier3, treeSnow].forEach((inst) => {
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  });

  // Real Poly Haven CC0 rock_07 boulders scattered lightly near coastlines & hills
  loadLocalGltf(ASSET_PATHS.envRock07).then((gltf) => {
    if (disposed || !gltf) return;
    const base = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(base);
    const size = new THREE.Vector3();
    box.getSize(size);
    const norm = size.y > 0.01 ? 1.4 / size.y : 1.0;
    const maxRocks = preset.shadows ? 12 : 6;
    for (let r = 0; r < maxRocks; r++) {
      const rx = -68 + rng() * 260;
      const rz = -190 + rng() * 380;
      if (!isClearOfFacilities(rx, rz)) continue;
      const ry = groundHeightAt(rx, rz);
      if (ry < WATER_LEVEL + 0.3) continue;
      const inst = base.clone(true);
      inst.scale.setScalar(norm * (0.8 + rng() * 0.9));
      inst.position.set(rx, ry, rz);
      inst.rotation.y = rng() * Math.PI * 2;
      root.add(inst);
    }
  });

  // Dynamic Weather Response for ALL buildings, roofs, windows, roads & trees!
  const _tmpCol = new THREE.Color();
  const applyWeather = (weather: WeatherId) => {
    const isRain = weather === 'rain';
    const isSnow = weather === 'snow' || mapDef.id === 'snow';
    const isSand = weather === 'sandstorm';
    const isOvercast = weather === 'overcast' || weather === 'fog';

    // Show/hide snow caps on building roofs, awnings & tree canopies
    for (const m of snowCapMeshes) {
      m.visible = isSnow;
    }

    // Wet rain puddle sheen on roads
    puddleMat.opacity = isRain ? 0.56 : 0.0;

    // Tint & roughness response across all building/road materials
    for (const entry of weatheredWalls) {
      _tmpCol.copy(entry.baseColor);
      let rough = entry.baseRough;
      let metal = entry.mat === glassCurtainMat ? 0.62 : entry.mat === darkSteelMat ? 0.65 : 0.04;

      if (isRain) {
        // Dark wet masonry/asphalt with glossy rainwater reflection!
        _tmpCol.multiplyScalar(0.72);
        rough = Math.max(0.14, entry.baseRough * 0.32);
        metal = Math.min(0.85, metal + 0.16);
      } else if (weather === 'snow') {
        // Crisp frosted winter tint
        _tmpCol.lerp(new THREE.Color('#dde5ec'), 0.24);
        rough = Math.max(0.45, entry.baseRough * 0.88);
      } else if (isSand) {
        // Dusty warm sandstorm weathering
        _tmpCol.lerp(new THREE.Color('#c2a178'), 0.3);
        rough = Math.min(0.98, entry.baseRough + 0.08);
      } else if (isOvercast) {
        // Soft neutral damp overcast shading
        _tmpCol.multiplyScalar(0.9);
      }

      entry.mat.color.copy(_tmpCol);
      entry.mat.roughness = rough;
      entry.mat.metalness = metal;
    }

    // Update glass curtain sheen in rain vs sun
    windowGlassMat.roughness = isRain ? 0.05 : 0.14;
    leafMat.roughness = isRain ? 0.38 : 0.88;
    leafMat.color
      .set(leafColor)
      .multiplyScalar(isRain ? 0.78 : isOvercast ? 0.88 : 1.0);
    if (weather === 'snow') {
      leafMat.color.lerp(new THREE.Color('#cfdbe0'), 0.35);
    } else if (isSand) {
      leafMat.color.lerp(new THREE.Color('#9c8664'), 0.26);
    }
  };

  applyWeather(mapDef.atmosphere.defaultWeather);

  return {
    update() {},
    setWeather: applyWeather,
    dispose() {
      disposed = true;
    },
  };
}
