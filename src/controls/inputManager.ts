import type { InputState, PlayerControlMode } from '../game/types';

export interface InputActions {
  onToggleCamera: () => void;
  onTogglePause: () => void;
  onToggleMap: () => void;
  onRecover?: () => void;
  onUseWeapon?: () => void;
  onEnterExit?: () => void;
  onInteract?: () => void;
  onReload?: () => void;
  onFire?: () => void;
  onToggleCrouch?: () => void;
  onCycleWeapon?: (dir: 1 | -1) => void;
  onAimChange?: (aiming: boolean) => void;
}

export interface OnFootInputSample {
  moveX: number; // -1 left, +1 right
  moveY: number; // -1 backward, +1 forward
  sprint: boolean;
  jump: boolean;
  crouch: boolean;
  aim: boolean;
  fire: boolean;
}

export class InputManager {
  private keys = new Set<string>();
  private controlMode: PlayerControlMode = 'vehicle';
  private touch: InputState = {
    throttle: 0,
    brake: 0,
    steerLeft: 0,
    steerRight: 0,
    boost: false,
  };
  private touchReverse = 0;

  // On-foot virtual joystick & touch action state
  private joyX = 0;
  private joyY = 0;
  private touchSprint = false;
  private touchJump = false;
  private touchCrouch = false;
  private touchAim = false;
  private touchFire = false;
  private mouseFire = false;
  private mouseAim = false;
  private mouseDraggingLook = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private buttonSensitivity = 1.0;

  // Camera look delta accumulator (pointer lock, mouse drag, or touch swipe)
  private lookDx = 0;
  private lookDy = 0;

  private actions: InputActions;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundMouseDown: (e: MouseEvent) => void;
  private boundMouseUp: (e: MouseEvent) => void;
  private boundMouseMove: (e: MouseEvent) => void;
  private boundWheel: (e: WheelEvent) => void;
  private boundContextMenu: (e: MouseEvent) => void;

