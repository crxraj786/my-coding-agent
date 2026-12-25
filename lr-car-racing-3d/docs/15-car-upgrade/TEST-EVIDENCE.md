# Test evidence — 15-car model & hologram showroom (PRD v1.0 §7 and §8)

PRD v1.1 §7 rule 10, which this project has kept as a standing rule: **never mark a test passed unless it was
actually run.** Every number below came from a run on **25 December 2026**, against the final build.

## Machine and method

| | |
| --- | --- |
| Machine | Linux sandbox, 2 CPU cores, no GPU |
| Renderer | WebGL 2 through **SwiftShader (software)** — far slower and harsher than a real phone |
| Browser | Chromium via `puppeteer-core` |
| Viewports | 844×390, 640×360, 915×412, 800×360 with a simulated camera notch, 1280×800, and a 390×844 rotation |
| Builds under test | `vite build` (production) and `vite build --mode e2e --outDir dist-e2e` (exposes `window.__lr`) |
| `npx tsc --noEmit` | clean, with `noUnusedLocals` and `noUnusedParameters` on |
| Physical Android device | **none available** — see `ISSUE-REGISTER.md` §2 |

All browser suites were run **one at a time**, each alone on the machine, against the same frozen build.

---

## Results at a glance

| Suite | What it is | Result |
| --- | --- | --- |
| `npx tsc --noEmit` | Type check, strict, unused-locals on | **clean** |
| `npm test` (vitest) | The game's own unit tests | **72 / 72 passed** (38.9 s) |
| `npx vite build` | Production build | **succeeds**, 839,697 B JS, 48,328 B CSS |
| `npx vite build --mode e2e --outDir dist-e2e` | E2E build | **succeeds** |
| `node e2e/smoke.mjs` | Full existing game regression | **53 / 53 passed, exit 0** |
| `node e2e/presentation.mjs` | Visual upgrade acceptance suite | **37 / 37 passed, exit 0** |
| `node e2e/screens.mjs` | Layout audit, 4 sizes × 20 screens | **exit 0 — "No layout problems found."** |
| `node e2e/showroom.mjs` | **New.** The 15-car PRD's own acceptance suite | **40 / 40 passed, exit 0** |
| CI, Android 14 (API 34) emulator | Unchanged game device test | **26 / 26 passed** |
| CI, Android 16 (API 36) emulator | Unchanged game device test | **26 / 26 passed** |
| CI, Android 14 (API 34) emulator | **New.** Showroom device test | **21 / 21 passed** |
| CI, Android 16 (API 36) emulator | **New.** Showroom device test | **21 / 21 passed** |
| CI, Test and build APK | Signed release build | **success** |

**CI run 51755527543, commit `fc355c5` — all five jobs green, zero FAIL lines in any published result.**

---

## 1. `e2e/showroom.mjs` — the new acceptance suite, 40 / 40

This suite was written for this PRD and checks the PRD's own acceptance list (§7), not a subset of it.
Run it yourself with `npm run test:showroom`. Full detail:

| # | Check | Result |
| --- | --- | --- |
| 1 | The garage still has its own six playable cars and its usual buttons | pass |
| 2 | All 15 named cars are present in the roster | pass — 15 |
| 3 | Every roster entry matches the PRD's authoritative model list, in order | pass |
| 4 | Every car builds and is selected when tapped | pass — 15/15 |
| 5 | Each car is visually distinguishable from the other fourteen | pass — **15 distinct render hashes** |
| 6 | Every model is built at its real manufacturer length (correct scale) | pass — 15 distinct lengths |
| 7 | No model has a missing texture | pass |
| 8 | Every model has four separate wheels sitting on the ground — no floating wheels | pass |
| 9 | Every model has real geometry | pass — 3,698 triangles minimum |
| 10 | **No car is ever cropped by the camera**: wheels, roof, spoiler and mirrors stay in frame in all seven full views | pass — **105 car-and-view combinations, all fully inside the frame** |
| 11 | The camera never clips through a car, in the close-up or any other view | pass — nearest geometry 5.717 m against a 0.05 m near plane |
| 12 | The detail view is a real close-up, clearly tighter than the full view, yet still never crops the car | pass — car fills 1.39×–1.85× more of the frame, all inside it |
| 13 | The hologram can be switched on for the selected car | pass — 94 hologram parts |
| 14 | The hologram is built from the same geometry as the shaded car, not a different car | pass — 94 parts from 46 meshes |
| 15 | The shaded car is hidden while the hologram shows, and comes back afterwards | pass |
| 16 | All required inspection angles work: front, rear, left, right, top, front ¾, rear ¾, detail | pass — all 8 |
| 17 | Leaving an inspection angle returns to the slow continuous turn | pass |
| 18 | The showroom turns slowly and continuously when left alone — never stalls, never spins fast | pass |
| 19 | The player can pause the rotation and start it again | pass — moved 0.0000 rad while paused |
| 20 | LR branding is a small accent, never oversized on the car | pass — plate 0.44 m on a 4.947 m car |
| 21 | The showroom carries the official LR logo | pass |
| 22 | Visiting the showroom changes no save data at all | pass — **byte-identical** |
| 23 | No currency, ownership or stats value was invented for the fifteen cars | pass |
| 24 | The fifteen cars carry no gameplay tuning of their own | pass |
| 25 | The showroom survives going to the background and coming back, unchanged | pass |
| 26 | The showroom survives a screen rotation without losing the car | pass — 390×844 |
| 27 | A lost graphics context is handled and the picture comes back | pass — context lost, restored, 1,016 lit pixels |
| 28 | Pressing Escape in the showroom goes back instead of crashing the game | pass |
| 29 | The Back button in the showroom goes back to the garage instead of crashing the game | pass |
| 30 | Back returns to the garage with all six of the game's own cars intact | pass |
| 31 | A GLB model is delivered for every one of the 15 cars | pass — 15 files |
| 32 | A GLB hologram is delivered for every one of the 15 cars | pass |
| 33 | Every car has all eight required reference views on disk | pass — 120 images |
| 34 | The reference views are real images, not empty files | pass |
| 35 | A hologram preview image exists for every car | pass |
| 36 | The asset inventory records all 15 cars with measured sizes | pass |
| 37 | A screen recording of the showroom was delivered | pass — 280,450 bytes, 116 frames |
| 38 | **The low-quality fallback builds every car and its hologram, and still draws** | pass — tier `low`, 15/15 cars, hologram 94 parts, 689 lit pixels |
| 39 | **The low-quality fallback really is built and really is simpler** | pass — tier `low`, `lowDetail true`, **0 shadow-casting lights, environment map absent** |
| 40 | No errors anywhere in the showroom | pass — 0 page errors, 0 console errors |

