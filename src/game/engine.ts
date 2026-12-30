import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createProceduralTextures, type ProceduralTextureSet } from '../assets/proceduralTextures';
import { InputManager, type OnFootInputSample } from '../controls/inputManager';
import { createAtmosphere, type AtmosphereSystem } from '../environment/atmosphere';
import { createDesertWorld, type DesertWorld } from '../environment/desertWorld';
import { createCharacterModel, type CharacterRig } from '../vehicles/characterModel';
import {
  createBrandCarModel,
  createRealisticCockpitRig,
  type ArticulatedCarRig,
  type CockpitRig,
} from '../vehicles/multiVehicleModels';
import {
  fetchInstalledAssetRegistry,
  type InstalledAssetRecord,
} from '../assets/assetDiscovery';
import { RealAssetLibrary } from '../assets/realAssetLibrary';
import { createDustSystem, type DustSystem } from '../vehicles/dustSystem';
import { createTireTrackSystem, type TireTrackSystem } from '../vehicles/tireTracks';
import { createActionState, stepActionSystem, type ActionSystemState } from './actionSystem';
import { SoundEngine } from './audio';
import { createCombatVfx, type CombatVfxSystem } from './combatVfx';
import { sampleOceanHeight, sampleOceanSlope } from './oceanAndHouse';
import {
  CAR_BRAND_MAP,
  CHALLENGE_DEFINITIONS,
  createInitialWeaponLoadout,
  OUTFIT_CATALOG,
  SCOPE_CATALOG,
  WEAPON_CATALOG,
} from './catalog';
import { CHARACTERS } from './characters';
import {
  computeLoadoutStats,
  DEFAULT_LOADOUT,
  GRAPHICS_PRESETS,
  isSoftwareWebGL,
  VEHICLE_SPEC,
} from './constants';
import {
  createJoltVehicleWorld,
  type JoltVehicleWorld,
  type VehicleBoundsSpec,
} from './joltVehiclePhysics';
import { WORLD_MAPS } from './maps';
import {
  buildMissionHud,
  createInitialMissionState,
  startMission,
  stepMission,
  type ActiveMissionState,
} from './missions';
import { createNpcSystem, type NpcSystem } from './npcSystem';
import { createWantedSystem, type WantedSystem } from './wantedSystem';
import {
  createInitialVehicleState,
  FIXED_PHYSICS_DT,
  type VehiclePhysicsState,
} from './physics';
import {
  createPostProcessingPipeline,
  type PostProcessingPipeline,
} from './postProcessing';
import {
  isMapUnlocked,
  loadProgression,
  recordBestTimeKey,
  saveProgression,
} from './progression';
import {
  buildTerrainHeightfield,
  groundHeightAt,
  isPointInWater,
  setActiveHeightfield,
  setActiveTerrainMap,
  WATER_LEVEL,
  type TerrainHeightfield,
} from './terrainMath';
import type {
  ActiveVehicleKind,
  BuggyLoadout,
  CameraMode,
  CharacterAnimState,
  CharacterId,
  ControlSettings,
  DefeatReason,
  GamePhase,
  GarageCameraPresetId,
  GenderId,
  GraphicsQuality,
  HudSnapshot,
  InputState,
  LoadoutStats,
  MapId,
  MatchRewardSummary,
  MissionTypeId,
  NpcDialogueState,
  OutfitId,
  PhotoModeState,
  PlayerControlMode,
  PlayerLoadoutState,
  PlayModeId,
  PlaystylePresetId,
  ProgressionState,
  RadioStationId,
  ScopeId,
  SuperheroAbilityId,
  TaxiPromptState,
  VehicleId,
  VehicleSeat,
  WeaponId,
  WeatherId,
  WorldChaosId,
  WorldMapDef,
} from './types';
import {
  createWorldEntities,
  type EnterableVehicle,
  type WorldEntitiesSystem,
} from './worldEntities';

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

const CONTROLS_STORAGE_KEY = 'frontline_horizon_controls_v2';
const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  touchSensitivity: 1.0,
  joystickScale: 1.0,
  buttonScale: 1.0,
  buttonOpacity: 0.85,
  buttonSensitivity: 1.0,
  buttonOffsetX: 0,
  buttonOffsetY: 0,
  joyOffsetX: 0,
  joyOffsetY: 0,
  masterVolume: 0.85,
  sfxVolume: 0.9,
  engineVolume: 0.72,
  radioVolume: 0.72,
  cameraFov: 62,
  weather: 'clear',
  crosshairColor: '#f8fafc',
  autoAimScope: true,
  playstylePreset: 'arcade',
  worldChaos: 'standard',
};

