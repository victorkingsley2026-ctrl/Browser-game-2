import { CAR_BRANDS } from '../game/catalog';
import { DECAL_OPTIONS, NITRO_OPTIONS } from '../game/constants';
import type {
  ArmorTierId,
  BuggyLoadout,
  GarageCameraPresetId,
  PaintWearId,
  TireTreadId,
  VehicleId,
} from '../game/types';

export interface GarageScreenProps {
  selectedVehicle: VehicleId;
  ownedVehicles: VehicleId[];
  cash: number;
  gold: number;
  loadout: BuggyLoadout;
  garageCameraPreset: GarageCameraPresetId;
  onSelectVehicle: (id: VehicleId) => void;
  onBuyVehicle: (id: VehicleId, payWithGold?: boolean) => void;
  onUpdateLoadout: (partial: Partial<BuggyLoadout>) => void;
  onSelectCameraPreset: (preset: GarageCameraPresetId) => void;
  onBack: () => void;
  onDeploy: () => void;
}

// Clean Garage showroom displaying vehicles & upgrades while keeping the 3D turntable wide open.
export function GarageScreen({
  selectedVehicle,
  ownedVehicles,
  cash,
  gold,
  loadout,
  garageCameraPreset,
  onSelectVehicle,
  onBuyVehicle,
  onUpdateLoadout,
  onSelectCameraPreset,
  onBack,
  onDeploy,
}: GarageScreenProps) {
  const active = CAR_BRANDS.find((c) => c.id === selectedVehicle) ?? CAR_BRANDS[0];
  const ownsActive = ownedVehicles.includes(active.id);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex items-stretch justify-between p-2.5 sm:p-4">
      {/* Left minimal badge so the 3D car showroom stays wide open */}
      <div className="flex flex-col justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-stone-700/80 bg-stone-950/84 px-3 py-1.5">
          <button
            type="button"
            onClick={onBack}
            className="rounded border border-stone-600 bg-stone-800 px-2 py-0.5 text-[10px] font-bold text-stone-200 hover:bg-stone-700"
          >
            Back
          </button>
          <div className="min-w-0">
            <div className="truncate text-xs font-black uppercase tracking-wider text-white">
              {active.name}
            </div>
            <div className="truncate text-[9px] text-stone-400">
              {active.brand} · {active.category} · Top {active.topSpeedKmh} km/h
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex w-fit items-center gap-1 rounded-lg border border-stone-700/80 bg-stone-950/84 p-1">
            {([['hero', 'Hero'], ['side', 'Side'], ['rear', 'Rear']] as Array<[GarageCameraPresetId, string]>).map(
              ([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectCameraPreset(id)}
                  className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                    garageCameraPreset === id
                      ? 'bg-amber-500 text-stone-950'
                      : 'text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  {label}
                </button>
              )
            )}
          </div>

          <div className="pointer-events-none w-fit rounded-lg bg-stone-950/70 px-2.5 py-1 text-[10px] text-stone-300">
            {active.length.toFixed(2)}m × {active.width.toFixed(2)}m × {active.height.toFixed(2)}m · {active.massKg} kg
          </div>
        </div>
      </div>

      {/* Right Garage Sidebar */}
      <div className="pointer-events-auto flex w-[245px] flex-col justify-between gap-2 overflow-y-auto rounded-xl border border-stone-700/75 bg-stone-950/88 p-2.5 text-stone-100 sm:w-[285px]">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
              Garage &amp; Showroom
            </span>
            <div className="flex gap-1.5 text-[10px] font-bold">
              <span className="rounded bg-emerald-950/90 px-1.5 py-0.5 text-emerald-300">
                ${cash.toLocaleString()}
              </span>
              <span className="rounded bg-amber-950/90 px-1.5 py-0.5 text-amber-300">
                {gold}G
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {CAR_BRANDS.map((car) => {
              const owned = ownedVehicles.includes(car.id);
              const isSel = car.id === selectedVehicle;
              return (
                <button
                  key={car.id}
                  type="button"
                  onClick={() => onSelectVehicle(car.id)}
                  className={`rounded-lg border p-1.5 text-left transition ${
                    isSel
                      ? 'border-amber-400 bg-amber-500/20'
                      : 'border-stone-700/80 bg-stone-900/75 hover:border-stone-500'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-white/40"
                      style={{ backgroundColor: car.colorHex }}
                    />
                    <span
                      className={`text-[9px] font-bold ${
                        owned ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {owned ? 'Owned' : car.currencyLabel}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-bold text-white">
                    {car.name}
                  </div>
                  <div className="text-[9px] text-stone-400">
                    {car.category} · {car.topSpeedKmh} km/h
                  </div>
                </button>
              );
            })}
          </div>

          {!ownsActive && (
            <div className="flex gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/25 p-1.5">
              {active.cashPrice > 0 && (
                <button
                  type="button"
                  disabled={cash < active.cashPrice}
                  onClick={() => onBuyVehicle(active.id, false)}
                  className="flex-1 rounded bg-emerald-600 py-1.5 text-[10px] font-black text-white hover:bg-emerald-500 disabled:bg-stone-800 disabled:text-stone-500"
                >
                  Buy ${active.cashPrice.toLocaleString()}
                </button>
              )}
              {active.goldPrice && (
                <button
                  type="button"
                  disabled={gold < active.goldPrice}
                  onClick={() => onBuyVehicle(active.id, true)}
                  className="flex-1 rounded bg-amber-500 py-1.5 text-[10px] font-black text-stone-950 hover:bg-amber-400 disabled:bg-stone-800 disabled:text-stone-500"
                >
                  Buy {active.goldPrice}G
                </button>
              )}
            </div>
          )}

          <div className="space-y-1.5 border-t border-stone-800 pt-2">
            <div>
              <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-stone-400">
                Paint Finish
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['factory', 'Clean'],
                    ['sunbleached', 'Matte'],
                    ['gunmetal', 'Steel'],
                    ['rust', 'Weathered'],
                  ] as Array<[PaintWearId, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateLoadout({ paintWear: id })}
                    className={`rounded py-1 text-[9px] font-bold ${
                      loadout.paintWear === id
                        ? 'bg-amber-500 text-stone-950'
                        : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-stone-400">
                Wasteland Decals
              </div>
              <div className="grid grid-cols-5 gap-1">
                {DECAL_OPTIONS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onUpdateLoadout({ decal: d.id })}
                    className={`rounded py-1 text-[8px] font-bold ${
                      loadout.decal === d.id
                        ? 'bg-amber-500 text-stone-950'
                        : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-stone-400">
                Armor Plating Tier
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['lightweight', 'Light'],
                    ['reinforced', 'Mid'],
                    ['heavy', 'Heavy'],
                    ['warlord', 'Warlord'],
                  ] as Array<[ArmorTierId, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateLoadout({ armorPlates: id })}
                    className={`rounded py-1 text-[8.5px] font-bold ${
                      loadout.armorPlates === id
                        ? 'bg-sky-500 text-stone-950'
                        : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-stone-400">
                Nitro Boost System
              </div>
              <div className="grid grid-cols-3 gap-1">
                {NITRO_OPTIONS.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onUpdateLoadout({ nitroTier: n.id })}
                    className={`rounded py-1 text-[9px] font-bold ${
                      loadout.nitroTier === n.id
                        ? 'bg-orange-500 text-stone-950'
                        : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                    }`}
                  >
                    {n.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-stone-400">
                Tires
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['allterrain', 'All-Terrain'],
                    ['dunepaddle', 'Off-Road'],
                    ['rallyslick', 'Street'],
                  ] as Array<[TireTreadId, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateLoadout({ tireTread: id })}
                    className={`rounded py-1 text-[9px] font-bold ${
                      loadout.tireTread === id
                        ? 'bg-emerald-500 text-stone-950'
                        : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={!ownsActive}
          onClick={onDeploy}
          className="w-full rounded-lg bg-amber-500 py-2 text-xs font-black uppercase tracking-wider text-stone-950 shadow hover:bg-amber-400 disabled:bg-stone-800 disabled:text-stone-500"
        >
          {ownsActive ? 'Deploy to World' : 'Buy Car to Deploy'}
        </button>
      </div>
    </div>
  );
}
