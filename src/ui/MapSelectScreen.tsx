import { ArrowLeft, Check, Compass, Lock, Play, Unlock } from 'lucide-react';
import { WORLD_MAP_LIST } from '../game/maps';
import { isMapUnlocked } from '../game/progression';
import type { HudSnapshot, MapId, PlayModeId } from '../game/types';

interface MapSelectScreenProps {
  hud: HudSnapshot;
  onSelectMap: (id: MapId) => void;
  onSetMode: (mode: PlayModeId) => void;
  onToggleUnlockAll: () => void;
  onStart: () => void;
  onBack: () => void;
}

const MODE_OPTIONS: Array<{ id: PlayModeId; label: string; desc: string }> = [
  { id: 'survival', label: 'Last Fuel', desc: 'Collect 5 fuel cans ahead of the storm.' },
  { id: 'time_trial', label: 'Time Trial', desc: 'Solo sprint across 6 checkpoints for best time.' },
  { id: 'checkpoint_race', label: 'Rally Race', desc: 'Fast 6-gate route with AI patrol scouts.' },
  { id: 'freeroam', label: 'Free Roam', desc: 'Open exploration with no storm timer.' },
];

export function MapSelectScreen({
  hud,
  onSelectMap,
  onSetMode,
  onToggleUnlockAll,
  onStart,
  onBack,
}: MapSelectScreenProps) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="flex min-h-[40px] items-center gap-1.5 border border-[#f5efe6]/20 px-3.5 text-xs font-semibold tracking-[0.1em] text-[#f5efe6] uppercase hover:border-amber-400"
          style={{ backgroundColor: 'rgba(14, 11, 8, 0.82)' }}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div
          className="flex items-center gap-2 border border-[#f5efe6]/18 px-3 py-1.5 text-[11px] text-[#e6d8c5]"
          style={{ backgroundColor: 'rgba(14, 11, 8, 0.82)' }}
        >
          <Compass className="h-3.5 w-3.5 text-amber-400" />
          <span className="font-semibold uppercase tracking-[0.12em]">World Select</span>
          <span className="text-[#f5efe6]/30">·</span>
          <span className="tabular-nums text-[#c8b9a6]">
            {hud.progression.totalFuelCollected} Fuel · {hud.progression.totalCheckpointsCleared} Gates
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleUnlockAll}
          className={`flex min-h-[40px] items-center gap-1.5 border px-3 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors ${
            hud.progression.unlockAllFreeRoam
              ? 'border-amber-400 text-amber-300'
              : 'border-[#f5efe6]/20 text-[#d4c6b4] hover:border-amber-400/60'
          }`}
          style={{ backgroundColor: 'rgba(14, 11, 8, 0.82)' }}
        >
          {hud.progression.unlockAllFreeRoam ? (
            <Unlock className="h-3.5 w-3.5" />
          ) : (
            <Lock className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">
            {hud.progression.unlockAllFreeRoam ? 'All Unlocked' : 'Free Unlock'}
          </span>
        </button>
      </div>

      {/* Bottom Panel: 5 Open-World Maps + Mode Tabs */}
      <div
        className="mx-auto flex w-full max-w-5xl flex-col gap-3 border border-[#f5efe6]/18 p-3.5 sm:p-4"
        style={{ backgroundColor: 'rgba(14, 11, 8, 0.86)' }}
      >
        {/* Mode Selector Row */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {MODE_OPTIONS.map((m) => {
            const active = hud.playMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSetMode(m.id)}
                className={`border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-500/20 text-[#f8f1e7]'
                    : 'border-[#f5efe6]/14 text-[#c8b9a6] hover:border-[#f5efe6]/35'
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-[0.08em]">{m.label}</div>
                <div className="mt-0.5 text-[10px] leading-snug text-[#c8b9a6]/85 line-clamp-1">
                  {m.desc}
                </div>
              </button>
            );
          })}
        </div>

        {/* 5 Maps Grid */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {WORLD_MAP_LIST.map((m) => {
            const unlocked = isMapUnlocked(hud.progression, m.id);
            const selected = hud.selectedMap === m.id;
            const bestKey = `${m.id}:${hud.playMode}`;
            const bestTime = hud.progression.bestTimesSec[bestKey];

            return (
              <button
                key={m.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onSelectMap(m.id)}
                className={`flex flex-col justify-between border p-3 text-left transition-colors ${
                  selected
                    ? 'border-amber-400 bg-amber-500/14'
                    : unlocked
                    ? 'border-[#f5efe6]/16 hover:border-[#f5efe6]/40'
                    : 'border-[#f5efe6]/10 opacity-55'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0"
                      style={{ backgroundColor: m.accentHex }}
                    />
                    <span className="flex-1 text-[10px] font-medium uppercase tracking-[0.12em] text-[#c8b9a6]">
                      {m.environmentTag}
                    </span>
                    {!unlocked ? (
                      <Lock className="h-3.5 w-3.5 text-[#a99b88]" />
                    ) : selected ? (
                      <Check className="h-3.5 w-3.5 text-amber-400" />
                    ) : null}
                  </div>
                  <div className="font-display mt-1.5 text-base font-bold leading-tight text-[#f8f1e7]">
                    {m.name}
                  </div>
                  <div className="mt-1 text-[11px] leading-snug text-[#d4c6b4]">
                    {m.subtitle}
                  </div>
                </div>
                <div className="mt-2.5 border-t border-[#f5efe6]/10 pt-1.5 text-[10px] text-[#c8b9a6] tabular-nums">
                  {!unlocked
                    ? m.unlockRequirementText
                    : bestTime != null
                    ? `Best ${Math.floor(bestTime / 60)}:${Math.round(bestTime % 60)
                        .toString()
                        .padStart(2, '0')}`
                    : `${m.fuelNodes.length} Fuel · ${m.checkpoints.length} Gates`}
                </div>
              </button>
            );
          })}
        </div>

        {/* Launch Row */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="text-xs text-[#d4c6b4]">
            Active: <span className="font-semibold text-[#f8f1e7]">{hud.selectedMapName}</span>
            <span className="hidden text-[#f5efe6]/40 sm:inline"> · Only this map is loaded in memory</span>
          </div>
          <button
            type="button"
            onClick={onStart}
            className="font-display flex min-h-[44px] items-center gap-2 bg-amber-500 px-7 text-sm font-bold tracking-[0.12em] text-[#140e09] uppercase transition-colors hover:bg-amber-400"
          >
            <Play className="h-4 w-4 fill-current" />
            Launch
          </button>
        </div>
      </div>
    </div>
  );
}
