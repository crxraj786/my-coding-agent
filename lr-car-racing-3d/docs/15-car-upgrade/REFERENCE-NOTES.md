# Reference notes — the fifteen real cars (PRD v1.0 §6.2 and §9)

PRD v1.0 §6.2 requires that, **before** a model is built, the agent inspects official manufacturer imagery or
specification pages and records the exact model generation and trim used. §9 requires the exact official
manufacturer model/trim page to be located and recorded for **every** car, and forbids relying on generated
poster labels or third-party renders as the only source.

This file is that record. The same `generation` and `source` strings are stored in the game's own code, in
`src/config/realCars.ts`, on each car entry — so the record travels with the asset rather than living only in
a document.

Research date: **25 December 2026**, through web search of manufacturer press sites, newsrooms and published
specification documents.

---

## How to read the table

* **Generation / trim built** — the exact car the model is built to. The PRD forbade substituting a different
  generation, so this is the contract for each model.
* **Official source recorded** — the manufacturer document the dimensions were taken from.
* **L × W × H, wheelbase** — in millimetres, as published. Width **excludes mirrors**, which is the convention
  every manufacturer below uses, and the convention the models are built to.
* **Verified** — `yes` only where the figures were confirmed against a manufacturer document during this pass.

---

## The fifteen cars

| # | Asset ID | Car | Generation / trim built | L × W × H (mm) | WB (mm) | Official source recorded | Verified |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `car_revuelto` | Lamborghini Revuelto | Revuelto (LB744), 2023 launch, 6.5 V12 HPEV, 2-door coupé | 4947 × 2033 × 1160 | 2779 | lamborghini.com Revuelto model page and digital brochure; Lamborghini press material | yes |
| 2 | `car_296_gtb` | Ferrari 296 GTB | 296 GTB, 2021–2025, mid-rear V6 plug-in hybrid berlinetta | 4565 × 1958 × 1187 | 2600 | **ferrari.com** 296 GTB press release and technical specification (`CS_296_GTB_final_gbr.pdf`) | yes |
| 3 | `car_tourbillon` | Bugatti Tourbillon | Tourbillon, revealed June 2024, V16 hybrid hypercar | 4671 × 2051 × 1189 | 2740 | **newsroom.bugatti.com** Tourbillon press release and technical specification, June 2024 | yes |
| 4 | `car_750s` | McLaren 750S | 750S, 2023 launch, 4.0 twin-turbo V8, 2-door coupé | 4569 × 1930 × 1196 | 2670 | mclaren.com 750S model page; published 750S coupé specification | yes |
| 5 | `car_911_gt3_rs` | Porsche 911 GT3 RS | 911 GT3 RS, type 992, from 2022, 4.0 naturally aspirated flat six | 4572 × 1900 × 1322 | 2457 | **newsroom.porsche.com** 911 GT3 RS (992) press kit; Porsche configurator technical-data page (`/en-GB/mode/model/992850/technical-data`) | yes |
| 6 | `car_m4_csl` | BMW M4 CSL | M4 CSL, G82, 2022–2024, limited-production lightweight coupé | 4794 × 1921 × 1386 | 2857 | **press.bmwgroup.com** BMW M4 CSL media information 05/2022 (document `T0386533EN`) | yes |
| 7 | `car_amg_gt_black` | Mercedes-AMG GT Black Series | AMG GT Black Series, C190, 2021, flat-plane-crank V8 coupé | 4551 × 2007 × 1284 | 2630 | **media.mbusa.com** 2021 Mercedes-AMG GT Black Series specifications | yes |
| 8 | `car_gtr_nismo` | Nissan GT-R NISMO | GT-R NISMO, R35, 2020–2024 final generation | 4690 × 1895 × 1370 | 2780 | **global.nissannews.com** 2020 Nissan GT-R NISMO release | yes |
| 9 | `car_gr_supra` | Toyota GR Supra | GR Supra RZ (3.0 litre), A90 / J29, 2019–2026, 3-door liftback coupé | 4380 × 1865 × 1295 | 2470 | **global.toyota** newsroom, new Supra premiere 2019 and TGR Supra releases 2024–2025 | yes |
| 10 | `car_mustang_dark_horse` | Ford Mustang Dark Horse | Mustang Dark Horse, S650 seventh generation, 2024–, 5.0 V8 coupé | 4820 × 1920 × 1400 | 2720 | Ford 2024 Mustang technical specifications brochure (S650, Dark Horse line) | yes (see note 3) |
| 11 | `car_corvette_z06` | Chevrolet Corvette Z06 | Corvette Z06, C8, 2023–, 5.5 flat-plane-crank V8, mid-engine | 4688 × 2025 × 1235 | 2722 | **news.chevrolet.com** 2023 Corvette Z06 press release, exterior dimensions section | yes |
| 12 | `car_r8_v10` | Audi R8 V10 Performance | R8 V10 performance quattro Coupé (620 PS), type 4S facelift, 2019–2023 | 4429 × 1940 × 1236 | 2650 | **press.audi.co.uk** Audi R8 Coupé V10 performance quattro technical data | yes |
| 13 | `car_challenger_hellcat` | Dodge Challenger SRT Hellcat | Challenger SRT Hellcat, LA facelift, 2015–2023, 6.2 supercharged V8 | 5018 × 1923 × 1416 | 2951 | **media.fcanorthamerica.com** 2015 Dodge Challenger SRT specifications | yes (see note 1) |
| 14 | `car_thar_roxx` | Mahindra Thar ROXX | Thar ROXX, 5-door, from August 2024 | 4428 × 1870 × 1923 | 2850 | **auto.mahindra.com** THAR ROXX brochure | yes |
| 15 | `car_defender_octa` | Land Rover Defender OCTA | Defender 110 OCTA (P635), 2025, 4.4 twin-turbo V8 | 5003 × 2064 × 1995 | 3023 | landrover.com Defender 110 OCTA (P635) manufacturer specification | yes |

