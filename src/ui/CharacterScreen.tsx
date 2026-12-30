import { OUTFIT_CATALOG, OUTFIT_LIST } from '../game/catalog';
import type { GenderId, OutfitId } from '../game/types';

export interface CharacterScreenProps {
  selectedGender: GenderId;
  selectedOutfit: OutfitId;
  ownedOutfits: OutfitId[];
  cash: number;
  gold: number;
  onSelectGender: (gender: GenderId) => void;
  onSelectOutfit: (id: OutfitId, payWithGold?: boolean) => void;
  onBack: () => void;
  onConfirm: () => void;
}

// Single playable main character slot with Male / Female toggle (left)
// and full 6-outfit Wardrobe & Clothes selector (right).
// Center 3D viewport stays 100% open to inspect the character & clothes live.
export function CharacterScreen({
  selectedGender,
  selectedOutfit,
  ownedOutfits,
  cash,
  gold,
  onSelectGender,
  onSelectOutfit,
  onBack,
  onConfirm,
}: CharacterScreenProps) {
  const activeOutfit = OUTFIT_CATALOG[selectedOutfit] ?? OUTFIT_CATALOG.civilian;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex items-stretch justify-between p-2.5 sm:p-4">
      {/* Narrow LEFT Sidebar: Single Character + Gender Toggle */}
      <div className="pointer-events-auto flex w-[184px] flex-col gap-2 rounded-xl border border-stone-700/80 bg-stone-950/90 p-2.5 text-stone-100 sm:w-[216px]">
        <div className="flex items-center justify-between px-0.5 pb-1">
          <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
            Character
          </span>
          <button
            type="button"
            onClick={onBack}
            className="rounded border border-stone-600 bg-stone-800 px-2 py-0.5 text-[10px] font-bold text-stone-200 hover:bg-stone-700"
          >
            Back
          </button>
        </div>

        <div className="rounded-lg border border-stone-700/80 bg-stone-900 p-2.5">
          <div className="text-xs font-black uppercase tracking-wide text-white">
            Main Character
          </div>
          <div className="mt-0.5 text-[10px] text-stone-400">
            Switch body &amp; hair model below. All outfits fit both.
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            {(['male', 'female'] as GenderId[]).map((g) => {
              const active = selectedGender === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => onSelectGender(g)}
                  className={`rounded-lg border py-2 text-xs font-black uppercase tracking-wide transition ${
                    active
                      ? 'border-amber-400 bg-amber-500 text-stone-950'
                      : 'border-stone-700 bg-stone-800 text-stone-200 hover:border-stone-500 hover:bg-stone-700'
                  }`}
                >
                  {g === 'male' ? 'Male' : 'Female'}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-auto rounded-lg border border-stone-800 bg-stone-900/90 p-2.5 text-[10px] text-stone-300">
          <div className="font-bold uppercase tracking-wider text-amber-300">
            {activeOutfit.name}
          </div>
          <p className="mt-1 leading-snug text-stone-400">
            Drag the center screen to rotate your character and inspect clothing details.
          </p>
        </div>
      </div>

      {/* CENTER stays 100% OPEN so the live 3D human & worn clothes are clearly visible! */}
      <div className="flex flex-1 flex-col items-center justify-start pt-1">
        <div className="rounded-md border border-stone-700/70 bg-stone-950/88 px-3 py-1 text-center">
          <span className="text-xs font-black uppercase tracking-widest text-white">
            {selectedGender === 'female' ? 'Female' : 'Male'} Operative
          </span>
          <span className="ml-2 text-[10px] font-semibold text-amber-300">
            {activeOutfit.name}
          </span>
        </div>
      </div>

      {/* Narrow RIGHT Sidebar: 6 Wearable Clothing Options & Deploy */}
      <div className="pointer-events-auto flex w-[198px] flex-col justify-between gap-2 rounded-xl border border-stone-700/80 bg-stone-950/90 p-2.5 text-stone-100 sm:w-[232px]">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className="rounded bg-emerald-950 px-1.5 py-0.5 text-emerald-300">
            ${cash.toLocaleString()}
          </span>
          <span className="rounded bg-amber-950 px-1.5 py-0.5 text-amber-300">
            {gold}G
          </span>
        </div>

        <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
          Wardrobe &amp; Clothes
        </div>

        <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {OUTFIT_LIST.map((outfit) => {
            const owned = ownedOutfits.includes(outfit.id);
            const equipped = selectedOutfit === outfit.id;
            return (
              <div
                key={outfit.id}
                className={`rounded-lg border p-1.5 transition ${
                  equipped
                    ? 'border-amber-400 bg-amber-500/20'
                    : 'border-stone-700/80 bg-stone-900'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/40"
                      style={{ backgroundColor: outfit.swatchHex }}
                    />
                    <span className="text-[11px] font-bold leading-tight text-white">
                      {outfit.name}
                    </span>
                  </div>
                  <span
                    className={`text-[9px] font-bold uppercase ${
                      owned ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {equipped ? 'Worn' : owned ? 'Owned' : outfit.cashPrice === 0 ? 'Free' : 'Buy'}
                  </span>
                </div>
                <div className="mt-0.5 text-[9px] leading-tight text-stone-400">{outfit.desc}</div>
                {owned ? (
                  <button
                    type="button"
                    onClick={() => onSelectOutfit(outfit.id, false)}
                    className={`mt-1 w-full rounded py-1 text-[10px] font-black ${
                      equipped
                        ? 'bg-emerald-700 text-white'
                        : 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                    }`}
                  >
                    {equipped ? 'Wearing' : 'Wear'}
                  </button>
                ) : (
                  <div className="mt-1 flex gap-1">
                    <button
                      type="button"
                      disabled={cash < outfit.cashPrice}
                      onClick={() => onSelectOutfit(outfit.id, false)}
                      className="flex-1 rounded bg-emerald-700 py-1 text-[10px] font-bold text-white hover:bg-emerald-600 disabled:bg-stone-800 disabled:text-stone-500"
                    >
                      ${outfit.cashPrice}
                    </button>
                    <button
                      type="button"
                      disabled={gold < outfit.goldPrice}
                      onClick={() => onSelectOutfit(outfit.id, true)}
                      className="flex-1 rounded bg-amber-600 py-1 text-[10px] font-bold text-white hover:bg-amber-500 disabled:bg-stone-800 disabled:text-stone-500"
                    >
                      {outfit.goldPrice}G
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onConfirm}
          className="w-full rounded-lg bg-amber-500 py-2 text-xs font-black uppercase tracking-wider text-stone-950 shadow hover:bg-amber-400"
        >
          Confirm &amp; Garage
        </button>
      </div>
    </div>
  );
}
