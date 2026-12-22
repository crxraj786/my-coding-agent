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
import logoUrl from '../assets/logo.webp';
import type { UiContext } from './context';
import { button, coins, h, icon, stars, uiHooks } from './dom';
import type { Screen } from './screenManager';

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

export function loadingScreen(config: RaceConfig): LoadingScreen {
  const track = getTrack(config.trackId);
  const fill = h('span');
  const status = h('p', { class: 'loading-status', role: 'status' }, 'Preparing…');
  const element = h('div', { class: 'screen solid loading', 'data-screen': 'loading' },
    h('img', { src: logoUrl, alt: '' }),
    h('h1', null, config.kind === 'tutorial' ? 'Tutorial' : track.name),
    h('p', { class: 'muted' }, track.environment),
    h('div', { class: 'progress' }, fill),
    status,
    h('p', { class: 'tip' }, `Tip: ${TIPS[Math.floor(Math.random() * TIPS.length)]}`),
  );
  return {
    id: 'loading', element,
    onBack: () => true,
    progress(fraction, text) {
      fill.style.width = `${Math.round(fraction * 100)}%`;
      status.textContent = text;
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
  // One chime per star earned, after the finish fanfare.
  for (let i = 0; earnsStars && i < reward.stars; i++) window.setTimeout(() => uiHooks.sound('star'), 500 + i * 260);

  const element = h('div', { class: 'screen overlay results', 'data-screen': 'results' },
    h('div', { class: 'panel' },
      h('div', { class: 'results-main' },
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
          reward.lines.map((line) => h('div', null, h('span', null, line.label), coins(line.amount))),
          h('div', { class: 'total' }, h('span', null, 'Earned'), coins(reward.total)),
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
  return {
    id: 'results', element,
    onBack: () => {
      view.menu();
      return true;
    },
  };
}
