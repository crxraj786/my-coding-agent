/** Minimal DOM builder used by every screen. */
import type { Cue } from '../audio/audioManager';

export type Child = Node | string | number | null | undefined | false | SVGElement | Child[];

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
  car: 'M3.2 13.2l2.3-5.3A2.4 2.4 0 0 1 7.7 6.4h8.6a2.4 2.4 0 0 1 2.2 1.5l2.3 5.3a2 2 0 0 1 1.2 1.8v3.2a.9.9 0 0 1-.9.9h-1.6a.9.9 0 0 1-.9-.9v-.7H5.4v.7a.9.9 0 0 1-.9.9H2.9a.9.9 0 0 1-.9-.9V15a2 2 0 0 1 1.2-1.8zm2.3-1.1h13L16 8.3H8zm1.9 2.2a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8zm9.2 0a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8z',
  trophy: 'M7 3h10a1 1 0 0 1 1 1v1h3a1 1 0 0 1 1 1v1.5A4.5 4.5 0 0 1 17.6 12 5 5 0 0 1 13 14.9V17h2.5a1 1 0 0 1 1 1v2h-9v-2a1 1 0 0 1 1-1H11v-2.1A5 5 0 0 1 6.4 12 4.5 4.5 0 0 1 2 7.5V6a1 1 0 0 1 1-1h3V4a1 1 0 0 1 1-1zm-1 4H4.1a2.6 2.6 0 0 0 2 2.9zm12 0h-1l-.1 2.9a2.6 2.6 0 0 0 2-2.9z',
  gear: 'M10.3 2h3.4l.5 2.4 1.6.7 2.1-1.3 2.4 2.4-1.3 2.1.7 1.6 2.3.5v3.4l-2.3.5-.7 1.6 1.3 2.1-2.4 2.4-2.1-1.3-1.6.7-.5 2.2h-3.4l-.5-2.2-1.6-.7-2.1 1.3-2.4-2.4 1.3-2.1-.7-1.6L2 13.6v-3.4l2.3-.5.7-1.6-1.3-2.1 2.4-2.4 2.1 1.3 1.6-.7zm1.7 6.6a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z',
  help: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 4.2A3.6 3.6 0 0 0 8.4 9.8h2.1a1.5 1.5 0 1 1 2.4 1.2c-1 .7-1.9 1.2-1.9 2.6v.6h2.1v-.4c0-.8.4-1.1 1.2-1.6a3.6 3.6 0 0 0-2.3-6zm-1 10.1v2.1h2.1v-2.1z',
  flag: 'M4 3.2h1.9v1.2c4.3-2.3 8.4 2.2 13.9-.6v11.6c-5.5 2.8-9.6-1.7-13.9.6v5.2H4zm3.6 3.3v3.4c1.1-.2 2.2-.1 3.3.1V6.6c-1.1-.2-2.2-.3-3.3-.1zm6.6 1.2v3.4c1.1.2 2.2.3 3.3.1V7.8c-1.1.2-2.2.1-3.3-.1zM7.6 11.9v3.2c1.1-.2 2.2-.1 3.3.1V12c-1.1-.2-2.2-.3-3.3-.1zm6.6 1.2v3.3c1.1.2 2.2.3 3.3.1V13.2c-1.1.2-2.2.1-3.3-.1z',
};

/** Drawn icons: symbol characters are missing or turn into emoji on some phones. */
export type IconName = keyof typeof ICONS;

export function icon(name: IconName): SVGSVGElement {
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

/** Racing difficulty as three filled diamonds. */
export const pips = (level: number): HTMLElement =>
  h('span', { class: 'pips', 'aria-label': `Difficulty ${level} of 3` }, Array.from({ length: 3 }, (_, i) => h('i', { class: i < level ? 'on' : '' })));
