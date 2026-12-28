import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ASSET_PATHS, cloneSkinnedGltf, loadLocalGltf } from '../assets/assetLoader';
import { createProceduralTextures, type ProceduralTextureSet } from '../assets/proceduralTextures';
import { InputManager, type OnFootInputSample } from '../controls/inputManager';
import { createAtmosphere, type AtmosphereSystem } from '../environment/atmosphere';
import { createDesertWorld, type DesertWorld } from '../environment/desertWorld';
import { createBuggyModel, type BuggyRig } from '../vehicles/buggyModel';
import { createCharacterModel, type CharacterRig } from '../vehicles/characterModel';
import { createDustSystem, type DustSystem } from '../vehicles/dustSystem';
import { createTireTrackSystem, type TireTrackSystem } from '../vehicles/tireTracks';
import {
  createActionState,
  stepActionSystem,
  type ActionSystemState,
} from './actionSystem';
import { SoundEngine } from './audio';
import { CHARACTERS } from './characters';
import {
  computeLoadoutStats,
  DEFAULT_LOADOUT,
  GRAPHICS_PRESETS,
  isSoftwareWebGL,
  VEHICLE_SPEC,
} from './constants';
import { WORLD_MAPS } from './maps';
import { createNpcSystem, type NpcSystem } from './npcSystem';
import {
  createInitialVehicleState,
  FIXED_PHYSICS_DT,
  recoverVehicle,
  stepVehiclePhysics,
  type VehiclePhysicsState,
} from './physics';
import {
  createPostProcessingPipeline,
  type PostProcessingPipeline,
} from './postProcessing';
import {
  evaluateNewUnlocks,
  isMapUnlocked,
  loadProgression,
  recordBestTimeKey,
  saveProgression,
} from './progression';
import {
  buildTerrainHeightfield,
  groundHeightAt,
  setActiveHeightfield,
  setActiveTerrainMap,
  type TerrainHeightfield,
} from './terrainMath';
import {
  createTrafficSystem,
  normalizeUtilityTruck,
  type TrafficSystem,
} from './trafficSystem';
import type {
  BuggyLoadout,
  CameraMode,
  CharacterAnimState,
  CharacterId,
  ControlSettings,
  DefeatReason,
  GamePhase,
  GraphicsQuality,
  HudSnapshot,
  InputState,
  LoadoutStats,
  MapId,
  PlayerControlMode,
  PlayModeId,
  ProgressionState,
  RadioStationId,
  SuperheroAbilityId,
  VehicleId,
  WorldMapDef,
} from './types';

const _camDesired = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _camCurrentPos = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3();
const _slopeVec = new THREE.Vector3(0, 1, 0);
const _inputSample: InputState = {
  throttle: 0,
  brake: 0,
  steerLeft: 0,
  steerRight: 0,
  boost: false,
};
const _footSample: OnFootInputSample = {
  moveX: 0,
  moveY: 0,
  sprint: false,
  jump: false,
  crouch: false,
  aim: false,
  fire: false,
};
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _tracerStart = new THREE.Vector3();
const _tracerEnd = new THREE.Vector3();

const CONTROLS_STORAGE_KEY = 'desert_outrun_controls_v1';
const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  touchSensitivity: 1.0,
  joystickScale: 1.0,
  buttonScale: 1.0,
  buttonOpacity: 0.85,
};

