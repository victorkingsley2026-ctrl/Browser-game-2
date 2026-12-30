import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ArticulatedCarRig } from './multiVehicleModels';

// Real GLB/glTF Custom Vehicle Uploader:
// Supports local File objects, ArrayBuffer bytes (for IndexedDB persistence), and direct URLs.
// Auto-normalizes scale to real-life car length (~4.55m), aligns tires flush on y = 0,
// detects child wheel meshes for spinning, and wraps cleanly into ArticulatedCarRig.

export interface LoadedCustomCar {
  rig: ArticulatedCarRig;
  name: string;
  meshCount: number;
  wheelCount: number;
  sizeLabel: string;
}

function cleanDisplayName(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() ?? rawName;
  return (
    base
      .replace(/\?.*$/, '')
      .replace(/\.(glb|gltf)$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim() || 'Custom Car'
  );
}

function buildRigFromScene(model: THREE.Object3D, rawName: string): LoadedCustomCar {
  // Normalize orientation & real-life length (~4.55m)
  const rawBox = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  rawBox.getSize(size);
  const maxHoriz = Math.max(0.01, size.x, size.z);
  const targetLen = 4.55;
  const scale = targetLen / maxHoriz;
  model.scale.setScalar(scale);

  // Rotate 90deg if the model was authored along X axis instead of Z forward
  if (size.x > size.z * 1.15) {
    model.rotation.y = Math.PI / 2;
  }

  model.updateMatrixWorld(true);
  const normBox = new THREE.Box3().setFromObject(model);
  const normSize = new THREE.Vector3();
  normBox.getSize(normSize);
  const center = new THREE.Vector3();
  normBox.getCenter(center);
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= normBox.min.y; // Flush tire contact on y = 0

  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Object3D[] = [];
  const doorNodes: Array<{ obj: THREE.Object3D; baseRotY: number; side: number }> = [];
  const deformableMeshes: Array<{
    mesh: THREE.Mesh;
    origPositions: Float32Array;
    isDirty: boolean;
  }> = [];
  let meshCount = 0;

  const brakeLights = new THREE.MeshBasicMaterial({ color: '#7a1c1c' });
  const headLights = new THREE.MeshBasicMaterial({ color: '#f7f3e4' });

  model.traverse((obj) => {
    const lowerName = obj.name.toLowerCase();
    if ((obj as THREE.Mesh).isMesh) {
      meshCount += 1;
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (
        !lowerName.includes('wheel') &&
        !lowerName.includes('tire') &&
        !lowerName.includes('tyre')
      ) {
        const posAttr = mesh.geometry?.getAttribute('position');
        if (posAttr && posAttr.array instanceof Float32Array) {
          deformableMeshes.push({
            mesh,
            origPositions: new Float32Array(posAttr.array),
            isDirty: false,
          });
        }
      }
    }
    if (lowerName.includes('wheel') || lowerName.includes('tire') || lowerName.includes('tyre')) {
      if (wheelMeshes.length < 4) {
        wheelMeshes.push(obj);
      }
    } else if (lowerName.includes('door')) {
      const side = lowerName.includes('left') || obj.position.x < 0 ? -1 : 1;
      doorNodes.push({ obj, baseRotY: obj.rotation.y, side });
    }
  });

  if (meshCount === 0) {
    brakeLights.dispose();
    headLights.dispose();
    throw new Error('This model contains no 3D meshes.');
  }

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.add(model);
  root.add(bodyGroup);

  const name = cleanDisplayName(rawName);
  const sizeLabel = `${normSize.z.toFixed(2)}m × ${normSize.x.toFixed(2)}m × ${normSize.y.toFixed(2)}m`;

  const localPt = new THREE.Vector3();
  const vtx = new THREE.Vector3();

  const rig: ArticulatedCarRig = {
    root,
    bodyGroup,
    wheelPivots,
    wheelMeshes,
    wheelBaseY: Math.max(0.26, Math.min(0.5, normSize.y * 0.24)),
    brakeLights,
    headLights,
    applyCarBrand() {
      // User-authored GLB keeps its original PBR materials/textures intact
    },
    setDoorsOpen(open: boolean) {
      const angle = open ? 0.95 : 0;
      for (const d of doorNodes) {
        d.obj.rotation.y = d.baseRotY + d.side * angle;
      }
    },
    applyImpactDeform(localPoint: THREE.Vector3, strength: number) {
      const clamped = Math.min(1, Math.max(0.05, strength));
      const radius = 0.95;
      const radiusSq = radius * radius;
      const dentScale = 0.22 * clamped;
      const centerDir = new THREE.Vector3(0, 0.7, 0);

      for (const entry of deformableMeshes) {
        const posAttr = entry.mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
        if (!posAttr) continue;
        localPt.copy(localPoint);
        bodyGroup.localToWorld(localPt);
        entry.mesh.worldToLocal(localPt);

        const arr = posAttr.array as Float32Array;
        let modified = false;
        for (let i = 0; i < arr.length; i += 3) {
          vtx.set(arr[i], arr[i + 1], arr[i + 2]);
          const distSq = vtx.distanceToSquared(localPt);
          if (distSq < radiusSq) {
            const t = 1 - Math.sqrt(distSq) / radius;
            const falloff = t * t * dentScale;
            vtx.lerp(centerDir, falloff);
            arr[i] = vtx.x;
            arr[i + 1] = vtx.y;
            arr[i + 2] = vtx.z;
            modified = true;
          }
        }
        if (modified) {
          posAttr.needsUpdate = true;
          entry.mesh.geometry.computeVertexNormals();
          entry.isDirty = true;
        }
      }
    },
    resetDeform() {
      for (const entry of deformableMeshes) {
        if (!entry.isDirty) continue;
        const posAttr = entry.mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
        if (!posAttr) continue;
        (posAttr.array as Float32Array).set(entry.origPositions);
        posAttr.needsUpdate = true;
        entry.mesh.geometry.computeVertexNormals();
        entry.isDirty = false;
      }
    },
    dispose() {
      brakeLights.dispose();
      headLights.dispose();
      const seenGeoms = new Set<THREE.BufferGeometry>();
      const seenMats = new Set<THREE.Material>();
      model.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          if (m.geometry && !seenGeoms.has(m.geometry)) {
            seenGeoms.add(m.geometry);
            m.geometry.dispose();
          }
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (mat && !seenMats.has(mat)) {
              seenMats.add(mat);
              mat.dispose();
            }
          }
        }
      });
    },
  };

  return {
    rig,
    name,
    meshCount,
    wheelCount: wheelMeshes.length,
    sizeLabel,
  };
}

