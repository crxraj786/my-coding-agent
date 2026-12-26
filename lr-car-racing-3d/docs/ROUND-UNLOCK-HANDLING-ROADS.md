# Round: unlock everything, handling, roads, loading screen

Recorded on the branch `arena/1ffdac03-my-coding-agent`. Each change is listed with its measured effect.

## 1. Everything is unlocked for testing (`src/config/access.ts`)

* `UNLOCK_ALL = true` opens every car (all six), every paid cosmetic, every career chapter and event, and
  tops coins up to at least 1,000,000 (`src/save/unlock.ts`). Earned coins are never reduced.
* **Nothing was removed.** The lock, star, coin and mission rules are still in `src/economy/economy.ts`.
  Set `UNLOCK_ALL = false` to bring them back exactly as built.
* Test coverage for both states:
  * `tests/unlock.test.ts` — the switched-on state.
  * `tests/locks-and-saves.test.ts` — the locked rules and save recovery, run with the switch off.
* **Note for the owner:** a save written while the switch is on keeps its unlocked cars and cosmetics. Turning
  the switch back off does not re-lock them in that save.

## 2. Handling (`src/vehicle/physics.ts`, `src/config/vehicles.ts`)

| | Before | After |
| --- | --- | --- |
| Steering wheel, applying | 4.5 / s | **6.5 / s** |
| Steering wheel, releasing | 8 / s | **10 / s** |
| `steerResponse` (every car, ×1.35) | Ember 7.5 · Shrike 10 · Ironclad 5.8 · Sidewinder 8.5 · Seraph 8.2 · Apex 10.5 | Ember 10.1 · Shrike 13.5 · Ironclad 7.8 · Sidewinder 11.5 · Seraph 11.1 · Apex 14.2 |

Lock angle, grip, mass, top speed, brakes and the wall-recovery rules are **unchanged**. The physics,
balance and race tests all pass with these values.

## 3. Roads (`src/config/tracks.ts`)

The control points were smoothed with three passes (Frost: two, to keep its hairpins) and the start/finish
point was held in place. Measured on the control polygon:

| Track | Longest corner before → after | Corners over 34° before → after | Length before → after |
| --- | --- | --- | --- |
| Neon Harbor | 44° → 38° | 11 → 3 | 1,582 m → 1,322 m |
| Sunset Coast | 49° → 39° | 10 → 2 | 1,823 m → 1,548 m |
| Mirage Dunes | 51° → 40° | 8 → 4 | 2,452 m → 2,091 m |
| Frost Pass | 64° → 58° | 19 → 10 | 2,167 m → 1,782 m |

No self-crossing was introduced (checked on every track). The balance test required Frost to stay at two
passes: at three it dropped the autopilot's final to one star, so it was kept at two.

**Not done in this round:** a single mixed map that combines desert, nature and city in one lap. It needs a
new track and a theme that changes along the lap, which is a separate build.

## 4. Loading and intro screens (`src/ui/raceScreens.ts`, `src/ui/styles.css`)

* **Cause of the "stretched and panning" image:** the loading poster was scaled between 1.08 and 1.13 and
  moved sideways and up and down all the time, and the content slid against it. The poster is now fixed
  (`inset: 0`, no scale, no movement). Progress is shown only by the bar and the percentage.
* The intro logo is larger: `min(64vh, 60vw, 480px)`, up from `min(46vh, 46vw, 330px)`.

## Test results for this round

| Check | Result |
| --- | --- |
| `tsc --noEmit` | clean |
| `vitest` | 77 / 77 (7 files) |
| `e2e/smoke.mjs` | 53 / 53, exit 0 |
| `e2e/presentation.mjs` | 37 / 37, exit 0 |
| `e2e/screens.mjs` | no layout problems, exit 0 (4 sizes × 20 screens) |

Not re-run in this round: `e2e/showroom.mjs` (40 checks) and the Android device tests. They run in CI on
this commit.

## Still open — stated plainly

1. **Photoreal car models.** The 15 cars are still procedural shapes. They are not photoreal and not a
   faithful copy of the real cars. A realistic model needs a model with a verified licence. A `ferrari.glb`
   exists in the three.js examples, but the repository gives no licence for that file, so it was **not** used.
2. **The 15 real cars cannot be driven yet.** They are in the showroom only. The race uses the six original
   cars. Driving them needs a physics profile per real car, which must come from published specifications.
3. **The mixed map** (desert, nature and city in one lap) is not built.
4. **No visual check by eye.** The loading and intro changes are verified by code and by the layout audit,
   not by looking at a screenshot.
