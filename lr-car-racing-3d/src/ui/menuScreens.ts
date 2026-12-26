/** Main menu, race setup, career, settings, how-to and credits. */
import { CAREER_EVENTS, CHAPTERS, MAX_STARS, type CareerEvent } from '../config/career';
import { DIFFICULTIES, DIFFICULTY_IDS } from '../config/difficulty';
import { TRACKS, getTrack, type TrackConfig } from '../config/tracks';
import { getVehicle } from '../config/vehicles';
import { formatTime } from '../core/math';
import { chapterUnlocked, eventUnlocked, totalStars } from '../economy/economy';
import { QUICK_OPPONENTS, careerConfig, type RaceConfig } from '../race/setup';
import { computeTimeTargets } from '../race/targets';
import type { RaceMode } from '../race/director';
import { defaultSettings, type Settings } from '../save/schema';
import notices from '../assets/third-party-notices.txt?raw';
import { GAME_NAME, logoMark } from './branding';
import type { UiContext } from './context';
import { button, coins, h, icon, pips, stars, type ButtonOptions, type Child, type IconName } from './dom';
import type { Screen } from './screenManager';
import { loadTrack, trackOutline } from './trackPreview';
import { carSilhouette } from './vehicleUi';

const TRACK_BLUE: Record<TrackConfig['theme'], string> = {
  city: '#38b6ff', coastal: '#ff7a3d', desert: '#ffb020', alpine: '#7fd4ff', mixed: '#9bd36a', airport: '#e8edf5',
};

const MODES: Array<{ id: RaceMode; name: string; text: string }> = [
  { id: 'circuit', name: 'Circuit Race', text: `Beat ${QUICK_OPPONENTS} rivals over the laps.` },
  { id: 'timetrial', name: 'Time Trial', text: 'Just you, the clock and medal times.' },
  { id: 'free', name: 'Free Drive', text: 'No pressure. Learn the track.' },
];

export function header(title: string, context: UiContext, extra: Child = null): HTMLElement {
  return h('header', { class: 'topbar' },
    button('‹ Back', () => context.screens.back(), { class: 'ghost back', sound: 'back', id: 'back' }),
    h('h1', null, title),
    h('div', { class: 'topbar-extra' }, extra, coins(context.save.data.coins), logoMark('brand-header')),
  );
}

export function mainMenu(context: UiContext): Screen {
  const element = h('div', { class: 'screen menu', 'data-screen': 'menu' });
  const render = () => {
    const data = context.save.data;
    const car = getVehicle(data.selectedCar);
    const item = (name: IconName, label: string, press: () => void, options: ButtonOptions) =>
      button([icon(name), h('span', null, label)], press, { ...options, class: `menu-item ${options.class ?? ''}`.trim() });
    element.replaceChildren(
      h('div', { class: 'menu-left' },
        logoMark('menu-logo'),
        h('span', { class: 'menu-name' }, GAME_NAME),
        h('nav', { class: 'menu-buttons' },
          button([icon('flag'), h('span', null, 'Play'), h('i', { class: 'chev' })], () => context.openPlay(), { class: 'primary big play', id: 'play' }),
          item('trophy', 'Career', () => context.openCareer(), { id: 'career' }),
          item('car', 'Garage', () => context.openGarage(), { id: 'garage' }),
          item('gear', 'Settings', () => context.openSettings(false), { id: 'settings' }),
          item('help', 'How to play', () => context.openHowTo(), { id: 'howto' }),
          context.exitApp ? button('Exit', () => context.exitApp?.(), { class: 'ghost exit', sound: 'back' }) : null,
        ),
      ),
      h('div', { class: 'menu-top' },
        h('span', { class: 'chip' }, h('i', { class: 'star on' }, '★'), `${totalStars(data)}/${MAX_STARS}`),
        h('span', { class: 'chip' }, coins(data.coins)),
      ),
      h('div', { class: 'menu-car' }, carSilhouette(), h('strong', null, car.name), h('span', null, car.vehicleClass)),
      h('div', { class: 'menu-version' }, `v${context.version} · offline · no ads`),
    );
  };
  return { id: 'menu', element, onShow: render };
}

