import { ChevronLeft, Play } from 'lucide-react';
import {
  ARMOR_OPTIONS,
  computeLoadoutStats,
  PAINT_WEAR_OPTIONS,
  TIRE_OPTIONS,
} from '../game/constants';
import type { BuggyLoadout, VehicleId } from '../game/types';

interface GarageScreenProps {
  loadout: BuggyLoadout;
  vehicleId: VehicleId;
  onSelectVehicle: (id: VehicleId) => void;
  onChangeLoadout: (next: BuggyLoadout) => void;
  onBack: () => void;
  onDeploy: () => void;
}

export function GarageScreen({
  loadout,
  vehicleId,
  onSelectVehicle,
  onChangeLoadout,
  onBack,
  onDeploy,
}: GarageScreenProps) {
  const stats = computeLoadoutStats(loadout);
  const armorBar = Math.round(((1.35 - stats.damageTakenMul) / 0.9) * 100);
  const accelBar = Math.round(((stats.accelMul - 0.78) / 0.42) * 100);
  const speedBar = Math.round(((stats.topSpeedMul - 0.88) / 0.28) * 100);
  const sandBar = Math.round(((stats.sandGripMul - 0.78) / 0.6) * 100);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="pointer-events-auto flex min-h-[40px] items-center gap-1.5 border border-[#f5efe6]/20 px-3.5 text-xs font-semibold tracking-[0.08em] text-[#f5efe6] uppercase transition-colors hover:border-amber-400"
          style={{ backgroundColor: 'rgba(14, 11, 8, 0.78)' }}
        >
          <ChevronLeft className="h-4 w-4" />
          Back
        </button>

        <div className="text-right">
          <div className="font-display text-lg font-bold tracking-[0.12em] text-[#f5efe6] uppercase sm:text-xl">
            Garage Setup
          </div>
          <div className="text-[11px] text-[#c8b9a6]">
            Drag vehicle to inspect · {vehicleId === 'truck' ? 'Utility Truck (GLB)' : 'Nomad Mk-II Buggy'}
          </div>
        </div>
      </div>

      {/* Main Docked Left/Right Customization Layout keeping center buggy visible */}
      <div className="mt-4 flex flex-1 flex-col justify-end gap-3 overflow-y-auto md:flex-row md:items-end md:justify-between">
        {/* Upgrade Selectors */}
        <div
          className="pointer-events-auto flex w-full flex-col gap-3 border border-[#f5efe6]/18 p-3.5 md:max-w-[360px]"
          style={{ backgroundColor: 'rgba(14, 11, 8, 0.82)' }}
        >
          {/* Vehicle Model Switch */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#c8b9a6] uppercase">
              Vehicle Model
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'buggy', label: 'Nomad Buggy' },
                  { id: 'truck', label: 'Utility Truck (GLB)' },
                ] as const
              ).map((v) => {
                const active = vehicleId === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onSelectVehicle(v.id)}
                    className={`min-h-[38px] border px-2 text-center text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500 text-[#140e09]'
                        : 'border-[#f5efe6]/15 text-[#d4c6b4] hover:border-[#f5efe6]/35'
                    }`}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paint Wear */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#c8b9a6] uppercase">
              Paint Wear
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {PAINT_WEAR_OPTIONS.map((p) => {
                const active = loadout.paintWear === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChangeLoadout({ ...loadout, paintWear: p.id })}
                    className={`flex min-h-[38px] items-center gap-2 border px-2.5 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-[#fff6ea]'
                        : 'border-[#f5efe6]/15 text-[#c8b9a6] hover:border-[#f5efe6]/35'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 border border-black/40"
                      style={{ backgroundColor: p.swatch }}
                    />
                    <span className="truncate">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Armor Plates */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#c8b9a6] uppercase">
              Armor Plates
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {ARMOR_OPTIONS.map((a) => {
                const active = loadout.armorPlates === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onChangeLoadout({ ...loadout, armorPlates: a.id })}
                    className={`min-h-[38px] border px-2 text-center text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500 text-[#140e09]'
                        : 'border-[#f5efe6]/15 text-[#d4c6b4] hover:border-[#f5efe6]/35'
                    }`}
                  >
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tire Tread */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#c8b9a6] uppercase">
              Tire Tread
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {TIRE_OPTIONS.map((t) => {
                const active = loadout.tireTread === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChangeLoadout({ ...loadout, tireTread: t.id })}
                    className={`min-h-[38px] border px-2 text-center text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500 text-[#140e09]'
                        : 'border-[#f5efe6]/15 text-[#d4c6b4] hover:border-[#f5efe6]/35'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Vehicle Spec Sheet & Deploy CTA */}
        <div
          className="pointer-events-auto flex w-full flex-col gap-3 border border-[#f5efe6]/18 p-3.5 md:w-[270px]"
          style={{ backgroundColor: 'rgba(14, 11, 8, 0.82)' }}
        >
          <div className="flex items-baseline justify-between border-b border-[#f5efe6]/15 pb-1.5">
            <span className="text-[11px] font-semibold tracking-[0.14em] text-[#c8b9a6] uppercase">
              Configuration
            </span>
            <span className="font-display text-xs font-bold text-amber-400 tabular-nums">
              {stats.massLabel}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <StatBar label="Armor" value={armorBar} />
            <StatBar label="Accel" value={accelBar} />
            <StatBar label="Top Speed" value={speedBar} />
            <StatBar label="Sand Grip" value={sandBar} />
          </div>

          <button
            type="button"
            onClick={onDeploy}
            className="font-display mt-1 flex min-h-[46px] w-full items-center justify-center gap-2 bg-amber-500 text-sm font-bold tracking-[0.14em] text-[#140e09] uppercase transition-colors hover:bg-amber-400"
          >
            <Play className="h-4 w-4 fill-current" />
            Start Run
          </button>
        </div>
      </div>
    </div>
  );
}

function StatBar({ label, value }: { label: string; value: number }) {
  const clamped = Math.max(12, Math.min(100, value));
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <span className="w-16 text-[#c8b9a6]">{label}</span>
      <div className="h-1.5 flex-1 bg-[#f5efe6]/15">
        <div
          className="h-full bg-amber-400 transition-all duration-150"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
