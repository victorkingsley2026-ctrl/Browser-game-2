import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Car,
  Crosshair,
  Flame,
  Hand,
  LogOut,
  Package,
  RefreshCw,
  RotateCcw,
  Shield,
  Zap,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { InputManager } from '../controls/inputManager';
import type { HudSnapshot, InputState } from '../game/types';

interface TouchControlsProps {
  input: InputManager | null;
  hud: HudSnapshot;
  onCamera: () => void;
  onToggleControlMode: () => void;
  onFire: () => void;
  onReload: () => void;
  onInteract: () => void;
  onCollect: () => void;
}

function DriveHoldButton({
  label,
  controlKey,
  input,
  opacity,
  className,
  children,
}: {
  label: string;
  controlKey: keyof InputState | 'reverse';
  input: InputManager | null;
  opacity: number;
  className: string;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState(false);

  const press = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setActive(true);
    input?.setTouchControl(controlKey, controlKey === 'boost' ? true : 1);
  };

  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setActive(false);
    input?.setTouchControl(controlKey, controlKey === 'boost' ? false : 0);
  };

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={press}
      onPointerMove={(e) => e.stopPropagation()}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      className={`pointer-events-auto flex select-none touch-none flex-col items-center justify-center border transition-colors ${className} ${
        active
          ? 'border-amber-400 text-amber-300'
          : 'border-[#f5efe6]/24 text-[#f5efe6]/92'
      }`}
      style={{
        opacity,
        backgroundColor: active
          ? 'rgba(217, 119, 6, 0.42)'
          : 'rgba(14, 11, 8, 0.68)',
      }}
    >
      {children}
    </button>
  );
}

function OnFootHoldButton({
  label,
  active,
  opacity = 1,
  onPress,
  onRelease,
  className,
  children,
}: {
  label: string;
  active?: boolean;
  opacity?: number;
  onPress: () => void;
  onRelease?: () => void;
  className: string;
  children: React.ReactNode;
}) {
  const [pressed, setPressed] = useState(false);
  const isLit = Boolean(active || pressed);

  const handleDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setPressed(true);
    onPress();
  };

  const handleUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setPressed(false);
    onRelease?.();
  };

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={handleDown}
      onPointerMove={(e) => e.stopPropagation()}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={handleUp}
      onContextMenu={(e) => e.preventDefault()}
      className={`pointer-events-auto flex select-none touch-none flex-col items-center justify-center border transition-colors ${className} ${
        isLit
          ? 'border-amber-400 text-amber-300'
          : 'border-[#f5efe6]/24 text-[#f5efe6]/92'
      }`}
      style={{
        opacity,
        backgroundColor: isLit
          ? 'rgba(217, 119, 6, 0.42)'
          : 'rgba(14, 11, 8, 0.68)',
      }}
    >
      {children}
    </button>
  );
}

function VirtualJoystick({
  input,
  scale,
  opacity,
}: {
  input: InputManager | null;
  scale: number;
  opacity: number;
}) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const maxRadius = 40 * scale;

  const updateFromEvent = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    input?.setJoystick(dx / maxRadius, -dy / maxRadius);
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    activePointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    updateFromEvent(e.clientX, e.clientY);
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateFromEvent(e.clientX, e.clientY);
  };

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    activePointerId.current = null;
    setKnob({ x: 0, y: 0 });
    input?.setJoystick(0, 0);
  };

  const baseSize = Math.round(116 * scale);
  const knobSize = Math.round(46 * scale);

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Movement joystick"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onLostPointerCapture={onUp}
      className="pointer-events-auto relative flex touch-none select-none items-center justify-center rounded-full border border-[#f5efe6]/28"
      style={{
        opacity,
        width: `${baseSize}px`,
        height: `${baseSize}px`,
        backgroundColor: 'rgba(14, 11, 8, 0.58)',
      }}
    >
      <div className="pointer-events-none absolute inset-4 rounded-full border border-[#f5efe6]/12" />
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[#f5efe6]/10" />
      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#f5efe6]/10" />
      <div
        className="pointer-events-none rounded-full border border-amber-400/80"
        style={{
          width: `${knobSize}px`,
          height: `${knobSize}px`,
          backgroundColor: 'rgba(217, 119, 6, 0.48)',
          transform: `translate(${knob.x}px, ${knob.y}px)`,
        }}
      />
    </div>
  );
}

