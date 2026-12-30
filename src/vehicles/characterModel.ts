import * as THREE from 'three';
import type { CharacterAnimState, CharacterDef, GenderId, OutfitId, ScopeId, WeaponId } from '../game/types';
import { createArticulatedHumanRig, type ArticulatedHumanRig } from './humanCharacterBuilder';
import { createWeaponMesh } from './weaponModels';

// Realistic articulated human character rig with Male / Female anatomy,
// fitted PBR woven clothing for all 6 Wardrobe outfits, smooth skeletal
// animations (idle/walk/run/sprint/jump/crouch/aim/swim), and natural
// right-hand weapon attachment with zero clipping or mannequin artifacts.

export interface CharacterAppearance {
  suitColor: string;
  accentColor: string;
  gearColor: string;
  skinColor: string;
  hairColor: string;
  modelPath?: string;
  outfit?: OutfitId;
  gender?: GenderId;
  fabricNormal?: THREE.Texture;
  fabricAlbedo?: THREE.Texture;
}

export interface CharacterRig {
  root: THREE.Group;
  applyCharacter: (char: CharacterDef | CharacterAppearance) => void;
  setGender: (gender: GenderId) => void;
  setOutfit: (outfit: OutfitId) => void;
  setFabricTextures: (albedo?: THREE.Texture, normal?: THREE.Texture) => void;
  setEquippedWeapon: (weaponId: WeaponId | null, scope?: ScopeId) => void;
  setToolVisible: (visible: boolean) => void;
  updateAnimation: (elapsed: number, state: CharacterAnimState, dt?: number) => void;
  getLoadedModelPath: () => string | null;
  dispose: () => void;
}

function classifyWeapon(id: WeaponId | null): 'none' | 'rifle' | 'pistol' | 'knife' {
  if (!id) return 'none';
  if (id === 'knife' || id === 'grenade') return 'knife';
  if (id === 'glock17' || id === 'm9' || id === 'deagle') return 'pistol';
  return 'rifle';
}

export function createCharacterModel(initialChar: CharacterDef | CharacterAppearance): CharacterRig {
  const root = new THREE.Group();
  let lastElapsed = 0;
  let currentOutfit: OutfitId = (initialChar as CharacterAppearance).outfit ?? 'civilian';
  let currentGender: GenderId = (initialChar as CharacterAppearance).gender ?? 'male';
  let currentWeaponId: WeaponId | null = null;
  let currentScope: ScopeId = 'iron';
  let toolVisible = false;
  let lastChar: CharacterDef | CharacterAppearance = initialChar;
  let fabricAlbedo: THREE.Texture | undefined = (initialChar as CharacterAppearance).fabricAlbedo;
  let fabricNormal: THREE.Texture | undefined = (initialChar as CharacterAppearance).fabricNormal;

  const humanRig: ArticulatedHumanRig = createArticulatedHumanRig({
    gender: currentGender,
    outfit: currentOutfit,
    skinColor: initialChar.skinColor,
    hairColor: initialChar.hairColor,
    suitColor: initialChar.suitColor,
    fabricAlbedo,
    fabricNormal,
  });
  root.add(humanRig.root);

  const rebuildWeaponVisual = () => {
    const mount = humanRig.rightHandMount;
    while (mount.children.length > 0) {
      const child = mount.children[0];
      mount.remove(child);
      child.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material?.dispose();
        }
      });
    }
    if (!toolVisible || !currentWeaponId) return;

    const mesh = createWeaponMesh(currentWeaponId, currentScope);
    const kind = classifyWeapon(currentWeaponId);

    // Align grip directly inside palm with barrel pointing forward (+Z when arm is raised to aim)
    if (kind === 'rifle') {
      mesh.rotation.set(Math.PI * 0.48, 0, 0);
      mesh.position.set(0.0, -0.02, 0.04);
    } else if (kind === 'pistol') {
      mesh.rotation.set(Math.PI * 0.48, 0, 0);
      mesh.position.set(0.0, -0.015, 0.02);
    } else {
      mesh.rotation.set(Math.PI * 0.42, 0, 0);
      mesh.position.set(0.0, -0.01, 0.01);
    }
    mount.add(mesh);
  };

  const syncAppearance = () => {
    humanRig.setAppearance({
      gender: currentGender,
      outfit: currentOutfit,
      skinColor: lastChar.skinColor,
      hairColor: lastChar.hairColor,
      suitColor: lastChar.suitColor,
      fabricAlbedo,
      fabricNormal,
    });
    rebuildWeaponVisual();
  };

  return {
    root,
    applyCharacter(char) {
      lastChar = char;
      if ((char as CharacterAppearance).gender) {
        currentGender = (char as CharacterAppearance).gender!;
      }
      if ((char as CharacterAppearance).outfit) {
        currentOutfit = (char as CharacterAppearance).outfit!;
      }
      syncAppearance();
    },
    setGender(gender) {
      if (currentGender === gender) return;
      currentGender = gender;
      syncAppearance();
    },
    setOutfit(outfit) {
      if (currentOutfit === outfit) return;
      currentOutfit = outfit;
      syncAppearance();
    },
    setFabricTextures(albedo, normal) {
      fabricAlbedo = albedo;
      fabricNormal = normal;
      syncAppearance();
    },
    setEquippedWeapon(weaponId, scope = 'iron') {
      currentWeaponId = weaponId;
      currentScope = scope;
      toolVisible = Boolean(weaponId);
      rebuildWeaponVisual();
    },
    setToolVisible(visible) {
      toolVisible = visible;
      if (visible && !currentWeaponId) currentWeaponId = 'm4a1';
      rebuildWeaponVisual();
    },
    getLoadedModelPath() {
      return `procedural://human/${currentGender}/${currentOutfit}`;
    },
    updateAnimation(elapsed, state, dtArg) {
      const dt =
        dtArg !== undefined
          ? Math.min(0.1, Math.max(0.001, dtArg))
          : Math.min(0.1, Math.max(0.001, elapsed - lastElapsed || 0.016));
      lastElapsed = elapsed;
      const wKind = toolVisible ? classifyWeapon(currentWeaponId) : 'none';
      humanRig.updateAnimation(elapsed, state, dt, wKind);
    },
    dispose() {
      humanRig.dispose();
    },
  };
}
