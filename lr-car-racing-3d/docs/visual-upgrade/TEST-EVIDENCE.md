# Test evidence — Visual & Animation Upgrade (PRD v1.1)

Run on **24 December 2026**, against the frozen final build. Every result below was actually executed;
nothing is claimed without a run (PRD v1.1 §7 rule 10).

## Machine and method

| | |
| --- | --- |
| Machine | Linux sandbox, 2 CPU cores, no GPU |
| Renderer | WebGL 2 through SwiftShader (software) — slower and harsher than a real phone |
| Browser | Chromium via `puppeteer-core` |
| Viewports | 844×390, 640×360, 932×430, 915×412, 800×360 (notch), 1280×800, plus a rotation sweep |
| Builds under test | `vite build` (production, intro enabled) and `vite build --mode e2e` (exposes `window.__lr`) |
| `npx tsc --noEmit` | clean, with `noUnusedLocals` and `noUnusedParameters` on |

No physical Android device was used. See `KNOWN-ISSUES.md` §3.

## Results at a glance

| Suite | What it covers | Result |
| --- | --- | --- |
| `npm test` (vitest) | Unit tests: physics, race rules, save checksum, economy, track data | **72 / 72 passed** (26.3 s) |
| `npm run e2e` → `e2e/smoke.mjs` | Full game regression: race, persistence, garage, settings, career, tracks, tutorial, extras | **53 / 53 passed**, exit 0 |
| `e2e/presentation.mjs` | New acceptance suite for this upgrade | **37 / 37 passed**, exit 0 |
| `e2e/screens.mjs` | Layout audit, 4 screen sizes × 18 screens | **No layout problems found**, exit 0 |
| `npx vite build` | Production build | succeeds, 796 579 B JS |
| `npx vite build --mode e2e` | E2E build | succeeds |

All four suites were run **one at a time**, each alone on the machine, against the same frozen build.
(An earlier regression run was discarded and repeated because a rebuild and a concurrent browser run had
contaminated it — recorded here so the numbers above are not confused with it.)

## Regression detail — `e2e/smoke.mjs`, 53 / 53

Quick Race start → countdown → driving → finish → results → retry; Career events, unlocking, rewards
paid once and not twice; garage car select, paint, upgrade purchase; settings and quality tiers; save and
load across a restart (162 coins retained); a damaged save restores its backup with a notice; time trial
medal targets; first-run tutorial; losing focus pauses the race; **the race pauses and redraws after a
lost graphics context (brightness 57 → 60)**; restart returns to the countdown; resolution changes never
leave a blank frame (8 resizes, 0 blank); page errors: none.

This is the same 53-check baseline that passed before the upgrade, so race physics, controls, results,
economy and save behaviour match the pre-upgrade baseline, as PRD v1.1 §8 requires.

## Upgrade acceptance detail — `e2e/presentation.mjs`, 37 / 37

Production build (`dist`), cold context per scenario.

* **Launch and intro** — the intro appears on a first launch and shows the official logo unstretched;
  **the logo is fully visible while the intro plays**; **the Skip button is on screen after about 1.5 s**;
  skipping lands on the menu fully visible with no stale classes; skipping records that the intro has
  been seen; no debug handle exists in the production build; no errors during intro and skip.
* **Returning player** — a second launch goes straight to the menu without the intro; a valid saved game
  loads without a warning.
* **Intro played to the end** — it ends by itself within its time limit (**5 244 ms** after appearing,
  against a 5 000 ms design plus transition), and is then marked as seen.
* **One action per tap** — **a tap anywhere skips the intro**, and **one tap during the intro does
  exactly one thing: no menu screen opens behind it**; a double tap opens the next screen once, fully
  visible; two quick Back presses leave one visible menu with no stale fade; every menu screen opens and
  closes fully visible.
* **Loading** — the loading screen shows the logo, a status line and a percentage (`55%`, status
  opacity 1) — the real load state, not a fake 100 %.
* **Race start** — the countdown is shown, and every sampled countdown number is fully opaque and large
  (`3:1:94px`, i.e. opacity 1 at 94 px); the start lights are drawn beside the countdown (54 px); the
  branded start banner is visible (opacity 1); no errors during loading and the race start.
* **Reduced motion** — the intro is shown without a moving scrim with the logo visible at once;
  skipping shows the menu at once, fully visible; screen changes have no fade; going back is immediate
  and visible; no errors.

## Layout audit — `e2e/screens.mjs`

`small-640x360: 18 screens` · `phone-915x412: 18 screens` · `notch-800x360: 18 screens` ·
`tablet-1280x800: 18 screens` → **No layout problems found.** No clipped text, no element outside the
safe area, no overlapping control, at any of the four sizes.

## Scope-lock evidence

`git diff --quiet src/render/renderer.ts` → **byte-identical** to pre-upgrade commit `db2a950`.
Unchanged directories: `src/config`, `src/core`, `src/economy`, `src/vehicle`, `src/input`, `src/race`,
`src/track`, `src/save`, `src/audio`.

Pixel difference between `before/` and `after/` screenshots (same 844×390 viewport, same script):

| Screen | Pixels changed | | Screen | Pixels changed |
| --- | --- | --- | --- | --- |
| 01-menu | 28.8 % | | 12-event | 61.9 % |
| 02-quick-play | 38.9 % | | 16-timetrial-results | 20.9 % |
| 03-countdown | 5.4 % | | 17-how-to-play | 26.4 % |
| **04-racing** | **5.0 %** | | 18-tutorial | 44.5 % |
| 05-pause | 29.0 % | | 11-career | 65.2 % |
| 06-results | 31.6 % | | 13-career-race | 3.9 % |
| 07-garage | 26.7 % | | 15-dunes-free | 5.9 % |
| **08-upgrade-confirm** | **5.5 %** | | 10-settings | 7.0 % |

The screens that were polished changed a great deal; the screens that *are* gameplay changed by only
4–6 %, which is the HUD contrast and safe-margin work. That is direct evidence the upgrade stayed
presentation-only.

## Cold start (844×390, cold cache, software WebGL, 2 cores)

| | First launch (intro plays) | Returning player, Low / Medium / High |
| --- | --- | --- |
| Before the upgrade | 7.3 s | 10.5 – 13.3 s |
| After the upgrade | 4.2 – 5.0 s | 7.3 – 8.0 s |

Instrumented runs confirm **no blank frame** between the splash and the menu in any configuration.

## Bugs found by these suites, and fixed

1. **Tapping to skip the intro also pressed the menu button underneath it.** Reproduced 3/3 runs — the
   player landed in Settings instead of the menu. Fixed by taking the skip on the `click` rather than
   the `pointerdown`. Now covered by the check *"one tap during the intro does exactly one thing"*.
2. **The intro logo, hint and Skip button could be invisible** when the CSS animation clock stalled
   (measured `opacity: 0` with the animation pending). Skip and the hint are now visible from the first
   frame and the logo's finished state is enforced by a timer. Covered by *"the intro logo is fully
   visible while the intro plays"* and *"the Skip button is on screen after about 1.5 s"*.
3. **The WebGL-failure message would have overwritten the game title** on the splash, because the new
   splash has two paragraphs. Found by code review of the change, fixed before release.

## Not tested here

* No physical Android device or emulator was used for this upgrade pass (see `KNOWN-ISSUES.md` §3).
* Frame pacing was not benchmarked against the pre-upgrade baseline; the renderer is byte-identical, so
  no rendering cost was added by this pass, but that is an argument rather than a measurement.
* The intro's audio cue is silent in automated runs (no audio output in the sandbox); the game's own
  sound path was not modified.
