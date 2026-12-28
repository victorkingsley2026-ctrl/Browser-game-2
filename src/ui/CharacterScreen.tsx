import { ArrowLeft, Check, User } from 'lucide-react';
import { CHARACTER_LIST } from '../game/characters';
import type { CharacterId, HudSnapshot } from '../game/types';

interface CharacterScreenProps {
  hud: HudSnapshot;
  onSelectCharacter: (id: CharacterId) => void;
  onBack: () => void;
  onStart: () => void;
}

export function CharacterScreen({
  hud,
  onSelectCharacter,
  onBack,
  onStart,
}: CharacterScreenProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <div className="pointer-events-auto flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="flex min-h-[40px] items-center gap-1.5 border border-[#f5efe6]/20 px-3.5 text-xs font-semibold tracking-[0.1em] text-[#f5efe6] uppercase hover:border-amber-400"
          style={{ backgroundColor: 'rgba(14, 11, 8, 0.8)' }}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div
          className="flex items-center gap-2 border border-[#f5efe6]/18 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#e6d8c5]"
          style={{ backgroundColor: 'rgba(14, 11, 8, 0.8)' }}
        >
          <User className="h-3.5 w-3.5 text-amber-400" />
          Driver Select · Drag to Rotate
        </div>
      </div>

      {/* Bottom Compact Character Cards */}
      <div
        className="pointer-events-auto mx-auto flex w-full max-w-4xl flex-col gap-3 border border-[#f5efe6]/18 p-3.5 sm:p-4"
        style={{ backgroundColor: 'rgba(14, 11, 8, 0.85)' }}
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {CHARACTER_LIST.map((ch) => {
            const active = hud.selectedCharacter === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => onSelectCharacter(ch.id)}
                className={`flex flex-col justify-between border p-3 text-left transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-500/14'
                    : 'border-[#f5efe6]/16 hover:border-[#f5efe6]/40'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="h-3 w-3 border border-[#f5efe6]/25"
                      style={{ backgroundColor: ch.suitColor }}
                    />
                    <span className="flex-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#c8b9a6]">
                      {ch.role}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-amber-400" />}
                  </div>
                  <div className="font-display mt-1.5 text-lg font-bold text-[#f8f1e7]">
                    {ch.name}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#d4c6b4]">{ch.bio}</p>
                </div>
                <div className="mt-2.5 border-t border-[#f5efe6]/10 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-400">
                  {ch.perkLabel}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[#c8b9a6]">
          <span>Real animated GLBs loaded from /public/assets/characters/</span>
          <button
            type="button"
            onClick={onStart}
            className="font-display min-h-[42px] shrink-0 bg-amber-500 px-6 text-sm font-bold tracking-[0.12em] text-[#140e09] uppercase hover:bg-amber-400"
          >
            Start Drive
          </button>
        </div>
      </div>
    </div>
  );
}