function loadControlSettings(): ControlSettings {
  try {
    const raw = localStorage.getItem(CONTROLS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONTROL_SETTINGS };
    const p = JSON.parse(raw) as Partial<ControlSettings>;
    return {
      touchSensitivity: Math.max(0.6, Math.min(1.6, Number(p.touchSensitivity) || 1.0)),
      joystickScale: Math.max(0.8, Math.min(1.4, Number(p.joystickScale) || 1.0)),
      buttonScale: Math.max(0.8, Math.min(1.3, Number(p.buttonScale) || 1.0)),
      buttonOpacity: Math.max(0.25, Math.min(1.0, Number(p.buttonOpacity) || 0.85)),
      buttonSensitivity: Math.max(0.6, Math.min(1.6, Number(p.buttonSensitivity) || 1.0)),
      buttonOffsetX: Math.max(-120, Math.min(120, Number(p.buttonOffsetX) || 0)),
      buttonOffsetY: Math.max(-120, Math.min(120, Number(p.buttonOffsetY) || 0)),
      joyOffsetX: Math.max(-120, Math.min(120, Number(p.joyOffsetX) || 0)),
      joyOffsetY: Math.max(-120, Math.min(120, Number(p.joyOffsetY) || 0)),
      masterVolume: p.masterVolume !== undefined ? Math.max(0, Math.min(1, Number(p.masterVolume))) : 0.85,
      sfxVolume: p.sfxVolume !== undefined ? Math.max(0, Math.min(1, Number(p.sfxVolume))) : 0.9,
      engineVolume: p.engineVolume !== undefined ? Math.max(0, Math.min(1, Number(p.engineVolume))) : 0.72,
      radioVolume: p.radioVolume !== undefined ? Math.max(0, Math.min(1, Number(p.radioVolume))) : 0.72,
      cameraFov: Math.max(58, Math.min(88, Number(p.cameraFov) || 62)),
      weather: (p.weather as WeatherId) || 'clear',
      crosshairColor: typeof p.crosshairColor === 'string' ? p.crosshairColor : '#f8fafc',
      autoAimScope: p.autoAimScope !== false,
      playstylePreset:
        p.playstylePreset === 'tactical' || p.playstylePreset === 'survival' || p.playstylePreset === 'sandbox'
          ? (p.playstylePreset as PlaystylePresetId)
          : 'arcade',
      worldChaos:
        p.worldChaos === 'calm' || p.worldChaos === 'chaos'
          ? (p.worldChaos as WorldChaosId)
          : 'standard',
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
  onOpenStore?: () => void;
  onOpenGarage?: () => void;
  onWebGLContextLost?: () => void;
}

interface ThrownGrenade {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  ttl: number;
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
  private playMode: PlayModeId = 'freeroam';
  private controlMode: PlayerControlMode = 'vehicle';

  private textures: ProceduralTextureSet;
  private atmosphere: AtmosphereSystem;
  private world: DesertWorld;
  private worldEntities: WorldEntitiesSystem;
  private combatVfx: CombatVfxSystem;
  private carRig: ArticulatedCarRig;
  private cockpitRig: CockpitRig;
  private vehicleId: VehicleId = 'apex_v8';
  private activeVehicleKind: ActiveVehicleKind = 'car';
  private activeVehicleName = 'Apex GT-R';
  private activeWorldVehicle: EnterableVehicle | null = null;
  private vehicleSeat: VehicleSeat = 'driver';
  private seatIndex = 0;
  private taxiPrompt: TaxiPromptState = {
    active: false,
    driverName: '',
    fareCash: 120,
    destination: 'Airport',
  };
  private npcDialogue: NpcDialogueState = {
    active: false,
    npcId: '',
    name: '',
    role: '',
    category: 'civilian',
    hp: 100,
    maxHp: 100,
    recruited: false,
    order: 'follow',
    line: '',
    mood: 'neutral',
    needsHeal: false,
  };

  private avatarRig: CharacterRig;
  private npcSystem: NpcSystem;
  private wantedSystem: WantedSystem;
  private sirenTimer = 0;
  private sirenHigh = false;
  private garageCameraPreset: GarageCameraPresetId = 'hero';
  private customVehicleName: string | null = null;
  private realAssets: RealAssetLibrary;
  private installedAssetCount = 0;
  private dustSystem: DustSystem;
  private tireTracks: TireTrackSystem;
  private missionState: ActiveMissionState = createInitialMissionState();
  private photoMode: PhotoModeState = {
    active: false,
    yaw: 0.65,
    pitch: 0.18,
    distance: 7.4,
    heightOffset: 0.4,
    fov: 50,
    dofBlur: 0,
    sandstormLevel: 0.15,
    filter: 'none',
  };
  private photoDragging = false;
  private photoLastX = 0;
  private photoLastY = 0;
  private sound: SoundEngine;
  private postPipeline: PostProcessingPipeline;
  private joltWorld: JoltVehicleWorld | null = null;
  private joltBuildToken = 0;
  public input: InputManager;

  // Real weapon tracer beams & thrown frag grenades
  private tracerLines: Array<{ mesh: THREE.Line; ttl: number; geo: THREE.BufferGeometry }> = [];
  private tracerMat: THREE.LineBasicMaterial;
  private grenades: ThrownGrenade[] = [];
  private grenadeGeo: THREE.SphereGeometry;
  private grenadeMat: THREE.MeshStandardMaterial;

  // Vehicle / player state
  private vehicle: VehiclePhysicsState;
  private actionState: ActionSystemState;
  private loadout: BuggyLoadout = { ...DEFAULT_LOADOUT };
  private loadoutStats: LoadoutStats = computeLoadoutStats(this.loadout);
  private weaponLoadout: PlayerLoadoutState = createInitialWeaponLoadout();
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
  private onFootPitch = -0.1;
  private onFootFacingYaw = 0;
  private playerVy = 0;
  private onFootVelX = 0;
  private onFootVelZ = 0;
  private camBankRoll = 0;
  private playerGrounded = true;
  private playerHealth = 100;
  private reloading = false;
  private reloadTimer = 0;
  private fireCooldown = 0;
  private crouching = false;
  private prone = false;
  private autoDrive = false;
  private dayProgress = 0.08;
  private aiming = false;
  private fireHeld = false;
  private hornActive = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private touchDrive = { throttle: 0, brake: 0, steerLeft: 0, steerRight: 0, boost: false };

  private damageFlash = 0;
  private stormIntensity = 0;
  private npcsDefeated = 0;
  private matchPickups = 0;
  private matchTaxiEvents = 0;
  private matchHealedAllies = 0;
  private lastReward: MatchRewardSummary | null = null;
  private autoDriveAngle = 0;
  private superSpeedTimer = 0;
  private energyShieldTimer = 0;
  private abilityCooldowns: Record<SuperheroAbilityId, number> = {
    super_jump: 0,
    super_speed: 0,
    energy_shield: 0,
    energy_pulse: 0,
  };

  private elapsed = 0;
  private runElapsed = 0;
  private countdownTimer = 0;
  private physicsAccum = 0;
  private stormTimeLeft = 220;
  private stormZ = 285;
  private shakeIntensity = 0;
  private lastTrackX = 0;
  private lastTrackZ = 0;
  private hudEmitTimer = 0;
  private lastEventText = '';
  private lastEventId = 0;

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
  private extraKeyHandler: (e: KeyboardEvent) => void;
  private extraKeyUpHandler: (e: KeyboardEvent) => void;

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
      : 'city';
    this.activeMap = WORLD_MAPS[startMapId];
    this.vehicleId = this.progression.selectedVehicle;
    this.activeVehicleName = CAR_BRAND_MAP[this.vehicleId]?.name ?? 'Valkyrie RS';
    this.controlSettings.weather = this.activeMap.atmosphere.defaultWeather;
    this.stormTimeLeft = this.activeMap.stormDurationSec;
    this.stormZ = this.activeMap.stormStartZ;

    const preset = GRAPHICS_PRESETS[this.quality];
    setActiveTerrainMap(this.activeMap.id);
    this.heightfield = buildTerrainHeightfield(this.activeMap.id, 1480, preset.terrainSegments);
    setActiveHeightfield(this.heightfield);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftGl && this.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = Math.min(0.95, this.activeMap.atmosphere.exposure);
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

    this.camera = new THREE.PerspectiveCamera(this.controlSettings.cameraFov, width / height, 0.25, 1180);

    // Mount realistic 3D Dashboard / Cockpit rig to the camera (shown only in Dash/hood mode inside cars)
    this.cockpitRig = createRealisticCockpitRig();
    this.cockpitRig.root.visible = false;
    this.camera.add(this.cockpitRig.root);
    this.scene.add(this.camera);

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
    this.scene.environmentIntensity = 0.44;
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
    this.atmosphere.setWeather(this.controlSettings.weather);
    this.scene.add(this.atmosphere.skyMesh);
    this.scene.add(this.atmosphere.stormGroup);

    // Balanced crisp daylight lighting — zero excessive glow!
    this.hemiLight = new THREE.HemisphereLight(
      this.activeMap.atmosphere.hemiSky,
      this.activeMap.atmosphere.hemiGround,
      0.48
    );
    this.hemiLight.position.set(0, 140, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(
      this.activeMap.atmosphere.sunDay,
      Math.min(1.65, this.activeMap.atmosphere.sunIntensity)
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

    this.rimLight = new THREE.DirectionalLight(this.activeMap.atmosphere.rimColor, 0.28);
    this.rimLight.position.set(50, 30, 80);
    this.scene.add(this.rimLight);

    this.world = createDesertWorld(this.textures, preset, this.activeMap, this.heightfield);
    this.world.setWeather(this.controlSettings.weather);
    this.scene.add(this.world.root);

    this.worldEntities = createWorldEntities(this.activeMap, this.world.colliders, {
      waterNormal: this.textures.waterNormal,
      tireTread: this.textures.tireTread,
      tireNormal: this.textures.tireNormal,
    });
    this.scene.add(this.worldEntities.root);

    this.combatVfx = createCombatVfx(this.buildDestructibleSpots());
    this.scene.add(this.combatVfx.root);
    this.realAssets = new RealAssetLibrary();
    this.scene.add(this.realAssets.group);

    // Player's real-life proportioned personal car brand (no utility truck!)
    this.carRig = createBrandCarModel(this.vehicleId, {
      customColor: this.getPaintColor(),
      armorPlates: this.loadout.armorPlates,
      nitroTier: this.loadout.nitroTier,
      decal: this.loadout.decal,
      tireTread: this.textures.tireTread,
      tireNormal: this.textures.tireNormal,
    });
    this.scene.add(this.carRig.root);

    this.avatarRig = createCharacterModel({
      ...CHARACTERS[this.progression.selectedCharacter],
      gender: this.progression.selectedGender,
      outfit: this.progression.selectedOutfit,
      fabricAlbedo: this.textures.fabricAlbedo,
      fabricNormal: this.textures.fabricNormal,
    });
    this.avatarRig.setOutfit(this.progression.selectedOutfit);
    this.syncAvatarWeaponMesh();
    this.avatarRig.root.visible = false;
    this.scene.add(this.avatarRig.root);

    this.npcSystem = createNpcSystem(this.activeMap);
    this.npcSystem.setSquadOutfit(this.progression.selectedOutfit);
    this.scene.add(this.npcSystem.root);

    this.wantedSystem = createWantedSystem();
    this.scene.add(this.wantedSystem.root);

    this.tracerMat = new THREE.LineBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.88,
    });
    this.grenadeGeo = new THREE.SphereGeometry(0.14, 10, 8);
    this.grenadeMat = new THREE.MeshStandardMaterial({ color: '#3b4a36', roughness: 0.65, metalness: 0.3 });

    this.dustSystem = createDustSystem(this.textures, preset.dustPoolSize, preset.ambientWindCount);
    this.scene.add(this.dustSystem.points);
    this.scene.add(this.dustSystem.ambientPoints);

    this.tireTracks = createTireTrackSystem(this.textures, preset.tireTrackCount);
    this.scene.add(this.tireTracks.mesh);

    this.sound = new SoundEngine();
    this.sound.setVolumes(
      this.controlSettings.masterVolume,
      this.controlSettings.sfxVolume,
      this.controlSettings.engineVolume,
      this.controlSettings.radioVolume
    );

    this.vehicle = createInitialVehicleState(this.activeMap, this.loadoutStats.tireRadiusScale);
    this.actionState = createActionState(this.activeMap);
    this.syncVehicleTransform();
    this.snapCameraForTitle();
    void this.loadVerifiedCc0Assets();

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
        if (this.phase === 'playing') this.throwGrenade();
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
      onCycleWeapon: (dir) => {
        if (this.phase === 'playing' && this.controlMode === 'onfoot') {
          this.cycleWeaponSlot(dir);
        }
      },
      onAimChange: (aiming) => {
        if (this.phase === 'playing' && this.controlMode === 'onfoot' && this.aiming !== aiming) {
          this.aiming = aiming;
          this.emitHud();
        }
      },
    });
    this.input.setButtonSensitivity(this.controlSettings.buttonSensitivity);
    this.input.attach();

    this.extraKeyHandler = (e: KeyboardEvent) => {
      if (this.phase !== 'playing') return;
      const k = e.key.toLowerCase();
      if (k === 'h') this.setHorn(true);
      else if (k === 'b') this.switchSeat();
      else if (k === 'm') this.healNearestTeammate();
      else if (k === 't') this.talkToNearestNpc();
      else if (k === 'u') this.callbacks.onOpenStore?.();
      else if (k === 'g') this.callbacks.onOpenGarage?.();
      else if (k === 'q') this.toggleAim();
      else if (k === '1') this.selectWeaponSlot('primary0');
      else if (k === '2') this.selectWeaponSlot('primary1');
      else if (k === '3') this.selectWeaponSlot('pistol');
      else if (k === '4') this.selectWeaponSlot('knife');
      else if (k === '5') this.selectWeaponSlot('grenade');
    };
    this.extraKeyUpHandler = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'h') this.setHorn(false);
    };
    window.addEventListener('keydown', this.extraKeyHandler);
    window.addEventListener('keyup', this.extraKeyUpHandler);

    this.initJoltWorldAsync();

    this.resizeHandler = () => this.handleResize();
    window.addEventListener('resize', this.resizeHandler);

    this.contextLostHandler = (e: Event) => {
      e.preventDefault();
      this.callbacks.onWebGLContextLost?.();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLostHandler);

    this.ptrDownHandler = (e: PointerEvent) => {
      if (this.photoMode.active) {
        this.photoDragging = true;
        this.photoLastX = e.clientX;
        this.photoLastY = e.clientY;
        return;
      }
      if (this.phase !== 'garage' && this.phase !== 'characters') return;
      this.garageDragging = true;
      this.garageLastPointerX = e.clientX;
    };
    this.ptrMoveHandler = (e: PointerEvent) => {
      if (this.photoMode.active && this.photoDragging) {
        const dx = e.clientX - this.photoLastX;
        const dy = e.clientY - this.photoLastY;
        this.photoLastX = e.clientX;
        this.photoLastY = e.clientY;
        this.photoMode.yaw -= dx * 0.0085;
        this.photoMode.pitch = Math.max(-0.35, Math.min(0.95, this.photoMode.pitch + dy * 0.0065));
        return;
      }
      if (!this.garageDragging || (this.phase !== 'garage' && this.phase !== 'characters')) return;
      const dx = e.clientX - this.garageLastPointerX;
      this.garageLastPointerX = e.clientX;
      this.garageOrbitAngle -= dx * 0.009;
    };
    this.ptrUpHandler = () => {
      this.garageDragging = false;
      this.photoDragging = false;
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

  private getPaintColor(): string {
    const base = CAR_BRAND_MAP[this.vehicleId]?.colorHex ?? '#2f3d4c';
    if (this.loadout.paintWear === 'gunmetal') return '#3b4046';
    if (this.loadout.paintWear === 'sunbleached') return '#8d8272';
    if (this.loadout.paintWear === 'rust') return '#6e4536';
    return base;
  }

  private rebuildPlayerCarMesh(): void {
    if (this.customVehicleName) {
      this.syncVehicleTransform();
      return;
    }
    this.scene.remove(this.carRig.root);
    this.carRig.dispose();
    this.carRig = createBrandCarModel(this.vehicleId, {
      customColor: this.getPaintColor(),
      armorPlates: this.loadout.armorPlates,
      nitroTier: this.loadout.nitroTier,
      decal: this.loadout.decal,
      tireTread: this.textures.tireTread,
      tireNormal: this.textures.tireNormal,
    });
    this.scene.add(this.carRig.root);
    this.syncVehicleTransform();
  }

  private getActiveWeaponEntry() {
    const s = this.weaponLoadout.activeSlot;
    if (s === 'primary0') return this.weaponLoadout.primarySlots[0];
    if (s === 'primary1') return this.weaponLoadout.primarySlots[1];
    if (s === 'pistol') return this.weaponLoadout.pistolSlot;
    return null;
  }

  private getActiveWeaponId(): WeaponId {
    const s = this.weaponLoadout.activeSlot;
    if (s === 'knife') return 'knife';
    if (s === 'grenade') return 'grenade';
    return this.getActiveWeaponEntry()?.id ?? 'glock17';
  }

  private getActiveScope(): ScopeId {
    return this.getActiveWeaponEntry()?.scope ?? 'iron';
  }

  private syncAvatarWeaponMesh(): void {
    const wId = this.getActiveWeaponId();
    this.avatarRig.setEquippedWeapon(wId, this.getActiveScope());
  }

  private recordChallenge(id: string, delta = 1): void {
    const def = CHALLENGE_DEFINITIONS.find((c) => c.id === id);
    if (!def) return;
    const cur = this.progression.challenges[id] ?? { progress: 0, claimed: false };
    const next = Math.min(def.target, cur.progress + delta);
    this.progression.challenges[id] = { ...cur, progress: next };
    saveProgression(this.progression);
  }

  public claimChallenge(challengeId: string): void {
    const def = CHALLENGE_DEFINITIONS.find((c) => c.id === challengeId);
    if (!def) return;
    const cur = this.progression.challenges[challengeId];
    if (!cur || cur.claimed || cur.progress < def.target) return;
    cur.claimed = true;
    this.progression.cash += def.rewardCash;
    this.progression.gold += def.rewardGold;
    saveProgression(this.progression);
    this.sound.playPickup();
    this.pushEvent(`Claimed +$${def.rewardCash} & +${def.rewardGold}G!`);
    this.emitHud();
  }

  private computeCurrentVehicleBounds(): VehicleBoundsSpec {
    const spec = CAR_BRAND_MAP[this.vehicleId] ?? CAR_BRAND_MAP.valkyrie_gt;
    const radScale = this.loadoutStats.tireRadiusScale;
    const wheelRadius = spec.wheelRadius * radScale;
    const halfWidth = spec.width * 0.5;
    const halfHeight = spec.height * 0.36;
    const halfLength = spec.length * 0.48;
    const chassisCenterHeight = wheelRadius + halfHeight * 0.72;
    const wheelY = -halfHeight * 0.42;
    const wx = halfWidth * 0.88;
    const wz = halfLength * 0.65;
    return {
      halfWidth,
      halfHeight,
      halfLength,
      wheelPositions: [
        [-wx, wheelY, wz],
        [wx, wheelY, wz],
        [-wx, wheelY, -wz],
        [wx, wheelY, -wz],
      ],
      wheelRadius,
      wheelWidth: 0.28,
      chassisCenterHeight,
    };
  }

  private getCurrentMassKg(): number {
    const spec = CAR_BRAND_MAP[this.vehicleId] ?? CAR_BRAND_MAP.valkyrie_gt;
    const armorAdd =
      this.loadout.armorPlates === 'warlord'
        ? 380
        : this.loadout.armorPlates === 'heavy'
        ? 240
        : this.loadout.armorPlates === 'reinforced'
        ? 110
        : 0;
    return spec.massKg + armorAdd;
  }

  private initJoltWorldAsync(): void {
    const token = ++this.joltBuildToken;
    const hf = this.heightfield;
    const cols = this.world.colliders;
    const mapDef = this.activeMap;
    const bounds = this.computeCurrentVehicleBounds();
    const massKg = this.getCurrentMassKg();

    createJoltVehicleWorld(hf, cols, mapDef, bounds, massKg).then((world) => {
      if (this.disposed || token !== this.joltBuildToken) {
        world?.dispose();
        return;
      }
      this.joltWorld?.dispose();
      this.joltWorld = world;
      this.joltWorld?.resetVehicle(
        this.vehicle,
        this.vehicle.x,
        this.vehicle.z,
        this.vehicle.yaw,
        this.loadoutStats.tireRadiusScale
      );
      this.syncVehicleTransform();
    });
  }

  private rebuildWorldAndAtmosphere(): void {
    const preset = GRAPHICS_PRESETS[this.quality];
    setActiveTerrainMap(this.activeMap.id);
    this.heightfield = buildTerrainHeightfield(this.activeMap.id, 1480, preset.terrainSegments);
    setActiveHeightfield(this.heightfield);

    this.renderer.toneMappingExposure = Math.min(0.95, this.activeMap.atmosphere.exposure);
    this.scene.background = new THREE.Color(this.activeMap.atmosphere.fogDay);
    this.fog.color.set(this.activeMap.atmosphere.fogDay);
    this.fog.density = preset.fogDensity * this.activeMap.atmosphere.fogDensityScale;
    this.hemiLight.color.set(this.activeMap.atmosphere.hemiSky);
    this.hemiLight.groundColor.set(this.activeMap.atmosphere.hemiGround);
    this.sunLight.color.set(this.activeMap.atmosphere.sunDay);
    this.sunLight.intensity = Math.min(1.65, this.activeMap.atmosphere.sunIntensity);

    this.scene.remove(this.atmosphere.skyMesh);
    this.scene.remove(this.atmosphere.stormGroup);
    this.atmosphere.dispose();
    this.atmosphere = createAtmosphere(
      this.textures,
      this.activeMap.atmosphere,
      this.activeMap.stormStartZ
    );
    this.atmosphere.setWeather(this.controlSettings.weather);
    this.scene.add(this.atmosphere.skyMesh);
    this.scene.add(this.atmosphere.stormGroup);

    this.scene.remove(this.world.root);
    this.world.dispose();
    this.world = createDesertWorld(this.textures, preset, this.activeMap, this.heightfield);
    this.world.setWeather(this.controlSettings.weather);
    this.scene.add(this.world.root);

    this.scene.remove(this.worldEntities.root);
    this.worldEntities.dispose();
    this.worldEntities = createWorldEntities(this.activeMap, this.world.colliders, {
      waterNormal: this.textures.waterNormal,
      tireTread: this.textures.tireTread,
      tireNormal: this.textures.tireNormal,
    });
    this.scene.add(this.worldEntities.root);

    this.scene.remove(this.combatVfx.root);
    this.combatVfx.dispose();
    this.combatVfx = createCombatVfx(this.buildDestructibleSpots());
    this.scene.add(this.combatVfx.root);

    this.scene.remove(this.npcSystem.root);
    this.npcSystem.dispose();
    this.npcSystem = createNpcSystem(this.activeMap);
    this.npcSystem.setSquadOutfit(this.progression.selectedOutfit);
    this.scene.add(this.npcSystem.root);

    this.tireTracks.reset();
    this.actionState = createActionState(this.activeMap);
    this.activeWorldVehicle = null;
    this.activeVehicleKind = 'car';
    this.activeVehicleName = CAR_BRAND_MAP[this.vehicleId]?.name ?? 'Valkyrie RS';
    this.vehicleSeat = 'driver';
    this.resetRunState();
    this.initJoltWorldAsync();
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
    _camCurrentPos.set(this.vehicle.x + 7.4, this.vehicle.y + 2.8, this.vehicle.z - 8.2);
    _camCurrentLook.set(this.vehicle.x, this.vehicle.y + 1.0, this.vehicle.z + 1.2);
    this.camera.position.copy(_camCurrentPos);
    this.camera.lookAt(_camCurrentLook);
  }

  // --- Public UI Controls ---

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
    this.garageOrbitAngle = 0.2;
    this.placeAvatarBesideVehicle();
    this.avatarRig.root.visible = true;
    this.emitHud();
    this.ensureLoopRunning();
  }

  public openGarage(): void {
    this.phase = 'garage';
    this.pausedRendering = false;
    this.avatarRig.root.visible = false;
    this.carRig.root.visible = true;
    this.garageOrbitAngle = 0.65;
    this.emitHud();
    this.ensureLoopRunning();
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.pausedRendering = false;
    this.avatarRig.root.visible = false;
    this.carRig.root.visible = true;
    this.cockpitRig.root.visible = false;
    this.emitHud();
    this.ensureLoopRunning();
  }

  public selectMap(mapId: MapId): void {
    if (this.activeMap.id === mapId) {
      this.emitHud();
      return;
    }
    this.activeMap = WORLD_MAPS[mapId];
    this.progression.selectedMap = mapId;
    this.controlSettings.weather = this.activeMap.atmosphere.defaultWeather;
    saveControlSettings(this.controlSettings);
    saveProgression(this.progression);
    this.rebuildWorldAndAtmosphere();
    this.emitHud();
  }

  public setPlayMode(mode: PlayModeId): void {
    this.playMode = mode;
    this.emitHud();
  }

  public selectCharacter(charId: CharacterId): void {
    this.progression.selectedCharacter = charId;
    saveProgression(this.progression);
    this.avatarRig.applyCharacter({
      ...CHARACTERS[charId],
      gender: this.progression.selectedGender,
      outfit: this.progression.selectedOutfit,
      fabricAlbedo: this.textures.fabricAlbedo,
      fabricNormal: this.textures.fabricNormal,
    });
    this.avatarRig.setOutfit(this.progression.selectedOutfit);
    this.syncAvatarWeaponMesh();
    this.emitHud();
  }

  public setGender(gender: GenderId): void {
    if (this.progression.selectedGender === gender) return;
    this.progression.selectedGender = gender;
    saveProgression(this.progression);
    this.avatarRig.setGender(gender);
    this.syncAvatarWeaponMesh();
    this.pushEvent(gender === 'female' ? 'Switched to Female character' : 'Switched to Male character');
    this.emitHud();
  }

  public selectOutfit(outfit: OutfitId, payWithGold = false): void {
    const def = OUTFIT_CATALOG[outfit];
    if (!def) return;
    const isFree = def.cashPrice <= 0 && def.goldPrice <= 0;
    if (!isFree && !this.progression.ownedOutfits.includes(outfit)) {
      if (payWithGold) {
        if (this.progression.gold < def.goldPrice) return;
        this.progression.gold -= def.goldPrice;
      } else {
        if (this.progression.cash < def.cashPrice) return;
        this.progression.cash -= def.cashPrice;
      }
      this.progression.ownedOutfits.push(outfit);
      this.sound.playPickup();
      this.pushEvent(`Purchased ${def.name}!`);
    }
    this.progression.selectedOutfit = outfit;
    saveProgression(this.progression);
    this.avatarRig.setOutfit(outfit);
    this.npcSystem.setSquadOutfit(outfit);
    if (isFree || this.progression.ownedOutfits.includes(outfit)) {
      this.pushEvent(`Wearing ${def.name}`);
    }
    this.emitHud();
  }

  public buyVehicle(id: VehicleId, payWithGold = false): void {
    const car = CAR_BRAND_MAP[id];
    if (!car || this.progression.ownedVehicles.includes(id)) {
      this.setVehicleId(id);
      return;
    }
    if (payWithGold) {
      if (!car.goldPrice || this.progression.gold < car.goldPrice) return;
      this.progression.gold -= car.goldPrice;
    } else {
      if (car.cashPrice <= 0 || this.progression.cash < car.cashPrice) return;
      this.progression.cash -= car.cashPrice;
    }
    this.progression.ownedVehicles.push(id);
    this.sound.playPickup();
    this.pushEvent(`Purchased ${car.name}!`);
    this.setVehicleId(id);
  }

  public setVehicleId(id: VehicleId): void {
    this.vehicleId = id;
    this.customVehicleName = null;
    if (this.progression.ownedVehicles.includes(id)) {
      this.progression.selectedVehicle = id;
      saveProgression(this.progression);
    }
    this.activeVehicleKind = 'car';
    this.activeVehicleName = CAR_BRAND_MAP[id]?.name ?? 'Car';
    this.rebuildPlayerCarMesh();
    this.joltWorld?.setVehicleBounds(this.computeCurrentVehicleBounds(), this.getCurrentMassKg());
    this.emitHud();
  }

  public setGarageCameraPreset(preset: GarageCameraPresetId): void {
    this.garageCameraPreset = preset;
    if (preset === 'hero') this.garageOrbitAngle = 0.65;
    else if (preset === 'side') this.garageOrbitAngle = Math.PI * 0.5;
    else this.garageOrbitAngle = Math.PI - 0.35;
    this.emitHud();
  }

  private async loadVerifiedCc0Assets(): Promise<void> {
    const assets: InstalledAssetRecord[] = await fetchInstalledAssetRegistry();
    if (this.disposed) return;
    this.installedAssetCount = assets.length;

    // Load real CC0 Desert Dusk HDRI into scene environment for natural lighting & reflections
    const hdri = assets.find((a) => a.category === 'hdri' || a.format === 'hdr');
    if (hdri && !this.isSoftGl) {
      const envTex = await this.realAssets.loadHdriEnvironment(this.renderer, hdri.localPath);
      if (envTex && !this.disposed) {
        this.envMapTex?.dispose();
        this.envMapTex = envTex;
        this.scene.environment = envTex;
        this.scene.environmentIntensity = 0.58;
      }
    }

    // Scatter verified real CC0 glTF models (barrels, crates, tires, rocks, shrubs) around spawn
    const sp = this.worldEntities.housePos;
    await this.realAssets.scatterFromRegistry(assets, sp.x, sp.z);
    if (!this.disposed) this.emitHud();
  }

  public async spawnApprovedAsset(
    localPath: string,
    category: string,
    count: number,
    placement: string
  ): Promise<number> {
    const clamped = Math.max(1, Math.min(30, count));
    const px = this.vehicle.x;
    const pz = this.vehicle.z;
    const baseHeight =
      category === 'ships' ? 6.5 :
      category === 'buildings' ? 5.2 :
      category === 'aircraft' ? 3.8 :
      category === 'cars' || category === 'vehicles' ? 1.48 :
      category === 'characters' ? 1.78 :
      category === 'vegetation' ? 1.9 :
      1.05;

    let placed = 0;
    const tasks: Array<Promise<boolean>> = [];
    for (let i = 0; i < clamped; i++) {
      let tx = px;
      let tz = pz;
      if (placement === 'highway') {
        tx = px + (i % 2 === 0 ? -12 : 12) + (Math.random() - 0.5) * 4;
        tz = pz + i * 6.5 - clamped * 2;
      } else if (placement === 'harbour') {
        tx = -106 + (Math.random() - 0.5) * 40;
        tz = this.worldEntities.housePos.z + (Math.random() - 0.5) * 30;
      } else if (placement === 'outpost') {
        tx = this.worldEntities.garagePos.x + (Math.random() - 0.5) * 36;
        tz = this.worldEntities.garagePos.z + (Math.random() - 0.5) * 36;
      } else {
        const ang = (i / clamped) * Math.PI * 2;
        const dist = 10 + (i % 4) * 5.5;
        tx = px + Math.cos(ang) * dist;
        tz = pz + Math.sin(ang) * dist;
      }
      tasks.push(
        this.realAssets.placeModel({
          localPath,
          x: tx,
          z: tz,
          targetHeight: baseHeight * (0.9 + Math.random() * 0.25),
          yaw: Math.random() * Math.PI * 2,
          maxDrawDist: 165,
        })
      );
    }
    const outcomes = await Promise.all(tasks);
    placed = outcomes.filter(Boolean).length;
    if (placed > 0) {
      this.installedAssetCount = Math.max(this.installedAssetCount, 1);
      this.pushEvent(`Placed ${placed} real 3D asset${placed === 1 ? '' : 's'} in world`);
      this.sound.playPickup();
      this.emitHud();
    }
    return placed;
  }

  public setAllSquadOrder(order: 'follow' | 'guard'): void {
    const count = this.npcSystem.setAllSquadOrder(order);
    if (count > 0) {
      this.pushEvent(
        order === 'follow' ? `Squad (${count}) moving to follow` : `Squad (${count}) holding position`
      );
    } else {
      this.pushEvent('No active squad members yet');
    }
    this.emitHud();
  }

  public setLoadout(loadout: BuggyLoadout): void {
    this.loadout = { ...loadout };
    this.loadoutStats = computeLoadoutStats(this.loadout);
    this.rebuildPlayerCarMesh();
    this.emitHud();
  }

  public buyWeapon(weaponId: WeaponId, payWithGold = false): void {
    const def = WEAPON_CATALOG[weaponId];
    if (!def) return;
    const costCash = def.cashPrice;
    const costGold = def.goldPrice ?? 0;

    if (weaponId === 'grenade') {
      if (this.progression.cash < costCash) return;
      this.progression.cash -= costCash;
      this.weaponLoadout.grenades = Math.min(6, this.weaponLoadout.grenades + 1);
      saveProgression(this.progression);
      this.sound.playPickup();
      this.pushEvent('Bought +1 Frag Grenade');
      this.emitHud();
      return;
    }

    if (payWithGold) {
      if (!costGold || this.progression.gold < costGold) return;
      this.progression.gold -= costGold;
    } else {
      if (this.progression.cash < costCash) return;
      this.progression.cash -= costCash;
    }

    if (def.slot === 'knife') {
      this.weaponLoadout.hasKnife = true;
      this.weaponLoadout.activeSlot = 'knife';
    } else if (def.slot === 'pistol') {
      this.weaponLoadout.pistolSlot = {
        id: weaponId,
        ammo: def.magSize,
        reserve: def.reserveMax,
        scope: def.defaultScope,
      };
      this.weaponLoadout.activeSlot = 'pistol';
    } else {
      // Strictly max 2 primary guns!
      const p0 = this.weaponLoadout.primarySlots[0];
      const p1 = this.weaponLoadout.primarySlots[1];
      if (!p0) {
        this.weaponLoadout.primarySlots[0] = { id: weaponId, ammo: def.magSize, reserve: def.reserveMax, scope: def.defaultScope };
        this.weaponLoadout.activeSlot = 'primary0';
      } else if (!p1 && p0.id !== weaponId) {
        this.weaponLoadout.primarySlots[1] = { id: weaponId, ammo: def.magSize, reserve: def.reserveMax, scope: def.defaultScope };
        this.weaponLoadout.activeSlot = 'primary1';
      } else {
        const replaceIdx = this.weaponLoadout.activeSlot === 'primary1' ? 1 : 0;
        this.weaponLoadout.primarySlots[replaceIdx] = { id: weaponId, ammo: def.magSize, reserve: def.reserveMax, scope: def.defaultScope };
        this.weaponLoadout.activeSlot = replaceIdx === 1 ? 'primary1' : 'primary0';
      }
    }

    saveProgression(this.progression);
    this.syncAvatarWeaponMesh();
    this.sound.playPickup();
    this.pushEvent(`Equipped ${def.name}`);
    this.emitHud();
  }

  public buyScope(scopeId: ScopeId): void {
    const s = SCOPE_CATALOG[scopeId];
    if (!s || this.weaponLoadout.ownedScopes.includes(scopeId)) return;
    if (this.progression.cash < s.cashPrice) return;
    this.progression.cash -= s.cashPrice;
    this.weaponLoadout.ownedScopes.push(scopeId);
    this.attachScope(scopeId);
    saveProgression(this.progression);
  }

  public attachScope(scopeId: ScopeId): void {
    const entry = this.getActiveWeaponEntry();
    if (!entry) return;
    const def = WEAPON_CATALOG[entry.id];
    if (!def.compatibleScopes.includes(scopeId)) {
      this.pushEvent(`${sName(scopeId)} not compatible with ${def.shortName}`);
      this.emitHud();
      return;
    }
    entry.scope = scopeId;
    this.syncAvatarWeaponMesh();
    this.sound.playPickup();
    this.pushEvent(`Attached ${SCOPE_CATALOG[scopeId].name}`);
    this.emitHud();
  }

  public buySupply(kind: 'armor' | 'medkit' | 'ammo'): void {
    if (kind === 'armor' && this.progression.cash >= 300) {
      this.progression.cash -= 300;
      this.weaponLoadout.armor = 100;
      this.pushEvent('Body Armor 100%');
    } else if (kind === 'medkit' && this.progression.cash >= 200) {
      this.progression.cash -= 200;
      this.weaponLoadout.medkits = Math.min(5, this.weaponLoadout.medkits + 1);
      this.playerHealth = Math.min(100, this.playerHealth + 45);
      this.pushEvent('Bought Field Medkit (+HP)');
    } else if (kind === 'ammo' && this.progression.cash >= 150) {
      this.progression.cash -= 150;
      for (const slot of [...this.weaponLoadout.primarySlots, this.weaponLoadout.pistolSlot]) {
        if (slot) {
          const def = WEAPON_CATALOG[slot.id];
          slot.ammo = def.magSize;
          slot.reserve = def.reserveMax;
        }
      }
      this.pushEvent('All ammo refilled');
    }
    saveProgression(this.progression);
    this.sound.playPickup();
    this.emitHud();
  }

  public selectWeaponSlot(slot: 'primary0' | 'primary1' | 'pistol' | 'knife' | 'grenade'): void {
    if (slot === 'primary0' && !this.weaponLoadout.primarySlots[0]) return;
    if (slot === 'primary1' && !this.weaponLoadout.primarySlots[1]) return;
    if (slot === 'pistol' && !this.weaponLoadout.pistolSlot) return;
    this.weaponLoadout.activeSlot = slot;
    this.reloading = false;
    this.aiming = false;
    this.syncAvatarWeaponMesh();
    this.emitHud();
  }

  public cycleWeaponSlot(dir: 1 | -1): void {
    const slots: Array<'primary0' | 'primary1' | 'pistol' | 'knife' | 'grenade'> = [];
    if (this.weaponLoadout.primarySlots[0]) slots.push('primary0');
    if (this.weaponLoadout.primarySlots[1]) slots.push('primary1');
    if (this.weaponLoadout.pistolSlot) slots.push('pistol');
    if (this.weaponLoadout.hasKnife) slots.push('knife');
    if (this.weaponLoadout.grenades > 0) slots.push('grenade');
    if (slots.length <= 1) return;
    const idx = slots.indexOf(this.weaponLoadout.activeSlot);
    const nextIdx = (idx + dir + slots.length) % slots.length;
    this.selectWeaponSlot(slots[nextIdx]);
  }

  public setControlSettings(next: ControlSettings): void {
    this.controlSettings = { ...this.controlSettings, ...next };
    this.input.setButtonSensitivity(this.controlSettings.buttonSensitivity);
    this.sound.setVolumes(
      this.controlSettings.masterVolume,
      this.controlSettings.sfxVolume,
      this.controlSettings.engineVolume,
      this.controlSettings.radioVolume
    );
    this.atmosphere.setWeather(this.controlSettings.weather);
    this.world.setWeather(this.controlSettings.weather);
    saveControlSettings(this.controlSettings);
    this.emitHud();
  }

  public setWeather(weather: WeatherId): void {
    this.controlSettings.weather = weather;
    this.atmosphere.setWeather(weather);
    this.world.setWeather(weather);
    const px = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
    const pz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
    this.npcSystem.notifyWorldEvent('weather', px, pz, weather);
    saveControlSettings(this.controlSettings);
    this.emitHud();
  }

  public setTouchDrive(partial: Partial<typeof this.touchDrive>): void {
    this.touchDrive = { ...this.touchDrive, ...partial };
  }

  public setTouchFootMove(x: number, y: number, sprint: boolean): void {
    this.touchMoveX = x;
    this.touchMoveY = y;
    this.touchSprint = sprint;
  }

  public addLookDelta(dx: number, dy: number): void {
    const sens = 0.0046 * this.controlSettings.touchSensitivity;
    this.onFootYaw -= dx * sens;
    this.onFootPitch = Math.max(-0.55, Math.min(0.45, this.onFootPitch - dy * sens));
  }

  public setFireHeld(active: boolean): void {
    this.fireHeld = active;
    if (active) this.fireWeapon();
  }

  public toggleAim(): void {
    this.aiming = !this.aiming;
    this.emitHud();
  }

  public triggerJump(): void {
    if (this.controlMode === 'onfoot' && this.playerGrounded) {
      this.playerVy = 6.9;
      this.playerGrounded = false;
    }
  }

  public toggleCrouch(): void {
    this.crouching = !this.crouching;
    if (this.crouching) this.prone = false;
    this.emitHud();
  }

  public toggleProne(): void {
    this.prone = !this.prone;
    if (this.prone) this.crouching = false;
    this.emitHud();
  }

  public toggleAutoDrive(): void {
    if (this.controlMode !== 'vehicle') return;
    this.autoDrive = !this.autoDrive;
    this.pushEvent(this.autoDrive ? 'Auto Drive ON' : 'Auto Drive OFF');
    this.emitHud();
  }

  public setHorn(active: boolean): void {
    if (this.controlMode !== 'vehicle') active = false;
    this.hornActive = active;
    this.sound.unlock();
    this.sound.setHorn(active, this.activeVehicleKind === 'ship' || this.activeVehicleKind === 'boat');
    if (active) {
      this.npcSystem.notifyWorldEvent('horn', this.vehicle.x, this.vehicle.z);
      this.emitHud();
    }
  }

  public switchSeat(targetIndex?: number): void {
    if (this.controlMode !== 'vehicle') return;
    if (typeof targetIndex === 'number') {
      this.seatIndex = Math.max(0, Math.min(3, targetIndex));
      this.vehicleSeat = this.seatIndex === 0 ? 'driver' : 'passenger';
    } else {
      this.vehicleSeat = this.vehicleSeat === 'driver' ? 'passenger' : 'driver';
      this.seatIndex = this.vehicleSeat === 'driver' ? 0 : 1;
    }
    this.pushEvent(
      this.vehicleSeat === 'passenger'
        ? `Passenger seat ${this.seatIndex} — Teammate driving!`
        : 'Back in driver seat'
    );
    this.emitHud();
  }

  public handleTaxiAction(action: 'pay' | 'run' | 'hijack'): void {
    if (!this.taxiPrompt.active) return;
    const fare = this.taxiPrompt.fareCash;
    this.taxiPrompt = { ...this.taxiPrompt, active: false };
    this.matchTaxiEvents++;
    this.recordChallenge('taxi_ride', 1);

    if (action === 'pay') {
      if (this.progression.cash >= fare) {
        this.progression.cash -= fare;
        saveProgression(this.progression);
        this.vehicleSeat = 'passenger';
        this.sound.playPickup();
        this.pushEvent(`Paid $${fare} fare — Enjoy the ride!`);
      }
    } else if (action === 'run') {
      this.controlMode = 'onfoot';
      this.avatarRig.root.visible = true;
      this.placeAvatarBesideVehicle();
      this.wantedSystem.addHeat(18, this.controlSettings.worldChaos);
      this.sound.playImpact(0.35);
      this.pushEvent('Ran from Taxi without paying!');
    } else {
      // Beat driver & hijack!
      this.vehicleSeat = 'driver';
      if (this.activeWorldVehicle) {
        this.activeWorldVehicle.hasBotDriver = false;
        this.activeWorldVehicle.isTraffic = false;
      }
      this.wantedSystem.addHeat(32, this.controlSettings.worldChaos);
      this.sound.playImpact(0.5);
      this.pushEvent('Taxi driver evicted — You control the Taxi!');
    }
    this.emitHud();
  }

  public healNearestTeammate(): void {
    const px = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
    const pz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
    const healed = this.npcSystem.healTeammate(null, 55, px, pz);
    if (!healed) {
      this.pushEvent('All teammates are healthy');
      this.emitHud();
      return;
    }
    if (this.weaponLoadout.medkits > 0) this.weaponLoadout.medkits--;
    this.matchHealedAllies++;
    this.recordChallenge('heal_ally', 1);
    this.sound.playPickup();
    this.pushEvent(`Healed ${healed.name} (+55 HP)!`);
    this.emitHud();
  }

  public talkToNearestNpc(): void {
    if (this.phase !== 'playing') return;
    const px = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
    const pz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
    const npc = this.npcSystem.findNearestInteractable(px, pz, 7.2);
    if (!npc) {
      this.npcDialogue = { ...this.npcDialogue, active: false };
      this.emitHud();
      return;
    }
    const state = this.npcSystem.talkToNpc(npc.id, this.controlSettings.weather);
    if (state) {
      this.sound.playPickup();
      this.npcDialogue = state;
      this.emitHud();
    }
  }

  public npcDialogueAction(
    action: 'info' | 'recruit' | 'follow' | 'guard' | 'dismiss' | 'heal' | 'close'
  ): void {
    if (action === 'close' || !this.npcDialogue.active) {
      this.npcDialogue = { ...this.npcDialogue, active: false };
      this.emitHud();
      return;
    }
    const id = this.npcDialogue.npcId;
    if (action === 'info') {
      const line = this.npcSystem.askNpcInfo(id, this.activeMap.name, this.controlSettings.weather);
      const updated = this.npcSystem.getDialogueState(id, line ?? undefined);
      if (updated) this.npcDialogue = updated;
    } else if (action === 'recruit') {
      if (this.npcSystem.recruitNpc(id)) {
        this.sound.playPickup();
        this.pushEvent(`${this.npcDialogue.name} joined your squad!`);
      }
      const updated = this.npcSystem.getDialogueState(id, "I'm with you! Let's move!");
      if (updated) this.npcDialogue = updated;
    } else if (action === 'follow') {
      this.npcSystem.setNpcOrder(id, 'follow');
      const updated = this.npcSystem.getDialogueState(id, 'Moving with you!');
      if (updated) this.npcDialogue = updated;
    } else if (action === 'guard') {
      this.npcSystem.setNpcOrder(id, 'guard');
      const updated = this.npcSystem.getDialogueState(id, 'Holding this position!');
      if (updated) this.npcDialogue = updated;
    } else if (action === 'dismiss') {
      this.npcSystem.dismissNpc(id);
      this.pushEvent(`${this.npcDialogue.name} left your squad`);
      this.npcDialogue = { ...this.npcDialogue, active: false };
    } else if (action === 'heal') {
      const px = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
      const pz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
      const healed = this.npcSystem.healTeammate(id, 55, px, pz);
      if (healed) {
        if (this.weaponLoadout.medkits > 0) this.weaponLoadout.medkits--;
        this.matchHealedAllies++;
        this.recordChallenge('heal_ally', 1);
        this.sound.playPickup();
        this.pushEvent(`Healed ${healed.name} (+55 HP)!`);
      }
      const updated = this.npcSystem.getDialogueState(id, 'Thanks! Feeling much better.');
      if (updated) this.npcDialogue = updated;
    }
    this.emitHud();
  }

  public toggleControlMode(): void {
    if (this.phase !== 'playing') return;
    if (this.controlMode === 'vehicle') {
      // Exit vehicle smoothly beside door
      this.controlMode = 'onfoot';
      this.input.setControlMode('onfoot');
      this.setHorn(false);
      this.cockpitRig.root.visible = false;
      this.crouching = false;
      this.aiming = false;
      this.playerVy = 0;
      this.playerGrounded = true;
      this.onFootYaw = this.vehicle.yaw;
      this.onFootFacingYaw = this.vehicle.yaw;
      this.onFootPitch = -0.08;
      this.placeAvatarBesideVehicle();
      this.avatarRig.root.visible = true;
      this.taxiPrompt = { ...this.taxiPrompt, active: false };
      if (this.activeWorldVehicle) {
        this.activeWorldVehicle.x = this.vehicle.x;
        this.activeWorldVehicle.y = this.vehicle.y;
        this.activeWorldVehicle.z = this.vehicle.z;
        this.activeWorldVehicle.yaw = this.vehicle.yaw;
        this.activeWorldVehicle.pitch = this.vehicle.pitch;
        this.activeWorldVehicle.roll = this.vehicle.roll;
        this.activeWorldVehicle.obj.visible = true;
        this.activeWorldVehicle = null;
      } else {
        this.carRig.root.visible = true;
      }
      this.pushEvent('Exited vehicle');
    } else {
      // Try entering nearest world vehicle (car, taxi, boat, ship, plane, jet) OR personal car!
      const ap = this.avatarRig.root.position;
      const nearby = this.worldEntities.findNearestEnterable(ap.x, ap.z, 9.5, null);
      const distPersonal = Math.hypot(ap.x - this.vehicle.x, ap.z - this.vehicle.z);

      if (nearby && (!this.carRig.root.visible || Math.hypot(ap.x - nearby.x, ap.z - nearby.z) < distPersonal)) {
        this.activeWorldVehicle = nearby;
        this.activeVehicleKind = nearby.kind;
        this.activeVehicleName = nearby.label;
        this.vehicle.x = nearby.x;
        this.vehicle.y = nearby.y;
        this.vehicle.z = nearby.z;
        this.vehicle.yaw = nearby.yaw;
        this.vehicle.pitch = 0;
        this.vehicle.roll = 0;
        this.vehicle.forwardSpeed = 0;
        this.vehicle.fuel = 100;
        this.vehicle.health = 100;
        nearby.obj.visible = false;
        this.controlMode = 'vehicle';
        this.input.setControlMode('vehicle');
        this.avatarRig.root.visible = false;

        if (nearby.kind === 'taxi' && nearby.hasBotDriver) {
          this.vehicleSeat = 'passenger';
          this.taxiPrompt = {
            active: true,
            driverName: 'City Driver',
            fareCash: 120,
            destination: 'Metro Airport / Bay',
          };
          this.pushEvent('Boarded Taxi — Choose Pay, Run, or Hijack');
        } else if (nearby.hasBotDriver) {
          this.worldEntities.triggerVehicleHitOrShot(nearby, 0, ap.x, ap.z);
          this.vehicleSeat = 'driver';
          this.pushEvent(`Hijacked ${nearby.label}!`);
        } else {
          this.vehicleSeat = 'driver';
          if (nearby.kind === 'boat' || nearby.kind === 'ship' || nearby.kind === 'plane' || nearby.kind === 'jet') {
            this.recordChallenge('sea_air', 1);
          }
          this.pushEvent(`Entered ${nearby.label}`);
        }
        if (nearby.kind === 'car' || nearby.kind === 'taxi') {
          this.joltWorld?.resetVehicle(this.vehicle, nearby.x, nearby.z, nearby.yaw, this.loadoutStats.tireRadiusScale);
        }
      } else if (distPersonal < 9.5) {
        this.activeWorldVehicle = null;
        this.activeVehicleKind = 'car';
        this.activeVehicleName = CAR_BRAND_MAP[this.vehicleId]?.name ?? 'Car';
        this.vehicleSeat = 'driver';
        this.controlMode = 'vehicle';
        this.input.setControlMode('vehicle');
        this.avatarRig.root.visible = false;
        this.pushEvent(`Entered ${this.activeVehicleName}`);
      } else {
        this.pushEvent('No vehicle nearby');
      }
    }
    this.emitHud();
  }

  public fireWeapon(): void {
    if (this.phase !== 'playing' || this.controlMode !== 'onfoot') return;
    if (this.reloading || this.fireCooldown > 0) return;

    const slot = this.weaponLoadout.activeSlot;
    if (slot === 'grenade') {
      this.throwGrenade();
      return;
    }

    if (slot === 'knife') {
      this.fireCooldown = 0.48;
      this.sound.unlock();
      this.sound.playShot('knife');
      this.camera.getWorldPosition(_rayOrigin);
      this.camera.getWorldDirection(_rayDir);
      const hit = this.npcSystem.applyDamageAtRay(_rayOrigin, _rayDir.normalize(), 4.2, 65);
      if (hit) {
        if (hit.defeated) {
          this.npcsDefeated++;
          this.progression.totalKills++;
          this.recordChallenge('defeat_raiders', 1);
          this.progression.cash += 120;
          saveProgression(this.progression);
        }
        this.pushEvent(hit.defeated ? `Knife takedown: ${hit.hitNpc.name}` : `Slashed ${hit.hitNpc.name}`);
      }
      this.emitHud();
      return;
    }

    const entry = this.getActiveWeaponEntry();
    if (!entry) return;
    const def = WEAPON_CATALOG[entry.id];
    if (entry.ammo <= 0) {
      this.reloadWeapon();
      return;
    }

    this.sound.unlock();
    this.sound.playShot(def.id);
    entry.ammo--;
    this.fireCooldown = def.fireRateSec;
    const presetMode = this.controlSettings.playstylePreset;
    const recoilKick =
      presetMode === 'tactical' ? 0.022 : presetMode === 'survival' ? 0.015 : presetMode === 'sandbox' ? 0.004 : 0.008;
    this.onFootPitch = Math.min(0.48, this.onFootPitch + recoilKick * (def.id === 'awm' ? 1.8 : 1));
    this.shakeIntensity = Math.max(this.shakeIntensity, def.id === 'awm' ? 0.24 : presetMode === 'tactical' ? 0.12 : 0.08);
    this.npcSystem.notifyWorldEvent('shot', this.avatarRig.root.position.x, this.avatarRig.root.position.z);
    if (presetMode !== 'sandbox') {
      this.wantedSystem.addHeat(7, this.controlSettings.worldChaos);
    }

    this.camera.getWorldPosition(_rayOrigin);
    this.camera.getWorldDirection(_rayDir);
    _rayDir.normalize();

    const pellets = def.pellets ?? 1;
    let didHit = false;
    const ap = this.avatarRig.root.position;
    _tracerStart.set(ap.x, ap.y + (this.prone ? 0.42 : this.crouching ? 0.92 : 1.32), ap.z);
    _tracerEnd.copy(_rayOrigin).addScaledVector(_rayDir, Math.min(75, def.range));

    // Trigger muzzle flash & eject spinning brass shell casing!
    const barrelRight = new THREE.Vector3(-Math.cos(this.onFootYaw), 0.15, Math.sin(this.onFootYaw));
    const muzzleWorld = _tracerStart.clone().addScaledVector(_rayDir, 0.72);
    this.combatVfx.triggerMuzzleFlash(muzzleWorld, _rayDir);
    this.combatVfx.ejectShellCasing(muzzleWorld, barrelRight);

    for (let p = 0; p < pellets; p++) {
      const dir = _rayDir.clone();
      if (def.spread > 0) {
        dir.x += (Math.random() - 0.5) * def.spread;
        dir.y += (Math.random() - 0.5) * def.spread;
        dir.z += (Math.random() - 0.5) * def.spread;
        dir.normalize();
      }
      const npcHit = this.npcSystem.applyDamageAtRay(_rayOrigin, dir, def.range, def.damage);
      if (npcHit) {
        didHit = true;
        _tracerEnd.copy(npcHit.hitPos);
        if (npcHit.defeated) {
          this.npcsDefeated++;
          this.progression.totalKills++;
          this.progression.cash += 150;
          this.progression.gold += 1;
          this.recordChallenge('defeat_raiders', 1);
          this.wantedSystem.addHeat(24, this.controlSettings.worldChaos);
          saveProgression(this.progression);
          this.pushEvent(`${npcHit.hitNpc.name} eliminated (+$150)`);
        }
        continue;
      }

      // Check shooting destructible barricades/crates
      const destrHit = this.combatVfx.damageDestructibleAtRay(_rayOrigin, dir, def.range, def.damage);
      if (destrHit) {
        didHit = true;
        _tracerEnd.copy(destrHit);
        this.combatVfx.spawnBulletHole(destrHit, dir.clone().negate());
        continue;
      }

      // Check shooting Player House door to swing it open/closed
      const hp = this.worldEntities.housePos;
      if (Math.hypot(hp.x - _rayOrigin.x, hp.z - _rayOrigin.z) < 28) {
        const doorCenter = new THREE.Vector3(hp.x, groundHeightAt(hp.x, hp.z) + 1.4, hp.z + 3.4);
        const toDoor = doorCenter.sub(_rayOrigin);
        const dp = toDoor.dot(dir);
        if (dp > 0 && dp < 28 && toDoor.lengthSq() - dp * dp < 1.3 * 1.3) {
          this.worldEntities.playerHouse.toggleDoor();
          this.combatVfx.spawnBulletHole(_rayOrigin.clone().addScaledVector(dir, dp), dir.clone().negate());
        }
      }

      // Check shooting Police Interceptors
      if (this.wantedSystem.damageAtRay(_rayOrigin, dir, def.range, def.damage)) {
        didHit = true;
        this.wantedSystem.addHeat(20, this.controlSettings.worldChaos);
        continue;
      }

      // Check shooting ejected hostile drivers
      const drvHit = this.worldEntities.damageEjectedDriverAtRay(_rayOrigin, dir, def.range, def.damage);
      if (drvHit) {
        didHit = true;
        if (drvHit.defeated) {
          this.npcsDefeated++;
          this.recordChallenge('defeat_raiders', 1);
          this.progression.cash += 100;
          this.wantedSystem.addHeat(24, this.controlSettings.worldChaos);
          saveProgression(this.progression);
        }
        continue;
      }

      // Check shooting moving traffic cars -> bullet hole + dent + bot driver jumps out!
      for (const veh of this.worldEntities.vehicles) {
        if (!veh.obj.visible || veh.kind === 'boat' || veh.kind === 'ship' || veh.kind === 'plane' || veh.kind === 'jet') continue;
        const toV = new THREE.Vector3(veh.x - _rayOrigin.x, veh.y + 0.8 - _rayOrigin.y, veh.z - _rayOrigin.z);
        const proj = toV.dot(dir);
        if (proj > 0 && proj < def.range && toV.lengthSq() - proj * proj < 2.2 * 2.2) {
          const hitPos = _rayOrigin.clone().addScaledVector(dir, proj);
          this.combatVfx.spawnBulletHole(hitPos, dir.clone().negate());
          veh.carRig?.applyImpactDeform(veh.obj.worldToLocal(hitPos.clone()), 0.08);
          if (veh.isTraffic && veh.hasBotDriver) {
            const msg = this.worldEntities.triggerVehicleHitOrShot(veh, def.damage, ap.x, ap.z);
            if (msg) this.pushEvent(msg);
            this.wantedSystem.addHeat(16, this.controlSettings.worldChaos);
          }
          didHit = true;
          break;
        }
      }

      // Bullet holes on nearby solid building/wall colliders
      if (!didHit) {
        for (const c of this.world.colliders) {
          if (c.height < 1.2) continue;
          const toC = new THREE.Vector3(c.x - _rayOrigin.x, _rayOrigin.y + dir.y * Math.hypot(c.x - _rayOrigin.x, c.z - _rayOrigin.z) - _rayOrigin.y, c.z - _rayOrigin.z);
          const proj = toC.dot(dir);
          if (proj > 1.2 && proj < Math.min(75, def.range) && toC.lengthSq() - proj * proj < c.radius * c.radius) {
            const hitPos = _rayOrigin.clone().addScaledVector(dir, Math.max(1, proj - c.radius * 0.88));
            const norm = new THREE.Vector3(hitPos.x - c.x, 0, hitPos.z - c.z).normalize();
            this.combatVfx.spawnBulletHole(hitPos, norm);
            _tracerEnd.copy(hitPos);
            break;
          }
        }
      }
    }

    if (!didHit || pellets === 1) {
      this.spawnTracer(_tracerStart, _tracerEnd);
    }
    if (entry.ammo === 0 && entry.reserve > 0) this.reloadWeapon();
    this.emitHud();
  }

  public throwGrenade(): void {
    if (this.phase !== 'playing' || this.weaponLoadout.grenades <= 0) return;
    this.weaponLoadout.grenades--;
    this.sound.unlock();
    this.sound.playShot('grenade');
    const ap = this.avatarRig.root.position;
    this.camera.getWorldDirection(_rayDir);
    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    mesh.position.set(ap.x, ap.y + 1.4, ap.z);
    this.scene.add(mesh);
    this.grenades.push({
      mesh,
      pos: mesh.position.clone(),
      vel: _rayDir.clone().multiplyScalar(17).add(new THREE.Vector3(0, 6.2, 0)),
      ttl: 3.0,
    });
    this.pushEvent('Frag Grenade out! (3s fuse)');
    this.emitHud();
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const line = new THREE.Line(geo, this.tracerMat);
    this.scene.add(line);
    this.tracerLines.push({ mesh: line, ttl: 0.065, geo });
  }

  public reloadWeapon(): void {
    if (this.phase !== 'playing' || this.controlMode !== 'onfoot') return;
    const entry = this.getActiveWeaponEntry();
    if (!entry) return;
    const def = WEAPON_CATALOG[entry.id];
    if (this.reloading || entry.ammo >= def.magSize || entry.reserve <= 0) return;
    this.sound.unlock();
    this.sound.playReload();
    this.reloading = true;
    this.reloadTimer = 1.15;
    this.pushEvent('Reloading...');
    this.emitHud();
  }

  public interactNearest(): void {
    if (this.phase !== 'playing') return;
    const px = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
    const pz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;

    if (Math.hypot(px - this.worldEntities.storePos.x, pz - this.worldEntities.storePos.z) < 12) {
      this.callbacks.onOpenStore?.();
      return;
    }
    if (Math.hypot(px - this.worldEntities.garagePos.x, pz - this.worldEntities.garagePos.z) < 12) {
      this.callbacks.onOpenGarage?.();
      return;
    }

    const pickup = this.worldEntities.findNearestPickup(px, pz, 4.5);
    if (pickup) {
      this.collectWorldPickup(pickup);
      return;
    }

    const npc = this.npcSystem.findNearestInteractable(px, pz, 7.2);
    if (npc) {
      this.talkToNearestNpc();
    }
  }

  private collectWorldPickup(pickup: NonNullable<ReturnType<WorldEntitiesSystem['findNearestPickup']>>): void {
    pickup.collected = true;
    pickup.respawnTimer = 45;
    pickup.mesh.visible = false;
    this.matchPickups++;
    this.recordChallenge('pickup_gear', 1);
    this.sound.playPickup();

    if (pickup.kind === 'armor') {
      this.weaponLoadout.armor = 100;
    } else if (pickup.kind === 'grenade') {
      this.weaponLoadout.grenades = Math.min(6, this.weaponLoadout.grenades + 2);
    } else if (pickup.kind === 'medkit') {
      this.weaponLoadout.medkits = Math.min(5, this.weaponLoadout.medkits + 1);
      this.playerHealth = Math.min(100, this.playerHealth + 35);
    } else if (pickup.kind === 'knife') {
      this.weaponLoadout.hasKnife = true;
    } else if (pickup.kind === 'ammo') {
      for (const s of [...this.weaponLoadout.primarySlots, this.weaponLoadout.pistolSlot]) {
        if (s) s.reserve = WEAPON_CATALOG[s.id].reserveMax;
      }
    } else if (pickup.kind === 'scope' && pickup.scopeId) {
      if (!this.weaponLoadout.ownedScopes.includes(pickup.scopeId)) {
        this.weaponLoadout.ownedScopes.push(pickup.scopeId);
      }
      this.attachScope(pickup.scopeId);
    } else if (pickup.kind === 'weapon' && pickup.weaponId) {
      const def = WEAPON_CATALOG[pickup.weaponId];
      if (def.slot === 'pistol') {
        this.weaponLoadout.pistolSlot = { id: pickup.weaponId, ammo: def.magSize, reserve: def.reserveMax, scope: def.defaultScope };
        this.weaponLoadout.activeSlot = 'pistol';
      } else {
        const idx = this.weaponLoadout.primarySlots[1] === null ? 1 : 0;
        this.weaponLoadout.primarySlots[idx] = { id: pickup.weaponId, ammo: def.magSize, reserve: def.reserveMax, scope: def.defaultScope };
        this.weaponLoadout.activeSlot = idx === 1 ? 'primary1' : 'primary0';
      }
      this.syncAvatarWeaponMesh();
    }
    this.pushEvent(`Picked up ${pickup.label}`);
    this.emitHud();
  }

  public recover(): void {
    if (this.phase !== 'playing') return;
    this.joltWorld?.recoverVehicle(
      this.vehicle,
      this.activeMap,
      this.world.colliders,
      this.loadoutStats.tireRadiusScale
    );
    this.syncVehicleTransform();
    this.pushEvent('Recovered vehicle');
    this.emitHud();
  }

  public startGame(): void {
    this.sound.unlock();
    this.controlMode = 'vehicle';
    this.activeVehicleKind = 'car';
    this.activeVehicleName = CAR_BRAND_MAP[this.vehicleId]?.name ?? 'Car';
    this.activeWorldVehicle = null;
    this.vehicleSeat = 'driver';
    this.avatarRig.root.visible = false;
    this.carRig.root.visible = true;
    this.resetRunState();

    const needsCountdown =
      this.playMode === 'time_trial' || this.playMode === 'checkpoint_race';
    this.phase = needsCountdown ? 'countdown' : 'playing';
    this.countdownTimer = needsCountdown ? 3.0 : 0;
    this.pausedRendering = false;
    this.lastFrameTime = performance.now();

    _camCurrentPos.set(
      this.vehicle.x - Math.sin(this.vehicle.yaw) * 8.2,
      this.vehicle.y + 3.2,
      this.vehicle.z - Math.cos(this.vehicle.yaw) * 8.2
    );
    _camCurrentLook.set(this.vehicle.x, this.vehicle.y + 1.1, this.vehicle.z);
    this.camera.position.copy(_camCurrentPos);
    this.camera.lookAt(_camCurrentLook);

    this.pushEvent(`${this.activeMap.name} — Press F to exit · H Horn · B Seat`);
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
    this.setHorn(false);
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

  public setRadioStation(station: RadioStationId): void {
    this.sound.unlock();
    this.sound.setRadioStation(station);
    this.emitHud();
  }

  public cycleRadioStation(): void {
    const order: RadioStationId[] = ['off', 'wasteland_rock', 'synthwave', 'acoustic'];
    const cur = this.sound.getRadioStation();
    const next = order[(order.indexOf(cur) + 1) % order.length];
    this.sound.unlock();
    this.sound.setRadioStation(next);
    this.pushEvent(
      next === 'off'
        ? 'Radio OFF'
        : next === 'wasteland_rock'
        ? 'DEADLINE 99.7 FM — Synth-Rock'
        : next === 'synthwave'
        ? 'OUTRUN 104.2 — Nightwave'
        : 'DUSTLINE AM — Acoustic'
    );
    this.emitHud();
  }

  public startMission(id: MissionTypeId): void {
    this.sound.unlock();
    const def = startMission(this.missionState, id, this.activeMap, this.npcsDefeated);
    this.sound.playMissionCue('start');
    this.pushEvent(`Mission: ${def.title}`);
    this.emitHud();
  }

  public cancelMission(): void {
    this.missionState.activeId = null;
    this.pushEvent('Mission canceled');
    this.emitHud();
  }

  public openPhotoMode(): void {
    if (this.phase !== 'playing') return;
    const baseYaw = this.controlMode === 'onfoot' ? this.onFootYaw : this.vehicle.yaw;
    this.photoMode = {
      ...this.photoMode,
      active: true,
      yaw: baseYaw + 0.65,
      pitch: 0.16,
      distance: this.controlMode === 'onfoot' ? 4.4 : 7.8,
      fov: Math.round(this.camera.fov),
      sandstormLevel: Math.max(this.stormIntensity, this.photoMode.sandstormLevel),
    };
    this.setHorn(false);
    this.fireHeld = false;
    this.input.clearTouch();
    this.emitHud();
  }

  public closePhotoMode(): void {
    this.photoMode.active = false;
    this.photoDragging = false;
    this.emitHud();
  }

  public updatePhotoMode(partial: Partial<PhotoModeState>): void {
    this.photoMode = { ...this.photoMode, ...partial };
    this.emitHud();
  }

  public capturePhotoSnapshot(): void {
    try {
      this.renderer.render(this.scene, this.camera);
      const dataUrl = this.renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `frontline-photo-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      this.pushEvent('Snapshot saved!');
      this.emitHud();
    } catch {
      this.pushEvent('Snapshot capture unavailable');
      this.emitHud();
    }
  }

  public setQuality(q: GraphicsQuality): void {
    if (this.quality === q) return;
    this.quality = q;
    const preset = GRAPHICS_PRESETS[q];
    const pr = this.isSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio);
    this.currentPixelRatio = pr;
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = !this.isSoftGl && preset.shadows;
    this.sunLight.castShadow = !this.isSoftGl && preset.shadows;
    this.postPipeline.setQuality(q);
    if (this.pausedRendering) this.renderer.render(this.scene, this.camera);
    this.emitHud();
  }

  private resetRunState(): void {
    this.vehicle = createInitialVehicleState(this.activeMap, this.loadoutStats.tireRadiusScale);
    this.world.resetPickups();
    this.actionState = createActionState(this.activeMap);
    this.npcSystem.resetAll();
    this.wantedSystem.reset();
    this.sirenTimer = 0;
    this.dustSystem.reset();
    this.tireTracks.reset();
    this.photoMode.active = false;
    this.missionState.activeId = null;
    this.joltWorld?.resetVehicle(
      this.vehicle,
      this.activeMap.startPos.x,
      this.activeMap.startPos.z,
      this.activeMap.startPos.yaw,
      this.loadoutStats.tireRadiusScale
    );
    this.input.setControlMode('vehicle');
    this.controlMode = 'vehicle';
    this.playerHealth = 100;
    this.weaponLoadout.armor = Math.max(50, this.weaponLoadout.armor);
    this.reloading = false;
    this.fireCooldown = 0;
    this.crouching = false;
    this.aiming = false;
    this.damageFlash = 0;
    this.npcDialogue = { ...this.npcDialogue, active: false };
    this.npcsDefeated = 0;
    this.matchPickups = 0;
    this.matchTaxiEvents = 0;
    this.matchHealedAllies = 0;
    this.defeatReason = null;
    this.runElapsed = 0;
    this.physicsAccum = 0;
    this.stormTimeLeft = this.activeMap.stormDurationSec;
    this.stormZ = this.activeMap.stormStartZ;
    this.lastTrackX = this.vehicle.x;
    this.lastTrackZ = this.vehicle.z;
    this.syncVehicleTransform();
  }

  private finishMatch(victory: boolean, reason: DefeatReason): void {
    this.phase = victory ? 'victory' : 'defeat';
    this.defeatReason = reason;
    this.setHorn(false);
    this.input.clearTouch();
    this.sound.update({ active: false, speedRatio: 0, boosting: false, stormProximity: 0 });
    if (victory) this.sound.playVictory();

    const distKm = this.vehicle.distanceDriven / 1000;
    const cashEarned = Math.round(
      (victory ? 800 : 200) +
        this.npcsDefeated * 120 +
        distKm * 180 +
        this.matchPickups * 60 +
        this.matchHealedAllies * 90
    );
    const goldEarned = (victory ? 8 : 2) + Math.floor(this.npcsDefeated / 2);

    this.progression.cash += cashEarned;
    this.progression.gold += goldEarned;
    if (victory) {
      const key = recordBestTimeKey(this.activeMap.id, this.playMode);
      const prev = this.progression.bestTimesSec[key];
      if (prev == null || this.runElapsed < prev) {
        this.progression.bestTimesSec[key] = this.runElapsed;
      }
    }
    saveProgression(this.progression);

    this.lastReward = {
      victory,
      cashEarned,
      goldEarned,
      kills: this.npcsDefeated,
      distanceKm: distKm,
      pickups: this.matchPickups,
      taxiEvents: this.matchTaxiEvents,
      teammatesHealed: this.matchHealedAllies,
    };
    this.emitHud();
  }

  private pushEvent(text: string): void {
    this.lastEventText = text;
    this.lastEventId++;
  }

  private placeAvatarBesideVehicle(): void {
    const sinY = Math.sin(this.vehicle.yaw);
    const cosY = Math.cos(this.vehicle.yaw);
    const ax = this.vehicle.x + cosY * 2.25;
    const az = this.vehicle.z - sinY * 2.25;
    const ay = Math.max(WATER_LEVEL + 0.1, groundHeightAt(ax, az));
    this.avatarRig.root.position.set(ax, ay, az);
    this.avatarRig.root.rotation.y = this.vehicle.yaw;
  }

  private syncVehicleTransform(): void {
    if (this.activeWorldVehicle) {
      this.activeWorldVehicle.obj.visible = true;
      this.activeWorldVehicle.x = this.vehicle.x;
      this.activeWorldVehicle.y = this.vehicle.y;
      this.activeWorldVehicle.z = this.vehicle.z;
      this.activeWorldVehicle.yaw = this.vehicle.yaw;
      this.activeWorldVehicle.pitch = this.vehicle.pitch;
      this.activeWorldVehicle.roll = this.vehicle.roll;
      this.activeWorldVehicle.obj.position.set(this.vehicle.x, this.vehicle.y, this.vehicle.z);
      this.activeWorldVehicle.obj.rotation.set(this.vehicle.pitch, this.vehicle.yaw, this.vehicle.roll, 'YXZ');
      if (this.activeWorldVehicle.carRig) {
        this.applyCarWheelAnim(this.activeWorldVehicle.carRig, this.vehicle.steerAngle, this.vehicle.wheelSpin, this.vehicle.suspOffsets);
      }
      if (this.activeWorldVehicle.prop) {
        this.activeWorldVehicle.prop.rotation.z += 0.55;
      }
      return;
    }

    this.carRig.root.position.set(this.vehicle.x, this.vehicle.y, this.vehicle.z);
    this.carRig.root.rotation.set(this.vehicle.pitch, this.vehicle.yaw, this.vehicle.roll, 'YXZ');
    this.applyCarWheelAnim(this.carRig, this.vehicle.steerAngle, this.vehicle.wheelSpin, this.vehicle.suspOffsets);
  }

  private applyCarWheelAnim(
    rig: ArticulatedCarRig,
    steerAngle: number,
    wheelSpin: number,
    suspOffsets: [number, number, number, number]
  ): void {
    for (let i = 0; i < 4; i++) {
      const piv = rig.wheelPivots[i];
      if (piv) {
        piv.rotation.y = i < 2 ? steerAngle : 0;
        piv.position.y = (suspOffsets[i] ?? 0) * 0.5 + rig.wheelBaseY;
      }
      const wm = rig.wheelMeshes[i];
      if (wm) {
        wm.rotation.x = wheelSpin;
      }
    }
    rig.brakeLights.color.set(this.vehicle.braking ? '#ff2a2a' : '#7a1c1c');
  }

  private updateSunShadowAnchor(): void {
    const sx = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
    const sz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
    const sy = this.controlMode === 'onfoot' ? this.avatarRig.root.position.y : this.vehicle.y;
    this.sunLight.target.position.set(sx, sy, sz);
    this.sunLight.position.set(
      sx + this.atmosphere.sunDirection.x * 120,
      sy + this.atmosphere.sunDirection.y * 120,
      sz + this.atmosphere.sunDirection.z * 120
    );
  }

  private updateCamera(dt: number): void {
    if (this.photoMode.active) {
      this.cockpitRig.root.visible = false;
      const fx = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
      const fy = this.controlMode === 'onfoot' ? this.avatarRig.root.position.y : this.vehicle.y;
      const fz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
      const dist = this.photoMode.distance;
      const cp = Math.cos(this.photoMode.pitch);
      const sp = Math.sin(this.photoMode.pitch);
      const cx = fx + Math.sin(this.photoMode.yaw) * dist * cp;
      const cz = fz + Math.cos(this.photoMode.yaw) * dist * cp;
      const floor = groundHeightAt(cx, cz);
      const cy = Math.max(floor + 0.45, fy + 1.15 + this.photoMode.heightOffset + dist * sp);
      this.camera.position.lerp(_camDesired.set(cx, cy, cz), 1 - Math.exp(-12 * dt));
      this.camera.lookAt(_camLookTarget.set(fx, fy + 1.0 + this.photoMode.heightOffset * 0.25, fz));
      if (Math.abs(this.camera.fov - this.photoMode.fov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.photoMode.fov, 10, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    const showCockpit =
      this.phase === 'playing' &&
      this.controlMode === 'vehicle' &&
      this.cameraMode === 'hood' &&
      (this.activeVehicleKind === 'car' || this.activeVehicleKind === 'taxi');
    const speedKmh = Math.abs(this.vehicle.forwardSpeed) * 3.6;
    const rpm = this.joltWorld ? this.joltWorld.getEngineRPM() / 6800 : Math.min(1, speedKmh / 180);
    const gear = this.vehicle.forwardSpeed < -0.5 ? 'R' : speedKmh < 2 ? 'N' : String(Math.min(5, 1 + Math.floor(speedKmh / 35)));
    this.cockpitRig.update({
      visible: showCockpit,
      steerAngle: this.vehicle.steerAngle,
      speedKmh,
      rpmRatio: rpm,
      fuelPct: this.vehicle.fuel,
      gear,
      boostPct: this.vehicle.boost,
    });

    if (this.phase === 'title' || this.phase === 'maps') {
      const angle = this.elapsed * 0.14 + 0.55;
      _camDesired.set(
        this.vehicle.x + Math.sin(angle) * 9.8,
        this.vehicle.y + 2.85,
        this.vehicle.z + Math.cos(angle) * 9.8
      );
      _camLookTarget.set(this.vehicle.x, this.vehicle.y + 1.0, this.vehicle.z);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-3.0 * dt));
      this.camera.lookAt(_camLookTarget);
      return;
    }

    if (this.phase === 'characters') {
      if (!this.garageDragging) this.garageOrbitAngle += dt * 0.18;
      const ap = this.avatarRig.root.position;
      // Centered cleanly between narrow left/right sidebars!
      _camDesired.set(
        ap.x + Math.sin(this.garageOrbitAngle) * 3.3,
        ap.y + 1.32,
        ap.z + Math.cos(this.garageOrbitAngle) * 3.3
      );
      _camLookTarget.set(ap.x, ap.y + 0.96, ap.z);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-7.0 * dt));
      this.camera.lookAt(_camLookTarget);
      if (Math.abs(this.camera.fov - 42) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 42, 6, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.phase === 'garage') {
      let camAngle = this.garageOrbitAngle;
      let camDist = 6.8;
      let camH = 2.1;
      if (this.garageCameraPreset === 'hero') {
        if (!this.garageDragging) this.garageOrbitAngle += dt * 0.16;
        camAngle = this.garageOrbitAngle;
      } else if (this.garageCameraPreset === 'side') {
        camAngle = this.garageDragging ? this.garageOrbitAngle : Math.PI * 0.5;
        camDist = 6.2;
        camH = 1.5;
      } else {
        camAngle = this.garageDragging ? this.garageOrbitAngle : Math.PI - 0.35;
        camDist = 6.0;
        camH = 1.65;
      }
      _camDesired.set(
        this.vehicle.x + Math.sin(camAngle) * camDist,
        this.vehicle.y + camH,
        this.vehicle.z + Math.cos(camAngle) * camDist
      );
      _camLookTarget.set(this.vehicle.x, this.vehicle.y + 0.85, this.vehicle.z);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-6.5 * dt));
      this.camera.lookAt(_camLookTarget);
      return;
    }

    if (this.controlMode === 'onfoot') {
      const ap = this.avatarRig.root.position;
      const sinY = Math.sin(this.onFootYaw);
      const cosY = Math.cos(this.onFootYaw);
      const rightX = -cosY;
      const rightZ = sinY;
      const activeScope = this.getActiveScope();
      const isScoped = this.aiming && (activeScope === 'sniper_8x' || activeScope === 'acog_4x');
      const camDist = isScoped ? 0.25 : this.aiming ? 2.1 : 3.9;
      const shoulder = isScoped ? 0 : this.aiming ? 0.65 : 0.52;
      const camH = this.crouching ? 1.32 : 1.72;
      const pitchOffset = Math.sin(this.onFootPitch) * camDist;

      const camX = ap.x - sinY * camDist + rightX * shoulder;
      const camZ = ap.z - cosY * camDist + rightZ * shoulder;
      const gAtCam = groundHeightAt(camX, camZ);
      _camDesired.set(camX, Math.max(gAtCam + 0.48, ap.y + camH - pitchOffset), camZ);
      _camLookTarget.set(
        ap.x + sinY * 18 + rightX * shoulder * 0.5,
        ap.y + (this.crouching ? 1.05 : 1.48) + Math.sin(this.onFootPitch) * 18,
        ap.z + cosY * 18 + rightZ * shoulder * 0.5
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-13.0 * dt));
      this.camera.lookAt(_camLookTarget);

      const targetFov = this.aiming ? SCOPE_CATALOG[activeScope].zoomFov : this.controlSettings.cameraFov;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 12, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Vehicle / Boat / Ship / Plane / Jet Camera
    const v = this.vehicle;
    const sinY = Math.sin(v.yaw);
    const cosY = Math.cos(v.yaw);
    const isAir = this.activeVehicleKind === 'plane' || this.activeVehicleKind === 'jet';
    const isBigShip = this.activeVehicleKind === 'ship';

    let targetFov = this.controlSettings.cameraFov + (v.boosting ? 7 : 0);
    if (this.cameraMode === 'hood') {
      const lx = this.activeVehicleKind === 'car' || this.activeVehicleKind === 'taxi' ? -0.34 : 0;
      const camX = v.x + cosY * lx + sinY * 0.35;
      const camZ = v.z - sinY * lx + cosY * 0.35;
      const camY = v.y + (isBigShip ? 3.8 : isAir ? 1.85 : 1.38);
      _camDesired.set(camX, camY, camZ);
      _camLookTarget.set(camX + sinY * 32, camY - Math.sin(v.pitch) * 18, camZ + cosY * 32);
      _camCurrentPos.copy(_camDesired);
      _camCurrentLook.copy(_camLookTarget);
      targetFov = this.controlSettings.cameraFov + 4;
    } else {
      const dist = isBigShip ? 18 : isAir ? 14.5 : this.cameraMode === 'far' ? 11.4 : 7.8;
      const height = isBigShip ? 7.2 : isAir ? 5.2 : this.cameraMode === 'far' ? 4.2 : 3.0;
      const camX = v.x - sinY * dist;
      const camZ = v.z - cosY * dist;
      const floor = isAir ? WATER_LEVEL : groundHeightAt(camX, camZ);
      _camDesired.set(camX, Math.max(v.y + height, floor + 1.2), camZ);
      _camLookTarget.set(v.x + sinY * 6, v.y + (isBigShip ? 2.2 : 1.1), v.z + cosY * 6);
      _camCurrentPos.lerp(_camDesired, 1 - Math.exp(-8.5 * dt));
      _camCurrentLook.lerp(_camLookTarget, 1 - Math.exp(-11.0 * dt));
    }

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);
    const s = this.shakeIntensity * 0.25;
    this.camera.position.set(
      _camCurrentPos.x + Math.sin(this.elapsed * 52) * s,
      _camCurrentPos.y + Math.cos(this.elapsed * 45) * s * 0.65,
      _camCurrentPos.z
    );
    this.camera.lookAt(_camCurrentLook);
    // Subtle dynamic camera banking tilt into high-speed turns
    const targetBank = isAir
      ? v.roll * 0.28
      : THREE.MathUtils.clamp(-v.steerAngle * Math.min(1, speedKmh / 95) * 0.06, -0.045, 0.045);
    this.camBankRoll = THREE.MathUtils.damp(this.camBankRoll, targetBank, 7, dt);
    this.camera.rotation.z += this.camBankRoll;

    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private getNearestObjectiveInfo(): { dist: number; bearingDeg: number; label: string } {
    const px = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
    const pz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
    const pYaw = this.controlMode === 'onfoot' ? this.onFootYaw : this.vehicle.yaw;

    let bestDist = Infinity;
    let bestLabel = '';
    let bestDx = 0;
    let bestDz = 0;
    for (const fv of this.world.fuelVisuals) {
      if (fv.collected) continue;
      const dx = fv.x - px;
      const dz = fv.z - pz;
      const d = Math.hypot(dx, dz);
      if (d < bestDist) {
        bestDist = d;
        bestLabel = fv.label;
        bestDx = dx;
        bestDz = dz;
      }
    }
    if (!Number.isFinite(bestDist)) return { dist: 0, bearingDeg: 0, label: '' };
    const ang = Math.atan2(bestDx, bestDz);
    let diff = ang - pYaw;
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
    const gear =
      this.vehicle.forwardSpeed < -0.8
        ? 'R'
        : speedKmh < 2
        ? 'N'
        : String(Math.min(5, 1 + Math.floor(speedKmh / 35)));

    const px = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
    const pz = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
    const pYaw = this.controlMode === 'onfoot' ? this.onFootYaw : this.vehicle.yaw;

    const nearWorldVeh =
      this.controlMode === 'onfoot'
        ? this.worldEntities.findNearestEnterable(px, pz, 9.5, null)
        : null;
    const nearPersonal =
      this.controlMode === 'onfoot' &&
      this.carRig.root.visible &&
      Math.hypot(px - this.vehicle.x, pz - this.vehicle.z) < 9.5;
    const nearPickupObj = this.worldEntities.findNearestPickup(px, pz, 4.5);
    const nearNpc =
      this.controlMode === 'onfoot' ? this.npcSystem.findNearestInteractable(px, pz, 7.2) : null;
    if (this.npcDialogue.active) {
      const target = this.npcSystem.npcs.find((n) => n.id === this.npcDialogue.npcId);
      if (!target || !target.alive || Math.hypot(target.x - px, target.z - pz) > 12) {
        this.npcDialogue = { ...this.npcDialogue, active: false };
      } else {
        this.npcDialogue = {
          ...this.npcDialogue,
          hp: Math.round(target.hp),
          maxHp: target.maxHp,
          recruited: target.recruited,
          order: target.order,
          needsHeal: target.downed || target.hp < target.maxHp * 0.92,
        };
      }
    }
    const teammates = this.npcSystem.getTeammates(
      px,
      pz,
      pYaw,
      this.controlMode === 'vehicle',
      this.vehicleSeat === 'driver'
    );
    const healable = teammates.find((t) => t.needsHeal);

    const activeEntry = this.getActiveWeaponEntry();
    const activeWDef = WEAPON_CATALOG[this.getActiveWeaponId()];

    this.callbacks.onHudUpdate({
      phase: this.phase,
      playMode: this.playMode,
      controlMode: this.controlMode,
      activeVehicleKind: this.activeVehicleKind,
      activeVehicleName: this.activeVehicleName,
      vehicleSeat: this.vehicleSeat,
      altitudeM: Math.max(0, Math.round(this.vehicle.y - WATER_LEVEL)),
      selectedMap: this.activeMap.id,
      selectedMapName: this.activeMap.name,
      selectedCharacter: this.progression.selectedCharacter,
      selectedGender: this.progression.selectedGender,
      selectedOutfit: this.progression.selectedOutfit,
      vehicleId: this.vehicleId,
      energyShieldActive: this.energyShieldTimer > 0,
      superSpeedActive: this.superSpeedTimer > 0,
      abilityCooldowns: { ...this.abilityCooldowns },
      countdownValue: Math.ceil(this.countdownTimer),
      defeatReason: this.defeatReason,
      speedKmh,
      rpmRatio: Math.min(1, speedKmh / 200),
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
      bestTimeSec: this.progression.bestTimesSec[recordBestTimeKey(this.activeMap.id, this.playMode)] ?? null,
      distanceDriven: Math.round(this.vehicle.distanceDriven),
      targetBearingDeg: nearest.bearingDeg,
      targetDistance: Math.round(nearest.dist),
      targetLabel: nearest.label,
      cameraMode: this.cameraMode,
      quality: this.quality,
      weather: this.controlSettings.weather,
      muted: this.sound.isMuted(),
      radioStation: this.sound.getRadioStation(),
      radioBroadcastLine: this.sound.getBroadcastLine(),
      isOnRoad: this.vehicle.isOnRoad,
      inWater: isPointInWater(px, pz, this.activeMap.id),
      playerHealth: Math.round(this.playerHealth),
      playerArmor: Math.round(this.weaponLoadout.armor),
      ammo: activeEntry?.ammo ?? 1,
      magSize: activeWDef.magSize,
      reserveAmmo: activeEntry?.reserve ?? (this.weaponLoadout.activeSlot === 'grenade' ? this.weaponLoadout.grenades : 1),
      reloading: this.reloading,
      aiming: this.aiming,
      activeScope: this.getActiveScope(),
      activeWeaponName: activeWDef.shortName,
      weaponLoadout: {
        ...this.weaponLoadout,
        primarySlots: [
          this.weaponLoadout.primarySlots[0] ? { ...this.weaponLoadout.primarySlots[0] } : null,
          this.weaponLoadout.primarySlots[1] ? { ...this.weaponLoadout.primarySlots[1] } : null,
        ],
        pistolSlot: this.weaponLoadout.pistolSlot ? { ...this.weaponLoadout.pistolSlot } : null,
      },
      crouching: this.crouching,
      prone: this.prone,
      autoDrive: this.autoDrive,
      seatIndex: this.seatIndex,
      dayProgress: this.dayProgress,
      nearVehicle: Boolean(nearWorldVeh || nearPersonal),
      nearVehicleLabel: nearWorldVeh?.label ?? (nearPersonal ? CAR_BRAND_MAP[this.vehicleId]?.name : null),
      nearVehicleKind: nearWorldVeh?.kind ?? (nearPersonal ? 'car' : null),
      nearInteractNpc: nearNpc?.name ?? null,
      nearInteractNpcId: nearNpc?.id ?? null,
      nearInteractNpcRole: nearNpc?.role ?? null,
      nearCollectible: null,
      nearPickup: nearPickupObj
        ? { id: nearPickupObj.id, label: nearPickupObj.label, kind: nearPickupObj.kind }
        : null,
      nearStore: Math.hypot(px - this.worldEntities.storePos.x, pz - this.worldEntities.storePos.z) < 13,
      nearGarage: Math.hypot(px - this.worldEntities.garagePos.x, pz - this.worldEntities.garagePos.z) < 13,
      nearTeammateHeal: healable?.name ?? null,
      teammates,
      npcDialogue: { ...this.npcDialogue },
      npcBubbles: this.phase === 'playing' ? this.npcSystem.getSpeechBubbles(this.camera) : [],
      taxiPrompt: { ...this.taxiPrompt },
      hornActive: this.hornActive,
      cash: this.progression.cash,
      gold: this.progression.gold,
      lastReward: this.lastReward,
      damageFlash: this.damageFlash,
      stormIntensity: this.stormIntensity,
      npcsDefeated: this.npcsDefeated,
      controlSettings: { ...this.controlSettings },
      loadout: { ...this.loadout },
      weapons: this.actionState.weapons.map((w) => ({ ...w })),
      activeWeaponIndex: this.actionState.activeWeaponIndex,
      lastEventText: this.lastEventText,
      lastEventId: this.lastEventId,
      mission: buildMissionHud(this.missionState, px, pz),
      wanted: this.wantedSystem.getHud(),
      garageCameraPreset: this.garageCameraPreset,
      customVehicleName: this.customVehicleName,
      installedAssetCount: this.installedAssetCount,
      photoMode: { ...this.photoMode },
      outpostMissionStep: this.missionState.step,
      outpostMissionTotal: this.missionState.total,
      outpostMissionTitle: this.missionState.activeId ? buildMissionHud(this.missionState, px, pz).title : '',
      outpostMissionHint: this.missionState.activeId ? buildMissionHud(this.missionState, px, pz).objectiveText : '',
      postProcessingEnabled: this.postPipeline.isEnabled(),
      mapData: {
        mapId: this.activeMap.id,
        mapName: this.activeMap.name,
        playableRadius: this.activeMap.playableRadius,
        hasOcean: true,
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
        vehicles: this.worldEntities.toVehicleMarkers(),
        police: this.wantedSystem.getMapMarkers(),
        missionTarget: this.missionState.activeId
          ? (() => {
              const mh = buildMissionHud(this.missionState, px, pz);
              return mh.activeId
                ? {
                    id: mh.activeId,
                    label: mh.title,
                    x: mh.targetX,
                    z: mh.targetZ,
                    kind: mh.activeId,
                  }
                : null;
            })()
          : null,
      },
      progression: {
        ...this.progression,
        ownedVehicles: [...this.progression.ownedVehicles],
        ownedOutfits: [...this.progression.ownedOutfits],
        unlockedMaps: [...this.progression.unlockedMaps],
        challenges: { ...this.progression.challenges },
        bestTimesSec: { ...this.progression.bestTimesSec },
        missionStats: { ...this.progression.missionStats },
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
      this.frameId = window.setTimeout(() => this.tick(), 80);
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

    // Update tracer beams
    for (let i = this.tracerLines.length - 1; i >= 0; i--) {
      const tr = this.tracerLines[i];
      tr.ttl -= dt;
      if (tr.ttl <= 0) {
        this.scene.remove(tr.mesh);
        tr.geo.dispose();
        this.tracerLines.splice(i, 1);
      }
    }

    // Update thrown Frag Grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.ttl -= dt;
      g.vel.y -= 16 * dt;
      g.pos.addScaledVector(g.vel, dt);
      const gy = groundHeightAt(g.pos.x, g.pos.z);
      if (g.pos.y < gy + 0.14) {
        g.pos.y = gy + 0.14;
        g.vel.y *= -0.3;
        g.vel.x *= 0.65;
        g.vel.z *= 0.65;
      }
      g.mesh.position.copy(g.pos);
      if (g.ttl <= 0) {
        this.scene.remove(g.mesh);
        this.sound.playExplosion();
        this.combatVfx.spawnExplosion(g.pos, 12.5);
        this.combatVfx.damageDestructiblesInRadius(g.pos.x, g.pos.z, 11.5, 160);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.65);
        this.npcSystem.notifyWorldEvent('explosion', g.pos.x, g.pos.z);
        this.wantedSystem.addHeat(28, this.controlSettings.worldChaos);
        this.wantedSystem.damageUnitsInRadius(g.pos.x, g.pos.z, 13, 120);
        const res = this.npcSystem.damageRaidersInRadius(g.pos.x, g.pos.z, 12.5, 115);
        if (res.defeated > 0) {
          this.npcsDefeated += res.defeated;
          this.progression.totalKills += res.defeated;
          this.recordChallenge('defeat_raiders', res.defeated);
          this.progression.cash += res.defeated * 150;
          saveProgression(this.progression);
          this.pushEvent(`Frag eliminated ${res.defeated} hostile(s)!`);
        }
        this.grenades.splice(i, 1);
      }
    }
    this.combatVfx.update(dt);

    if (this.phase === 'playing' && !this.photoMode.active) {
      this.runElapsed += dt;
      this.sound.stepRadio(dt, this.controlMode === 'vehicle');
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);

      if (this.reloading) {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          this.reloading = false;
          const entry = this.getActiveWeaponEntry();
          if (entry) {
            const def = WEAPON_CATALOG[entry.id];
            const take = Math.min(def.magSize - entry.ammo, entry.reserve);
            entry.ammo += take;
            entry.reserve -= take;
          }
          this.pushEvent('Reloaded');
        }
      }

      const input = this.input.sample(_inputSample);
      if (this.touchDrive.throttle > input.throttle) input.throttle = this.touchDrive.throttle;
      if (this.touchDrive.brake > input.brake) input.brake = this.touchDrive.brake;
      if (this.touchDrive.steerLeft > input.steerLeft) input.steerLeft = this.touchDrive.steerLeft;
      if (this.touchDrive.steerRight > input.steerRight) input.steerRight = this.touchDrive.steerRight;
      if (this.touchDrive.boost) input.boost = true;

      if (this.controlMode === 'onfoot') {
        const foot = this.input.sampleOnFoot(_footSample);
        const look = this.input.consumeLookDelta();
        const sens = 0.0052 * this.controlSettings.touchSensitivity;
        this.onFootYaw -= look.dx * sens;
        this.onFootPitch = Math.max(-0.55, Math.min(0.45, this.onFootPitch - look.dy * sens));

        const moveX = Math.abs(this.touchMoveX) > 0.05 ? this.touchMoveX : foot.moveX;
        const moveY = Math.abs(this.touchMoveY) > 0.05 ? this.touchMoveY : foot.moveY;
        const sprinting = this.touchSprint || foot.sprint;
        if (foot.fire || this.fireHeld) this.fireWeapon();

        const sinY = Math.sin(this.onFootYaw);
        const cosY = Math.cos(this.onFootYaw);
        const rightX = -cosY;
        const rightZ = sinY;
        const dirX = sinY * moveY + rightX * moveX;
        const dirZ = cosY * moveY + rightZ * moveX;
        const moving = Math.hypot(dirX, dirZ) > 0.06;

        const ap = this.avatarRig.root.position;
        const groundY = groundHeightAt(ap.x, ap.z);
        const inWater = isPointInWater(ap.x, ap.z, this.activeMap.id);
        const waterDepth = inWater ? WATER_LEVEL - groundY : 0;
        const isSwimming = waterDepth > 0.78;

        // Smooth human acceleration / deceleration inertia curve
        const targetSpeed = moving
          ? isSwimming
            ? 2.85
            : inWater
            ? 3.1
            : this.crouching
            ? 2.75
            : sprinting
            ? 7.4
            : this.aiming
            ? 3.2
            : 4.75
          : 0;
        const dirLen = Math.hypot(dirX, dirZ) || 1;
        const targetVx = moving ? (dirX / dirLen) * targetSpeed : 0;
        const targetVz = moving ? (dirZ / dirLen) * targetSpeed : 0;
        const accelRate = moving ? (isSwimming ? 5.5 : 13.5) : 11.5;
        this.onFootVelX = THREE.MathUtils.damp(this.onFootVelX, targetVx, accelRate, dt);
        this.onFootVelZ = THREE.MathUtils.damp(this.onFootVelZ, targetVz, accelRate, dt);

        const actualSpeed = Math.hypot(this.onFootVelX, this.onFootVelZ);
        if (actualSpeed > 0.04) {
          let nx = ap.x + this.onFootVelX * dt;
          let nz = ap.z + this.onFootVelZ * dt;
          const playerR = 0.42;

          // Multi-pass sliding collision resolution with step-up tolerance (curbs <= 0.48m never snag!)
          for (let pass = 0; pass < 3; pass++) {
            for (let i = 0; i < this.world.colliders.length; i++) {
              const c = this.world.colliders[i];
              // Allow walking up over low curbs, small rocks & ledges cleanly
              if (c.height <= 0.48) continue;
              const dxC = nx - c.x;
              const dzC = nz - c.z;
              const dC = Math.hypot(dxC, dzC);
              const minR = c.radius * 0.92 + playerR;
              if (dC < minR && dC > 0.001) {
                const nrmX = dxC / dC;
                const nrmZ = dzC / dC;
                nx = c.x + nrmX * minR;
                nz = c.z + nrmZ * minR;
                // Slide velocity cleanly along tangent instead of dead-stopping
                const vn = this.onFootVelX * nrmX + this.onFootVelZ * nrmZ;
                if (vn < 0) {
                  this.onFootVelX -= vn * nrmX;
                  this.onFootVelZ -= vn * nrmZ;
                }
              }
            }

            // Soft dynamic push-out against parked/traffic land vehicles
            for (const tv of this.worldEntities.vehicles) {
              if (!tv.obj.visible || tv.kind === 'boat' || tv.kind === 'ship' || tv.kind === 'plane' || tv.kind === 'jet') continue;
              const dxV = nx - tv.x;
              const dzV = nz - tv.z;
              const dV = Math.hypot(dxV, dzV);
              const minV = 1.65;
              if (dV < minV && dV > 0.001) {
                nx = tv.x + (dxV / dV) * minV;
                nz = tv.z + (dzV / dV) * minV;
              }
            }
          }

          ap.x = nx;
          ap.z = nz;
          if (!isSwimming) {
            this.sound.tickFootsteps(dt, actualSpeed, this.playerGrounded, inWater);
          }
        }

        if (isSwimming) {
          // Buoyant swimming float near water surface with gentle stroke bob
          const swimY = WATER_LEVEL - 0.88 + Math.sin(this.elapsed * 3.1) * 0.06;
          ap.y = THREE.MathUtils.damp(ap.y, swimY, 6, dt);
          this.playerVy = 0;
          this.playerGrounded = true;
        } else {
          if (foot.jump && this.playerGrounded) {
            this.playerVy = 7.1;
            this.playerGrounded = false;
          }
          this.playerVy -= 18.8 * dt;
          ap.y += this.playerVy * dt;
          const floorY = Math.max(WATER_LEVEL - 0.88, groundY);
          if (ap.y <= floorY) {
            ap.y = floorY;
            this.playerVy = 0;
            this.playerGrounded = true;
          }
        }

        let yawDiff = this.onFootYaw - this.onFootFacingYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        this.onFootFacingYaw += yawDiff * (1 - Math.exp(-14 * dt));
        this.avatarRig.root.rotation.y = this.onFootFacingYaw;

        const animState: CharacterAnimState = isSwimming
          ? 'swim'
          : !this.playerGrounded
          ? 'jump'
          : this.prone
          ? 'prone'
          : this.aiming
          ? 'aim'
          : this.crouching
          ? 'crouch'
          : actualSpeed > 0.35
          ? sprinting && actualSpeed > 5.5
            ? 'sprint'
            : actualSpeed > 3.6
            ? 'run'
            : 'walk'
          : 'idle';
        this.avatarRig.updateAnimation(this.elapsed, animState, dt);

        // Auto-collect nearby ground pickups smoothly
        const pickup = this.worldEntities.findNearestPickup(ap.x, ap.z, 2.2);
        if (pickup) this.collectWorldPickup(pickup);
      } else if (this.activeVehicleKind === 'boat' || this.activeVehicleKind === 'ship') {
        // Water buoyancy steering physics for boats & patrol ships
        const v = this.vehicle;
        const maxSpd = this.activeVehicleKind === 'ship' ? 16 : 28;
        const accel = input.throttle * 12 - input.brake * 10;
        v.forwardSpeed = THREE.MathUtils.clamp(v.forwardSpeed + accel * dt, -8, maxSpd * (input.boost ? 1.3 : 1));
        v.forwardSpeed *= 1 - 0.45 * dt;
        const turnRate = (input.steerLeft - input.steerRight) * (this.activeVehicleKind === 'ship' ? 0.65 : 1.35);
        v.yaw += turnRate * dt * Math.min(1, Math.abs(v.forwardSpeed) / 4);
        const nx = v.x + Math.sin(v.yaw) * v.forwardSpeed * dt;
        const nz = v.z + Math.cos(v.yaw) * v.forwardSpeed * dt;
        if (isPointInWater(nx, nz, this.activeMap.id)) {
          v.x = nx;
          v.z = nz;
        } else {
          v.forwardSpeed *= 0.2;
        }
        v.y = sampleOceanHeight(v.x, v.z, this.elapsed);
        const wSlope = sampleOceanSlope(v.x, v.z, this.elapsed);
        v.pitch = wSlope.pitch * 0.65;
        v.roll = wSlope.roll * 0.55 + (input.steerRight - input.steerLeft) * 0.08;
        v.distanceDriven += Math.abs(v.forwardSpeed) * dt;
      } else if (this.activeVehicleKind === 'plane' || this.activeVehicleKind === 'jet') {
        // Clean flight physics for propeller plane & fighter jet
        const v = this.vehicle;
        const maxAir = this.activeVehicleKind === 'jet' ? 88 : 54;
        const thrust = input.throttle * (this.activeVehicleKind === 'jet' ? 38 : 22) - input.brake * 18;
        v.forwardSpeed = THREE.MathUtils.clamp(v.forwardSpeed + thrust * dt, 0, maxAir * (input.boost ? 1.25 : 1));
        const turn = (input.steerLeft - input.steerRight) * 1.2;
        v.yaw += turn * dt;
        v.roll = THREE.MathUtils.lerp(v.roll, -turn * 0.35, 6 * dt);
        const climb = input.boost ? 14 : input.throttle > 0.2 && v.forwardSpeed > 22 ? 8 : input.brake > 0.2 ? -9 : -0.4;
        v.y = Math.max(groundHeightAt(v.x, v.z) + 0.6, Math.min(180, v.y + climb * dt));
        v.pitch = THREE.MathUtils.clamp(-climb * 0.025, -0.35, 0.35);
        v.x += Math.sin(v.yaw) * v.forwardSpeed * dt;
        v.z += Math.cos(v.yaw) * v.forwardSpeed * dt;
        v.distanceDriven += v.forwardSpeed * dt;
      } else {
        // Land Cars & Taxis — if in passenger seat or Auto Drive enabled, drive smoothly!
        const manualSteer = input.steerLeft > 0.15 || input.steerRight > 0.15 || input.brake > 0.25;
        if (this.autoDrive && manualSteer) {
          this.autoDrive = false;
        }
        const effectiveInput =
          this.vehicleSeat === 'passenger' || this.autoDrive
            ? {
                throttle: 0.6,
                brake: 0,
                steerLeft: Math.sin(this.autoDriveAngle) > 0 ? Math.sin(this.autoDriveAngle) * 0.28 : 0,
                steerRight: Math.sin(this.autoDriveAngle) < 0 ? -Math.sin(this.autoDriveAngle) * 0.28 : 0,
                boost: false,
              }
            : input;
        if (this.vehicleSeat === 'passenger' || this.autoDrive) {
          this.autoDriveAngle += dt * 0.18;
        }

        this.physicsAccum = Math.min(0.08, this.physicsAccum + dt);
        let subSteps = 0;
        while (this.physicsAccum >= FIXED_PHYSICS_DT && subSteps < 4) {
          if (this.joltWorld && this.joltWorld.isReady()) {
            this.joltWorld.step(
              this.vehicle,
              effectiveInput,
              this.loadoutStats,
              activeChar,
              this.activeMap,
              FIXED_PHYSICS_DT
            );
          } else {
            // Non-competing fallback step strictly while Jolt WASM initializes or if unavailable
            const v = this.vehicle;
            const maxSpd = VEHICLE_SPEC.maxSpeed * (effectiveInput.boost ? 1.32 * this.loadoutStats.nitroPowerMul : 1);
            const accel =
              effectiveInput.throttle * VEHICLE_SPEC.acceleration * this.loadoutStats.accelMul *
                (effectiveInput.boost ? this.loadoutStats.nitroPowerMul : 1) -
              effectiveInput.brake * VEHICLE_SPEC.brakeDecel;
            v.forwardSpeed = THREE.MathUtils.clamp(v.forwardSpeed + accel * FIXED_PHYSICS_DT, -14, maxSpd);
            v.forwardSpeed *= 1 - 0.35 * FIXED_PHYSICS_DT;
            v.braking = effectiveInput.brake > 0.25 && v.forwardSpeed > 1.5;
            v.boosting = Boolean(effectiveInput.boost && v.boost > 2 && effectiveInput.throttle > 0.1);
            const turn = (effectiveInput.steerLeft - effectiveInput.steerRight) * 2.15;
            v.steerAngle = (effectiveInput.steerLeft - effectiveInput.steerRight) * 0.48;
            v.yaw += turn * FIXED_PHYSICS_DT * Math.min(1, Math.abs(v.forwardSpeed) / 6);
            v.x += Math.sin(v.yaw) * v.forwardSpeed * FIXED_PHYSICS_DT;
            v.z += Math.cos(v.yaw) * v.forwardSpeed * FIXED_PHYSICS_DT;
            const gy = Math.max(WATER_LEVEL - 0.25, groundHeightAt(v.x, v.z));
            const spec = CAR_BRAND_MAP[this.vehicleId] ?? CAR_BRAND_MAP.valkyrie_gt;
            const clearance = spec.wheelRadius * this.loadoutStats.tireRadiusScale;
            v.y = gy + clearance * 0.08;
            v.grounded = true;
            v.wheelSpin += (v.forwardSpeed / Math.max(0.25, spec.wheelRadius)) * FIXED_PHYSICS_DT;
            v.distanceDriven += Math.abs(v.forwardSpeed) * FIXED_PHYSICS_DT;
          }
          this.physicsAccum -= FIXED_PHYSICS_DT;
          subSteps++;
        }

        // Solid car-vs-building push-out + impact deformation so cars never pass through walls!
        const vSpd = Math.abs(this.vehicle.forwardSpeed);
        if (vSpd > 0.5) {
          this.combatVfx.checkVehicleSmash(this.vehicle.x, this.vehicle.z, this.vehicle.forwardSpeed, 2.1);
          for (let ci = 0; ci < this.world.colliders.length; ci++) {
            const c = this.world.colliders[ci];
            if (c.height <= 0.7) continue;
            const dxC = this.vehicle.x - c.x;
            const dzC = this.vehicle.z - c.z;
            const dC = Math.hypot(dxC, dzC);
            const minDist = c.radius + 1.55;
            if (dC < minDist && dC > 0.001) {
              const nx = dxC / dC;
              const nz = dzC / dC;
              this.vehicle.x = c.x + nx * minDist;
              this.vehicle.z = c.z + nz * minDist;
              if (vSpd > 8) {
                const impactWorld = new THREE.Vector3(c.x + nx * c.radius, this.vehicle.y + 0.65, c.z + nz * c.radius);
                this.carRig.applyImpactDeform(this.carRig.root.worldToLocal(impactWorld), Math.min(0.4, vSpd * 0.012));
                this.sound.playImpact(Math.min(1, vSpd / 28));
                this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.45, vSpd * 0.018));
              }
              this.vehicle.forwardSpeed *= -0.18;
            }
          }
        }

        // Player car ramming traffic cars triggers deformation + bot driver ejection!
        if (vSpd > 6) {
          for (const tv of this.worldEntities.vehicles) {
            if (tv === this.activeWorldVehicle || tv.kind === 'boat' || tv.kind === 'ship' || tv.kind === 'plane' || tv.kind === 'jet') continue;
            if (Math.hypot(this.vehicle.x - tv.x, this.vehicle.z - tv.z) < 3.6) {
              const impactWorld = new THREE.Vector3((this.vehicle.x + tv.x) * 0.5, this.vehicle.y + 0.65, (this.vehicle.z + tv.z) * 0.5);
              this.carRig.applyImpactDeform(this.carRig.root.worldToLocal(impactWorld.clone()), 0.22);
              tv.carRig?.applyImpactDeform(tv.obj.worldToLocal(impactWorld.clone()), 0.26);
              if (tv.isTraffic && tv.hasBotDriver) {
                const msg = this.worldEntities.triggerVehicleHitOrShot(tv, 0, this.vehicle.x, this.vehicle.z);
                if (msg) this.pushEvent(msg);
                this.wantedSystem.addHeat(16, this.controlSettings.worldChaos);
              }
              this.vehicle.forwardSpeed *= 0.45;
              this.sound.playImpact(0.6);
              this.shakeIntensity = Math.max(this.shakeIntensity, 0.34);
            }
          }
        }
      }

      // Playstyle preset driving/resource tuning
      if (this.controlSettings.playstylePreset === 'sandbox') {
        this.vehicle.fuel = 100;
        this.vehicle.health = Math.max(this.vehicle.health, 80);
      } else if (this.controlSettings.playstylePreset === 'survival' && Math.abs(this.vehicle.forwardSpeed) > 2) {
        this.vehicle.fuel = Math.max(0, this.vehicle.fuel - dt * 0.45);
      }

      const pPosX = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
      const pPosZ = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
      const pYaw = this.controlMode === 'onfoot' ? this.onFootYaw : this.vehicle.yaw;

      // Police Chase & Wanted Stars update
      const wantedRes = this.wantedSystem.update(
        this.elapsed,
        dt,
        pPosX,
        pPosZ,
        pYaw,
        this.vehicle.forwardSpeed,
        this.activeMap.id,
        this.controlSettings.worldChaos,
        this.world.colliders,
        (dmg) => {
          if (this.controlSettings.playstylePreset !== 'sandbox') {
            this.applyIncomingDamage(dmg, 'Police Interceptor');
          }
        }
      );
      if (wantedRes.disabledBonusCash > 0 || wantedRes.disabledBonusGold > 0) {
        this.progression.cash += wantedRes.disabledBonusCash;
        this.progression.gold += wantedRes.disabledBonusGold;
        saveProgression(this.progression);
      }
      if (wantedRes.eventText) this.pushEvent(wantedRes.eventText);

      const wantedHud = this.wantedSystem.getHud();
      if (wantedHud.stars > 0 && wantedHud.inSight) {
        this.sirenTimer -= dt;
        if (this.sirenTimer <= 0) {
          this.sirenTimer = 0.42;
          this.sirenHigh = !this.sirenHigh;
          this.sound.playSirenTick(this.sirenHigh);
        }
      }

      this.worldEntities.update(
        this.elapsed,
        dt,
        pPosX,
        pPosZ,
        this.activeWorldVehicle?.id ?? null,
        (dmg, fromName) => this.applyIncomingDamage(dmg, fromName)
      );

      this.npcSystem.update(
        this.elapsed,
        dt,
        pPosX,
        pPosZ,
        pYaw,
        this.playerHealth > 0,
        this.controlMode === 'vehicle',
        this.world.colliders,
        (dmg, fromName) => this.applyIncomingDamage(dmg, fromName)
      );

      stepActionSystem(this.actionState, this.activeMap, pPosX, pPosZ, dt);

      // Step active Payback 2 style mission
      const mRes = stepMission(
        this.missionState,
        dt,
        pPosX,
        pPosZ,
        this.npcsDefeated,
        this.controlMode === 'vehicle'
      );
      if (mRes.event === 'checkpoint' && mRes.text) {
        this.sound.playMissionCue('checkpoint');
        this.pushEvent(mRes.text);
      } else if (mRes.event === 'completed' && mRes.def && mRes.text) {
        this.progression.cash += mRes.def.rewardCash;
        this.progression.gold += mRes.def.rewardGold;
        const prevStats = this.progression.missionStats[mRes.def.id] ?? {
          completions: 0,
          bestTimeSec: null,
        };
        const finishedSec = mRes.elapsedSec ?? null;
        this.progression.missionStats[mRes.def.id] = {
          completions: prevStats.completions + 1,
          bestTimeSec:
            finishedSec !== null
              ? prevStats.bestTimeSec === null
                ? finishedSec
                : Math.min(prevStats.bestTimeSec, finishedSec)
              : prevStats.bestTimeSec,
        };
        saveProgression(this.progression);
        this.sound.playMissionCue('complete');
        this.pushEvent(mRes.text);
      } else if (mRes.event === 'failed' && mRes.text) {
        this.pushEvent(mRes.text);
      }

      // Tire dust & tracks when driving on land
      if (
        this.controlMode === 'vehicle' &&
        (this.activeVehicleKind === 'car' || this.activeVehicleKind === 'taxi') &&
        this.vehicle.grounded
      ) {
        const spd = Math.abs(this.vehicle.forwardSpeed);
        if (spd > 6 && (!this.vehicle.isOnRoad || this.vehicle.braking || Math.abs(this.vehicle.lateralSpeed) > 3.5)) {
          const sinY = Math.sin(this.vehicle.yaw);
          const cosY = Math.cos(this.vehicle.yaw);
          const side = Math.random() > 0.5 ? 0.9 : -0.9;
          this.dustSystem.emit(
            this.vehicle.x + cosY * side - sinY * 1.55,
            groundHeightAt(this.vehicle.x, this.vehicle.z) + 0.18,
            this.vehicle.z - sinY * side - cosY * 1.55,
            -sinY * 2.2 + (Math.random() - 0.5) * 1.5,
            0.9 + Math.random() * 0.9,
            -cosY * 2.2 + (Math.random() - 0.5) * 1.5,
            0.65 + Math.random() * 0.45,
            0.85
          );
        }
        if (
          !this.vehicle.isOnRoad &&
          Math.hypot(this.vehicle.x - this.lastTrackX, this.vehicle.z - this.lastTrackZ) > 1.2
        ) {
          const sinY = Math.sin(this.vehicle.yaw);
          const cosY = Math.cos(this.vehicle.yaw);
          _slopeVec.set(this.vehicle.surfaceNormal.x, this.vehicle.surfaceNormal.y, this.vehicle.surfaceNormal.z);
          for (const side of [-0.92, 0.92]) {
            const wx = this.vehicle.x + cosY * side - sinY * 1.4;
            const wz = this.vehicle.z - sinY * side - cosY * 1.4;
            this.tireTracks.stamp(wx, groundHeightAt(wx, wz), wz, this.vehicle.yaw, _slopeVec);
          }
          this.lastTrackX = this.vehicle.x;
          this.lastTrackZ = this.vehicle.z;
        }
      }

      this.sound.update({
        active: this.controlMode === 'vehicle',
        speedRatio: Math.min(1, Math.abs(this.vehicle.forwardSpeed) / 38),
        boosting: this.vehicle.boosting,
        stormProximity: this.stormIntensity,
        lateralSlip: this.vehicle.lateralSpeed,
        braking: this.vehicle.braking,
        onRoad: this.vehicle.isOnRoad,
        vehicleKind: this.activeVehicleKind,
      });

      if (this.playMode === 'survival' && this.activeMap.atmosphere.hasStorm) {
        const stormSpeed =
          (this.activeMap.stormStartZ - this.activeMap.stormEndZ) / this.activeMap.stormDurationSec;
        this.stormTimeLeft = Math.max(0, this.stormTimeLeft - dt);
        this.stormZ = Math.max(this.activeMap.stormEndZ, this.stormZ - stormSpeed * dt);
        const stormDist = this.stormZ - pPosZ;
        this.stormIntensity = THREE.MathUtils.clamp(1 - (stormDist - 8) / 110, 0, 1);
        if (stormDist < 8) {
          this.vehicle.health = Math.max(0, this.vehicle.health - VEHICLE_SPEC.stormDamagePerSec * dt);
        }
      } else {
        this.stormIntensity = 0;
      }

      if (this.vehicle.health <= 0 || this.playerHealth <= 0) {
        this.finishMatch(false, 'wrecked');
      }

      this.syncVehicleTransform();
    } else {
      this.sound.update({ active: false, speedRatio: 0, boosting: false, stormProximity: 0 });
      this.worldEntities.update(this.elapsed, dt, this.vehicle.x, this.vehicle.z, null);
    }

    const focusX = this.controlMode === 'onfoot' ? this.avatarRig.root.position.x : this.vehicle.x;
    const focusY = this.controlMode === 'onfoot' ? this.avatarRig.root.position.y : this.vehicle.y;
    const focusZ = this.controlMode === 'onfoot' ? this.avatarRig.root.position.z : this.vehicle.z;
    const dustStormLevel = this.photoMode.active ? this.photoMode.sandstormLevel : this.stormIntensity;
    this.dustSystem.update(dt, this.elapsed, focusX, focusY, focusZ, dustStormLevel);

    // Smooth dynamic Day/Night sky cycle (slow natural drift so daylight always reads clearly!)
    this.dayProgress = (this.dayProgress + dt * 0.0045) % 1;
    this.atmosphere.update(
      this.elapsed,
      this.dayProgress,
      this.stormZ,
      dustStormLevel,
      preset.fogDensity,
      this.fog,
      this.sunLight
    );
    // Sync Gerstner Ocean sun direction & fog with dynamic atmosphere
    this.worldEntities.oceanMaterial.uniforms.uSunDir.value.copy(this.atmosphere.sunDirection);
    this.worldEntities.oceanMaterial.uniforms.uSunColor.value.copy(this.atmosphere.sunColor);
    this.worldEntities.oceanMaterial.uniforms.uFogColor.value.copy(this.fog.color);
    this.worldEntities.oceanMaterial.uniforms.uFogDensity.value = this.fog.density;
    this.world.update(this.elapsed);
    this.updateSunShadowAnchor();
    this.updateCamera(dt);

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

    this.realAssets.updateDistanceCulling(this.camera.position);
    this.postPipeline.render(this.scene, this.camera, {
      speedRatio: Math.min(1, Math.abs(this.vehicle.forwardSpeed) / 38),
      boosting: this.vehicle.boosting,
      damageFlash: this.damageFlash,
      stormIntensity: this.stormIntensity,
      energyPulse: 0,
      isDesertMap: this.activeMap.id === 'desert',
    });

    this.hudEmitTimer += dt;
    if (this.phase === 'playing' && this.hudEmitTimer >= 0.07) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
    this.scheduleNextFrame();
  }

  private applyIncomingDamage(dmg: number, fromName: string): void {
    if (this.controlMode === 'onfoot') {
      if (this.weaponLoadout.armor > 0) {
        const absorbed = Math.min(this.weaponLoadout.armor, dmg * 0.65);
        this.weaponLoadout.armor -= absorbed;
        dmg -= absorbed;
      }
      this.playerHealth = Math.max(0, this.playerHealth - dmg);
      this.damageFlash = 0.75;
      this.sound.playImpact(0.32);
      this.pushEvent(`Hit by ${fromName}!`);
    } else {
      this.vehicle.health = Math.max(0, this.vehicle.health - dmg * 0.45);
      this.damageFlash = 0.4;
    }
  }

  private buildDestructibleSpots(): Array<{ x: number; z: number; kind?: 'crate' | 'barrier' }> {
    const sp = this.worldEntities.storePos;
    const gp = this.worldEntities.garagePos;
    const hp = this.worldEntities.housePos;
    return [
      { x: sp.x + 7.5, z: sp.z + 4.5, kind: 'crate' },
      { x: sp.x + 9.2, z: sp.z + 4.8, kind: 'crate' },
      { x: gp.x - 7.2, z: gp.z + 5.2, kind: 'barrier' },
      { x: gp.x + 8.5, z: gp.z + 2.5, kind: 'crate' },
      { x: hp.x + 6.5, z: hp.z + 3.2, kind: 'crate' },
      { x: hp.x - 6.0, z: hp.z + 5.4, kind: 'barrier' },
      { x: this.activeMap.startPos.x + 10, z: this.activeMap.startPos.z - 18, kind: 'barrier' },
      { x: this.activeMap.startPos.x - 9, z: this.activeMap.startPos.z - 22, kind: 'crate' },
    ];
  }

  public dispose(): void {
    this.disposed = true;
    this.cancelLoop();
    this.input.detach();
    window.removeEventListener('keydown', this.extraKeyHandler);
    window.removeEventListener('keyup', this.extraKeyUpHandler);
    window.removeEventListener('resize', this.resizeHandler);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostHandler);
    this.renderer.domElement.removeEventListener('pointerdown', this.ptrDownHandler);
    window.removeEventListener('pointermove', this.ptrMoveHandler);
    window.removeEventListener('pointerup', this.ptrUpHandler);
    this.sound.dispose();
    this.npcSystem.dispose();
    this.wantedSystem.dispose();
    this.worldEntities.dispose();
    this.combatVfx.dispose();
    this.realAssets.dispose();
    this.carRig.dispose();
    this.cockpitRig.dispose();
    this.avatarRig.dispose();
    this.dustSystem.dispose();
    this.tireTracks.dispose();
    this.world.dispose();
    this.atmosphere.dispose();
    this.textures.dispose();
    this.envMapTex?.dispose();
    this.tracerMat.dispose();
    this.grenadeGeo.dispose();
    this.grenadeMat.dispose();
    this.joltWorld?.dispose();
    this.postPipeline.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

function sName(scopeId: ScopeId): string {
  return SCOPE_CATALOG[scopeId]?.name ?? scopeId;
}
