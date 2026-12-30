import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// Verified local-only 3D model & PBR texture loader.
// Loads real GLB/glTF/JPG assets from /public/assets/ with caching, cloning, and safe fallback.

const gltfLoader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

const gltfCache = new Map<string, Promise<GLTF | null>>();
const texCache = new Map<string, Promise<THREE.Texture | null>>();

export const ASSET_PATHS = {
  // Real rigged & animated GLB characters
  charSoldier: '/assets/characters/soldier.glb',
  charXbot: '/assets/characters/xbot.glb',
  charCesiumMan: '/assets/characters/cesium_man.glb',
  charRobotHero: '/assets/characters/robot_hero.glb',

  // Real 3D vehicle GLB
  vehUtilityTruck: '/assets/vehicles/utility_truck.glb',

  // Real Poly Haven CC0 glTF props & environment
  propMetalJerrycan: '/assets/props/metal_jerrycan/metal_jerrycan_1k.gltf',
  propBarrel01: '/assets/props/barrel_01/Barrel_01_1k.gltf',
  propAmmoBox: '/assets/props/ammo_box/ammo_box_1k.gltf',
  propMedicalBox: '/assets/props/medical_box/medical_box_1k.gltf',
  propSearchlight: '/assets/props/portable_searchlight/portable_searchlight_1k.gltf',
  propMilitaryCrate: '/assets/props/old_military_crate/old_military_crate_1k.gltf',
  propRoadBarrier: '/assets/props/concrete_road_barrier_02/concrete_road_barrier_02_1k.gltf',
  envStreetLamp01: '/assets/environment/street_lamp_01/street_lamp_01_1k.gltf',
  envGrassBermuda01: '/assets/environment/grass_bermuda_01/grass_bermuda_01_1k.gltf',
  envShrub02: '/assets/environment/shrub_02/shrub_02_1k.gltf',
  envShrub04: '/assets/environment/shrub_04/shrub_04_1k.gltf',
  envRock07: '/assets/environment/rock_07/rock_07_1k.gltf',

  // Real Poly Haven CC0 1K PBR Texture sets
  texAsphalt01: '/assets/textures/asphalt_01',
  texAerialSand: '/assets/textures/aerial_sand',
  texAerialGrass: '/assets/textures/aerial_grass_rock',
} as const;

export function loadLocalGltf(localUrl: string): Promise<GLTF | null> {
  if (!localUrl.startsWith('/')) return Promise.resolve(null);
  const cached = gltfCache.get(localUrl);
  if (cached) return cached;

  const p = new Promise<GLTF | null>((resolve) => {
    gltfLoader.load(
      localUrl,
      (gltf) => resolve(gltf),
      undefined,
      () => resolve(null)
    );
  });
  gltfCache.set(localUrl, p);
  return p;
}

export function cloneSkinnedGltf(gltf: GLTF): THREE.Object3D {
  return SkeletonUtils.clone(gltf.scene);
}

export function loadLocalTexture(
  localUrl: string,
  options?: { srgb?: boolean; repeatX?: number; repeatY?: number; maxAniso?: number }
): Promise<THREE.Texture | null> {
  if (!localUrl.startsWith('/')) return Promise.resolve(null);
  const key = `${localUrl}|${options?.repeatX ?? 1}|${options?.repeatY ?? 1}|${options?.srgb ? 1 : 0}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const p = new Promise<THREE.Texture | null>((resolve) => {
    texLoader.load(
      localUrl,
      (tex) => {
        tex.colorSpace = options?.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(options?.repeatX ?? 1, options?.repeatY ?? 1);
        tex.anisotropy = options?.maxAniso ?? 4;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
  texCache.set(key, p);
  return p;
}

export interface RealPbrTextureSet {
  map: THREE.Texture | null;
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
}

export async function loadPbrTextureSet(
  folderUrl: string,
  repeatX: number,
  repeatY: number,
  maxAniso = 4
): Promise<RealPbrTextureSet> {
  const [map, normalMap, roughnessMap] = await Promise.all([
    loadLocalTexture(`${folderUrl}/diff.jpg`, { srgb: true, repeatX, repeatY, maxAniso }),
    loadLocalTexture(`${folderUrl}/nor.jpg`, { srgb: false, repeatX, repeatY, maxAniso }),
    loadLocalTexture(`${folderUrl}/rough.jpg`, { srgb: false, repeatX, repeatY, maxAniso }),
  ]);
  return { map, normalMap, roughnessMap };
}
