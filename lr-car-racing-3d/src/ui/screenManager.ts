/** Stack-based navigation with modal dialogs. Every screen has one way back. */
import { reducedMotion, tween, type Tween } from './anim';
import { button, h, type Child } from './dom';

export interface Screen {
  id: string;
  element: HTMLElement;
  /** Return true if the screen handled "back" itself. */
  onBack?: () => boolean;
  /** Called when the screen becomes the visible one (also after returning). */
  onShow?: () => void;
  /** Called when the screen is removed from the stack. */
  onClose?: () => void;
}

export interface DialogOptions {
  title: string;
  body?: Child;
  confirm?: string;
  cancel?: string | null;
  danger?: boolean;
}

export interface ScreenManagerOptions {
  /** Receives every screen id that becomes visible. */
  onChange?: (id: string) => void;
}

/** Resolves once the start-up splash has cleared. */
export type SplashGate = Promise<void>;

/** Visual length of the in and out fades, in milliseconds. */
export const FADE_IN_MS = 220;
const FADE_OUT_MS = 180;

/** Takes the manager's own fade styling off a screen. Inline styles are used so a fade can never get stuck half way. */
const clearFade = (element: HTMLElement) => {
  element.style.removeProperty('opacity');
  element.style.removeProperty('pointer-events');
};

/** The visible screen, or null if the UI has not been built yet. */
const shownScreen = (root: HTMLElement): HTMLElement | null => {
  const last = root.lastElementChild;
  return last instanceof HTMLElement && last.classList.contains('screen') ? last : null;
};

/** Screens that always appear at once: the race screen, whose HUD has its own timed entrance. */
const NO_ENTER_FADE = new Set(['race']);

export class ScreenManager {
  private stack: Screen[] = [];
  private dialog: { element: HTMLElement; close: (result?: boolean) => void } | null = null;
  private toastTimer = 0;
  /** Id of the screen that is drawn, or '' before the first one. */
  get visibleId(): string {
    return shownScreen(this.root)?.dataset.screen ?? '';
  }

  private exit: { element: HTMLElement; fade: Tween } | null = null;
  private entrance: { element: HTMLElement; fade: Tween } | null = null;
  /** While set, the first screen waits (behind the start-up splash) before it is drawn. */
  private gate: SplashGate | null = null;
  onChange: (id: string) => void = () => {};

  constructor(
    private readonly root: HTMLElement,
    private readonly modalRoot: HTMLElement,
    private readonly toastRoot: HTMLElement,
    options: ScreenManagerOptions = {},
  ) {
    this.onChange = options.onChange ?? (() => {});
  }

  get current(): Screen | null {
    return this.stack[this.stack.length - 1] ?? null;
  }

  get hasDialog(): boolean {
    return this.dialog !== null;
  }

  /**
   * Holds the first screen back until `gate` resolves. The stack can be built in
   * the meantime; only the drawing waits, so nothing changes behind the splash.
   */
  holdFirstScreen(gate: SplashGate): void {
    this.gate = gate;
  }

  private present(): void {
    if (this.gate) {
      const gate = this.gate;
      void gate.then(() => {
        if (this.gate !== gate) return;
        this.gate = null;
        this.present();
      });
      return;
    }
    // Whatever is on screen now is about to be replaced. A screen that was still
    // fading out is taken off at once, so an old fade can never leak onto the next one.
    this.cancelExit();
    this.cancelEntrance();
    const outgoing = shownScreen(this.root);
    const screen = this.current;
    const element = screen?.element ?? null;
    // Only this manager's own fade is ever removed; screens own the rest of their classes and styles.
    if (outgoing && outgoing !== element) clearFade(outgoing);
    if (element) clearFade(element);
    this.root.replaceChildren(...(element ? [element] : []));
    // Fade in whenever the visible screen changes. The very first screen, and the race
    // screen (whose HUD has its own timed entrance), simply appear.
    if (element && outgoing !== null && outgoing !== element && !!screen && !NO_ENTER_FADE.has(screen.id)) this.enter(element);
    screen?.onShow?.();
    this.onChange(screen?.id ?? '');
  }

