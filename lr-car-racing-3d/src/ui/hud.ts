/** In-race overlay: readouts, minimap, messages and the touch controls. */
import { formatTime, ordinal } from '../core/math';
import type { RaceMode } from '../race/director';
import type { Settings } from '../save/schema';
import type { Track } from '../track/track';
import type { Control } from '../input/inputController';
import { reducedMotion, replay, tween, type Tween } from './anim';
import { logoMark } from './branding';
import { button, h, icon } from './dom';
import { drawOutline, fitTrack, type Mapping } from './trackPreview';

export interface HudState {
  time: number;
  lapTime: number;
  lap: number;
  laps: number;
  position: number;
  racers: number;
  speedKmh: number;
  gear: number;
  reversing: boolean;
  rpm: number;
  nitro: number;
  nitroActive: boolean;
  bestLap: number | null;
  /** Time-trial medal still within reach. */
  target: string | null;
  wrongWay: boolean;
  driftRun: number;
}

export interface Dot {
  x: number;
  z: number;
  isPlayer: boolean;
}

export type MessageKind = 'info' | 'best' | 'drift' | 'finish';

export interface HudOptions {
  mode: RaceMode;
  track: Track;
  settings: Settings;
  onPause(): void;
  onReset(): void;
  onCamera(): void;
}

const MAP_SIZE = 128;
/** Seconds the band of light takes to cross the GO. */
const GO_S = 0.7;
const SIZES = { small: 0.86, medium: 1, large: 1.16 };

export class Hud {
  readonly element: HTMLElement;
  readonly controls: HTMLElement;
  private readonly fields = new Map<string, HTMLElement>();
  private readonly cache = new Map<string, string>();
  private readonly map: HTMLCanvasElement;
  private readonly mapBase = document.createElement('canvas');
  private readonly mapping: Mapping;
  private messageTimer = 0;
  private countTimer = 0;
  private bannerTimer = 0;
  private lampsTimer = 0;
  private goTimer = 0;
  private pop: Tween | null = null;
  /** Shows the number at once if its pop-in has not been drawn within this time. */
  private popGuard = 0;
  private bannerFade: Tween | null = null;
  private mapClock = 0;
  private readonly banner: HTMLElement;

  constructor(private readonly options: HudOptions) {
    const field = (name: string, tag: 'span' | 'div' | 'b' = 'span', className = '') => {
      const element = h(tag, { class: `${name} ${className}`.trim() });
      this.fields.set(name, element);
      return element;
    };
    const control = (name: Control, label: string, content: string | SVGElement) =>
      h('div', { class: `ctl ctl-${name}`, 'data-control': name, role: 'button', 'aria-label': label }, h('span', null, content));

    // The branded race-start banner. Inline styles (not an animation) show and hide it, so it
    // cannot stay invisible on a slow device whose animation clock has not started yet.
    this.banner = h('div', { class: 'start-banner', 'aria-hidden': 'true' }, logoMark('start-logo'), h('span', null, 'RACE START'));
    this.banner.style.opacity = '0';

    this.map = h('canvas', { class: 'minimap', width: MAP_SIZE * 2, height: MAP_SIZE * 2 });
    this.mapBase.width = this.mapBase.height = MAP_SIZE * 2;
    const base = this.mapBase.getContext('2d')!;
    base.scale(2, 2);
    this.mapping = fitTrack(options.track, MAP_SIZE, MAP_SIZE, 10);
    drawOutline(base, options.track, this.mapping, 2.2, 'rgba(232,238,247,0.85)');

    this.controls = h('div', { class: 'controls' },
      h('div', { class: 'pad steer' }, control('left', 'Steer left', icon('left')), control('right', 'Steer right', icon('right'))),
      h('div', { class: 'pad pedals' },
        control('drift', 'Drift', 'DRIFT'), control('nitro', 'Nitro', 'NITRO'),
        control('brake', 'Brake and reverse', 'BRAKE'), control('gas', 'Accelerate', 'GAS')),
    );

    this.element = h('div', { class: 'screen hud', 'data-screen': 'race' },
      h('div', { class: 'hud-standing' },
        options.mode === 'circuit' ? h('div', { class: 'hud-position' }, field('position', 'b'), field('racers')) : null,
        h('div', { class: 'hud-lap' }, h('small', null, 'LAP'), field('lap', 'b')),
      ),
      h('div', { class: 'hud-clock' }, field('time', 'div'), field('lap-time', 'div'), field('best', 'div'), field('target', 'div')),
      h('div', { class: 'hud-buttons' },
        button(icon('reset'), () => options.onReset(), { label: 'Reset car', id: 'reset' }),
        button(icon('camera'), () => options.onCamera(), { label: 'Change camera', id: 'camera' }),
        button(icon('pause'), () => options.onPause(), { label: 'Pause', id: 'pause' }),
      ),
      this.map,
      h('div', { class: 'hud-center' },
        this.banner, field('lamps', 'div', 'start-lamps'), field('count', 'div'), field('message', 'div'), field('warning', 'div'), field('drift', 'div'), field('hint', 'div')),
      h('div', { class: 'speedo' },
        h('div', { class: 'speed' }, field('speed', 'b'), h('small', null, 'km/h')),
        h('div', { class: 'gear' }, field('gear', 'b'), h('small', null, 'GEAR')),
        h('div', { class: 'bar rpm' }, field('rpm-fill')),
        h('div', { class: 'bar nitro-bar' }, field('nitro-fill')),
      ),
      this.controls,
    );
    this.applySettings(options.settings);
  }

