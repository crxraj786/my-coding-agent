/** Single source of truth for the official LR Car Racing 3D logo and wordmark. */
import logoUrl from '../assets/logo.webp';
import { h } from './dom';

export const GAME_NAME = 'LR CAR RACING 3D';

/** The official game logo. Its aspect ratio is never changed: the stylesheet fits it with `object-fit: contain`. */
export function logoMark(className = 'brand-mark'): HTMLImageElement {
  return h('img', { class: className, src: logoUrl, alt: 'LR Car Racing 3D', draggable: false });
}

/** The game name set as tracked-out display type. */
export function wordmark(className = ''): HTMLElement {
  return h('div', { class: `wordmark ${className}`.trim() }, GAME_NAME);
}
