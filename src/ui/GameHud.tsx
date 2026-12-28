import {
  Camera,
  Car,
  Footprints,
  Pause,
  Radio,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CHARACTERS } from '../game/characters';
import type { HudSnapshot, SuperheroAbilityId } from '../game/types';
import { CircularMiniMap } from './MiniMap';

interface GameHudProps {
  hud: HudSnapshot;
  isTouchDevice: boolean;
  onCamera: () => void;
  onPause: () => void;
  onRecover: () => void;
  onToggleControlMode: () => void;
  onUseWeapon: (idx: number) => void;
  onTriggerAbility: (id: SuperheroAbilityId) => void;
  onToggleMute: () => void;
  onCycleRadio: () => void;
  onExpandMap: () => void;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function GameHud({
  hud,
  isTouchDevice,
  onCamera,
  onPause,
  onRecover,
  onToggleControlMode,
  onUseWeapon,
  onTriggerAbility,
  onToggleMute,
  onCycleRadio,
  onExpandMap,
}: GameHudProps) {
  const [visibleToast, setVisibleToast] = useState<string | null>(null);

  useEffect(() => {
    if (!hud.lastEventText || hud.lastEventId === 0) return;
    setVisibleToast(hud.lastEventText);
    const timer = window.setTimeout(() => setVisibleToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [hud.lastEventId, hud.lastEventText]);

  const isRace = hud.playMode === 'time_trial' || hud.playMode === 'checkpoint_race';
  const isSurvival = hud.playMode === 'survival';
  const isOnFoot = hud.controlMode === 'onfoot';
  const stormUrgent = isSurvival && (hud.stormTimeLeft <= 35 || hud.inStorm);
  const fuelLow = hud.fuel <= 22;
  const hullLow = hud.health <= 30;
  const hpLow = hud.playerHealth <= 30;
  const clampedBearing = Math.max(-72, Math.min(72, hud.targetBearingDeg));
  const bearingPct = 50 + (clampedBearing / 72) * 44;
  const cameraLabel =
    hud.cameraMode === 'chase' ? 'Close' : hud.cameraMode === 'far' ? 'Wide' : 'Cockpit';
  const radioLabel =
    hud.radioStation === 'off'
      ? 'Off'
      : hud.radioStation === 'synthwave'
      ? 'Synth'
      : 'Acoustic';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Subtle blinding sandstorm wind haze vignette */}
      {hud.stormIntensity > 0.05 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 transition-opacity duration-200"
          style={{
            opacity: Math.min(0.68, hud.stormIntensity * 0.72),
            background:
              'radial-gradient(circle at center, rgba(168,132,88,0.08) 25%, rgba(132,96,56,0.72) 100%)',
          }}
        />
      )}

      {/* Red damage vignette flash when hit by raiders */}
      {hud.damageFlash > 0.02 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10"
          style={{
            opacity: Math.min(0.75, hud.damageFlash),
            background:
              'radial-gradient(circle at center, rgba(185,28,28,0) 42%, rgba(185,28,28,0.68) 100%)',
          }}
        />
      )}