---

## 2. Bugs these tests found — and this is the important part

Writing a real acceptance suite rather than eyeballing the result is what found the following. Every one of
these was a genuine defect in the delivered feature, and every one is fixed and re-tested.

| # | Defect found | Severity | Fixed |
| --- | --- | --- | --- |
| 1 | **Pressing Back, Escape or the Android back button inside the showroom crashed the game** with `RangeError: Maximum call stack size exceeded`. The screen's own `onBack` called the screen manager's `back()`, which called `onBack` again, for ever. | **Critical** | The screen no longer defines `onBack`; the manager's own pop is the correct behaviour. Re-tested with both Escape and the Back button — both return to the garage. |
| 2 | **The idle rotation stalled.** After the player used an inspection angle and returned to the free turn, the easing target for that angle was never cleared, so the car was pulled back towards it for ever and visibly stopped turning — a direct breach of "slow continuous 360° rotation". | **High** | `setAngle(null)` and `setAutoRotate(true)` now clear the easing targets. Re-tested: the turn is continuous and never stalls. |
| 3 | **Zoom did nothing at all.** The camera distance was a `Math.max()` in which the term for the side panels always won, so pinch-to-zoom, the mouse wheel **and the PRD's own detail close-up** all sat at exactly the same distance. | **High** | Zoom is now applied to the fitted distance. Re-tested: the detail view is 1.39×–1.85× tighter than the full view, and the whole car still stays in frame. |
| 4 | **Every control on the new screen was too small to hit** — car list rows 12 px tall, colour swatches 13 px, control chips 24 px — against the game's own 36 px minimum. Found by adding the new screen to the existing layout audit. | **High** | All raised to at least 36 px with sensible minimum widths. Re-run of the audit: no problems at any of the four sizes. |
| 5 | The cross-fade between cars was counted in frames, so on a slow renderer a 0.24 s fade took about a second and rapid taps on the car list never changed the car. | Medium | Timed on the wall clock. |
| 6 | **Dodge Challenger SRT Hellcat was modelled 32 mm too tall** (1448 mm, from a third-party article). Found by checking the official FCA US media specification, which gives 1416 mm. | Medium | Model rebuilt at the official dimensions; GT-R NISMO and GR Supra heights corrected to the official Nissan and Toyota figures as well. |
| 7 | The asset-inventory script recorded the wrong name and generation for fourteen of the fifteen cars — every entry read "Lamborghini Revuelto" — because it switched cars internally instead of through the list, so the details panel never updated. | Medium | The script now selects each car the way a player does and asserts the panel belongs to the car it asked for. |
| 8 | The asset script's `CARS=` filter matched nothing, so a request to re-shoot three corrected cars silently did nothing. | Low | Both id forms now accepted, verified by re-shooting exactly three cars. |
| 9 | **Changing the quality setting never took effect on the showroom.** The `CarShowroom` object was cached for ever, so after opening it at Medium, switching the game to Low still gave the Medium scene — the low-quality fallback PRD §7 item 8 asks for simply never applied. | Medium | The showroom is rebuilt when the tier changes. Re-tested outright: tier `low`, `lowDetail true`, 0 shadow-casting lights, environment map absent, 15/15 cars and the hologram still build and draw. |

