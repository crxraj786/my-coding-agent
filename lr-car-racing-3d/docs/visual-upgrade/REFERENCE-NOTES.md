# Reference material — what was supplied and what was taken from it

Per the owner's standing instruction, the supplied PDFs and demo images are **reference and mood only**.
Nothing was rewritten or copied from them; the existing game, assets, cars, tracks and logo were kept.

## Supplied

| File | What it is |
| --- | --- |
| `LR_Car_Racing_3D_Complete_PRD_v1.pdf` | The original build PRD (v1.0). The game as shipped. |
| `LR_Car_Racing_3D_Visual_Animation_Upgrade_PRD.pdf` | PRD v1.1, the binding scope for this upgrade. Read in full. |
| 7 demo PNGs | Mood/layout reference boards. |
| `LR_Visual_Upgrade_Reference_4to5MB.pdf` (new, 24 Dec 2026) | 6 pages, **image only** — no extractable text (120 characters across the whole document, all page furniture). |
| `LR_Car_Models_Hologram_4to5MB.pdf` (new, 24 Dec 2026) | "15-Car Model & Hologram Reference PRD v1.0" — a **separate, new request**. See the owner-decision note below. |

## What the new visual reference PDF added

Its six pages are the same boards as the demo PNGs supplied earlier: page-by-page colour analysis of
the PDF's embedded JPEGs and of the seven demo PNGs gives matching statistics (mean luminance 45–120,
53–64 % neutral pixels, cyan/blue 13–23 % and red 9–26 % of the saturated pixels in every one).

So it adds **no new written requirement** — it confirms the direction already implemented:

| Measured in the reference boards | Implemented in the game |
| --- | --- |
| Dark neutral / graphite base (53–64 % neutral, one board 74 % dark) | `--bg #0a0d13`, panel `rgba(17,22,33,.92)` |
| Cyan/blue is the dominant accent (13–23 %) | `--blue #27a8ff` (7.5:1 contrast on the background) |
| Racing red is the second accent (9–26 %) | `--red #e11d2e` |
| Metallic silver for type | `--silver #c9d2de` (12.7:1 contrast) |

That is exactly the palette PRD v1.1 names — dark graphite, metallic silver, racing red, controlled
neon blue — so the upgrade already matches the reference. No change was needed as a result of it.

## Separate request: the 15-car model & hologram PRD

The second new PDF is **not** part of the visual/animation upgrade. It asks for 15 real, trademarked
cars (Lamborghini Revuelto, Ferrari 296 GTB, Bugatti Tourbillon, …, Land Rover Defender OCTA), each with
a GLB/GLTF model, seven reference views and a matching cyan hologram preview.

It was **not implemented**, and the reason is recorded in `OWNER-DECISION-15-CAR-PRD.md`. In short: the
repository's six cars are deliberately original and fictional, `docs/ASSET-REGISTER.md` already records
the logo's rights as unverified, no licensed 3D assets exist in this project, manufacturer sites are not
reachable from this environment, and §9 of that same document says that if rights are unclear the issue
must be raised for the owner's decision rather than silently renamed or redesigned.
