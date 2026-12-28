export type GamePhase =
  | 'title'
  | 'maps'
  | 'characters'
  | 'garage'
  | 'countdown'
  | 'playing'
  | 'paused'
  | 'victory'
  | 'defeat';

export type DefeatReason = 'storm' | 'fuel' | 'wrecked' | null;

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type CameraMode = 'chase' | 'far' | 'hood';

export type MapId = 'dustland' | 'iron_canyon' | 'dead_city' | 'coastal_run' | 'countryside';

export type PlayModeId = 'survival' | 'time_trial' | 'checkpoint_race' | 'freeroam';

export type CharacterId = 'nomad' | 'ranger' | 'mechanic' | 'volt_mech';

export type VehicleId = 'buggy' | 'truck';

export type SuperheroAbilityId = 'super_jump' | 'super_speed' | 'energy_shield' | 'energy_pulse';

export type PlayerControlMode = 'vehicle' | 'onfoot';

export type RadioStationId = 'off' | 'synthwave' | 'acoustic';

export type NpcCategory = 'survivor' | 'raider' | 'civilian' | 'racer' | 'mission';

export type CharacterAnimState = 'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'crouch' | 'aim';

export interface ControlSettings {
  touchSensitivity: number; // 0.6 to 1.6
  joystickScale: number; // 0.8 to 1.4
  buttonScale: number; // 0.85 to 1.25
  buttonOpacity: number; // 0.45 to 1.0
}

export type PaintWearId = 'factory' | 'sunbleached' | 'gunmetal' | 'rust';
export type ArmorTierId = 'lightweight' | 'reinforced' | 'heavy';
export type TireTreadId = 'allterrain' | 'dunepaddle' | 'rallyslick';

export interface BuggyLoadout {
  paintWear: PaintWearId;
  armorPlates: ArmorTierId;
  tireTread: TireTreadId;
}

export interface LoadoutStats {
  accelMul: number;
  topSpeedMul: number;
  sandGripMul: number;
  roadGripMul: number;
  damageTakenMul: number;
  fuelDrainMul: number;
  tireRadiusScale: number;
  massLabel: string;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: string;
  bio: string;
  perkLabel: string;
  fuelDrainMul: number;
  damageTakenMul: number;
  boostRegenMul: number;
  repairBonus: number;
  suitColor: string;
  accentColor: string;
  gearColor: string;
  skinColor: string;
  hairColor: string;
  modelPath: string; // Local real GLB/glTF in /public/assets/characters/
  isSuperhero?: boolean;
  abilities?: Array<{
    id: SuperheroAbilityId;
    label: string;
    shortLabel: string;
    cooldownSec: number;
  }>;
}

export interface FictionalWeaponItem {
  id: 'flare' | 'emp' | 'wrench' | 'scanner';
  name: string;
  shortName: string;
  charges: number;
  maxCharges: number;
  cooldownSec: number;
  description: string;
}

export interface ActionOpponentState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alertState: 'patrol' | 'alert' | 'evade' | 'disabled';
  patrolIndex: number;
}

export interface InputState {
  throttle: number;
  brake: number;
  steerLeft: number;
  steerRight: number;
  boost: boolean;
}

export interface ObstacleCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  kind: 'rock' | 'concrete' | 'wreck' | 'pillar' | 'building' | 'pump' | 'bridge_rail' | 'tunnel_wall';
}

export interface FuelNodeConfig {
  id: string;
  label: string;
  x: number;
  z: number;
}

export interface SupplyCacheConfig {
  id: string;
  label: string;
  x: number;
  z: number;
}

export interface CheckpointConfig {
  id: string;
  index: number;
  x: number;
  z: number;
  yaw: number;
}

export interface LandmarkMapItem {
  id: string;
  label: string;
  kind: 'station' | 'settlement' | 'overpass' | 'canyon' | 'city' | 'bridge' | 'tunnel' | 'coast' | 'farm';
  x: number;
  z: number;
  w?: number;
  d?: number;
}

export interface MapAtmosphereConfig {
  zenithDay: string;
  midSkyDay: string;
  horizonDay: string;
  zenithGold: string;
  midSkyGold: string;
  horizonGold: string;
  fogDay: string;
  fogGold: string;
  fogStorm: string;
  sunDay: string;
  sunGold: string;
  hemiSky: string;
  hemiGround: string;
  sunIntensity: number;
  rimColor: string;
  exposure: number;
  fogDensityScale: number;
  hasOcean: boolean;
  oceanColor: string;
  hasStorm: boolean;
  stormWallColor: string;
}

