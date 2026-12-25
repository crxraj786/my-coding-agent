# LR Car Racing 3D — Visual & Animation Upgrade (PRD v1.1) — Change Log

Scope: **presentation only**. No gameplay, physics, vehicle, input, AI, race-director, checkpoint,
save/economy, track or game-mode code was changed. `src/render/renderer.ts` is byte-identical to
the pre-upgrade commit `db2a950` (verified with `git diff --quiet src/render/renderer.ts`).

Palette used throughout: dark graphite `#0a0d13`, metallic silver `#c9d2de`, racing red `#e11d2e`,
controlled neon blue `#27a8ff` — the palette named in PRD v1.1 and the same one measured in the
supplied reference boards (see `REFERENCE-NOTES.md`).

---

## 1. New files

| File | Purpose |
| --- | --- |
| `src/ui/anim.ts` | Small animation helpers: `reducedMotion()`, `replay()`, `animate()`, `tween()`, `fadeIn()`, `countUp()`. Every one is cancellable and clears its own timer. |
| `src/ui/branding.ts` | Single source of the brand name `LR CAR RACING 3D`, plus `logoMark()` and `wordmark()`. Every screen uses the one official asset `src/assets/logo.webp`. |
| `src/ui/introScreen.ts` | The cinematic launch intro (5 s maximum, Skip always available, shown on first launch only). |
| `src/ui/vehicleUi.ts` | Car presentation helpers for the menu and garage: appearance, paint colour, silhouette, stat bar. |
| `e2e/presentation.mjs` | New automated acceptance suite for this upgrade (37 checks). |

## 2. App launch — splash and cinematic intro

* `index.html` — the start-up splash was rebuilt so the very first painted frame already carries the
  game's identity: the official logo, the name `LR CAR RACING 3D`, a red/blue rule, a red loading bar
  and a "Loading" caption, on a graphite background with restrained red and blue light. Still inline,
  still painted before any script runs. The logo stays 1:1 — never stretched, skewed or cropped
  (measured 195×195 at 844×390, 180×180 at 640×360, 215×215 at 932×430, from a 900×900 source).
  Reduced motion stops the bar. If WebGL is missing, the message replaces the loading line, not the
  game name, and is styled to stay readable.
* `src/ui/introScreen.ts` — the intro: graphite scrim over the real 3D car, slow camera push-in on the
  existing car (`showroom.beginIntro()`), the official logo reveal with a metallic sweep, the wordmark,
  and a Skip button. Hard maximum 5 s. Skip and a tap anywhere go straight to the menu. It is shown
  once (`lr.intro.v1` in local storage), never forced on every launch. The timer pauses while the app
  is in the background and resumes on return; Escape/Enter/Space and Android Back all dismiss it.
* `src/main.ts` — the splash is now removed by the app at the moment the first real screen is drawn,
  instead of on a fixed timer, so there is no blank gap and no flash between the two.

**Bugs found and fixed during verification** (all real, all reproduced and then regression-tested —
the fourth was caught by the Android emulator in CI, not by the local browser tests):

1. *Tapping to skip the intro also pressed the menu button underneath it.* The skip was handled on
   `pointerdown`, which replaced the screen before the browser dispatched the `click` for the same
   tap — so one tap did two things and the player landed in Settings. The skip is now taken on the
   `click` itself, so the menu is only swapped in once that tap has been delivered to the intro.
   One tap now does exactly one thing (PRD §7 rule 8).
2. *The intro logo, hint and Skip button could be invisible.* They were revealed by CSS animations with
   a `backwards` fill, and on a slow or software renderer the animation clock can stand still, which
   held them at `opacity: 0` for the whole intro. Skip and the hint are now visible from the first
   frame, and the logo's finished state is enforced by a 2.3 s timer (`.revealed`) as well as by the
   animation, so the logo can never stay hidden.
