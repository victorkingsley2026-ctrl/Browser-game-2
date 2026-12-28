import { Compass, User, Wrench } from 'lucide-react';
import type {
  ControlSettings,
  GraphicsQuality,
  HudSnapshot,
  RadioStationId,
} from '../game/types';

interface OverlayScreensProps {
  hud: HudSnapshot;
  onStart: () => void;
  onOpenMaps: () => void;
  onOpenCharacters: () => void;
  onOpenGarage: () => void;
  onResume: () => void;
  onRestart: () => void;
  onSetQuality: (q: GraphicsQuality) => void;
  onSetRadio: (station: RadioStationId) => void;
  onUpdateControlSettings: (next: ControlSettings) => void;
}

function formatRunTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function QualitySelector({
  value,
  onChange,
}: {
  value: GraphicsQuality;
  onChange: (q: GraphicsQuality) => void;
}) {
  const options: Array<{ id: GraphicsQuality; label: string }> = [
    { id: 'low', label: 'Low' },
    { id: 'medium', label: 'Medium' },
    { id: 'high', label: 'High' },
  ];

  return (
    <div
      className="flex items-center justify-center gap-1 border border-[#f5efe6]/18 p-1"
      style={{ backgroundColor: 'rgba(12, 10, 8, 0.76)' }}
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`min-h-[34px] shrink-0 whitespace-nowrap px-3.5 text-xs font-semibold tracking-[0.08em] uppercase transition-colors ${
            value === opt.id
              ? 'bg-amber-500 text-[#120d08]'
              : 'text-[#d4c6b4] hover:text-[#f5efe6]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function OverlayScreens({
  hud,
  onStart,
  onOpenMaps,
  onOpenCharacters,
  onOpenGarage,
  onResume,
  onRestart,
  onSetQuality,
  onSetRadio,
  onUpdateControlSettings,
}: OverlayScreensProps) {
  if (hud.phase === 'countdown') {
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
        <div
          className="border border-amber-400/50 px-10 py-6 text-center"
          style={{ backgroundColor: 'rgba(12, 10, 8, 0.72)' }}
        >
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-400">
            {hud.selectedMapName}
          </div>
          <div className="font-display mt-1 text-7xl font-bold leading-none text-[#f8f1e7] tabular-nums">
            {hud.countdownValue > 0 ? hud.countdownValue : 'GO'}
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'title') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col justify-between bg-gradient-to-t from-[#0d0906]/82 via-transparent to-[#0d0906]/24 p-5 sm:p-10">
        <div className="flex items-center justify-between text-xs text-[#f5efe6]/90">
          <span className="font-medium tracking-[0.18em] uppercase">
            {hud.selectedMapName}
          </span>
          <span className="hidden sm:inline text-[#e6d8c5]/90">
            5 Worlds · 4 Characters · Real 3D Outpost &amp; Vehicles
          </span>
        </div>

        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-4xl font-bold leading-[0.95] tracking-tight text-[#f8f1e7] sm:text-6xl">
              Desert Outrun
              <span className="block text-amber-400">Last Fuel</span>
            </h1>
            <p className="mt-2.5 max-w-md text-sm leading-relaxed text-[#ded2c2]">
              Explore Green Outpost, Dustland Desert, Iron Canyon, Dead City, and Coastal Run with rigged characters, vehicles, and live missions.
            </p>
          </div>

          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <QualitySelector value={hud.quality} onChange={onSetQuality} />
            <div className="flex flex-wrap items-stretch gap-1.5 sm:justify-end">
              <button
                type="button"
                onClick={onOpenMaps}
                className="flex min-h-[44px] items-center justify-center gap-1.5 border border-[#f5efe6]/28 px-4 text-xs font-semibold tracking-[0.1em] text-[#f5efe6] uppercase transition-colors hover:border-amber-400 hover:text-amber-300 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(14, 11, 8, 0.78)' }}
              >
                <Compass className="h-3.5 w-3.5" />
                Maps
              </button>
              <button
                type="button"
                onClick={onOpenCharacters}
                className="flex min-h-[44px] items-center justify-center gap-1.5 border border-[#f5efe6]/28 px-4 text-xs font-semibold tracking-[0.1em] text-[#f5efe6] uppercase transition-colors hover:border-amber-400 hover:text-amber-300 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(14, 11, 8, 0.78)' }}
              >
                <User className="h-3.5 w-3.5" />
                Driver
              </button>
              <button
                type="button"
                onClick={onOpenGarage}
                className="flex min-h-[44px] items-center justify-center gap-1.5 border border-[#f5efe6]/28 px-4 text-xs font-semibold tracking-[0.1em] text-[#f5efe6] uppercase transition-colors hover:border-amber-400 hover:text-amber-300 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(14, 11, 8, 0.78)' }}
              >
                <Wrench className="h-3.5 w-3.5" />
                Garage
              </button>
              <button
                type="button"
                onClick={onStart}
                className="font-display min-h-[44px] flex-1 bg-amber-500 px-8 text-sm font-bold tracking-[0.14em] text-[#140e09] uppercase transition-colors hover:bg-amber-400 whitespace-nowrap sm:flex-none"
              >
                Start Drive
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'paused') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-6"
        style={{ backgroundColor: 'rgba(10, 8, 6, 0.74)' }}
      >
        <div className="w-full max-w-sm border border-[#f5efe6]/20 bg-[#14100d] p-6 text-center">
          <h2 className="font-display text-3xl font-bold tracking-wide text-[#f5efe6] uppercase">
            Paused
          </h2>
          <p className="mt-2 text-xs text-[#c8b9a6] tabular-nums">
            Fuel {hud.collected}/{hud.totalFuel} · Supplies {hud.suppliesFound}/{hud.totalSupplies} · {formatRunTime(hud.stormTimeLeft)}
          </p>

          <div className="mt-4">
            <div className="mb-1.5 text-[11px] font-medium tracking-[0.14em] text-[#a99b88] uppercase">
              Graphics Quality
            </div>
            <QualitySelector value={hud.quality} onChange={onSetQuality} />
          </div>

          <div className="mt-3.5">
            <div className="mb-1.5 text-[11px] font-medium tracking-[0.14em] text-[#a99b88] uppercase">
              Desert Radio
            </div>
            <div
              className="flex items-center justify-center gap-1 border border-[#f5efe6]/18 p-1"
              style={{ backgroundColor: 'rgba(12, 10, 8, 0.76)' }}
            >
              {(
                [
                  { id: 'off', label: 'Off' },
                  { id: 'synthwave', label: 'Synth' },
                  { id: 'acoustic', label: 'Acoustic' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSetRadio(st.id)}
                  className={`min-h-[32px] flex-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors ${
                    hud.radioStation === st.id
                      ? 'bg-amber-500 text-[#120d08]'
                      : 'text-[#d4c6b4] hover:text-[#f5efe6]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3.5 space-y-2 border-t border-[#f5efe6]/12 pt-3 text-left">
            <label className="block">
              <div className="flex justify-between text-[10px] uppercase tracking-[0.1em] text-[#c8b9a6]">
                <span>Look Sensitivity</span>
                <span className="tabular-nums text-amber-400">
                  {hud.controlSettings.touchSensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.1}
                value={hud.controlSettings.touchSensitivity}
                onChange={(e) =>
                  onUpdateControlSettings({
                    ...hud.controlSettings,
                    touchSensitivity: Number(e.target.value),
                  })
                }
                className="mt-1 w-full accent-amber-500"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-[10px] uppercase tracking-[0.1em] text-[#c8b9a6]">
                <span>Joystick Size</span>
                <span className="tabular-nums text-amber-400">
                  {Math.round((hud.controlSettings.joystickScale ?? 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.4}
                step={0.05}
                value={hud.controlSettings.joystickScale ?? 1}
                onChange={(e) =>
                  onUpdateControlSettings({
                    ...hud.controlSettings,
                    joystickScale: Number(e.target.value),
                  })
                }
                className="mt-1 w-full accent-amber-500"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-[10px] uppercase tracking-[0.1em] text-[#c8b9a6]">
                <span>Touch Button Size</span>
                <span className="tabular-nums text-amber-400">
                  {Math.round(hud.controlSettings.buttonScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.25}
                step={0.05}
                value={hud.controlSettings.buttonScale}
                onChange={(e) =>
                  onUpdateControlSettings({
                    ...hud.controlSettings,
                    buttonScale: Number(e.target.value),
                  })
                }
                className="mt-1 w-full accent-amber-500"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-[10px] uppercase tracking-[0.1em] text-[#c8b9a6]">
                <span>Button Opacity</span>
                <span className="tabular-nums text-amber-400">
                  {Math.round((hud.controlSettings.buttonOpacity ?? 0.85) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.45}
                max={1.0}
                step={0.05}
                value={hud.controlSettings.buttonOpacity ?? 0.85}
                onChange={(e) =>
                  onUpdateControlSettings({
                    ...hud.controlSettings,
                    buttonOpacity: Number(e.target.value),
                  })
                }
                className="mt-1 w-full accent-amber-500"
              />
            </label>
          </div>

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={onResume}
              className="font-display min-h-[42px] w-full bg-amber-500 text-sm font-bold tracking-[0.12em] text-[#140e09] uppercase transition-colors hover:bg-amber-400"
            >
              Resume
            </button>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onOpenMaps}
                className="min-h-[40px] border border-[#f5efe6]/20 text-xs font-medium text-[#f5efe6] hover:border-amber-400/60"
              >
                Maps
              </button>
              <button
                type="button"
                onClick={onOpenCharacters}
                className="min-h-[40px] border border-[#f5efe6]/20 text-xs font-medium text-[#f5efe6] hover:border-amber-400/60"
              >
                Driver
              </button>
              <button
                type="button"
                onClick={onOpenGarage}
                className="min-h-[40px] border border-[#f5efe6]/20 text-xs font-medium text-[#f5efe6] hover:border-amber-400/60"
              >
                Garage
              </button>
            </div>
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[40px] w-full border border-[#f5efe6]/20 text-xs font-medium text-[#f5efe6] transition-colors hover:border-amber-400/60"
            >
              Restart
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'victory') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-6"
        style={{ backgroundColor: 'rgba(10, 8, 6, 0.74)' }}
      >
        <div className="w-full max-w-md border border-amber-400/40 bg-[#14100d] p-7 text-center">
          <div className="text-xs font-semibold tracking-[0.18em] text-amber-400 uppercase">
            Mission Complete
          </div>
          <h2 className="font-display mt-2 text-4xl font-bold tracking-tight text-[#f8f1e7] uppercase">
            Fuel Secured
          </h2>
          <p className="mt-2 text-sm text-[#d4c6b4]">
            All five fuel containers recovered ahead of the sandstorm.
          </p>

          <div className="mt-6 grid grid-cols-3 gap-3 border-y border-[#f5efe6]/15 py-4 tabular-nums">
            <div>
              <div className="text-[11px] text-[#a99b88] uppercase">Time</div>
              <div className="font-display text-xl font-bold text-[#f5efe6]">
                {formatRunTime(hud.elapsedTime)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#a99b88] uppercase">Hull</div>
              <div className="font-display text-xl font-bold text-[#f5efe6]">
                {hud.health}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#a99b88] uppercase">Distance</div>
              <div className="font-display text-xl font-bold text-[#f5efe6]">
                {(hud.distanceDriven / 1000).toFixed(1)} km
              </div>
            </div>
          </div>

          <div className="mt-6 flex gap-2.5">
            <button
              type="button"
              onClick={onOpenGarage}
              className="min-h-[46px] flex-1 border border-[#f5efe6]/25 text-xs font-semibold tracking-[0.1em] text-[#f5efe6] uppercase hover:border-amber-400"
            >
              Garage
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="font-display min-h-[46px] flex-[1.5] bg-amber-500 text-sm font-bold tracking-[0.14em] text-[#140e09] uppercase transition-colors hover:bg-amber-400"
            >
              Drive Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'defeat') {
    const headline =
      hud.defeatReason === 'fuel'
        ? 'Out of Fuel'
        : hud.defeatReason === 'wrecked'
        ? 'Vehicle Wrecked'
        : 'Overtaken by Storm';
    const subline =
      hud.defeatReason === 'fuel'
        ? 'The engine stalled in the dunes with no reserves left.'
        : hud.defeatReason === 'wrecked'
        ? 'Hull integrity failed after heavy desert impacts.'
        : 'The sandstorm reached your sector before all five containers were recovered.';

    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-6"
        style={{ backgroundColor: 'rgba(18, 8, 6, 0.78)' }}
      >
        <div className="w-full max-w-md border border-red-500/45 bg-[#160f0d] p-7 text-center">
          <div className="text-xs font-semibold tracking-[0.18em] text-red-400 uppercase">
            Run Ended
          </div>
          <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#f8f1e7] uppercase sm:text-4xl">
            {headline}
          </h2>
          <p className="mt-2 text-sm text-[#d4c6b4]">{subline}</p>

          <div className="mt-6 grid grid-cols-3 gap-3 border-y border-[#f5efe6]/15 py-4 tabular-nums">
            <div>
              <div className="text-[11px] text-[#a99b88] uppercase">Containers</div>
              <div className="font-display text-xl font-bold text-amber-400">
                {hud.collected}/{hud.totalFuel}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#a99b88] uppercase">Time</div>
              <div className="font-display text-xl font-bold text-[#f5efe6]">
                {formatRunTime(hud.elapsedTime)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#a99b88] uppercase">Distance</div>
              <div className="font-display text-xl font-bold text-[#f5efe6]">
                {(hud.distanceDriven / 1000).toFixed(1)} km
              </div>
            </div>
          </div>

          <div className="mt-6 flex gap-2.5">
            <button
              type="button"
              onClick={onOpenGarage}
              className="min-h-[46px] flex-1 border border-[#f5efe6]/25 text-xs font-semibold tracking-[0.1em] text-[#f5efe6] uppercase hover:border-amber-400"
            >
              Garage
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="font-display min-h-[46px] flex-[1.5] bg-amber-500 text-sm font-bold tracking-[0.14em] text-[#140e09] uppercase transition-colors hover:bg-amber-400"
            >
              Restart
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
