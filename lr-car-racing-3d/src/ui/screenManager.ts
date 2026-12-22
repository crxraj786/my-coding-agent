/** Stack-based navigation with modal dialogs. Every screen has one way back. */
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

export class ScreenManager {
  private stack: Screen[] = [];
  private dialog: { element: HTMLElement; close: (result?: boolean) => void } | null = null;
  private toastTimer = 0;
  onChange: (id: string) => void = () => {};

  constructor(private readonly root: HTMLElement, private readonly modalRoot: HTMLElement, private readonly toastRoot: HTMLElement) {}

  get current(): Screen | null {
    return this.stack[this.stack.length - 1] ?? null;
  }

  get hasDialog(): boolean {
    return this.dialog !== null;
  }

  private present(): void {
    const screen = this.current;
    this.root.replaceChildren(...(screen ? [screen.element] : []));
    screen?.onShow?.();
    this.onChange(screen?.id ?? '');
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
