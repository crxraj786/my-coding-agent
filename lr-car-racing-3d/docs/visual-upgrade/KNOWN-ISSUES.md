# Known issues and deliberate decisions — Visual & Animation Upgrade (PRD v1.1)

PRD v1.1 §8 asks for remaining issues to be listed for owner approval. **No Critical or High issue is
open.** Everything below is Low, or a deliberate scope decision.

---

## 1. Cold start on a software renderer (Medium on this machine, Low on a real phone)

Measured on this build machine: 2 CPU cores, no GPU, WebGL through SwiftShader, 844×390, cold cache.

| | First launch (intro plays) | Returning player, Low / Medium / High |
| --- | --- | --- |
| Before the upgrade | 7.3 s | 10.5 – 13.3 s |
| After the upgrade | **4.2 – 5.0 s** | **7.3 – 8.0 s** |

Start-up was reworked so that nothing is left for the moment the menu appears: the player's car is
built, framed and drawn while the splash is still up, and the splash is removed only once the first
real frame exists. Instrumented runs confirm **no blank frame** between the splash and the menu.

What remains is one ~3 s gap *after* the splash has faded. This was investigated and is **not app code**:
hiding the WebGL canvas, removing the menu's background layer, and forcing a compositing hint each
changed it by under 200 ms (3178 → 2982 ms). It is SwiftShader compositing the first WebGL frame on two
cores. On a real phone with a GPU this gap is not expected to exist, but that has **not** been measured
here — see issue 3.

## 2. Do not rely on CSS animations for anything the player must see (Low, but a rule)

On slow and software renderers the CSS animation timeline can stand still: `document.getAnimations()`
reports `pending = true, currentTime = 0` for seconds at a time. Three bugs in this upgrade came from
that and were fixed (the countdown, the start banner and the intro logo/hint/Skip could all sit at
`opacity: 0`). The rules now applied throughout this upgrade:

* Use inline styles plus `tween()` / `setTimeout()` for anything the player must see.
* Never use `animation-fill-mode: backwards` on an element that must be visible.
* If an animation is decorative, enforce its finished state with a timer as well.

This is recorded because future changes can reintroduce the problem.

## 3. Device coverage (emulators done, physical handset still required)

Local automated checks ran in Chromium on this Linux machine with a software renderer, at 844×390,
640×360, 932×430 and one portrait/rotation sweep.

**The upgraded APK was additionally installed and driven on two real Android emulators in CI** —
API 34 and API 36, Pixel 2 profile, 4 cores, ANGLE on SwiftShader — by the repository's own
`scripts/device-test.mjs`. That run is what found bug 3 (25/26 on both emulators); after the fix both
emulators pass 26/26. See `TEST-EVIDENCE.md`.

Still not done: **no physical Android handset was used.** PRD v1.1 §8 says Android 10–16 compatibility may
only be claimed after representative device or emulator tests. The emulator matrix covers API 34 and 36
with software rendering; a real phone has a real GPU, different safe-area insets and different memory
pressure. Before publishing, install the APK on at least one real handset, cold and warm launch, play a
Quick Race and a Career event, background and resume, rotate, and check the intro, the countdown and the
results reveal.

## 4. No permanent logo in the racing HUD (deliberate, Low)

PRD v1.1 §6 lists a tiny HUD corner mark as optional *"only if it does not obstruct view or controls"*,
and §5 requires the HUD not to cover the road view. All four HUD corners are already occupied
(position/lap, clock, reset-camera-pause, minimap/pedals), so a HUD mark would overlap an existing
element. It was therefore **not added**. The logo does appear in the race, on the branded start banner.

## 5. Intro is first-launch only (by design)

PRD v1.1 §2: *"Do not force the intro on every launch; use a first-launch/short-splash behaviour."*
The intro therefore plays once per install, recorded in `lr.intro.v1`. A returning player goes straight to
the menu. This is intended behaviour, listed here so it is not reported later as a missing intro. The
intro can be replayed by clearing app data.

## 6. Not implemented, awaiting owner decision

The separate "15-Car Model & Hologram Reference PRD v1.0" supplied on 24 Dec 2026 was **not**
implemented: it asks for fifteen real trademarked cars, and §9 of that document says that if rights are
unclear the issue must be raised for the owner's decision rather than silently renaming or redesigning
approved cars. See `OWNER-DECISION-15-CAR-PRD.md`.

## 7. Licensing of the supplied logo (carried over from 1.0.0, open)

`docs/ASSET-REGISTER.md` §12.4 records that the logo was supplied by the owner and its rights are **not
verified**. This upgrade displays that same one logo asset in more places; it did not introduce any new
external asset, texture, model or font. Nothing in this pass adds licensing exposure beyond what was
already recorded.

## 8. Small cosmetic notes (Low)

* The version line at the bottom of the main menu is 11.5 px. That is the smallest text in the game;
  it was raised from 11 px and its contrast improved, but it is still small by design, as it is a
  footnote rather than a control.
* The start-of-race camera settle (`raceView.startSettle()`) is a 1.6 s flourish. On the Low tier it is
  kept because it is a camera transform only and costs nothing measurable, but it can be removed with a
  one-line change if the owner prefers a completely still start on low-end devices.
* The showroom's idle rotation stops while the player is dragging the car and resumes 2.5 s later.
  This is intended.