  constructor(actions: InputActions) {
    this.actions = actions;

    this.boundKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (e.code === 'KeyM') {
          this.actions.onToggleMap();
        } else if (e.code === 'Escape' || e.code === 'KeyP') {
          this.actions.onTogglePause();
        } else if (e.code === 'KeyF') {
          // Consistent F = Enter / Exit vehicle in BOTH modes!
          this.actions.onEnterExit?.();
        } else if (e.code === 'KeyE') {
          if (this.controlMode === 'onfoot') {
            this.actions.onInteract?.();
          } else {
            this.actions.onUseWeapon?.();
          }
        } else if (e.code === 'KeyR') {
          if (this.controlMode === 'onfoot') {
            this.actions.onReload?.();
          } else {
            this.actions.onRecover?.();
          }
        } else if (e.code === 'KeyC') {
          if (this.controlMode === 'onfoot') {
            this.actions.onToggleCrouch?.();
          } else {
            this.actions.onToggleCamera();
          }
        } else if (e.code === 'KeyV') {
          this.actions.onToggleCamera();
        } else if (e.code === 'Space' && this.controlMode === 'onfoot') {
          this.touchJump = true;
        }
      }
      this.keys.add(e.code);
    };

    this.boundKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      if (e.code === 'Space') {
        this.touchJump = false;
      }
    };

    this.boundMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input, select, textarea, [data-ui-modal]')) return;
      if (this.controlMode === 'onfoot') {
        if (e.button === 0) {
          this.mouseFire = true;
          this.actions.onFire?.();
        } else if (e.button === 2) {
          this.mouseAim = true;
          this.mouseDraggingLook = true;
          this.lastMouseX = e.clientX;
          this.lastMouseY = e.clientY;
          this.actions.onAimChange?.(true);
        } else if (e.button === 1) {
          this.mouseDraggingLook = true;
          this.lastMouseX = e.clientX;
          this.lastMouseY = e.clientY;
        }
      }
    };

    this.boundMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        this.mouseFire = false;
      } else if (e.button === 2) {
        this.mouseAim = false;
        this.mouseDraggingLook = false;
        this.actions.onAimChange?.(false);
      } else if (e.button === 1) {
        this.mouseDraggingLook = false;
      }
    };

    this.boundMouseMove = (e: MouseEvent) => {
      if (this.controlMode !== 'onfoot') return;
      if (document.pointerLockElement) {
        this.lookDx += e.movementX * 0.68;
        this.lookDy += e.movementY * 0.68;
      } else if (this.mouseDraggingLook || (e.buttons & 2) !== 0) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.lookDx += dx * 0.85;
        this.lookDy += dy * 0.85;
      }
    };

    this.boundWheel = (e: WheelEvent) => {
      if (this.controlMode !== 'onfoot') return;
      if (Math.abs(e.deltaY) < 4) return;
      this.actions.onCycleWeapon?.(e.deltaY > 0 ? 1 : -1);
    };

    this.boundContextMenu = (e: MouseEvent) => {
      if (this.controlMode === 'onfoot') {
        const target = e.target as HTMLElement | null;
        if (target && target.tagName === 'CANVAS') {
          e.preventDefault();
        }
      }
    };

    this.boundBlur = () => {
      this.keys.clear();
      this.mouseFire = false;
      this.mouseAim = false;
      this.mouseDraggingLook = false;
      this.clearTouch();
    };
  }

  setControlMode(mode: PlayerControlMode): void {
    this.controlMode = mode;
    this.clearTouch();
  }

  attach(): void {
    window.addEventListener('keydown', this.boundKeyDown, { passive: false });
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    window.addEventListener('mousedown', this.boundMouseDown);
    window.addEventListener('mouseup', this.boundMouseUp);
    window.addEventListener('mousemove', this.boundMouseMove);
    window.addEventListener('wheel', this.boundWheel, { passive: true });
    window.addEventListener('contextmenu', this.boundContextMenu);
  }

  detach(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    window.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mouseup', this.boundMouseUp);
    window.removeEventListener('mousemove', this.boundMouseMove);
    window.removeEventListener('wheel', this.boundWheel);
    window.removeEventListener('contextmenu', this.boundContextMenu);
  }

  setButtonSensitivity(value: number): void {
    this.buttonSensitivity = Math.max(0.6, Math.min(1.6, value));
  }

  setTouchControl(key: keyof InputState | 'reverse', value: number | boolean): void {
    if (key === 'boost') {
      this.touch.boost = Boolean(value);
    } else if (key === 'reverse') {
      this.touchReverse = Number(value);
    } else {
      this.touch[key] = Number(value);
    }
  }

  setJoystick(x: number, y: number): void {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
  }

  setOnFootAction(key: 'sprint' | 'jump' | 'crouch' | 'aim' | 'fire', value: boolean): void {
    if (key === 'sprint') this.touchSprint = value;
    else if (key === 'jump') this.touchJump = value;
    else if (key === 'crouch') this.touchCrouch = value;
    else if (key === 'aim') this.touchAim = value;
    else if (key === 'fire') {
      this.touchFire = value;
      if (value) this.actions.onFire?.();
    }
  }

  addLookDelta(dx: number, dy: number): void {
    this.lookDx += dx;
    this.lookDy += dy;
  }

  consumeLookDelta(): { dx: number; dy: number } {
    const dx = this.lookDx;
    const dy = this.lookDy;
    this.lookDx = 0;
    this.lookDy = 0;
    return { dx, dy };
  }

  clearTouch(): void {
    this.touch.throttle = 0;
    this.touch.brake = 0;
    this.touch.steerLeft = 0;
    this.touch.steerRight = 0;
    this.touch.boost = false;
    this.touchReverse = 0;
    this.joyX = 0;
    this.joyY = 0;
    this.touchSprint = false;
    this.touchJump = false;
    this.touchAim = false;
    this.touchFire = false;
    this.mouseFire = false;
    this.mouseAim = false;
    this.mouseDraggingLook = false;
    this.lookDx = 0;
    this.lookDy = 0;
  }

  sample(out: InputState): InputState {
    const kThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    // Space acts as responsive handbrake/brake while driving, Shift triggers Boost!
    const kBrake =
      this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.keys.has('Space') ? 1 : 0;
    const kLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const kRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const kBoost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    const sens = this.buttonSensitivity;
    out.throttle = Math.max(kThrottle, Math.min(1, this.touch.throttle * sens));
    out.brake = Math.max(kBrake, Math.min(1, Math.max(this.touch.brake, this.touchReverse) * sens));
    out.steerLeft = Math.max(kLeft, Math.min(1, this.touch.steerLeft * sens));
    out.steerRight = Math.max(kRight, Math.min(1, this.touch.steerRight * sens));
    out.boost = kBoost || this.touch.boost;
    return out;
  }

  sampleOnFoot(out: OnFootInputSample): OnFootInputSample {
    const kx =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const ky =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);

    let mx = Math.abs(this.joyX) > 0.08 ? this.joyX : kx;
    let my = Math.abs(this.joyY) > 0.08 ? this.joyY : ky;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    out.moveX = mx;
    out.moveY = my;
    out.sprint = this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    out.jump = this.touchJump || this.keys.has('Space');
    out.crouch = this.touchCrouch || this.keys.has('ControlLeft');
    out.aim = this.touchAim || this.mouseAim || this.keys.has('KeyQ');
    out.fire = this.touchFire || this.mouseFire;
    return out;
  }
}
