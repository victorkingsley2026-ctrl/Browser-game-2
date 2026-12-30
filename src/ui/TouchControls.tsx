import { useEffect, useRef, useState } from 'react';
import type {
  ActiveVehicleKind,
  CameraMode,
  ControlSettings,
  PlayerControlMode,
  PlayerLoadoutState,
  VehicleSeat,
} from '../game/types';
import { WEAPON_CATALOG } from '../game/catalog';

export interface TouchControlsProps {
  visible: boolean;
  controlMode: PlayerControlMode;
  activeVehicleKind: ActiveVehicleKind;
  vehicleSeat: VehicleSeat;
  seatIndex: number;
  speedKmh: number;
  fuel: number;
  autoDrive: boolean;
  crouching: boolean;
  prone: boolean;
  cameraMode: CameraMode;
  weaponLoadout: PlayerLoadoutState;
  settings: ControlSettings;
  nearVehicle: boolean;
  nearStore: boolean;
  nearGarage: boolean;
  nearTeammateHeal: string | null;
  nearInteractNpc: string | null;
  onDriveInput: (partial: {
    throttle?: number;
    brake?: number;
    steerLeft?: number;
    steerRight?: number;
    boost?: boolean;
  }) => void;
  onFootMove: (x: number, y: number, sprint: boolean) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFire: (active: boolean) => void;
  onAimToggle: () => void;
  onReload: () => void;
  onJump: () => void;
  onCrouch: () => void;
  onProne: () => void;
  onInteract: () => void;
  onCycleCamera: () => void;
  onToggleVehicle: () => void;
  onSwitchSeat: (index?: number) => void;
  onToggleAutoDrive: () => void;
  onHorn: (active: boolean) => void;
  onGrenade: () => void;
  onHealAlly: () => void;
  onTalkNpc: () => void;
  onSelectWeaponSlot: (slot: 'primary0' | 'primary1' | 'pistol' | 'knife' | 'grenade') => void;
  onOpenStore: () => void;
  onOpenGarage: () => void;
  onOpenSettings: () => void;
  onSquadOrder: () => void;
  editingLayout?: boolean;
  onUpdateLayoutOffsets?: (partial: Partial<ControlSettings>) => void;
  onFinishLayoutEdit?: () => void;
}

interface SlotPos {
  xPct: number;
  yPct: number;
  scale?: number;
}

type LayoutMap = Record<string, SlotPos>;

interface SavedHudLayouts {
  onfoot: LayoutMap;
  vehicle: LayoutMap;
  compactVehicle: boolean;
}

const LAYOUT_STORAGE_KEY = 'hud_button_layout_v1';

// Exact default coordinates mirroring the 3 reference mobile control screenshots:
//   On-Foot FPS -> Screenshot_20261230-142155.png
//   Car Driving -> Screenshot_20261230-142254.png
//   Light/Alt Vehicle -> Screenshot_20261230-142301.png
const DEFAULT_ONFOOT_LAYOUT: LayoutMap = {
  coverWall: { xPct: 8, yPct: 16, scale: 1.0 },
  peekLeft: { xPct: 7, yPct: 40, scale: 1.0 },
  peekRight: { xPct: 20, yPct: 42, scale: 1.0 },
  sprintLock: { xPct: 13.5, yPct: 50, scale: 1.0 },
  joystick: { xPct: 13.5, yPct: 80, scale: 1.0 },
  backpack: { xPct: 3.5, yPct: 72, scale: 0.9 },
  fireLeft: { xPct: 30, yPct: 52, scale: 1.0 },
  pistolSlot: { xPct: 28, yPct: 75, scale: 1.0 },
  fragLeft: { xPct: 35.5, yPct: 75, scale: 0.9 },
  primary0: { xPct: 30.5, yPct: 91, scale: 1.0 },
  scopeBig: { xPct: 76, yPct: 19, scale: 1.0 },
  settingsGear: { xPct: 84.5, yPct: 14, scale: 0.85 },
  camToggle: { xPct: 88.5, yPct: 14, scale: 0.9 },
  squadIcon: { xPct: 81.5, yPct: 34, scale: 0.9 },
  optScope: { xPct: 86.5, yPct: 35, scale: 0.95 },
  weaponStack: { xPct: 94.5, yPct: 20, scale: 1.0 },
  fireRight: { xPct: 68.5, yPct: 53, scale: 1.0 },
  exitCar: { xPct: 82, yPct: 49, scale: 0.95 },
  enterCar: { xPct: 82, yPct: 68, scale: 1.0 },
  medkit: { xPct: 96, yPct: 40, scale: 0.9 },
  jump: { xPct: 95.5, yPct: 61, scale: 1.05 },
  crouch: { xPct: 81, yPct: 87, scale: 1.05 },
  prone: { xPct: 93, yPct: 89, scale: 0.95 },
  reload: { xPct: 71.5, yPct: 76, scale: 1.0 },
  fragRight: { xPct: 62.5, yPct: 77, scale: 0.9 },
  primary1: { xPct: 65, yPct: 91, scale: 1.0 },
};

const DEFAULT_VEHICLE_LAYOUT: LayoutMap = {
  settingsGear: { xPct: 82.5, yPct: 7, scale: 0.9 },
  camToggle: { xPct: 80.5, yPct: 23, scale: 0.95 },
  fuelGauge: { xPct: 81.5, yPct: 34, scale: 0.95 },
  exitCar: { xPct: 88, yPct: 43, scale: 1.0 },
  squadIcon: { xPct: 96, yPct: 44, scale: 0.9 },
  boost: { xPct: 4.5, yPct: 42, scale: 0.95 },
  autoDrive: { xPct: 7.5, yPct: 64, scale: 1.0 },
  steerLeft: { xPct: 9, yPct: 86, scale: 1.05 },
  steerRight: { xPct: 19.5, yPct: 86, scale: 1.05 },
  speedometer: { xPct: 28, yPct: 66, scale: 1.0 },
  seatGrid: { xPct: 68.5, yPct: 46, scale: 1.0 },
  horn: { xPct: 73, yPct: 64, scale: 1.0 },
  gas: { xPct: 87, yPct: 63, scale: 1.08 },
  reverse: { xPct: 87, yPct: 87, scale: 1.08 },
  brakePedal: { xPct: 96, yPct: 72, scale: 1.0 },
};

