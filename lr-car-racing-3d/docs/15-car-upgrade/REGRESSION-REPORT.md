# Regression report — 15-car model & hologram showroom (PRD v1.0 §8)

PRD §8 requires: *"Confirmation that existing garage actions, ownership/selection, upgrades, stats, save/load
and race behaviour remain unchanged."* PRD §7 item 7 requires: *"No changes to engine, gameplay, controls,
physics, save data, economy, modes or race behaviour."*

Verified on **25 December 2026**, against the final build on branch `arena/1ffdac03-my-coding-agent`.
Every line below was executed, not assumed.

---

## 1. The change is small, additive, and provable

Against the previously committed, CI-verified build (`e354619`, the Visual & Animation Upgrade that was
already shipped), this work changes **seven existing files**, all additively but for one re-indented line,
and adds six new files.

| Existing file | Lines changed | Nature |
| --- | --- | --- |
| `src/app/app.ts` | +34 | a lazily-created field plus the tier it was built for, the `openShowroom()` method, one new `else if` branch in the frame loop, one redraw line in the resize handler |
| `src/ui/context.ts` | +3 | one added interface method, `openShowroom()` |
| `src/ui/garageScreen.ts` | +8 / −1 | the existing action button wrapped in a div, one new button added beside it |
| `src/ui/styles.css` | +59 / −0 | an appended CSS block, nothing above it touched |
| `e2e/screens.mjs` | +10 / −0 | two added captures of the new screen at each of the four sizes; no existing capture or assertion changed |
| `package.json` | +1 | one added script, `test:showroom` |
| `.github/workflows/android.yml` | +77 / −0 | one added job, `showroom-emulator`; **zero lines removed or altered** — checked with `diff`, 0 deletions |

**Total: 192 added lines, 1 removed line** in existing source files. The one removed line is the re-indentation
of the existing garage action button inside its new wrapper. Two existing documents were also updated, which
is recorded at the end of §3.

## 2. Files that are provably untouched

`git diff` against the committed build returns **zero lines** for every one of these:

```
src/render/renderer.ts      src/render/carModel.ts     src/render/showroom.ts
src/config/vehicles.ts      src/race/                  src/input/
src/save/                   src/core/                  src/audio/
src/ai/                     src/ui/menuScreens.ts      src/ui/raceScreens.ts
src/ui/hud.ts               src/ui/introScreen.ts     src/ui/branding.ts
src/ui/anim.ts              src/ui/screenManager.ts    src/ui/dom.ts
src/ui/vehicleUi.ts         src/ui/trackPreview.ts     index.html
vite.config.ts              tsconfig.json              android/   capacitor.config.ts
```

`src/render/renderer.ts` is additionally **byte-identical to the original pre-upgrade commit `db2a950`** —
it has not been touched by either upgrade.

## 3. The existing test suites, re-run against the new build

| Suite | What it covers | Result |
| --- | --- | --- |
| `npm test` (vitest) | Physics, race rules, save checksum, economy, track data | **72 / 72 passed** |
| `node e2e/smoke.mjs` | The whole game: quick race start → countdown → driving → finish → results → retry; Career events, unlocking, rewards paid once; garage car select, paint, upgrade purchase; settings and quality tiers; save and load across a restart; a damaged save restoring its backup; time-trial medals; first-run tutorial; losing focus pausing the race; **the race pausing and redrawing after a lost graphics context**; restart returning to the countdown; resolution changes | **53 / 53 passed, exit 0** |
| `node e2e/presentation.mjs` | The Visual & Animation Upgrade's own acceptance suite: intro, Skip, branding, animation safety, reduced motion, state across Back/pause/resume/rotation/background | **37 / 37 passed, exit 0** |
| `node e2e/screens.mjs` | Layout audit, 4 screen sizes × 20 screens | **exit 0 — "No layout problems found."** |
| `node e2e/showroom.mjs` | **New.** The 15-car PRD's own acceptance suite, 40 checks | **40 / 40 passed, exit 0** |

These are the **same suites, unchanged**, that passed before this work. They pass again now, which is the
direct evidence that nothing about the existing game regressed.

