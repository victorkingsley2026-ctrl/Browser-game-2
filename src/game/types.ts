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

// Exactly 4 maps: one Desert, City, Village, Snow — all with water, airport, seaport, garage & store.
export type MapId = 'desert' | 'city' | 'village' | 'snow';

export type PlayModeId = 'survival' | 'time_trial' | 'checkpoint_race' | 'freeroam';

export type CharacterId = 'nomad' | 'ranger' | 'mechanic' | 'volt_mech';

export type GenderId = 'male' | 'female';

export type OutfitId =
  | 'civilian'
  | 'street_jacket'
  | 'desert_nomad'
  | 'winter_parka'
  | 'medic_vest'
  | 'army';

export type VehicleId =
  | 'valkyrie_gt'
  | 'kestrel_sedan'
  | 'horizon_suv'
  | 'ironclad_4x4'
  | 'apex_v8'
  | 'nordic_rally';

export type ActiveVehicleKind =
  | 'car'
  | 'taxi'
  | 'boat'
  | 'ship'
  | 'plane'
  | 'jet';

export type VehicleSeat = 'driver' | 'passenger';

export type SuperheroAbilityId = 'super_jump' | 'super_speed' | 'energy_shield' | 'energy_pulse';

export type PlayerControlMode = 'vehicle' | 'onfoot';

export type RadioStationId = 'off' | 'wasteland_rock' | 'synthwave' | 'acoustic';

export type WeatherId = 'clear' | 'overcast' | 'rain' | 'fog' | 'snow' | 'sandstorm';

export type NpcCategory = 'survivor' | 'raider' | 'civilian' | 'racer' | 'mission' | 'teammate' | 'driver';

export type CharacterAnimState = 'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'crouch' | 'prone' | 'aim' | 'swim';

export type CurrencyType = 'cash' | 'gold';

export type ScopeId = 'iron' | 'red_dot' | 'acog_4x' | 'sniper_8x';

export type WeaponSlotKind = 'primary' | 'pistol' | 'knife' | 'grenade';

export type WeaponId =
  | 'm4a1'
  | 'ak47'
  | 'mp5'
  | 'benelli_m4'
  | 'awm'
  | 'scar_h'
  | 'glock17'
  | 'm9'
  | 'deagle'
  | 'knife'
  | 'grenade';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  slot: WeaponSlotKind;
  damage: number;
  fireRateSec: number;
  magSize: number;
  reserveMax: number;
  range: number;
  cashPrice: number;
  goldPrice?: number;
  defaultScope: ScopeId;
  compatibleScopes: ScopeId[];
  spread: number;
  pellets?: number;
}

export interface EquippedWeaponState {
  id: WeaponId;
  ammo: number;
  reserve: number;
  scope: ScopeId;
}

export interface PlayerLoadoutState {
  primarySlots: [EquippedWeaponState | null, EquippedWeaponState | null]; // Strictly max 2 guns
  pistolSlot: EquippedWeaponState | null; // Strictly max 1 pistol
  activeSlot: 'primary0' | 'primary1' | 'pistol' | 'knife' | 'grenade';
  ownedScopes: ScopeId[];
  grenades: number;
  medkits: number;
  hasKnife: boolean;
  armor: number; // 0..100 body armor vest
}

export interface CarBrandDef {
  id: VehicleId;
  brand: string;
  name: string;
  category: 'Coupe' | 'Sedan' | 'SUV' | 'Tactical 4x4' | 'Supercar' | 'Rally';
  colorHex: string;
  accentHex: string;
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  topSpeedKmh: number;
  accelMul: number;
  gripMul: number;
  massKg: number;
  cashPrice: number;
  goldPrice?: number;
  currencyLabel: string;
}

export type PlaystylePresetId = 'arcade' | 'tactical' | 'survival' | 'sandbox';
export type WorldChaosId = 'calm' | 'standard' | 'chaos';
export type GarageCameraPresetId = 'hero' | 'side' | 'rear';