**A note on how number 9 was found, because it matters.** The first version of that check passed. It passed
because it was written as *"tier is not low, OR there are no shadow lights"* — and the tier came back
`undefined`, so the first clause was true and the check went green without testing anything. Rewriting it to
assert outright — the tier **must** be `low`, `lowDetail` **must** be true, shadow lights **must** be zero —
made it fail, and that exposed the real defect. **No check in this suite is now written so that missing data
can make it pass.**

**Nothing in this list is still open.** See `ISSUE-REGISTER.md` §8.

---

## 3. How "the cars are visually distinguishable" was proved

PRD §7 item 1 requires that *"all 15 named car models are present in the approved roster and each is visually
distinguishable."* That is measured, not asserted: for each car the showroom is drawn, the WebGL canvas is
read back inside a `requestAnimationFrame` (reading it outside a frame returns zeros — a measurement trap
this project has been caught by before), and a hash of the pixels is taken.

**Result: 15 distinct pixel hashes across 15 cars**, each with 1,400–1,500 lit pixels and a mean brightness of
61–66. Fifteen different pictures, not fifteen names on one picture.

## 4. How "never cropped" and "no camera clipping" were proved

Every vertex of every mesh of every car is projected through the showroom's own camera, and the normalised
device coordinates are measured.

* **105 combinations** (15 cars × 7 full views) — **every one fully inside the frame.** Worst case 0.706,
  where 1.0 is the edge of the screen.
* Nearest geometry to the camera across all 120 views: **5.717 m**, against a near plane of **0.05 m**. The
  camera never cuts into a car.

## 5. The existing game, re-tested

| Suite | Result |
| --- | --- |
| `npm test` | **72 / 72** |
| `e2e/smoke.mjs` | **53 / 53, exit 0** |
| `e2e/presentation.mjs` | **37 / 37, exit 0** |
| `e2e/screens.mjs` | **exit 0, "No layout problems found."** at 640×360, 915×412, 800×360 with notch, 1280×800 |
| `e2e/showroom.mjs` | **40 / 40, exit 0** |

All five were re-run against the **final** build, after the last code change, one at a time.

Detail in `REGRESSION-REPORT.md`.

## 6. Android

Two CI jobs on real Android emulators, both on the same API 34 and API 36 Pixel 2 images with
ANGLE/SwiftShader:

Run **51755527543**, commit `fc355c5`, all five jobs green:

| Job | Android 14 (API 34) | Android 16 (API 36) |
| --- | --- | --- |
| **The existing job**, running the **unchanged** `scripts/device-test.mjs` | **26 / 26 passed** | **26 / 26 passed** |
| **The new job**, running the **new** `scripts/showroom-device-test.mjs` | **21 / 21 passed** | **21 / 21 passed** |
| Frame rate, menu (existing test) | 5.2 fps | 2.8 fps |
| Frame rate, showroom (new test) | 8.1 fps | 6.5 fps |
| Memory on the menu | 86,665 kB PSS | 111,580 kB PSS |
| FAIL lines anywhere in any published result | **0** | **0** |

The 21 showroom checks are driven by **real taps** through the WebView debugger on the installed APK, not by
calling into the app: the game starts, the garage opens, the showroom opens, all 15 cars are listed, all 15
are tapped and each shows its own name (15 distinct names), Next and Prev work, all eight inspection angles
respond to a tap, the hologram switches on and off and is genuinely drawn rather than black, the turn pauses
and resumes, the frame rate is **measured** rather than assumed, Back returns to a garage that still shows
the game's own six cars, the main menu still works afterwards, and **no errors were logged by the page at
any point**.

One detail worth recording honestly: on both emulators the page reports the quality tier as **low**, because
the emulator's software GPU is detected as a low-tier device. So these runs also exercise the low-quality
fallback path on real Android — the same path §4 of the technical report describes.

Results are published as check runs on the commit, together with screenshots of the showroom, the hologram,
the garage and the return path from each emulator. **No claim is made about Android 10–16 support** — only
API 34 and API 36 were executed. See `ISSUE-REGISTER.md` §2.

## 7. What was NOT tested, stated plainly

* **No physical Android device.** Only emulators and a desktop software renderer.
* **No iOS build.** The PRD is Android-scoped; the project has no iOS target built here.
* **No human visual review.** This environment has no image-viewing capability, so no screenshot in this
  delivery was looked at by eye. Everything claimed about how the cars look is claimed from **measurements
  taken in the running renderer** — geometry counts, real-world dimensions, projected framing, pixel hashes,
  material values — and **not** from someone having seen them. This is the single largest gap in this
  evidence and the owner should look at the delivered images and the recording personally.
* **No licensed-asset clearance.** See `ISSUE-REGISTER.md` §1 — this is a rights question, not a test, and
  it is open.