function DrivingTouchControls({
  input,
  scale,
  opacity,
  onCamera,
  onToggleControlMode,
}: {
  input: InputManager | null;
  scale: number;
  opacity: number;
  onCamera: () => void;
  onToggleControlMode: () => void;
}) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between p-3 pb-4 sm:p-5"
      style={{ transform: `scale(${scale})`, transformOrigin: 'bottom center' }}
    >
      {/* Left Thumb: Steering */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5">
          <OnFootHoldButton
            label="Switch camera"
            opacity={opacity}
            onPress={onCamera}
            className="h-10 w-10"
          >
            <Camera className="h-4 w-4" />
          </OnFootHoldButton>
          <OnFootHoldButton
            label="Exit vehicle"
            opacity={opacity}
            onPress={onToggleControlMode}
            className="h-10 flex-row gap-1 px-2.5 text-[10px] font-semibold uppercase tracking-wider"
          >
            <LogOut className="h-3.5 w-3.5 text-amber-400" />
            <span>Exit</span>
          </OnFootHoldButton>
        </div>
        <div className="flex items-center gap-2.5">
          <DriveHoldButton
            label="Steer Left"
            controlKey="steerLeft"
            input={input}
            opacity={opacity}
            className="h-16 w-16 sm:h-[70px] sm:w-[70px]"
          >
            <ArrowLeft className="h-6 w-6" />
          </DriveHoldButton>
          <DriveHoldButton
            label="Steer Right"
            controlKey="steerRight"
            input={input}
            opacity={opacity}
            className="h-16 w-16 sm:h-[70px] sm:w-[70px]"
          >
            <ArrowRight className="h-6 w-6" />
          </DriveHoldButton>
        </div>
      </div>

      {/* Right Thumb: Reverse, Brake, Boost, Gas */}
      <div className="flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <DriveHoldButton
            label="Reverse"
            controlKey="reverse"
            input={input}
            opacity={opacity}
            className="h-12 w-12"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="text-[8px] font-semibold uppercase">Rev</span>
          </DriveHoldButton>
          <DriveHoldButton
            label="Boost"
            controlKey="boost"
            input={input}
            opacity={opacity}
            className="h-12 w-14"
          >
            <Flame className="h-4 w-4 text-amber-400" />
            <span className="text-[8px] font-semibold uppercase">Boost</span>
          </DriveHoldButton>
        </div>
        <div className="flex items-end gap-2.5">
          <DriveHoldButton
            label="Brake"
            controlKey="brake"
            input={input}
            opacity={opacity}
            className="h-14 w-14 sm:h-16 sm:w-16"
          >
            <ArrowDown className="h-5 w-5" />
            <span className="text-[8px] font-semibold uppercase">Brake</span>
          </DriveHoldButton>
          <DriveHoldButton
            label="Gas"
            controlKey="throttle"
            input={input}
            opacity={opacity}
            className="h-20 w-16 sm:h-[88px] sm:w-[72px]"
          >
            <ArrowUp className="h-7 w-7 text-amber-400" />
            <span className="text-[9px] font-bold uppercase text-amber-300">Gas</span>
          </DriveHoldButton>
        </div>
      </div>
    </div>
  );
}

