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
