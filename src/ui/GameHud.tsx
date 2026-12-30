import { useState } from 'react';
import { SCOPE_CATALOG, WEAPON_CATALOG } from '../game/catalog';
import type { HudSnapshot } from '../game/types';
import { MiniMap } from './MiniMap';

export interface GameHudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onCycleCamera: () => void;
  onCycleRadio: () => void;
  onSelectWeaponSlot: (slot: 'primary0' | 'primary1' | 'pistol' | 'knife' | 'grenade') => void;
  onToggleVehicle: () => void;
  onSwitchSeat: () => void;
  onHorn: (active: boolean) => void;
  onHealAlly: () => void;
  onSquadOrder: (order: 'follow' | 'guard') => void;
  onOpenStore: () => void;
  onOpenGarage: () => void;
  onOpenWardrobe: () => void;
  onOpenMissions: () => void;
  onCancelMission: () => void;
  onOpenPhotoMode: () => void;
  onTalkNpc: () => void;
  onOpenChallenges: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
  onOpenAssets: () => void;
}

export function GameHud({
  hud,
  onPause,
  onCycleCamera,
  onCycleRadio,
  onSelectWeaponSlot,
  onToggleVehicle,
  onSwitchSeat,
  onHorn,
  onHealAlly,
  onSquadOrder,
  onOpenStore,
  onOpenGarage,
  onOpenWardrobe,
  onOpenMissions,
  onCancelMission,
  onOpenPhotoMode,
  onTalkNpc,
  onOpenChallenges,
  onOpenSettings,
  onOpenControls,
  onOpenAssets,
}: GameHudProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isDriving = hud.controlMode === 'vehicle';
  const isFlying = hud.activeVehicleKind === 'plane' || hud.activeVehicleKind === 'jet';
  const isWater = hud.activeVehicleKind === 'boat' || hud.activeVehicleKind === 'ship';
  const scope = SCOPE_CATALOG[hud.activeScope] ?? SCOPE_CATALOG.iron;
  const crosshairCol = hud.controlSettings.crosshairColor || '#f8fafc';
  const radioLabel =
    hud.radioStation === 'wasteland_rock'
      ? '99.7 FM'
      : hud.radioStation === 'synthwave'
      ? '104.2'
      : hud.radioStation === 'acoustic'
      ? 'AM'
      : 'OFF';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden text-stone-100">
      {/* Subtle hit damage vignette */}
      {hud.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 border-[10px] border-red-500/80 transition-opacity"
          style={{ opacity: hud.damageFlash * 0.65 }}
        />
      )}

      {/* Subtle weather visual filter (NO heavy particles!) */}
      {hud.weather === 'rain' && (
        <div
          className="fixed inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(108deg, transparent 0px, transparent 18px, rgba(200,225,245,0.22) 19px, transparent 20px)',
          }}
        />
      )}

      {/* World-projected floating NPC speech bubbles */}
      {hud.npcBubbles.map((b) => (
        <div
          key={b.id}
          className="fixed max-w-[190px] -translate-x-1/2 -translate-y-full rounded-lg border border-stone-500/70 bg-stone-950/90 px-2.5 py-1 text-center shadow-lg"
          style={{
            left: `${(b.screenX * 100).toFixed(1)}%`,
            top: `${(b.screenY * 100).toFixed(1)}%`,
            opacity: b.opacity,
          }}
        >
          <div className="text-[8px] font-black uppercase tracking-wider text-amber-300">
            {b.name}
          </div>
          <div className="text-[10px] leading-tight text-stone-100">{b.text}</div>
        </div>
      ))}

      {/* REAL Scope Reticle Overlay when aiming */}
      {hud.controlMode === 'onfoot' && hud.aiming && hud.activeScope === 'sniper_8x' && (
        <div className="fixed inset-0 flex items-center justify-center">
          <div className="h-[72vh] w-[72vh] max-h-[420px] max-w-[420px] rounded-full border-2 border-stone-950 shadow-[0_0_0_9999px_rgba(0,0,0,0.82)]">
            <div className="relative h-full w-full">
              <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-stone-950/90" />
              <div className="absolute bottom-0 top-0 left-1/2 w-[1px] bg-stone-950/90" />
              <div
                className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{ backgroundColor: crosshairCol }}
              />
            </div>
          </div>
        </div>
      )}

      {hud.controlMode === 'onfoot' && hud.aiming && hud.activeScope === 'acog_4x' && (
        <div className="fixed inset-0 flex items-center justify-center">
          <div className="relative h-40 w-40 rounded-full border-[5px] border-stone-950/90 shadow-[0_0_0_16px_rgba(12,12,14,0.45)]">
            <div
              className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ backgroundColor: crosshairCol }}
            />
            <div className="absolute left-1/2 top-1/2 h-[1px] w-16 -translate-x-1/2 bg-stone-950/80" />
          </div>
        </div>
      )}

      {/* Center Crosshair when on foot */}
      {hud.controlMode === 'onfoot' && !(hud.aiming && hud.activeScope === 'sniper_8x') && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div
            className={`h-1.5 w-1.5 rounded-full shadow`}
            style={{ backgroundColor: hud.activeScope === 'red_dot' && hud.aiming ? '#ef4444' : crosshairCol }}
          />
        </div>
      )}

      {/* TOP BAR: MiniMap (left), Teammates (center), Currencies & Controls (right) */}
      <div className="flex items-start justify-between p-2.5 sm:p-3">
        {/* Left: Working MiniMap with written place names */}
        <div className="flex flex-col gap-1.5">
          <MiniMap data={hud.mapData} />
          {hud.targetLabel && (
            <div className="w-fit rounded-md bg-stone-950/65 px-2 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur-sm">
              {hud.targetLabel} · {Math.round(hud.targetDistance)}m
            </div>
          )}
        </div>

        {/* Center: Squad Teammates Health & Location Strip */}
        <div className="flex flex-col items-center gap-1">
          <div className="flex flex-wrap justify-center gap-1.5">
            {hud.teammates.map((tm) => {
              const pct = Math.max(0, Math.min(100, Math.round((tm.hp / tm.maxHp) * 100)));
              return (
                <div
                  key={tm.id}
                  className={`flex items-center gap-1.5 rounded-md border px-2 py-1 backdrop-blur-sm ${
                    tm.needsHeal
                      ? 'border-amber-400/80 bg-amber-950/75'
                      : 'border-emerald-500/50 bg-stone-950/70'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <div>
                    <div className="flex items-center gap-1.5 text-[9px] font-bold leading-none">
                      <span className="text-white">{tm.name}</span>
                      <span className="text-stone-300">
                        {tm.drivingPlayerVehicle
                          ? 'DRV'
                          : tm.inPlayerVehicle
                          ? 'IN CAR'
                          : `${tm.distance}m`}
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-14 overflow-hidden rounded-full bg-stone-800">
                      <div
                        className={`h-full ${pct < 40 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {hud.mission.activeId && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-yellow-400/65 bg-stone-950/88 px-2.5 py-1 text-[10px]">
              <span className="h-2 w-2 rounded-full bg-yellow-400" />
              <div className="leading-tight">
                <div className="font-black uppercase text-yellow-300">
                  {hud.mission.title}{' '}
                  <span className="font-mono text-white">
                    {Math.floor(hud.mission.timerSec / 60)}:
                    {String(hud.mission.timerSec % 60).padStart(2, '0')}
                  </span>
                </div>
                <div className="text-[9px] text-stone-300">
                  {hud.mission.objectiveText} · {hud.mission.targetDist}m
                </div>
              </div>
              <button
                type="button"
                onClick={onCancelMission}
                className="ml-1 rounded bg-stone-800 px-1.5 py-0.5 text-[8px] font-bold text-stone-300 hover:bg-stone-700"
              >
                ✕
              </button>
            </div>
          )}
          {hud.lastEventText && (
            <div className="rounded bg-stone-950/75 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
              {hud.lastEventText}
            </div>
          )}
          {isDriving && hud.radioStation !== 'off' && hud.radioBroadcastLine && (
            <div className="max-w-[340px] truncate rounded border border-amber-500/35 bg-stone-950/82 px-2.5 py-0.5 text-[9px] font-semibold tracking-wide text-amber-200">
              {hud.radioBroadcastLine}
            </div>
          )}
        </div>

        {/* Right: 2 Currencies ($ & G) + Wanted Stars + Sleek Collapsible Menu Drawer */}
        <div className="relative flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-black">
            <span className="rounded-md bg-emerald-950/85 px-2 py-0.5 text-emerald-300 shadow">
              ${hud.cash.toLocaleString()}
            </span>
            <span className="rounded-md bg-amber-950/85 px-2 py-0.5 text-amber-300 shadow">
              {hud.gold}G
            </span>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="pointer-events-auto rounded-md border border-white/20 bg-stone-950/85 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow hover:bg-stone-800"
            >
              {menuOpen ? 'Close ✕' : 'Menu ☰'}
            </button>
          </div>

          {/* Wanted Stars Indicator */}
          {hud.wanted.stars > 0 && (
            <div
              className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-black shadow ${
                hud.wanted.bustedRisk
                  ? 'border-red-400/90 bg-red-950/85 text-yellow-300 animate-pulse'
                  : 'border-blue-400/60 bg-stone-950/80 text-amber-300'
              }`}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className={n <= hud.wanted.stars ? 'text-yellow-300' : 'text-stone-600'}>
                  ★
                </span>
              ))}
              {hud.wanted.activeChasers > 0 && (
                <span className="ml-1 text-[8px] font-bold uppercase text-sky-200">
                  {hud.wanted.activeChasers} UNIT
                </span>
              )}
            </div>
          )}

          {/* Collapsible Action Drawer */}
          {menuOpen && (
            <div className="pointer-events-auto mt-0.5 grid w-[196px] grid-cols-2 gap-1 rounded-xl border border-stone-600/80 bg-stone-950/92 p-2 shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenMissions();
                }}
                className="rounded bg-stone-800 px-2 py-1.5 text-[9px] font-bold uppercase text-yellow-300 hover:bg-stone-700"
              >
                Missions
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenPhotoMode();
                }}
                className="rounded bg-stone-800 px-2 py-1.5 text-[9px] font-bold uppercase text-fuchsia-300 hover:bg-stone-700"
              >
                Photo
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenWardrobe();
                }}
                className="rounded bg-stone-800 px-2 py-1.5 text-[9px] font-bold uppercase text-emerald-300 hover:bg-stone-700"
              >
                Clothes
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenChallenges();
                }}
                className="rounded bg-stone-800 px-2 py-1.5 text-[9px] font-bold uppercase text-amber-300 hover:bg-stone-700"
              >
                Tasks
              </button>
              <button
                type="button"
                onClick={() => onCycleCamera()}
                className="rounded bg-stone-800 px-2 py-1.5 text-[9px] font-bold uppercase text-stone-200 hover:bg-stone-700"
              >
                Cam: {hud.cameraMode === 'hood' ? 'Dash' : hud.cameraMode}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSettings();
                }}
                className="rounded bg-stone-800 px-2 py-1.5 text-[9px] font-bold uppercase text-sky-300 hover:bg-stone-700"
              >
                Gear
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenControls();
                }}
                className="col-span-2 rounded border border-amber-400/50 bg-[#0c2738] px-2 py-1.5 text-[9px] font-black uppercase text-amber-200 hover:bg-[#163c54]"
              >
                Customize Controls
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenAssets();
                }}
                className="col-span-2 rounded border border-sky-400/50 bg-sky-950/75 px-2 py-1.5 text-[9px] font-black uppercase text-sky-200 hover:bg-sky-900"
              >
                3D Assets ({hud.installedAssetCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  onSquadOrder('follow');
                  setMenuOpen(false);
                }}
                className="rounded bg-emerald-950/90 px-2 py-1.5 text-[8.5px] font-black uppercase text-emerald-300 hover:bg-emerald-900"
              >
                All Follow
              </button>
              <button
                type="button"
                onClick={() => {
                  onSquadOrder('guard');
                  setMenuOpen(false);
                }}
                className="rounded bg-amber-950/90 px-2 py-1.5 text-[8.5px] font-black uppercase text-amber-300 hover:bg-amber-900"
              >
                All Hold
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onPause();
                }}
                className="col-span-2 rounded bg-rose-800/90 px-2 py-1.5 text-[9px] font-black uppercase text-white hover:bg-rose-700"
              >
                Pause Menu
              </button>
            </div>
          )}
        </div>
      </div>

      {/* CENTER-BOTTOM CONTEXT PROMPTS (Desktop click or keyboard hints) */}
      <div className="pointer-events-auto fixed bottom-16 left-1/2 flex -translate-x-1/2 flex-wrap justify-center gap-2">
        {hud.nearPickup && (
          <div className="rounded-md border border-amber-400/70 bg-stone-950/80 px-2.5 py-1 text-[10px] font-bold text-amber-200">
            Picked / [E] {hud.nearPickup.label}
          </div>
        )}
        {hud.nearVehicle && !isDriving && (
          <button
            type="button"
            onClick={onToggleVehicle}
            className="rounded-md border border-white/40 bg-stone-950/80 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-stone-800"
          >
            [F] Enter {hud.nearVehicleLabel ?? 'Vehicle'}
          </button>
        )}
        {hud.nearInteractNpc && (
          <button
            type="button"
            onClick={onTalkNpc}
            className="rounded-md border border-sky-400/75 bg-stone-950/85 px-2.5 py-1 text-[10px] font-bold text-sky-200 hover:bg-stone-800"
          >
            [T] Talk {hud.nearInteractNpc}
          </button>
        )}
        {hud.nearTeammateHeal && (
          <button
            type="button"
            onClick={onHealAlly}
            className="rounded-md border border-emerald-400/70 bg-emerald-950/85 px-2.5 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900"
          >
            [M] Heal {hud.nearTeammateHeal}
          </button>
        )}
        {hud.nearStore && (
          <button
            type="button"
            onClick={onOpenStore}
            className="rounded-md border border-amber-400/70 bg-stone-950/85 px-2.5 py-1 text-[10px] font-bold text-amber-300 hover:bg-stone-800"
          >
            [U] Weapon Store
          </button>
        )}
        {hud.nearGarage && (
          <button
            type="button"
            onClick={onOpenGarage}
            className="rounded-md border border-sky-400/70 bg-stone-950/85 px-2.5 py-1 text-[10px] font-bold text-sky-300 hover:bg-stone-800"
          >
            [G] Garage
          </button>
        )}
      </div>

      {/* BOTTOM BAR: Player HP/Armor & Weapon Slots OR Vehicle Speedometer/Altitude */}
      <div className="fixed bottom-2.5 left-1/2 flex -translate-x-1/2 items-end gap-2">
        {isDriving ? (
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/25 bg-stone-950/88 px-3.5 py-1.5 shadow-xl">
            <div className="text-center">
              <div className="font-mono text-xl font-black leading-none text-white">
                {Math.round(hud.speedKmh)}
              </div>
              <div className="text-[8px] font-bold uppercase text-stone-400">
                {isFlying ? 'KTS' : isWater ? 'KN' : 'KM/H'}
              </div>
            </div>
            <div className="h-7 w-[1px] bg-stone-700" />
            <div className="space-y-1 text-[9px] font-bold">
              <div className="text-amber-300">{hud.activeVehicleName}</div>
              <div className="flex items-center gap-2 text-stone-300">
                <span>GEAR {hud.gear}</span>
                <span>FUEL {Math.round(hud.fuel)}%</span>
                {isFlying && <span className="text-sky-300">ALT {Math.round(hud.altitudeM)}m</span>}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onCycleRadio}
                className={`rounded px-2 py-1 text-[9px] font-black uppercase ${
                  hud.radioStation === 'off'
                    ? 'bg-stone-800 text-stone-400 hover:bg-stone-700'
                    : 'bg-amber-500/90 text-stone-950 hover:bg-amber-400'
                }`}
              >
                Radio: {radioLabel}
              </button>
              <button
                type="button"
                onMouseDown={() => onHorn(true)}
                onMouseUp={() => onHorn(false)}
                className="hidden sm:inline-flex rounded bg-stone-800 px-2 py-1 text-[9px] font-bold text-stone-200 hover:bg-stone-700"
              >
                Horn [H]
              </button>
              <button
                type="button"
                onClick={onSwitchSeat}
                className="hidden sm:inline-flex rounded bg-amber-600/90 px-2 py-1 text-[9px] font-bold text-stone-950 hover:bg-amber-500"
              >
                {hud.vehicleSeat === 'driver' ? 'Seat [B]' : 'Drive [B]'}
              </button>
              <button
                type="button"
                onClick={onToggleVehicle}
                className="hidden sm:inline-flex rounded bg-rose-700/90 px-2 py-1 text-[9px] font-bold text-white hover:bg-rose-600"
              >
                Exit [F]
              </button>
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto flex flex-col items-center gap-1">
            {/* HP & Body Armor Bars */}
            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-stone-950/86 px-2.5 py-1 shadow-lg">
              <div className="flex items-center gap-1">
                <span className="text-[9px] font-black text-emerald-400">HP</span>
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-stone-800">
                  <div
                    className="h-full bg-emerald-400 transition-all"
                    style={{ width: `${Math.max(0, Math.min(100, hud.playerHealth))}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-[9px] font-black text-sky-400">ARM</span>
                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-stone-800">
                  <div
                    className="h-full bg-sky-400 transition-all"
                    style={{ width: `${Math.max(0, Math.min(100, hud.playerArmor))}%` }}
                  />
                </div>
              </div>
              <span className="font-mono text-[10px] font-bold text-amber-200">
                {hud.reloading ? 'RLD' : `${hud.ammo}/${hud.reserveAmmo}`}
              </span>
              <span className="text-[8px] font-bold uppercase text-stone-400">{scope.name}</span>
            </div>

            {/* Loadout Slots: Max 2 Primary + 1 Pistol + Knife + Frag */}
            <div className="flex items-center gap-1">
              {(
                [
                  {
                    slot: 'primary0' as const,
                    label: hud.weaponLoadout.primarySlots[0]
                      ? WEAPON_CATALOG[hud.weaponLoadout.primarySlots[0].id].shortName
                      : 'Empty',
                    key: '1',
                  },
                  {
                    slot: 'primary1' as const,
                    label: hud.weaponLoadout.primarySlots[1]
                      ? WEAPON_CATALOG[hud.weaponLoadout.primarySlots[1].id].shortName
                      : 'Empty',
                    key: '2',
                  },
                  {
                    slot: 'pistol' as const,
                    label: hud.weaponLoadout.pistolSlot
                      ? WEAPON_CATALOG[hud.weaponLoadout.pistolSlot.id].shortName
                      : 'Empty',
                    key: '3',
                  },
                  {
                    slot: 'knife' as const,
                    label: 'Knife',
                    key: '4',
                  },
                  {
                    slot: 'grenade' as const,
                    label: `Frag ${hud.weaponLoadout.grenades}`,
                    key: '5',
                  },
                ]
              ).map((item) => {
                const active = hud.weaponLoadout.activeSlot === item.slot;
                return (
                  <button
                    key={item.slot}
                    type="button"
                    onClick={() => onSelectWeaponSlot(item.slot)}
                    className={`rounded border px-2 py-0.5 text-[9px] font-bold backdrop-blur-sm ${
                      active
                        ? 'border-amber-400 bg-amber-500/30 text-white'
                        : 'border-white/15 bg-stone-950/65 text-stone-300 hover:bg-stone-800/80'
                    }`}
                  >
                    <span className="mr-1 text-stone-400">{item.key}</span>
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