export function playScreen(context: UiContext): Screen {
  const element = h('div', { class: 'screen solid setup', 'data-screen': 'play' });
  const choice = { ...context.save.data.quickRace };
  let mode: RaceMode = 'circuit';

  const start = () => {
    void context.save.update((d) => (d.quickRace = { ...choice }));
    const config: RaceConfig = {
      kind: 'quick', mode, trackId: choice.trackId, laps: mode === 'free' ? 1 : choice.laps,
      difficulty: mode === 'circuit' ? choice.difficulty : 'normal', opponents: mode === 'circuit' ? QUICK_OPPONENTS : 0,
    };
    context.startRace(config);
  };

  const render = () => {
    const data = context.save.data;
    const car = getVehicle(data.selectedCar);
    const laps = (delta: number) => {
      choice.laps = Math.min(5, Math.max(1, choice.laps + delta));
      render();
    };
    const scroll = element.querySelector('.setup-body')?.scrollTop ?? 0;
    const body = h('div', { class: 'setup-body' },
      h('div', { class: 'mode-row' }, MODES.map((m) =>
        button([h('strong', null, m.name), h('small', null, m.text)], () => {
          mode = m.id;
          render();
        }, { class: `card mode ${m.id === mode ? 'selected' : ''}`, id: `mode-${m.id}` }),
      )),
      h('div', { class: 'track-row' }, TRACKS.map((t) => {
        const track = loadTrack(t.id);
        const best = data.bestLaps[t.id];
        const selected = t.id === choice.trackId;
        const outline = trackOutline(t.id, 104, 64, selected ? '#ffffff' : '#c9d2de');
        return button([
          h('span', { class: 'track-thumb', style: `--accent:${TRACK_BLUE[t.theme]}` }, outline, h('i', { class: 'track-sheen' })),
          h('strong', null, t.name),
          h('small', null, t.environment),
          h('small', { class: 'track-facts' }, pips(t.difficulty), ` · ${(track.length / 1000).toFixed(1)} km`),
          h('small', { class: 'best' }, best ? `Best lap ${formatTime(best)}` : 'No lap yet'),
        ], () => {
          if (choice.trackId === t.id) return;
          choice.trackId = t.id;
          // The new highlight animates in on the freshly built cards.
          render();
          element.querySelector(`[data-id="track-${t.id}"]`)?.classList.add('just-picked');
        }, { class: `card track ${selected ? 'selected' : ''}`, id: `track-${t.id}` });
      })),
    );
    element.replaceChildren(
      header('Quick play', context),
      body,
      h('footer', { class: 'setup-footer' },
        mode === 'free' ? null : h('div', { class: 'field' },
          h('label', null, 'Laps'),
          h('div', { class: 'stepper' },
            button('−', () => laps(-1), { label: 'Fewer laps', disabled: choice.laps <= 1 }),
            h('output', null, String(choice.laps)),
            button('+', () => laps(1), { label: 'More laps', disabled: choice.laps >= 5 }),
          ),
        ),
        mode !== 'circuit' ? null : h('div', { class: 'field' },
          h('label', null, 'Difficulty'),
          h('div', { class: 'segmented' }, DIFFICULTY_IDS.map((id) =>
            button(DIFFICULTIES[id].name, () => {
              choice.difficulty = id;
              render();
            }, { class: id === choice.difficulty ? 'selected' : '', id: `difficulty-${id}` }),
          )),
        ),
        h('div', { class: 'field car-field' },
          h('label', null, 'Car'),
          button([car.name, h('small', null, 'Change')], () => context.openGarage(), { class: 'car-chip' }),
        ),
        button(['Start', icon('play')], start, { class: 'primary big start', id: 'start' }),
      ),
    );
    body.scrollTop = scroll;
  };
  return { id: 'play', element, onShow: render };
}