export interface ControlSettings {
  touchSensitivity: number; // 0.6 to 1.6
  joystickScale: number; // 0.8 to 1.4
  buttonScale: number; // 0.8 to 1.3
  buttonOpacity: number; // 0.25 to 1.0
  buttonSensitivity: number; // 0.6 to 1.6
  buttonOffsetX: number; // -120 to 120 px
  buttonOffsetY: number; // -120 to 120 px
  joyOffsetX: number; // -120 to 120 px
  joyOffsetY: number; // -120 to 120 px
  masterVolume: number; // 0 to 1
  sfxVolume: number; // 0 to 1
  engineVolume: number; // 0 to 1
  radioVolume: number; // 0 to 1
  cameraFov: number; // 58 to 88
  weather: WeatherId;
  crosshairColor: string;
  autoAimScope: boolean;
  playstylePreset: PlaystylePresetId;
  worldChaos: WorldChaosId;
}

export type PaintWearId = 'factory' | 'sunbleached' | 'gunmetal' | 'rust';
export type ArmorTierId = 'lightweight' | 'reinforced' | 'heavy' | 'warlord';
export type TireTreadId = 'allterrain' | 'dunepaddle' | 'rallyslick';
export type NitroTierId = 'stock' | 'twinstage' | 'overdrive';
export type DecalId = 'clean' | 'stripes' | 'hazard' | 'warband' | 'scorched';

export interface BuggyLoadout {
  paintWear: PaintWearId;
  armorPlates: ArmorTierId;
  tireTread: TireTreadId;
  nitroTier: NitroTierId;
  decal: DecalId;
}

export interface LoadoutStats {
  accelMul: number;
  topSpeedMul: number;
  sandGripMul: number;
  roadGripMul: number;
  damageTakenMul: number;
  fuelDrainMul: number;
  tireRadiusScale: number;
  nitroPowerMul: number;
  nitroDrainMul: number;
  nitroRegenMul: number;
  massLabel: string;
}

export type MissionTypeId =
  | 'military_outpost'
  | 'street_race'
  | 'rescue'
  | 'delivery'
  | 'convoy_intercept'
  | 'checkpoint_blitz';

export interface MissionRecordStats {
  completions: number;
  bestTimeSec: number | null;
}

export interface WantedHudState {
  stars: number; // 0..5
  heatPct: number; // 0..100 cooldown progress bar
  activeChasers: number;
  inSight: boolean;
  bustedRisk: boolean;
}

export interface MissionObjectiveMarker {
  id: string;
  label: string;
  x: number;
  z: number;
  kind: MissionTypeId;
}

export interface MissionHudState {
  activeId: MissionTypeId | null;
  title: string;
  objectiveText: string;
  step: number;
  total: number;
  timerSec: number;
  rewardCash: number;
  rewardGold: number;
  targetX: number;
  targetZ: number;
  targetDist: number;
  completedCount: number;
}

export type PhotoFilterId = 'none' | 'cinematic' | 'wasteland' | 'noir' | 'sunset';