function loadLayouts(): SavedHudLayouts {
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) {
      return {
        onfoot: { ...DEFAULT_ONFOOT_LAYOUT },
        vehicle: { ...DEFAULT_VEHICLE_LAYOUT },
        compactVehicle: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedHudLayouts>;
    return {
      onfoot: { ...DEFAULT_ONFOOT_LAYOUT, ...(parsed.onfoot ?? {}) },
      vehicle: { ...DEFAULT_VEHICLE_LAYOUT, ...(parsed.vehicle ?? {}) },
      compactVehicle: Boolean(parsed.compactVehicle),
    };
  } catch {
    return {
      onfoot: { ...DEFAULT_ONFOOT_LAYOUT },
      vehicle: { ...DEFAULT_VEHICLE_LAYOUT },
      compactVehicle: false,
    };
  }
}

function saveLayouts(data: SavedHudLayouts): void {
  try {
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage limits
  }
}

// Translucent dark-slate circular styling matching the 3 attached screenshots (NO backdrop-blur over WebGL!)
const BTN_GLASS =
  'pointer-events-auto flex items-center justify-center rounded-full border border-white/55 bg-[#0c2738]/70 text-white active:scale-95 active:border-amber-300 active:text-amber-200 select-none touch-none shadow-[0_2px_8px_rgba(0,0,0,0.45)]';

const BTN_ACTIVE =
  'border-amber-400 bg-amber-500/35 text-amber-200';

// Crisp Analog Speedometer Gauge (matching Screenshot 2)
function AnalogSpeedometer({ speedKmh }: { speedKmh: number }) {
  const maxDial = 120;
  // Scale high-speed supercars smoothly so dial reads 0..120 (or real speed readout below)
  const ratio = Math.max(0, Math.min(1, speedKmh / maxDial));
  const needleDeg = -135 + ratio * 270;
  const ticks = [0, 20, 40, 60, 80, 100, 120];

  return (
    <div className="relative h-24 w-24 rounded-full border-2 border-slate-400/70 bg-[#101820]/88 shadow-xl">
      <svg viewBox="0 0 100 100" className="h-full w-full">
        {/* Minor tick arc */}
        {Array.from({ length: 25 }).map((_, i) => {
          const deg = -135 + (i / 24) * 270;
          const isMajor = i % 4 === 0;
          const rad = ((deg - 90) * Math.PI) / 180;
          const r1 = isMajor ? 36 : 40;
          const r2 = 44;
          return (
            <line
              key={i}
              x1={50 + Math.cos(rad) * r1}
              y1={50 + Math.sin(rad) * r1}
              x2={50 + Math.cos(rad) * r2}
              y2={50 + Math.sin(rad) * r2}
              stroke={i >= 20 ? '#ef4444' : '#e2e8f0'}
              strokeWidth={isMajor ? 2 : 1}
            />
          );
        })}
        {/* Numeric Labels */}
        {ticks.map((val) => {
          const deg = -135 + (val / 120) * 270;
          const rad = ((deg - 90) * Math.PI) / 180;
          return (
            <text
              key={val}
              x={50 + Math.cos(rad) * 27}
              y={50 + Math.sin(rad) * 27 + 2.5}
              fill="#e2e8f0"
              fontSize="7.2"
              fontWeight="700"
              textAnchor="middle"
            >
              {val}
            </text>
          );
        })}
        {/* Live Rotating Needle */}
        <g transform={`rotate(${needleDeg} 50 50)`}>
          <polygon points="48.5,52 51.5,52 50,15" fill="#f59e0b" />
        </g>
        <circle cx="50" cy="50" r="5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.6" />
      </svg>
      <div className="pointer-events-none absolute inset-x-0 bottom-2 text-center font-mono text-[10px] font-black leading-none text-amber-300">
        {Math.round(speedKmh)} <span className="text-[6px] text-slate-300">KM/H</span>
      </div>
    </div>
  );
}

// Angled glowing bullet trigger SVG (exact match to Screenshot 1 left/right Fire buttons)
function BulletIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
      <g transform="rotate(-45 18 18)">
        <path
          d="M14 5C14 5 18 0 22 5V16H14V5Z"
          fill="#fffdf5"
          stroke="#f59e0b"
          strokeWidth="0.9"
        />
        <rect x="13.5" y="17" width="9" height="12" rx="1" fill="#fef9c3" />
        <rect x="13.5" y="29" width="9" height="2.4" rx="0.6" fill="#fde68a" />
      </g>
    </svg>
  );
}