function loadControlSettings(): ControlSettings {
  try {
    const raw = localStorage.getItem(CONTROLS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONTROL_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ControlSettings>;
    return {
      touchSensitivity: Math.max(0.6, Math.min(1.6, Number(parsed.touchSensitivity) || 1.0)),
      joystickScale: Math.max(0.8, Math.min(1.4, Number(parsed.joystickScale) || 1.0)),
      buttonScale: Math.max(0.85, Math.min(1.25, Number(parsed.buttonScale) || 1.0)),
      buttonOpacity: Math.max(0.45, Math.min(1.0, Number(parsed.buttonOpacity) || 0.85)),
    };
  } catch {
    return { ...DEFAULT_CONTROL_SETTINGS };
  }
}

function saveControlSettings(settings: ControlSettings): void {
  try {
    localStorage.setItem(CONTROLS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export interface GameEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onToggleMap?: () => void;
  onWebGLContextLost?: () => void;
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: GameEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private fog: THREE.FogExp2;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private isSoftGl: boolean;
  private envMapTex: THREE.Texture | null = null;

  private progression: ProgressionState;
  private activeMap: WorldMapDef;
  private heightfield: TerrainHeightfield;
  private playMode: PlayModeId = 'survival';
  private controlMode: PlayerControlMode = 'vehicle';

  private textures: ProceduralTextureSet;
  private atmosphere: AtmosphereSystem;
  private world: DesertWorld;
  private buggy: BuggyRig;
  private vehicleId: VehicleId = 'buggy';
  private truckOverlay: THREE.Group | null = null;
  private truckMixer: THREE.AnimationMixer | null = null;
  private truckWheelAction: THREE.AnimationAction | null = null;
  private avatarRig: CharacterRig;
  private npcSystem: NpcSystem;
  private trafficSystem: TrafficSystem;
  private tireTracks: TireTrackSystem;
  private dust: DustSystem;
  private sound: SoundEngine;
  private postPipeline: PostProcessingPipeline;
  public input: InputManager;

  // Brief glowing laser/tracer beam pool for on-foot weapon shots
  private tracerLines: Array<{ mesh: THREE.Line; ttl: number; geo: THREE.BufferGeometry }> = [];
  private tracerMat: THREE.LineBasicMaterial;

  // Original superhero (Volt Mech) ability state & 3D VFX meshes
  private energyShieldTimer = 0;
  private superSpeedTimer = 0;
  private pulseVfxTimer = 0;
  private abilityCooldowns: Record<SuperheroAbilityId, number> = {
    super_jump: 0,
    super_speed: 0,
    energy_shield: 0,
    energy_pulse: 0,
  };
  private shieldMesh: THREE.Mesh;
  private pulseMesh: THREE.Mesh;

  private vehicle: VehiclePhysicsState;
  private actionState: ActionSystemState;
  private loadout: BuggyLoadout = { ...DEFAULT_LOADOUT };
  private loadoutStats: LoadoutStats = computeLoadoutStats(this.loadout);
  private controlSettings: ControlSettings = loadControlSettings();
  private phase: GamePhase = 'title';
  private defeatReason: DefeatReason = null;
  private quality: GraphicsQuality;
  private cameraMode: CameraMode = 'chase';
  private garageOrbitAngle = 0.72;
  private garageDragging = false;
  private garageLastPointerX = 0;

  // On-foot player physics & combat state
  private onFootYaw = 0;
  private onFootPitch = -0.14;
  private playerVy = 0;
  private playerGrounded = true;
  private playerHealth = 100;
  private ammo = 12;
  private readonly magSize = 12;
  private reserveAmmo = 60;
  private reloading = false;
  private reloadTimer = 0;
  private fireCooldown = 0;
  private crouching = false;
  private aiming = false;
  private damageFlash = 0;
  private stormIntensity = 0;
  private npcsDefeated = 0;

  private elapsed = 0;
  private runElapsed = 0;
  private countdownTimer = 0;
  private physicsAccum = 0;
  private stormTimeLeft = 195;
  private stormZ = 285;
  private shakeIntensity = 0;
  private lastTrackX = 0;
  private lastTrackZ = 0;
  private dustTimer = 0;
  private hudEmitTimer = 0;
  private lastEventText = '';
  private lastEventId = 0;
  private outpostMissionStep = 0;
  private onFootFacingYaw = 0;

  private frameId = 0;
  private lastFrameTime = 0;
  private disposed = false;
  private pausedRendering = false;
  private currentPixelRatio = 1;
  private perfSampleAccum = 0;
  private perfSampleFrames = 0;
  private resizeHandler: () => void;
  private contextLostHandler: (e: Event) => void;
  private ptrDownHandler: (e: PointerEvent) => void;
  private ptrMoveHandler: (e: PointerEvent) => void;
  private ptrUpHandler: () => void;

  constructor(
    container: HTMLElement,
    initialQuality: GraphicsQuality,
    callbacks: GameEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.quality = initialQuality;
    this.isSoftGl = isSoftwareWebGL();
    this.progression = loadProgression();

    const startMapId: MapId = isMapUnlocked(this.progression, this.progression.selectedMap)
      ? this.progression.selectedMap
      : 'countryside';
    this.activeMap = WORLD_MAPS[startMapId];
    this.stormTimeLeft = this.activeMap.stormDurationSec;
    this.stormZ = this.activeMap.stormStartZ;

    const preset = GRAPHICS_PRESETS[this.quality];

    // Activate map terrain math & build exact shared triangle heightfield
    setActiveTerrainMap(this.activeMap.id);
    this.heightfield = buildTerrainHeightfield(this.activeMap.id, 1480, preset.terrainSegments);
    setActiveHeightfield(this.heightfield);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftGl && this.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.activeMap.atmosphere.exposure;
    const pr = this.isSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio);
    this.currentPixelRatio = pr;
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = !this.isSoftGl && preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.activeMap.atmosphere.fogDay);
    this.fog = new THREE.FogExp2(
      this.activeMap.atmosphere.fogDay,
      preset.fogDensity * this.activeMap.atmosphere.fogDensityScale
    );
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.35, 1180);

    this.postPipeline = createPostProcessingPipeline(
      this.renderer,
      this.scene,
      this.camera,
      width,
      height,
      this.isSoftGl,
      this.quality
    );

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMapTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMapTex;
    this.scene.environmentIntensity = 0.68;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(
      preset.textureSize,
      Math.min(maxAniso, this.quality === 'low' ? 2 : 8)
    );

    this.atmosphere = createAtmosphere(
      this.textures,
      this.activeMap.atmosphere,
      this.activeMap.stormStartZ
    );
    this.scene.add(this.atmosphere.skyMesh);
    this.scene.add(this.atmosphere.stormGroup);

    this.hemiLight = new THREE.HemisphereLight(
      this.activeMap.atmosphere.hemiSky,
      this.activeMap.atmosphere.hemiGround,
      0.98
    );
    this.hemiLight.position.set(0, 140, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(
      this.activeMap.atmosphere.sunDay,
      this.activeMap.atmosphere.sunIntensity
    );
    this.sunLight.position.copy(this.atmosphere.sunDirection).multiplyScalar(150);
    this.sunLight.castShadow = !this.isSoftGl && preset.shadows;
    this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    const sd = 48;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 300;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(this.activeMap.atmosphere.rimColor, 0.45);
    this.rimLight.position.set(50, 30, 80);
    this.scene.add(this.rimLight);

    this.world = createDesertWorld(this.textures, preset, this.activeMap, this.heightfield);
    this.scene.add(this.world.root);

    this.buggy = createBuggyModel(this.textures);
    this.buggy.applyLoadout(this.loadout);
    this.scene.add(this.buggy.root);

    this.vehicleId = this.progression.selectedVehicle === 'truck' ? 'truck' : 'buggy';
    this.loadTruckOverlayAsync();

    this.avatarRig = createCharacterModel(CHARACTERS[this.progression.selectedCharacter]);
    this.avatarRig.root.visible = false;
    this.scene.add(this.avatarRig.root);

    this.npcSystem = createNpcSystem(this.activeMap);
    this.scene.add(this.npcSystem.root);

    this.trafficSystem = createTrafficSystem(this.activeMap, this.world.colliders);
    this.scene.add(this.trafficSystem.root);

    this.tracerMat = new THREE.LineBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.92,
    });

    // Original Volt Mech superhero 3D VFX meshes
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.15, 18, 14),
      new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.24,
        wireframe: true,
        depthWrite: false,
      })
    );
    this.shieldMesh.visible = false;
    this.scene.add(this.shieldMesh);

    this.pulseMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.0, 0.14, 10, 32),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    this.pulseMesh.rotation.x = Math.PI / 2;
    this.pulseMesh.visible = false;
    this.scene.add(this.pulseMesh);

    this.tireTracks = createTireTrackSystem(this.textures, preset.tireTrackCount);
    this.scene.add(this.tireTracks.mesh);

    this.dust = createDustSystem(this.textures, preset.dustPoolSize, preset.ambientWindCount);
    this.scene.add(this.dust.points);
    this.scene.add(this.dust.ambientPoints);

    this.sound = new SoundEngine();

    this.vehicle = createInitialVehicleState(this.activeMap, this.loadoutStats.tireRadiusScale);
    this.actionState = createActionState(this.activeMap);
    this.syncBuggyTransform();
    this.snapCameraForTitle();

    this.input = new InputManager({
      onToggleCamera: () => {
        if (this.phase === 'playing') this.cycleCameraMode();
      },
      onTogglePause: () => {
        if (this.phase === 'playing') this.pause();
        else if (this.phase === 'paused') this.resume();
      },
      onToggleMap: () => {
        if (this.phase === 'playing') this.callbacks.onToggleMap?.();
      },
      onRecover: () => {
        if (this.phase === 'playing') this.recover();
      },
      onUseWeapon: () => {
        if (this.phase === 'playing') this.useWeapon(this.actionState.activeWeaponIndex);
      },
      onEnterExit: () => {
        if (this.phase === 'playing') this.toggleControlMode();
      },
      onInteract: () => {
        if (this.phase === 'playing') this.interactNearest();
      },
      onReload: () => {
        if (this.phase === 'playing') this.reloadWeapon();
      },
      onFire: () => {
        if (this.phase === 'playing' && this.controlMode === 'onfoot') this.fireWeapon();
      },
      onToggleCrouch: () => {
        if (this.phase === 'playing' && this.controlMode === 'onfoot') {
          this.crouching = !this.crouching;
          this.input.setOnFootAction('crouch', this.crouching);
          this.emitHud();
        }
      },
    });
    this.input.attach();

    this.resizeHandler = () => this.handleResize();
    window.addEventListener('resize', this.resizeHandler);

    this.contextLostHandler = (e: Event) => {
      e.preventDefault();
      this.callbacks.onWebGLContextLost?.();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLostHandler);

    this.ptrDownHandler = (e: PointerEvent) => {
      if (this.phase !== 'garage' && this.phase !== 'characters') return;
      this.garageDragging = true;
      this.garageLastPointerX = e.clientX;
    };
    this.ptrMoveHandler = (e: PointerEvent) => {
      if (!this.garageDragging || (this.phase !== 'garage' && this.phase !== 'characters')) return;
      const dx = e.clientX - this.garageLastPointerX;
      this.garageLastPointerX = e.clientX;
      this.garageOrbitAngle -= dx * 0.009;
    };
    this.ptrUpHandler = () => {
      this.garageDragging = false;
    };
    this.renderer.domElement.addEventListener('pointerdown', this.ptrDownHandler);
    window.addEventListener('pointermove', this.ptrMoveHandler);
    window.addEventListener('pointerup', this.ptrUpHandler);

    if (!this.isSoftGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitHud();
    this.lastFrameTime = performance.now();
    this.startLoop();
  }

  private rebuildWorldAndAtmosphere(): void {
    const preset = GRAPHICS_PRESETS[this.quality];
    setActiveTerrainMap(this.activeMap.id);
    this.heightfield = buildTerrainHeightfield(this.activeMap.id, 1480, preset.terrainSegments);
    setActiveHeightfield(this.heightfield);

    this.renderer.toneMappingExposure = this.activeMap.atmosphere.exposure;
    this.scene.background = new THREE.Color(this.activeMap.atmosphere.fogDay);
    this.fog.color.set(this.activeMap.atmosphere.fogDay);
    this.fog.density = preset.fogDensity * this.activeMap.atmosphere.fogDensityScale;
    this.hemiLight.color.set(this.activeMap.atmosphere.hemiSky);
    this.hemiLight.groundColor.set(this.activeMap.atmosphere.hemiGround);
    this.sunLight.color.set(this.activeMap.atmosphere.sunDay);
    this.sunLight.intensity = this.activeMap.atmosphere.sunIntensity;
    this.rimLight.color.set(this.activeMap.atmosphere.rimColor);

    this.scene.remove(this.atmosphere.skyMesh);
    this.scene.remove(this.atmosphere.stormGroup);
    this.atmosphere.dispose();
    this.atmosphere = createAtmosphere(
      this.textures,
      this.activeMap.atmosphere,
      this.activeMap.stormStartZ
    );
    this.scene.add(this.atmosphere.skyMesh);
    this.scene.add(this.atmosphere.stormGroup);

    this.scene.remove(this.world.root);
    this.world.dispose();
    this.world = createDesertWorld(this.textures, preset, this.activeMap, this.heightfield);
    this.scene.add(this.world.root);

    this.scene.remove(this.npcSystem.root);
    this.npcSystem.dispose();
    this.npcSystem = createNpcSystem(this.activeMap);
    this.scene.add(this.npcSystem.root);

    this.scene.remove(this.trafficSystem.root);
    this.trafficSystem.dispose();
    this.trafficSystem = createTrafficSystem(this.activeMap, this.world.colliders);
    this.scene.add(this.trafficSystem.root);

    this.tireTracks.reset();
    this.dust.reset();
    this.actionState = createActionState(this.activeMap);
    this.resetRunState();
    this.snapCameraForTitle();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.postPipeline.setSize(width, height);
    if (this.pausedRendering) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private snapCameraForTitle(): void {
    _camCurrentPos.set(this.vehicle.x + 8.6, this.vehicle.y + 3.4, this.vehicle.z - 9.2);
    _camCurrentLook.set(this.vehicle.x, this.vehicle.y + 1.2, this.vehicle.z + 2);
    this.camera.position.copy(_camCurrentPos);
    this.camera.lookAt(_camCurrentLook);
  }

  public openMaps(): void {
    this.phase = 'maps';
    this.pausedRendering = false;
    this.avatarRig.root.visible = false;
    this.emitHud();
    this.ensureLoopRunning();
  }

  public openCharacters(): void {
    this.phase = 'characters';
    this.pausedRendering = false;
    this.garageOrbitAngle = 0.25;
    this.placeAvatarBesideVehicle();
    this.avatarRig.root.visible = true;
    this.emitHud();
    this.ensureLoopRunning();
  }

  public openGarage(): void {
    this.phase = 'garage';
    this.pausedRendering = false;
    this.avatarRig.root.visible = false;
    this.garageOrbitAngle = 0.68;
    this.emitHud();
    this.ensureLoopRunning();
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.pausedRendering = false;
    this.avatarRig.root.visible = false;
    this.emitHud();
    this.ensureLoopRunning();
  }

  public selectMap(mapId: MapId): void {
    if (!isMapUnlocked(this.progression, mapId)) return;
    if (this.activeMap.id === mapId) {
      this.emitHud();
      return;
    }
    this.activeMap = WORLD_MAPS[mapId];
    this.progression.selectedMap = mapId;
    saveProgression(this.progression);
    this.rebuildWorldAndAtmosphere();
    this.emitHud();
  }

  public toggleUnlockAllFreeRoam(): void {
    this.progression.unlockAllFreeRoam = !this.progression.unlockAllFreeRoam;
    saveProgression(this.progression);
    this.emitHud();
  }

  public setPlayMode(mode: PlayModeId): void {
    this.playMode = mode;
    this.emitHud();
  }

  public selectCharacter(charId: CharacterId): void {
    this.progression.selectedCharacter = charId;
    saveProgression(this.progression);
    this.avatarRig.applyCharacter(CHARACTERS[charId]);
    this.emitHud();
  }

  public setLoadout(loadout: BuggyLoadout): void {
    this.loadout = { ...loadout };
    this.loadoutStats = computeLoadoutStats(this.loadout);
    this.buggy.applyLoadout(this.loadout);
    // Re-seat vehicle height if tire radius changed on idle/garage screens
    if (this.phase !== 'playing') {
      const fresh = createInitialVehicleState(this.activeMap, this.loadoutStats.tireRadiusScale);
      this.vehicle.y = fresh.y;
      this.syncBuggyTransform();
    }
    this.emitHud();
  }

  private loadTruckOverlayAsync(): void {
    loadLocalGltf(ASSET_PATHS.vehUtilityTruck).then((gltf) => {
      if (this.disposed || !gltf) return;
      if (this.truckOverlay) {
        this.buggy.root.remove(this.truckOverlay);
        this.truckMixer?.stopAllAction();
      }
      const cloned = cloneSkinnedGltf(gltf);
      const wrapper = normalizeUtilityTruck(cloned, 5.1);
      wrapper.visible = this.vehicleId === 'truck';
      this.truckOverlay = wrapper;
      this.buggy.root.add(wrapper);

      if (gltf.animations.length > 0) {
        this.truckMixer = new THREE.AnimationMixer(cloned);
        this.truckWheelAction = this.truckMixer.clipAction(gltf.animations[0]);
        this.truckWheelAction.play();
      }
      this.applyVehicleVisualMode();
    });
  }

  private applyVehicleVisualMode(): void {
    const showTruck = this.vehicleId === 'truck' && this.truckOverlay !== null;
    for (const child of this.buggy.root.children) {
      if (child === this.truckOverlay) {
        child.visible = showTruck;
      } else {
        child.visible = !showTruck;
      }
    }
  }

  public setVehicleId(id: VehicleId): void {
    if (this.vehicleId === id) return;
    this.vehicleId = id;
    this.progression.selectedVehicle = id;
    saveProgression(this.progression);
    this.applyVehicleVisualMode();
    this.pushEvent(id === 'truck' ? 'Switched to Utility Truck (GLB)' : 'Switched to Nomad Buggy');
    this.emitHud();
  }

  public triggerAbility(id: SuperheroAbilityId): void {
    if (this.phase !== 'playing') return;
    if ((this.abilityCooldowns[id] ?? 0) > 0) {
      this.pushEvent('Ability recharging');
      this.emitHud();
      return;
    }

    const px = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
    const py = this.controlMode === 'onfoot' ? this.avatarRig.root.position.y : this.vehicle.y;
    const pz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;

    if (id === 'super_jump') {
      this.abilityCooldowns.super_jump = 5;
      if (this.controlMode === 'onfoot') {
        this.playerVy = 13.8;
        this.playerGrounded = false;
      } else {
        this.vehicle.heave = 0.72;
        this.vehicle.pitch = -0.18;
      }
      for (let i = 0; i < 8; i++) {
        this.dust.emit(
          px + (Math.random() - 0.5) * 1.4,
          py + 0.2,
          pz + (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 6,
          2.2 + Math.random() * 2.5,
          (Math.random() - 0.5) * 6,
          1.2,
          0.65
        );
      }
      this.sound.playImpact(0.42);
      this.pushEvent('Super Jump!');
    } else if (id === 'super_speed') {
      this.abilityCooldowns.super_speed = 10;
      this.superSpeedTimer = 5.0;
      this.vehicle.boost = Math.min(100, this.vehicle.boost + 45);
      this.sound.playPickup();
      this.pushEvent('Super Speed active (5s)');
    } else if (id === 'energy_shield') {
      this.abilityCooldowns.energy_shield = 12;
      this.energyShieldTimer = 5.0;
      this.shieldMesh.visible = true;
      this.sound.playPickup();
      this.pushEvent('Energy Shield active (5s)');
    } else if (id === 'energy_pulse') {
      this.abilityCooldowns.energy_pulse = 9;
      this.pulseVfxTimer = 0.65;
      this.pulseMesh.position.set(px, py + 1.0, pz);
      this.pulseMesh.scale.setScalar(1);
      this.pulseMesh.visible = true;
      const stunned = this.npcSystem.stunNearbyRaiders(px, pz, 55);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
      this.sound.playImpact(0.65);
      this.pushEvent(stunned > 0 ? `Energy Pulse stunned ${stunned} raider(s)!` : 'Energy Pulse discharged');
    }
    this.emitHud();
  }

  public recover(): void {
    if (this.phase !== 'playing') return;
    recoverVehicle(
      this.vehicle,
      this.activeMap,
      this.world.colliders,
      this.loadoutStats.tireRadiusScale
    );
    this.physicsAccum = 0;
    this.shakeIntensity = 0;
    this.syncBuggyTransform();
    this.pushEvent('Vehicle recovered onto clear ground');
    this.emitHud();
  }

  public setControlSettings(next: ControlSettings): void {
    this.controlSettings = {
      touchSensitivity: Math.max(0.6, Math.min(1.6, next.touchSensitivity)),
      joystickScale: Math.max(0.8, Math.min(1.4, next.joystickScale ?? 1.0)),
      buttonScale: Math.max(0.85, Math.min(1.25, next.buttonScale)),
      buttonOpacity: Math.max(0.45, Math.min(1.0, next.buttonOpacity ?? 0.85)),
    };
    saveControlSettings(this.controlSettings);
    this.emitHud();
  }

  public setRadioStation(station: RadioStationId): void {
    this.sound.unlock();
    this.sound.setRadioStation(station);
    this.pushEvent(
      station === 'off'
        ? 'Radio off'
        : station === 'synthwave'
        ? 'Radio: Synth-Wave Outrun'
        : 'Radio: Desert Acoustic'
    );
    this.emitHud();
  }

  public cycleRadioStation(): void {
    const order: RadioStationId[] = ['off', 'synthwave', 'acoustic'];
    const next = order[(order.indexOf(this.sound.getRadioStation()) + 1) % order.length];
    this.setRadioStation(next);
  }

  public toggleControlMode(): void {
    if (this.phase !== 'playing') return;
    if (this.controlMode === 'vehicle') {
      this.controlMode = 'onfoot';
      this.input.setControlMode('onfoot');
      this.vehicle.vx = 0;
      this.vehicle.vz = 0;
      this.vehicle.forwardSpeed = 0;
      this.crouching = false;
      this.aiming = false;
      this.playerVy = 0;
      this.playerGrounded = true;
      this.onFootYaw = this.vehicle.yaw;
      this.onFootFacingYaw = this.vehicle.yaw;
      this.onFootPitch = -0.14;
      this.placeAvatarBesideVehicle();
      this.avatarRig.setToolVisible(true);
      this.avatarRig.root.visible = true;
      this.pushEvent('On foot — E to interact · F to enter vehicle');
    } else {
      this.controlMode = 'vehicle';
      this.input.setControlMode('vehicle');
      this.crouching = false;
      this.aiming = false;
      this.avatarRig.root.visible = false;
      this.pushEvent('Entered vehicle');
    }
    this.emitHud();
  }

  public fireWeapon(): void {
    if (this.phase !== 'playing' || this.controlMode !== 'onfoot') return;
    if (this.reloading || this.fireCooldown > 0) return;
    if (this.ammo <= 0) {
      this.reloadWeapon();
      return;
    }

    this.sound.unlock();
    this.sound.playShot();
    this.ammo--;
    this.fireCooldown = 0.22;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);

    // Raycast forward from camera center (or player facing)
    this.camera.getWorldPosition(_rayOrigin);
    this.camera.getWorldDirection(_rayDir);
    _rayDir.normalize();

    const hit = this.npcSystem.applyDamageAtRay(_rayOrigin, _rayDir, 85, 34);
    const ap = this.avatarRig.root.position;
    _tracerStart.set(ap.x, ap.y + (this.crouching ? 0.92 : 1.32), ap.z);
    if (hit) {
      _tracerEnd.copy(hit.hitPos);
      for (let i = 0; i < 6; i++) {
        this.dust.emit(
          hit.hitPos.x,
          hit.hitPos.y,
          hit.hitPos.z,
          (Math.random() - 0.5) * 6,
          1.2 + Math.random() * 2.5,
          (Math.random() - 0.5) * 6,
          0.95,
          0.55
        );
      }
      if (hit.defeated) {
        this.npcsDefeated++;
        this.pushEvent(`${hit.hitNpc.name} neutralized`);
      } else {
        this.pushEvent(`Hit ${hit.hitNpc.name} (${Math.round(hit.hitNpc.hp)} HP)`);
      }
    } else {
      _tracerEnd.copy(_rayOrigin).addScaledVector(_rayDir, 55);
    }

    this.spawnTracer(_tracerStart, _tracerEnd);
    if (this.ammo === 0 && this.reserveAmmo > 0) {
      this.reloadWeapon();
    }
    this.emitHud();
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const line = new THREE.Line(geo, this.tracerMat);
    this.scene.add(line);
    this.tracerLines.push({ mesh: line, ttl: 0.085, geo });
  }

  public reloadWeapon(): void {
    if (this.phase !== 'playing' || this.controlMode !== 'onfoot') return;
    if (this.reloading || this.ammo >= this.magSize || this.reserveAmmo <= 0) return;
    this.sound.unlock();
    this.sound.playReload();
    this.reloading = true;
    this.reloadTimer = 1.25;
    this.pushEvent('Reloading...');
    this.emitHud();
  }

  public interactNearest(): void {
    if (this.phase !== 'playing' || this.controlMode !== 'onfoot') return;
    const ap = this.avatarRig.root.position;
    const npc = this.npcSystem.findNearestInteractable(ap.x, ap.z, 6.2);
    if (npc) {
      this.sound.playPickup();
      if (this.activeMap.id === 'countryside' && npc.id === 'npc-mission' && this.outpostMissionStep <= 1) {
        this.outpostMissionStep = 2;
        this.pushEvent('Mission updated: Recover Intel Crate inside Storage Bay');
      } else if (npc.category === 'survivor' && this.playerHealth < 100) {
        this.playerHealth = Math.min(100, this.playerHealth + 20);
        this.reserveAmmo = Math.min(120, this.reserveAmmo + 12);
        this.pushEvent(`${npc.name}: "${npc.dialogue}" (+20 HP, +12 Ammo)`);
      } else {
        this.pushEvent(`${npc.name}: "${npc.dialogue}"`);
      }
      this.emitHud();
      return;
    }
    this.collectNearest();
  }

  public collectNearest(): void {
    if (this.phase !== 'playing') return;
    const px = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
    const pz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
    const activeChar = CHARACTERS[this.progression.selectedCharacter];

    for (const fv of this.world.fuelVisuals) {
      if (fv.collected) continue;
      if (Math.hypot(px - fv.x, pz - fv.z) < 6.0) {
        fv.collected = true;
        fv.group.visible = false;
        this.vehicle.fuel = Math.min(100, this.vehicle.fuel + VEHICLE_SPEC.fuelPickupAmount);
        this.vehicle.boost = Math.min(100, this.vehicle.boost + VEHICLE_SPEC.boostPickupAmount);
        this.progression.totalFuelCollected++;
        evaluateNewUnlocks(this.progression);
        saveProgression(this.progression);
        this.sound.playPickup();
        this.pushEvent(`Fuel recovered · ${fv.label}`);
        this.emitHud();
        return;
      }
    }

    for (const sv of this.world.supplyVisuals) {
      if (sv.collected) continue;
      if (Math.hypot(px - sv.x, pz - sv.z) < 5.5) {
        sv.collected = true;
        sv.group.visible = false;
        this.vehicle.fuel = Math.min(100, this.vehicle.fuel + VEHICLE_SPEC.supplyFuelAmount);
        this.vehicle.health = Math.min(
          100,
          this.vehicle.health + VEHICLE_SPEC.supplyHealAmount + activeChar.repairBonus
        );
        this.playerHealth = Math.min(100, this.playerHealth + 35);
        this.reserveAmmo = Math.min(120, this.reserveAmmo + 24);
        this.vehicle.boost = Math.min(100, this.vehicle.boost + VEHICLE_SPEC.supplyBoostAmount);
        this.sound.playPickup();
        this.pushEvent(`Supply cache · ${sv.label} (+Ammo/Med)`);
        this.emitHud();
        return;
      }
    }
  }

  public useWeapon(index: number): void {
    if (this.phase !== 'playing') return;
    const item = this.actionState.weapons[index];
    if (!item) return;
    this.actionState.activeWeaponIndex = index;
    if ((this.actionState.cooldowns[item.id] ?? 0) > 0) {
      this.pushEvent(`${item.shortName} recharging`);
      this.emitHud();
      return;
    }
    if (item.charges <= 0) {
      this.pushEvent(`No ${item.shortName} charges left`);
      this.emitHud();
      return;
    }

    const activeChar = CHARACTERS[this.progression.selectedCharacter];
    item.charges--;
    this.actionState.cooldowns[item.id] = item.cooldownSec;

    if (item.id === 'wrench') {
      const heal = 25 + activeChar.repairBonus;
      this.vehicle.health = Math.min(100, this.vehicle.health + heal);
      this.playerHealth = Math.min(100, this.playerHealth + 25);
      this.sound.playPickup();
      this.pushEvent(`Repaired +${heal}% hull & medkit`);
    } else if (item.id === 'flare') {
      for (let i = 0; i < 8; i++) {
        this.dust.emit(
          this.vehicle.x,
          this.vehicle.y + 3.2,
          this.vehicle.z,
          (Math.random() - 0.5) * 4,
          6 + Math.random() * 4,
          (Math.random() - 0.5) * 4,
          1.2,
          1.2
        );
      }
      this.pushEvent('Signal flare launched');
    } else if (item.id === 'emp') {
      const px = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
      const pz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
      const stalled = this.npcSystem.stunNearbyRaiders(px, pz, 95);
      this.sound.playImpact(0.45);
      this.pushEvent(stalled > 0 ? `EMP stunned ${stalled} raider(s)` : 'EMP pulse discharged');
    } else if (item.id === 'scanner') {
      const info = this.getNearestObjectiveInfo();
      this.pushEvent(
        info.dist > 0 ? `Scan: ${info.label} (${Math.round(info.dist)}m)` : 'Sector clear'
      );
    }
    this.emitHud();
  }

  private placeAvatarBesideVehicle(): void {
    const sinY = Math.sin(this.vehicle.yaw);
    const cosY = Math.cos(this.vehicle.yaw);
    // Stand neatly 2.25m to the driver's left side on exact terrain height
    const ax = this.vehicle.x + cosY * 2.25;
    const az = this.vehicle.z - sinY * 2.25;
    const ay = groundHeightAt(ax, az);
    this.avatarRig.root.position.set(ax, ay, az);
    this.avatarRig.root.rotation.y = this.vehicle.yaw;
  }

  public startGame(): void {
    this.sound.unlock();
    this.controlMode = 'vehicle';
    this.avatarRig.root.visible = false;
    this.resetRunState();

    const needsCountdown =
      this.playMode === 'time_trial' || this.playMode === 'checkpoint_race';
    this.phase = needsCountdown ? 'countdown' : 'playing';
    this.countdownTimer = needsCountdown ? 3.0 : 0;
    this.pausedRendering = false;
    this.lastFrameTime = performance.now();

    _camCurrentPos.set(
      this.vehicle.x - Math.sin(this.vehicle.yaw) * 10.2,
      this.vehicle.y + 4.1,
      this.vehicle.z - Math.cos(this.vehicle.yaw) * 10.2
    );
    _camCurrentLook.set(this.vehicle.x, this.vehicle.y + 1.3, this.vehicle.z);
    this.camera.position.copy(_camCurrentPos);
    this.camera.lookAt(_camCurrentLook);

    const introText =
      this.playMode === 'freeroam'
        ? `Free roam · ${this.activeMap.name}`
        : this.playMode === 'survival'
        ? `Recover 5 fuel containers · ${this.activeMap.name}`
        : `Clear ${this.world.checkpointVisuals.length} checkpoints · ${this.activeMap.name}`;
    this.pushEvent(introText);
    this.emitHud();
    this.ensureLoopRunning();
  }

  public restart(): void {
    this.startGame();
  }

  public pause(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.pausedRendering = true;
    this.input.clearTouch();
    this.sound.update({ active: false, speedRatio: 0, boosting: false, stormProximity: 0 });
    this.cancelLoop();
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
  }

  public resume(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.pausedRendering = false;
    this.lastFrameTime = performance.now();
    this.emitHud();
    this.ensureLoopRunning();
  }

  public cycleCameraMode(): void {
    const order: CameraMode[] = ['chase', 'far', 'hood'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.emitHud();
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.setMuted(!this.sound.isMuted());
    this.emitHud();
  }

  public setQuality(q: GraphicsQuality): void {
    if (this.quality === q) return;
    this.quality = q;
    const preset = GRAPHICS_PRESETS[q];
    const pr = this.isSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio);
    this.currentPixelRatio = pr;
    this.perfSampleAccum = 0;
    this.perfSampleFrames = 0;
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = !this.isSoftGl && preset.shadows;
    this.sunLight.castShadow = !this.isSoftGl && preset.shadows;
    this.postPipeline.setQuality(q);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const oldTex = this.textures;
    this.textures = createProceduralTextures(
      preset.textureSize,
      Math.min(maxAniso, q === 'low' ? 2 : 8)
    );

    this.heightfield = buildTerrainHeightfield(this.activeMap.id, 1480, preset.terrainSegments);
    setActiveHeightfield(this.heightfield);

    this.scene.remove(this.atmosphere.skyMesh);
    this.scene.remove(this.atmosphere.stormGroup);
    this.atmosphere.dispose();
    this.atmosphere = createAtmosphere(
      this.textures,
      this.activeMap.atmosphere,
      this.activeMap.stormStartZ
    );
    this.scene.add(this.atmosphere.skyMesh);
    this.scene.add(this.atmosphere.stormGroup);

    this.scene.remove(this.world.root);
    this.world.dispose();
    this.world = createDesertWorld(this.textures, preset, this.activeMap, this.heightfield);
    this.scene.add(this.world.root);

    this.scene.remove(this.buggy.root);
    this.buggy.dispose();
    this.truckOverlay = null;
    this.truckMixer = null;
    this.truckWheelAction = null;
    this.buggy = createBuggyModel(this.textures);
    this.buggy.applyLoadout(this.loadout);
    this.scene.add(this.buggy.root);
    this.loadTruckOverlayAsync();

    // Re-seat vehicle vertically onto the updated terrain resolution
    const fresh = createInitialVehicleState(this.activeMap, this.loadoutStats.tireRadiusScale);
    if (this.phase === 'title' || this.phase === 'maps' || this.phase === 'characters' || this.phase === 'garage') {
      this.vehicle.y = fresh.y;
    } else {
      recoverVehicle(this.vehicle, this.activeMap, this.world.colliders, this.loadoutStats.tireRadiusScale);
    }
    this.syncBuggyTransform();

    this.scene.remove(this.tireTracks.mesh);
    this.tireTracks.dispose();
    this.tireTracks = createTireTrackSystem(this.textures, preset.tireTrackCount);
    this.scene.add(this.tireTracks.mesh);

    this.scene.remove(this.dust.points);
    this.scene.remove(this.dust.ambientPoints);
    this.dust.dispose();
    this.dust = createDustSystem(this.textures, preset.dustPoolSize, preset.ambientWindCount);
    this.scene.add(this.dust.points);
    this.scene.add(this.dust.ambientPoints);

    oldTex.dispose();

    if (this.pausedRendering) {
      this.renderer.render(this.scene, this.camera);
    }
    this.emitHud();
  }

  private resetRunState(): void {
    this.vehicle = createInitialVehicleState(this.activeMap, this.loadoutStats.tireRadiusScale);
    this.world.resetPickups();
    this.actionState = createActionState(this.activeMap);
    this.npcSystem.resetAll();
    this.tireTracks.reset();
    this.dust.reset();
    this.input.setControlMode('vehicle');
    this.controlMode = 'vehicle';
    this.playerHealth = 100;
    this.ammo = this.magSize;
    this.reserveAmmo = 60;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.crouching = false;
    this.aiming = false;
    this.damageFlash = 0;
    this.npcsDefeated = 0;
    this.playerVy = 0;
    this.playerGrounded = true;
    this.energyShieldTimer = 0;
    this.superSpeedTimer = 0;
    this.pulseVfxTimer = 0;
    this.abilityCooldowns = {
      super_jump: 0,
      super_speed: 0,
      energy_shield: 0,
      energy_pulse: 0,
    };
    this.shieldMesh.visible = false;
    this.pulseMesh.visible = false;
    this.defeatReason = null;
    this.runElapsed = 0;
    this.physicsAccum = 0;
    this.stormTimeLeft = this.activeMap.stormDurationSec;
    this.stormZ = this.activeMap.stormStartZ;
    this.shakeIntensity = 0;
    this.lastTrackX = this.vehicle.x;
    this.lastTrackZ = this.vehicle.z;
    this.outpostMissionStep = 0;
    this.syncBuggyTransform();
  }

  private pushEvent(text: string): void {
    this.lastEventText = text;
    this.lastEventId++;
  }

  private syncBuggyTransform(): void {
    this.buggy.root.position.set(this.vehicle.x, this.vehicle.y, this.vehicle.z);
    this.buggy.root.rotation.set(0, this.vehicle.yaw, 0);
    this.buggy.updateVisuals({
      steerAngle: this.vehicle.steerAngle,
      wheelSpin: this.vehicle.wheelSpin,
      suspOffsets: this.vehicle.suspOffsets,
      pitch: this.vehicle.pitch,
      roll: this.vehicle.roll,
      heave: this.vehicle.heave,
      braking: this.vehicle.braking,
      boosting: this.vehicle.boosting,
      groundClearance: this.vehicle.groundClearance,
      elapsed: this.elapsed,
    });
    // Mirror terrain pitch/roll/heave onto the real utility_truck GLB wrapper so suspension looks grounded & lively
    if (this.truckOverlay && this.truckOverlay.visible) {
      this.truckOverlay.position.y = Math.max(-0.08, this.vehicle.heave * 0.65);
      this.truckOverlay.rotation.x = this.vehicle.pitch * 0.85;
      this.truckOverlay.rotation.z = this.vehicle.roll * 0.85;
    }
  }

  private updateSunShadowAnchor(): void {
    const sx = this.vehicle.x;
    const sz = this.vehicle.z;
    this.sunLight.target.position.set(sx, this.vehicle.y, sz);
    this.sunLight.position.set(
      sx + this.atmosphere.sunDirection.x * 120,
      this.vehicle.y + this.atmosphere.sunDirection.y * 120,
      sz + this.atmosphere.sunDirection.z * 120
    );
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title' || this.phase === 'maps') {
      const angle = this.elapsed * 0.18 + 0.55;
      const dist = 11.4;
      _camDesired.set(
        this.vehicle.x + Math.sin(angle) * dist,
        this.vehicle.y + 3.15 + Math.sin(this.elapsed * 0.35) * 0.4,
        this.vehicle.z + Math.cos(angle) * dist
      );
      _camLookTarget.set(this.vehicle.x, this.vehicle.y + 1.15, this.vehicle.z - 2.0);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-3.0 * dt));
      this.camera.lookAt(_camLookTarget);
      if (Math.abs(this.camera.fov - 50) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 4, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.phase === 'characters') {
      if (!this.garageDragging) {
        this.garageOrbitAngle += dt * 0.25;
      }
      const ap = this.avatarRig.root.position;
      const dist = 3.2;
      _camDesired.set(
        ap.x + Math.sin(this.garageOrbitAngle) * dist,
        ap.y + 1.35,
        ap.z + Math.cos(this.garageOrbitAngle) * dist
      );
      _camLookTarget.set(ap.x, ap.y + 0.98, ap.z);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-7.0 * dt));
      this.camera.lookAt(_camLookTarget);
      if (Math.abs(this.camera.fov - 42) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 42, 5, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.phase === 'garage') {
      if (!this.garageDragging) {
        this.garageOrbitAngle += dt * 0.16;
      }
      const dist = 7.4;
      _camDesired.set(
        this.vehicle.x + Math.sin(this.garageOrbitAngle) * dist,
        this.vehicle.y + 2.35,
        this.vehicle.z + Math.cos(this.garageOrbitAngle) * dist
      );
      _camLookTarget.set(this.vehicle.x, this.vehicle.y + 1.0, this.vehicle.z);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-6.5 * dt));
      this.camera.lookAt(_camLookTarget);
      if (Math.abs(this.camera.fov - 44) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 44, 5, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.controlMode === 'onfoot') {
      const ap = this.avatarRig.root.position;
      const sinY = Math.sin(this.onFootYaw);
      const cosY = Math.cos(this.onFootYaw);
      const rightX = -cosY;
      const rightZ = sinY;
      // Over-the-shoulder tactical third-person camera with terrain & building clipping prevention
      const shoulderOffset = this.aiming ? 0.72 : 0.56;
      let camDist = this.aiming ? 2.4 : 4.15;
      const camHeight = this.crouching ? 1.44 : 1.88;
      const pitchOffset = Math.sin(this.onFootPitch) * camDist;

      // Pull camera forward gently if a building/pillar sits between player and desired lens position
      const rawCamX = ap.x - sinY * camDist + rightX * shoulderOffset;
      const rawCamZ = ap.z - cosY * camDist + rightZ * shoulderOffset;
      for (let i = 0; i < this.world.colliders.length; i++) {
        const c = this.world.colliders[i];
        if (c.height < 2.2) continue;
        const dx = rawCamX - c.x;
        const dz = rawCamZ - c.z;
        if (dx * dx + dz * dz < (c.radius + 0.9) * (c.radius + 0.9)) {
          camDist = Math.min(camDist, 1.85);
          break;
        }
      }

      const camX = ap.x - sinY * camDist + rightX * shoulderOffset;
      const camZ = ap.z - cosY * camDist + rightZ * shoulderOffset;
      const groundAtCam = groundHeightAt(camX, camZ);
      _camDesired.set(camX, Math.max(groundAtCam + 0.58, ap.y + camHeight - pitchOffset), camZ);
      _camLookTarget.set(
        ap.x + sinY * 14 + rightX * shoulderOffset * 0.65,
        ap.y + (this.crouching ? 1.05 : 1.42) + Math.sin(this.onFootPitch) * 14,
        ap.z + cosY * 14 + rightZ * shoulderOffset * 0.65
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-11.0 * dt));
      this.camera.lookAt(_camLookTarget);
      const desiredFov = this.aiming ? 46 : 58;
      if (Math.abs(this.camera.fov - desiredFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, desiredFov, 8, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    const v = this.vehicle;
    const sinY = Math.sin(v.yaw);
    const cosY = Math.cos(v.yaw);
    const speedRatio = Math.min(1.25, Math.abs(v.forwardSpeed) / VEHICLE_SPEC.maxSpeed);

    let targetFov = 58 + speedRatio * 10 + (v.boosting ? 7 : 0);
    const desiredNear = this.cameraMode === 'hood' ? 0.12 : 0.35;
    if (this.camera.near !== desiredNear) {
      this.camera.near = desiredNear;
      this.camera.updateProjectionMatrix();
    }

    if (this.cameraMode === 'hood') {
      const lx = -0.34;
      const lz = -0.14;
      const camX = v.x + cosY * lx + sinY * lz;
      const camZ = v.z - sinY * lx + cosY * lz;
      const camY = v.y + 1.44 + v.heave * 0.52;
      _camDesired.set(camX, camY, camZ);
      _camLookTarget.set(
        camX + sinY * 28,
        v.y + 1.24 - Math.sin(v.pitch) * 14,
        camZ + cosY * 28
      );
      targetFov = 66 + speedRatio * 8 + (v.boosting ? 5 : 0);
      _camCurrentPos.copy(_camDesired);
      _camCurrentLook.copy(_camLookTarget);
    } else {
      const baseDist = this.cameraMode === 'far' ? 12.8 : 8.7;
      const dist = baseDist + speedRatio * 2.5 + (v.boosting ? 1.1 : 0);
      const height = this.cameraMode === 'far' ? 4.9 : 3.55;
      const camX = v.x - sinY * dist;
      const camZ = v.z - cosY * dist;
      const camGround = groundHeightAt(camX, camZ);
      _camDesired.set(camX, Math.max(v.y + height, camGround + 1.45), camZ);
      _camLookTarget.set(v.x + sinY * 5.4, v.y + 1.25, v.z + cosY * 5.4);

      _camCurrentPos.lerp(_camDesired, 1 - Math.exp(-7.5 * dt));
      _camCurrentLook.lerp(_camLookTarget, 1 - Math.exp(-11.0 * dt));
    }

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);
    const roughShake = !v.isOnRoad && v.grounded ? speedRatio * 0.042 : 0;
    const boostShake = v.boosting ? 0.045 : 0;
    const stormGust = this.stormIntensity * 0.085;
    const totalShake = this.shakeIntensity * 0.36 + roughShake + boostShake + stormGust;

    this.camera.position.set(
      _camCurrentPos.x + Math.sin(this.elapsed * 58) * totalShake,
      _camCurrentPos.y + Math.cos(this.elapsed * 49) * totalShake * 0.72,
      _camCurrentPos.z
    );
    this.camera.lookAt(_camCurrentLook);

    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private getNearestObjectiveInfo(): { dist: number; bearingDeg: number; label: string } {
    let bestDist = Infinity;
    let bestLabel = '';
    let bestDx = 0;
    let bestDz = 0;

    const isRace = this.playMode === 'time_trial' || this.playMode === 'checkpoint_race';
    if (isRace) {
      const nextCp = this.world.checkpointVisuals.find((c) => !c.reached);
      if (nextCp) {
        bestDx = nextCp.x - this.vehicle.x;
        bestDz = nextCp.z - this.vehicle.z;
        bestDist = Math.hypot(bestDx, bestDz);
        bestLabel = `Checkpoint ${nextCp.index}`;
      }
    } else {
      for (const fv of this.world.fuelVisuals) {
        if (fv.collected) continue;
        const dx = fv.x - this.vehicle.x;
        const dz = fv.z - this.vehicle.z;
        const d = Math.hypot(dx, dz);
        if (d < bestDist) {
          bestDist = d;
          bestLabel = fv.label;
          bestDx = dx;
          bestDz = dz;
        }
      }
    }

    if (!Number.isFinite(bestDist)) return { dist: 0, bearingDeg: 0, label: '' };
    const targetAngle = Math.atan2(bestDx, bestDz);
    let diff = targetAngle - this.vehicle.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return { dist: bestDist, bearingDeg: -THREE.MathUtils.radToDeg(diff), label: bestLabel };
  }

  private emitHud(): void {
    const collected = this.world.fuelVisuals.reduce((a, f) => a + (f.collected ? 1 : 0), 0);
    const suppliesFound = this.world.supplyVisuals.reduce((a, s) => a + (s.collected ? 1 : 0), 0);
    const checkpointsHit = this.world.checkpointVisuals.reduce((a, c) => a + (c.reached ? 1 : 0), 0);
    const stormDistance = this.stormZ - this.vehicle.z;
    const inStorm = this.playMode === 'survival' && this.vehicle.z > this.stormZ - 8;
    const nearest = this.getNearestObjectiveInfo();
    const speedKmh = Math.round(Math.abs(this.vehicle.forwardSpeed) * 3.6);
    let gear = 'N';
    if (this.vehicle.forwardSpeed < -0.8) gear = 'R';
    else if (speedKmh >= 128) gear = '5';
    else if (speedKmh >= 96) gear = '4';
    else if (speedKmh >= 66) gear = '3';
    else if (speedKmh >= 34) gear = '2';
    else if (speedKmh >= 2) gear = '1';

    const bestKey = recordBestTimeKey(this.activeMap.id, this.playMode);
    const bestTimeSec = this.progression.bestTimesSec[bestKey] ?? null;

    const px = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
    const pz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
    const pYaw = this.controlMode === 'onfoot' ? this.onFootYaw : this.vehicle.yaw;

    const nearVehicle =
      this.controlMode === 'onfoot' &&
      Math.hypot(px - this.vehicle.x, pz - this.vehicle.z) < 6.2;
    const nearNpc =
      this.controlMode === 'onfoot'
        ? this.npcSystem.findNearestInteractable(px, pz, 6.2)
        : null;
    let nearCollectible: string | null = null;
    if (this.controlMode === 'onfoot') {
      const fHit = this.world.fuelVisuals.find(
        (f) => !f.collected && Math.hypot(px - f.x, pz - f.z) < 6.0
      );
      if (fHit) nearCollectible = fHit.label;
      else {
        const sHit = this.world.supplyVisuals.find(
          (s) => !s.collected && Math.hypot(px - s.x, pz - s.z) < 5.5
        );
        if (sHit) nearCollectible = sHit.label;
      }
    }

    this.callbacks.onHudUpdate({
      phase: this.phase,
      playMode: this.playMode,
      controlMode: this.controlMode,
      selectedMap: this.activeMap.id,
      selectedMapName: this.activeMap.name,
      selectedCharacter: this.progression.selectedCharacter,
      vehicleId: this.vehicleId,
      energyShieldActive: this.energyShieldTimer > 0,
      superSpeedActive: this.superSpeedTimer > 0,
      abilityCooldowns: { ...this.abilityCooldowns },
      countdownValue: Math.ceil(this.countdownTimer),
      defeatReason: this.defeatReason,
      speedKmh,
      health: Math.round(this.vehicle.health),
      fuel: Math.round(this.vehicle.fuel),
      boost: Math.round(this.vehicle.boost),
      boosting: this.vehicle.boosting,
      gear,
      collected,
      totalFuel: this.world.fuelVisuals.length,
      suppliesFound,
      totalSupplies: this.world.supplyVisuals.length,
      checkpointsHit,
      totalCheckpoints: this.world.checkpointVisuals.length,
      stormTimeLeft: Math.max(0, this.stormTimeLeft),
      stormDistance: Math.round(stormDistance),
      inStorm,
      elapsedTime: this.runElapsed,
      bestTimeSec,
      distanceDriven: Math.round(this.vehicle.distanceDriven),
      targetBearingDeg: nearest.bearingDeg,
      targetDistance: Math.round(nearest.dist),
      targetLabel: nearest.label,
      cameraMode: this.cameraMode,
      quality: this.quality,
      muted: this.sound.isMuted(),
      radioStation: this.sound.getRadioStation(),
      isOnRoad: this.vehicle.isOnRoad,
      playerHealth: Math.round(this.playerHealth),
      ammo: this.ammo,
      magSize: this.magSize,
      reserveAmmo: this.reserveAmmo,
      reloading: this.reloading,
      aiming: this.aiming,
      crouching: this.crouching,
      nearVehicle,
      nearInteractNpc: nearNpc ? nearNpc.name : null,
      nearCollectible,
      damageFlash: this.damageFlash,
      stormIntensity: this.stormIntensity,
      npcsDefeated: this.npcsDefeated,
      controlSettings: { ...this.controlSettings },
      loadout: { ...this.loadout },
      weapons: this.actionState.weapons.map((w) => ({ ...w })),
      activeWeaponIndex: this.actionState.activeWeaponIndex,
      lastEventText: this.lastEventText,
      lastEventId: this.lastEventId,
      ...this.getOutpostMissionHud(),
      postProcessingEnabled: this.postPipeline.isEnabled(),
      mapData: {
        mapId: this.activeMap.id,
        mapName: this.activeMap.name,
        playableRadius: this.activeMap.playableRadius,
        hasOcean: this.activeMap.atmosphere.hasOcean,
        hasStorm: this.activeMap.atmosphere.hasStorm && this.playMode === 'survival',
        playerX: px,
        playerZ: pz,
        playerYaw: pYaw,
        stormZ: this.stormZ,
        fuelNodes: this.world.fuelVisuals.map((f) => ({
          id: f.id,
          label: f.label,
          x: f.x,
          z: f.z,
          collected: f.collected,
        })),
        supplyCaches: this.world.supplyVisuals.map((s) => ({
          id: s.id,
          label: s.label,
          x: s.x,
          z: s.z,
          collected: s.collected,
        })),
        checkpoints: this.world.checkpointVisuals.map((c) => ({
          id: c.id,
          index: c.index,
          x: c.x,
          z: c.z,
          reached: c.reached,
        })),
        landmarks: this.activeMap.landmarks,
        opponents: this.npcSystem.toMapMarkers(),
      },
      progression: {
        ...this.progression,
        unlockedMaps: [...this.progression.unlockedMaps],
        bestTimesSec: { ...this.progression.bestTimesSec },
      },
    });
  }

  private cancelLoop(): void {
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
      this.frameId = 0;
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.pausedRendering) return;
    if (this.isSoftGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed || this.pausedRendering) return;
        const status =
          sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private startLoop(): void {
    this.cancelLoop();
    this.scheduleNextFrame();
  }

  private ensureLoopRunning(): void {
    if (!this.frameId && !this.pausedRendering && !this.disposed) {
      this.scheduleNextFrame();
    }
  }

  private completeVictory(): void {
    this.phase = 'victory';
    this.input.clearTouch();
    this.sound.playVictory();
    this.sound.update({ active: false, speedRatio: 0, boosting: false, stormProximity: 0 });
    const key = recordBestTimeKey(this.activeMap.id, this.playMode);
    const prev = this.progression.bestTimesSec[key];
    if (prev == null || this.runElapsed < prev) {
      this.progression.bestTimesSec[key] = this.runElapsed;
    }
    const unlocked = evaluateNewUnlocks(this.progression);
    if (unlocked.length > 0) {
      this.pushEvent(`Unlocked ${WORLD_MAPS[unlocked[0]].name}!`);
    }
    saveProgression(this.progression);
    this.emitHud();
  }

  private tick(): void {
    if (this.disposed || this.pausedRendering) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsed += dt;

    const preset = GRAPHICS_PRESETS[this.quality];
    const activeChar = CHARACTERS[this.progression.selectedCharacter];

    if (this.phase === 'countdown') {
      this.countdownTimer = Math.max(0, this.countdownTimer - dt);
      if (this.countdownTimer <= 0) {
        this.phase = 'playing';
        this.pushEvent('GO!');
      }
      this.emitHud();
    }

    if (this.phase === 'characters') {
      this.avatarRig.updateAnimation(this.elapsed, 'idle', dt);
    }

    // Update glowing tracer beams lifecycle
    for (let i = this.tracerLines.length - 1; i >= 0; i--) {
      const tr = this.tracerLines[i];
      tr.ttl -= dt;
      if (tr.ttl <= 0) {
        this.scene.remove(tr.mesh);
        tr.geo.dispose();
        this.tracerLines.splice(i, 1);
      }
    }

    if (this.phase === 'playing') {
      this.runElapsed += dt;
      this.sound.stepRadio(dt);
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);

      if (this.reloading) {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          this.reloading = false;
          const needed = this.magSize - this.ammo;
          const take = Math.min(needed, this.reserveAmmo);
          this.ammo += take;
          this.reserveAmmo -= take;
          this.pushEvent('Reloaded');
        }
      }

      const isSurvival = this.playMode === 'survival';
      if (isSurvival && this.activeMap.atmosphere.hasStorm) {
        const stormSpeed =
          (this.activeMap.stormStartZ - this.activeMap.stormEndZ) /
          this.activeMap.stormDurationSec;
        this.stormTimeLeft = Math.max(0, this.stormTimeLeft - dt);
        this.stormZ = Math.max(this.activeMap.stormEndZ, this.stormZ - stormSpeed * dt);
      }

      const input = this.input.sample(_inputSample);

      if (this.controlMode === 'onfoot') {
        const foot = this.input.sampleOnFoot(_footSample);
        const look = this.input.consumeLookDelta();
        const sens = 0.0052 * this.controlSettings.touchSensitivity;
        this.onFootYaw -= look.dx * sens;
        this.onFootPitch = Math.max(-0.55, Math.min(0.42, this.onFootPitch - look.dy * sens));

        this.crouching = foot.crouch;
        this.aiming = foot.aim;
        if (foot.fire && this.fireCooldown <= 0 && !this.reloading) {
          this.fireWeapon();
        }

        const sinY = Math.sin(this.onFootYaw);
        const cosY = Math.cos(this.onFootYaw);
        // Right vector matches coordinate convention (local +X is left, -X is right)
        const rightX = -cosY;
        const rightZ = sinY;
        const dirX = sinY * foot.moveY + rightX * foot.moveX;
        const dirZ = cosY * foot.moveY + rightZ * foot.moveX;
        const moving = Math.hypot(dirX, dirZ) > 0.06;

        const ap = this.avatarRig.root.position;
        if (moving) {
          const speedBase = this.crouching ? 2.6 : foot.sprint ? 7.4 : this.aiming ? 3.2 : 4.5;
          const speed = speedBase * (this.superSpeedTimer > 0 ? 1.85 : 1.0);
          let nx = ap.x + dirX * speed * dt;
          let nz = ap.z + dirZ * speed * dt;

          // Keep player inside playable radius
          const rad = this.activeMap.playableRadius - 4;
          const distCenter = Math.hypot(nx, nz);
          if (distCenter > rad) {
            nx = (nx / distCenter) * rad;
            nz = (nz / distCenter) * rad;
          }

          // Obstacle push-out so player cannot clip into buildings/rocks
          for (let i = 0; i < this.world.colliders.length; i++) {
            const c = this.world.colliders[i];
            const dxC = nx - c.x;
            const dzC = nz - c.z;
            const dC = Math.hypot(dxC, dzC);
            const minR = c.radius + 0.55;
            if (dC < minR && dC > 0.001) {
              nx = c.x + (dxC / dC) * minR;
              nz = c.z + (dzC / dC) * minR;
            }
          }

          ap.x = nx;
          ap.z = nz;
        }

        // Vertical jump & gravity against exact shared ground heightfield
        if (foot.jump && this.playerGrounded) {
          this.playerVy = 6.9;
          this.playerGrounded = false;
        }
        this.playerVy -= 18.5 * dt;
        ap.y += this.playerVy * dt;
        const floorY = groundHeightAt(ap.x, ap.z);
        if (ap.y <= floorY) {
          ap.y = floorY;
          this.playerVy = 0;
          this.playerGrounded = true;
        }

        // Smooth turning yaw damping so the rigged human turns fluidly while running
        let yawDiff = this.onFootYaw - this.onFootFacingYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        this.onFootFacingYaw += yawDiff * (1 - Math.exp(-14 * dt));
        this.avatarRig.root.rotation.y = this.onFootFacingYaw;

        let animState: CharacterAnimState = 'idle';
        if (!this.playerGrounded) animState = 'jump';
        else if (this.aiming) animState = 'aim';
        else if (this.crouching) animState = 'crouch';
        else if (moving) animState = foot.sprint ? 'sprint' : 'walk';
        this.avatarRig.updateAnimation(this.elapsed, animState, dt);
      } else {
        // --- FIXED PHYSICS TIMESTEP (1/60s, max 4 substeps) prevents tunnelling & bouncing ---
        if (this.superSpeedTimer > 0) {
          input.boost = true;
        }
        this.physicsAccum = Math.min(0.08, this.physicsAccum + dt);
        let subSteps = 0;
        while (this.physicsAccum >= FIXED_PHYSICS_DT && subSteps < 4) {
          stepVehiclePhysics(
            this.vehicle,
            input,
            this.world.colliders,
            this.loadoutStats,
            activeChar,
            this.activeMap,
            FIXED_PHYSICS_DT
          );
          this.physicsAccum -= FIXED_PHYSICS_DT;
          subSteps++;
        }
        // Animate Utility Truck GLB wheel clip proportional to speed
        if (this.vehicleId === 'truck' && this.truckMixer && this.truckWheelAction) {
          this.truckWheelAction.timeScale = this.vehicle.forwardSpeed * 0.25;
          this.truckMixer.update(dt);
        }
      }

      // Tick superhero ability cooldowns & 3D VFX
      this.abilityCooldowns.super_jump = Math.max(0, this.abilityCooldowns.super_jump - dt);
      this.abilityCooldowns.super_speed = Math.max(0, this.abilityCooldowns.super_speed - dt);
      this.abilityCooldowns.energy_shield = Math.max(0, this.abilityCooldowns.energy_shield - dt);
      this.abilityCooldowns.energy_pulse = Math.max(0, this.abilityCooldowns.energy_pulse - dt);
      this.energyShieldTimer = Math.max(0, this.energyShieldTimer - dt);
      this.superSpeedTimer = Math.max(0, this.superSpeedTimer - dt);

      const pPosX = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
      const pPosY = this.controlMode === 'onfoot' ? this.avatarRig.root.position.y : this.vehicle.y;
      const pPosZ = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;

      this.shieldMesh.visible = this.energyShieldTimer > 0;
      if (this.shieldMesh.visible) {
        this.shieldMesh.position.set(pPosX, pPosY + (this.controlMode === 'onfoot' ? 1.0 : 1.15), pPosZ);
        this.shieldMesh.scale.setScalar(this.controlMode === 'onfoot' ? 0.65 : 1.55);
        this.shieldMesh.rotation.y += dt * 1.4;
      }

      if (this.pulseVfxTimer > 0) {
        this.pulseVfxTimer = Math.max(0, this.pulseVfxTimer - dt);
        const prog = 1 - this.pulseVfxTimer / 0.65;
        this.pulseMesh.scale.setScalar(1 + prog * 28);
        (this.pulseMesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.72;
        this.pulseMesh.visible = this.pulseVfxTimer > 0;
      }

      this.trafficSystem.update(dt);
      stepActionSystem(this.actionState, this.activeMap, this.vehicle.x, this.vehicle.z, dt);

      const actX = pPosX;
      const actZ = pPosZ;
      this.npcSystem.update(
        this.elapsed,
        dt,
        actX,
        actZ,
        this.playerHealth > 0 && this.vehicle.health > 0,
        this.world.colliders,
        (dmg, fromName) => {
          if (this.energyShieldTimer > 0) {
            this.pushEvent('Shield blocked incoming fire!');
            return;
          }
          if (this.controlMode === 'onfoot') {
            this.playerHealth = Math.max(0, this.playerHealth - dmg);
            this.damageFlash = 0.85;
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.25);
            this.sound.playImpact(0.35);
            this.pushEvent(`Hit by ${fromName}!`);
          } else {
            this.vehicle.health = Math.max(0, this.vehicle.health - dmg * 0.45);
            this.damageFlash = 0.42;
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
          }
        }
      );

      if (this.vehicle.impactIntensity > 0.08) {
        this.shakeIntensity = Math.max(this.shakeIntensity, this.vehicle.impactIntensity);
        this.sound.playImpact(this.vehicle.impactIntensity);
        for (let i = 0; i < 6; i++) {
          this.dust.emit(
            this.vehicle.lastImpactX,
            this.vehicle.y + 0.6,
            this.vehicle.lastImpactZ,
            (Math.random() - 0.5) * 8,
            1.5 + Math.random() * 3.5,
            (Math.random() - 0.5) * 8,
            1.3 + Math.random() * 1.1,
            0.9
          );
        }
      }

      // Check Fuel Containers
      let remainingFuel = 0;
      for (const fv of this.world.fuelVisuals) {
        if (fv.collected) continue;
        remainingFuel++;
        const dx = this.vehicle.x - fv.x;
        const dz = this.vehicle.z - fv.z;
        if (dx * dx + dz * dz < 4.8 * 4.8) {
          fv.collected = true;
          fv.group.visible = false;
          remainingFuel--;
          this.vehicle.fuel = Math.min(100, this.vehicle.fuel + VEHICLE_SPEC.fuelPickupAmount);
          this.vehicle.boost = Math.min(100, this.vehicle.boost + VEHICLE_SPEC.boostPickupAmount);
          this.progression.totalFuelCollected++;
          evaluateNewUnlocks(this.progression);
          saveProgression(this.progression);
          this.sound.playPickup();
          this.pushEvent(`Fuel recovered · ${fv.label}`);
          this.emitHud();
        }
      }

      // Check Hidden Supply Caches
      for (const sv of this.world.supplyVisuals) {
        if (sv.collected) continue;
        const dx = this.vehicle.x - sv.x;
        const dz = this.vehicle.z - sv.z;
        if (dx * dx + dz * dz < 4.4 * 4.4) {
          sv.collected = true;
          sv.group.visible = false;
          this.vehicle.fuel = Math.min(100, this.vehicle.fuel + VEHICLE_SPEC.supplyFuelAmount);
          this.vehicle.health = Math.min(
            100,
            this.vehicle.health + VEHICLE_SPEC.supplyHealAmount + activeChar.repairBonus
          );
          this.vehicle.boost = Math.min(100, this.vehicle.boost + VEHICLE_SPEC.supplyBoostAmount);
          this.sound.playPickup();
          this.pushEvent(`Supply cache · ${sv.label}`);
          this.emitHud();
        }
      }

      // Check Rally Racing Checkpoints
      let remainingCps = 0;
      for (const cv of this.world.checkpointVisuals) {
        if (cv.reached) continue;
        remainingCps++;
        const dx = this.vehicle.x - cv.x;
        const dz = this.vehicle.z - cv.z;
        if (dx * dx + dz * dz < 9.0 * 9.0) {
          cv.reached = true;
          remainingCps--;
          cv.bannerMat.color.set('#d97706');
          this.progression.totalCheckpointsCleared++;
          evaluateNewUnlocks(this.progression);
          saveProgression(this.progression);
          this.sound.playPickup();
          this.pushEvent(`Checkpoint ${cv.index} cleared`);
          this.emitHud();
        }
      }

      // Tire tracks behind rear wheels on off-road surfaces
      const moved = Math.hypot(
        this.vehicle.x - this.lastTrackX,
        this.vehicle.z - this.lastTrackZ
      );
      if (this.vehicle.grounded && moved > 1.05 && !this.vehicle.isOnRoad) {
        const sinY = Math.sin(this.vehicle.yaw);
        const cosY = Math.cos(this.vehicle.yaw);
        _slopeVec.set(
          this.vehicle.surfaceNormal.x,
          this.vehicle.surfaceNormal.y,
          this.vehicle.surfaceNormal.z
        );
        for (const side of [-1.11, 1.11]) {
          const wx = this.vehicle.x + cosY * side - sinY * 1.47;
          const wz = this.vehicle.z - sinY * side - cosY * 1.47;
          this.tireTracks.stamp(wx, groundHeightAt(wx, wz), wz, this.vehicle.yaw, _slopeVec);
        }
        this.lastTrackX = this.vehicle.x;
        this.lastTrackZ = this.vehicle.z;
      }

      // Dust plumes behind rear wheels
      const absSpd = Math.abs(this.vehicle.forwardSpeed);
      this.dustTimer += dt;
      const emitInterval = this.vehicle.boosting ? 0.024 : 0.052;
      if (this.vehicle.grounded && absSpd > 3.2 && this.dustTimer >= emitInterval) {
        this.dustTimer = 0;
        const sinY = Math.sin(this.vehicle.yaw);
        const cosY = Math.cos(this.vehicle.yaw);
        const dustScale = this.vehicle.isOnRoad ? 0.55 : 1.08;
        for (const side of [-1.08, 1.08]) {
          const wx = this.vehicle.x + cosY * side - sinY * 1.78;
          const wz = this.vehicle.z - sinY * side - cosY * 1.78;
          this.dust.emit(
            wx + (Math.random() - 0.5) * 0.35,
            this.vehicle.y + 0.25,
            wz + (Math.random() - 0.5) * 0.35,
            -sinY * (2.5 + absSpd * 0.14) + (Math.random() - 0.5) * 1.9,
            0.75 + Math.random() * 1.45,
            -cosY * (2.5 + absSpd * 0.14) + (Math.random() - 0.5) * 1.9,
            (1.0 + (absSpd / 38) * 1.15) * dustScale,
            0.88 + Math.random() * 0.45
          );
        }
      }

      const stormDist = this.stormZ - this.vehicle.z;
      const stormProx =
        isSurvival && this.activeMap.atmosphere.hasStorm
          ? THREE.MathUtils.clamp(1 - (stormDist - 8) / 110, 0, 1)
          : 0;
      this.stormIntensity = stormProx;
      if (isSurvival && stormDist < 8) {
        this.vehicle.health = Math.max(
          0,
          this.vehicle.health - VEHICLE_SPEC.stormDamagePerSec * dt
        );
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
      }

      this.sound.update({
        active: this.controlMode === 'vehicle',
        speedRatio: absSpd / VEHICLE_SPEC.maxSpeed,
        boosting: this.vehicle.boosting,
        stormProximity: stormProx,
      });

      // Win / Loss conditions tailored by Play Mode
      if (isSurvival && remainingFuel === 0) {
        this.completeVictory();
      } else if (
        (this.playMode === 'time_trial' || this.playMode === 'checkpoint_race') &&
        remainingCps === 0
      ) {
        this.completeVictory();
      } else if (this.vehicle.health <= 0 || this.playerHealth <= 0) {
        this.phase = 'defeat';
        this.defeatReason = isSurvival && stormDist < 8 ? 'storm' : 'wrecked';
        this.input.clearTouch();
        this.sound.update({ active: false, speedRatio: 0, boosting: false, stormProximity: 0 });
        this.emitHud();
      } else if (isSurvival && this.stormTimeLeft <= 0) {
        this.phase = 'defeat';
        this.defeatReason = 'storm';
        this.input.clearTouch();
        this.sound.update({ active: false, speedRatio: 0, boosting: false, stormProximity: 0 });
        this.emitHud();
      } else if (isSurvival && this.vehicle.fuel <= 0 && absSpd < 1.0) {
        this.phase = 'defeat';
        this.defeatReason = 'fuel';
        this.input.clearTouch();
        this.sound.update({ active: false, speedRatio: 0, boosting: false, stormProximity: 0 });
        this.emitHud();
      }

      this.updateOutpostMissionProgress(pPosX, pPosZ);
      this.syncBuggyTransform();
    } else {
      this.sound.update({ active: false, speedRatio: 0, boosting: false, stormProximity: 0 });
    }

    const stormDist = this.stormZ - this.vehicle.z;
    const isSurvival = this.playMode === 'survival' && this.activeMap.atmosphere.hasStorm;
    const stormProx =
      this.phase === 'playing' && isSurvival
        ? THREE.MathUtils.clamp(1 - (stormDist - 8) / 110, 0, 1)
        : 0.04;
    const dayProgress =
      this.phase === 'playing' && isSurvival
        ? 1 - Math.max(0, Math.min(1, this.stormTimeLeft / this.activeMap.stormDurationSec))
        : 0.12;

    this.atmosphere.stormGroup.visible = isSurvival;
    this.atmosphere.update(
      this.elapsed,
      dayProgress,
      this.stormZ,
      stormProx,
      preset.fogDensity,
      this.fog,
      this.sunLight
    );
    this.world.update(this.elapsed);
    this.dust.update(
      dt,
      this.elapsed,
      this.vehicle.x,
      this.vehicle.y,
      this.vehicle.z,
      stormProx
    );
    this.updateSunShadowAnchor();
    this.updateCamera(dt);

    // Adaptive resolution scaling on hardware mobile devices if FPS stays below 24
    if (!this.isSoftGl && this.phase === 'playing' && rawDt > 0.002 && rawDt < 0.25) {
      this.perfSampleAccum += rawDt;
      this.perfSampleFrames++;
      if (this.perfSampleAccum >= 1.6) {
        const avgFps = this.perfSampleFrames / this.perfSampleAccum;
        if (avgFps < 24 && this.currentPixelRatio > 0.75) {
          this.currentPixelRatio = Math.max(0.72, +(this.currentPixelRatio - 0.15).toFixed(2));
          this.renderer.setPixelRatio(this.currentPixelRatio);
        }
        this.perfSampleAccum = 0;
        this.perfSampleFrames = 0;
      }
    }

    const isDesertMap =
      this.activeMap.id === 'dustland' || this.activeMap.id === 'iron_canyon';
    this.postPipeline.render(this.scene, this.camera, {
      speedRatio: Math.min(1, Math.abs(this.vehicle.forwardSpeed) / VEHICLE_SPEC.maxSpeed),
      boosting: this.vehicle.boosting,
      damageFlash: this.damageFlash,
      stormIntensity: this.stormIntensity,
      energyPulse: this.pulseVfxTimer > 0 ? this.pulseVfxTimer / 0.65 : 0,
      isDesertMap,
    });

    this.hudEmitTimer += dt;
    if (this.phase === 'playing' && this.hudEmitTimer >= 0.065) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    this.cancelLoop();
    this.input.detach();
    window.removeEventListener('resize', this.resizeHandler);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostHandler);
    this.renderer.domElement.removeEventListener('pointerdown', this.ptrDownHandler);
    window.removeEventListener('pointermove', this.ptrMoveHandler);
    window.removeEventListener('pointerup', this.ptrUpHandler);
    this.sound.dispose();
    this.npcSystem.dispose();
    this.trafficSystem.dispose();
    this.truckMixer?.stopAllAction();
    this.shieldMesh.geometry.dispose();
    (this.shieldMesh.material as THREE.Material).dispose();
    this.pulseMesh.geometry.dispose();
    (this.pulseMesh.material as THREE.Material).dispose();
    for (const tr of this.tracerLines) {
      this.scene.remove(tr.mesh);
      tr.geo.dispose();
    }
    this.tracerMat.dispose();
    this.world.dispose();
    this.atmosphere.dispose();
    this.buggy.dispose();
    this.avatarRig.dispose();
    this.tireTracks.dispose();
    this.dust.dispose();
    this.textures.dispose();
    this.envMapTex?.dispose();
    this.postPipeline.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private getOutpostMissionHud(): {
    outpostMissionStep: number;
    outpostMissionTotal: number;
    outpostMissionTitle: string;
    outpostMissionHint: string;
  } {
    if (this.activeMap.id !== 'countryside') {
      return {
        outpostMissionStep: 0,
        outpostMissionTotal: 0,
        outpostMissionTitle: '',
        outpostMissionHint: '',
      };
    }
    const steps: Array<{ title: string; hint: string }> = [
      { title: 'Explore Forward Outpost', hint: 'Drive through the south checkpoint gate' },
      { title: 'Meet Warden Reyes', hint: 'Step out (E) near Command HQ' },
      { title: 'Recover Intel Crate', hint: 'Collect crate at Storage Bay' },
      { title: 'Drive to Watchtower Relay', hint: 'Follow east road to relay tower' },
      { title: 'Deliver Supplies', hint: 'Reach North Fuel Depot' },
      { title: 'Outpost Objectives Complete', hint: 'Collect remaining fuel or roam freely' },
    ];
    const idx = Math.min(this.outpostMissionStep, steps.length - 1);
    return {
      outpostMissionStep: idx,
      outpostMissionTotal: 5,
      outpostMissionTitle: steps[idx].title,
      outpostMissionHint: steps[idx].hint,
    };
  }

  private updateOutpostMissionProgress(px: number, pz: number): void {
    if (this.activeMap.id !== 'countryside') return;
    const f0 = this.activeMap.fuelNodes[0];
    const f1 = this.activeMap.fuelNodes[1]; // North Fuel Depot
    const f2 = this.activeMap.fuelNodes[2]; // Watchtower Relay
    const s0 = this.world.supplyVisuals[0]; // Storage Bay crate

    if (this.outpostMissionStep === 0 && Math.hypot(px - f0.x, pz - f0.z) < 28) {
      this.outpostMissionStep = 1;
      this.sound.playPickup();
      this.pushEvent('Outpost reached — Meet Warden Reyes by Command HQ');
      this.emitHud();
    } else if (this.outpostMissionStep === 1) {
      const missionNpc = this.npcSystem.npcs.find((n) => n.id === 'npc-mission');
      if (missionNpc && Math.hypot(px - missionNpc.x, pz - missionNpc.z) < 9.5) {
        this.outpostMissionStep = 2;
        this.sound.playPickup();
        this.pushEvent('Warden Reyes: Recover the Intel Crate in Storage Bay');
        this.emitHud();
      }
    } else if (this.outpostMissionStep === 2) {
      if ((s0 && s0.collected) || (s0 && Math.hypot(px - s0.x, pz - s0.z) < 6.5)) {
        this.outpostMissionStep = 3;
        this.sound.playPickup();
        this.pushEvent('Intel recovered! Drive east to Watchtower Relay');
        this.emitHud();
      }
    } else if (this.outpostMissionStep === 3 && f2 && Math.hypot(px - f2.x, pz - f2.z) < 22) {
      this.outpostMissionStep = 4;
      this.sound.playPickup();
      this.pushEvent('Relay synced — Deliver supplies to North Fuel Depot');
      this.emitHud();
    } else if (this.outpostMissionStep === 4 && f1 && Math.hypot(px - f1.x, pz - f1.z) < 20) {
      this.outpostMissionStep = 5;
      this.sound.playVictory();
      this.pushEvent('Supplies delivered! All Outpost missions complete');
      this.emitHud();
    }
  }
}
