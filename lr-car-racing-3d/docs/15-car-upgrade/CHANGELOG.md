# Change log — 15-car model & hologram showroom (PRD v1.0)

Branch `arena/1ffdac03-my-coding-agent`, 25 December 2026.
Written for PRD §6 rule 10 ("Deliver a change log…").

**Scope actually delivered: visual assets and a showroom presentation layer. Nothing else.**

---

## New files

| File | Lines | What it is |
| --- | --- | --- |
| `src/config/realCars.ts` | 464 | The fifteen-car roster: stable asset ids, display names, manufacturer, class, exact generation/trim, real dimensions, the PRD's visual cues, the PRD's suggested palettes, and the official source recorded for each car. **Metadata only — deliberately no physics, handling, price, unlock or upgrade values.** |
| `src/render/realCarModels.ts` | 1025 | The fifteen car models, built procedurally in code at real manufacturer scale, plus `createHologram()` and `disposeRealCarModel()`. |
| `src/render/carShowroom.ts` | 397 | `CarShowroom` — the presentation scene: lighting, the circular blue/red platform, the slow continuous turntable, eight inspection angles, drag/pinch/wheel control, the wall-clock cross-fade and the light sweep on switching, and the hologram toggle. |
| `src/ui/collectionScreen.ts` | 235 | The showroom screen: car list, details panel (name, maker, generation, design cues, palette swatches), controls, angle chips and the `LR Showroom` mark. |
| `e2e/showroom.mjs` | ~490 | Permanent acceptance suite for this PRD, 40 checks. Run it with `npm run test:showroom`. |
| `e2e/showroom-assets.mjs` | ~330 | Generates the §8 delivery package: reference views, GLB exports, hologram previews, the recording and the measured inventory. Runs by phase (`PHASE=reference\|glb\|inventory\|recording`); `CARS=` re-shoots named cars only. |
| `scripts/showroom-device-test.mjs` | ~370 | Device test of the showroom on an Android emulator: 21 checks driven by real taps through the WebView debugger. Run in CI only. |

## Existing files changed — six, and only additively

| File | Change | Lines |
| --- | --- | --- |
| `src/ui/context.ts` | One added method to the `UiContext` interface: `openShowroom(startId?: RealCarId): void` | +3 |
| `src/app/app.ts` | Lazily-created `carShowroom` field plus the tier it was built for, the `openShowroom()` method, one `else if (screen === 'collection' …)` branch in the existing frame loop, and one redraw line in the existing resize handler | +34 |
| `src/ui/garageScreen.ts` | The existing garage action button was wrapped in a `.garage-actions` div and one new ghost button, `#open-showroom` "Model showroom", was added beside it. **No existing garage button was changed, moved, relabelled or re-routed.** | +8 / −1 |
| `src/ui/styles.css` | Appended a `.screen.collection` block and its `.collection-*`, `.chip-btn`, `.chip-colour` and `.garage-actions` rules, plus a short-screen and a Low-tier rule | +59 / −0 |
| `e2e/screens.mjs` | Two added captures of the new screen, `showroom` and `showroom-hologram`, at each of the four sizes. **No existing capture or assertion was changed.** | +10 |
| `package.json` | One added script, `test:showroom`. Nothing else. | +1 |
| `.github/workflows/android.yml` | One added job, `showroom-emulator`, running the new device test on API 34 and API 36. **Zero lines removed or altered** — checked with `diff`. | +77 |

**Total change to existing source files: 192 added lines, 1 removed line** — and that one removed line is
the re-indentation of the existing garage action button inside its new wrapper. Two existing documents were
also updated to keep the record honest: `docs/ASSET-REGISTER.md` (new §13, rights not cleared) and
`docs/visual-upgrade/OWNER-DECISION-15-CAR-PRD.md` (the decision recorded, the warning left open).

## Files deliberately NOT touched

Every file below was left exactly as it was. This was checked, not assumed — see `REGRESSION-REPORT.md`.