export interface PhotoModeState {
  active: boolean;
  yaw: number;
  pitch: number;
  distance: number;
  heightOffset: number;
  fov: number;
  dofBlur: number; // 0..10 px CSS bokeh depth-of-field
  sandstormLevel: number; // 0..1 live particle & haze adjustment
  filter: PhotoFilterId;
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
  modelPath: string;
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

export type LandmarkKind =
  | 'station'
  | 'settlement'
  | 'overpass'
  | 'canyon'
  | 'city'
  | 'bridge'
  | 'tunnel'
  | 'coast'
  | 'farm'
  | 'airport'
  | 'seaport'
  | 'garage'
  | 'store'
  | 'hospital'
  | 'house';

export interface LandmarkMapItem {
  id: string;
  label: string;
  kind: LandmarkKind;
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
  waterLevel: number;
  oceanColor: string;
  hasStorm: boolean;
  stormWallColor: string;
  defaultWeather: WeatherId;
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
  hp?: number;
  maxHp?: number;
  alertState?: string;
}

export interface MapVehicleMarker {
  id: string;
  label: string;
  kind: ActiveVehicleKind;
  x: number;
  z: number;
  yaw: number;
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
  vehicles: MapVehicleMarker[];
  police?: Array<{ id: string; x: number; z: number }>;
  missionTarget?: { x: number; z: number; label: string; kind: MissionTypeId } | null;
}

export interface ChallengeProgress {
  id: string;
  title: string;
  desc: string;
  target: number;
  progress: number;
  rewardCash: number;
  rewardGold: number;
  claimed: boolean;
}

export interface MatchRewardSummary {
  victory: boolean;
  cashEarned: number;
  goldEarned: number;
  kills: number;
  distanceKm: number;
  pickups: number;
  taxiEvents: number;
  teammatesHealed: number;
}

export interface ProgressionState {
  selectedCharacter: CharacterId;
  selectedGender: GenderId;
  selectedOutfit: OutfitId;
  ownedOutfits: OutfitId[];
  selectedMap: MapId;
  selectedVehicle: VehicleId;
  ownedVehicles: VehicleId[];
  cash: number; // Currency 1 ($)
  gold: number; // Currency 2 (G)
  unlockedMaps: MapId[];
  unlockAllFreeRoam: boolean;
  totalFuelCollected: number;
  totalCheckpointsCleared: number;
  totalKills: number;
  challenges: Record<string, { progress: number; claimed: boolean }>;
  bestTimesSec: Partial<Record<string, number>>;
  missionStats: Partial<Record<MissionTypeId, MissionRecordStats>>;
}

export interface TeammateHudInfo {
  id: string;
  name: string;
  role?: string;
  hp: number;
  maxHp: number;
  distance: number;
  bearingDeg: number;
  inPlayerVehicle: boolean;
  drivingPlayerVehicle: boolean;
  needsHeal: boolean;
  recruited?: boolean;
  order?: 'follow' | 'guard';
}

export interface NpcDialogueState {
  active: boolean;
  npcId: string;
  name: string;
  role: string;
  category: NpcCategory;
  hp: number;
  maxHp: number;
  recruited: boolean;
  order: 'follow' | 'guard';
  line: string;
  mood: 'neutral' | 'friendly' | 'alert' | 'scared';
  needsHeal: boolean;
}

export interface NpcBubbleHud {
  id: string;
  name: string;
  text: string;
  screenX: number; // 0..1 normalized viewport
  screenY: number; // 0..1 normalized viewport
  category: NpcCategory;
  opacity: number;
}

export interface TaxiPromptState {
  active: boolean;
  driverName: string;
  fareCash: number;
  destination: string;
}

export interface WorldPickupHud {
  id: string;
  label: string;
  kind: 'weapon' | 'scope' | 'ammo' | 'armor' | 'grenade' | 'knife' | 'medkit';
}

export interface HudSnapshot {
  phase: GamePhase;
  playMode: PlayModeId;
  controlMode: PlayerControlMode;
  activeVehicleKind: ActiveVehicleKind;
  activeVehicleName: string;
  vehicleSeat: VehicleSeat;
  altitudeM: number;
  selectedMap: MapId;
  selectedMapName: string;
  selectedCharacter: CharacterId;
  selectedGender: GenderId;
  selectedOutfit: OutfitId;
  vehicleId: VehicleId;
  energyShieldActive: boolean;
  superSpeedActive: boolean;
  abilityCooldowns: Record<SuperheroAbilityId, number>;
  countdownValue: number;
  defeatReason: DefeatReason;
  speedKmh: number;
  rpmRatio: number;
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
  weather: WeatherId;
  muted: boolean;
  radioStation: RadioStationId;
  isOnRoad: boolean;
  inWater: boolean;
  playerHealth: number;
  playerArmor: number;
  ammo: number;
  magSize: number;
  reserveAmmo: number;
  reloading: boolean;
  aiming: boolean;
  activeScope: ScopeId;
  activeWeaponName: string;
  weaponLoadout: PlayerLoadoutState;
  crouching: boolean;
  prone: boolean;
  autoDrive: boolean;
  seatIndex: number;
  dayProgress: number;
  nearVehicle: boolean;
  nearVehicleLabel: string | null;
  nearVehicleKind: ActiveVehicleKind | null;
  nearInteractNpc: string | null;
  nearInteractNpcId: string | null;
  nearInteractNpcRole: string | null;
  nearCollectible: string | null;
  nearPickup: WorldPickupHud | null;
  nearStore: boolean;
  nearGarage: boolean;
  nearTeammateHeal: string | null;
  teammates: TeammateHudInfo[];
  npcDialogue: NpcDialogueState;
  npcBubbles: NpcBubbleHud[];
  taxiPrompt: TaxiPromptState;
  hornActive: boolean;
  cash: number;
  gold: number;
  lastReward: MatchRewardSummary | null;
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
  mission: MissionHudState;
  wanted: WantedHudState;
  radioBroadcastLine: string;
  photoMode: PhotoModeState;
  garageCameraPreset: GarageCameraPresetId;
  customVehicleName: string | null;
  installedAssetCount: number;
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
