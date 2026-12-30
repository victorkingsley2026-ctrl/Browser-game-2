import * as THREE from 'three';
import {
  CAR_BRANDS,
  WEAPON_CATALOG,
} from './catalog';
import {
  AIRPORT_CENTER,
  drivableSurfaceHeightAt,
  groundHeightAt,
  highwayCenterX,
  highwayTangentAngle,
  SEAPORT_CENTER,
  WATER_LEVEL,
} from './terrainMath';
import type {
  ActiveVehicleKind,
  MapVehicleMarker,
  ObstacleCollider,
  ScopeId,
  VehicleId,
  WeaponId,
  WorldMapDef,
  WorldPickupHud,
} from './types';
import { createAircraftModel, createBoatModel, createBrandCarModel, type ArticulatedCarRig } from '../vehicles/multiVehicleModels';
import { createCharacterModel, type CharacterRig } from '../vehicles/characterModel';
import { createWeaponMesh } from '../vehicles/weaponModels';
import {
  createGerstnerOceanMaterial,
  createPlayerHouse,
  sampleOceanHeight,
  sampleOceanSlope,
  type PlayerHouseRig,
} from './oceanAndHouse';

// Manages all live open-world interactive systems across every map:
//  - Animated coastal water & shoreline
//  - Working Airport (runway, tower, hangar, parked enterable Plane & Fighter Jet, auto patrol plane)
//  - Working Seaport (piers, crates, docked enterable Speedboat & Patrol Ship, auto patrol ship)
//  - Working Garage bay & Weapon Store building
//  - Ground / building pickups (real weapons, scopes, armor, grenades, knife, medkit, ammo)
//  - Bot-driven multi-brand Traffic Cars & Taxis that turn on roads and eject AI drivers when hit/shot!

export interface EnterableVehicle {
  id: string;
  label: string;
  kind: ActiveVehicleKind;
  brandId: VehicleId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  verticalSpeed: number;
  isTraffic: boolean;
  isTaxi: boolean;
  hasBotDriver: boolean;
  botHostile: boolean;
  dir: 1 | -1;
  laneOffset: number;
  roadZ: number;
  ejectedDriver?: CharacterRig;
  ejectedPos?: { x: number; z: number; yaw: number; hp: number; alive: boolean; flee: boolean; fireCd: number };
  obj: THREE.Object3D;
  prop?: THREE.Object3D;
  carRig?: ArticulatedCarRig;
  dispose: () => void;
}

export interface WorldPickup {
  id: string;
  label: string;
  kind: 'weapon' | 'scope' | 'ammo' | 'armor' | 'grenade' | 'knife' | 'medkit';
  weaponId?: WeaponId;
  scopeId?: ScopeId;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  respawnTimer: number;
  mesh: THREE.Object3D;
}

export interface WorldEntitiesSystem {
  root: THREE.Group;
  vehicles: EnterableVehicle[];
  pickups: WorldPickup[];
  garagePos: { x: number; z: number };
  storePos: { x: number; z: number };
  housePos: { x: number; z: number };
  playerHouse: PlayerHouseRig;
  waterMesh: THREE.Mesh;
  oceanMaterial: THREE.ShaderMaterial;
  update: (
    elapsed: number,
    dt: number,
    playerX: number,
    playerZ: number,
    hiddenVehicleId: string | null,
    onBotShootPlayer?: (dmg: number, fromName: string) => void
  ) => void;
  findNearestEnterable: (x: number, z: number, radius: number, excludeId: string | null) => EnterableVehicle | null;
  findNearestPickup: (x: number, z: number, radius: number) => WorldPickup | null;
  triggerVehicleHitOrShot: (veh: EnterableVehicle, shotDamage: number, attackerX: number, attackerZ: number) => string | null;
  damageEjectedDriverAtRay: (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    dmg: number
  ) => { name: string; defeated: boolean } | null;
  toVehicleMarkers: () => MapVehicleMarker[];
  dispose: () => void;
}

function makeSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = fg;
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWorldEntities(
  mapDef: WorldMapDef,
  colliders: ObstacleCollider[],
  extraTextures?: { waterNormal?: THREE.Texture; tireTread?: THREE.Texture; tireNormal?: THREE.Texture }
): WorldEntitiesSystem {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };

  const concreteMat = tm(new THREE.MeshStandardMaterial({ color: '#7d807d', roughness: 0.9, metalness: 0.04 }));
  const tarmacMat = tm(new THREE.MeshStandardMaterial({ color: '#33363a', roughness: 0.88, metalness: 0.06 }));
  const paintWhiteMat = tm(new THREE.MeshStandardMaterial({ color: '#e2e4e6', roughness: 0.8 }));
  const woodMat = tm(new THREE.MeshStandardMaterial({ color: '#6b533b', roughness: 0.92 }));
  const steelMat = tm(new THREE.MeshStandardMaterial({ color: '#3d444d', roughness: 0.48, metalness: 0.68 }));
  const glassMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: '#1e3545',
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.84,
    })
  );

  // 1. Animated Coastal Ocean with real vertex-displaced Gerstner Waves + Fresnel sky reflection
  const waterGeo = tg(new THREE.PlaneGeometry(980, 1400, 56, 72));
  waterGeo.rotateX(-Math.PI / 2);
  const oceanMaterial = createGerstnerOceanMaterial(
    mapDef.atmosphere.oceanColor,
    new THREE.Vector3(-0.62, 0.48, -0.62)
  );
  mats.push(oceanMaterial);
  const waterMesh = new THREE.Mesh(waterGeo, oceanMaterial);
  waterMesh.position.set(-578, WATER_LEVEL, 0);
  waterMesh.receiveShadow = true;
  root.add(waterMesh);

  // 2. Working AIRPORT (eastern plateau centered at 155, -40)
  const apY = groundHeightAt(AIRPORT_CENTER.x, AIRPORT_CENTER.z);
  const runway = new THREE.Mesh(tg(new THREE.PlaneGeometry(24, 130)), tarmacMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(AIRPORT_CENTER.x, apY + 0.09, AIRPORT_CENTER.z);
  runway.receiveShadow = true;
  root.add(runway);
  for (let iz = -56; iz <= 56; iz += 12) {
    const dash = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.9, 6.2)), paintWhiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(AIRPORT_CENTER.x, apY + 0.11, AIRPORT_CENTER.z + iz);
    root.add(dash);
  }
  // Control Tower
  const tower = new THREE.Group();
  const twShaft = new THREE.Mesh(tg(new THREE.BoxGeometry(5.5, 13, 5.5)), concreteMat);
  twShaft.position.y = 6.5;
  twShaft.castShadow = true;
  const twDeck = new THREE.Mesh(tg(new THREE.BoxGeometry(8.5, 3.2, 8.5)), glassMat);
  twDeck.position.y = 14.5;
  const twRoof = new THREE.Mesh(tg(new THREE.BoxGeometry(9.2, 0.7, 9.2)), steelMat);
  twRoof.position.y = 16.4;
  tower.add(twShaft, twDeck, twRoof);
  tower.position.set(AIRPORT_CENTER.x + 28, apY, AIRPORT_CENTER.z - 22);
  root.add(tower);
  colliders.push({ id: 'ap-tower', x: AIRPORT_CENTER.x + 28, z: AIRPORT_CENTER.z - 22, radius: 4.5, height: 17, kind: 'building' });

  // Airport Sign + Open Hangar
  const hangar = new THREE.Mesh(tg(new THREE.BoxGeometry(18, 7.5, 16)), steelMat);
  hangar.position.set(AIRPORT_CENTER.x + 28, apY + 3.75, AIRPORT_CENTER.z + 24);
  hangar.castShadow = true;
  root.add(hangar);
  colliders.push({ id: 'ap-hangar', x: AIRPORT_CENTER.x + 28, z: AIRPORT_CENTER.z + 24, radius: 9.0, height: 7.5, kind: 'building' });

  const apSignTex = makeSignTexture('AIRPORT', '#1c242b', '#f8fafc');
  texs.push(apSignTex);
  const apSign = new THREE.Mesh(tg(new THREE.PlaneGeometry(8, 2)), tm(new THREE.MeshBasicMaterial({ map: apSignTex, side: THREE.DoubleSide })));
  apSign.position.set(AIRPORT_CENTER.x + 19, apY + 8.6, AIRPORT_CENTER.z + 24);
  apSign.rotation.y = -Math.PI / 2;
  root.add(apSign);

  // 3. Working SEAPORT (wooden/concrete dock piers with pilings, bollards & cargo crates)
  const spZ = SEAPORT_CENTER.z;
  const dockMain = new THREE.Mesh(tg(new THREE.BoxGeometry(58, 1.3, 12)), concreteMat);
  dockMain.position.set(-106, WATER_LEVEL + 0.65, spZ);
  dockMain.receiveShadow = true;
  root.add(dockMain);
  const pierSide = new THREE.Mesh(tg(new THREE.BoxGeometry(10, 1.0, 44)), woodMat);
  pierSide.position.set(-128, WATER_LEVEL + 0.6, spZ + 22);
  pierSide.receiveShadow = true;
  root.add(pierSide);

  // Structural pilings extending down into seabed + mooring bollards + wooden cargo crates
  const pilingGeo = tg(new THREE.CylinderGeometry(0.32, 0.36, 4.8, 10));
  const bollardGeo = tg(new THREE.CylinderGeometry(0.18, 0.24, 0.62, 10));
  const dockCrateGeo = tg(new THREE.BoxGeometry(1.5, 1.25, 1.4));
  for (const px of [-96, -110, -124, -132]) {
    for (const pz of [-5.2, 5.2]) {
      const pile = new THREE.Mesh(pilingGeo, woodMat);
      pile.position.set(px, WATER_LEVEL - 1.2, spZ + pz);
      root.add(pile);
      if (px < -100) {
        const bol = new THREE.Mesh(bollardGeo, steelMat);
        bol.position.set(px, WATER_LEVEL + 1.55, spZ + pz);
        root.add(bol);
      }
    }
  }
  for (const [cx, cz] of [[-126, 30], [-128.5, 32], [-102, -3.5]]) {
    const cr = new THREE.Mesh(dockCrateGeo, woodMat);
    cr.position.set(cx, WATER_LEVEL + 1.72, spZ + cz);
    cr.castShadow = true;
    root.add(cr);
  }

  const spSignTex = makeSignTexture('SEAPORT', '#143242', '#e0f2fe');
  texs.push(spSignTex);
  const spSign = new THREE.Mesh(tg(new THREE.PlaneGeometry(7.2, 1.8)), tm(new THREE.MeshBasicMaterial({ map: spSignTex, side: THREE.DoubleSide })));
  spSign.position.set(-86, WATER_LEVEL + 4.4, spZ);
  spSign.rotation.y = Math.PI / 2;
  root.add(spSign);
  const spPole = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 8)), steelMat);
  spPole.position.set(-86, WATER_LEVEL + 2.1, spZ);
  root.add(spPole);

  // 4. Working GARAGE & WEAPON STORE locations from mapDef
  const garLm = mapDef.landmarks.find((l) => l.kind === 'garage') ?? { x: 28, z: 92 };
  const storeLm = mapDef.landmarks.find((l) => l.kind === 'store') ?? { x: -28, z: 92 };
  const garagePos = { x: garLm.x, z: garLm.z };
  const storePos = { x: storeLm.x, z: storeLm.z };

  const buildFacility = (x: number, z: number, label: string, accent: string) => {
    const gy = groundHeightAt(x, z);
    const pad = new THREE.Mesh(tg(new THREE.PlaneGeometry(16.4, 14.4)), tarmacMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x, gy + 0.08, z);
    pad.receiveShadow = true;
    root.add(pad);
    const curb = new THREE.Mesh(tg(new THREE.BoxGeometry(16.6, 0.18, 0.35)), concreteMat);
    curb.position.set(x, gy + 0.09, z - 7.1);
    root.add(curb);
    const back = new THREE.Mesh(tg(new THREE.BoxGeometry(12.2, 4.2, 0.55)), concreteMat);
    back.position.set(x, gy + 2.1, z - 5.5);
    back.castShadow = true;
    back.receiveShadow = true;
    root.add(back);
    // Support steel corner pillars & side bays
    const pilGeo = tg(new THREE.CylinderGeometry(0.18, 0.22, 4.25, 10));
    for (const sx of [-5.8, 5.8]) {
      for (const sz of [-5.2, 2.8]) {
        const pil = new THREE.Mesh(pilGeo, steelMat);
        pil.position.set(x + sx, gy + 2.12, z + sz);
        pil.castShadow = true;
        root.add(pil);
      }
    }
    const roof = new THREE.Mesh(tg(new THREE.BoxGeometry(13.4, 0.45, 9.8)), steelMat);
    roof.position.set(x, gy + 4.35, z - 1.2);
    roof.castShadow = true;
    root.add(roof);
    const fascia = new THREE.Mesh(tg(new THREE.BoxGeometry(13.6, 0.32, 10.0)), tm(new THREE.MeshStandardMaterial({ color: accent, roughness: 0.52, metalness: 0.28 })));
    fascia.position.set(x, gy + 4.65, z - 1.2);
    root.add(fascia);
    const stex = makeSignTexture(label, accent, '#ffffff');
    texs.push(stex);
    const sign = new THREE.Mesh(tg(new THREE.PlaneGeometry(7.2, 1.7)), tm(new THREE.MeshBasicMaterial({ map: stex, side: THREE.DoubleSide })));
    sign.position.set(x, gy + 5.25, z + 3.4);
    root.add(sign);
    colliders.push({ id: `fac-${label}`, x, z: z - 5.5, radius: 4.8, height: 4.5, kind: 'building' });
  };
  buildFacility(garagePos.x, garagePos.z, 'GARAGE', '#1f3a2e');
  buildFacility(storePos.x, storePos.z, 'WEAPON STORE', '#4a2323');

  // Enterable Player House near spawn
  const houseLm = mapDef.landmarks.find((l) => l.kind === 'house') ?? {
    x: mapDef.startPos.x - 16,
    z: mapDef.startPos.z + 2,
  };
  const housePos = { x: houseLm.x, z: houseLm.z };
  const playerHouse = createPlayerHouse(housePos.x, housePos.z, colliders, makeSignTexture);
  root.add(playerHouse.root);

  // 5. Enterable Vehicles: Parked Plane, Parked Fighter Jet, Docked Boat, Docked Ship, Auto Patrol Plane & Ship, Traffic Cars & Taxis!
  const vehicles: EnterableVehicle[] = [];

  // Parked Aeroplane on Airport runway
  const parkedPlane = createAircraftModel(false);
  parkedPlane.root.position.set(AIRPORT_CENTER.x, apY + 0.08, AIRPORT_CENTER.z + 24);
  parkedPlane.root.rotation.y = Math.PI;
  root.add(parkedPlane.root);
  vehicles.push({
    id: 'veh-plane-1',
    label: 'Cessna Aeroplane',
    kind: 'plane',
    brandId: 'valkyrie_gt',
    x: AIRPORT_CENTER.x,
    y: apY + 0.08,
    z: AIRPORT_CENTER.z + 24,
    yaw: Math.PI,
    pitch: 0,
    roll: 0,
    speed: 0,
    verticalSpeed: 0,
    isTraffic: false,
    isTaxi: false,
    hasBotDriver: false,
    botHostile: false,
    dir: 1,
    laneOffset: 0,
    roadZ: 0,
    obj: parkedPlane.root,
    prop: parkedPlane.prop,
    dispose: () => parkedPlane.dispose(),
  });

  // Parked Fighter Jet on Airport runway
  const parkedJet = createAircraftModel(true);
  parkedJet.root.position.set(AIRPORT_CENTER.x - 16, apY + 0.08, AIRPORT_CENTER.z - 22);
  parkedJet.root.rotation.y = Math.PI;
  root.add(parkedJet.root);
  vehicles.push({
    id: 'veh-jet-1',
    label: 'Viper Fighter Jet',
    kind: 'jet',
    brandId: 'apex_v8',
    x: AIRPORT_CENTER.x - 16,
    y: apY + 0.08,
    z: AIRPORT_CENTER.z - 22,
    yaw: Math.PI,
    pitch: 0,
    roll: 0,
    speed: 0,
    verticalSpeed: 0,
    isTraffic: false,
    isTaxi: false,
    hasBotDriver: false,
    botHostile: false,
    dir: 1,
    laneOffset: 0,
    roadZ: 0,
    obj: parkedJet.root,
    prop: parkedJet.prop,
    dispose: () => parkedJet.dispose(),
  });

  // Auto-patrolling aeroplane circling overhead for living Airport ambiance
  const autoPlane = createAircraftModel(false);
  root.add(autoPlane.root);
  const autoShip = createBoatModel(true);
  root.add(autoShip.root);

  // Docked Enterable Speedboat seated cleanly IN water at WATER_LEVEL (keel draft sits below y=0!)
  const dockedBoat = createBoatModel(false);
  dockedBoat.root.position.set(-116, WATER_LEVEL, spZ - 11);
  dockedBoat.root.rotation.y = Math.PI * 0.5;
  root.add(dockedBoat.root);
  vehicles.push({
    id: 'veh-boat-1',
    label: 'Harbor Speedboat',
    kind: 'boat',
    brandId: 'valkyrie_gt',
    x: -116,
    y: WATER_LEVEL,
    z: spZ - 11,
    yaw: Math.PI * 0.5,
    pitch: 0,
    roll: 0,
    speed: 0,
    verticalSpeed: 0,
    isTraffic: false,
    isTaxi: false,
    hasBotDriver: false,
    botHostile: false,
    dir: 1,
    laneOffset: 0,
    roadZ: 0,
    obj: dockedBoat.root,
    prop: dockedBoat.prop,
    dispose: () => dockedBoat.dispose(),
  });

  // Docked Enterable Patrol Ship seated cleanly IN water at WATER_LEVEL
  const dockedShip = createBoatModel(true);
  dockedShip.root.position.set(-140, WATER_LEVEL, spZ + 18);
  dockedShip.root.rotation.y = 0;
  root.add(dockedShip.root);
  vehicles.push({
    id: 'veh-ship-1',
    label: 'Patrol Ship',
    kind: 'ship',
    brandId: 'ironclad_4x4',
    x: -140,
    y: WATER_LEVEL,
    z: spZ + 18,
    yaw: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    verticalSpeed: 0,
    isTraffic: false,
    isTaxi: false,
    hasBotDriver: false,
    botHostile: false,
    dir: 1,
    laneOffset: 0,
    roadZ: 0,
    obj: dockedShip.root,
    prop: dockedShip.prop,
    dispose: () => dockedShip.dispose(),
  });

  // Road Traffic Cars (multi-brand) + Taxis (yellow checker roof sign!) controlled by bot drivers
  const trafficSpecs: Array<{
    id: string;
    brand: VehicleId;
    isTaxi: boolean;
    z: number;
    lane: number;
    dir: 1 | -1;
    speed: number;
    color?: string;
  }> = [
    { id: 'taxi-1', brand: 'kestrel_sedan', isTaxi: true, z: 75, lane: -3.2, dir: -1, speed: 8.5 },
    { id: 'taxi-2', brand: 'kestrel_sedan', isTaxi: true, z: -45, lane: 3.2, dir: 1, speed: 8.0 },
    { id: 'car-t1', brand: 'ironclad_4x4', isTaxi: false, z: 18, lane: -3.2, dir: -1, speed: 9.2, color: '#1c1f24' },
    { id: 'car-t2', brand: 'apex_v8', isTaxi: false, z: -105, lane: 3.2, dir: 1, speed: 12.2, color: '#b91c1c' },
    { id: 'car-t3', brand: 'nordic_rally', isTaxi: false, z: 145, lane: -3.2, dir: -1, speed: 9.8, color: '#2a4b6e' },
    { id: 'car-t4', brand: 'valkyrie_gt', isTaxi: false, z: -165, lane: 3.2, dir: 1, speed: 9.0, color: '#475569' },
  ];

  for (const spec of trafficSpecs) {
    const carRig = createBrandCarModel(spec.brand, {
      isTaxi: spec.isTaxi,
      customColor: spec.color,
      tireTread: extraTextures?.tireTread,
      tireNormal: extraTextures?.tireNormal,
    });
    const brandDef = CAR_BRANDS.find((b) => b.id === spec.brand) ?? CAR_BRANDS[0];
    const tx = highwayCenterX(spec.z, mapDef.id) + spec.lane;
    const ty = drivableSurfaceHeightAt(tx, spec.z);
    const yawBase = highwayTangentAngle(spec.z, mapDef.id);
    const yaw = spec.dir === 1 ? yawBase : yawBase + Math.PI;
    carRig.root.position.set(tx, ty, spec.z);
    carRig.root.rotation.y = yaw;
    root.add(carRig.root);

    vehicles.push({
      id: spec.id,
      label: spec.isTaxi ? 'City Taxi' : brandDef.name,
      kind: spec.isTaxi ? 'taxi' : 'car',
      brandId: spec.brand,
      x: tx,
      y: ty,
      z: spec.z,
      yaw,
      pitch: 0,
      roll: 0,
      speed: spec.speed,
      verticalSpeed: 0,
      isTraffic: true,
      isTaxi: spec.isTaxi,
      hasBotDriver: true,
      botHostile: false,
      dir: spec.dir,
      laneOffset: spec.lane,
      roadZ: spec.z,
      obj: carRig.root,
      carRig,
      dispose: () => carRig.dispose(),
    });
  }

  // 6. Ground & Store Pickups (real guns, scopes, armor, grenades, knife, medkits, ammo)
  const pickups: WorldPickup[] = [];
  const pickupDefs: Array<{
    id: string;
    label: string;
    kind: WorldPickup['kind'];
    weaponId?: WeaponId;
    scopeId?: ScopeId;
    dx: number;
    dz: number;
    base: { x: number; z: number };
  }> = [
    { id: 'pk-ak47', label: 'AK-47', kind: 'weapon', weaponId: 'ak47', dx: -2, dz: 3.5, base: storePos },
    { id: 'pk-awm', label: 'AWM Sniper', kind: 'weapon', weaponId: 'awm', dx: 2, dz: 3.5, base: storePos },
    { id: 'pk-deagle', label: 'Desert Eagle .50', kind: 'weapon', weaponId: 'deagle', dx: 0, dz: 5.5, base: storePos },
    { id: 'pk-scope4', label: 'ACOG 4x Scope', kind: 'scope', scopeId: 'acog_4x', dx: 4, dz: 2.0, base: storePos },
    { id: 'pk-armor', label: 'Body Armor Vest', kind: 'armor', dx: -4, dz: 2.0, base: storePos },
    { id: 'pk-frag', label: 'Frag Grenades (+2)', kind: 'grenade', dx: -2, dz: 5.5, base: garagePos },
    { id: 'pk-med', label: 'Medkit (+1)', kind: 'medkit', dx: 2, dz: 5.5, base: garagePos },
    { id: 'pk-ammo', label: 'Ammo Crate', kind: 'ammo', dx: 0, dz: 7.0, base: { x: AIRPORT_CENTER.x + 12, z: AIRPORT_CENTER.z + 24 } },
    { id: 'pk-scar', label: 'SCAR-H', kind: 'weapon', weaponId: 'scar_h', dx: 8, dz: 0, base: { x: mapDef.startPos.x, z: mapDef.startPos.z - 12 } },
    { id: 'pk-mp5', label: 'MP5 SMG', kind: 'weapon', weaponId: 'mp5', dx: 6, dz: -4, base: { x: -84, z: spZ } },
  ];

  const armorGeo = tg(new THREE.BoxGeometry(0.45, 0.52, 0.22));
  const crateGeo = tg(new THREE.BoxGeometry(0.5, 0.34, 0.38));
  const scopeGeo = tg(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 10));
  scopeGeo.rotateZ(Math.PI / 2);

  for (const p of pickupDefs) {
    const px = p.base.x + p.dx;
    const pz = p.base.z + p.dz;
    const py = groundHeightAt(px, pz) + 0.58;
    let mesh: THREE.Object3D;
    if (p.kind === 'weapon' && p.weaponId) {
      const wMesh = createWeaponMesh(p.weaponId, WEAPON_CATALOG[p.weaponId].defaultScope);
      wMesh.scale.setScalar(1.35);
      mesh = wMesh;
    } else if (p.kind === 'armor') {
      mesh = new THREE.Mesh(armorGeo, tm(new THREE.MeshStandardMaterial({ color: '#2b5578', roughness: 0.65 })));
    } else if (p.kind === 'scope') {
      mesh = new THREE.Mesh(scopeGeo, tm(new THREE.MeshStandardMaterial({ color: '#1e242b', roughness: 0.35, metalness: 0.75 })));
    } else if (p.kind === 'medkit') {
      mesh = new THREE.Mesh(crateGeo, tm(new THREE.MeshStandardMaterial({ color: '#d4d8dc', roughness: 0.5 })));
    } else if (p.kind === 'grenade') {
      const gMesh = createWeaponMesh('grenade');
      gMesh.scale.setScalar(2.6);
      mesh = gMesh;
    } else {
      mesh = new THREE.Mesh(crateGeo, tm(new THREE.MeshStandardMaterial({ color: '#4d5c3b', roughness: 0.75 })));
    }
    mesh.position.set(px, py, pz);
    root.add(mesh);
    pickups.push({
      id: p.id,
      label: p.label,
      kind: p.kind,
      weaponId: p.weaponId,
      scopeId: p.scopeId,
      x: px,
      y: py,
      z: pz,
      collected: false,
      respawnTimer: 0,
      mesh,
    });
  }

  const ejectBotDriver = (veh: EnterableVehicle, attackerX: number, attackerZ: number, hostile: boolean) => {
    if (!veh.hasBotDriver) return;
    veh.hasBotDriver = false;
    veh.isTraffic = false;
    veh.speed = 0;
    const dx = veh.x - attackerX;
    const dz = veh.z - attackerZ;
    const sideX = veh.x - Math.cos(veh.yaw) * 2.3;
    const sideZ = veh.z + Math.sin(veh.yaw) * 2.3;
    const rig = createCharacterModel({
      suitColor: veh.isTaxi ? '#d4a31e' : '#58626e',
      accentColor: '#e5e7eb',
      gearColor: '#222426',
      skinColor: '#c99776',
      hairColor: '#261e16',
      modelPath: '/assets/characters/cesium_man.glb',
      outfit: 'civilian',
    });
    const sy = groundHeightAt(sideX, sideZ);
    rig.root.position.set(sideX, sy, sideZ);
    rig.setToolVisible(hostile);
    if (hostile) rig.setEquippedWeapon('glock17', 'iron');
    root.add(rig.root);
    veh.ejectedDriver = rig;
    veh.ejectedPos = {
      x: sideX,
      z: sideZ,
      yaw: Math.atan2(dx, dz),
      hp: 80,
      alive: true,
      flee: !hostile,
      fireCd: 1.5,
    };
  };

  return {
    root,
    vehicles,
    pickups,
    garagePos,
    storePos,
    housePos,
    playerHouse,
    waterMesh,
    oceanMaterial,

    update(elapsed, dt, playerX, playerZ, hiddenVehicleId, onBotShootPlayer) {
      // Gerstner wave ocean animation & Player House door smoothing
      oceanMaterial.uniforms.uTime.value = elapsed;
      playerHouse.update(dt);

      // Auto-patrolling aeroplane circling overhead around the Airport
      const airAng = elapsed * 0.24;
      const ax = AIRPORT_CENTER.x + Math.cos(airAng) * 145;
      const az = AIRPORT_CENTER.z + Math.sin(airAng) * 145;
      autoPlane.root.position.set(ax, 54 + Math.sin(elapsed * 0.8) * 3, az);
      autoPlane.root.rotation.set(0, -airAng, 0.22, 'YXZ');
      autoPlane.prop.rotation.z += dt * 28;

      // Auto-patrolling ship riding real Gerstner wave height + pitch/roll
      const shipZ = Math.sin(elapsed * 0.08) * 185;
      const shipHeading = Math.cos(elapsed * 0.08) >= 0 ? 0 : Math.PI;
      const shipY = sampleOceanHeight(-225, shipZ, elapsed);
      const shipSlope = sampleOceanSlope(-225, shipZ, elapsed);
      autoShip.root.position.set(-225, shipY, shipZ);
      autoShip.root.rotation.set(shipSlope.pitch * 0.5, shipHeading, shipSlope.roll * 0.45, 'YXZ');

      // Update traffic cars, taxis & ejected bot drivers
      for (const v of vehicles) {
        v.obj.visible = v.id !== hiddenVehicleId;

        if (v.isTraffic && v.carRig && v.hasBotDriver) {
          const distP = Math.hypot(v.x - playerX, v.z - playerZ);
          const brake = distP < 7.5 && Math.abs(v.x - playerX) < 3.4;
          const curSpeed = brake ? 0 : v.speed;
          v.carRig.brakeLights.color.set(brake ? '#ef4444' : '#7a1c1c');
          v.roadZ += v.dir * curSpeed * dt;
          // Smooth U-turn at ends of road
          if (v.roadZ > 220) { v.dir = -1; v.laneOffset = -3.2; }
          if (v.roadZ < -220) { v.dir = 1; v.laneOffset = 3.2; }
          const nx = highwayCenterX(v.roadZ, mapDef.id) + v.laneOffset;
          const ny = drivableSurfaceHeightAt(nx, v.roadZ);
          const yawBase = highwayTangentAngle(v.roadZ, mapDef.id);
          const targetYaw = v.dir === 1 ? yawBase : yawBase + Math.PI;
          let dYaw = targetYaw - v.yaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          v.yaw += dYaw * Math.min(1, dt * 6);
          v.x = nx;
          v.y = ny;
          v.z = v.roadZ;
          v.obj.position.set(v.x, v.y, v.z);
          v.obj.rotation.y = v.yaw;
          for (const w of v.carRig.wheelMeshes) {
            w.rotation.x += curSpeed * dt * 2.6;
          }
          // Gentle front wheel turn
          for (let wi = 0; wi < 2; wi++) {
            v.carRig.wheelPivots[wi].rotation.y = Math.max(-0.35, Math.min(0.35, dYaw * 1.4));
          }
        }

        // Boat/ship real Gerstner wave buoyancy bobbing + pitch & roll seated IN water
        if ((v.kind === 'boat' || v.kind === 'ship') && v.id !== hiddenVehicleId) {
          const wy = sampleOceanHeight(v.x, v.z, elapsed);
          const sl = sampleOceanSlope(v.x, v.z, elapsed);
          v.obj.position.y = wy;
          v.obj.rotation.set(sl.pitch * 0.65, v.yaw, sl.roll * 0.55, 'YXZ');
        }

        // Update ejected AI driver behavior (flees or shoots back!)
        if (v.ejectedDriver && v.ejectedPos && v.ejectedPos.alive) {
          const ep = v.ejectedPos;
          const dx = playerX - ep.x;
          const dz = playerZ - ep.z;
          const d = Math.hypot(dx, dz) || 1;
          if (ep.flee) {
            ep.x -= (dx / d) * 3.8 * dt;
            ep.z -= (dz / d) * 3.8 * dt;
            ep.yaw = Math.atan2(-dx, -dz);
            v.ejectedDriver.updateAnimation(elapsed, 'run', dt);
          } else {
            ep.yaw = Math.atan2(dx, dz);
            ep.fireCd -= dt;
            if (ep.fireCd <= 0 && d < 32) {
              ep.fireCd = 2.0 + Math.random() * 0.8;
              onBotShootPlayer?.(5, v.isTaxi ? 'Taxi Driver' : 'Angry Driver');
            }
            v.ejectedDriver.updateAnimation(elapsed, d < 28 ? 'aim' : 'idle', dt);
          }
          v.ejectedDriver.root.position.set(ep.x, groundHeightAt(ep.x, ep.z), ep.z);
          v.ejectedDriver.root.rotation.y = ep.yaw;
        }
      }

      // Gentle spin/hover pickup animation (no particle spam)
      for (const pk of pickups) {
        if (pk.collected) {
          pk.respawnTimer -= dt;
          if (pk.respawnTimer <= 0) {
            pk.collected = false;
            pk.mesh.visible = true;
          }
          continue;
        }
        pk.mesh.position.y = pk.y + Math.sin(elapsed * 2.4 + pk.x) * 0.1;
        pk.mesh.rotation.y += dt * 1.1;
      }
    },

    findNearestEnterable(x, z, radius, excludeId) {
      let best: EnterableVehicle | null = null;
      let bestD = radius;
      for (const v of vehicles) {
        if (v.id === excludeId) continue;
        const reach = v.kind === 'ship' ? radius + 5.5 : v.kind === 'jet' || v.kind === 'plane' ? radius + 3.0 : radius;
        const d = Math.hypot(v.x - x, v.z - z);
        if (d < reach && d < bestD + (reach - radius)) {
          bestD = d;
          best = v;
        }
      }
      return best;
    },

    findNearestPickup(x, z, radius) {
      let best: WorldPickup | null = null;
      let bestD = radius;
      for (const pk of pickups) {
        if (pk.collected) continue;
        const d = Math.hypot(pk.x - x, pk.z - z);
        if (d < bestD) {
          bestD = d;
          best = pk;
        }
      }
      return best;
    },

    triggerVehicleHitOrShot(veh, shotDamage, attackerX, attackerZ) {
      if (!veh.hasBotDriver) return null;
      const hostile = shotDamage > 20 || Math.random() > 0.45;
      ejectBotDriver(veh, attackerX, attackerZ, hostile);
      return hostile ? `${veh.label} driver jumped out & is fighting back!` : `${veh.label} driver fled the car!`;
    },

    damageEjectedDriverAtRay(origin, dir, maxDist, dmg) {
      const toD = new THREE.Vector3();
      for (const v of vehicles) {
        const ep = v.ejectedPos;
        if (!ep || !ep.alive || !v.ejectedDriver) continue;
        const dy = groundHeightAt(ep.x, ep.z) + 1.0 - origin.y;
        toD.set(ep.x - origin.x, dy, ep.z - origin.z);
        const proj = toD.dot(dir);
        if (proj < 0 || proj > maxDist) continue;
        if (toD.lengthSq() - proj * proj < 1.15 * 1.15) {
          ep.hp -= dmg;
          ep.flee = false;
          v.ejectedDriver.setToolVisible(true);
          v.ejectedDriver.setEquippedWeapon('glock17', 'iron');
          if (ep.hp <= 0) {
            ep.alive = false;
            v.ejectedDriver.root.visible = false;
            return { name: v.isTaxi ? 'Taxi Driver' : 'Driver', defeated: true };
          }
          return { name: v.isTaxi ? 'Taxi Driver' : 'Driver', defeated: false };
        }
      }
      return null;
    },

    toVehicleMarkers() {
      return vehicles.map((v) => ({
        id: v.id,
        label: v.label,
        kind: v.kind,
        x: v.x,
        z: v.z,
        yaw: v.yaw,
      }));
    },

    dispose() {
      for (const v of vehicles) {
        v.dispose();
        v.ejectedDriver?.dispose();
      }
      autoPlane.dispose();
      autoShip.dispose();
      playerHouse.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}

export function toPickupHud(pk: WorldPickup | null): WorldPickupHud | null {
  if (!pk) return null;
  return { id: pk.id, label: pk.label, kind: pk.kind };
}