  applySettings(settings: Settings): void {
    this.element.classList.toggle('mirrored', settings.mirrorControls);
    this.controls.classList.toggle('mirrored', settings.mirrorControls);
    this.controls.classList.toggle('auto', settings.autoAccelerate);
    this.controls.style.setProperty('--ctl', String(SIZES[settings.buttonSize]));
  }

  private set(name: string, value: string): void {
    if (this.cache.get(name) === value) return;
    this.cache.set(name, value);
    this.fields.get(name)!.textContent = value;
  }

  private style(name: string, property: string, value: string): void {
    const key = `${name}.${property}`;
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    (property.startsWith('--') ? this.controls : this.fields.get(name)!).style.setProperty(property, value);
  }

  /**
   * The HUD's timed extras run on this timer, not on the browser's animation clock:
   * the GO light sweep is stepped from here, and so are the clean-ups below.
   */
  update(state: HudState, dots: readonly Dot[], dt: number): void {
    if (this.goTimer > 0) {
      this.goTimer = Math.max(0, this.goTimer - dt);
      this.fields.get('count')!.style.setProperty('--sweep', (1 - this.goTimer / GO_S).toFixed(3));
    }
    const { mode } = this.options;
    if (mode === 'circuit') {
      this.set('position', ordinal(state.position));
      this.set('racers', `/${state.racers}`);
    }
    this.set('lap', mode === 'free' ? String(state.lap) : `${state.lap}/${state.laps}`);
    this.set('time', formatTime(state.time));
    this.set('lap-time', `Lap ${formatTime(state.lapTime)}`);
    this.set('best', state.bestLap === null ? '' : `Best ${formatTime(state.bestLap)}`);
    this.set('target', state.target ?? '');
    this.set('speed', String(state.speedKmh));
    this.set('gear', state.reversing ? 'R' : String(state.gear));
    this.style('rpm-fill', 'transform', `scaleX(${state.rpm.toFixed(2)})`);
    this.style('nitro-fill', 'transform', `scaleX(${state.nitro.toFixed(2)})`);
    this.style('nitro', '--charge', state.nitro.toFixed(2));
    this.fields.get('nitro-fill')!.classList.toggle('active', state.nitroActive);
    this.set('warning', state.wrongWay ? 'WRONG WAY' : '');
    this.set('drift', state.driftRun >= 10 ? `DRIFT ${Math.round(state.driftRun)}` : '');

    if (this.messageTimer > 0 && (this.messageTimer -= dt) <= 0) this.set('message', '');
    if (this.countTimer > 0 && (this.countTimer -= dt) <= 0) this.set('count', '');
    if (this.bannerTimer > 0 && (this.bannerTimer -= dt) <= 0) this.hideBanner();

    this.mapClock += dt;
    if (this.mapClock >= 0.066) {
      this.mapClock = 0;
      this.drawMap(dots);
    }
  }