function formatGltfError(err: unknown, fileName: string): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (/draco/i.test(msg)) {
    return new Error(`${fileName}: Draco-compressed GLB is not supported — re-export without Draco.`);
  }
  if (/fetch|network|cors|failed to load/i.test(msg)) {
    return new Error(`${fileName}: Could not fetch linked file (use self-contained .glb).`);
  }
  if (/unexpected token|json|magic/i.test(msg)) {
    return new Error(`${fileName}: Invalid .glb/.gltf format. Export as binary GLB 2.0.`);
  }
  return new Error(`${fileName}: ${msg || 'Failed to parse 3D model.'}`);
}

export async function loadCustomGlbCarRigFromBuffer(
  buffer: ArrayBuffer,
  fileName: string
): Promise<LoadedCustomCar> {
  if (buffer.byteLength < 12) {
    throw new Error(`${fileName}: File is empty or corrupted.`);
  }
  const loader = new GLTFLoader();
  try {
    const gltf = await new Promise<{ scene: THREE.Object3D }>((resolve, reject) => {
      loader.parse(
        buffer,
        '',
        (res) => resolve(res),
        (err) => reject(err)
      );
    });
    return buildRigFromScene(gltf.scene, fileName);
  } catch (err) {
    throw formatGltfError(err, fileName);
  }
}

export async function loadCustomGlbCarRig(file: File): Promise<LoadedCustomCar> {
  const buffer = await file.arrayBuffer();
  return loadCustomGlbCarRigFromBuffer(buffer, file.name);
}

export async function loadCustomGlbCarRigFromUrl(url: string): Promise<{
  loaded: LoadedCustomCar;
  buffer: ArrayBuffer;
}> {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) {
    throw new Error('Enter a valid http(s):// or /assets/... URL pointing to a .glb file.');
  }
  let res: Response;
  try {
    res = await fetch(trimmed);
  } catch {
    throw new Error('Blocked by network or CORS. Download the .glb file and upload it directly.');
  }
  if (!res.ok) {
    throw new Error(`Could not download model (HTTP ${res.status}).`);
  }
  const buffer = await res.arrayBuffer();
  const loaded = await loadCustomGlbCarRigFromBuffer(buffer, trimmed);
  return { loaded, buffer };
}
