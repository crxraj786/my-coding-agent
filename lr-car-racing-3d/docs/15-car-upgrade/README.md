# 15-car model & hologram showroom — LR Car Racing 3D

Delivery package for **PRD v1.0 — 15-Car Model & Hologram Reference** ("model look upgrade only").

Built 25 December 2026 on branch `arena/1ffdac03-my-coding-agent`.

---

## What this is

A **visual showroom of fifteen named real-world cars**, added alongside the existing game. Each car has a
shaded 3D model and a matching hologram built from the same geometry, presented on a turntable that turns
slowly and continuously, with eight inspection angles and a cross-fade between cars.

**What did not change: the game.** The PRD's own words are *"MODEL LOOK UPGRADE ONLY — KEEP THE EXISTING
ENGINE, GAMEPLAY, PHYSICS, CONTROLS AND GAME SYSTEMS UNCHANGED"*, and that is what was delivered.

| Untouched | Proof |
| --- | --- |
| Engine and renderer | `src/render/renderer.ts` is **byte-identical** to the pre-upgrade commit `db2a950` |
| Physics, handling, acceleration, grip, collision | `src/config/vehicles.ts` untouched; no new car has any physics value at all |
| Race modes, AI, checkpoints, race director | untouched |
| Controls and input | untouched |
| Save data, economy, upgrades, ownership, stats, progression | untouched — verified byte-identical across a showroom visit |
| The game's own six playable cars | untouched; the garage still shows the same six with the same buttons |

The fifteen new cars are a **visual collection layer only**. They are not drivable, they have no top speed,
no price, no upgrade path and no unlock condition, and nothing about them is written into the save file.
That is a direct reading of PRD §5 and §6, which forbid inventing economy, stats or progression for them.

---

## Where it is in the game

**Garage → "Model showroom".** The button sits in the existing garage plate, next to the existing garage
actions. Every existing garage button is unchanged and still works — see `REGRESSION-REPORT.md`.

Inside the showroom:

| Control | What it does |
| --- | --- |
| Car list (left) | The fifteen cars, in the PRD's own order. Tap to select; the car changes with a short cross-fade. |
| `Prev` / `Next` and the `n / 15` counter | Step through the collection. |
| `Pause turn` / `360° turn` | Stop and start the slow continuous idle rotation. |
| `Hologram` | Switch the selected car between the finished shaded model and the cyan/ice-blue hologram. Purely visual. |
| `Front` `Rear` `Left` `Right` `Top` `Front ¾` `Rear ¾` `Detail` | The eight required inspection angles. |
| Drag on the car / pinch / mouse wheel | Turn the car by hand and zoom. |
| Palette swatches | The PRD's suggested colours for that car. Visual only — nothing is bought or saved. |
| `Back` | Return to the garage. |

The showroom carries a small `LR Showroom` mark with the game's official logo. On the car itself, the only
branding is a **small LR plate** — deliberately tiny, never on the bonnet, doors, roof or windows, and no
manufacturer badge or emblem artwork is used anywhere (PRD §3 "Branding").

---

## The fifteen cars

| # | Asset ID | Car |
| --- | --- | --- |
| 1 | `car_revuelto` | Lamborghini Revuelto |
| 2 | `car_296_gtb` | Ferrari 296 GTB |
| 3 | `car_tourbillon` | Bugatti Tourbillon |
| 4 | `car_750s` | McLaren 750S |
| 5 | `car_911_gt3_rs` | Porsche 911 GT3 RS |
| 6 | `car_m4_csl` | BMW M4 CSL |
| 7 | `car_amg_gt_black` | Mercedes-AMG GT Black Series |
| 8 | `car_gtr_nismo` | Nissan GT-R NISMO |
| 9 | `car_gr_supra` | Toyota GR Supra |
| 10 | `car_mustang_dark_horse` | Ford Mustang Dark Horse |
| 11 | `car_corvette_z06` | Chevrolet Corvette Z06 |
| 12 | `car_r8_v10` | Audi R8 V10 Performance |
| 13 | `car_challenger_hellcat` | Dodge Challenger SRT Hellcat |
| 14 | `car_thar_roxx` | Mahindra Thar ROXX |
| 15 | `car_defender_octa` | Land Rover Defender OCTA |

Exact generations, trims, real manufacturer dimensions and the official source recorded for each are in
`REFERENCE-NOTES.md` and in `src/config/realCars.ts`.

---

## Delivered files

```
docs/15-car-upgrade/
  README.md                  this file
  CHANGELOG.md               every change made, file by file
  ASSET-INVENTORY.md         per-car inventory (readable)
  asset-inventory.json       per-car inventory (machine-readable, measured)
  TECHNICAL-REPORT.md        sizes, materials, LOD approach, load time, measured frame rate
  REGRESSION-REPORT.md       proof the existing game is unchanged
  TEST-EVIDENCE.md           every test that was actually run, with results
  ISSUE-REGISTER.md          missing references, corrections, licensing — no silent substitutions
  REFERENCE-NOTES.md        official manufacturer sources, generations and trims recorded per car
  models/       15 GLB      one shaded model per car, stable asset id, real scale
  holograms/    15 PNG      hologram preview per car, plus 15 matching *_hologram.glb
  reference/    120 PNG     15 cars x 8 required views (front, rear, left, right, top,
                            front 3/4, rear 3/4, detail), 800x450, interface hidden
  showroom-recording.mp4     screen recording: car selection, 360 degree preview, angles, hologram
```

The models are **generated in code** by `src/render/realCarModels.ts`. The GLB files in `models/` are exports
of those same runtime models, so the shipped game and the delivered assets cannot drift apart.

## Running the tests yourself

```
npm run typecheck        # strict type check
npm test                 # the game's own 72 unit tests
npm run test:showroom    # this PRD's own acceptance suite, 40 checks
npm run e2e              # the existing full-game regression, 53 checks
npm run test:presentation# the visual upgrade's suite, 37 checks
node e2e/screens.mjs     # layout audit, 4 sizes x 20 screens
```

`e2e/showroom-assets.mjs` regenerates this delivery package. It runs by phase, because a software renderer
is slow:

```
PHASE=reference node e2e/showroom-assets.mjs   # the 120 reference views and 15 hologram previews
PHASE=glb       node e2e/showroom-assets.mjs   # 15 model GLBs and 15 hologram GLBs
PHASE=inventory node e2e/showroom-assets.mjs   # the measured inventory
PHASE=recording node e2e/showroom-assets.mjs   # the screen recording
CARS=car_gr_supra PHASE=reference node e2e/showroom-assets.mjs   # re-shoot one car only
```

---

## Read this before showing the cars publicly

These are **real, trademarked cars**. The names, badges and designs belong to their manufacturers. Building
recognisable models of them for a private test build is one thing; **publishing or selling them is another,
and the permissions for that have NOT been obtained.** The PRD itself says rights must be confirmed before
public or commercial release. The owner was told this twice before the work was built and instructed it to
proceed. See `ISSUE-REGISTER.md` §1 and `../ASSET-REGISTER.md` §12.4.