`src/render/renderer.ts` (byte-identical to `db2a950`) · `src/config/vehicles.ts` · `src/physics/*` ·
`src/race/*` · `src/input/*` · `src/ai/*` · `src/save/*` · `src/economy/*` · `src/core/*` ·
`src/render/carModel.ts` (the game's own six cars) · `src/render/showroom.ts` (the existing menu/garage
showroom) · `src/render/track*.ts` · `src/audio/*` · `src/ui/menuScreens.ts` · `src/ui/raceScreens.ts` ·
`src/ui/hud.ts` · `src/ui/introScreen.ts` · `src/ui/branding.ts` · `src/ui/anim.ts` ·
`src/ui/screenManager.ts` · `src/ui/dom.ts` · `index.html` · `android/*` · `capacitor.config.*` ·
`vite.config.ts`

`package.json` gained **one new script**, `test:showroom`, and nothing else. The existing `check`, `e2e`,
`test`, `build` and `android:sync` commands are byte-for-byte unchanged, so no existing workflow was altered.

`.github/workflows/android.yml` gained **one new job**. The existing `build`, `emulator` and `deliver` jobs
are byte-for-byte unchanged — `diff` against the previous version shows zero deletions.

---

## Behaviour added, in full

1. **Garage → "Model showroom"** opens the new screen. The showroom object itself is created the first time
   it is opened, never during start-up, so **cold start is unchanged**.
2. **Fifteen cars**, in the PRD's order, each built at its real manufacturer length, width, height and
   wheelbase, in metres, +Z forward and +X left, matching the game's existing car models.
3. **Slow continuous 360° idle rotation** on a circular blue/red light platform, which can be paused and
   resumed; the player can also drag the car, pinch or scroll to zoom.
4. **Eight inspection angles** — front, rear, left, right, top, front ¾, rear ¾, detail — each with smooth
   easing and framing that fits the whole car, so wheels, roof, spoiler and mirrors are never cropped.
   Left and right are **real camera positions on either side of the car, not a flipped image** (PRD §2).
5. **Cross-fade and a subtle light sweep** when the selected car changes, timed on the wall clock so it is
   the same 0.24 s on a slow device as on a fast one.
6. **Hologram toggle** — cyan/ice-blue wireframe over a subtle translucent fill, edge highlights, a
   controlled scanning sweep, built by walking the shaded model's own meshes and reusing their geometry.
   The shaded car is hidden while it shows and comes back afterwards. Same car, same selected colour.
7. **Colour swatches** from the PRD's suggested palette for each car. Visual only: nothing is purchased,
   earned or saved.
8. **Small LR branding** — a tiny LR plate on the car and a `LR Showroom` mark in the corner. No
   manufacturer badges or emblems anywhere.

## Bugs found and fixed during this work

| # | Found | Fixed |
| --- | --- | --- |
| 1 | The cross-fade between cars was counted in frames against the game's clamped frame delta, so on a slow or software renderer a 0.24 s fade took about a second and rapid taps on the car list never changed the car. | Rewritten to run on the wall clock (`performance.now()`), so the fade is 0.24 s everywhere. |
| 2 | An unused `upright` body-shape value and an unused room value were left after a refactor. | `upright` is now used in the glass-house crown curve, where it belongs; the room value is used in the camera distance fit. |
| 3 | The asset-inventory script recorded the wrong name and generation for fourteen of the fifteen cars — every entry read "Lamborghini Revuelto" — because it switched cars internally instead of through the list, so the details panel never updated. | The script now selects each car the way a player does, and it asserts that the panel it reads belongs to the car it asked for. |
| 4 | **Dodge Challenger SRT Hellcat was modelled 32 mm too tall** (1448 mm, from a third-party comparison article) — found by checking the official FCA US media specification. | Corrected to 1416 mm, and length/wheelbase to the official sheet's own metric figures. See `REFERENCE-NOTES.md`. |
| 5 | Nissan GT-R NISMO height 1369 mm and Toyota GR Supra height 1290 mm did not match the official Nissan and Toyota newsroom figures. | Corrected to 1370 mm and 1295 mm respectively. |
| 6 | The Audi R8 V10 performance was flagged `sourceVerified: false` because its dimensions had come from third-party specification databases only. | Verified against the official Audi UK press technical-data document and now recorded as verified. |