export function TouchControls({
  visible,
  controlMode,
  activeVehicleKind,
  vehicleSeat,
  seatIndex,
  speedKmh,
  fuel,
  autoDrive,
  crouching,
  prone,
  cameraMode,
  weaponLoadout,
  settings,
  nearVehicle,
  nearStore,
  nearGarage,
  nearTeammateHeal,
  nearInteractNpc,
  onDriveInput,
  onFootMove,
  onLookDelta,
  onFire,
  onAimToggle,
  onReload,
  onJump,
  onCrouch,
  onProne,
  onInteract,
  onCycleCamera,
  onToggleVehicle,
  onSwitchSeat,
  onToggleAutoDrive,
  onHorn,
  onGrenade,
  onHealAlly,
  onTalkNpc,
  onSelectWeaponSlot,
  onOpenStore,
  onOpenGarage,
  onOpenSettings,
  onSquadOrder,
  editingLayout = false,
  onUpdateLayoutOffsets,
  onFinishLayoutEdit,
}: TouchControlsProps) {
  const [layouts, setLayouts] = useState<SavedHudLayouts>(() => loadLayouts());
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Layout ready');
  const [joyVec, setJoyVec] = useState({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState(false);

  const joyOrigin = useRef<{ x: number; y: number } | null>(null);
  const joyTouchId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number } | null>(null);
  const lookTouchId = useRef<number | null>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origXPct: number;
    origYPct: number;
  } | null>(null);

  useEffect(() => {
    if (editingLayout) {
      setStatusMsg('Drag any button to reposition · Saved locally');
    }
  }, [editingLayout]);

  if (!visible && !editingLayout) return null;

  const isOnFoot = controlMode === 'onfoot';
  const modeKey: 'onfoot' | 'vehicle' = isOnFoot ? 'onfoot' : 'vehicle';
  const currentMap = layouts[modeKey];
  const baseOpacity = editingLayout ? Math.max(0.92, settings.buttonOpacity) : settings.buttonOpacity;
  const gScale = settings.buttonScale;
  const joySize = Math.round(108 * settings.joystickScale);

  const getSlot = (id: string): SlotPos => {
    const def = isOnFoot ? DEFAULT_ONFOOT_LAYOUT[id] : DEFAULT_VEHICLE_LAYOUT[id];
    return currentMap[id] ?? def ?? { xPct: 50, yPct: 50, scale: 1 };
  };

  const slotStyle = (id: string): React.CSSProperties => {
    const s = getSlot(id);
    const totalScale = (s.scale ?? 1) * gScale;
    return {
      left: `${s.xPct}%`,
      top: `${s.yPct}%`,
      transform: `translate(-50%, -50%) scale(${totalScale.toFixed(2)})`,
    };
  };

  const startSlotDrag = (id: string, e: React.PointerEvent) => {
    if (!editingLayout) return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedSlotId(id);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const slot = getSlot(id);
    dragRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      origXPct: slot.xPct,
      origYPct: slot.yPct,
    };
  };

  const moveSlotDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || !editingLayout) return;
    e.stopPropagation();
    const dxPct = ((e.clientX - d.startX) / Math.max(320, window.innerWidth)) * 100;
    const dyPct = ((e.clientY - d.startY) / Math.max(240, window.innerHeight)) * 100;
    const nextX = Math.max(3, Math.min(97, +(d.origXPct + dxPct).toFixed(2)));
    const nextY = Math.max(4, Math.min(96, +(d.origYPct + dyPct).toFixed(2)));
    setLayouts((prev) => ({
      ...prev,
      [modeKey]: {
        ...prev[modeKey],
        [d.id]: { ...getSlot(d.id), xPct: nextX, yPct: nextY },
      },
    }));
  };

  const endSlotDrag = () => {
    dragRef.current = null;
  };

  const wrapClass = (id: string) =>
    `absolute pointer-events-auto ${
      editingLayout
        ? selectedSlotId === id
          ? 'cursor-move z-40 rounded-lg ring-2 ring-amber-400 ring-offset-1 ring-offset-transparent'
          : 'cursor-move z-30 rounded-lg ring-1 ring-dashed ring-sky-300/65'
        : ''
    }`;

  const renderSlot = (id: string, node: React.ReactNode) => (
    <div
      key={id}
      style={slotStyle(id)}
      className={wrapClass(id)}
      onPointerDown={(e) => startSlotDrag(id, e)}
      onPointerMove={moveSlotDrag}
      onPointerUp={endSlotDrag}
      onPointerCancel={endSlotDrag}
    >
      <div className={editingLayout ? 'pointer-events-none' : ''}>{node}</div>
    </div>
  );

  const findTouch = (list: React.TouchList, id: number | null): React.Touch | null => {
    if (id === null) return null;
    for (let i = 0; i < list.length; i++) {
      if (list[i].identifier === id) return list[i];
    }
    return null;
  };

  const handleJoyStart = (e: React.TouchEvent) => {
    if (editingLayout || joyTouchId.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    joyTouchId.current = t.identifier;
    joyOrigin.current = { x: t.clientX, y: t.clientY };
  };
  const handleJoyMove = (e: React.TouchEvent) => {
    if (editingLayout || !joyOrigin.current) return;
    const t = findTouch(e.touches, joyTouchId.current);
    if (!t) return;
    const maxR = joySize * 0.42;
    const dx = Math.max(-maxR, Math.min(maxR, (t.clientX - joyOrigin.current.x) * settings.touchSensitivity));
    const dy = Math.max(-maxR, Math.min(maxR, (t.clientY - joyOrigin.current.y) * settings.touchSensitivity));
    const nx = dx / maxR;
    const ny = dy / maxR;
    setJoyVec({ x: dx, y: dy });
    onFootMove(nx, -ny, sprintLocked || Math.hypot(nx, ny) > 0.78);
  };
  const handleJoyEnd = (e: React.TouchEvent) => {
    if (joyTouchId.current !== null) {
      let ended = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === joyTouchId.current) ended = true;
      }
      if (!ended) return;
    }
    joyTouchId.current = null;
    joyOrigin.current = null;
    setJoyVec({ x: 0, y: 0 });
    onFootMove(0, 0, false);
  };

  const handleSave = () => {
    saveLayouts(layouts);
    setStatusMsg('Saved to device storage');
    setTimeout(() => setStatusMsg('Layout ready'), 2200);
  };

  const handleReset = () => {
    const next: SavedHudLayouts = {
      ...layouts,
      [modeKey]: isOnFoot ? { ...DEFAULT_ONFOOT_LAYOUT } : { ...DEFAULT_VEHICLE_LAYOUT },
    };
    setLayouts(next);
    saveLayouts(next);
    setSelectedSlotId(null);
    setStatusMsg(`Reset ${isOnFoot ? 'On-Foot' : 'Vehicle'} controls`);
  };

  const selectedScale = selectedSlotId ? (getSlot(selectedSlotId).scale ?? 1) : 1;

  const prim0 = weaponLoadout.primarySlots[0];
  const prim1 = weaponLoadout.primarySlots[1];
  const pistol = weaponLoadout.pistolSlot;

  const isCompactDrive =
    layouts.compactVehicle || activeVehicleKind === 'boat' || activeVehicleKind === 'jet' || activeVehicleKind === 'plane';

  return (
    <div className="pointer-events-none fixed inset-0 z-20" style={{ opacity: baseOpacity }}>
      {/* Right-half touch drag area for smooth multitouch camera look */}
      {!editingLayout && (
        <div
          className="pointer-events-auto absolute right-0 top-14 bottom-24 w-[48%] touch-none"
          onTouchStart={(e) => {
            if (lookTouchId.current !== null) return;
            const t = e.changedTouches[0];
            if (!t) return;
            lookTouchId.current = t.identifier;
            lookLast.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchMove={(e) => {
            if (!lookLast.current) return;
            const t = findTouch(e.touches, lookTouchId.current);
            if (!t) return;
            const dx = (t.clientX - lookLast.current.x) * settings.touchSensitivity;
            const dy = (t.clientY - lookLast.current.y) * settings.touchSensitivity;
            lookLast.current = { x: t.clientX, y: t.clientY };
            onLookDelta(dx, dy);
          }}
          onTouchEnd={(e) => {
            if (lookTouchId.current !== null) {
              let ended = false;
              for (let i = 0; i < e.changedTouches.length; i++) {
                if (e.changedTouches[i].identifier === lookTouchId.current) ended = true;
              }
              if (!ended) return;
            }
            lookTouchId.current = null;
            lookLast.current = null;
          }}
          onTouchCancel={() => {
            lookTouchId.current = null;
            lookLast.current = null;
          }}
        />
      )}

      {/* TOP-CENTER HUD CUSTOMIZER BAR (Exact Match to Attached Screenshots: Close | Save | Reset + More file option) */}
      {editingLayout && (
        <div className="pointer-events-auto fixed top-1.5 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-1">
          <div className="rounded-lg border border-slate-500/80 bg-[#1c2329]/95 p-1.5 shadow-2xl">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onFinishLayoutEdit?.()}
                className="rounded bg-[#313a42] px-4 py-1 text-[11px] font-bold text-white hover:bg-slate-600"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="rounded bg-[#313a42] px-4 py-1 text-[11px] font-bold text-amber-300 hover:bg-slate-600"
              >
                Save
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="rounded bg-[#313a42] px-4 py-1 text-[11px] font-bold text-rose-300 hover:bg-slate-600"
              >
                Reset
              </button>
            </div>
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className="mt-1 w-full rounded bg-[#2b333a] py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-slate-600"
            >
              More file option {moreOpen ? '▲' : '▼'}
            </button>

            {moreOpen && (
              <div className="mt-1.5 grid w-64 gap-1.5 border-t border-slate-600 pt-1.5 text-[10px] text-slate-200">
                <label className="flex items-center justify-between gap-2">
                  <span>Button Size ({selectedSlotId ? selectedSlotId : 'global'})</span>
                  <input
                    type="range"
                    min="0.65"
                    max="1.45"
                    step="0.05"
                    value={selectedSlotId ? selectedScale : settings.buttonScale}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (selectedSlotId) {
                        setLayouts((prev) => ({
                          ...prev,
                          [modeKey]: {
                            ...prev[modeKey],
                            [selectedSlotId]: { ...getSlot(selectedSlotId), scale: val },
                          },
                        }));
                      } else {
                        onUpdateLayoutOffsets?.({ buttonScale: val });
                      }
                    }}
                    className="w-28 accent-amber-400"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span>Control Opacity</span>
                  <input
                    type="range"
                    min="0.25"
                    max="1"
                    step="0.05"
                    value={settings.buttonOpacity}
                    onChange={(e) =>
                      onUpdateLayoutOffsets?.({ buttonOpacity: parseFloat(e.target.value) })
                    }
                    className="w-28 accent-amber-400"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span>Joystick Size</span>
                  <input
                    type="range"
                    min="0.8"
                    max="1.4"
                    step="0.05"
                    value={settings.joystickScale}
                    onChange={(e) =>
                      onUpdateLayoutOffsets?.({ joystickScale: parseFloat(e.target.value) })
                    }
                    className="w-28 accent-amber-400"
                  />
                </label>
                <div className="flex items-center justify-between gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...layouts, compactVehicle: !layouts.compactVehicle };
                      setLayouts(next);
                      saveLayouts(next);
                    }}
                    className={`flex-1 rounded px-2 py-1 text-[9px] font-bold uppercase ${
                      layouts.compactVehicle ? 'bg-amber-500 text-stone-950' : 'bg-slate-700 text-white'
                    }`}
                  >
                    {layouts.compactVehicle ? 'Compact Drive: ON' : 'Full Car Drive'}
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="rounded bg-[#0d1419]/90 px-4 py-0.5 text-[10px] font-semibold text-slate-100 shadow">
            {statusMsg}
          </div>
        </div>
      )}

      {/* ==================== ON-FOOT FPS LAYOUT (Screenshot 1) ==================== */}
      {isOnFoot ? (
        <>
          {/* Cover / Wall Shield icon top-left */}
          {renderSlot(
            'coverWall',
            <button
              type="button"
              onClick={onCrouch}
              className={`${BTN_GLASS} h-14 w-14`}
              aria-label="Cover"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="3" y="4" width="18" height="16" rx="1.5" />
                <path d="M3 9h18M3 15h18M9 4v5M15 9v6M9 15v5" />
              </svg>
            </button>
          )}

          {/* Peek Left & Peek Right icons */}
          {renderSlot(
            'peekLeft',
            <button
              type="button"
              onClick={() => onLookDelta(-24, 0)}
              className={`${BTN_GLASS} h-11 w-11`}
              aria-label="Peek Left"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <path d="M10 6a2 2 0 1 1 4 0 2 2 0 0 1-4 0zm-2 5l4-2 3 2v4h-2l-1 6h-2l-1-6H8v-4z" transform="rotate(-14 12 12)" />
              </svg>
            </button>
          )}
          {renderSlot(
            'peekRight',
            <button
              type="button"
              onClick={() => onLookDelta(24, 0)}
              className={`${BTN_GLASS} h-11 w-11`}
              aria-label="Peek Right"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <path d="M10 6a2 2 0 1 1 4 0 2 2 0 0 1-4 0zm-2 5l4-2 3 2v4h-2l-1 6h-2l-1-6H8v-4z" transform="rotate(14 12 12)" />
              </svg>
            </button>
          )}

          {/* Sprint Lock with vertical guide line to joystick */}
          {renderSlot(
            'sprintLock',
            <div className="relative flex flex-col items-center">
              <button
                type="button"
                onClick={() => setSprintLocked((v) => !v)}
                className={`${BTN_GLASS} h-10 w-10 ${sprintLocked ? BTN_ACTIVE : ''}`}
                aria-label="Sprint Lock"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="15" cy="4" r="2" />
                  <path d="M9 11l3-3 4 2 3-1M11 10l-2 5 4 2 1 4M9 15l-4 3" />
                </svg>
              </button>
              <div className="h-12 w-[1.5px] bg-white/35" />
            </div>
          )}

          {/* Floating Left Joystick */}
          {renderSlot(
            'joystick',
            <div
              className="pointer-events-auto relative flex items-center justify-center rounded-full border border-white/45 bg-[#0c2738]/40 touch-none"
              style={{ width: joySize, height: joySize }}
              onTouchStart={handleJoyStart}
              onTouchMove={handleJoyMove}
              onTouchEnd={handleJoyEnd}
              onTouchCancel={handleJoyEnd}
            >
              <div
                className="h-10 w-10 rounded-full border-2 border-white/85 bg-white/30"
                style={{ transform: `translate(${joyVec.x}px, ${joyVec.y}px)` }}
              />
            </div>
          )}

          {/* Backpack icon */}
          {renderSlot(
            'backpack',
            <button
              type="button"
              onClick={onOpenStore}
              className={`${BTN_GLASS} h-9 w-9 border-amber-400/70`}
              aria-label="Gear & Store"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#facc15" strokeWidth="2">
                <path d="M8 7V5a4 4 0 0 1 8 0v2M5 9a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V9z" />
                <path d="M9 13h6" />
              </svg>
            </button>
          )}

          {/* Left Fire Trigger (Glowing bullet icon) */}
          {renderSlot(
            'fireLeft',
            <button
              type="button"
              className={`${BTN_GLASS} h-16 w-16`}
              onTouchStart={(e) => {
                e.preventDefault();
                onFire(true);
              }}
              onTouchEnd={() => onFire(false)}
              onTouchCancel={() => onFire(false)}
              onMouseDown={() => onFire(true)}
              onMouseUp={() => onFire(false)}
              aria-label="Left Fire"
            >
              <BulletIcon size={34} />
            </button>
          )}

          {/* Pistol Card */}
          {renderSlot(
            'pistolSlot',
            <button
              type="button"
              onClick={() => onSelectWeaponSlot('pistol')}
              className={`pointer-events-auto flex h-12 w-16 flex-col items-center justify-center rounded-md border px-1 text-[8px] font-black uppercase ${
                weaponLoadout.activeSlot === 'pistol'
                  ? 'border-amber-400 bg-amber-500/30 text-amber-200'
                  : 'border-white/35 bg-[#0c2738]/65 text-white/90'
              }`}
            >
              <span>{pistol ? WEAPON_CATALOG[pistol.id].shortName : 'G17'}</span>
              <span className="font-mono text-[7.5px] text-slate-300">
                {pistol ? `${pistol.ammo}/${pistol.reserve}` : '-/-'}
              </span>
            </button>
          )}

          {/* Frag left icon */}
          {renderSlot(
            'fragLeft',
            <button
              type="button"
              onClick={onGrenade}
              className={`${BTN_GLASS} h-9 w-9 border-rose-400/70`}
              aria-label="Frag"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#fca5a5" stroke="#7f1d1d" strokeWidth="1.2">
                <circle cx="12" cy="14" r="6" />
                <path d="M10 8V5h4v3" />
              </svg>
            </button>
          )}

          {/* Primary Gun 1 Card */}
          {renderSlot(
            'primary0',
            <button
              type="button"
              onClick={() => onSelectWeaponSlot('primary0')}
              className={`pointer-events-auto flex h-10 w-28 items-center justify-between rounded-md border px-2 text-[9px] font-black uppercase ${
                weaponLoadout.activeSlot === 'primary0'
                  ? 'border-amber-400 bg-amber-500/30 text-amber-200'
                  : 'border-white/35 bg-[#0c2738]/68 text-white'
              }`}
            >
              <span>{prim0 ? WEAPON_CATALOG[prim0.id].shortName : 'AK-47'}</span>
              <span className="font-mono text-[8px] text-slate-200">
                {prim0 ? `${prim0.ammo}/${prim0.reserve}` : '-/-'}
              </span>
            </button>
          )}

          {/* Top-Right Large ADS / Scope Crosshair */}
          {renderSlot(
            'scopeBig',
            <button
              type="button"
              onClick={onAimToggle}
              className={`${BTN_GLASS} h-20 w-20`}
              aria-label="Scope ADS"
            >
              <svg width="52" height="52" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4">
                <circle cx="24" cy="24" r="16" />
                <circle cx="24" cy="24" r="3" />
                <path d="M24 2v12M24 34v12M2 24h12M34 24h12" />
              </svg>
            </button>
          )}

          {/* Settings Gear */}
          {renderSlot(
            'settingsGear',
            <button
              type="button"
              onClick={onOpenSettings}
              className={`${BTN_GLASS} h-8 w-8 rounded-md`}
              aria-label="Settings"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12" />
              </svg>
            </button>
          )}

          {/* TP/FP Camera Toggle */}
          {renderSlot(
            'camToggle',
            <button
              type="button"
              onClick={onCycleCamera}
              className={`${BTN_GLASS} h-9 w-9 flex-col rounded-md`}
              aria-label="Camera TP/FP"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="3" />
              </svg>
              <span className="text-[6.5px] font-black leading-none">
                {cameraMode === 'hood' ? 'FP' : 'TP'}
              </span>
            </button>
          )}

          {/* Squad Icon */}
          {renderSlot(
            'squadIcon',
            <button
              type="button"
              onClick={onSquadOrder}
              className={`${BTN_GLASS} h-9 w-9 rounded-md`}
              aria-label="Squad Order"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="9" cy="7" r="3" />
                <circle cx="16" cy="8" r="2.5" />
                <path d="M3 20c0-3 2.5-5 6-5s6 2 6 5M15 15c2.5 0 5 1.5 5 5" />
              </svg>
            </button>
          )}

          {/* Optics Quick Toggle */}
          {renderSlot(
            'optScope',
            <button
              type="button"
              onClick={onAimToggle}
              className={`${BTN_GLASS} h-10 w-10 rounded-md`}
              aria-label="Toggle Sight"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="10" r="6" />
                <path d="M9 18h6M12 16v4M12 7v6M9 10h6" />
              </svg>
            </button>
          )}

          {/* Vertical Weapon Stack Top-Right */}
          {renderSlot(
            'weaponStack',
            <div className="pointer-events-auto flex flex-col gap-1">
              {(['primary0', 'primary1', 'pistol', 'knife'] as const).map((slot, idx) => {
                const label =
                  slot === 'primary0'
                    ? prim0 ? WEAPON_CATALOG[prim0.id].shortName : 'M4A1'
                    : slot === 'primary1'
                    ? prim1 ? WEAPON_CATALOG[prim1.id].shortName : 'AK-47'
                    : slot === 'pistol'
                    ? pistol ? WEAPON_CATALOG[pistol.id].shortName : 'G17'
                    : 'Knife';
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => onSelectWeaponSlot(slot)}
                    className={`rounded border px-1.5 py-0.5 text-[7.5px] font-black uppercase ${
                      weaponLoadout.activeSlot === slot
                        ? 'border-amber-400 bg-amber-500/35 text-amber-200'
                        : 'border-white/30 bg-[#0c2738]/72 text-amber-300'
                    }`}
                  >
                    {idx + 1} {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Right Large Fire Trigger */}
          {renderSlot(
            'fireRight',
            <button
              type="button"
              className={`${BTN_GLASS} h-[72px] w-[72px]`}
              onTouchStart={(e) => {
                e.preventDefault();
                onFire(true);
              }}
              onTouchEnd={() => onFire(false)}
              onTouchCancel={() => onFire(false)}
              onMouseDown={() => onFire(true)}
              onMouseUp={() => onFire(false)}
              aria-label="Right Fire"
            >
              <BulletIcon size={40} />
            </button>
          )}

          {/* Enter / Exit Vehicle Icons */}
          {renderSlot(
            'exitCar',
            <button
              type="button"
              onClick={onInteract}
              className={`${BTN_GLASS} h-10 w-10`}
              aria-label="Use / Exit"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M5 16l2-5h10l2 5M3 16h18v3H3z" />
                <path d="M12 10V3M9 6l3-3 3 3" />
              </svg>
            </button>
          )}
          {renderSlot(
            'enterCar',
            <button
              type="button"
              onClick={onToggleVehicle}
              className={`${BTN_GLASS} h-14 w-14 ${nearVehicle ? BTN_ACTIVE : ''}`}
              aria-label="Enter Vehicle"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 17l2-5h10l2 5M3 17h18v3H3z" />
                <path d="M12 3v7M9 7l3 3 3-3" />
              </svg>
            </button>
          )}

          {/* Medkit / Heal */}
          {renderSlot(
            'medkit',
            <button
              type="button"
              onClick={onHealAlly}
              className={`${BTN_GLASS} h-11 w-11 ${nearTeammateHeal ? BTN_ACTIVE : ''}`}
              aria-label="Medkit / Heal"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.2">
                <rect x="4" y="6" width="16" height="14" rx="2" />
                <path d="M9 6V4h6v2" fill="none" stroke="#f8fafc" strokeWidth="2" />
                <path d="M12 10v6M9 13h6" stroke="#10b981" strokeWidth="2.4" />
              </svg>
            </button>
          )}

          {/* Jump */}
          {renderSlot(
            'jump',
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                onJump();
              }}
              onClick={onJump}
              className={`${BTN_GLASS} h-14 w-14`}
              aria-label="Jump"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="13" cy="4.5" r="2" />
                <path d="M9 9l4-1 5 2-1 2-3.5-1L11 14l4 3-1 5h-2l.5-4-3.5-2.5L7 19l-2-.5 3-6.5L10 9z" />
              </svg>
            </button>
          )}

          {/* Crouch */}
          {renderSlot(
            'crouch',
            <button
              type="button"
              onClick={onCrouch}
              className={`${BTN_GLASS} h-14 w-14 ${crouching ? BTN_ACTIVE : ''}`}
              aria-label="Crouch"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="11" cy="5.5" r="2" />
                <path d="M8 10l4-1 5 2v2h-4l-1 3 3 1-1 4h-2l.5-2.5L9 17l-1.5 3.5H5.5L8 14V10z" />
              </svg>
            </button>
          )}

          {/* Prone */}
          {renderSlot(
            'prone',
            <button
              type="button"
              onClick={onProne}
              className={`${BTN_GLASS} h-12 w-12 ${prone ? BTN_ACTIVE : ''}`}
              aria-label="Prone"
            >
              <svg width="28" height="20" viewBox="0 0 32 16" fill="currentColor">
                <circle cx="24" cy="6" r="2.2" />
                <path d="M4 11h16l3-2 4 2 2-1v2H4v-1z" />
                <path d="M22 9l6 0" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </button>
          )}

          {/* Reload (curved bullets icon) */}
          {renderSlot(
            'reload',
            <button
              type="button"
              onClick={onReload}
              className={`${BTN_GLASS} h-12 w-12`}
              aria-label="Reload"
            >
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 12a8 8 0 0 1 13.5-5.6L19 5M20 12a8 8 0 0 1-13.5 5.6L5 19" />
                <path d="M10 9v6M12 8v8M14 9v6" strokeWidth="2.1" />
              </svg>
            </button>
          )}

          {/* Frag Right */}
          {renderSlot(
            'fragRight',
            <button
              type="button"
              onClick={onGrenade}
              className={`${BTN_GLASS} h-11 w-11 rounded-md`}
              aria-label="Throw Grenade"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="#86a07b" stroke="#1e293b" strokeWidth="1.4">
                <ellipse cx="12" cy="14" rx="5.5" ry="6.5" />
                <path d="M9 7.5h6V5h-4zM14 5l3-1" />
                <line x1="7" y1="14" x2="17" y2="14" stroke="#facc15" strokeWidth="1.5" />
              </svg>
            </button>
          )}

          {/* Primary Gun 2 Card */}
          {renderSlot(
            'primary1',
            <button
              type="button"
              onClick={() => onSelectWeaponSlot('primary1')}
              className={`pointer-events-auto flex h-10 w-28 items-center justify-between rounded-md border px-2 text-[9px] font-black uppercase ${
                weaponLoadout.activeSlot === 'primary1'
                  ? 'border-amber-400 bg-amber-500/30 text-amber-200'
                  : 'border-white/35 bg-[#0c2738]/68 text-white'
              }`}
            >
              <span>{prim1 ? WEAPON_CATALOG[prim1.id].shortName : 'M4A1'}</span>
              <span className="font-mono text-[8px] text-slate-200">
                {prim1 ? `${prim1.ammo}/${prim1.reserve}` : '-/-'}
              </span>
            </button>
          )}
        </>
      ) : (
        /* ==================== CAR DRIVING & ALT VEHICLE LAYOUT (Screenshots 2 & 3) ==================== */
        <>
          {renderSlot(
            'settingsGear',
            <button
              type="button"
              onClick={onOpenSettings}
              className={`${BTN_GLASS} h-9 w-9 rounded-md`}
              aria-label="Settings"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12" />
              </svg>
            </button>
          )}

          {renderSlot(
            'camToggle',
            <button
              type="button"
              onClick={onCycleCamera}
              className={`${BTN_GLASS} h-10 w-10 flex-col rounded-md`}
              aria-label="Camera TP/FP"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="3" />
              </svg>
              <span className="text-[6.5px] font-black leading-none">
                {cameraMode === 'hood' ? 'FP' : 'TP'}
              </span>
            </button>
          )}

          {/* Fuel Jerrycan Indicator */}
          {!isCompactDrive &&
            renderSlot(
              'fuelGauge',
              <div className="pointer-events-auto flex flex-col items-center rounded-md border border-white/30 bg-[#0c2738]/75 px-1.5 py-1 text-white">
                <svg width="20" height="22" viewBox="0 0 24 24" fill={fuel < 25 ? '#f87171' : '#94a3b8'} stroke="#e2e8f0" strokeWidth="1.2">
                  <path d="M6 6h9l3 3v11H6V6z" />
                  <path d="M8 6V3h5v3M9 12l6 6M15 12l-6 6" />
                </svg>
                <span className="font-mono text-[8px] font-bold">{Math.round(fuel)}%</span>
              </div>
            )}

          {renderSlot(
            'exitCar',
            <button
              type="button"
              onClick={onToggleVehicle}
              className={`${BTN_GLASS} h-12 w-12`}
              aria-label="Exit Vehicle"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 17l2-5h10l2 5M3 17h18v3H3z" />
                <path d="M12 10V3M9 6l3-3 3 3" />
              </svg>
            </button>
          )}

          {renderSlot(
            'squadIcon',
            <button
              type="button"
              onClick={onSquadOrder}
              className={`${BTN_GLASS} h-10 w-10 rounded-md`}
              aria-label="Squad Order"
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="9" cy="7" r="3" />
                <circle cx="16" cy="8" r="2.5" />
                <path d="M3 20c0-3 2.5-5 6-5s6 2 6 5M15 15c2.5 0 5 1.5 5 5" />
              </svg>
            </button>
          )}

          {/* Boost / Speed Button (Left side) */}
          {renderSlot(
            'boost',
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                onDriveInput({ boost: true, throttle: 1 });
              }}
              onTouchEnd={() => onDriveInput({ boost: false, throttle: 0 })}
              onMouseDown={() => onDriveInput({ boost: true, throttle: 1 })}
              onMouseUp={() => onDriveInput({ boost: false, throttle: 0 })}
              className={`${BTN_GLASS} h-11 w-11`}
              aria-label="Boost"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" />
              </svg>
            </button>
          )}

          {/* Auto Drive Circular Toggle (Exact match to Screenshots 2 & 3) */}
          {renderSlot(
            'autoDrive',
            <button
              type="button"
              onClick={onToggleAutoDrive}
              className={`${BTN_GLASS} h-13 w-13 flex-col text-[10px] font-black leading-tight ${
                autoDrive ? BTN_ACTIVE : ''
              }`}
              style={{ width: 54, height: 54 }}
              aria-label="Auto Drive"
            >
              <span>Auto</span>
              <span>Drive</span>
            </button>
          )}

          {/* Side-by-Side Circular Steering Buttons (< and >) */}
          {renderSlot(
            'steerLeft',
            <button
              type="button"
              className={`${BTN_GLASS} h-16 w-16`}
              onTouchStart={(e) => {
                e.preventDefault();
                onDriveInput({ steerLeft: 1, steerRight: 0 });
              }}
              onTouchEnd={() => onDriveInput({ steerLeft: 0 })}
              onTouchCancel={() => onDriveInput({ steerLeft: 0 })}
              onMouseDown={() => onDriveInput({ steerLeft: 1, steerRight: 0 })}
              onMouseUp={() => onDriveInput({ steerLeft: 0 })}
              aria-label="Steer Left"
            >
              <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor">
                <path d="M20 10H10V6l-6 6 6 6v-4h10v-4z" />
              </svg>
            </button>
          )}
          {renderSlot(
            'steerRight',
            <button
              type="button"
              className={`${BTN_GLASS} h-16 w-16`}
              onTouchStart={(e) => {
                e.preventDefault();
                onDriveInput({ steerRight: 1, steerLeft: 0 });
              }}
              onTouchEnd={() => onDriveInput({ steerRight: 0 })}
              onTouchCancel={() => onDriveInput({ steerRight: 0 })}
              onMouseDown={() => onDriveInput({ steerRight: 1, steerLeft: 0 })}
              onMouseUp={() => onDriveInput({ steerRight: 0 })}
              aria-label="Steer Right"
            >
              <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor">
                <path d="M4 10h10V6l6 6-6 6v-4H4v-4z" />
              </svg>
            </button>
          )}

          {/* Analog Circular Speedometer (Screenshot 2) */}
          {!isCompactDrive && renderSlot('speedometer', <AnalogSpeedometer speedKmh={speedKmh} />)}

          {/* 2x2 Vehicle Seat Switcher Grid (Driver steering wheel amber + 3 passenger seats — Screenshot 2!) */}
          {!isCompactDrive &&
            renderSlot(
              'seatGrid',
              <div className="pointer-events-auto grid grid-cols-2 gap-0.5 rounded border border-slate-500/90 bg-slate-900/90 p-0.5 shadow-xl">
                {[0, 1, 2, 3].map((idx) => {
                  const active = (idx === 0 && vehicleSeat === 'driver') || (idx === seatIndex && vehicleSeat === 'passenger');
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSwitchSeat(idx)}
                      className={`flex h-9 w-9 items-center justify-center rounded-sm border ${
                        active
                          ? 'border-amber-300 bg-amber-600/85 text-stone-950'
                          : 'border-slate-500/60 bg-slate-600/65 text-slate-200 hover:bg-slate-500/80'
                      }`}
                      aria-label={idx === 0 ? 'Driver Seat' : `Passenger Seat ${idx}`}
                    >
                      {idx === 0 ? (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                          <circle cx="12" cy="12" r="8" />
                          <circle cx="12" cy="12" r="2" />
                          <path d="M4.5 11h15M12 14v6" />
                        </svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                          <rect x="7" y="4" width="10" height="10" rx="2" />
                          <path d="M5 14h14v5H5z" />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

          {/* Horn Button */}
          {renderSlot(
            'horn',
            <button
              type="button"
              className={`${BTN_GLASS} h-12 w-12`}
              onTouchStart={(e) => {
                e.preventDefault();
                onHorn(true);
              }}
              onTouchEnd={() => onHorn(false)}
              onMouseDown={() => onHorn(true)}
              onMouseUp={() => onHorn(false)}
              aria-label="Horn"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M3 10v4h4l6 4V6L7 10H3zm13.5 2a3.5 3.5 0 0 0-2-3.1v6.2a3.5 3.5 0 0 0 2-3.1z" />
              </svg>
            </button>
          )}

          {/* Stacked Gas (▲) & Reverse (▼) Pedals */}
          {renderSlot(
            'gas',
            <button
              type="button"
              className={`${BTN_GLASS} h-16 w-16`}
              onTouchStart={(e) => {
                e.preventDefault();
                onDriveInput({ throttle: 1, brake: 0 });
              }}
              onTouchEnd={() => onDriveInput({ throttle: 0 })}
              onTouchCancel={() => onDriveInput({ throttle: 0 })}
              onMouseDown={() => onDriveInput({ throttle: 1, brake: 0 })}
              onMouseUp={() => onDriveInput({ throttle: 0 })}
              aria-label="Accelerate"
            >
              <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 4l-6 6h4v10h4V10h4l-6-6z" />
              </svg>
            </button>
          )}
          {renderSlot(
            'reverse',
            <button
              type="button"
              className={`${BTN_GLASS} h-16 w-16`}
              onTouchStart={(e) => {
                e.preventDefault();
                onDriveInput({ brake: 1, throttle: 0 });
              }}
              onTouchEnd={() => onDriveInput({ brake: 0 })}
              onTouchCancel={() => onDriveInput({ brake: 0 })}
              onMouseDown={() => onDriveInput({ brake: 1, throttle: 0 })}
              onMouseUp={() => onDriveInput({ brake: 0 })}
              aria-label="Reverse"
            >
              <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor">
                <path d="M10 4h4v10h4l-6 6-6-6h4V4z" />
              </svg>
            </button>
          )}

          {/* Metallic Foot-Pedal Brake (far right — Screenshot 2!) */}
          {!isCompactDrive &&
            renderSlot(
              'brakePedal',
              <button
                type="button"
                className="pointer-events-auto flex h-16 w-12 flex-col items-center justify-center rounded-md border-2 border-slate-300/80 bg-gradient-to-b from-slate-300 via-slate-400 to-slate-500 p-1 shadow-xl active:scale-95"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onDriveInput({ brake: 1, throttle: 0 });
                }}
                onTouchEnd={() => onDriveInput({ brake: 0 })}
                onMouseDown={() => onDriveInput({ brake: 1, throttle: 0 })}
                onMouseUp={() => onDriveInput({ brake: 0 })}
                aria-label="Foot Brake Pedal"
              >
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="my-[2px] h-[3px] w-full rounded bg-slate-700/80" />
                ))}
              </button>
            )}
        </>
      )}

      {/* Contextual quick prompts when standing near NPC / Store / Garage */}
      {!editingLayout && (nearInteractNpc || nearStore || nearGarage) && (
        <div className="pointer-events-auto fixed top-16 left-1/2 flex -translate-x-1/2 items-center gap-2">
          {nearInteractNpc && (
            <button
              type="button"
              onClick={onTalkNpc}
              className="rounded-md border border-sky-400/75 bg-[#0c2738]/85 px-2.5 py-1 text-[10px] font-bold text-sky-200"
            >
              Talk {nearInteractNpc}
            </button>
          )}
          {nearStore && (
            <button
              type="button"
              onClick={onOpenStore}
              className="rounded-md border border-amber-400/75 bg-[#0c2738]/85 px-2.5 py-1 text-[10px] font-bold text-amber-200"
            >
              Store
            </button>
          )}
          {nearGarage && (
            <button
              type="button"
              onClick={onOpenGarage}
              className="rounded-md border border-sky-400/75 bg-[#0c2738]/85 px-2.5 py-1 text-[10px] font-bold text-sky-200"
            >
              Garage
            </button>
          )}
        </div>
      )}
    </div>
  );
}
