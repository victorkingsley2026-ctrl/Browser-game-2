import * as THREE from 'three';
import { ASSET_PATHS, cloneSkinnedGltf, loadLocalGltf } from '../assets/assetLoader';
import {
  drivableSurfaceHeightAt,
  highwayCenterX,
  highwayTangentAngle,
} from './terrainMath';
import type { ObstacleCollider, WorldMapDef } from './types';

// Real 3D utility truck traffic & parked roadside vehicles using /assets/vehicles/utility_truck.glb.
// Grounds strictly against drivableSurfaceHeightAt(x, z) and animates the built-in Wheels clip.

export interface TrafficTruck {
  id: string;
  parked: boolean;
  z: number;
  laneOffset: number;
  speed: number;
  dir: 1 | -1;
  wrapper: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  action: THREE.AnimationAction | null;
}

export interface TrafficSystem {
  root: THREE.Group;
  update: (dt: number) => void;
  getTruckCount: () => number;
  dispose: () => void;
}

export function normalizeUtilityTruck(rawModel: THREE.Object3D, targetLength = 5.4): THREE.Group {
  const wrapper = new THREE.Group();
  // CesiumMilkTruck faces +X natively; rotating -PI/2 around Y maps +X nose -> +Z forward
  rawModel.rotation.y = -Math.PI / 2;
  rawModel.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  wrapper.add(rawModel);
  wrapper.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(wrapper);
  const size = new THREE.Vector3();
  box.getSize(size);
  const scale = size.z > 0.01 ? targetLength / size.z : 1.0;

  rawModel.scale.multiplyScalar(scale);
  wrapper.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(wrapper);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);

  // Center XZ on origin and rest bottom of tires flush on y = 0
  rawModel.position.x -= center.x;
  rawModel.position.z -= center.z;
  rawModel.position.y -= scaledBox.min.y;

  return wrapper;
}

export function createTrafficSystem(
  mapDef: WorldMapDef,
  colliders: ObstacleCollider[]
): TrafficSystem {
  const root = new THREE.Group();
  const trucks: TrafficTruck[] = [];
  let disposed = false;

  const specs: Array<{ id: string; z: number; laneOffset: number; speed: number; dir: 1 | -1; parked: boolean }> = [
    {
      id: 'traffic-parked-1',
      z: mapDef.fuelNodes[0]?.z ? mapDef.fuelNodes[0].z + 8 : 96,
      laneOffset: mapDef.id === 'dead_city' ? 5.2 : 6.4,
      speed: 0,
      dir: -1,
      parked: true,
    },
    {
      id: 'traffic-north-1',
      z: 55,
      laneOffset: -2.9,
      speed: 9.5,
      dir: -1,
      parked: false,
    },
    {
      id: 'traffic-south-1',
      z: -115,
      laneOffset: 2.9,
      speed: 8.8,
      dir: 1,
      parked: false,
    },
  ];

  // Register lightweight collider for parked truck so player doesn't drive through it
  const parkedSpec = specs[0];
  const parkedX = highwayCenterX(parkedSpec.z, mapDef.id) + parkedSpec.laneOffset;
  colliders.push({
    id: parkedSpec.id,
    x: parkedX,
    z: parkedSpec.z,
    radius: 2.1,
    height: 2.8,
    kind: 'wreck',
  });

  loadLocalGltf(ASSET_PATHS.vehUtilityTruck).then((gltf) => {
    if (disposed || !gltf) return;

    for (const spec of specs) {
      const cloned = cloneSkinnedGltf(gltf);
      const wrapper = normalizeUtilityTruck(cloned, 5.4);
      const tx = highwayCenterX(spec.z, mapDef.id) + spec.laneOffset;
      const ty = drivableSurfaceHeightAt(tx, spec.z);
      const yawBase = highwayTangentAngle(spec.z, mapDef.id);
      wrapper.position.set(tx, ty, spec.z);
      wrapper.rotation.y = spec.dir === 1 ? yawBase : yawBase + Math.PI;
      root.add(wrapper);

      let mixer: THREE.AnimationMixer | null = null;
      let action: THREE.AnimationAction | null = null;
      if (gltf.animations.length > 0 && !spec.parked) {
        mixer = new THREE.AnimationMixer(cloned);
        action = mixer.clipAction(gltf.animations[0]);
        action.timeScale = 1.6;
        action.play();
      }

      trucks.push({
        id: spec.id,
        parked: spec.parked,
        z: spec.z,
        laneOffset: spec.laneOffset,
        speed: spec.speed,
        dir: spec.dir,
        wrapper,
        mixer,
        action,
      });
    }
  });

  return {
    root,
    getTruckCount: () => trucks.length,
    update(dt) {
      if (disposed || trucks.length === 0) return;
      for (const t of trucks) {
        if (t.parked) continue;
        t.z += t.dir * t.speed * dt;
        if (t.z > 240) t.z = -245;
        if (t.z < -250) t.z = 235;
        const tx = highwayCenterX(t.z, mapDef.id) + t.laneOffset;
        const ty = drivableSurfaceHeightAt(tx, t.z);
        const yawBase = highwayTangentAngle(t.z, mapDef.id);
        t.wrapper.position.set(tx, ty, t.z);
        t.wrapper.rotation.y = t.dir === 1 ? yawBase : yawBase + Math.PI;
        t.mixer?.update(dt);
      }
    },
    dispose() {
      disposed = true;
      for (const t of trucks) {
        t.mixer?.stopAllAction();
        root.remove(t.wrapper);
      }
      trucks.length = 0;
    },
  };
}
