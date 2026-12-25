# Owner decision needed — "LR CAR RACING 3D — 15-Car Model & Hologram Reference PRD v1.0"

**Status: DECISION GIVEN AND CARRIED OUT — 25 December 2026. The licensing warning below remains OPEN.**
Raised 24 December 2026.

> **UPDATE, 25 December 2026.** The owner was told twice that these are trademarked real cars requiring
> manufacturer permission, and instructed the work to be built anyway, fully tested, as a private test
> build. The instruction was followed and the 15-car model showroom is now built and delivered —
> see `../15-car-upgrade/README.md`.
>
> **What has NOT changed: no permission has been obtained from any manufacturer.** Everything in the
> section "Why it was not implemented" below about trademarks and clearance still stands in full. The build
> is a **private test build for owner review**. It must not be published to Google Play, the App Store or
> any public channel until these rights are cleared, or until the fifteen cars are replaced with original
> designs. The full statement of the position is in `../15-car-upgrade/ISSUE-REGISTER.md` §1.

This document was written on 24 December 2026, before the decision, and records why the second PDF was not
carried out as part of the visual/animation upgrade, and what the options were. The reasoning below is kept
exactly as it was written, because the licensing position it sets out has not changed — only the owner's
instruction has. What has since been built is described in `../15-car-upgrade/`.

## What the document asks for

Fifteen **real, trademarked** production cars, each with a shaded GLB/GLTF model, seven reference views
(front, rear, left, right, top, front ¾, rear ¾ plus detail views) and a matching cyan/ice-blue
hologram/wireframe showroom preview generated from the same geometry:

01 Lamborghini Revuelto · 02 Ferrari 296 GTB · 03 Bugatti Tourbillon · 04 McLaren 750S ·
05 Porsche 911 GT3 RS · 06 BMW M4 CSL · 07 Mercedes-AMG GT Black Series · 08 Nissan GT-R NISMO ·
09 Toyota GR Supra · 10 Ford Mustang Dark Horse · 11 Chevrolet Corvette Z06 ·
12 Audi R8 V10 Performance · 13 Dodge Challenger SRT Hellcat · 14 Mahindra Thar ROXX ·
15 Land Rover Defender OCTA

It is a well-specified document. §6 repeats the same scope lock as the upgrade PRD: **do not modify the
engine, renderer, gameplay, physics, controls, modes, AI, track data, save, economy or progression.**
§5 requires the Garage UI, ownership, stats and economy to stay as they are.

## Why it was not implemented

1. **Your own document forbids doing it silently.** §9, Licensing note: *"Before public/commercial
   release, confirm permissions for manufacturer trademarks, badges, proprietary 3D models, textures and
   reference-derived designs. **If rights are unclear, raise the issue for owner decision; do not
   silently rename or redesign approved cars.**"* The rights are unclear, so this is the raised issue.

2. **The game's cars are deliberately original.** The six cars in the shipped game are fictional designs
   with their own names, precisely so that the APK can be published without manufacturer clearances.
   `docs/ASSET-REGISTER.md` §12.4 already records that even the supplied logo's rights are **not
   verified**. Adding fifteen trademarked names, badges and designs would be the single largest
   unverified-rights item in the project by a wide margin.

3. **There are no assets to import.** The project contains no licensed car models. A "model" that merely
   resembles a Revuelto and is labelled "Lamborghini Revuelto" in the game is the exact case §9 warns
   about. Manufacturer asset/licensing sites are also unreachable from this environment, so permissions
   could not be checked here even in principle.

4. **It would be a rewrite of the game's content, not presentation polish.** Replacing or adding fifteen
   cars touches vehicle config, save data (car ownership and unlocks), the garage, the economy and the
   APK size — the things both scope locks forbid. Your standing instruction is *"purane kaam mein jyada
   chhedchhad nahi karni"* (do not disturb the existing work much).

## What can be done instead, with your approval

| Option | What it means | Rights risk | Needs |
| --- | --- | --- | --- |
| **A. Keep the six original cars** (recommended) | The hologram/wireframe showroom and the seven view angles are applied to the six cars the game already has, under their existing original names. This is the visually impressive half of the document and it carries no trademark exposure. | None | Your OK to add it — PRD v1.1 currently forbids new features, so this is a scope change you would be approving. |
| **B. Fifteen original cars** | Grow the roster to fifteen *fictional* cars, each with the GLB model, seven views and cyan hologram look the document describes — same presentation quality, no real brands. | None | Your OK for new cars (touches vehicle config, garage and save data — needs its own PRD and regression). |
| **C. The fifteen real cars, properly licensed** | Exactly what the document describes. | **Yours to clear** | Written permission or a licensed model pack for each of the 15 marques, supplied by you. Say the word and send the assets and I will integrate them. |
| **D. Real-car *names* on lookalike cars** | Not recommended. This is the case §9 warns about and the one most likely to cause a takedown of the published app. | High | — |

## What I need from you

Tell me which option you want (A, B, or C with the licensed files). Until then the game ships exactly as
it is: six original cars, unchanged, with the visual and animation upgrade applied.

**Note:** this is a decision about the *real-car roster*. The cyan hologram showroom and the multi-angle
view presets themselves are good ideas that fit the existing game — if you choose A, I would implement
them for the six original cars as a separate, clearly scoped change with its own regression run.