export interface WorldMapDef {
  id: MapId;
  name: string;
  subtitle: string;
  description: string;
  environmentTag: string;
  unlockRequirementText: string;
  unlockCheckpointsNeeded: number;
  unlockFuelNeeded: number;
  startPos: { x: number; z: number; yaw: number };
  stormStartZ: number;
  stormEndZ: number;
  stormDurationSec: number;
  playableRadius: number;
  accentHex: string;
  atmosphere: MapAtmosphereConfig;
  palette: {
    groundBase: string;
    groundHigh: string;
    dustBase: string;
    slopeRock: string;
    mountain: string;
    highRock: string;
    dustPuff: string;
  };
  landmarks: LandmarkMapItem[];
  fuelNodes: FuelNodeConfig[];
  supplyCaches: SupplyCacheConfig[];
  checkpoints: CheckpointConfig[];
}

export interface MapOpponentMarker {
  id: string;
  name: string;
  category?: NpcCategory;
  x: number;
  z: number;
  yaw: number;
  alertState?: string;
}

export interface MiniMapSnapshot {
  mapId: MapId;
  mapName: string;
  playableRadius: number;
  hasOcean: boolean;
  hasStorm: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  stormZ: number;
  fuelNodes: Array<{ id: string; label: string; x: number; z: number; collected: boolean }>;
  supplyCaches: Array<{ id: string; label: string; x: number; z: number; collected: boolean }>;
  checkpoints: Array<{ id: string; index: number; x: number; z: number; reached: boolean }>;
  landmarks: LandmarkMapItem[];
  opponents: MapOpponentMarker[];
}

export interface ProgressionState {
  selectedCharacter: CharacterId;
  selectedMap: MapId;
  selectedVehicle?: VehicleId;
  unlockedMaps: MapId[];
  unlockAllFreeRoam: boolean;
  totalFuelCollected: number;
  totalCheckpointsCleared: number;
  bestTimesSec: Partial<Record<string, number>>;
}

export interface HudSnapshot {
  phase: GamePhase;
  playMode: PlayModeId;
  controlMode: PlayerControlMode;
  selectedMap: MapId;
  selectedMapName: string;
  selectedCharacter: CharacterId;
  vehicleId: VehicleId;
  energyShieldActive: boolean;
  superSpeedActive: boolean;
  abilityCooldowns: Record<SuperheroAbilityId, number>;
  countdownValue: number;
  defeatReason: DefeatReason;
  speedKmh: number;
  health: number;
  fuel: number;
  boost: number;
  boosting: boolean;
  gear: string;
  collected: number;
  totalFuel: number;
  suppliesFound: number;
  totalSupplies: number;
  checkpointsHit: number;
  totalCheckpoints: number;
  stormTimeLeft: number;
  stormDistance: number;
  inStorm: boolean;
  elapsedTime: number;
  bestTimeSec: number | null;
  distanceDriven: number;
  targetBearingDeg: number;
  targetDistance: number;
  targetLabel: string;
  cameraMode: CameraMode;
  quality: GraphicsQuality;
  muted: boolean;
  radioStation: RadioStationId;
  isOnRoad: boolean;
  playerHealth: number;
  ammo: number;
  magSize: number;
  reserveAmmo: number;
  reloading: boolean;
  aiming: boolean;
  crouching: boolean;
  nearVehicle: boolean;
  nearInteractNpc: string | null;
  nearCollectible: string | null;
  damageFlash: number;
  stormIntensity: number;
  npcsDefeated: number;
  controlSettings: ControlSettings;
  loadout: BuggyLoadout;
  weapons: FictionalWeaponItem[];
  activeWeaponIndex: number;
  lastEventText: string;
  lastEventId: number;
  outpostMissionStep: number;
  outpostMissionTotal: number;
  outpostMissionTitle: string;
  outpostMissionHint: string;
  postProcessingEnabled: boolean;
  mapData: MiniMapSnapshot;
  progression: ProgressionState;
}

export interface GraphicsPreset {
  maxPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  useNormalMaps: boolean;
  textureSize: number;
  rockCount: number;
  vegetationCount: number;
  dustPoolSize: number;
  tireTrackCount: number;
  ambientWindCount: number;
  terrainSegments: number;
  fogDensity: number;
}
