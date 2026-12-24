/** Loading, pause and results screens. */
import { CHAPTERS } from '../config/career';
import { getTrack } from '../config/tracks';
import { VEHICLES } from '../config/vehicles';
import { formatTime, ordinal } from '../core/math';
import { chapterUnlocked, totalStars } from '../economy/economy';
import type { Reward, TimeTargets } from '../race/rewards';
import type { RaceConfig } from '../race/setup';
import type { RaceResult } from '../race/simulation';
import type { SaveData } from '../save/schema';
import { countUp, reducedMotion, replay } from './anim';
import { logoMark } from './branding';
import type { UiContext } from './context';
import { button, h, icon, stars, uiHooks, type Child } from './dom';
import type { Screen } from './screenManager';
import { trackOutline } from './trackPreview';

export const TIPS = [
  'Brake in a straight line, then turn in.',
  'Drifting recharges nitro three times faster.',
  'Use nitro on corner exits and long straights.',
  'Grass and sand are slow. Keep two wheels on the tarmac.',
  'Stuck against a barrier? The reset button puts you back on the road.',
  'Damp patches lengthen braking distances.',
  'Weight reduction improves acceleration, braking and turn-in.',
];

export interface LoadingScreen extends Screen {
  progress(fraction: number, status: string): void;
}

/** Sky, horizon and ground colours per environment, as in the 3D themes. */
const SKY: Record<string, [string, string]> = {
  city: ['#070b24', '#7a4a7e'], coastal: ['#2a63b0', '#ffd2a0'], desert: ['#2f72c8', '#f0dcb0'], alpine: ['#2b3b57', '#b7c3d4'],
};
const GROUND: Record<string, string> = { city: '#20242d', coastal: '#6f8a3c', desert: '#d2a866', alpine: '#dfe7ef' };

export function loadingScreen(config: RaceConfig): LoadingScreen {
  const track = getTrack(config.trackId);
  const tip = h('p', { class: 'tip' }, `Tip: ${TIPS[Math.floor(Math.random() * TIPS.length)]}`);
  const percent = h('span', { class: 'loading-percent' }, '0%');
  const fill = h('span');
  const status = h('p', { class: 'loading-status', role: 'status' }, 'Preparing…');
  const tipTimers: number[] = [];
  /** The column that holds everything drawn over the poster. */
  const body = h('div', { class: 'loading-body' });
  // Poster of the track being loaded. Drawn from the same colours the 3D scene uses.
  const art = h('div', { class: 'loading-art', 'aria-hidden': 'true', style: `--sky:${SKY[track.theme][0]};--horizon:${SKY[track.theme][1]};--ground:${GROUND[track.theme]}` });

  // A gentle drift of the poster (parallax) and a real progress readout. One frame loop,
  // stopped as soon as the screen closes. Without motion the poster simply sits still.
  let frame = 0;
  let started = 0;
  let fraction = 0;
  let moved = false;
  const drift = (now: number) => {
    if (!started) started = now;
    const t = (now - started) / 1000;
    art.style.transform = `scale(${(1.08 + fraction * 0.05).toFixed(4)}) translate(${(Math.sin(t * 0.35) * 1.1).toFixed(3)}%, ${(Math.cos(t * 0.27) * 0.7).toFixed(3)}%)`;
    // The content slides a little against the poster, and settles as the track nears ready.
    body.style.transform = `translate(${(Math.sin(t * 0.27) * -1.6 * (1 - fraction)).toFixed(2)}px, ${(Math.cos(t * 0.35) * -1.1 * (1 - fraction)).toFixed(2)}px)`;
    moved = true;
    frame = requestAnimationFrame(drift);
  };

  body.append(
    logoMark('loading-logo'),
    h('h1', null, config.kind === 'tutorial' ? 'Tutorial' : track.name),
    h('p', { class: 'muted' }, track.environment),
    trackOutline(config.trackId, Math.max(90, Math.min(150, Math.round(window.innerHeight * 0.3))), Math.max(50, Math.min(84, Math.round(window.innerHeight * 0.17))), '#e8eef7'),
    h('div', { class: 'progress' }, fill),
    h('div', { class: 'loading-line' }, status, percent),
    tip,
  );
  const element = h('div', { class: 'screen solid loading', 'data-screen': 'loading' }, art, body);

  return {
    id: 'loading', element,
    onShow() {
      if (!reducedMotion()) frame = requestAnimationFrame(drift);
      // Without the drift loop, the poster still eases in slightly as loading advances.
      else art.style.transform = 'scale(1.08)';
      let index = TIPS.indexOf(tip.textContent!.replace(/^Tip: /, ''));
      // The tips rotate while a slow device loads; nothing is said out loud twice.
      const rotate = () => {
        replay(tip, 'swap');
        index = (index + 1) % TIPS.length;
        tip.textContent = `Tip: ${TIPS[index]}`;
        tipTimers.push(window.setTimeout(rotate, 3800));
      };
      tipTimers.push(window.setTimeout(rotate, 3800));
    },
    onBack: () => true,
    onClose() {
      cancelAnimationFrame(frame);
      if (moved) body.style.removeProperty('transform');
      for (const timer of tipTimers) window.clearTimeout(timer);
      tipTimers.length = 0;
    },
    progress(value, text) {
      // The value comes from the loading work itself; nothing here is simulated.
      fraction = Math.min(1, Math.max(0, value));
      fill.style.width = `${Math.round(fraction * 100)}%`;
      percent.textContent = `${Math.round(fraction * 100)}%`;
      if (!frame && !moved && !reducedMotion()) art.style.transform = `scale(${(1.08 + fraction * 0.05).toFixed(4)})`;
      // The same message on consecutive steps should not flicker.
      if (status.textContent !== text) {
        status.textContent = text;
        status.textContent = text;
        replay(status, 'swap');
      }
    },
  };
}

