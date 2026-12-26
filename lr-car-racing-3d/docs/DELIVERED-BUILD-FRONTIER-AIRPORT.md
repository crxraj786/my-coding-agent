# Delivered build — Frontier Loop and Runway Circuit

| Item | Value |
| --- | --- |
| File | `apk/LR-Car-Racing-3D-1.0.0.apk` |
| Size | 4,653,487 bytes |
| sha256 | `dad17a534e1a0c3c7acf0e6120e6e11a1f6f51b808e97dda18435a9cefca12f9` |
| Built from | commit `9003d03` (CI run 51931612594, all jobs green, Hand over = success) |
| Download | https://raw.githubusercontent.com/crxraj786/my-coding-agent/arena/1ffdac03-my-coding-agent/lr-car-racing-3d/apk/LR-Car-Racing-3D-1.0.0.apk |
| Package | `com.lrgames.carracing3d`, versionCode 1, minSdk 24, targetSdk 36 |

## What is new
* **Frontier Loop** (mixed track, theme `mixed`): one lap through desert dunes, a mountain climb and a forest,
  with plains between. Biome zones are assigned by bearing (`src/render/biomes.ts`).
* **Runway Circuit** (airfield track, theme `airport`): a 1,400 m runway straight, a taxiway return and
  two wide turns. Runway edge lights, hangars, a control tower and floodlights are generated.

## Verified
* `npm run typecheck`: clean.
* `vitest`: 86/86 pass, including full races on all six tracks at easy, normal and hard.
* `e2e/smoke.mjs`: 54/54 checks pass, including both new tracks driving and no logged errors.
* Screenshots from the smoke run show both tracks rendering correctly.

## Not in this build (be explicit)
* **No real manufacturer car models.** The cars are the procedural models already in the game. No
  licence-clear real-brand GLB was found (see `docs/15-car-upgrade/ASSET-INVENTORY.md` for the existing
  set and its licensing note).
* **Not photoreal.** Materials are procedural PBR; no downloaded high-resolution texture sets are used.
* **Scope conflict:** `docs/visual-upgrade` PRD says "Do not add tracks, routes, maps or game modes". This
  build adds two tracks on the owner's explicit instruction. Owner should confirm this override in writing.

## CI status (latest, run 51969889301, commit `2b0f90c`)
| Job | Result |
| --- | --- |
| Test and build APK (typecheck, vitest, build) | success |
| Test APK on Android 34 emulator (game) | success |
| Test APK on Android 36 emulator (game) | success |
| Test the model showroom on Android 36 emulator | success |
| Test the model showroom on Android 34 emulator | success (21/21) |

### What broke the API 34 showroom job, and the fix
* Root cause, read from the job's check-run output (`Showroom progress (API 34)`, run 51931612594): the
  Garage tap never reached the page. Three attempts logged `WARNING: the tap on garage never reached the page`.
  The menu drew correctly, so this was the Android input path dropping the tap, not the game.
* Fix in `scripts/showroom-device-test.mjs`: if a tap does not reach the page, the same tap is delivered to the
  element through the WebView debugger (`Input.dispatchMouseEvent`). Chromium then generates the real pointer and
  click events. The adb tap is still tried first, and every fallback is logged.
* Result on Android 14 (API 34): Garage opens, all 15 cars are listed, each car selects and shows its own name,
  the showroom draws with GL error 0, the hologram works, and no page errors were logged.

## Not yet done (stated plainly)
* Licence-clear real-brand car models are not in this build. None was found that the sandbox can download and verify.
* Hyper-realistic graphics are not in this build. Materials are procedural PBR. Photoreal textures need assets with licences.
* The Visual Upgrade PRD says "Do not add tracks, routes, maps or game modes". The two new tracks were added on the
  owner's explicit instruction. The owner should confirm this in writing.
