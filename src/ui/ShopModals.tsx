import { useState } from 'react';
import {
  buildChallengeList,
  OUTFIT_LIST,
  SCOPE_CATALOG,
  WEATHER_OPTIONS,
  WEAPON_CATALOG,
  WEAPON_STORE_LIST,
} from '../game/catalog';
import { MISSION_CATALOG } from '../game/missions';
import type {
  ControlSettings,
  GraphicsQuality,
  MissionRecordStats,
  MissionTypeId,
  NpcDialogueState,
  OutfitId,
  PlayerLoadoutState,
  PlaystylePresetId,
  ProgressionState,
  ScopeId,
  TaxiPromptState,
  WeaponId,
  WeatherId,
  WorldChaosId,
} from '../game/types';

// Consolidated modals for FRONTLINE HORIZON:
//  - WeaponStoreModal (strictly max 2 primary guns + 1 pistol + scopes/armor/grenade/knife/medkit/ammo)
//  - ChallengesModal (claim Cash $ & Gold G rewards)
//  - TaxiFareModal (Pay fare, Run without paying, Beat driver / Hijack)
//  - SettingsModal (Audio, Graphics, Weather, Controls, FOV, Crosshair, Auto-aim)

export interface WeaponStoreModalProps {
  open: boolean;
  cash: number;
  gold: number;
  loadout: PlayerLoadoutState;
  onBuyWeapon: (weaponId: WeaponId, payWithGold?: boolean) => void;
  onBuyScope: (scopeId: ScopeId) => void;
  onAttachScope: (scopeId: ScopeId) => void;
  onBuySupply: (kind: 'armor' | 'medkit' | 'ammo') => void;
  onClose: () => void;
}

