import * as THREE from 'three';
import type { ProceduralTextureSet } from '../assets/proceduralTextures';

export interface TireTrackSystem {
  mesh: THREE.InstancedMesh;
  stamp: (x: number, y: number, z: number, yaw: number, slopeNormal: THREE.Vector3) => void;
  reset: () => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _up = new THREE.Vector3(0, 1, 0);
const _qSlope = new THREE.Quaternion();
const _qYaw = new THREE.Quaternion();

export function createTireTrackSystem(
  textures: ProceduralTextureSet,
  capacity: number
): TireTrackSystem {
  const geo = new THREE.PlaneGeometry(0.58, 1.12);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshBasicMaterial({
    map: textures.tireTrack,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, capacity);
  mesh.frustumCulled = false;

  // Hide all tracks initially below terrain
  _dummy.position.set(0, -500, 0);
  _dummy.scale.set(0, 0, 0);
  _dummy.updateMatrix();
  for (let i = 0; i < capacity; i++) {
    mesh.setMatrixAt(i, _dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  let cursor = 0;

  return {
    mesh,
    stamp(x, y, z, yaw, slopeNormal) {
      _dummy.position.set(x, y + 0.08, z);
      _qSlope.setFromUnitVectors(_up, slopeNormal);
      _qYaw.setFromAxisAngle(_up, yaw);
      _dummy.quaternion.copy(_qSlope).multiply(_qYaw);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();

      mesh.setMatrixAt(cursor, _dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      cursor = (cursor + 1) % capacity;
    },
    reset() {
      _dummy.position.set(0, -500, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      for (let i = 0; i < capacity; i++) {
        mesh.setMatrixAt(i, _dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      cursor = 0;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
