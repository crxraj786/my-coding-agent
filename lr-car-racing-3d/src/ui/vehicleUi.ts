/** Display helpers shared by the garage and the showroom. */
import { PAINTS } from '../config/cosmetics';
import { clamp } from '../core/math';
import type { CarAppearance } from '../render/carModel';
import { newCarSave, type SaveData } from '../save/schema';

/** The look a car has on the turntable, including any cosmetic being previewed. */
export function appearanceOf(data: Readonly<SaveData>, id: keyof SaveData['cars'], preview: Partial<CarAppearance> = {}): CarAppearance {
  const owned = data.cars[id] ?? newCarSave(id);
  return { body: preview.body ?? 'sport', paint: owned.paint, decal: owned.decal, wheel: owned.wheel, spoiler: owned.spoiler, number: 7 };
}

/** CSS colour of a paint id. */
export function paintColor(id: string): string {
  const paint = PAINTS.find((p) => p.id === id);
  return `#${(paint?.color ?? 0x888888).toString(16).padStart(6, '0')}`;
}

/** A small profile of a car body, drawn from a few paths. Decoration only. */
export function carSilhouette(color = 'currentColor'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 120 44');
  svg.setAttribute('class', 'silhouette');
  svg.setAttribute('aria-hidden', 'true');
  const add = (d: string, fill: string) => {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', fill);
    svg.appendChild(path);
  };
  add('M4 31c0-3 2-5 6-6l14-3.5 13-9.2A14 14 0 0 1 45 9h24c4 0 8 1.3 11.2 3.6L92 21l17 3.2c4 .8 7 3 7 6.4V33H4z', color);
  add('M31 21.5l9-6.4A9 9 0 0 1 45 13h22c3 0 6 1 8.3 2.6l8 5.9z', 'rgba(8,11,17,0.82)');
  for (const x of [31, 90]) {
    const wheel = document.createElementNS(ns, 'circle');
    wheel.setAttribute('cx', String(x));
    wheel.setAttribute('cy', '33');
    wheel.setAttribute('r', '8');
    wheel.setAttribute('fill', '#0b0f18');
    wheel.setAttribute('stroke', color);
    wheel.setAttribute('stroke-width', '2.2');
    svg.appendChild(wheel);
  }
  return svg;
}

/** Fills a `--fill` bar on the next frame so the width animates in. */
export function fillBar(element: HTMLElement, fraction: number): void {
  const value = clamp(fraction, 0.04, 1);
  element.style.setProperty('--fill', '0');
  requestAnimationFrame(() => requestAnimationFrame(() => element.style.setProperty('--fill', String(value))));
}