  /**
   * Fades a screen in from transparent. The fade is decorative and timer-driven: whatever
   * happens, the screen is fully visible again once FADE_IN_MS have passed.
   */
  private enter(element: HTMLElement): void {
    if (reducedMotion()) return;
    const fade = tween(FADE_IN_MS, (t) => element.style.opacity = t >= 1 ? '' : String(t));
    this.entrance = { element, fade };
  }

  private cancelEntrance(): void {
    const entrance = this.entrance;
    if (!entrance) return;
    this.entrance = null;
    entrance.fade.cancel();
    clearFade(entrance.element);
  }

  /** Drops a fade-out that is in progress: the screen stops leaving and can be shown again. */
  private cancelExit(): void {
    const exit = this.exit;
    if (!exit) return;
    this.exit = null;
    exit.fade.cancel();
    clearFade(exit.element);
  }

  /**
   * Fades the visible screen out before `then` changes screens. Nothing is
   * deferred when there is nothing to fade, so a screen change is never delayed
   * twice and a quick second tap simply goes straight through.
   */
  transition(then: () => void): void {
    const outgoing = shownScreen(this.root);
    // Nothing to fade, a fade already under way (it is stopped: the screen stays as it is), or "reduced motion".
    if (!outgoing || this.exit || reducedMotion() || !outgoing.isConnected) {
      this.cancelExit();
      then();
      return;
    }
    const fade = tween(FADE_OUT_MS, (t) => outgoing.style.opacity = String(1 - t), () => {
      if (this.exit?.element === outgoing) this.exit = null;
      clearFade(outgoing);
      then();
    });
    this.exit = { element: outgoing, fade };
    outgoing.style.pointerEvents = 'none';
    // A timer independent of the fade: the screen change never waits on an animation.
    window.setTimeout(() => this.exit?.element === outgoing && fade.finish(), FADE_OUT_MS + 40);
  }

  /** Replaces the whole stack. */
  show(...screens: Screen[]): void {
    this.closeDialog();
    const keep = new Set(screens);
    for (const screen of [...this.stack].reverse()) if (!keep.has(screen)) screen.onClose?.();
    this.stack = screens;
    this.present();
  }

  push(screen: Screen): void {
    this.stack.push(screen);
    this.present();
  }

  pop(): void {
    this.stack.pop()?.onClose?.();
    this.present();
  }

  back(): boolean {
    if (this.dialog) {
      this.closeDialog();
      return true;
    }
    if (this.current?.onBack?.()) return true;
    if (this.stack.length > 1) {
      this.pop();
      return true;
    }
    return false;
  }

  private closeDialog(result?: boolean): void {
    const dialog = this.dialog;
    if (!dialog) return;
    this.dialog = null;
    dialog.element.remove();
    dialog.close(result);
  }

  /** Resolves true or false for the two buttons, undefined if dismissed (Back). */
  confirm(options: DialogOptions): Promise<boolean | undefined> {
    this.closeDialog();
    return new Promise((resolve) => {
      const cancel = options.cancel === null ? null
        : button(options.cancel ?? 'Cancel', () => this.closeDialog(false), { class: 'ghost', sound: 'back', id: 'cancel' });
      const element = h('div', { class: 'dialog-backdrop' },
        h('div', { class: 'dialog panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': options.title },
          h('h2', null, options.title),
          h('div', { class: 'dialog-body' }, options.body),
          h('div', { class: 'dialog-actions' },
            cancel,
            button(options.confirm ?? 'OK', () => this.closeDialog(true), { class: options.danger ? 'danger' : 'primary', id: 'confirm' }),
          ),
        ),
      );
      this.dialog = { element, close: resolve };
      this.modalRoot.appendChild(element);
    });
  }

  toast(message: string): void {
    this.toastRoot.textContent = message;
    this.toastRoot.classList.add('visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastRoot.classList.remove('visible'), 3200);
  }
}