      {/* Cyan Energy Shield edge aura when Volt Mech shield is active */}
      {hud.energyShieldActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 border-4 border-cyan-400/50"
          style={{
            background:
              'radial-gradient(circle at center, rgba(34,211,238,0) 58%, rgba(34,211,238,0.22) 100%)',
          }}
        />
      )}

      {/* On-Foot Center Crosshair */}
      {isOnFoot && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
        >
          <div className={`relative ${hud.aiming ? 'h-4 w-4' : 'h-6 w-6'}`}>
            <span className="absolute left-1/2 top-0 h-1.5 w-px -translate-x-1/2 bg-[#f5efe6]/85" />
            <span className="absolute bottom-0 left-1/2 h-1.5 w-px -translate-x-1/2 bg-[#f5efe6]/85" />
            <span className="absolute left-0 top-1/2 h-px w-1.5 -translate-y-1/2 bg-[#f5efe6]/85" />
            <span className="absolute right-0 top-1/2 h-px w-1.5 -translate-y-1/2 bg-[#f5efe6]/85" />
            <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400" />
          </div>
        </div>
      )}

      {/* Top Row: Mission Objectives & Storm | Center Compass | Upper-Right Circular Mini-Map */}
      <div className="flex items-start justify-between gap-2">
        {/* Left: Mission Progress + Storm Timer + Utility Controls */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-stretch gap-1.5">
            <div
              className="border border-[#f5efe6]/15 px-2.5 py-1.5 sm:px-3 sm:py-2"
              style={{ backgroundColor: 'rgba(14, 11, 8, 0.76)' }}
            >
              <div className="flex items-baseline gap-2">
                <span className="text-[10px] font-medium tracking-[0.14em] text-[#c8b9a6] uppercase">
                  {isRace ? 'Gates' : 'Fuel'}
                </span>
                <span className="font-display text-base font-bold leading-none text-amber-400 tabular-nums sm:text-lg">
                  {isRace
                    ? `${hud.checkpointsHit}/${hud.totalCheckpoints}`
                    : `${hud.collected}/${hud.totalFuel}`}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-1">
                {Array.from({ length: isRace ? hud.totalCheckpoints : hud.totalFuel }).map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 w-3 transition-colors sm:w-3.5 ${
                      i < (isRace ? hud.checkpointsHit : hud.collected)
                        ? isRace
                          ? 'bg-cyan-400'
                          : 'bg-amber-400'
                        : 'bg-[#f5efe6]/15'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div
              className={`border px-2.5 py-1.5 text-right sm:px-3 sm:py-2 ${
                stormUrgent ? 'border-red-500/60' : 'border-[#f5efe6]/15'
              }`}
              style={{
                backgroundColor: stormUrgent
                  ? 'rgba(66, 20, 12, 0.82)'
                  : 'rgba(14, 11, 8, 0.76)',
              }}
            >
              <div className="text-[10px] font-medium tracking-[0.14em] text-[#c8b9a6] uppercase">
                {isSurvival ? (hud.inStorm ? 'In Storm' : 'Storm') : 'Time'}
              </div>
              <div
                className={`mt-0.5 font-display text-base font-bold leading-none tabular-nums sm:text-lg ${
                  stormUrgent ? 'text-red-400' : 'text-[#f5efe6]'
                }`}
              >
                {formatClock(isSurvival ? hud.stormTimeLeft : hud.elapsedTime)}
              </div>
            </div>
          </div>

          {/* Utility Buttons Row: Pause, Camera, Safe Recover, Mode Toggle, Radio, Mute */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={onPause}
              title="Pause game (Esc)"
              aria-label="Pause game"
              className="flex h-9 w-9 items-center justify-center border border-[#f5efe6]/18 text-[#f5efe6] transition-colors hover:border-amber-400 hover:text-amber-300 sm:h-10 sm:w-10"
              style={{ backgroundColor: 'rgba(14, 11, 8, 0.74)' }}
            >
              <Pause className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              onClick={onCamera}
              title={`Switch camera (${cameraLabel})`}
              aria-label="Switch camera"
              className="flex h-9 items-center gap-1 border border-[#f5efe6]/18 px-2 text-[11px] font-medium text-[#f5efe6] transition-colors hover:border-amber-400 hover:text-amber-300 sm:h-10 sm:px-2.5"
              style={{ backgroundColor: 'rgba(14, 11, 8, 0.74)' }}
            >
              <Camera className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">{cameraLabel}</span>
            </button>
            {!isOnFoot && (
              <button
                type="button"
                onClick={onRecover}
                title="Recover vehicle (R)"
                aria-label="Recover vehicle"
                className="flex h-9 items-center gap-1 border border-[#f5efe6]/18 px-2 text-[11px] font-medium text-[#f5efe6] transition-colors hover:border-amber-400 hover:text-amber-300 sm:h-10 sm:px-2.5"
                style={{ backgroundColor: 'rgba(14, 11, 8, 0.74)' }}
              >
                <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="hidden sm:inline">Recover</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleControlMode}
              title={isOnFoot ? 'Enter vehicle (F)' : 'Step out on foot (E)'}
              aria-label={isOnFoot ? 'Enter vehicle' : 'Step out on foot'}
              className={`flex h-9 items-center gap-1 border px-2 text-[11px] font-medium transition-colors sm:h-10 sm:px-2.5 ${
                isOnFoot
                  ? 'border-amber-400 text-amber-300'
                  : 'border-[#f5efe6]/18 text-[#f5efe6] hover:border-amber-400'
              }`}
              style={{ backgroundColor: 'rgba(14, 11, 8, 0.74)' }}
            >
              {isOnFoot ? (
                <Car className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              ) : (
                <Footprints className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              )}
              <span className="hidden sm:inline">{isOnFoot ? 'Drive' : 'Foot'}</span>
            </button>
            <button
              type="button"
              onClick={onCycleRadio}
              title={`Radio: ${radioLabel}`}
              aria-label="Cycle radio station"
              className={`flex h-9 items-center gap-1 border px-2 text-[11px] font-medium transition-colors sm:h-10 sm:px-2.5 ${
                hud.radioStation !== 'off'
                  ? 'border-amber-400/70 text-amber-300'
                  : 'border-[#f5efe6]/18 text-[#f5efe6] hover:border-amber-400'
              }`}
              style={{ backgroundColor: 'rgba(14, 11, 8, 0.74)' }}
            >
              <Radio className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">{radioLabel}</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? 'Unmute audio' : 'Mute audio'}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-9 w-9 items-center justify-center border border-[#f5efe6]/18 text-[#f5efe6] transition-colors hover:border-amber-400 hover:text-amber-300 sm:h-10 sm:w-10"
              style={{ backgroundColor: 'rgba(14, 11, 8, 0.74)' }}
            >
              {hud.muted ? (
                <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              )}
            </button>
          </div>

          {/* Active Outpost Mission Objective */}
          {hud.outpostMissionTotal > 0 && hud.outpostMissionTitle && (
            <div
              className="max-w-[235px] border-l-2 border-amber-400 px-2.5 py-1.5 text-left"
              style={{ backgroundColor: 'rgba(14, 11, 8, 0.78)' }}
            >
              <div className="text-[9px] font-semibold uppercase tracking-[0.14em] text-amber-400 tabular-nums">
                Mission {Math.min(hud.outpostMissionStep + 1, hud.outpostMissionTotal)}/{hud.outpostMissionTotal}
              </div>
              <div className="text-xs font-semibold leading-tight text-[#f5efe6]">
                {hud.outpostMissionTitle}
              </div>
              {hud.outpostMissionHint && (
                <div className="mt-0.5 text-[10px] leading-snug text-[#c8b9a6]">
                  {hud.outpostMissionHint}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Center: Next Objective Direction Compass */}
        {hud.targetDistance > 0 && (
          <div
            className="hidden min-w-[205px] flex-col items-center border border-[#f5efe6]/15 px-3 py-1.5 md:flex"
            style={{ backgroundColor: 'rgba(14, 11, 8, 0.72)' }}
          >
            <div className="relative h-2.5 w-full overflow-hidden border-b border-[#f5efe6]/15">
              <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-[#f5efe6]/25" />
              <div
                className="absolute top-0 h-2.5 w-2 -translate-x-1/2 bg-amber-400 transition-transform duration-75"
                style={{ left: `${bearingPct}%` }}
              />
            </div>
            <div className="mt-1 flex items-center gap-2 text-[11px] text-[#e8dfd2] tabular-nums">
              <span className="font-semibold text-amber-400">{hud.targetDistance}m</span>
              <span aria-hidden="true" className="text-[#f5efe6]/30">·</span>
              <span className="max-w-[130px] truncate text-[#c8b9a6]">{hud.targetLabel}</span>
            </div>
          </div>
        )}

        {/* Upper-Right: Functional Circular Mini-Map */}
        <CircularMiniMap mapData={hud.mapData} onExpand={onExpandMap} />
      </div>

      {/* Event Toast / Storm Warning */}
      <div className="flex flex-col items-center gap-1.5">
        {hud.inStorm && (
          <div
            className="border border-red-500/60 px-3.5 py-1 text-[11px] font-semibold tracking-[0.12em] text-red-200 uppercase"
            style={{ backgroundColor: 'rgba(72, 18, 10, 0.82)' }}
          >
            Sandstorm overtaking — Drive North
          </div>
        )}
        {visibleToast && !hud.inStorm && (
          <div
            className="max-w-md border border-amber-400/40 px-3.5 py-1 text-center text-[11px] font-semibold tracking-[0.06em] text-amber-200"
            style={{ backgroundColor: 'rgba(18, 13, 9, 0.84)' }}
          >
            {visibleToast}
          </div>
        )}
      </div>

      {/* Clear Center Viewport */}
      <div className="flex-1" />

      {/* Original Superhero (Volt Mech) Ability Bar */}
      {CHARACTERS[hud.selectedCharacter]?.isSuperhero && (
        <div className="pointer-events-auto mb-2 flex items-center justify-center gap-1.5">
          {CHARACTERS[hud.selectedCharacter].abilities?.map((ab) => {
            const cd = hud.abilityCooldowns[ab.id] ?? 0;
            const ready = cd <= 0.05;
            const active =
              (ab.id === 'energy_shield' && hud.energyShieldActive) ||
              (ab.id === 'super_speed' && hud.superSpeedActive);
            return (
              <button
                key={ab.id}
                type="button"
                disabled={!ready}
                onClick={() => onTriggerAbility(ab.id)}
                className={`flex min-h-[38px] items-center gap-1.5 border px-2.5 text-[10px] font-bold uppercase tracking-[0.08em] transition-colors ${
                  active
                    ? 'border-cyan-300 bg-cyan-500/35 text-cyan-100'
                    : ready
                    ? 'border-cyan-400/75 bg-[#0a1820]/85 text-cyan-200 hover:bg-cyan-500/25'
                    : 'border-[#f5efe6]/18 bg-[#14100c]/80 text-[#9c9286]'
                }`}
              >
                {ab.id === 'energy_shield' ? (
                  <Shield className="h-3.5 w-3.5" />
                ) : (
                  <Zap className="h-3.5 w-3.5" />
                )}
                <span>{ab.shortLabel}</span>
                {!ready && <span className="tabular-nums">{Math.ceil(cd)}s</span>}
              </button>
            );
          })}
        </div>
      )}

      {/* Bottom Telemetry Strip */}
      <div
        className={`flex items-end justify-between gap-2 ${
          isTouchDevice ? 'mb-28 px-1 sm:mb-24' : 'mb-0'
        }`}
      >
        {/* Left Telemetry: Vehicle bars when driving, Player Health when on-foot */}
        <div
          className="flex min-w-[162px] flex-col gap-1.5 border border-[#f5efe6]/15 px-2.5 py-2 sm:min-w-[214px] sm:px-3"
          style={{ backgroundColor: 'rgba(14, 11, 8, 0.78)' }}
        >
          {isOnFoot ? (
            <>
              <MeterRow
                label="HP"
                value={hud.playerHealth}
                barClass={hpLow ? 'bg-red-500' : 'bg-emerald-400'}
                alert={hpLow}
              />
              <MeterRow
                label="Hull"
                value={hud.health}
                barClass={hullLow ? 'bg-red-500' : 'bg-[#e6dacb]'}
                alert={hullLow}
              />
            </>
          ) : (
            <>
              <MeterRow
                label="Fuel"
                value={hud.fuel}
                barClass={fuelLow ? 'bg-red-500' : 'bg-amber-400'}
                alert={fuelLow}
              />
              <MeterRow
                label="Hull"
                value={hud.health}
                barClass={hullLow ? 'bg-red-500' : 'bg-[#e6dacb]'}
                alert={hullLow}
              />
              <MeterRow
                label="Boost"
                value={hud.boost}
                barClass={hud.boosting ? 'bg-orange-400' : 'bg-sky-400'}
                alert={false}
              />
            </>
          )}
        </div>

        {/* Center Fictional Tools / Desktop Hints */}
        <div className="pointer-events-auto hidden flex-col items-center gap-1 lg:flex">
          <div className="flex items-center gap-1">
            {hud.weapons.map((w, idx) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onUseWeapon(idx)}
                title={w.description}
                className={`flex items-center gap-1.5 border px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] transition-colors ${
                  hud.activeWeaponIndex === idx
                    ? 'border-amber-400 text-amber-300'
                    : 'border-[#f5efe6]/18 text-[#d4c6b4] hover:border-[#f5efe6]/45'
                }`}
                style={{ backgroundColor: 'rgba(14, 11, 8, 0.76)' }}
              >
                {w.id === 'wrench' && <Wrench className="h-3 w-3" />}
                <span>{w.shortName}</span>
                <span className="tabular-nums text-[#a99b88]">{w.charges}</span>
              </button>
            ))}
          </div>
          {!isTouchDevice && (
            <div className="text-[10px] tracking-[0.05em] text-[#d6c9b8]/80">
              {isOnFoot
                ? 'WASD Move · Shift Sprint · Space Jump · C Crouch · Click Fire · R Reload · E Interact · F Vehicle'
                : 'WASD Drive · Shift Boost · C Camera · E Exit · R Recover · M Map'}
            </div>
          )}
        </div>

        {/* Right Telemetry: Ammo when on-foot, Speedometer & Gear when driving */}
        {isOnFoot ? (
          <div
            className="flex items-end gap-2 border border-[#f5efe6]/15 px-3 py-2 text-right sm:px-3.5"
            style={{ backgroundColor: 'rgba(14, 11, 8, 0.78)' }}
          >
            <div>
              <div className="font-display text-2xl font-bold leading-none text-[#f5efe6] tabular-nums sm:text-3xl">
                {hud.reloading ? '...' : hud.ammo}
                <span className="text-base text-[#a99b88]">/{hud.reserveAmmo}</span>
              </div>
              <div className="mt-0.5 text-[9px] tracking-[0.14em] text-[#c8b9a6] uppercase sm:text-[10px]">
                {hud.reloading ? 'Reloading' : hud.crouching ? 'Crouch' : 'On Foot'}
              </div>
            </div>
          </div>
        ) : (
          <div
            className="flex items-end gap-2 border border-[#f5efe6]/15 px-3 py-1.5 text-right sm:gap-2.5 sm:px-3.5 sm:py-2"
            style={{ backgroundColor: 'rgba(14, 11, 8, 0.78)' }}
          >
            <div className="flex flex-col items-center pb-0.5">
              <span className="text-[9px] tracking-[0.12em] text-[#a99b88] uppercase">Gear</span>
              <span className="font-display text-base font-bold leading-none text-amber-400 tabular-nums sm:text-lg">
                {hud.gear}
              </span>
            </div>
            <div className="h-6 w-px bg-[#f5efe6]/15 sm:h-7" />
            <div>
              <div className="font-display text-2xl font-bold leading-none tracking-tight text-[#f5efe6] tabular-nums sm:text-4xl">
                {hud.speedKmh}
              </div>
              <div className="mt-0.5 text-[9px] tracking-[0.15em] text-[#c8b9a6] uppercase sm:text-[10px]">
                km/h · {hud.isOnRoad ? 'Road' : 'Sand'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MeterRow({
  label,
  value,
  barClass,
  alert,
}: {
  label: string;
  value: number;
  barClass: string;
  alert: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`w-9 text-[10px] font-medium tracking-[0.08em] uppercase sm:w-10 sm:text-[11px] ${
          alert ? 'text-red-400' : 'text-[#c8b9a6]'
        }`}
      >
        {label}
      </span>
      <div className="h-1.5 flex-1 bg-[#f5efe6]/15">
        <div
          className={`h-full transition-all duration-75 ${barClass}`}
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      </div>
      <span className="w-7 text-right text-[10px] font-semibold text-[#f5efe6] tabular-nums sm:w-8 sm:text-[11px]">
        {value}
      </span>
    </div>
  );
}
