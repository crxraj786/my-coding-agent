/** Minimal DOM builder used by every screen. */
import type { Cue } from '../audio/audioManager';

export type Child = Node | string | number | null | undefined | false | Child[];
export type Props = Record<string, unknown>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') element.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    else if (key === 'class') element.className = String(value);
    else element.setAttribute(key, value === true ? '' : String(value));
  }
  append(element, children);
  return element;
}

function append(parent: Node, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(parent, child);
    else parent.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/** Set by the app so buttons can give audible feedback without knowing about audio. */
export const uiHooks: { sound: (cue: Cue) => void } = { sound: () => {} };

export interface ButtonOptions {
  class?: string;
  disabled?: boolean;
  sound?: Cue | null;
  label?: string;
  id?: string;
}

/** A button that fires at most once per tap. */
export function button(content: Child, onPress: () => void, options: ButtonOptions = {}): HTMLButtonElement {
  let last = 0;
  return h('button', {
    type: 'button',
    class: `btn ${options.class ?? ''}`.trim(),
    disabled: options.disabled,
    'aria-label': options.label,
    'data-id': options.id,
    onClick: (event: Event) => {
      event.stopPropagation();
      const now = performance.now();
      if (now - last < 300) return;
      last = now;
      if (options.sound !== null) uiHooks.sound(options.sound ?? 'click');
      onPress();
    },
  }, content);
}

export const coins = (amount: number): HTMLElement => h('span', { class: 'coins' }, h('i', { class: 'coin' }), amount.toLocaleString('en-US'));

export const stars = (earned: number, total = 3): HTMLElement =>
  h('span', { class: 'stars', 'aria-label': `${earned} of ${total} stars` },
    Array.from({ length: total }, (_, i) => h('i', { class: i < earned ? 'star on' : 'star' }, i < earned ? '★' : '☆')));

const ICONS = {
  left: 'M15.5 4 6 12l9.5 8z',
  right: 'M8.5 4 18 12l-9.5 8z',
  pause: 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z',
  play: 'M7 4.5 19 12 7 19.5z',
  reset: 'M12 5a7 7 0 1 1-6.6 9.4l2.1-.7A4.8 4.8 0 1 0 12 7.2V10L7.4 6.1 12 2.2z',
  camera: 'M9 5h6l1.5 2H20a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h3.5zm3 4a3.8 3.8 0 1 0 0 7.6A3.8 3.8 0 0 0 12 9z',
  lock: 'M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zm2 0h6V8a3 3 0 0 0-6 0z',
};

/** Drawn icons: symbol characters are missing or turn into emoji on some phones. */
export function icon(name: keyof typeof ICONS): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icon icon-${name}`);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name]);
  path.setAttribute('fill-rule', 'evenodd');
  svg.appendChild(path);
  return svg;
}