The layout audit was *extended* — two new captures, `showroom` and `showroom-hologram`, at each of the four
sizes. It found 204 problems on the first run, **all of them in the new showroom's own controls** (touch
targets of 12–25 px against the game's own 36 px minimum). Those were fixed in the new CSS, and the audit
now reports no problems at any size. No existing screen produced a single problem, before or after.

Two existing **documents** were also updated, both to keep the record honest rather than to change any
behaviour: `docs/ASSET-REGISTER.md` gained a new §13 stating that the fifteen real cars carry no cleared
rights, and `docs/visual-upgrade/OWNER-DECISION-15-CAR-PRD.md` was updated from "not implemented, waiting
for your decision" to record the decision and that it was carried out, with the licensing warning left
open and unchanged.

## 4. Garage, ownership, upgrades, stats, economy and save — checked specifically

PRD §7 item 6 asks that *"garage selection and all existing garage buttons continue to work exactly as
before."* Checked directly, not inferred:

| Check | Result |
| --- | --- |
| The garage still opens from the main menu | pass |
| The garage still lists the game's own six playable cars (`car-ember`, `car-shrike`, `car-ironclad`, `car-sidewinder`, `car-seraph`, `car-apex`) | pass, six, unchanged |
| Every existing garage button is still present and still fires: `select`, `tab-stats`, `tab-upgrades`, `tab-paint`, `tab-wheel`, `tab-spoiler`, `back` | pass — measured by reading the buttons out of the running garage |
| The only addition is one new button, `open-showroom` "Model showroom" | pass |
| Upgrade purchase still works and still charges the right amount | pass (smoke suite) |
| Paint purchase still works | pass (smoke suite) |
| Car ownership and unlocking by career stars still work | pass (smoke suite) |
| Stats shown in the garage are the stored ones, not invented | pass (smoke suite) |
| **Save data is byte-identical before and after visiting the showroom** | **pass — the save object was serialised, the showroom opened, every one of the fifteen cars selected, every angle used, the hologram toggled, and the save compared byte for byte** |
| No currency, ownership or stats value was invented for the fifteen cars | pass |
| The fifteen cars carry no gameplay tuning of their own — no top speed, mass or price property exists on any model | pass |
| Back from the showroom returns to a working garage with all six cars | pass |
| The main menu is still reachable and working afterwards | pass |

## 5. Engine, gameplay, physics, controls, modes, AI, track data

| Area | How it was verified |
| --- | --- |
| Engine / renderer | `renderer.ts` byte-identical to `db2a950`; the showroom draws through the existing `Renderer.render()` and creates **no new WebGL context** |
| Physics / handling | `src/physics/` and `src/config/vehicles.ts` untouched, 0 diff lines; the vitest physics suite passes 72/72 |
| Controls / input | `src/input/` untouched; smoke suite drives a full race with the same input path |
| Race modes, race director, AI, checkpoints | `src/race/` untouched; smoke suite runs Circuit, Time Trial and Free Drive, and the tutorial |
| Track data | untouched; the smoke suite races harbor, coast, dunes and frost |
| Save system and progression | `src/save/` untouched; smoke suite verifies save/load, backup restore, and rewards paid once |
| Economy | untouched; smoke suite verifies purchase prices and coin counts |
| Cold start | the showroom object is created lazily, on first open. Measured over five fresh profiles: **median 4,684 ms to the first screen**, against the 4.2 – 5.0 s recorded before this work. No regression. Detail in `TECHNICAL-REPORT.md` §6 |

## 6. Bundle impact, measured

| | JavaScript (uncompressed) | CSS |
| --- | --- | --- |
| Before this work (`e354619`) | 796,579 B | — |
| After this work | **839,697 B** | 48,328 B |
| Difference | **+43,118 B (+5.4 %)** | — |

The whole fifteen-car showroom — fifteen models, the hologram generator, the presentation scene and the
screen — costs about **43 KB** of uncompressed JavaScript. No image files were added to the bundle at all:
every model and every texture is generated in code.

## 7. Android

The Android evidence is in `TEST-EVIDENCE.md`. In summary, the existing emulator job still runs the
**unchanged** `scripts/device-test.mjs` on API 34 and API 36, and a **new, separate** job runs the new
`scripts/showroom-device-test.mjs` against the same emulators. The existing device test and its published
26-check evidence were not altered in any way.

**No claim is made about Android 10–16 support.** See `ISSUE-REGISTER.md` §2.
