# Asset register (PRD §12.4)

Version 1.0.0. Everything that ships inside the app is listed here.

## Artwork, audio and content

| Asset | Source | Licence and rights | Attribution | May we modify it? | Used for |
| --- | --- | --- | --- | --- | --- |
| LR Car Racing 3D logo (`assets/logo-source.jpg`) | Supplied by the game owner | **Not verified.** The owner must confirm they hold the rights, including for any tool or artist that made it | Named on the Credits screen | Resized, cropped and masked for icons | Splash, menu, loading screen, launcher icons, store icon |
| Car models (six fictional cars) | Generated in code (`src/render/carModel.ts`) | Original to this project | None | Yes | Race, garage, menu |
| Tracks, terrain, scenery | Generated in code (`src/track`, `src/render`) | Original to this project | None | Yes | Race |
| Textures (road, kerbs, barriers, banners, sky) | Drawn at run time on a canvas (`src/render/textures.ts`) | Original to this project | None | Yes | Race, garage |
| Music and sound effects | Synthesised at run time with Web Audio (`src/audio/audioManager.ts`); no recordings | Original to this project | None | Yes | Whole game |
| Interface icons | SVG paths written for the game (`src/ui/dom.ts`) | Original to this project | None | Yes | HUD and menus |
| Barlow typeface | `@fontsource/barlow` 5.3.1 | SIL Open Font Licence 1.1 | Licence text in the app | Yes, under the OFL | Interface text |
| Rajdhani typeface | `@fontsource/rajdhani` 5.3.1 | SIL Open Font Licence 1.1 | Licence text in the app | Yes, under the OFL | Headings and numbers |

Car, track and event names were invented for this game. **No trademark search has been made** for
them or for the title; do one before a public release.

## Software packaged in the app

| Package | Version | Licence |
| --- | --- | --- |
| three | 0.188.0 | MIT |
| @capacitor/core, @capacitor/android | 8.7.1 | MIT |
| @capacitor/app | 8.1.3 | MIT |
| @capacitor/preferences | 8.0.2 | MIT |
| AndroidX libraries (including core splash screen and WebKit) | see `android/variables.gradle` | Apache 2.0 |
| Kotlin standard library and coroutines | via AndroidX | Apache 2.0 |
| Guava ListenableFuture | via AndroidX | Apache 2.0 |
| Apache Cordova runtime (part of Capacitor's Android project) | 14.0.1 | Apache 2.0 |

The licence texts are shown in the app under **Settings → Credits & licences**. After changing a
runtime dependency, run `npm run notices` and update this table.

Build-only tools (Vite, TypeScript, Vitest, sharp, puppeteer-core, headless Chromium, Gradle) are not
part of the app.

---

## §13. The fifteen real cars added by the 15-car model & hologram PRD — RIGHTS NOT CLEARED

Added 25 December 2026. This section exists so that the position cannot be missed, and it supersedes
nothing above.

The game now contains a **visual showroom of fifteen real, trademarked production cars**: Lamborghini
Revuelto, Ferrari 296 GTB, Bugatti Tourbillon, McLaren 750S, Porsche 911 GT3 RS, BMW M4 CSL, Mercedes-AMG
GT Black Series, Nissan GT-R NISMO, Toyota GR Supra, Ford Mustang Dark Horse, Chevrolet Corvette Z06, Audi R8
V10 Performance, Dodge Challenger SRT Hellcat, Mahindra Thar ROXX and Land Rover Defender OCTA.

| | |
| --- | --- |
| **3D models** | Original procedural geometry written for this project in `src/render/realCarModels.ts`. **Not** downloaded, **not** scanned, **not** derived from any manufacturer's CAD or proprietary model files. |
| **Textures** | None. All surfaces are solid PBR values; the only texture is a 256×80 canvas drawn at runtime for the small LR plate. |
| **Manufacturer logos, badges or emblems** | **None used anywhere.** The cars carry no badges at all. |
| **Car names and model designations** | Used as written text. These are **trademarks of their respective owners**. |
| **Vehicle designs themselves** | Protected by their owners, independently of whether a badge is shown. |
| **Permission obtained from any manufacturer** | **NONE. No licence, no clearance, no brand approval.** |
| **Licensing-blocked assets** | **All fifteen.** Every one is blocked from public or commercial release until permission is obtained or the cars are replaced with original designs. |

**This build is a private test build for owner review.** It must not be published to Google Play, the App
Store, any website or any other public channel while these rights are uncleared. The owner was told this
twice before the work was built and instructed it to proceed; the instruction was followed, and the
warning is repeated here so that it is on the record permanently.

The PRD's own §9 requires exactly this: *"Before public/commercial release, confirm permissions for
manufacturer trademarks, badges, proprietary 3D models, textures and reference-derived designs. If rights
are unclear, raise the issue for owner decision; do not silently rename or redesign approved cars."*

Full detail, including the three dimensional corrections that official-source verification forced, is in
`15-car-upgrade/ISSUE-REGISTER.md` and `15-car-upgrade/REFERENCE-NOTES.md`.
