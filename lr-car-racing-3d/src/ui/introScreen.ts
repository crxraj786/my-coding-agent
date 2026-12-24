/**
 * Cinematic launch intro. Presentation only: the showroom car that is already
 * rendering behind the canvas is revealed through a dark vignette, then the
 * official logo. It plays on the first launch of a build only, lasts five seconds
 * at most and can be skipped from the moment it appears.
 */
import type { UiContext } from './context';
import { GAME_NAME, logoMark, wordmark } from './branding';
import { button, h } from './dom';
import type { Screen } from './screenManager';

const SEEN_KEY = 'lr.intro.v1';
/** Upper bound. The logo reveal is finished by about three seconds. */
export const INTRO_MS = 5000;
/**
 * By this time the logo reveal is over. The intro is then put into its finished state outright,
 * so a device whose animation clock is standing still can never leave the logo invisible.
 */
const INTRO_REVEAL_MS = 2300;

export function introSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* Storage disabled: the intro simply plays again next time. */
  }
}

/** `next` runs exactly once, when the intro has left (skipped, Back, tap or its time limit). */
export function introScreen(context: UiContext, next: () => void): Screen {
  let finished = false;
  /** Waiting: built but not shown. Showing: on screen. Left: taken off the stack. */
  let state: 'waiting' | 'showing' | 'left' = 'waiting';
  let timer = 0;
  /** Milliseconds of visible time left before the intro ends by itself. */
  let remaining = INTRO_MS;
  let resumedAt = 0;
  let revealTimer = 0;

  const element = h('div', { class: 'screen intro', 'data-screen': 'intro', role: 'dialog', 'aria-label': `${GAME_NAME} intro` },
    h('div', { class: 'intro-scrim' }),
    h('div', { class: 'intro-stage' },
      logoMark('intro-logo'),
      h('div', { class: 'intro-sweep' }),
      wordmark('intro-tag'),
    ),
    h('p', { class: 'intro-hint' }, 'Tap anywhere to continue'),
    button(['Skip', h('i', { class: 'chev' })], () => finish(), { class: 'ghost intro-skip', id: 'intro-skip', label: 'Skip intro' }),
  );

  const pauseTimer = () => {
    if (!timer) return;
    window.clearTimeout(timer);
    timer = 0;
    remaining = Math.max(0, remaining - (performance.now() - resumedAt));
  };
  const resumeTimer = () => {
    if (timer || finished || state !== 'showing') return;
    resumedAt = performance.now();
    timer = window.setTimeout(finish, remaining);
  };

  const clear = () => {
    if (timer) window.clearTimeout(timer);
    timer = 0;
    if (revealTimer) window.clearTimeout(revealTimer);
    revealTimer = 0;
    window.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', onVisibility);
    element.removeEventListener('click', onTap);
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    clear();
    markSeen();
    // The menu is already underneath; pop() presents it with its own fade.
    if (state !== 'left' && context.screens.current === screen) context.screens.pop();
    next();
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' && event.key !== 'Enter' && event.key !== ' ') return;
    // Handled here so the app's own Escape/Back handling does not also act on it.
    event.preventDefault();
    event.stopPropagation();
    finish();
  };
  // The skip is taken on the click, not on the press: the menu underneath is swapped in only once
  // the click has been delivered to this screen, so the same tap can never also press a menu button.
  const onTap = (event: MouseEvent) => {
    if ((event.target as HTMLElement | null)?.closest('button')) return;
    event.preventDefault();
    event.stopPropagation();
    finish();
  };
  // Hidden (app sent to the background, phone locked): the intro waits, then carries on where it was.
  const onVisibility = () => {
    if (document.hidden) pauseTimer();
    else resumeTimer();
  };

  const screen: Screen = {
    id: 'intro',
    element,
    // Back always dismisses the intro; it never exits the app from here.
    onBack: () => {
      finish();
      return true;
    },
    onShow: () => {
      state = 'showing';
      window.addEventListener('keydown', onKey, true);
      document.addEventListener('visibilitychange', onVisibility);
      element.addEventListener('click', onTap);
      // The reveal animation is decorative; this timer guarantees the logo is shown in full.
      revealTimer = window.setTimeout(() => element.classList.add('revealed'), INTRO_REVEAL_MS);
      if (!document.hidden) resumeTimer();
    },
    // Taken off the stack from elsewhere: by finish() itself, or by a change of screen before it ended.
    onClose: () => {
      state = 'left';
      const wasShowing = !finished;
      clear();
      markSeen();
      if (wasShowing) finish();
    },
  };
  return screen;
}
