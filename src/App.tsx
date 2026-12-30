import { useEffect, useRef, useState } from 'react';
import { detectDefaultQuality } from './game/constants';
import { GameEngine } from './game/engine';
import type { HudSnapshot, PhotoFilterId } from './game/types';
import { AssetAssistantModal } from './ui/AssetAssistantModal';
import { CharacterScreen } from './ui/CharacterScreen';
import { GameHud } from './ui/GameHud';
import { GarageScreen } from './ui/GarageScreen';
import { MapSelectScreen } from './ui/MapSelectScreen';
import { OverlayScreens } from './ui/OverlayScreens';
import { PhotoModeOverlay } from './ui/PhotoModeOverlay';
import {
  ChallengesModal,
  MissionsModal,
  NpcDialogueModal,
  SettingsModal,
  TaxiFareModal,
  WardrobeModal,
  WeaponStoreModal,
} from './ui/ShopModals';
import { TouchControls } from './ui/TouchControls';

function getPhotoFilterCss(filter: PhotoFilterId): string {
  switch (filter) {
    case 'cinematic':
      return 'contrast(1.16) saturate(0.88) brightness(0.96)';
    case 'wasteland':
      return 'sepia(0.32) contrast(1.18) saturate(1.1) brightness(0.95)';
    case 'sunset':
      return 'sepia(0.24) saturate(1.38) hue-rotate(-14deg) contrast(1.08)';
    case 'noir':
      return 'grayscale(1) contrast(1.28) brightness(0.96)';
    default:
      return 'none';
  }
}

