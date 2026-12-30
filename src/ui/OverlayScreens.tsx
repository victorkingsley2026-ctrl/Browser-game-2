import type { HudSnapshot } from '../game/types';

export interface OverlayScreensProps {
  hud: HudSnapshot;
  onStart: () => void;
  onOpenMaps: () => void;
  onOpenCharacters: () => void;
  onOpenGarage: () => void;
  onOpenChallenges: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function OverlayScreens({
  hud,
  onStart,
  onOpenMaps,
  onOpenCharacters,
  onOpenGarage,
  onOpenChallenges,
  onOpenSettings,
  onOpenControls,
  onResume,
  onRestart,
  onTitle,
}: OverlayScreensProps) {
  // Subtle landscape / horizontal orientation nudge on narrow portrait screens
  const rotateHint = (
    <div className="pointer-events-none fixed inset-x-0 top-1 z-50 hidden justify-center max-sm:portrait:flex">
      <div className="rounded-full bg-stone-950/85 px-3 py-1 text-[10px] font-bold text-amber-300 shadow">
        Rotate device horizontally for best view
      </div>
    </div>
  );

  if (hud.phase === 'title') {
    const level = Math.max(1, 1 + Math.floor(hud.progression.totalKills / 5));
    return (
      <>
        {rotateHint}
        <div className="fixed inset-0 z-30 flex flex-col justify-between bg-gradient-to-b from-black/45 via-transparent to-black/78 p-4 sm:p-6">
          {/* Top Lobby Header: Title, Level & Currencies */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-black tracking-tight text-white drop-shadow sm:text-5xl">
                FRONTLINE <span className="text-amber-400">HORIZON</span>
              </h1>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.22em] text-stone-200/95">
                LV.{level} · {hud.progression.totalKills} ELIMS · {hud.selectedMapName.toUpperCase()}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-black">
              <span className="rounded-md bg-emerald-950/90 px-2.5 py-1 text-emerald-300 shadow">
                ${hud.cash.toLocaleString()}
              </span>
              <span className="rounded-md bg-amber-950/90 px-2.5 py-1 text-amber-300 shadow">
                {hud.gold}G
              </span>
            </div>
          </div>

          {/* Bottom Lobby Bar: CHARACTER | CONTROLS | SETTINGS | GARAGE | MAPS | BATTLE */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenCharacters}
                className="rounded-lg border border-white/30 bg-stone-950/85 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-stone-800"
              >
                Character
              </button>
              <button
                type="button"
                onClick={onOpenControls}
                className="rounded-lg border border-amber-400/55 bg-[#0c2738]/90 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-amber-200 hover:bg-[#163d55]"
              >
                Controls
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-lg border border-sky-400/45 bg-stone-950/85 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-sky-300 hover:bg-stone-800"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={onOpenGarage}
                className="rounded-lg border border-white/25 bg-stone-950/85 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-stone-800"
              >
                Garage
              </button>
              <button
                type="button"
                onClick={onOpenMaps}
                className="rounded-lg border border-white/25 bg-stone-950/85 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-stone-800"
              >
                Maps
              </button>
              <button
                type="button"
                onClick={onOpenChallenges}
                className="rounded-lg border border-amber-400/35 bg-stone-950/85 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-amber-300 hover:bg-stone-800"
              >
                Tasks
              </button>
            </div>

            <button
              type="button"
              onClick={onStart}
              className="rounded-lg bg-amber-500 px-8 py-2.5 text-sm font-black uppercase tracking-widest text-stone-950 shadow-xl hover:bg-amber-400"
            >
              Battle
            </button>
          </div>
        </div>
      </>
    );
  }

  if (hud.phase === 'countdown') {
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
        <div className="text-7xl font-black text-amber-400 drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]">
          {hud.countdownValue > 0 ? hud.countdownValue : 'GO!'}
        </div>
      </div>
    );
  }

  if (hud.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
        <div className="w-full max-w-sm rounded-xl border border-stone-600/70 bg-stone-950/95 p-5 text-center text-stone-100 shadow-2xl">
          <h2 className="text-lg font-black uppercase tracking-wider text-amber-300">
            Paused
          </h2>
          <p className="mt-0.5 text-[11px] text-stone-400">{hud.selectedMapName}</p>
          <div className="mt-4 grid gap-2">
            <button
              type="button"
              onClick={onResume}
              className="rounded-lg bg-amber-500 py-2 text-xs font-black uppercase tracking-wider text-stone-950 hover:bg-amber-400"
            >
              Resume
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenChallenges}
                className="rounded-lg border border-stone-600 bg-stone-800 py-2 text-xs font-bold text-amber-300 hover:bg-stone-700"
              >
                Challenges
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-lg border border-stone-600 bg-stone-800 py-2 text-xs font-bold text-sky-300 hover:bg-stone-700"
              >
                Settings
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenGarage}
                className="rounded-lg border border-stone-600 bg-stone-800 py-2 text-xs font-bold text-white hover:bg-stone-700"
              >
                Garage
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="rounded-lg border border-stone-600 bg-stone-800 py-2 text-xs font-bold text-white hover:bg-stone-700"
              >
                Restart
              </button>
            </div>
            <button
              type="button"
              onClick={onTitle}
              className="rounded-lg border border-stone-700 bg-stone-900 py-2 text-xs font-bold text-stone-300 hover:bg-stone-800"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'victory' || hud.phase === 'defeat') {
    const victory = hud.phase === 'victory';
    const r = hud.lastReward;
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4 backdrop-blur-sm">
        <div className="w-full max-w-md rounded-xl border border-stone-600/80 bg-stone-950/95 p-5 text-center text-stone-100 shadow-2xl">
          <h2
            className={`text-2xl font-black uppercase tracking-wider ${
              victory ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {victory ? 'Mission Complete' : 'Run Ended'}
          </h2>
          {!victory && hud.defeatReason && (
            <p className="mt-1 text-xs uppercase text-stone-400">Reason: {hud.defeatReason}</p>
          )}

          {/* Post-Match Reward Summary */}
          {r && (
            <div className="mt-4 rounded-lg border border-stone-700 bg-stone-900/90 p-3 text-left">
              <div className="mb-2 text-[10px] font-black uppercase tracking-wider text-amber-300">
                Match Rewards
              </div>
              <div className="mb-2 flex items-center gap-3 text-sm font-black">
                <span className="rounded bg-emerald-950 px-2.5 py-1 text-emerald-300">
                  +${r.cashEarned.toLocaleString()}
                </span>
                <span className="rounded bg-amber-950 px-2.5 py-1 text-amber-300">
                  +{r.goldEarned}G
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-stone-300">
                <span>Eliminations: {r.kills}</span>
                <span>Distance: {r.distanceKm.toFixed(2)} km</span>
                <span>Gear Pickups: {r.pickups}</span>
                <span>Taxi Events: {r.taxiEvents}</span>
                <span>Allies Healed: {r.teammatesHealed}</span>
              </div>
            </div>
          )}

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={onRestart}
              className="flex-1 rounded-lg bg-amber-500 py-2 text-xs font-black uppercase text-stone-950 hover:bg-amber-400"
            >
              Play Again
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="flex-1 rounded-lg border border-stone-600 bg-stone-800 py-2 text-xs font-bold uppercase text-white hover:bg-stone-700"
            >
              Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  return rotateHint;
}
