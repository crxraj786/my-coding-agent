# Per-car asset inventory — 15-car model & hologram showroom (PRD v1.0 §8)

PRD §8 requires a **per-car asset inventory**. Every figure below is **measured from the running game**,
not estimated: the models were built in the browser, counted, measured and exported, and the numbers were
written straight into `asset-inventory.json`. This file is the readable view of that same data.

Generated 2026-12-25 · reference views 800x450 · one game unit = one metre · +Z forward, +X left.

---

## The fifteen models

| # | Asset ID | Car | Triangles | Meshes | Wheels | L × W × H (m) | WB (m) | GLB model | GLB hologram | Hologram PNG |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `car_revuelto` | Lamborghini Revuelto | 3,818 | 42 | 4 | 4.947 × 2.033 × 1.160 | 2.779 | 298,928 B | 460,440 B | 114,754 B |
| 2 | `car_296_gtb` | Ferrari 296 GTB | 3,698 | 41 | 4 | 4.565 × 1.958 × 1.187 | 2.600 | 286,564 B | 442,860 B | 117,419 B |
| 3 | `car_tourbillon` | Bugatti Tourbillon | 4,610 | 46 | 4 | 4.671 × 2.051 × 1.189 | 2.740 | 373,156 B | 566,144 B | 117,611 B |
| 4 | `car_750s` | McLaren 750S | 3,758 | 41 | 4 | 4.569 × 1.930 × 1.196 | 2.670 | 292,252 B | 451,868 B | 119,446 B |
| 5 | `car_911_gt3_rs` | Porsche 911 GT3 RS | 3,830 | 48 | 4 | 4.572 × 1.900 × 1.322 | 2.457 | 308,272 B | 474,028 B | 126,331 B |
| 6 | `car_m4_csl` | BMW M4 CSL | 3,942 | 49 | 4 | 4.794 × 1.921 × 1.386 | 2.857 | 318,820 B | 490,028 B | 127,387 B |
| 7 | `car_amg_gt_black` | Mercedes-AMG GT Black Series | 4,050 | 50 | 4 | 4.551 × 2.007 × 1.284 | 2.630 | 330,632 B | 504,784 B | 126,143 B |
| 8 | `car_gtr_nismo` | Nissan GT-R NISMO | 4,106 | 42 | 4 | 4.690 × 1.895 × 1.370 | 2.780 | 322,228 B | 494,452 B | 123,448 B |
| 9 | `car_gr_supra` | Toyota GR Supra | 3,974 | 41 | 4 | 4.380 × 1.865 × 1.295 | 2.470 | 313,532 B | 479,576 B | 122,526 B |
| 10 | `car_mustang_dark_horse` | Ford Mustang Dark Horse | 3,998 | 41 | 4 | 4.820 × 1.920 × 1.400 | 2.720 | 315,728 B | 482,832 B | 128,886 B |
| 11 | `car_corvette_z06` | Chevrolet Corvette Z06 | 3,850 | 44 | 4 | 4.688 × 2.025 × 1.235 | 2.722 | 299,240 B | 462,304 B | 122,385 B |
| 12 | `car_r8_v10` | Audi R8 V10 Performance | 3,770 | 42 | 4 | 4.429 × 1.940 × 1.236 | 2.650 | 294,492 B | 453,804 B | 121,739 B |
| 13 | `car_challenger_hellcat` | Dodge Challenger SRT Hellcat | 4,170 | 41 | 4 | 5.018 × 1.923 × 1.416 | 2.951 | 332,068 B | 505,992 B | 129,826 B |
| 14 | `car_thar_roxx` | Mahindra Thar ROXX | 5,482 | 52 | 4 | 4.428 × 1.870 × 1.923 | 2.850 | 355,916 B | 585,348 B | 134,804 B |
| 15 | `car_defender_octa` | Land Rover Defender OCTA | 5,410 | 46 | 4 | 5.003 × 2.064 × 1.995 | 3.023 | 345,688 B | 568,124 B | 135,257 B |

