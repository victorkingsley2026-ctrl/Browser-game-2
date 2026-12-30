import { WORLD_MAPS } from '../game/maps';
import type { MapId, PlayModeId } from '../game/types';

export interface MapSelectScreenProps {
  selectedMap: MapId;
  playMode: PlayModeId;
  onSelectMap: (id: MapId) => void;
  onSelectPlayMode: (mode: PlayModeId) => void;
  onBack: () => void;
  onContinue: () => void;
}

export function MapSelectScreen({
  selectedMap,
  playMode,
  onSelectMap,
  onSelectPlayMode,
  onBack,
  onContinue,
}: MapSelectScreenProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col gap-3 rounded-xl border border-stone-600/70 bg-stone-950/92 p-4 text-stone-100 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-black uppercase tracking-wider text-amber-300">
              Select Region
            </h2>
            <p className="text-[11px] text-stone-400">
              Every map features Coastal Water, Airport, Seaport, Garage, Weapon Store & Med Station
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="rounded-md border border-stone-600 bg-stone-800 px-3 py-1 text-xs font-bold text-stone-200 hover:bg-stone-700"
          >
            Back
          </button>
        </div>

        {/* 4 Maps: City, Village, Desert (only one), Snow */}
        <div className="grid flex-1 grid-cols-2 gap-2.5 overflow-y-auto sm:grid-cols-4">
          {Object.values(WORLD_MAPS).map((map) => {
            const isSel = map.id === selectedMap;
            return (
              <button
                key={map.id}
                type="button"
                onClick={() => onSelectMap(map.id)}
                className={`flex flex-col justify-between rounded-xl border p-3 text-left transition ${
                  isSel
                    ? 'border-amber-400 bg-amber-500/15 shadow-lg'
                    : 'border-stone-700/80 bg-stone-900/80 hover:border-stone-500'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase text-stone-950"
                      style={{ backgroundColor: map.accentHex }}
                    >
                      {map.environmentTag}
                    </span>
                  </div>
                  <div className="mt-2 text-sm font-black text-white">{map.name}</div>
                  <div className="text-[10px] font-semibold text-amber-300/90">
                    {map.subtitle}
                  </div>
                  <p className="mt-1.5 text-[10px] leading-snug text-stone-400">
                    {map.description}
                  </p>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1 text-[8px] font-bold uppercase text-stone-300">
                  <span className="rounded bg-stone-800 px-1 py-0.5">Airport</span>
                  <span className="rounded bg-stone-800 px-1 py-0.5">Seaport</span>
                  <span className="rounded bg-stone-800 px-1 py-0.5">Store</span>
                  <span className="rounded bg-stone-800 px-1 py-0.5">Garage</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Mode bar + Continue */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-800 pt-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['freeroam', 'Open World'],
                ['survival', 'Storm Survival'],
                ['checkpoint_race', 'Race'],
                ['time_trial', 'Time Trial'],
              ] as Array<[PlayModeId, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectPlayMode(id)}
                className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold ${
                  playMode === id
                    ? 'bg-sky-500 text-stone-950'
                    : 'border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onContinue}
            className="rounded-lg bg-amber-500 px-5 py-2 text-xs font-black uppercase tracking-wider text-stone-950 hover:bg-amber-400"
          >
            Choose Avatar
          </button>
        </div>
      </div>
    </div>
  );
}
