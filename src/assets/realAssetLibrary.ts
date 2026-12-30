import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { groundHeightAt } from '../game/terrainMath';
import type { InstalledAssetRecord } from './assetDiscovery';

// Mobile-optimized CC0 3D asset cache, lazy loader, HDRI loader, and distance-culled prop manager.
// Automatically normalizes downloaded glTF/GLB assets, preserves PBR textures, and caches prototypes
// so budget Android devices reuse geometry/materials cleanly.

export interface PlacedRealAssetSpec {
  localPath: string;
  x: number;
  z: number;
  targetHeight: number;
  yaw?: number;
  maxDrawDist?: number;
}

export class RealAssetLibrary {
  private gltfLoader = new GLTFLoader();
  private rgbeLoader = new RGBELoader();
  private prototypeCache = new Map<string, Promise<THREE.Object3D>>();
  private root = new THREE.Group();
  private tracked: Array<{ obj: THREE.Object3D; maxDistSq: number }> = [];
  private disposed = false;

  public get group(): THREE.Group {
    return this.root;
  }

  public clearPlaced(): void {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.tracked = [];
  }

  public async loadHdriEnvironment(
    renderer: THREE.WebGLRenderer,
    url: string
  ): Promise<THREE.Texture | null> {
    try {
      const equirect = await this.rgbeLoader.loadAsync(url);
      if (this.disposed) {
        equirect.dispose();
        return null;
      }
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const envMap = pmrem.fromEquirectangular(equirect).texture;
      equirect.dispose();
      pmrem.dispose();
      return envMap;
    } catch {
      return null;
    }
  }

  public loadPrototype(localPath: string): Promise<THREE.Object3D> {
    const existing = this.prototypeCache.get(localPath);
    if (existing) return existing;

    const promise = this.gltfLoader.loadAsync(localPath).then((gltf) => {
      const model = gltf.scene;
      // Preserve PBR materials while enabling crisp mobile shadows
      model.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) {
          const mesh = node as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = true;
        }
      });
      return model;
    });

    this.prototypeCache.set(localPath, promise);
    return promise;
  }

  public async placeModel(spec: PlacedRealAssetSpec): Promise<boolean> {
    try {
      const proto = await this.loadPrototype(spec.localPath);
      if (this.disposed) return false;

      const clone = proto.clone(true);
      // Normalize height & ground cleanly at y = terrain height
      const box = new THREE.Box3().setFromObject(clone);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxH = Math.max(0.05, size.y);
      const scale = spec.targetHeight / maxH;
      clone.scale.setScalar(scale);

      clone.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(clone);
      const groundY = groundHeightAt(spec.x, spec.z);
      clone.position.set(spec.x, groundY - scaledBox.min.y, spec.z);
      clone.rotation.y = spec.yaw ?? 0;

      this.root.add(clone);
      const maxDist = spec.maxDrawDist ?? 135;
      this.tracked.push({ obj: clone, maxDistSq: maxDist * maxDist });
      return true;
    } catch {
      return false;
    }
  }

  public async scatterFromRegistry(
    assets: InstalledAssetRecord[],
    spawnX: number,
    spawnZ: number
  ): Promise<number> {
    const find = (id: string) => assets.find((a) => a.id === id && a.format !== 'hdr' && a.format !== 'jpg');
    const barrel = find('barrel_03');
    const tyre = find('old_tyre');
    const crate = find('wooden_crate_02');
    const rock = find('moon_rock_02');
    const shrub = find('shrub_sorrel_01');

    const placements: PlacedRealAssetSpec[] = [];

    if (barrel) {
      for (const [dx, dz, yaw] of [
        [-9, 10, 0.2],
        [-10.1, 10.6, 1.3],
        [11, 16, 0.6],
        [12.2, 15.6, 2.1],
        [-16, -24, 0.4],
        [14, -36, 1.7],
      ]) {
        placements.push({ localPath: barrel.localPath, x: spawnX + dx, z: spawnZ + dz, targetHeight: 0.92, yaw, maxDrawDist: 120 });
      }
    }

    if (crate) {
      for (const [dx, dz, yaw] of [
        [-11.5, 11.4, 0.15],
        [-12.6, 10.7, 0.55],
        [12.4, 17.2, -0.3],
        [-17.2, -23.2, 0.9],
      ]) {
        placements.push({ localPath: crate.localPath, x: spawnX + dx, z: spawnZ + dz, targetHeight: 0.85, yaw, maxDrawDist: 120 });
      }
    }

    if (tyre) {
      for (const [dx, dz, yaw] of [
        [-8.2, 12.2, 0.4],
        [9.8, 14.3, 1.9],
        [-15.2, -25.1, 0.8],
        [15.6, -34.5, 2.4],
      ]) {
        placements.push({ localPath: tyre.localPath, x: spawnX + dx, z: spawnZ + dz, targetHeight: 0.72, yaw, maxDrawDist: 105 });
      }
    }

    if (rock) {
      for (const [dx, dz, h, yaw] of [
        [-22, 20, 2.1, 0.3],
        [26, 24, 2.6, 1.2],
        [-28, -18, 2.4, 2.1],
        [30, -28, 3.0, 0.7],
        [-38, 42, 3.2, 1.5],
        [35, 48, 2.5, 2.8],
      ]) {
        placements.push({ localPath: rock.localPath, x: spawnX + dx, z: spawnZ + dz, targetHeight: h, yaw, maxDrawDist: 185 });
      }
    }

    if (shrub) {
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + 0.3;
        const dist = 16 + (i % 4) * 9;
        placements.push({
          localPath: shrub.localPath,
          x: spawnX + Math.cos(ang) * dist,
          z: spawnZ + Math.sin(ang) * dist,
          targetHeight: 0.95 + (i % 3) * 0.25,
          yaw: ang * 1.7,
          maxDrawDist: 130,
        });
      }
    }

    const outcomes = await Promise.all(placements.map((p) => this.placeModel(p)));
    return outcomes.filter(Boolean).length;
  }

  public updateDistanceCulling(camPos: THREE.Vector3): void {
    for (let i = 0; i < this.tracked.length; i++) {
      const entry = this.tracked[i];
      const dx = entry.obj.position.x - camPos.x;
      const dz = entry.obj.position.z - camPos.z;
      entry.obj.visible = dx * dx + dz * dz <= entry.maxDistSq;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearPlaced();
    const seenGeoms = new Set<THREE.BufferGeometry>();
    const seenMats = new Set<THREE.Material>();
    for (const p of this.prototypeCache.values()) {
      void p.then((model) => {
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
      });
    }
    this.prototypeCache.clear();
  }
}