export interface PauseActions {
  tutorial: boolean;
  resume(): void;
  restart(): void;
  settings(): void;
  quit(): void;
}

export function pauseScreen(actions: PauseActions): Screen {
  const element = h('div', { class: 'screen overlay pause', 'data-screen': 'pause' },
    h('div', { class: 'panel' },
      logoMark('pause-brand'),
      h('h1', null, 'Paused'),
      button('Resume', actions.resume, { class: 'primary big', id: 'resume' }),
      button(actions.tutorial ? 'Restart tutorial' : 'Restart race', actions.restart, { id: 'restart' }),
      button('Settings', actions.settings, { id: 'settings' }),
      button(actions.tutorial ? 'Skip tutorial' : 'Quit to menu', actions.quit, { class: 'ghost', sound: 'back', id: 'quit' }),
    ),
  );
  return {
    id: 'pause', element,
    onBack: () => {
      actions.resume();
      return true;
    },
  };
}

export interface ResultsView {
  config: RaceConfig;
  result: RaceResult;
  reward: Reward;
  targets?: TimeTargets;
  newBestLap: boolean;
  newBestTime: boolean;
  /** Save as it was before this race, to announce fresh unlocks. */
  before: Readonly<SaveData>;
  retry(): void;
  next: (() => void) | null;
  menu(): void;
}

function unlocks(before: Readonly<SaveData>, after: Readonly<SaveData>): string[] {
  const had = totalStars(before);
  const has = totalStars(after);
  return [
    ...CHAPTERS.filter((c) => !chapterUnlocked(before, c) && chapterUnlocked(after, c)).map((c) => `${c.name} unlocked`),
    ...VEHICLES.filter((v) => v.unlockStars > had && v.unlockStars <= has).map((v) => `${v.name} available in the Garage`),
  ];
}

