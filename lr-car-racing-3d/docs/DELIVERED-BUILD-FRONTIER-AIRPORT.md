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

## CI status on commit `9003d03` (honest record)
| Job | Result |
| --- | --- |
| Test and build APK (typecheck, vitest, build) | success |
| Test APK on Android 34 emulator (game, 26 checks) | success |
| Test APK on Android 36 emulator (game) | success |
| Test the model showroom on Android 36 emulator | success |
| Test the model showroom on Android 34 emulator | **failure, on the original run and on the re-run** |

The API 34 showroom job failed at the `android-emulator-runner` step on both attempts. CI log and artifact
downloads were unavailable from the sandbox, so the exact failing check could not be read. The showroom test
does not load any race track, so the cause is not yet confirmed. The same job passed on the previous commit
`3da080b`, and it had flaked on API 34 earlier. This build is therefore **not yet green end to end**.