## Explicitly not done, because the PRD forbids it

* No new playable cars, and no change to the six existing ones.
* No top speed, horsepower, acceleration, grip, handling, mass or collision value for any of the fifteen.
* No price, currency, purchase, reward, unlock, achievement or leaderboard for the showroom.
* No new game mode, menu path into gameplay, or change to race behaviour.
* No change to engine, renderer architecture, gameplay, physics, controls, modes, AI, track data, save
  system, economy or progression (PRD §6 rule 7).
* No manufacturer logo, badge or emblem artwork of any kind.

## Bugs found by the tests, and fixed

Writing a real acceptance suite rather than eyeballing the result is what found these. All are fixed and
re-tested; the evidence is in `TEST-EVIDENCE.md` §2.

| # | Defect | Severity | Fix |
| --- | --- | --- | --- |
| 1 | **Back, Escape and the Android back button crashed the game** from inside the showroom — `RangeError: Maximum call stack size exceeded`. The screen's own `onBack` called the screen manager's `back()`, which called `onBack` again, for ever. | Critical | The screen no longer defines `onBack`. Re-tested with Escape and with the Back button; both return to the garage. |
| 2 | **The idle turn stalled.** Returning from an inspection angle never cleared the easing target, so the car was pulled back towards it for ever — against the PRD's "slow continuous 360° rotation". | High | `setAngle(null)` and `setAutoRotate(true)` now clear the easing targets. |
| 3 | **Zoom did nothing.** The camera distance was a `Math.max()` in which the side-panel term always won, so pinch, the wheel and the PRD's own detail close-up all sat at exactly the same distance. | High | Zoom is applied to the fitted distance. The detail view is now 1.39×–1.85× tighter, and the car still stays completely in frame. |
| 4 | **Every control on the new screen was too small to hit** — list rows 12 px, swatches 13 px, chips 24 px — against the game's own 36 px minimum. Found by adding the screen to the existing layout audit. | High | All raised to a 36 px minimum. Audit re-run: no problems at any of the four sizes. |
| 5 | The cross-fade was counted in frames, so on a slow renderer a 0.24 s fade took about a second and rapid taps never changed the car. | Medium | Timed on the wall clock. |
| 6 | **Dodge Challenger SRT Hellcat was modelled 32 mm too tall** (1448 mm, from a third-party article). | Medium | Rebuilt at the official FCA US figure of 1416 mm. GT-R NISMO and GR Supra heights corrected to the official Nissan and Toyota figures as well. |
| 7 | The inventory script recorded the wrong name and generation for fourteen of the fifteen cars, because it switched cars internally and the details panel never updated. | Medium | It now selects each car the way a player does, and asserts the panel belongs to the car it asked for. |
| 8 | The asset script's `CARS=` filter matched nothing, so re-shooting three corrected cars silently did nothing. | Low | Both id forms accepted; verified by re-shooting exactly three cars. |
| 9 | **Changing the quality setting never took effect on the showroom.** The `CarShowroom` object was cached for ever, so once it had been built at Medium, switching the game to Low and re-opening the showroom still gave the Medium scene — no low-quality fallback, which PRD §7 item 8 requires. Found because a test assertion that would have passed vacuously was rewritten to assert outright and then failed. | Medium | The showroom is now rebuilt when the quality tier changes, disposing the old one. Re-tested outright: tier `low`, `lowDetail true`, **0 shadow-casting lights, environment map absent**, and all 15 cars plus the hologram still build and draw. |
