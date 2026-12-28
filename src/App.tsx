import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameViewport } from './components/GameViewport';
import { createInitialWeapons } from './game/actionSystem';
import { DEFAULT_LOADOUT, detectDefaultQuality } from './game/constants';
import type { GameEngine } from './game/engine';
import { WORLD_MAPS } from './game/maps';
import { createDefaultProgression, loadProgression } from './game/progression';
import type {
  BuggyLoadout,
  CharacterId,
  ControlSettings,
  GraphicsQuality,
  HudSnapshot,
  MapId,
  PlayModeId,
  RadioStationId,
  SuperheroAbilityId,
  VehicleId,
} from './game/types';
import { CharacterScreen } from './ui/CharacterScreen';
import { GameHud } from './ui/GameHud';
import { GarageScreen } from './ui/GarageScreen';
import { MapSelectScreen } from './ui/MapSelectScreen';
import { WorldMapModal } from './ui/MiniMap';
import { OverlayScreens } from './ui/OverlayScreens';
import { TouchControls } from './ui/TouchControls';

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

export default function App() {
  const initialQuality = useMemo<GraphicsQuality>(() => detectDefaultQuality(), []);
  const initialProgression = useMemo(
    () => (typeof window === 'undefined' ? createDefaultProgression() : loadProgression()),
    []
  );
  const initialMap = WORLD_MAPS[initialProgression.selectedMap] ?? WORLD_MAPS.dustland;

  const engineRef = useRef<GameEngine | null>(null);
  const [inputManager, setInputManager] = useState<GameEngine['input'] | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => detectTouchDevice());
  const [mapOpen, setMapOpen] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'title',
    playMode: 'survival',
    controlMode: 'vehicle',
    selectedMap: initialMap.id,
    selectedMapName: initialMap.name,
    selectedCharacter: initialProgression.selectedCharacter,
    vehicleId: initialProgression.selectedVehicle === 'truck' ? 'truck' : 'buggy',
    energyShieldActive: false,
    superSpeedActive: false,
    abilityCooldowns: {
      super_jump: 0,
      super_speed: 0,
      energy_shield: 0,
      energy_pulse: 0,
    },
    countdownValue: 0,
    defeatReason: null,
    speedKmh: 0,
    health: 100,
    fuel: 100,
    boost: 100,
    boosting: false,
    gear: 'N',
    collected: 0,
    totalFuel: initialMap.fuelNodes.length,
    suppliesFound: 0,
    totalSupplies: initialMap.supplyCaches.length,
    checkpointsHit: 0,
    totalCheckpoints: initialMap.checkpoints.length,
    stormTimeLeft: initialMap.stormDurationSec,
    stormDistance: 100,
    inStorm: false,
    elapsedTime: 0,
    bestTimeSec: null,
    distanceDriven: 0,
    targetBearingDeg: 0,
    targetDistance: 94,
    targetLabel: initialMap.fuelNodes[0].label,
    cameraMode: 'chase',
    quality: initialQuality,
    muted: false,
    radioStation: 'off',
    isOnRoad: true,
    playerHealth: 100,
    ammo: 12,
    magSize: 12,
    reserveAmmo: 60,
    reloading: false,
    aiming: false,
    crouching: false,
    nearVehicle: false,
    nearInteractNpc: null,
    nearCollectible: null,
    damageFlash: 0,
    stormIntensity: 0,
    npcsDefeated: 0,
    controlSettings: {
      touchSensitivity: 1.0,
      joystickScale: 1.0,
      buttonScale: 1.0,
      buttonOpacity: 0.85,
    },
    loadout: DEFAULT_LOADOUT,
    weapons: createInitialWeapons(),
    activeWeaponIndex: 2,
    lastEventText: '',
    lastEventId: 0,
    outpostMissionStep: 0,
    outpostMissionTotal: initialMap.id === 'countryside' ? 5 : 0,
    outpostMissionTitle: initialMap.id === 'countryside' ? 'Explore Forward Outpost' : '',
    outpostMissionHint:
      initialMap.id === 'countryside' ? 'Drive through the south checkpoint gate' : '',
    postProcessingEnabled: initialQuality !== 'low',
    mapData: {
      mapId: initialMap.id,
      mapName: initialMap.name,
      playableRadius: initialMap.playableRadius,
      hasOcean: initialMap.atmosphere.hasOcean,
      hasStorm: initialMap.atmosphere.hasStorm,
      playerX: initialMap.startPos.x,
      playerZ: initialMap.startPos.z,
      playerYaw: initialMap.startPos.yaw,
      stormZ: initialMap.stormStartZ,
      fuelNodes: initialMap.fuelNodes.map((f) => ({ ...f, collected: false })),
      supplyCaches: initialMap.supplyCaches.map((s) => ({ ...s, collected: false })),
      checkpoints: initialMap.checkpoints.map((c) => ({
        id: c.id,
        index: c.index,
        x: c.x,
        z: c.z,
        reached: false,
      })),
      landmarks: initialMap.landmarks,
      opponents: [],
    },
    progression: initialProgression,
  });

  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    if (!mq) return;
    const onChange = () => setIsTouchDevice(detectTouchDevice());
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const handleEngineReady = useCallback((engine: GameEngine | null) => {
    engineRef.current = engine;
    setInputManager(engine ? engine.input : null);
  }, []);

  const handleStart = useCallback(() => {
    setMapOpen(false);
    engineRef.current?.startGame();
  }, []);

  const handleOpenMaps = useCallback(() => {
    setMapOpen(false);
    engineRef.current?.openMaps();
  }, []);

  const handleOpenCharacters = useCallback(() => {
    setMapOpen(false);
    engineRef.current?.openCharacters();
  }, []);

  const handleOpenGarage = useCallback(() => {
    setMapOpen(false);
    engineRef.current?.openGarage();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleSelectMap = useCallback((id: MapId) => {
    engineRef.current?.selectMap(id);
  }, []);

  const handleSetMode = useCallback((mode: PlayModeId) => {
    engineRef.current?.setPlayMode(mode);
  }, []);

  const handleToggleUnlockAll = useCallback(() => {
    engineRef.current?.toggleUnlockAllFreeRoam();
  }, []);

  const handleSelectCharacter = useCallback((id: CharacterId) => {
    engineRef.current?.selectCharacter(id);
  }, []);

  const handleChangeLoadout = useCallback((next: BuggyLoadout) => {
    engineRef.current?.setLoadout(next);
  }, []);

  const handleSetVehicleId = useCallback((id: VehicleId) => {
    engineRef.current?.setVehicleId(id);
  }, []);

  const handleTriggerAbility = useCallback((id: SuperheroAbilityId) => {
    engineRef.current?.triggerAbility(id);
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resume();
  }, []);

  const handleRestart = useCallback(() => {
    setMapOpen(false);
    engineRef.current?.restart();
  }, []);

  const handlePause = useCallback(() => {
    setMapOpen(false);
    engineRef.current?.pause();
  }, []);

  const handleRecover = useCallback(() => {
    engineRef.current?.recover();
  }, []);

  const handleToggleControlMode = useCallback(() => {
    engineRef.current?.toggleControlMode();
  }, []);

  const handleUseWeapon = useCallback((idx: number) => {
    engineRef.current?.useWeapon(idx);
  }, []);

  const handleCamera = useCallback(() => {
    engineRef.current?.cycleCameraMode();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleCycleRadio = useCallback(() => {
    engineRef.current?.cycleRadioStation();
  }, []);

  const handleSetRadio = useCallback((station: RadioStationId) => {
    engineRef.current?.setRadioStation(station);
  }, []);

  const handleFire = useCallback(() => {
    engineRef.current?.fireWeapon();
  }, []);

  const handleReload = useCallback(() => {
    engineRef.current?.reloadWeapon();
  }, []);

  const handleInteract = useCallback(() => {
    engineRef.current?.interactNearest();
  }, []);

  const handleCollect = useCallback(() => {
    engineRef.current?.collectNearest();
  }, []);

  const handleUpdateControlSettings = useCallback((next: ControlSettings) => {
    engineRef.current?.setControlSettings(next);
  }, []);

  const handleToggleMap = useCallback(() => {
    setMapOpen((prev) => !prev);
  }, []);

  const handleSetQuality = useCallback((q: GraphicsQuality) => {
    engineRef.current?.setQuality(q);
    setHud((prev) => ({ ...prev, quality: q }));
  }, []);

  return (
    <ErrorBoundary>
      <main className="relative h-full w-full overflow-hidden bg-[#0e0c0a]">
        <GameViewport
          initialQuality={initialQuality}
          onEngineReady={handleEngineReady}
          onHudUpdate={setHud}
          onToggleMap={handleToggleMap}
          onContextLost={() => setContextLost(true)}
        />

        {contextLost && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e0c0a]/95 p-6 text-center">
            <div className="max-w-sm border border-red-500/40 bg-[#17120e] p-6">
              <h2 className="font-display text-2xl font-bold text-amber-400">
                Graphics Context Lost
              </h2>
              <p className="mt-2 text-sm text-[#d4c6b4]">
                The GPU reset the 3D view. Reload to continue driving.
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-5 min-h-[44px] bg-amber-500 px-6 text-sm font-bold text-[#140e09] uppercase"
              >
                Reload
              </button>
            </div>
          </div>
        )}

        {hud.phase === 'maps' && (
          <MapSelectScreen
            hud={hud}
            onSelectMap={handleSelectMap}
            onSetMode={handleSetMode}
            onToggleUnlockAll={handleToggleUnlockAll}
            onStart={handleStart}
            onBack={handleReturnToTitle}
          />
        )}

        {hud.phase === 'characters' && (
          <CharacterScreen
            hud={hud}
            onSelectCharacter={handleSelectCharacter}
            onBack={handleReturnToTitle}
            onStart={handleStart}
          />
        )}

        {hud.phase === 'garage' && (
          <GarageScreen
            loadout={hud.loadout}
            vehicleId={hud.vehicleId}
            onSelectVehicle={handleSetVehicleId}
            onChangeLoadout={handleChangeLoadout}
            onBack={handleReturnToTitle}
            onDeploy={handleStart}
          />
        )}

        {hud.phase === 'playing' && !mapOpen && (
          <>
            <GameHud
              hud={hud}
              isTouchDevice={isTouchDevice}
              onCamera={handleCamera}
              onPause={handlePause}
              onRecover={handleRecover}
              onToggleControlMode={handleToggleControlMode}
              onUseWeapon={handleUseWeapon}
              onTriggerAbility={handleTriggerAbility}
              onToggleMute={handleToggleMute}
              onCycleRadio={handleCycleRadio}
              onExpandMap={handleToggleMap}
            />
            {isTouchDevice && (
              <TouchControls
                input={inputManager}
                hud={hud}
                onCamera={handleCamera}
                onToggleControlMode={handleToggleControlMode}
                onFire={handleFire}
                onReload={handleReload}
                onInteract={handleInteract}
                onCollect={handleCollect}
              />
            )}
          </>
        )}

        {hud.phase === 'playing' && mapOpen && (
          <WorldMapModal
            mapData={hud.mapData}
            collected={hud.collected}
            totalFuel={hud.totalFuel}
            suppliesFound={hud.suppliesFound}
            totalSupplies={hud.totalSupplies}
            onClose={() => setMapOpen(false)}
          />
        )}

        <OverlayScreens
          hud={hud}
          onStart={handleStart}
          onOpenMaps={handleOpenMaps}
          onOpenCharacters={handleOpenCharacters}
          onOpenGarage={handleOpenGarage}
          onResume={handleResume}
          onRestart={handleRestart}
          onSetQuality={handleSetQuality}
          onSetRadio={handleSetRadio}
          onUpdateControlSettings={handleUpdateControlSettings}
        />
      </main>
    </ErrorBoundary>
  );
}