**Triangles:** 3,698 lowest, 5,482 highest, 4,164 average. **Total GLB model size:** 4,787,516 bytes (4.57 MB) for all fifteen. **Wheels:** every model has exactly four, as separate objects, at the correct radius, so existing wheel
rotation can drive them.

---

## Files per car

Every car has the same complete set. Nothing is missing and nothing was guessed (PRD §6 rule 5).

| # | Asset ID | Shaded GLB | Hologram GLB | Hologram preview | Reference views | Reference bytes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `car_revuelto` | `models/car_revuelto.glb` | `holograms/car_revuelto_hologram.glb` | `holograms/car_revuelto.png` | 8 of 8 | 719,200 B |
| 2 | `car_296_gtb` | `models/car_296_gtb.glb` | `holograms/car_296_gtb_hologram.glb` | `holograms/car_296_gtb.png` | 8 of 8 | 733,046 B |
| 3 | `car_tourbillon` | `models/car_tourbillon.glb` | `holograms/car_tourbillon_hologram.glb` | `holograms/car_tourbillon.png` | 8 of 8 | 744,038 B |
| 4 | `car_750s` | `models/car_750s.glb` | `holograms/car_750s_hologram.glb` | `holograms/car_750s.png` | 8 of 8 | 724,787 B |
| 5 | `car_911_gt3_rs` | `models/car_911_gt3_rs.glb` | `holograms/car_911_gt3_rs_hologram.glb` | `holograms/car_911_gt3_rs.png` | 8 of 8 | 733,567 B |
| 6 | `car_m4_csl` | `models/car_m4_csl.glb` | `holograms/car_m4_csl_hologram.glb` | `holograms/car_m4_csl.png` | 8 of 8 | 745,519 B |
| 7 | `car_amg_gt_black` | `models/car_amg_gt_black.glb` | `holograms/car_amg_gt_black_hologram.glb` | `holograms/car_amg_gt_black.png` | 8 of 8 | 719,233 B |
| 8 | `car_gtr_nismo` | `models/car_gtr_nismo.glb` | `holograms/car_gtr_nismo_hologram.glb` | `holograms/car_gtr_nismo.png` | 8 of 8 | 758,955 B |
| 9 | `car_gr_supra` | `models/car_gr_supra.glb` | `holograms/car_gr_supra_hologram.glb` | `holograms/car_gr_supra.png` | 8 of 8 | 776,246 B |
| 10 | `car_mustang_dark_horse` | `models/car_mustang_dark_horse.glb` | `holograms/car_mustang_dark_horse_hologram.glb` | `holograms/car_mustang_dark_horse.png` | 8 of 8 | 740,971 B |
| 11 | `car_corvette_z06` | `models/car_corvette_z06.glb` | `holograms/car_corvette_z06_hologram.glb` | `holograms/car_corvette_z06.png` | 8 of 8 | 733,803 B |
| 12 | `car_r8_v10` | `models/car_r8_v10.glb` | `holograms/car_r8_v10_hologram.glb` | `holograms/car_r8_v10.png` | 8 of 8 | 727,455 B |
| 13 | `car_challenger_hellcat` | `models/car_challenger_hellcat.glb` | `holograms/car_challenger_hellcat_hologram.glb` | `holograms/car_challenger_hellcat.png` | 8 of 8 | 760,189 B |
| 14 | `car_thar_roxx` | `models/car_thar_roxx.glb` | `holograms/car_thar_roxx_hologram.glb` | `holograms/car_thar_roxx.png` | 8 of 8 | 760,544 B |
| 15 | `car_defender_octa` | `models/car_defender_octa.glb` | `holograms/car_defender_octa_hologram.glb` | `holograms/car_defender_octa.png` | 8 of 8 | 745,422 B |

### The eight reference views, for every car

`front.png` · `rear.png` · `left.png` · `right.png` · `top.png` · `front-three-quarter.png` · `rear-three-quarter.png` · `detail.png`

All 120 are 800×450 PNG captured from the running game with the interface hidden, so they show the whole
car unobstructed. **Left and right are real camera positions on either side of the car — not a flipped
image** (PRD §2 forbids that).

---

## Materials per car (PRD §4)

