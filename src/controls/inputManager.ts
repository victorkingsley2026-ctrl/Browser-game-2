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

  // Camera drag-look delta accumulator
  private lookDx = 0;
  private lookDy = 0;

  private actions: InputActions;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundMouseDown: (e: MouseEvent) => void;
  private boundMouseUp: () => void;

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
          if (this.controlMode === 'onfoot') {
            this.actions.onEnterExit?.();
          } else {
            this.actions.onUseWeapon?.();
          }
        } else if (e.code === 'KeyE') {
          if (this.controlMode === 'onfoot') {
            this.actions.onInteract?.();
          } else {
            this.actions.onEnterExit?.();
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
      if (e.button === 0 && this.controlMode === 'onfoot') {
        const target = e.target as HTMLElement | null;
        if (target && target.closest('button')) return;
        this.mouseFire = true;
        this.actions.onFire?.();
      }
    };

    this.boundMouseUp = () => {
      this.mouseFire = false;
    };

    this.boundBlur = () => {
      this.keys.clear();
      this.mouseFire = false;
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
  }

  detach(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    window.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mouseup', this.boundMouseUp);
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
    this.lookDx = 0;
    this.lookDy = 0;
  }

  sample(out: InputState): InputState {
    const kThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const kLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const kRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const kBoost =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Space');

    out.throttle = Math.max(kThrottle, this.touch.throttle);
    out.brake = Math.max(kBrake, this.touch.brake, this.touchReverse);
    out.steerLeft = Math.max(kLeft, this.touch.steerLeft);
    out.steerRight = Math.max(kRight, this.touch.steerRight);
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
    out.aim = this.touchAim || this.keys.has('KeyQ');
    out.fire = this.touchFire || this.mouseFire;
    return out;
  }
}
