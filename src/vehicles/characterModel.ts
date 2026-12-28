import * as THREE from 'three';
import { cloneSkinnedGltf, loadLocalGltf } from '../assets/assetLoader';
import type { CharacterAnimState, CharacterDef } from '../game/types';

// Real rigged & animated GLB/glTF character loader with SkeletonUtils cloning and AnimationMixer.
// Loads /assets/characters/{soldier.glb, cesium_man.glb, robot_hero.glb} directly from disk.
// A lightweight procedural stand-in shows briefly during the first milliseconds while the GLB decodes,
// then hides immediately once the real animated 3D character attaches.

export interface CharacterAppearance {
  suitColor: string;
  accentColor: string;
  gearColor: string;
  skinColor: string;
  hairColor: string;
  modelPath?: string;
  hasScarf?: boolean;
  hasVest?: boolean;
  hasBackpack?: boolean;
  hasHelmet?: boolean;
}

export interface CharacterRig {
  root: THREE.Group;
  applyCharacter: (char: CharacterDef | CharacterAppearance) => void;
  updateAnimation: (elapsed: number, state: CharacterAnimState, dt?: number) => void;
  setToolVisible: (visible: boolean) => void;
  getLoadedModelPath: () => string | null;
  dispose: () => void;
}

interface ActiveGltfInstance {
  path: string;
  container: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  currentAction: THREE.AnimationAction | null;
  currentClipKey: string;
}

function normalizeCharacterMesh(
  cloned: THREE.Object3D,
  modelPath: string
): THREE.Group {
  const wrapper = new THREE.Group();

  // Orient forward direction to match game convention (+Z forward)
  if (modelPath.includes('soldier.glb')) {
    cloned.rotation.y = Math.PI;
  } else if (modelPath.includes('cesium_man.glb')) {
    cloned.rotation.y = -Math.PI / 2;
  }
  // robot_hero.glb faces +Z natively

  cloned.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
    }
  });

  wrapper.add(cloned);
  wrapper.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(wrapper);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const targetHeight = modelPath.includes('robot_hero.glb') ? 1.92 : 1.78;
  const scale = size.y > 0.01 ? targetHeight / size.y : 1.0;

  cloned.scale.multiplyScalar(scale);
  wrapper.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(wrapper);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  // Center XZ on origin and rest feet flush on y = 0
  cloned.position.x -= scaledCenter.x;
  cloned.position.z -= scaledCenter.z;
  cloned.position.y -= scaledBox.min.y;

  return wrapper;
}

function pickClipAction(
  path: string,
  state: CharacterAnimState,
  actions: Map<string, THREE.AnimationAction>
): { key: string; action: THREE.AnimationAction } | null {
  const tryNames = (names: string[]) => {
    for (const n of names) {
      const a = actions.get(n);
      if (a) return { key: n, action: a };
    }
    return null;
  };

  if (path.includes('robot_hero.glb')) {
    if (state === 'sprint' || state === 'run') return tryNames(['Running', 'Walking', 'Idle']);
    if (state === 'walk') return tryNames(['Walking', 'Running', 'Idle']);
    if (state === 'jump') return tryNames(['Jump', 'WalkJump', 'Idle']);
    if (state === 'crouch') return tryNames(['Sitting', 'Idle']);
    if (state === 'aim') return tryNames(['Punch', 'Standing', 'Idle']);
    return tryNames(['Idle', 'Standing']);
  }

  if (path.includes('soldier.glb')) {
    if (state === 'sprint' || state === 'run') return tryNames(['Run', 'Walk', 'Idle']);
    if (state === 'walk') return tryNames(['Walk', 'Run', 'Idle']);
    if (state === 'jump') return tryNames(['Run', 'Idle']);
    if (state === 'crouch') return tryNames(['Idle']);
    if (state === 'aim') return tryNames(['Idle', 'Walk']);
    return tryNames(['Idle', 'Walk']);
  }

  // cesium_man.glb has a single walk cycle animation clip
  const first = actions.entries().next();
  if (!first.done) {
    return { key: first.value[0], action: first.value[1] };
  }
  return null;
}