PRD §4 asks for *PBR paint, glass, rubber, metal, carbon-fibre and light materials; realistic
roughness/metalness; avoid over-glossy toy-like surfaces*, and for *light lenses and emissive surfaces to be
distinct visual materials*. Measured off the running models, every one of the fifteen uses the same
ten PBR materials:

| Material | Colour | Roughness | Metalness | Emissive | Meshes |
| --- | --- | --- | --- | --- | --- |
| body paint | #e8590a | 0.28 | 0.55 | no | 1 |
| glass | #0a0f18 | 0.05 | 0.92 | no | 2 |
| dark trim (sills, splitter, diffuser, arches) | #14161b | 0.62 | 0.35 | no | 7 |
| carbon fibre (aero, brake discs) | #15181d | 0.42 | 0.6 | no | 11 |
| alloy (wheels) | #bfc6cd | 0.24 | 0.94 | no | 10 |
| headlamp lens (white, emissive) | #f4f8ff | 0.16 | 0.1 | yes, intensity 0.9 | 1 |
| tail lamp lens (red, emissive) | #8e0d16 | 0.22 | 0.1 | yes, intensity 1.1 | 1 |
| lamp bezels and bright accents | #ffffff | 0.5 | 0.3 | no | 1 |
| rubber (tyres) | #0e0f11 | 0.94 | 0.02 | no | 4 |
| brake calipers | #c8141f | 0.4 | 0.5 | no | 4 |

Glass is the only very glossy material (roughness 0.05), which is correct for glass. Paint sits at 0.28
with 0.55 metalness — a real clear-coated paint response rather than a toy-like mirror. Rubber is 0.94,
and carbon 0.42. The two lamp materials are separate and emissive, exactly as §4 requires, and the brake
calipers are their own red material behind the spokes. Every figure above was read out of the running
model, not copied from the source.

**No image textures are used on any car.** All surfaces are solid PBR values. The only texture any car
carries is a single 256×80 procedurally drawn canvas for the small LR plate. The showroom itself uses one
4×256 gradient and two 128×128 radial glows, also drawn at runtime. **No 4K maps, no downloaded texture
files, and no texture memory to speak of** — which is what §4 asks for on mobile.

---

## Generations and trims built (PRD §6 rule 2)

| Asset ID | Generation / trim this model is built to |
| --- | --- |
| `car_revuelto` | Revuelto (LB744), 2023 launch, 6.5 V12 HPEV, 2-door coupé |
| `car_296_gtb` | 296 GTB, 2021–2025, mid-rear V6 plug-in hybrid berlinetta |
| `car_tourbillon` | Tourbillon, revealed June 2024, V16 hybrid hypercar |
| `car_750s` | 750S, 2023 launch, 4.0 twin-turbo V8, 2-door coupé |
| `car_911_gt3_rs` | 911 GT3 RS, type 992, from 2022, 4.0 naturally aspirated flat six |
| `car_m4_csl` | M4 CSL, G82, 2022–2024, limited production lightweight coupe |
| `car_amg_gt_black` | AMG GT Black Series, C190, 2021, flat-plane-crank V8 coupe |
| `car_gtr_nismo` | GT-R NISMO, R35, 2020–2024 final generation |
| `car_gr_supra` | GR Supra RZ (3.0 litre), A90 / J29, 2019–2026, 3-door liftback coupe |
| `car_mustang_dark_horse` | Mustang Dark Horse, S650 seventh generation, 2024–, 5.0 V8 coupe |
| `car_corvette_z06` | Corvette Z06, C8, 2023–, 5.5 flat-plane-crank V8, mid-engine |
| `car_r8_v10` | R8 V10 performance quattro Coupé (620 PS), type 4S facelift, 2019–2023 |
| `car_challenger_hellcat` | Challenger SRT Hellcat, LA facelift, 2015–2023, 6.2 supercharged V8 |
| `car_thar_roxx` | Thar ROXX, 5-door, from August 2024 |
| `car_defender_octa` | Defender 110 OCTA (P635), 2025, 4.4 twin-turbo V8 |

Official manufacturer sources for each of these are recorded in `REFERENCE-NOTES.md` and are also stored
in the game's own code, in `src/config/realCars.ts`.