function eventSummary(event: CareerEvent): string {
  const mode = event.mode === 'circuit' ? `Race · ${event.opponents} rivals` : 'Time trial';
  return `${mode} · ${event.laps} laps · ${DIFFICULTIES[event.difficulty].name}`;
}

export function careerScreen(context: UiContext): Screen {
  const element = h('div', { class: 'screen solid career', 'data-screen': 'career' });
  const render = () => {
    const data = context.save.data;
    const earned = totalStars(data);
    element.replaceChildren(
      header('Career', context, h('span', { class: 'chip' }, h('i', { class: 'star on' }, '★'), `${earned}/${MAX_STARS}`)),
      h('div', { class: 'chapters' }, CHAPTERS.map((chapter) => {
        const open = chapterUnlocked(data, chapter);
        return h('section', { class: `chapter panel ${open ? '' : 'locked'}` },
          h('h2', null, chapter.name),
          h('p', null, open ? chapter.subtitle : `Locked · needs ${chapter.requiredStars} ★ (you have ${earned})`),
          chapter.events.map((event, i) => {
            const unlocked = eventUnlocked(data, event.id);
            const progress = data.career[event.id];
            const hint = !open ? `Needs ${chapter.requiredStars} ★` : unlocked ? eventSummary(event)
              : `Finish “${chapter.events[i - 1]!.name}” with a star`;
            return button([
              h('span', { class: 'event-head' }, h('strong', null, event.name), unlocked ? stars(progress?.stars ?? 0) : icon('lock')),
              h('small', null, `${getTrack(event.trackId).name} · ${hint}`),
            ], () => context.screens.push(eventScreen(context, event)), {
              class: `event ${progress?.stars ? 'done' : ''}`, disabled: !unlocked, id: `event-${event.id}`,
            });
          }),
        );
      })),
    );
  };
  return { id: 'career', element, onShow: render };
}

export function eventScreen(context: UiContext, event: CareerEvent): Screen {
  const element = h('div', { class: 'screen solid event-detail', 'data-screen': 'event' });
  const render = () => {
    const data = context.save.data;
    const car = getVehicle(data.selectedCar);
    const progress = data.career[event.id];
    const track = getTrack(event.trackId);
    const rival = getVehicle(event.rivalCar);
    let goals: string[];
    if (event.mode === 'timetrial') {
      const targets = computeTimeTargets(loadTrack(event.trackId), event.rivalCar, event.laps);
      goals = [`★★★ Gold: ${formatTime(targets.gold)}`, `★★ Silver: ${formatTime(targets.silver)}`, `★ Bronze: ${formatTime(targets.bronze)}`];
    } else {
      goals = ['★★★ Finish 1st', '★★ Finish 2nd', '★ Finish 3rd'];
    }
    element.replaceChildren(
      header(event.name, context),
      h('div', { class: 'detail-columns' },
        h('div', { class: 'panel' },
          trackOutline(event.trackId, 220, 140),
          h('h3', null, track.name),
          h('p', null, track.environment),
          h('p', null, eventSummary(event)),
          h('p', { class: 'muted' }, `Rivals drive the ${rival.name} class.`),
        ),
        h('div', { class: 'panel' },
          h('h3', null, 'Goals'),
          h('ul', { class: 'goals' }, goals.map((g) => h('li', null, g))),
          h('h3', null, 'Rewards'),
          h('p', null, 'Purse ', coins(event.purse), progress?.stars ? '' : ' plus a 50% first-time bonus'),
          h('p', { class: 'muted' }, progress?.bestTime ? `Your best: ${formatTime(progress.bestTime)}` : 'Not completed yet'),
          h('div', { class: 'field car-field' },
            h('label', null, 'Your car'),
            button([car.name, h('small', null, 'Change')], () => context.openGarage(), { class: 'car-chip' }),
          ),
          button(['Start event', icon('play')], () => context.startRace(careerConfig(event)), { class: 'primary big', id: 'start' }),
        ),
      ),
    );
  };
  return { id: 'event', element, onShow: render };
}

