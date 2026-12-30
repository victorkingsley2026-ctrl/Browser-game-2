import type { PhotoFilterId, PhotoModeState } from '../game/types';

export interface PhotoModeOverlayProps {
  state: PhotoModeState;
  onUpdate: (partial: Partial<PhotoModeState>) => void;
  onCapture: () => void;
  onClose: () => void;
}

const FILTERS: Array<{ id: PhotoFilterId; label: string }> = [
  { id: 'none', label: 'Natural' },
  { id: 'cinematic', label: 'Cinema' },
  { id: 'wasteland', label: 'Wasteland' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'noir', label: 'Noir' },
];

export function PhotoModeOverlay({ state, onUpdate, onCapture, onClose }: PhotoModeOverlayProps) {
  if (!state.active) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between p-3">
      {/* Depth of Field radial bokeh vignette overlay */}
      {state.dofBlur > 0.2 && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            backdropFilter: `blur(${state.dofBlur.toFixed(1)}px)`,
            WebkitBackdropFilter: `blur(${state.dofBlur.toFixed(1)}px)`,
            maskImage: 'radial-gradient(ellipse 56% 52% at 50% 50%, transparent 46%, black 96%)',
            WebkitMaskImage: 'radial-gradient(ellipse 56% 52% at 50% 50%, transparent 46%, black 96%)',
          }}
        />
      )}

      {/* Top Bar */}
      <div className="pointer-events-auto flex items-center justify-between">
        <div className="rounded-lg border border-amber-400/50 bg-stone-950/88 px-3 py-1.5">
          <span className="text-xs font-black uppercase tracking-widest text-amber-300">
            Photo Mode
          </span>
          <span className="ml-2 text-[10px] text-stone-300">
            Drag viewport to orbit camera
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCapture}
            className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-black uppercase text-stone-950 shadow hover:bg-amber-400"
          >
            Save Snapshot
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-600 bg-stone-900/95 px-3 py-1.5 text-xs font-bold text-white hover:bg-stone-800"
          >
            Exit
          </button>
        </div>
      </div>

      {/* Bottom Compact Camera Controls */}
      <div className="pointer-events-auto mx-auto w-full max-w-2xl rounded-xl border border-stone-600/70 bg-stone-950/90 p-3 text-stone-100 shadow-2xl">
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[9px] font-bold uppercase text-stone-300">
              <span>Distance</span>
              <span className="text-amber-300">{state.distance.toFixed(1)}m</span>
            </div>
            <input
              type="range"
              min={2.5}
              max={20}
              step={0.2}
              value={state.distance}
              onChange={(e) => onUpdate({ distance: parseFloat(e.target.value) })}
              className="h-1.5 w-full accent-amber-400"
            />
          </label>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[9px] font-bold uppercase text-stone-300">
              <span>FOV</span>
              <span className="text-amber-300">{Math.round(state.fov)}°</span>
            </div>
            <input
              type="range"
              min={28}
              max={90}
              step={1}
              value={state.fov}
              onChange={(e) => onUpdate({ fov: parseFloat(e.target.value) })}
              className="h-1.5 w-full accent-amber-400"
            />
          </label>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[9px] font-bold uppercase text-stone-300">
              <span>Depth of Field</span>
              <span className="text-amber-300">{state.dofBlur.toFixed(1)}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={9}
              step={0.2}
              value={state.dofBlur}
              onChange={(e) => onUpdate({ dofBlur: parseFloat(e.target.value) })}
              className="h-1.5 w-full accent-sky-400"
            />
          </label>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[9px] font-bold uppercase text-stone-300">
              <span>Sandstorm Dust</span>
              <span className="text-amber-300">{Math.round(state.sandstormLevel * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={state.sandstormLevel}
              onChange={(e) => onUpdate({ sandstormLevel: parseFloat(e.target.value) })}
              className="h-1.5 w-full accent-orange-400"
            />
          </label>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onUpdate({ filter: f.id })}
                className={`rounded-md px-2.5 py-1 text-[10px] font-bold uppercase ${
                  state.filter === f.id
                    ? 'bg-amber-500 text-stone-950'
                    : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-[9px] font-bold uppercase text-stone-300">
            <span>Height</span>
            <input
              type="range"
              min={-0.6}
              max={8}
              step={0.1}
              value={state.heightOffset}
              onChange={(e) => onUpdate({ heightOffset: parseFloat(e.target.value) })}
              className="h-1.5 w-24 accent-amber-400"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