function OnFootTouchControls({
  input,
  hud,
  joystickScale,
  buttonScale,
  opacity,
  onToggleControlMode,
  onFire,
  onReload,
  onInteract,
  onCollect,
}: {
  input: InputManager | null;
  hud: HudSnapshot;
  joystickScale: number;
  buttonScale: number;
  opacity: number;
  onToggleControlMode: () => void;
  onFire: () => void;
  onReload: () => void;
  onInteract: () => void;
  onCollect: () => void;
}) {
  const lastLookPos = useRef<{ id: number; x: number; y: number } | null>(null);
  const [crouchToggle, setCrouchToggle] = useState(hud.crouching);
  const [aimToggle, setAimToggle] = useState(hud.aiming);
  const [sprintToggle, setSprintToggle] = useState(false);

  const onLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    lastLookPos.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lastLookPos.current || lastLookPos.current.id !== e.pointerId) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    input?.addLookDelta(dx, dy);
  };

  const onLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lastLookPos.current?.id === e.pointerId) {
      lastLookPos.current = null;
    }
  };

  const handleContextInteract = () => {
    if (hud.nearVehicle) onToggleControlMode();
    else if (hud.nearCollectible) onCollect();
    else onInteract();
  };

  const interactActive = Boolean(hud.nearVehicle || hud.nearInteractNpc || hud.nearCollectible);
  const interactLabel = hud.nearVehicle
    ? 'Enter'
    : hud.nearCollectible
    ? 'Take'
    : hud.nearInteractNpc
    ? 'Talk'
    : 'Use';

  return (
    <>
      {/* Dedicated right-half camera look zone (z-10) — buttons sit at z-20 with stopPropagation */}
      <div
        aria-label="Camera look area"
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        onLostPointerCapture={onLookUp}
        className="pointer-events-auto fixed bottom-0 right-0 top-24 z-10 w-[52%] touch-none"
      />

      {/* Left Side: Responsive Virtual Movement Joystick + Sprint */}
      <div className="pointer-events-none fixed bottom-3 left-3 z-20 flex flex-col items-start gap-2.5 sm:bottom-5 sm:left-5">
        <OnFootHoldButton
          label="Sprint"
          active={sprintToggle}
          opacity={opacity}
          onPress={() => {
            const next = !sprintToggle;
            setSprintToggle(next);
            input?.setOnFootAction('sprint', next);
          }}
          className="h-9 flex-row gap-1.5 rounded-sm px-3 text-[10px] font-semibold uppercase tracking-wider"
        >
          <Zap className="h-3.5 w-3.5 text-amber-400" />
          <span>Sprint</span>
        </OnFootHoldButton>
        <VirtualJoystick input={input} scale={joystickScale} opacity={opacity} />
      </div>

      {/* Center Context Prompt (only when near an interactive object) */}
      {(hud.nearVehicle || hud.nearInteractNpc || hud.nearCollectible) && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
          {hud.nearVehicle && (
            <OnFootHoldButton
              label="Enter Vehicle"
              opacity={Math.min(1, opacity + 0.1)}
              onPress={onToggleControlMode}
              className="h-10 flex-row gap-1.5 border-amber-400 px-3.5 text-[11px] font-bold uppercase tracking-wider text-amber-300"
            >
              <Car className="h-4 w-4" />
              <span>Enter</span>
            </OnFootHoldButton>
          )}
          {hud.nearInteractNpc && (
            <OnFootHoldButton
              label={`Talk to ${hud.nearInteractNpc}`}
              opacity={Math.min(1, opacity + 0.1)}
              onPress={onInteract}
              className="h-10 flex-row gap-1.5 border-emerald-400 px-3.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300"
            >
              <Hand className="h-4 w-4" />
              <span>{hud.nearInteractNpc}</span>
            </OnFootHoldButton>
          )}
          {hud.nearCollectible && (
            <OnFootHoldButton
              label={`Collect ${hud.nearCollectible}`}
              opacity={Math.min(1, opacity + 0.1)}
              onPress={onCollect}
              className="h-10 flex-row gap-1.5 border-amber-400 px-3.5 text-[11px] font-bold uppercase tracking-wider text-amber-300"
            >
              <Package className="h-4 w-4" />
              <span>Collect</span>
            </OnFootHoldButton>
          )}
        </div>
      )}

      {/* Right Side: Cleanly spaced landscape action cluster (Zero overlap, strict stopPropagation) */}
      <div
        className="pointer-events-none fixed bottom-3 right-3 z-20 flex flex-col items-end gap-2 sm:bottom-5 sm:right-5"
        style={{ transform: `scale(${buttonScale})`, transformOrigin: 'bottom right' }}
      >
        <div className="flex items-center gap-2">
          <OnFootHoldButton
            label="Reload"
            opacity={opacity}
            onPress={onReload}
            className="h-11 w-11 rounded-sm"
          >
            <RefreshCw className="h-4 w-4" />
            <span className="text-[7px] font-semibold uppercase">Rel</span>
          </OnFootHoldButton>
          <OnFootHoldButton
            label="Aim"
            active={aimToggle}
            opacity={opacity}
            onPress={() => {
              const next = !aimToggle;
              setAimToggle(next);
              input?.setOnFootAction('aim', next);
            }}
            className="h-11 w-11 rounded-sm"
          >
            <Crosshair className="h-4 w-4" />
            <span className="text-[7px] font-semibold uppercase">Aim</span>
          </OnFootHoldButton>
          <OnFootHoldButton
            label="Interact"
            active={interactActive}
            opacity={opacity}
            onPress={handleContextInteract}
            className="h-11 w-12 rounded-sm"
          >
            <Hand className="h-4 w-4" />
            <span className="text-[7px] font-semibold uppercase">{interactLabel}</span>
          </OnFootHoldButton>
        </div>

        <div className="flex items-end gap-2">
          <OnFootHoldButton
            label="Crouch"
            active={crouchToggle}
            opacity={opacity}
            onPress={() => {
              const next = !crouchToggle;
              setCrouchToggle(next);
              input?.setOnFootAction('crouch', next);
            }}
            className="h-12 w-12 rounded-sm"
          >
            <Shield className="h-4 w-4" />
            <span className="text-[7px] font-semibold uppercase">Crouch</span>
          </OnFootHoldButton>
          <OnFootHoldButton
            label="Jump"
            opacity={opacity}
            onPress={() => input?.setOnFootAction('jump', true)}
            onRelease={() => input?.setOnFootAction('jump', false)}
            className="h-12 w-12 rounded-sm"
          >
            <ArrowUp className="h-5 w-5" />
            <span className="text-[7px] font-semibold uppercase">Jump</span>
          </OnFootHoldButton>
          <OnFootHoldButton
            label="Fire"
            opacity={Math.min(1, opacity + 0.08)}
            onPress={() => {
              input?.setOnFootAction('fire', true);
              onFire();
            }}
            onRelease={() => input?.setOnFootAction('fire', false)}
            className="h-16 w-16 rounded-full border-amber-400/80"
          >
            <Crosshair className="h-6 w-6 text-amber-300" />
            <span className="text-[8px] font-bold uppercase text-amber-300">Fire</span>
          </OnFootHoldButton>
        </div>
      </div>
    </>
  );
}

export function TouchControls({
  input,
  hud,
  onCamera,
  onToggleControlMode,
  onFire,
  onReload,
  onInteract,
  onCollect,
}: TouchControlsProps) {
  const buttonScale = hud.controlSettings?.buttonScale ?? 1.0;
  const joystickScale = hud.controlSettings?.joystickScale ?? 1.0;
  const buttonOpacity = hud.controlSettings?.buttonOpacity ?? 0.85;

  if (hud.controlMode === 'onfoot') {
    return (
      <OnFootTouchControls
        input={input}
        hud={hud}
        joystickScale={joystickScale}
        buttonScale={buttonScale}
        opacity={buttonOpacity}
        onToggleControlMode={onToggleControlMode}
        onFire={onFire}
        onReload={onReload}
        onInteract={onInteract}
        onCollect={onCollect}
      />
    );
  }

  return (
    <DrivingTouchControls
      input={input}
      scale={buttonScale}
      opacity={buttonOpacity}
      onCamera={onCamera}
      onToggleControlMode={onToggleControlMode}
    />
  );
}