export function WeaponStoreModal({
  open,
  cash,
  gold,
  loadout,
  onBuyWeapon,
  onBuyScope,
  onAttachScope,
  onBuySupply,
  onClose,
}: WeaponStoreModalProps) {
  if (!open) return null;

  const isEquipped = (id: WeaponId) =>
    loadout.primarySlots[0]?.id === id ||
    loadout.primarySlots[1]?.id === id ||
    loadout.pistolSlot?.id === id ||
    (id === 'knife' && loadout.hasKnife);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-stone-600/70 bg-stone-950/95 text-stone-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-4 py-2.5">
          <div>
            <h2 className="text-sm font-black tracking-wider uppercase text-amber-300">
              Weapon Store & Armory
            </h2>
            <p className="text-[11px] text-stone-400">
              Max 2 Primary Rifles/SMG/Shotgun/Sniper + 1 Pistol + Knife, Frags & Armor
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded bg-emerald-950/80 px-2 py-0.5 text-xs font-bold text-emerald-300">
              ${cash.toLocaleString()}
            </span>
            <span className="rounded bg-amber-950/80 px-2 py-0.5 text-xs font-bold text-amber-300">
              {gold}G
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-stone-600 bg-stone-800 px-3 py-1 text-xs font-bold text-stone-200 hover:bg-stone-700"
            >
              Close
            </button>
          </div>
        </div>

        <div className="grid flex-1 gap-3 overflow-y-auto p-3 md:grid-cols-3">
          {/* Weapons */}
          <div className="space-y-2 md:col-span-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-stone-400">
              <span>Firearms & Tactical Gear</span>
              <span className="text-stone-300">
                Primary: {loadout.primarySlots[0]?.id ? WEAPON_CATALOG[loadout.primarySlots[0].id].shortName : 'Empty'} /{' '}
                {loadout.primarySlots[1]?.id ? WEAPON_CATALOG[loadout.primarySlots[1].id].shortName : 'Empty'} · Pistol:{' '}
                {loadout.pistolSlot?.id ? WEAPON_CATALOG[loadout.pistolSlot.id].shortName : 'Empty'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {WEAPON_STORE_LIST.map((w) => {
                const owned = isEquipped(w.id);
                const canCash = cash >= w.cashPrice;
                const canGold = Boolean(w.goldPrice && gold >= w.goldPrice);
                return (
                  <div
                    key={w.id}
                    className={`flex flex-col justify-between rounded-lg border p-2 ${
                      owned
                        ? 'border-emerald-500/60 bg-emerald-950/25'
                        : 'border-stone-700/80 bg-stone-900/80'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white">{w.name}</span>
                        <span className="text-[9px] uppercase text-stone-400">{w.slot}</span>
                      </div>
                      <div className="mt-1 text-[10px] text-stone-400">
                        DMG {w.damage}{w.pellets ? `x${w.pellets}` : ''} · MAG {w.magSize} · {w.range}m
                      </div>
                    </div>
                    <div className="mt-2 flex gap-1">
                      <button
                        type="button"
                        disabled={!canCash && w.id !== 'grenade'}
                        onClick={() => onBuyWeapon(w.id, false)}
                        className="flex-1 rounded bg-emerald-700/90 px-1.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-600 disabled:bg-stone-800 disabled:text-stone-500"
                      >
                        {owned && w.slot !== 'grenade' ? 'Equipped' : `$${w.cashPrice}`}
                      </button>
                      {w.goldPrice && (
                        <button
                          type="button"
                          disabled={!canGold}
                          onClick={() => onBuyWeapon(w.id, true)}
                          className="rounded bg-amber-600/90 px-1.5 py-1 text-[10px] font-bold text-white hover:bg-amber-500 disabled:bg-stone-800 disabled:text-stone-500"
                        >
                          {w.goldPrice}G
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Scopes & Supplies */}
          <div className="space-y-3">
            <div>
              <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Optic Scopes
              </h3>
              <div className="space-y-1.5">
                {(['iron', 'red_dot', 'acog_4x', 'sniper_8x'] as ScopeId[]).map((sid) => {
                  const s = SCOPE_CATALOG[sid];
                  const owned = loadout.ownedScopes.includes(sid);
                  return (
                    <div
                      key={sid}
                      className="flex items-center justify-between rounded-lg border border-stone-700/80 bg-stone-900/80 px-2.5 py-1.5"
                    >
                      <div>
                        <div className="text-xs font-bold text-stone-100">{s.name}</div>
                        <div className="text-[10px] text-stone-400">Zoom FOV {s.zoomFov}°</div>
                      </div>
                      {owned ? (
                        <button
                          type="button"
                          onClick={() => onAttachScope(sid)}
                          className="rounded bg-sky-700/90 px-2 py-1 text-[10px] font-bold text-white hover:bg-sky-600"
                        >
                          Attach
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={cash < s.cashPrice}
                          onClick={() => onBuyScope(sid)}
                          className="rounded bg-emerald-700/90 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600 disabled:bg-stone-800 disabled:text-stone-500"
                        >
                          ${s.cashPrice}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Combat Supplies
              </h3>
              <div className="space-y-1.5">
                <button
                  type="button"
                  disabled={cash < 300}
                  onClick={() => onBuySupply('armor')}
                  className="flex w-full items-center justify-between rounded-lg border border-sky-700/50 bg-sky-950/40 px-2.5 py-2 text-xs font-bold text-sky-200 hover:bg-sky-900/50 disabled:opacity-40"
                >
                  <span>Body Armor Vest ({loadout.armor}%)</span>
                  <span className="text-emerald-300">$300</span>
                </button>
                <button
                  type="button"
                  disabled={cash < 200}
                  onClick={() => onBuySupply('medkit')}
                  className="flex w-full items-center justify-between rounded-lg border border-emerald-700/50 bg-emerald-950/40 px-2.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-40"
                >
                  <span>Field Medkit ({loadout.medkits})</span>
                  <span className="text-emerald-300">$200</span>
                </button>
                <button
                  type="button"
                  disabled={cash < 150}
                  onClick={() => onBuySupply('ammo')}
                  className="flex w-full items-center justify-between rounded-lg border border-amber-700/50 bg-amber-950/40 px-2.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/50 disabled:opacity-40"
                >
                  <span>Refill All Ammo</span>
                  <span className="text-emerald-300">$150</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface ChallengesModalProps {
  open: boolean;
  progression: ProgressionState;
  onClaim: (challengeId: string) => void;
  onClose: () => void;
}

export function ChallengesModal({ open, progression, onClaim, onClose }: ChallengesModalProps) {
  if (!open) return null;
  const list = buildChallengeList(progression.challenges);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-xl border border-stone-600/70 bg-stone-950/95 p-4 text-stone-100 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
              Field Challenges
            </h2>
            <p className="text-[11px] text-stone-400">
              Complete tasks to earn Cash ($) and Gold (G)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-stone-600 bg-stone-800 px-3 py-1 text-xs font-bold text-stone-200 hover:bg-stone-700"
          >
            Close
          </button>
        </div>

        <div className="max-h-[65vh] space-y-2 overflow-y-auto pr-1">
          {list.map((c) => {
            const complete = c.progress >= c.target;
            const pct = Math.min(100, Math.round((c.progress / c.target) * 100));
            return (
              <div
                key={c.id}
                className="rounded-lg border border-stone-700/80 bg-stone-900/80 p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">{c.title}</div>
                    <div className="text-[10px] text-stone-400">{c.desc}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-emerald-300">${c.rewardCash}</span>
                    <span className="text-[10px] font-bold text-amber-300">{c.rewardGold}G</span>
                  </div>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-800">
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-semibold text-stone-300">
                    {c.progress}/{c.target}
                  </span>
                  <button
                    type="button"
                    disabled={!complete || c.claimed}
                    onClick={() => onClaim(c.id)}
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      c.claimed
                        ? 'bg-stone-800 text-stone-500'
                        : complete
                        ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                        : 'bg-stone-800 text-stone-400'
                    }`}
                  >
                    {c.claimed ? 'Claimed' : complete ? 'Claim' : 'In Progress'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface TaxiFareModalProps {
  prompt: TaxiPromptState;
  cash: number;
  onAction: (action: 'pay' | 'run' | 'hijack') => void;
}

export function TaxiFareModal({ prompt, cash, onAction }: TaxiFareModalProps) {
  if (!prompt.active) return null;
  return (
    <div className="pointer-events-auto fixed bottom-24 left-1/2 z-40 w-[300px] -translate-x-1/2 rounded-xl border border-yellow-500/70 bg-stone-950/92 p-3 text-center text-stone-100 shadow-2xl backdrop-blur-sm">
      <div className="text-[10px] font-bold uppercase tracking-widest text-yellow-400">
        City Taxi · {prompt.driverName}
      </div>
      <div className="mt-0.5 text-sm font-black text-white">
        Fare: ${prompt.fareCash}
      </div>
      <div className="mt-0.5 text-[10px] text-stone-400">
        Destination: {prompt.destination}
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          disabled={cash < prompt.fareCash}
          onClick={() => onAction('pay')}
          className="rounded-md bg-emerald-600 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-500 disabled:bg-stone-800 disabled:text-stone-500"
        >
          Pay ${prompt.fareCash}
        </button>
        <button
          type="button"
          onClick={() => onAction('run')}
          className="rounded-md bg-amber-600 py-1.5 text-[10px] font-bold text-white hover:bg-amber-500"
        >
          Run Away
        </button>
        <button
          type="button"
          onClick={() => onAction('hijack')}
          className="rounded-md bg-rose-700 py-1.5 text-[10px] font-bold text-white hover:bg-rose-600"
        >
          Beat & Hijack
        </button>
      </div>
    </div>
  );
}

export interface SettingsModalProps {
  open: boolean;
  quality: GraphicsQuality;
  weather: WeatherId;
  settings: ControlSettings;
  onQuality: (q: GraphicsQuality) => void;
  onWeather: (w: WeatherId) => void;
  onUpdateSettings: (partial: Partial<ControlSettings>) => void;
  onStartLayoutEdit?: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  quality,
  weather,
  settings,
  onQuality,
  onWeather,
  onUpdateSettings,
  onStartLayoutEdit,
  onClose,
}: SettingsModalProps) {
  if (!open) return null;

  const sliderRow = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    key: keyof ControlSettings,
    suffix = ''
  ) => (
    <label className="block space-y-0.5">
      <div className="flex justify-between text-[11px] text-stone-300">
        <span>{label}</span>
        <span className="font-mono text-amber-300">
          {suffix === '%'
            ? `${Math.round(value * 100)}%`
            : suffix === '°'
            ? `${Math.round(value)}°`
            : suffix === 'px'
            ? `${Math.round(value)}px`
            : `${value.toFixed(2)}x`}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onUpdateSettings({ [key]: parseFloat(e.target.value) })}
        className="h-1.5 w-full accent-amber-400"
      />
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-stone-600/70 bg-stone-950/95 text-stone-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-4 py-2.5">
          <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
            Settings & Customization
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-stone-600 bg-stone-800 px-3 py-1 text-xs font-bold text-stone-200 hover:bg-stone-700"
          >
            Done
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-4 sm:grid-cols-2">
          {/* Audio & Graphics */}
          <div className="space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              Audio
            </h3>
            {sliderRow('Master Volume', settings.masterVolume, 0, 1, 0.05, 'masterVolume', '%')}
            {sliderRow('SFX & Gunshots', settings.sfxVolume, 0, 1, 0.05, 'sfxVolume', '%')}
            {sliderRow('Engine & Aircraft', settings.engineVolume, 0, 1, 0.05, 'engineVolume', '%')}
            {sliderRow('Wasteland Radio', settings.radioVolume, 0, 1, 0.05, 'radioVolume', '%')}

            <h3 className="pt-2 text-[11px] font-bold uppercase tracking-wider text-stone-400">
              Graphics & Weather
            </h3>
            <div className="grid grid-cols-3 gap-1.5">
              {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onQuality(q)}
                  className={`rounded-md py-1.5 text-[11px] font-bold uppercase ${
                    quality === q
                      ? 'bg-amber-500 text-stone-950'
                      : 'border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {WEATHER_OPTIONS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onWeather(w.id)}
                  className={`rounded-md py-1.5 text-[10px] font-bold ${
                    weather === w.id
                      ? 'bg-sky-500 text-stone-950'
                      : 'border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>

            <h3 className="pt-2 text-[11px] font-bold uppercase tracking-wider text-stone-400">
              Gameplay Feel & AI Chaos
            </h3>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['arcade', 'Arcade'],
                  ['tactical', 'Tactical'],
                  ['survival', 'Survival'],
                  ['sandbox', 'Sandbox'],
                ] as Array<[PlaystylePresetId, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateSettings({ playstylePreset: id })}
                  className={`rounded py-1.5 text-[9.5px] font-bold ${
                    settings.playstylePreset === id
                      ? 'bg-amber-500 text-stone-950'
                      : 'border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['calm', 'Calm'],
                  ['standard', 'Standard'],
                  ['chaos', 'Chaos'],
                ] as Array<[WorldChaosId, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateSettings({ worldChaos: id })}
                  className={`rounded py-1.5 text-[9.5px] font-bold ${
                    settings.worldChaos === id
                      ? 'bg-rose-500 text-stone-950'
                      : 'border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  AI: {label}
                </button>
              ))}
            </div>
          </div>

          {/* Controls & Visuals */}
          <div className="space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              Touch Controls & Camera
            </h3>
            {onStartLayoutEdit && (
              <button
                type="button"
                onClick={onStartLayoutEdit}
                className="w-full rounded-lg border border-amber-400/70 bg-amber-500/20 py-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300 hover:bg-amber-500/30"
              >
                Edit Button Positions (Drag on Screen)
              </button>
            )}
            {sliderRow('Look / Steer Sensitivity', settings.touchSensitivity, 0.6, 1.6, 0.05, 'touchSensitivity')}
            {sliderRow('Joystick Scale', settings.joystickScale, 0.8, 1.4, 0.05, 'joystickScale')}
            {sliderRow('Joystick X Offset', settings.joyOffsetX, -120, 120, 4, 'joyOffsetX', 'px')}
            {sliderRow('Joystick Y Offset', settings.joyOffsetY, -120, 120, 4, 'joyOffsetY', 'px')}
            {sliderRow('Button Scale', settings.buttonScale, 0.8, 1.3, 0.05, 'buttonScale')}
            {sliderRow('Button X Offset', settings.buttonOffsetX, -120, 120, 4, 'buttonOffsetX', 'px')}
            {sliderRow('Button Y Offset', settings.buttonOffsetY, -120, 120, 4, 'buttonOffsetY', 'px')}
            {sliderRow('Icon Opacity', settings.buttonOpacity, 0.25, 1, 0.05, 'buttonOpacity', '%')}
            {sliderRow('Camera FOV', settings.cameraFov, 58, 88, 1, 'cameraFov', '°')}

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-stone-300">Crosshair Color</span>
              <div className="flex gap-1.5">
                {['#f8fafc', '#22c55e', '#f59e0b', '#38bdf8', '#ef4444'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Crosshair ${c}`}
                    onClick={() => onUpdateSettings({ crosshairColor: c })}
                    className={`h-5 w-5 rounded-full border-2 ${
                      settings.crosshairColor === c ? 'border-white scale-110' : 'border-stone-600'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between text-[11px] text-stone-300">
              <span>Auto-Aim Scope Assist</span>
              <input
                type="checkbox"
                checked={settings.autoAimScope}
                onChange={(e) => onUpdateSettings({ autoAimScope: e.target.checked })}
                className="h-4 w-4 accent-amber-400"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface NpcDialogueModalProps {
  dialogue: NpcDialogueState;
  onAction: (action: 'info' | 'recruit' | 'follow' | 'guard' | 'dismiss' | 'heal' | 'close') => void;
}

export function NpcDialogueModal({ dialogue, onAction }: NpcDialogueModalProps) {
  if (!dialogue.active) return null;
  const hpPct = Math.max(0, Math.min(100, Math.round((dialogue.hp / dialogue.maxHp) * 100)));

  return (
    <div className="pointer-events-auto fixed bottom-24 left-1/2 z-40 w-[340px] max-w-[92vw] -translate-x-1/2 rounded-xl border border-sky-400/60 bg-stone-950/95 p-3.5 text-stone-100 shadow-2xl">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-white">{dialogue.name}</span>
            <span className="rounded bg-stone-800 px-1.5 py-0.5 text-[9px] font-bold uppercase text-sky-300">
              {dialogue.role}
            </span>
            {dialogue.recruited && (
              <span className="rounded bg-emerald-900/90 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                Squad · {dialogue.order}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-stone-800">
              <div
                className={`h-full ${hpPct < 40 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <span className="font-mono text-[9px] font-bold text-stone-400">
              {dialogue.hp}/{dialogue.maxHp} HP
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onAction('close')}
          className="rounded bg-stone-800 px-2 py-0.5 text-[10px] font-bold text-stone-300 hover:bg-stone-700"
        >
          ✕
        </button>
      </div>

      <p className="mt-2.5 rounded-lg border border-stone-800 bg-stone-900/90 px-2.5 py-2 text-xs leading-relaxed text-stone-100">
        “{dialogue.line}”
      </p>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onAction('info')}
          className="rounded-md bg-sky-700/90 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-sky-600"
        >
          Ask Info
        </button>

        {!dialogue.recruited ? (
          <button
            type="button"
            onClick={() => onAction('recruit')}
            className="flex-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-[10px] font-black text-white hover:bg-emerald-500"
          >
            Join My Squad to Fight!
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onAction(dialogue.order === 'follow' ? 'guard' : 'follow')}
              className="rounded-md bg-amber-600/90 px-2.5 py-1.5 text-[10px] font-bold text-stone-950 hover:bg-amber-500"
            >
              {dialogue.order === 'follow' ? 'Guard Here' : 'Follow Me'}
            </button>
            <button
              type="button"
              onClick={() => onAction('dismiss')}
              className="rounded-md bg-rose-800/90 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-rose-700"
            >
              Dismiss
            </button>
          </>
        )}

        {dialogue.needsHeal && (
          <button
            type="button"
            onClick={() => onAction('heal')}
            className="rounded-md bg-emerald-700/90 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-600"
          >
            Heal (+55 HP)
          </button>
        )}
      </div>
    </div>
  );
}

export interface WardrobeModalProps {
  open: boolean;
  selectedOutfit: OutfitId;
  ownedOutfits: OutfitId[];
  cash: number;
  gold: number;
  onSelectOutfit: (outfit: OutfitId, payWithGold?: boolean) => void;
  onClose: () => void;
}

export function WardrobeModal({
  open,
  selectedOutfit,
  ownedOutfits,
  cash,
  gold,
  onSelectOutfit,
  onClose,
}: WardrobeModalProps) {
  if (!open) return null;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-stone-600/70 bg-stone-950/95 p-4 text-stone-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-emerald-300">
              Field Wardrobe & Clothes
            </h2>
            <p className="text-[11px] text-stone-400">
              Wear outfits with jackets, vests, packs & helmets anytime
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-emerald-950/90 px-2 py-0.5 text-xs font-bold text-emerald-300">
              ${cash.toLocaleString()}
            </span>
            <span className="rounded bg-amber-950/90 px-2 py-0.5 text-xs font-bold text-amber-300">
              {gold}G
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-stone-600 bg-stone-800 px-3 py-1 text-xs font-bold text-stone-200 hover:bg-stone-700"
            >
              Close
            </button>
          </div>
        </div>

        <div className="grid max-h-[65vh] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
          {OUTFIT_LIST.map((outfit) => {
            const isFree = outfit.cashPrice <= 0 && outfit.goldPrice <= 0;
            const owned = isFree || ownedOutfits.includes(outfit.id);
            const active = selectedOutfit === outfit.id;
            return (
              <div
                key={outfit.id}
                className={`flex flex-col justify-between rounded-lg border p-2.5 ${
                  active
                    ? 'border-emerald-400/80 bg-emerald-950/35'
                    : 'border-stone-700/80 bg-stone-900/90'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="h-9 w-9 shrink-0 rounded-md border border-white/25"
                    style={{
                      background: `linear-gradient(135deg, ${outfit.swatchHex} 55%, ${outfit.accentHex} 100%)`,
                    }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-black text-white">{outfit.name}</div>
                    <div className="text-[10px] leading-tight text-stone-400">{outfit.desc}</div>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center gap-1.5">
                  {owned ? (
                    <button
                      type="button"
                      onClick={() => onSelectOutfit(outfit.id, false)}
                      className={`flex-1 rounded py-1 text-[10px] font-bold uppercase ${
                        active
                          ? 'bg-emerald-500 text-stone-950'
                          : 'bg-stone-700 text-white hover:bg-stone-600'
                      }`}
                    >
                      {active ? 'Wearing' : 'Wear Outfit'}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={cash < outfit.cashPrice}
                        onClick={() => onSelectOutfit(outfit.id, false)}
                        className="flex-1 rounded bg-emerald-700 py-1 text-[10px] font-bold text-white hover:bg-emerald-600 disabled:bg-stone-800 disabled:text-stone-500"
                      >
                        Buy ${outfit.cashPrice.toLocaleString()}
                      </button>
                      <button
                        type="button"
                        disabled={gold < outfit.goldPrice}
                        onClick={() => onSelectOutfit(outfit.id, true)}
                        className="rounded bg-amber-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-amber-500 disabled:bg-stone-800 disabled:text-stone-500"
                      >
                        {outfit.goldPrice}G
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface MissionsModalProps {
  open: boolean;
  activeId: MissionTypeId | null;
  completedCount: number;
  missionStats: Partial<Record<MissionTypeId, MissionRecordStats>>;
  onStartMission: (id: MissionTypeId) => void;
  onCancelMission: () => void;
  onClose: () => void;
}

export function MissionsModal({
  open,
  activeId,
  completedCount,
  missionStats,
  onStartMission,
  onCancelMission,
  onClose,
}: MissionsModalProps) {
  const [tab, setTab] = useState<'contracts' | 'stats'>('contracts');
  if (!open) return null;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-yellow-500/50 bg-stone-950/95 p-4 text-stone-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-yellow-300">
              Open-World Missions
            </h2>
            <p className="text-[11px] text-stone-400">
              Completed: {completedCount} · 6 Contracts with replay personal bests
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('contracts')}
              className={`rounded px-2.5 py-1 text-[10px] font-bold uppercase ${
                tab === 'contracts' ? 'bg-yellow-500 text-stone-950' : 'bg-stone-800 text-stone-300'
              }`}
            >
              Contracts
            </button>
            <button
              type="button"
              onClick={() => setTab('stats')}
              className={`rounded px-2.5 py-1 text-[10px] font-bold uppercase ${
                tab === 'stats' ? 'bg-yellow-500 text-stone-950' : 'bg-stone-800 text-stone-300'
              }`}
            >
              Personal Bests
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-stone-600 bg-stone-800 px-3 py-1 text-xs font-bold text-stone-200 hover:bg-stone-700"
            >
              Close
            </button>
          </div>
        </div>

        {tab === 'contracts' ? (
          <div className="grid max-h-[65vh] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
            {MISSION_CATALOG.map((m) => {
              const isActive = activeId === m.id;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col justify-between rounded-lg border p-3 ${
                    isActive
                      ? 'border-yellow-400 bg-yellow-950/30'
                      : 'border-stone-700/80 bg-stone-900/90'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white">{m.title}</span>
                      <span className="font-mono text-[9px] font-bold text-stone-400">
                        {m.timeLimitSec}s
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-stone-300">{m.desc}</p>
                    <div className="mt-2 flex items-center gap-2 text-[10px] font-bold">
                      <span className="text-emerald-300">+${m.rewardCash}</span>
                      <span className="text-amber-300">+{m.rewardGold}G</span>
                    </div>
                  </div>
                  <div className="mt-2.5 flex gap-1.5">
                    {isActive ? (
                      <button
                        type="button"
                        onClick={() => onCancelMission()}
                        className="flex-1 rounded bg-rose-700/90 py-1.5 text-[10px] font-black uppercase text-white hover:bg-rose-600"
                      >
                        Cancel Active
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onStartMission(m.id);
                          onClose();
                        }}
                        className="flex-1 rounded bg-yellow-500 py-1.5 text-[10px] font-black uppercase text-stone-950 hover:bg-yellow-400"
                      >
                        Start Contract
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="max-h-[65vh] space-y-1.5 overflow-y-auto">
            {MISSION_CATALOG.map((m) => {
              const st = missionStats[m.id];
              const best = st?.bestTimeSec != null ? `${st.bestTimeSec.toFixed(1)}s` : '—';
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-lg border border-stone-700/80 bg-stone-900/90 px-3 py-2"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{m.title}</div>
                    <div className="text-[10px] text-stone-400">
                      Reward: ${m.rewardCash} + {m.rewardGold}G
                    </div>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-[11px]">
                    <div className="text-right">
                      <div className="text-[9px] uppercase text-stone-400">Wins</div>
                      <div className="font-black text-emerald-300">{st?.completions ?? 0}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[9px] uppercase text-stone-400">Best Time</div>
                      <div className="font-black text-amber-300">{best}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

