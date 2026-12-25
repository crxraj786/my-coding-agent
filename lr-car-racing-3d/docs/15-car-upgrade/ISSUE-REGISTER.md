# Issue register — 15-car model & hologram showroom (PRD v1.0 §8)

PRD §8 requires: *"Any missing source reference, unavailable licensed asset, visual mismatch, known bug or
performance issue; no silent substitutions."*
PRD §6 rule 5 requires: *"Missing views must be reported, not guessed."*
PRD §9 requires unclear rights to be raised for owner decision, and forbids silently renaming or redesigning
approved cars.

**Nothing in this delivery was silently substituted, renamed, redesigned or guessed.** Everything below is
declared.

Severity: **Critical** (ship-blocking) · **High** (must fix before release) · **Medium** (owner should know) ·
**Low** (cosmetic / informational).

---

## 1. Licensing and trademarks — **HIGH, OPEN, REQUIRES OWNER DECISION**

This is the most important entry in this register and it is not closed.

The fifteen cars are real, trademarked products. The names, the model designations, the badges, the trade
dress and the designs belong to Lamborghini, Ferrari, Bugatti, McLaren, Porsche, BMW, Mercedes-Benz,
Nissan, Toyota, Ford, General Motors, Audi, Stellantis (Dodge), Mahindra and Jaguar Land Rover.

PRD §9 states, in its own words:

> Real model names and visual references identify the intended designs. Before public/commercial release,
> confirm permissions for manufacturer trademarks, badges, proprietary 3D models, textures and
> reference-derived designs. If rights are unclear, raise the issue for owner decision; do not silently
> rename or redesign approved cars.

**Position:**

* **No permission has been obtained from any manufacturer.** No licence, no clearance, no brand approval.
* This build is a **private test build** delivered to the owner for review. It must **not** be published to
  Google Play, the App Store, any website, or any public channel until these rights are cleared or the cars
  are replaced with original designs.
* No manufacturer logo, badge or emblem artwork is used anywhere in the game. The cars carry no badges at
  all. This reduces — but does **not** remove — the risk: the vehicle designs and the model names are
  themselves protected.