export function nextEvent(data: UiContext['save']['data'], after: string): CareerEvent | null {
  const i = CAREER_EVENTS.findIndex((e) => e.id === after);
  const next = CAREER_EVENTS[i + 1];
  return i >= 0 && next && eventUnlocked(data, next.id) ? next : null;
}

export function settingsScreen(context: UiContext, inRace: boolean): Screen {
  const element = h('div', { class: `screen solid settings ${inRace ? 'in-race' : ''}`, 'data-screen': 'settings' });
  const change = (apply: (s: Settings) => void) => {
    context.changeSettings(apply);
    render();
  };

  const row = (label: string, control: Child, note: Child = null) =>
    h('div', { class: 'setting' }, h('div', null, h('label', null, label), note ? h('small', null, note) : null), control);

  const choice = <K extends keyof Settings>(key: K, options: Array<[Settings[K], string]>) =>
    h('div', { class: 'segmented' }, options.map(([value, name]) =>
      button(name, () => change((s) => (s[key] = value)), {
        class: context.save.data.settings[key] === value ? 'selected' : '', id: `set-${key}-${String(value)}`,
      }),
    ));

  const toggle = (key: 'cameraShake' | 'speedEffects' | 'vibration' | 'mirrorControls' | 'autoAccelerate' | 'steeringAssist' | 'stabilityAssist') => {
    const on = context.save.data.settings[key];
    return button(on ? 'On' : 'Off', () => change((s) => (s[key] = !on)), { class: `toggle ${on ? 'selected' : ''}`, id: `set-${key}` });
  };

  const slider = (key: 'musicVolume' | 'sfxVolume') => {
    const value = Math.round(context.save.data.settings[key] * 100);
    const output = h('output', null, `${value}%`);
    return h('div', { class: 'slider' },
      h('input', {
        type: 'range', min: 0, max: 100, step: 5, value, 'aria-label': key === 'musicVolume' ? 'Music volume' : 'Effects volume',
        onInput: (e: Event) => {
          const next = Number((e.target as HTMLInputElement).value);
          output.textContent = `${next}%`;
          context.changeSettings((s) => (s[key] = next / 100));
        },
      }),
      output,
    );
  };

  const resetSettings = async () => {
    const ok = await context.screens.confirm({ title: 'Reset settings?', body: 'Graphics, audio and control settings return to their defaults.', confirm: 'Reset' });
    if (!ok) return;
    change((s) => Object.assign(s, defaultSettings()));
  };

  const resetProgress = async () => {
    const first = await context.screens.confirm({ title: 'Erase all progress?', body: 'Coins, cars, upgrades and career stars will be lost.', confirm: 'Continue', danger: true });
    if (!first) return;
    const second = await context.screens.confirm({ title: 'Are you sure?', body: 'This cannot be undone.', confirm: 'Erase everything', danger: true });
    if (!second) return;
    await context.resetProgress();
    context.screens.toast('Progress erased.');
    render();
  };

  const render = () => {
    const scroll = element.querySelector('.settings-body')?.scrollTop ?? 0;
    const body = h('div', { class: 'settings-body' },
      h('div', { class: 'panel' },
        h('h3', null, 'Graphics & audio'),
        row('Graphics', choice('quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Med'], ['high', 'High']]),
          inRace ? 'Applies when you restart the race' : `Auto uses ${context.deviceTier} on this device`),
        row('Music', slider('musicVolume')),
        row('Sound effects', slider('sfxVolume')),
        row('Camera', choice('cameraMode', [['chase', 'Chase'], ['close', 'Close']])),
        row('Camera shake', toggle('cameraShake')),
        row('Speed effects', toggle('speedEffects'), 'Speed lines and view stretch'),
      ),
      h('div', { class: 'panel' },
        h('h3', null, 'Controls'),
        row('Button size', choice('buttonSize', [['small', 'S'], ['medium', 'M'], ['large', 'L']])),
        row('Swap sides', toggle('mirrorControls'), 'Pedals left, steering right'),
        row('Auto-accelerate', toggle('autoAccelerate'), 'Gas is held for you'),
        row('Steering assist', toggle('steeringAssist'), 'Gentle straightening at speed'),
        row('Stability assist', toggle('stabilityAssist'), 'Helps prevent spins'),
        row('Vibration', toggle('vibration')),
      ),
      inRace ? null : h('div', { class: 'settings-actions' },
        button('Replay tutorial', () => context.startTutorial(), { id: 'tutorial' }),
        button('Credits & licences', () => context.openCredits()),
        button('Reset settings', () => void resetSettings(), { class: 'ghost' }),
        button('Erase progress', () => void resetProgress(), { class: 'danger', id: 'erase' }),
      ),
    );
    element.replaceChildren(header('Settings', context), body);
    body.scrollTop = scroll;
  };
  return { id: 'settings', element, onShow: render };
}