export function resultsScreen(context: UiContext, view: ResultsView): Screen {
  const { result, reward, config } = view;
  const player = result.player;
  const circuit = result.mode === 'circuit';
  const title = player.time === null ? 'Race over'
    : circuit ? (player.position === 1 ? 'Victory!' : `${ordinal(player.position)} place`)
    : reward.stars > 0 ? `${['', 'Bronze', 'Silver', 'Gold'][reward.stars]} medal` : 'Run complete';
  const earnsStars = config.kind === 'career' || result.mode === 'timetrial';
  const fresh = unlocks(view.before, context.save.data);
  const medals = ['gold', 'silver', 'bronze'] as const;
  const achieved = view.targets && player.time !== null ? medals.find((m) => player.time! <= view.targets![m]) : undefined;
  const winner = player.time !== null && (circuit ? player.position === 1 : reward.stars === 3);

  // Display-only count-up for the coins that were earned.
  const counters = new Set<ReturnType<typeof countUp>>();
  const rewardCoins = (amount: number): Child => {
    const counter = countUp(amount, (value) => value.toLocaleString('en-US'), 800);
    counters.add(counter);
    return h('span', { class: 'coins' }, h('i', { class: 'coin' }), counter.element);
  };

  const element = h('div', { class: `screen overlay results ${winner ? 'winner' : ''}`, 'data-screen': 'results' },
    h('div', { class: 'panel' },
      h('div', { class: 'results-main' },
        h('div', { class: 'results-brand' }, logoMark('results-logo'), h('span', { class: 'results-track' }, getTrack(config.trackId).name)),
        h('h1', null, title),
        earnsStars ? h('div', { class: 'results-stars' }, stars(reward.stars)) : null,
        h('dl', { class: 'summary' },
          h('dt', null, 'Time'), h('dd', null, player.time === null ? '—' : formatTime(player.time), view.newBestTime ? h('em', null, ' new record') : null),
          h('dt', null, 'Best lap'), h('dd', null, player.bestLap === null ? '—' : formatTime(player.bestLap), view.newBestLap ? h('em', null, ' new best') : null),
          h('dt', null, 'Top speed'), h('dd', null, `${result.topSpeedKmh} km/h`),
          h('dt', null, 'Drift score'), h('dd', null, String(result.driftScore)),
        ),
        fresh.map((text) => h('p', { class: 'unlock' }, `★ ${text}`)),
        context.save.writeFailed ? h('p', { class: 'warning-text' }, 'The save file could not be written. Free some storage space.') : null,
      ),
      h('div', { class: 'results-side' },
        circuit
          ? h('table', { class: 'standings' }, h('tbody', null, result.entries.map((e) =>
              h('tr', { class: e.isPlayer ? 'you' : '' },
                h('td', null, String(e.position)), h('td', null, e.name),
                h('td', null, e.time === null ? '—' : `${e.estimated ? '~' : ''}${formatTime(e.time)}`)))))
          : view.targets
            ? h('table', { class: 'standings' }, h('tbody', null, medals.map((medal) =>
                h('tr', { class: medal === achieved ? 'you' : '' },
                  h('td', null, medal[0]!.toUpperCase() + medal.slice(1)), h('td', null, formatTime(view.targets![medal]))))))
            : null,
        h('div', { class: 'rewards' },
          reward.lines.map((line) => h('div', null, h('span', null, line.label), rewardCoins(line.amount))),
          h('div', { class: 'total' }, h('span', null, 'Earned'), rewardCoins(reward.total)),
        ),
      ),
      h('div', { class: 'results-actions' },
        button('Menu', view.menu, { class: 'ghost', sound: 'back', id: 'menu' }),
        button('Garage', () => context.openGarage(), { id: 'garage' }),
        button('Retry', view.retry, { class: view.next ? '' : 'primary', id: 'retry' }),
        view.next ? button(['Next event', icon('play')], view.next, { class: 'primary', id: 'next' }) : null,
      ),
    ),
  );
  // One chime per star earned, after the finish fanfare. Cleared with the screen.
  const timers: number[] = [];
  for (let i = 0; earnsStars && i < reward.stars; i++) timers.push(window.setTimeout(() => uiHooks.sound('star'), 500 + i * 260));
  return {
    id: 'results', element,
    onShow() {
      for (const counter of counters) counter.start();
    },
    onClose() {
      for (const counter of counters) counter.stop();
      for (const timer of timers) window.clearTimeout(timer);
    },
    onBack: () => {
      view.menu();
      return true;
    },
  };
}