* The fifteen models are original procedural geometry written for this project, not downloaded, scanned or
  licensed 3D assets. That removes one category of infringement (copying a manufacturer's model files) but
  not the others.
* The owner was told this **twice** before the work was built, on 25 December 2026, and instructed the work
  to proceed anyway. The instruction was followed. **The warning stands and is repeated here so that it can
  never be said to have been hidden.**

**Owner decision required before any public or commercial release.** This also covers the game's own logo,
whose rights were already recorded as unverified in `../ASSET-REGISTER.md` §12.4.

---

## 2. No physical Android device was used — **MEDIUM, OPEN**

PRD §7 item 8 asks for performance to be *"tested and acceptable on the actual Android target device"*.
PRD §6 rule 9 says *"do not claim Android 10–16 support without evidence."*

* There is **no physical Android device** available in this environment.
* Android evidence in this delivery comes from the **CI emulator jobs** (Android API 34 and API 36, Pixel 2
  profile, ANGLE/SwiftShader) and from a desktop Chromium browser on a software renderer.
* **No claim is made here about Android 10–16 support.** The game's own minimum is Android 7.0 (API 24);
  what has actually been executed is API 34 and API 36 emulators. Anything wider is untested and is not
  claimed.
* Measured performance figures are in `TECHNICAL-REPORT.md` and `TEST-EVIDENCE.md`, with the hardware they
  were measured on stated. Frame rates measured on a 2-core software renderer are **not** a prediction of
  frame rate on a real phone, in either direction.

---

## 3. The models are interpretations, not manufacturer CAD — **MEDIUM, DECLARED**

PRD §1 asks each model to *"match the model's recognisable silhouette, proportions, lighting signature,
front/rear design, wheel arches, windows, vents, aero parts and rear profile"*, and §4 asks for *"one
complete, clean 3D model per listed car"*.

What was built: original procedural models, built to each car's **real manufacturer dimensions** and to the
PRD's own written cue list, at a mobile polygon budget of roughly 3 700 – 5 500 triangles per car.

What that means in practice, stated plainly so there is no surprise on review:

* The **overall size and proportions are exact** — real manufacturer length, width, height and wheelbase,
  in metres.
* The **recognisable features are modelled individually** — the cues the PRD lists for each car (for
  example the Revuelto's Y-shaped lamps and side intakes, the 911 GT3 RS's swan-neck wing, the GT-R's four
  round tail lamps, the Tourbillon's horseshoe grille and central spine, the Thar ROXX's boxy five-door
  shape) are each built as their own geometry.
* **Fine surface detail is simplified.** These are ~4 000-triangle mobile models, not showroom-quality
  200 000-triangle sculpts. Creases, shut lines, badge recesses and interior detail are represented, not
  reproduced.
* **Interiors are not modelled** beyond the tinted glass house, because the PRD's inspection views are
  exterior and its own mobile-performance section forbids imposing high-poly models.

If the owner wants higher-detail models, that is a new and much larger piece of work, and it would also
raise the licensing exposure in §1.

---

## 4. Corrections found by official-source verification — **LOW, FIXED, DISCLOSED**

PRD §8 requires visual mismatches to be registered. Three dimensional errors were found by checking the
official manufacturer documents required by §9, and **fixed rather than kept**:

| Car | Was | Now | Why |
| --- | --- | --- | --- |
| Dodge Challenger SRT Hellcat | height **1448 mm** | **1416 mm** | The official FCA US media specification gives 55.7 in (1416 mm). The earlier figure came from a third-party comparison article. The model was 32 mm too tall and has been rebuilt. |
| Nissan GT-R NISMO | height 1369 mm | **1370 mm** | Official Nissan newsroom release gives 53.9 in / 1370 mm. |
| Toyota GR Supra | height 1290 mm, trim unnamed | **1295 mm, RZ (3.0 litre)** | Official Toyota newsroom gives 1295 mm for the RZ grade. The roster now names the grade it is built to. |

Full detail, with the exact wording of the source documents, is in `REFERENCE-NOTES.md`.

The Hellcat correction changes the rendered car. The other two change it by 1 mm and 5 mm.

---

## 5. Recorded source discrepancies — **LOW, DISCLOSED, NOT ERRORS**

* **Ford Mustang Dark Horse.** Ford's own preliminary 2024 Mustang specification sheet lists 189.7 × 75.5 ×
  55.2 in; the published final S650 figures are 189.8 × 75.6 × 55.1 in (4820 × 1920 × 1400 mm). The model
  uses the published final figures. Difference: 1–2 mm per axis.
* **BMW M4 CSL.** BMW Group's global media information gives 4794 / 1921 / 1386 mm, wheelbase 2857 mm; BMW
  Group Canada gives 4793 / 1920 / 1386 mm, wheelbase 2857.5 mm. The global document was used.
* **Dodge Challenger length.** 197.5 in converts to 5016.5 mm; FCA's own sheet prints 5018. The sheet's own
  metric figure was used.

No missing source reference remains for any of the fifteen cars: all fifteen are recorded as verified
against a manufacturer document (`REFERENCE-NOTES.md`).

---

## 6. Missing reference views — **NONE**

PRD §2 and §7 item 2 require front, rear, left, right, top, front ¾, rear ¾ and detail for every car, and
§6 rule 5 requires missing views to be reported rather than guessed.

**All 120 views are present** (15 cars × 8 views), captured at 800×450 from the running game with the
interface hidden. Nothing is missing and nothing was guessed.

Left and right are captured from **real camera positions on either side of the car** — they are not a
horizontally flipped image, which §2 explicitly forbids. This is checkable: the left and right images of the
same car differ in pixel content, and both are delivered.

---

## 7. LOD — **LOW, PARTIAL, DECLARED**

PRD §4 asks to *"provide suitable lower-detail variants or simplify distant views where the current pipeline
supports it; preserve silhouette and wheel shape."*

* The showroom shows **one car at a time, close up**, so there is no distant view to simplify. The existing
  game pipeline has no LOD system, and §4 forbids changing the renderer or the project architecture to add
  one.
* What **was** implemented is the low-quality fallback the same section and §7 item 8 ask for, and it is
  tested rather than asserted. With the tier set to Low, the showroom is genuinely rebuilt without the
  image-based environment map, without any shadow-casting light, without per-mesh shadow casting, without
  the floor reflection and without the cross-fade. **Measured: tier `low`, `lowDetail true`, 0
  shadow-casting lights, environment map absent — and all fifteen cars plus the hologram still build and
  draw.** The hologram itself is generated from the shaded model's existing geometry rather than duplicating
  a second heavy model.
* A full multi-LOD chain for all fifteen cars was **not** built. Declared here rather than implied.

---

## 8. Known bugs — **NONE OPEN that affect the delivered build**

**Nine defects were found during this work and all nine are fixed and re-tested.** They are listed with
their fixes in `CHANGELOG.md` §"Bugs found by the tests, and fixed", and in `TEST-EVIDENCE.md` §2. Three of
them were serious: Back crashed the game, the idle turn stalled, and zoom did nothing at all.

At the time of delivery there is no known open defect in the showroom. The new acceptance suite passes
40/40, and the full existing game regression passes unchanged — see `REGRESSION-REPORT.md`.

One of the nine, the low-quality fallback never applying, was found only because a check that had gone
green was rewritten so that it could not pass on missing data. That is worth recording as method, not just
as a bug: see `TEST-EVIDENCE.md` §2.

---

## 9. Performance on the build machine — **LOW, MEASURED AND STATED HONESTLY**

The build machine has 2 CPU cores and no GPU, and renders WebGL through SwiftShader (software). Frame
rates measured there are therefore far below any real phone and are **not** presented as a phone frame
rate. The measured figures, the hardware they came from, and the low-tier behaviour are in
`TECHNICAL-REPORT.md`.

No performance issue was found that affects use on this machine: the showroom draws one car of 3 700 – 5 500
triangles, which is comparable to the game's own existing garage models.

---

## 10. Scope decisions taken, so the owner can overrule them — **LOW**

These were judgement calls made to obey PRD §5 and §6. They are listed so they can be reversed if the owner
disagrees, rather than being buried.

1. **The fifteen cars are not drivable.** §5 says to keep ownership, selection, upgrades, stats, economy and
   save data unchanged, and §6 rule 7 forbids changing gameplay. Adding fifteen drivable cars would have
   meant new physics, new prices and new save entries — all forbidden. So they are a visual collection.
2. **The showroom is reached from the garage, via one new button.** §5 says to keep the existing garage
   navigation unchanged, so nothing was moved or replaced; a new button was added beside the existing ones.
3. **The palette swatches are free and unsaved.** §5 says *"do not invent paint purchase/economy logic"*, so
   the colours the PRD itself suggests are selectable as a visual preview and nothing is charged or stored.
4. **Interiors are not modelled** (see §3 above).
5. **The car bodies carry no badges.** §3 says preserve each model's visual identity but keep LR branding
   subtle; badge artwork would have been both a licensing problem (§1) and, at this polygon budget, visual
   noise. The distinctive lamp, grille, intake and aero designs that identify each car **are** modelled.

---

## Summary

| Severity | Open | Items |
| --- | --- | --- |
| Critical | **0** | — |
| High | **1** | §1 licensing and trademarks — **requires owner decision before any public release** |
| Medium | **2** | §2 no physical device · §3 models are interpretations, not CAD |
| Low | 5 | §4 corrections (fixed) · §5 source discrepancies · §7 LOD partial · §9 measured performance · §10 scope decisions |