const CONTROLS: Array<[string | Array<'left' | 'right' | 'reset' | 'pause'>, string, string]> = [
  [['left', 'right'], 'Steer', '← → or A D'],
  ['GAS', 'Accelerate', '↑ or W'],
  ['BRAKE', 'Brake, then hold to reverse', '↓ or S'],
  ['DRIFT', 'Handbrake slide', 'Space'],
  ['NITRO', 'Boost while the bar has charge', 'Shift or N'],
  [['reset'], 'Put a stuck car back on the road', 'R'],
  [['pause'], 'Pause', 'Esc or P'],
];

export function howToScreen(context: UiContext): Screen {
  const element = h('div', { class: 'screen solid howto', 'data-screen': 'howto' });
  const render = () => element.replaceChildren(
    header('How to play', context),
    h('div', { class: 'detail-columns' },
      h('div', { class: 'panel' },
        h('h3', null, 'Controls'),
        h('table', null, h('tbody', null, CONTROLS.map(([key, text, keyboard]) =>
          h('tr', null, h('td', null, h('kbd', null, typeof key === 'string' ? key : key.map((name) => icon(name)))),
            h('td', null, text), h('td', { class: 'muted' }, keyboard)),
        ))),
      ),
      h('div', { class: 'panel' },
        h('h3', null, 'Racing'),
        h('ul', null,
          h('li', null, 'Brake before the corner, turn in, then power out.'),
          h('li', null, 'Drifting recharges nitro three times faster.'),
          h('li', null, 'Grass, sand and dirt are slow. Damp tarmac grips less.'),
          h('li', null, 'Laps only count if you pass every checkpoint in order.'),
        ),
        button(['Play the tutorial', icon('play')], () => context.startTutorial(), { class: 'primary', id: 'tutorial' }),
      ),
    ),
  );
  return { id: 'howto', element, onShow: render };
}

export function creditsScreen(context: UiContext): Screen {
  const element = h('div', { class: 'screen solid credits', 'data-screen': 'credits' });
  const render = () => element.replaceChildren(
    header('Credits & licences', context),
    h('div', { class: 'panel scroll' },
      h('p', null, 'LR Car Racing 3D. All cars, tracks, textures, sounds and music are original and generated by the game. Car names are fictional.'),
      h('p', null, 'Logo supplied by the game owner.'),
      h('h3', null, 'Open-source software'),
      h('ul', null,
        h('li', null, 'three.js — MIT licence, © three.js authors'),
        h('li', null, 'Capacitor — MIT licence, © Drifty Co. and Ionic'),
        h('li', null, 'Barlow typeface — SIL Open Font Licence 1.1, © The Barlow Project Authors'),
        h('li', null, 'Rajdhani typeface — SIL Open Font Licence 1.1, © Indian Type Foundry'),
        h('li', null, 'AndroidX, Kotlin, Guava and Apache Cordova libraries — Apache Licence 2.0'),
      ),
      h('details', null,
        h('summary', null, 'Full licence texts'),
        h('pre', { class: 'notices' }, notices),
      ),
      h('h3', null, 'Privacy'),
      h('p', null, 'The game works offline, collects no personal data and contains no ads or purchases. Progress is stored only on this device.'),
    ),
  );
  return { id: 'credits', element, onShow: render };
}