Local axes in every model follow the game's existing car models: **+Z forward, +X the car's left**. One game
unit is one metre.

---

## Corrections that this verification pass forced (PRD §8 — nothing is silently substituted)

Three dimensional errors were found and **fixed in the models** rather than quietly kept. They are recorded
here and in `ISSUE-REGISTER.md` because PRD §8 requires exactly that.

**1. Dodge Challenger SRT Hellcat — the model was 32 mm too tall (corrected).**
The model was first built at **1448 mm** tall, taken from a third-party comparison article. The official
**FCA US media specification document** (`media.fcanorthamerica.com`, *2015 Dodge Challenger SRT
Specifications*) gives the Challenger SRT Hellcat as:

> Wheelbase 116.17 (2,951) · Overall Length 197.5 (5,018) · Overall Width 75.7 (1,923) · Overall Height 55.7 (1,416)

Multiple independent specification databases agree with the official sheet on **1416 mm / 55.7 in**. The model
was corrected to **5018 × 1923 × 1416 mm, wheelbase 2951 mm**. This is the single largest dimensional
correction in the pass and it changes the rendered car, not just the paperwork.

**2. Nissan GT-R NISMO — height corrected from 1369 to 1370 mm.**
The official Nissan newsroom release gives overall height **53.9 in / 1370 mm**. The model now matches.

**3. Toyota GR Supra — height corrected from 1290 to 1295 mm, and the trim named explicitly.**
Toyota's own newsroom figures give **1295 mm** for the RZ (3.0 litre) grade and 1290 mm for the lower SZ-R.
The model is built to the **RZ**, so the roster entry now says so and the height is 1295 mm. (Toyota's
"A90 Final Edition" is 1275 mm; that is a different car and was **not** substituted.)

---

## Recorded discrepancies and judgement calls

**Mustang Dark Horse — Ford's preliminary sheet against the published figures.**
Ford's own *2024 Mustang technical specifications* brochure (marked "preliminary, as of Sept. 22, 2022")
lists the Dark Horse at 189.7 in long, 75.5 in wide without mirrors, 55.2 in high, 107 in wheelbase. The
published final S650 Dark Horse figures are 189.8 × 75.6 × 55.1 in, i.e. **4820 × 1920 × 1400 mm**, which
is what the model is built to. The difference is 1–2 mm per axis — rounding between a preliminary US-spec
sheet and the final published figures. Recorded rather than hidden.

**BMW M4 CSL — two official BMW documents differ by 1 mm.**
BMW Group global media information (05/2022) gives 4794 / 1921 / 1386 mm, wheelbase 2857 mm. BMW Group Canada's
release gives 4793 / 1920 / 1386 mm, wheelbase 2857.5 mm. The **global** document was used.

**Challenger length — 5017 against 5018.**
197.5 in converts to 5016.5 mm. FCA's own sheet prints the metric figure as 5018, so 5018 was used, and the
1.5 mm difference is recorded here rather than left unexplained.

**Width convention.** Every width above excludes door mirrors, because that is how every one of these
manufacturers publishes width. The models are built the same way. Mirror housings are still modelled and are
inside the car's real envelope.

---

## What these models are, and are not (read this before showing them publicly)

The fifteen models in this game are **original, procedurally built interpretations** of these cars, written
in TypeScript against the PRD's own written cue list and the manufacturer proportions recorded above. They
are **not** manufacturer CAD data, **not** scanned or downloaded commercial 3D models, and **not** derived
from any manufacturer's proprietary model files.

They are built to be *recognisable* as the named cars — correct overall proportions at real manufacturer
scale, correct body family, and the specific design cues the PRD lists for each car — at a polygon budget a
mobile game can carry. They are deliberately **not** 1:1 reproductions of every body surface.

**Trademarks and design rights are a separate question and are NOT cleared.** The names *Lamborghini*,
*Ferrari*, *Bugatti*, *McLaren*, *Porsche*, *BMW*, *Mercedes-AMG*, *Nissan*, *Toyota*, *Ford*, *Chevrolet*,
*Audi*, *Dodge*, *Mahindra* and *Land Rover*, the model names, the badges and the designs themselves belong to
their respective owners. The PRD's own licensing note says permissions must be confirmed **before public or
commercial release**, and that unclear rights must be raised for owner decision. The owner was told this
twice before the work was built and instructed the work to go ahead (25 December 2026). **It is raised again,
in writing, in `ISSUE-REGISTER.md` and in `../ASSET-REGISTER.md`. Nothing in this delivery should be read as
saying these rights are cleared.**

No manufacturer logo, badge or emblem artwork is used anywhere. The cars carry no badges at all, and the only
branding present is the game's own small `LR` accent plate.
