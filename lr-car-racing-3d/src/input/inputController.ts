/**
 * Touch and keyboard input. Held state is derived from what is physically down
 * right now, and everything is released on pause, blur or screen changes, so a
 * control can never stick.
 */
import type { DriverInput } from '../vehicle/physics';

export type Control = 'left' | 'right' | 'gas' | 'brake' | 'drift' | 'nitro';
export type Action = 'pause' | 'reset' | 'camera';

const KEYS: Record<string, Control> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake', Space: 'drift', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro',
};
const ACTIONS: Record<string, Action> = { Escape: 'pause', KeyP: 'pause', KeyR: 'reset', KeyC: 'camera' };

export class InputController {
  private readonly pointers = new Map<number, Control | null>();
  private readonly keys = new Set<string>();
  private surface: HTMLElement | null = null;
  private highlighted = new Set<Control>();
  enabled = false;
  autoAccelerate = false;
  onAction: (action: Action) => void = () => {};

  constructor() {
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.paint();
    });
    window.addEventListener('pointermove', (e) => this.move(e), { passive: true });
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => this.releaseAll());
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** The element that contains the on-screen driving buttons. */
  attach(surface: HTMLElement | null): void {
    this.releaseAll();
    this.surface = surface;
    surface?.addEventListener('pointerdown', (e) => {
      const control = this.controlAt(e);
      if (!control) return;
      e.preventDefault();
      this.pointers.set(e.pointerId, control);
      this.paint();
    });
  }

  private controlAt(e: PointerEvent): Control | null {
    const element = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-control]');
    return element && this.surface?.contains(element) ? (element.dataset.control as Control) : null;
  }

  private move(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    const control = this.controlAt(e);
    if (control === this.pointers.get(e.pointerId)) return;
    this.pointers.set(e.pointerId, control);
    this.paint();
  }

  private up(e: PointerEvent): void {
    if (this.pointers.delete(e.pointerId)) this.paint();
  }

  private keyDown(e: KeyboardEvent): void {
    if (!this.enabled) return;
    const action = ACTIONS[e.code];
    if (action) {
      e.preventDefault();
      if (!e.repeat) this.onAction(action);
      return;
    }
    if (KEYS[e.code]) {
      e.preventDefault();
      this.keys.add(e.code);
      this.paint();
    }
  }

  releaseAll(): void {
    this.pointers.clear();
    this.keys.clear();
    this.paint();
  }

  isDown(control: Control): boolean {
    for (const held of this.pointers.values()) if (held === control) return true;
    for (const code of this.keys) if (KEYS[code] === control) return true;
    return false;
  }

  private paint(): void {
    if (!this.surface) return;
    for (const control of ['left', 'right', 'gas', 'brake', 'drift', 'nitro'] as const) {
      const down = this.isDown(control);
      if (down === this.highlighted.has(control)) continue;
      if (down) this.highlighted.add(control);
      else this.highlighted.delete(control);
      this.surface.querySelector(`[data-control="${control}"]`)?.classList.toggle('held', down);
    }
  }

  read(): DriverInput {
    if (!this.enabled) return { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
    const brake = this.isDown('brake');
    return {
      throttle: this.isDown('gas') || (this.autoAccelerate && !brake) ? 1 : 0,
      brake: brake ? 1 : 0,
      steer: (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0),
      handbrake: this.isDown('drift'),
      nitro: this.isDown('nitro'),
    };
  }
}