  private drawMap(dots: readonly Dot[]): void {
    const context = this.map.getContext('2d')!;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.map.width, this.map.height);
    context.drawImage(this.mapBase, 0, 0);
    context.scale(2, 2);
    for (const dot of [...dots].sort((a, b) => Number(a.isPlayer) - Number(b.isPlayer))) {
      context.beginPath();
      context.arc(this.mapping.x(dot.x), this.mapping.y(dot.z), dot.isPlayer ? 4.6 : 3.2, 0, Math.PI * 2);
      context.fillStyle = dot.isPlayer ? '#ff2b3d' : '#45b6ff';
      context.fill();
      if (dot.isPlayer) {
        context.lineWidth = 1.5;
        context.strokeStyle = '#fff';
        context.stroke();
      }
    }
  }

  /**
   * Screen-level arrival of the race: the HUD fades in after `delayMs`. The fade is
   * decorative; it is also taken off by a timer, so the controls are never left invisible.
   */
  intro(delayMs: number): void {
    window.setTimeout(() => {
      replay(this.element, 'intro');
      window.setTimeout(() => this.element.classList.remove('intro'), 900);
    }, Math.max(0, delayMs));
  }

  /** Called by the race with every countdown number and with GO. Presentation only. */
  countdown(value: number | 'GO'): void {
    const element = this.fields.get('count')!;
    const lamps = this.fields.get('lamps')!;
    this.cache.delete('count');
    this.set('count', String(value));
    element.classList.toggle('go', value === 'GO');
    this.popNumber(element, value === 'GO');
    lamps.dataset.state = value === 'GO' ? 'go' : String(value);
    lamps.classList.add('show');
    // The start lights go out a moment after GO.
    window.clearTimeout(this.lampsTimer);
    if (value === 'GO') this.lampsTimer = window.setTimeout(() => lamps.classList.remove('show'), 1400);
    // The branded start banner rides along for the first count only.
    if (typeof value === 'number' && this.banner.style.opacity === '0') {
      this.showBanner();
      this.bannerTimer = 2.4;
    }
    this.countTimer = value === 'GO' ? 0.9 : 1.1;
  }

  /**
   * The number pops in: large and clear first, settling to its size. Played with
   * inline styles on a timer, so the number is never left invisible, however slow the device.
   */
  private popNumber(element: HTMLElement, go: boolean): void {
    this.pop?.cancel();
    this.pop = null;
    window.clearTimeout(this.popGuard);
    const clear = () => {
      element.style.removeProperty('transform');
      element.style.removeProperty('--sweep');
    };
    clear();
    element.classList.remove('pop');
    element.style.removeProperty('opacity');
    if (reducedMotion()) return;
    this.popGuard = window.setTimeout(clear, go ? 400 : 300);
    if (go) {
      this.goTimer = GO_S;
      element.style.setProperty('--sweep', '0');
    } else {
      this.goTimer = 0;
    }
    const scaleFrom = go ? 1.55 : 1.8;
    this.pop = tween(go ? 320 : 240, (t) => {
      if (t >= 1) {
        window.clearTimeout(this.popGuard);
        clear();
        return;
      }
      const ease = 1 - (1 - t) ** 3;
      element.style.transform = `scale(${(scaleFrom + (1 - scaleFrom) * ease).toFixed(3)})`;
    });
  }

  private showBanner(): void {
    this.bannerFade?.cancel();
    this.banner.style.transform = 'translate(-50%, -4px)';
    this.bannerFade = tween(260, (t) => {
      const ease = 1 - (1 - t) ** 3;
      this.banner.style.opacity = String(t);
      this.banner.style.transform = t >= 1 ? 'translate(-50%, 0)' : `translate(-50%, ${(-4 * (1 - ease)).toFixed(2)}px)`;
    });
  }

  private hideBanner(): void {
    this.bannerFade?.cancel();
    this.bannerFade = tween(300, (t) => this.banner.style.opacity = String(1 - t));
  }

  message(text: string, kind: MessageKind = 'info', seconds = 2.2): void {
    const element = this.fields.get('message')!;
    element.dataset.kind = kind;
    this.cache.delete('message');
    this.set('message', text);
    this.messageTimer = seconds;
  }

  hint(text: string | null): void {
    this.set('hint', text ?? '');
  }
}