export function createCharacterModel(initialChar: CharacterDef | CharacterAppearance): CharacterRig {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  let disposed = false;
  let loadRequestToken = 0;
  let activeGltf: ActiveGltfInstance | null = null;
  let lastElapsed = 0;

  const gTrack = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const mTrack = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // --- Lightweight Stand-In Rig (hidden automatically as soon as real GLB finishes decoding) ---
  const fallbackGroup = new THREE.Group();
  root.add(fallbackGroup);

  const suitMat = mTrack(
    new THREE.MeshStandardMaterial({ color: initialChar.suitColor, roughness: 0.78, metalness: 0.06 })
  );
  const pantsMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialChar.suitColor).multiplyScalar(0.76),
      roughness: 0.84,
      metalness: 0.04,
    })
  );
  const accentMat = mTrack(
    new THREE.MeshStandardMaterial({ color: initialChar.accentColor, roughness: 0.56, metalness: 0.25 })
  );
  const gearMat = mTrack(
    new THREE.MeshStandardMaterial({ color: initialChar.gearColor, roughness: 0.68, metalness: 0.28 })
  );
  const skinMat = mTrack(
    new THREE.MeshStandardMaterial({ color: initialChar.skinColor, roughness: 0.62, metalness: 0.03 })
  );

  const hips = new THREE.Group();
  hips.position.set(0, 0.94, 0);
  fallbackGroup.add(hips);

  const torso = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.18, 0.14, 0.52, 10)), suitMat);
  torso.position.set(0, 0.28, 0);
  torso.castShadow = true;
  hips.add(torso);

  const head = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.115, 10, 8)), skinMat);
  head.position.set(0, 0.68, 0);
  head.castShadow = true;
  hips.add(head);

  const armL = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.045, 0.04, 0.52, 6)), suitMat);
  armL.position.set(0.23, 0.2, 0);
  hips.add(armL);
  const armR = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.045, 0.04, 0.52, 6)), suitMat);
  armR.position.set(-0.23, 0.2, 0);
  hips.add(armR);

  const legL = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.065, 0.05, 0.86, 6)), pantsMat);
  legL.position.set(0.1, -0.46, 0);
  hips.add(legL);
  const legR = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.065, 0.05, 0.86, 6)), pantsMat);
  legR.position.set(-0.1, -0.46, 0);
  hips.add(legR);

  // Subtle shoulder indicator badge on fallback
  const badge = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.22, 0.08, 0.22)), accentMat);
  badge.position.set(0, 0.44, 0);
  hips.add(badge);

  // Optional tool prop visible when on-foot with weapon active
  const toolGroup = new THREE.Group();
  toolGroup.position.set(-0.26, 1.15, 0.28);
  const toolBody = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.045, 0.075, 0.3)), gearMat);
  toolGroup.add(toolBody);
  const toolBarrel = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.016, 0.018, 0.24, 6)), accentMat);
  toolBarrel.rotation.x = Math.PI / 2;
  toolBarrel.position.set(0, 0.025, 0.22);
  toolGroup.add(toolBarrel);
  toolGroup.visible = false;
  root.add(toolGroup);

  const clearGltfInstance = () => {
    if (!activeGltf) return;
    activeGltf.mixer.stopAllAction();
    root.remove(activeGltf.container);
    activeGltf = null;
  };

  const mountGltfAsync = (modelPath: string, accentHex: string) => {
    if (!modelPath.startsWith('/assets/')) return;
    if (activeGltf && activeGltf.path === modelPath) return;

    const myToken = ++loadRequestToken;
    loadLocalGltf(modelPath).then((gltf) => {
      if (disposed || myToken !== loadRequestToken || !gltf) return;

      clearGltfInstance();

      const cloned = cloneSkinnedGltf(gltf);
      const container = normalizeCharacterMesh(cloned, modelPath);

      // Tint visor/accent subtly if robot_hero or soldier variant needs quick team read
      if (modelPath.includes('robot_hero.glb')) {
        cloned.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            const mat = mesh.material as THREE.MeshStandardMaterial;
            if (mat && mat.name && /main/i.test(mat.name)) {
              const copy = mat.clone();
              copy.color.lerp(new THREE.Color(accentHex), 0.38);
              mesh.material = copy;
              mTrack(copy);
            }
          }
        });
      }

      const mixer = new THREE.AnimationMixer(cloned);
      const actions = new Map<string, THREE.AnimationAction>();
      for (const clip of gltf.animations) {
        const action = mixer.clipAction(clip);
        action.enabled = true;
        actions.set(clip.name, action);
      }

      const initialPick = pickClipAction(modelPath, 'idle', actions);
      let currentAction: THREE.AnimationAction | null = null;
      let currentClipKey = '';
      if (initialPick) {
        initialPick.action.play();
        currentAction = initialPick.action;
        currentClipKey = initialPick.key;
      }

      activeGltf = {
        path: modelPath,
        container,
        mixer,
        actions,
        currentAction,
        currentClipKey,
      };

      root.add(container);
      fallbackGroup.visible = false;
    });
  };

  const applyCharacter = (char: CharacterDef | CharacterAppearance) => {
    suitMat.color.set(char.suitColor);
    pantsMat.color.set(new THREE.Color(char.suitColor).multiplyScalar(0.76));
    accentMat.color.set(char.accentColor);
    gearMat.color.set(char.gearColor);
    skinMat.color.set(char.skinColor);

    const modelPath = char.modelPath ?? '/assets/characters/soldier.glb';
    mountGltfAsync(modelPath, char.accentColor);
  };

  applyCharacter(initialChar);

  return {
    root,
    applyCharacter,
    getLoadedModelPath() {
      return activeGltf ? activeGltf.path : null;
    },
    setToolVisible(visible: boolean) {
      toolGroup.visible = visible;
    },
    updateAnimation(elapsed, state, dtArg) {
      const dt =
        dtArg !== undefined
          ? Math.min(0.1, Math.max(0.001, dtArg))
          : Math.min(0.1, Math.max(0.001, elapsed - lastElapsed || 0.016));
      lastElapsed = elapsed;

      if (activeGltf) {
        const picked = pickClipAction(activeGltf.path, state, activeGltf.actions);
        if (picked && picked.key !== activeGltf.currentClipKey) {
          picked.action.reset();
          picked.action.play();
          if (activeGltf.currentAction) {
            activeGltf.currentAction.crossFadeTo(picked.action, 0.2, false);
          }
          activeGltf.currentAction = picked.action;
          activeGltf.currentClipKey = picked.key;
        }

        // Modulate playback rate for cesium_man single walk clip so idle feels calm & sprint feels brisk
        if (activeGltf.currentAction) {
          if (activeGltf.path.includes('cesium_man.glb')) {
            activeGltf.currentAction.timeScale =
              state === 'sprint'
                ? 1.9
                : state === 'run'
                ? 1.5
                : state === 'walk'
                ? 1.0
                : state === 'idle'
                ? 0.14
                : 0.7;
          } else {
            activeGltf.currentAction.timeScale =
              state === 'sprint' ? 1.42 : state === 'run' ? 1.15 : state === 'walk' ? 1.0 : 1.0;
          }
        }

        activeGltf.mixer.update(dt);
        // Subtle crouch compression on rigs lacking a dedicated crouch clip
        if (state === 'crouch' && !activeGltf.path.includes('robot_hero.glb')) {
          activeGltf.container.scale.y = THREE.MathUtils.damp(
            activeGltf.container.scale.y,
            0.78,
            10,
            dt
          );
        } else {
          activeGltf.container.scale.y = THREE.MathUtils.damp(
            activeGltf.container.scale.y,
            1.0,
            10,
            dt
          );
        }
        return;
      }

      // Fallback stand-in animation before GLB resolves
      if (state === 'run' || state === 'sprint') {
        const p = elapsed * (state === 'sprint' ? 12.5 : 10);
        hips.position.y = 0.92 + Math.abs(Math.sin(p)) * 0.05;
        legL.rotation.x = Math.sin(p) * 0.65;
        legR.rotation.x = -Math.sin(p) * 0.65;
        armL.rotation.x = -Math.sin(p) * 0.55;
        armR.rotation.x = Math.sin(p) * 0.55;
      } else if (state === 'walk') {
        const p = elapsed * 6.2;
        hips.position.y = 0.93 + Math.abs(Math.sin(p)) * 0.03;
        legL.rotation.x = Math.sin(p) * 0.42;
        legR.rotation.x = -Math.sin(p) * 0.42;
        armL.rotation.x = -Math.sin(p) * 0.34;
        armR.rotation.x = Math.sin(p) * 0.34;
      } else if (state === 'crouch') {
        hips.position.y = 0.66;
      } else {
        hips.position.y = 0.94 + Math.sin(elapsed * 2.0) * 0.012;
        legL.rotation.x = 0;
        legR.rotation.x = 0;
        armL.rotation.x = 0;
        armR.rotation.x = 0;
      }
    },
    dispose() {
      disposed = true;
      loadRequestToken++;
      clearGltfInstance();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
