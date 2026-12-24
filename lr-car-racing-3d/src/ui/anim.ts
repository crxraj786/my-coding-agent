/** Small presentation helpers shared by the screens. Nothing here owns game state. */

/** Animations may be skipped when the player asked their device for less motion. */
export function reducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Runs a CSS entrance-animation class again. Restarting is best effort: the
 * class is in place and the element is in its final, fully visible state
 * before this returns, so nothing depends on the animation actually playing.
 */
export function replay(element: HTMLElement, className: string): void {
  element.classList.remove(className);
  // Style and layout are recalculated at once, so the animation really starts from its first frame.
  void getComputedStyle(element).animationName;
  void element.offsetWidth;
  element.classList.add(className);
}

export interface Tween {
  cancel(): void;
  /** Shows the final state at once. */
  finish(): void;
}

/**
 * Fades an element in with inline styles, driven by timers rather than by the
 * browser's animation clock. On a slow device that clock can stand still for
 * long stretches while a race is drawing its first frames, and a CSS fade would
 * then stay invisible; this fade always ends in the visible state.
 */
export function fadeIn(element: HTMLElement, durationMs: number): Tween {
  return tween(durationMs, (t) => {
    if (t >= 1) {
      element.style.removeProperty('opacity');
      element.style.removeProperty('transform');
      return;
    }
    element.style.opacity = String(t);
    element.style.transform = `translateY(${((1 - t) * 6).toFixed(2)}px)`;
  });
}

/**
 * Runs `step` with the progress 0 → 1 on timer ticks. Always ends with `step(1)` and then `onEnd()`.
 * `cancel()` stops both.
 */
export function tween(durationMs: number, step: (progress: number) => void, onEnd?: () => void): Tween {
  let timer = 0;
  let done = false;
  const started = performance.now();
  const end = () => {
    if (done) return;
    done = true;
    window.clearInterval(timer);
    step(1);
    onEnd?.();
  };
  if (durationMs <= 0) {
    end();
  } else {
    step(0);
    timer = window.setInterval(() => {
      const t = (performance.now() - started) / durationMs;
      if (t >= 1) end();
      else step(t * t * (3 - 2 * t));
    }, 16);
  }
  return {
    cancel() {
      done = true;
      window.clearInterval(timer);
    },
    finish: end,
  };
}

/**
 * Calls `step` once per frame with the eased progress (0 → 1) until it reaches 1.
 * Returns a cancel function, so a screen that closes mid-way never keeps running.
 */
export function animate(durationMs: number, step: (progress: number) => void): () => void {
  let frame = 0;
  let finished = false;
  const started = performance.now();
  // Never slower than a timer: the value always reaches its target.
  const guard = window.setTimeout(() => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    step(1);
  }, durationMs + 80);
  const tick = (now: number) => {
    if (finished) return;
    const t = Math.min(1, (now - started) / durationMs);
    step(1 - (1 - t) ** 3);
    if (t < 1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => {
    finished = true;
    window.clearTimeout(guard);
    cancelAnimationFrame(frame);
  };
}

export interface CountUp {
  element: HTMLElement;
  /** Plays the count-up from zero. A repeat call is ignored while one is running. */
  start(): void;
  /** Removes the screen; stops any running animation. */
  stop(): void;
}

/**
 * A number that counts up to `target`. Display only: the real value is already
 * in the save and is what assistive technology is told.
 */
export function countUp(target: number, format: (value: number) => string, durationMs = 700): CountUp {
  const element = document.createElement('span');
  const shown = document.createTextNode(format(target));
  const hidden = document.createElement('span');
  hidden.className = 'sr-only';
  hidden.textContent = format(target);
  element.append(shown, hidden);
  let cancel: (() => void) | null = null;
  return {
    element,
    start() {
      if (cancel) return;
      if (reducedMotion() || !(target > 0) || !Number.isFinite(target)) return;
      shown.nodeValue = format(0);
      cancel = animate(durationMs, (progress) => {
        shown.nodeValue = format(Math.round(target * progress));
        if (progress >= 1) cancel = null;
      });
    },
    stop() {
      cancel?.();
      cancel = null;
      shown.nodeValue = format(target);
    },
  };
}