export function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [storeOpen, setStoreOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [challengesOpen, setChallengesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [layoutEditOpen, setLayoutEditOpen] = useState(false);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);

  useEffect(() => {
    const checkOrientation = () => {
      const mobile =
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        window.matchMedia?.('(pointer: coarse)').matches ||
        window.innerWidth <= 900;
      const portrait = window.innerHeight > window.innerWidth * 1.05;
      setIsPortraitMobile(Boolean(mobile && portrait));
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const initQuality = detectDefaultQuality();

    const engine = new GameEngine(el, initQuality, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onOpenStore: () => setStoreOpen(true),
      onOpenGarage: () => engineRef.current?.openGarage(),
      onWebGLContextLost: () => setContextLost(true),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  if (contextLost) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-stone-950 p-6 text-center text-stone-100">
        <div className="max-w-sm space-y-3 rounded-xl border border-stone-700 bg-stone-900 p-5">
          <h2 className="text-base font-black uppercase text-amber-300">
            Graphics Context Interrupted
          </h2>
          <p className="text-xs text-stone-300">
            Reload the page to restore the 3D viewport.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-black text-stone-950"
          >
            Reload Game
          </button>
        </div>
      </div>
    );
  }

  const eng = engineRef.current;
  const isTouchDevice =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(pointer: coarse)').matches && navigator.maxTouchPoints > 0);
  const photoActive = Boolean(hud?.photoMode.active);
  const photoFilterCss = photoActive && hud ? getPhotoFilterCss(hud.photoMode.filter) : 'none';

  const requestLandscape = () => {
    try {
      void document.documentElement.requestFullscreen?.()?.catch(() => undefined);
      const orient = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      void orient?.lock?.('landscape')?.catch(() => undefined);
    } catch {
      // ignore unsupported orientation locks
    }
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-stone-950">
      {/* Live 3D WebGL Viewport */}
      <div
        ref={containerRef}
        className="h-full w-full"
        style={{ filter: photoFilterCss !== 'none' ? photoFilterCss : undefined }}
      />

      {/* Landscape-First Mobile Orientation Guard */}
      {isPortraitMobile && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-stone-950/95 p-6 text-center text-stone-100">
          <div className="mb-4 rounded-2xl border border-amber-400/50 bg-stone-900 p-4 text-amber-300">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="6" y="3" width="12" height="18" rx="2" />
              <path d="M12 17h.01" />
            </svg>
          </div>
          <h2 className="text-base font-black uppercase tracking-wider text-amber-300">
            Rotate Device to Landscape
          </h2>
          <p className="mt-1.5 max-w-xs text-xs text-stone-300">
            Frontline Horizon is built for horizontal widescreen play on mobile devices.
          </p>
          <button
            type="button"
            onClick={requestLandscape}
            className="mt-4 rounded-lg bg-amber-500 px-4 py-2 text-xs font-black uppercase text-stone-950 hover:bg-amber-400"
          >
            Enter Landscape Mode
          </button>
        </div>
      )}

      {hud && eng && (
        <>
          {/* Title / Countdown / Pause / Victory / Defeat */}
          <OverlayScreens
            hud={hud}
            onStart={() => eng.startGame()}
            onOpenMaps={() => eng.openMaps()}
            onOpenCharacters={() => eng.openCharacters()}
            onOpenGarage={() => eng.openGarage()}
            onOpenChallenges={() => setChallengesOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenControls={() => {
              eng.startGame();
              setLayoutEditOpen(true);
            }}
            onResume={() => eng.resume()}
            onRestart={() => eng.restart()}
            onTitle={() => eng.returnToTitle()}
          />

          {/* 4-Map Selector */}
          {hud.phase === 'maps' && (
            <MapSelectScreen
              selectedMap={hud.selectedMap}
              playMode={hud.playMode}
              onSelectMap={(id) => eng.selectMap(id)}
              onSelectPlayMode={(m) => eng.setPlayMode(m)}
              onBack={() => eng.returnToTitle()}
              onContinue={() => eng.openCharacters()}
            />
          )}

          {/* Single Character + Male/Female Toggle + 6-Outfit Wardrobe */}
          {hud.phase === 'characters' && (
            <CharacterScreen
              selectedGender={hud.selectedGender}
              selectedOutfit={hud.selectedOutfit}
              ownedOutfits={hud.progression.ownedOutfits}
              cash={hud.cash}
              gold={hud.gold}
              onSelectGender={(g) => eng.setGender(g)}
              onSelectOutfit={(o, useGold) => eng.selectOutfit(o, useGold)}
              onBack={() => eng.openMaps()}
              onConfirm={() => eng.openGarage()}
            />
          )}

          {/* Garage Showroom */}
          {hud.phase === 'garage' && (
            <GarageScreen
              selectedVehicle={hud.vehicleId}
              ownedVehicles={hud.progression.ownedVehicles}
              cash={hud.cash}
              gold={hud.gold}
              loadout={hud.loadout}
              garageCameraPreset={hud.garageCameraPreset}
              onSelectVehicle={(id) => eng.setVehicleId(id)}
              onBuyVehicle={(id, useGold) => eng.buyVehicle(id, useGold)}
              onUpdateLoadout={(partial) => eng.setLoadout({ ...hud.loadout, ...partial })}
              onSelectCameraPreset={(preset) => eng.setGarageCameraPreset(preset)}
              onBack={() => eng.openCharacters()}
              onDeploy={() => eng.startGame()}
            />
          )}

          {/* Active Gameplay HUD (hidden inside Photo Mode for clean shots) */}
          {hud.phase === 'playing' && !photoActive && (
            <>
              <GameHud
                hud={hud}
                onPause={() => eng.pause()}
                onCycleCamera={() => eng.cycleCameraMode()}
                onCycleRadio={() => eng.cycleRadioStation()}
                onSelectWeaponSlot={(slot) => eng.selectWeaponSlot(slot)}
                onToggleVehicle={() => eng.toggleControlMode()}
                onSwitchSeat={() => eng.switchSeat()}
                onHorn={(active) => eng.setHorn(active)}
                onHealAlly={() => eng.healNearestTeammate()}
                onSquadOrder={(order) => eng.setAllSquadOrder(order)}
                onOpenStore={() => setStoreOpen(true)}
                onOpenGarage={() => eng.openGarage()}
                onOpenWardrobe={() => setWardrobeOpen(true)}
                onOpenMissions={() => setMissionsOpen(true)}
                onCancelMission={() => eng.cancelMission()}
                onOpenPhotoMode={() => eng.openPhotoMode()}
                onTalkNpc={() => eng.talkToNearestNpc()}
                onOpenChallenges={() => setChallengesOpen(true)}
                onOpenSettings={() => setSettingsOpen(true)}
                onOpenControls={() => setLayoutEditOpen(true)}
                onOpenAssets={() => setAssetsOpen(true)}
              />

              {/* Screenshot-matched mobile controls + per-button HUD Customizer */}
              <TouchControls
                visible={isTouchDevice || layoutEditOpen}
                editingLayout={layoutEditOpen}
                onUpdateLayoutOffsets={(partial) =>
                  eng.setControlSettings({ ...hud.controlSettings, ...partial })
                }
                onFinishLayoutEdit={() => setLayoutEditOpen(false)}
                controlMode={hud.controlMode}
                activeVehicleKind={hud.activeVehicleKind}
                vehicleSeat={hud.vehicleSeat}
                seatIndex={hud.seatIndex}
                speedKmh={hud.speedKmh}
                fuel={hud.fuel}
                autoDrive={hud.autoDrive}
                crouching={hud.crouching}
                prone={hud.prone}
                cameraMode={hud.cameraMode}
                weaponLoadout={hud.weaponLoadout}
                settings={hud.controlSettings}
                nearVehicle={hud.nearVehicle}
                nearStore={hud.nearStore}
                nearGarage={hud.nearGarage}
                nearTeammateHeal={hud.nearTeammateHeal}
                nearInteractNpc={hud.nearInteractNpc}
                onDriveInput={(p) => eng.setTouchDrive(p)}
                onFootMove={(x, y, s) => eng.setTouchFootMove(x, y, s)}
                onLookDelta={(dx, dy) => eng.addLookDelta(dx, dy)}
                onFire={(active) => eng.setFireHeld(active)}
                onAimToggle={() => eng.toggleAim()}
                onReload={() => eng.reloadWeapon()}
                onJump={() => eng.triggerJump()}
                onCrouch={() => eng.toggleCrouch()}
                onProne={() => eng.toggleProne()}
                onInteract={() => eng.interactNearest()}
                onCycleCamera={() => eng.cycleCameraMode()}
                onToggleVehicle={() => eng.toggleControlMode()}
                onSwitchSeat={(idx) => eng.switchSeat(idx)}
                onToggleAutoDrive={() => eng.toggleAutoDrive()}
                onHorn={(active) => eng.setHorn(active)}
                onGrenade={() => eng.throwGrenade()}
                onHealAlly={() => eng.healNearestTeammate()}
                onTalkNpc={() => eng.talkToNearestNpc()}
                onSelectWeaponSlot={(slot) => eng.selectWeaponSlot(slot)}
                onOpenStore={() => setStoreOpen(true)}
                onOpenGarage={() => eng.openGarage()}
                onOpenSettings={() => setSettingsOpen(true)}
                onSquadOrder={() => eng.setAllSquadOrder('follow')}
              />

              {/* Subtle single-line keyboard hint on desktop only (hidden on touch) */}
              {!isTouchDevice && !layoutEditOpen && (
                <div className="pointer-events-none fixed bottom-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded bg-stone-950/75 px-3 py-1 text-[10px] font-semibold tracking-wide text-stone-200">
                  {hud.controlMode === 'onfoot'
                    ? 'WASD Move · Right-Drag Aim · Click Shoot · Shift Sprint · Space Jump · C Crouch · F Enter Vehicle · E Interact · Scroll Weapons'
                    : 'WASD Drive · Space Brake · Shift Boost · F Exit · V Camera · H Horn · M Map'}
                </div>
              )}

              {/* NPC Dialogue & Recruit-to-Squad Prompt */}
              <NpcDialogueModal
                dialogue={hud.npcDialogue}
                onAction={(a) => eng.npcDialogueAction(a)}
              />

              {/* City Taxi Pay / Run / Hijack Prompt */}
              <TaxiFareModal
                prompt={hud.taxiPrompt}
                cash={hud.cash}
                onAction={(a) => eng.handleTaxiAction(a)}
              />
            </>
          )}

          {/* Cinematic Photo Mode Overlay */}
          {hud.phase === 'playing' && photoActive && (
            <PhotoModeOverlay
              state={hud.photoMode}
              onUpdate={(p) => eng.updatePhotoMode(p)}
              onCapture={() => eng.capturePhotoSnapshot()}
              onClose={() => eng.closePhotoMode()}
            />
          )}

          {/* Modals accessible during gameplay or menus */}
          <WeaponStoreModal
            open={storeOpen}
            cash={hud.cash}
            gold={hud.gold}
            loadout={hud.weaponLoadout}
            onBuyWeapon={(wId, g) => eng.buyWeapon(wId, g)}
            onBuyScope={(sId) => eng.buyScope(sId)}
            onAttachScope={(sId) => eng.attachScope(sId)}
            onBuySupply={(k) => eng.buySupply(k)}
            onClose={() => setStoreOpen(false)}
          />

          <WardrobeModal
            open={wardrobeOpen}
            selectedOutfit={hud.selectedOutfit}
            ownedOutfits={hud.progression.ownedOutfits}
            cash={hud.cash}
            gold={hud.gold}
            onSelectOutfit={(o, g) => eng.selectOutfit(o, g)}
            onClose={() => setWardrobeOpen(false)}
          />

          <MissionsModal
            open={missionsOpen}
            activeId={hud.mission.activeId}
            completedCount={hud.mission.completedCount}
            missionStats={hud.progression.missionStats}
            onStartMission={(id) => eng.startMission(id)}
            onCancelMission={() => eng.cancelMission()}
            onClose={() => setMissionsOpen(false)}
          />

          <ChallengesModal
            open={challengesOpen}
            progression={hud.progression}
            onClaim={(id) => eng.claimChallenge(id)}
            onClose={() => setChallengesOpen(false)}
          />

          <SettingsModal
            open={settingsOpen}
            quality={hud.quality}
            weather={hud.weather}
            settings={hud.controlSettings}
            onQuality={(q) => eng.setQuality(q)}
            onWeather={(w) => eng.setWeather(w)}
            onUpdateSettings={(partial) =>
              eng.setControlSettings({ ...hud.controlSettings, ...partial })
            }
            onStartLayoutEdit={() => {
              setSettingsOpen(false);
              setLayoutEditOpen(true);
            }}
            onClose={() => setSettingsOpen(false)}
          />

          {assetsOpen && (
            <AssetAssistantModal
              onClose={() => setAssetsOpen(false)}
              onSpawnInWorld={(localPath, category, count, placement) =>
                eng.spawnApprovedAsset(localPath, category, count, placement)
              }
            />
          )}
        </>
      )}
    </div>
  );
}

export default App;