3. *The menu car froze and the WebGL canvas stopped being drawn.* A "the menu is idle, stop redrawing
   it" shortcut was added in this pass (`showroom.settled`). It was wrong twice over: the showroom car is
   *always* turning slowly on the menu (`yaw += 0.22 * dt`, behaviour that pre-dates this upgrade), and
   `idle` starts at 10, so the shortcut fired almost immediately. The car stopped rotating — against
   PRD v1.1 §3, which requires the idle rotation to be slow **and continuous** — and because the canvas
   was never redrawn again, Android read it back as fully black. **This was caught by the Android emulator
   test in CI** (25/26 on API 34 and API 36, the single failure being "menu: 3D scene is drawn, 100% of
   the right half black"). The shortcut was removed and the menu draws every frame again, exactly as
   before the upgrade. Verified locally by replaying the emulator's own canvas read-back on an idle menu:
   0 % black at 0.5 s, 2 s, 3 s, 4 s and 5 s, with the car measured turning 0.15–0.18 rad every 1.5 s.
4. *The WebGL-failure message would have overwritten the game name** on the splash, because the rebuilt
   splash has two paragraphs and the message was written into the first one. Found by reviewing the
   change, fixed before release.

## 3. Main menu — premium showroom feel

* The existing 3D showroom now turns slowly and continuously on its own (0.22 rad/s, about one turn
  every 28 s) once the player stops touching it. It never spins quickly.
* The car is framed and drawn *before* the menu appears (`App.revealScene()`), so the menu never shows
  an empty turntable, and the first menu frame has nothing expensive left to do.
* Buttons: 0.96 scale on press plus a brief lift in brightness, 120 ms — inside the PRD's 100–160 ms.
* Coin indicator: tabular digits, tighter letter spacing and a text shadow, so the count is steady and
  readable over the 3D scene.
* Version line: 11.5 px (was 11 px), brighter grey, 0.08 em tracking and a shadow — it was the weakest
  text on the screen. Contrast measured 6.7:1 against the background before and better after.
* Branding: the official logo and the name `LR CAR RACING 3D` on the menu itself.

## 4. Garage, Track Select, Loading

* Garage: clean showroom lighting on the selected car, a branded `LR Garage` header with the official
  logo, a short cross-fade and light sweep when the player switches car, and polished stat bars.
  Locked/unlocked behaviour, stat values and upgrade prices are untouched.
* Track Select: the selected card carries a restrained red outline with a blue outer edge; selection
  feedback is a 200 ms scale-and-fade (was 300 ms — now inside the PRD's 150–220 ms). The outline is
  reduced on the Low tier. Track names, environment, difficulty, lap and race-length data unchanged.
* Loading: the official logo, the track title, environment, progress bar and tip are retained and
  branded. The poster has a slow parallax drift that stops under reduced motion and is disabled on the
  Low tier. Progress shows the **real** load state read from the game's own loading work — it is never
  faked to 100 % and cannot freeze. Status text cross-fades.

## 5. Race start, HUD, effects

* Countdown: the existing 3–2–1–GO is presented with a number pop-in (94 px, verified fully opaque),
  start lights that fill as the count runs, and a branded `RACE START` banner carrying the official
  logo. GO gets a single light sweep. All of it is driven by the existing countdown events and uses
  inline styles and timers, not CSS animations, so it cannot stall on a slow device. Countdown timing,
  input lock/release, the race director and race state are untouched.
* A short camera settle at the start of the race (`raceView.startSettle()`): camera transform only, it
  eases to exactly the chase rig's own pose and can be cancelled early. No effect on the car or race.
* HUD: contrast, safe margins and spacing only. Speed, gear, nitro, position, lap, timer, minimap,
  pause and every control stay where they were. The speedometer and nitro response are bound to the
  game's own values — nothing displays a fake number.
* Effects remain bound to the events that already existed (drift smoke, nitro flame, brake lights,
  wheel rotation, impact sparks) and respect the Low/Medium/High tiers.

## 6. Results, transitions, branding

* Results: a reveal sequence — background dim, position and time highlight, then a count-up on the
  reward numbers, then the buttons. **The count-up is display only**: it animates the text of numbers
  the game has already awarded. No reward transaction, grant timing or save callback was changed.
  Branded with the official logo and the track name.
* Transitions: menu-to-menu fade 220 ms in / 180 ms out, driven by cancellable tweens with inline
  styles. No black flash, no blank frame, no duplicated screen. A race screen always appears at once.
  The first screen is held behind the splash, so the splash-to-menu handover has no gap.
* Reduced motion (`prefers-reduced-motion`): fades are removed and everything appears at once, while
  the game keeps working exactly as before.

## 7. Branding placement

The one official logo asset (`src/assets/logo.webp`) and the exact name `LR CAR RACING 3D` now appear
on: splash, intro, main menu, every menu sub-screen header, garage header, loading screen, race-start
banner, pause menu and results screen. It is never stretched, skewed, cropped or replaced.

**Deliberately not done:** a permanent logo mark in the HUD during a race. PRD v1.1 calls this optional
"only if it does not obstruct view or controls" and separately forbids covering the road view. All four
HUD corners are already occupied (position/lap, clock, buttons, minimap/pedals), so any HUD mark would
overlap an existing element. The logo is already carried into the race on the start banner.

## 8. Code removed

Dead code added during this pass and then removed rather than left behind: the unused `label()`
helper and its symbol indirection in `dom.ts`, and the unused `paintOutline()` / `traceOutline()`
exports in `trackPreview.ts`. Every remaining export is used. `npx tsc --noEmit` is clean with
`noUnusedLocals` and `noUnusedParameters` on.
