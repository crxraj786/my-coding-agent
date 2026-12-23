# LR Car Racing 3D

An offline 3D racing game for Android phones and tablets: six cars, four tracks, circuit races,
time trials, free drive and a 12-event career. No ads, no accounts, no network permission.

Version 1.0.0 (build 1) · package `com.lrgames.carracing3d`

- [Release report](docs/RELEASE-REPORT.md): what is done, test results, open bugs, limitations.
- [Asset register](docs/ASSET-REGISTER.md): where every asset and library comes from.

## Install on an Android phone

You need Android 7.0 or newer, with Android System WebView (or Chrome) 111 or newer. On an older
WebView the app shows a message saying what to update.

1. Get `lr-car-racing-3d-1.0.0.apk`: on GitHub open **Actions → Android (LR Car Racing 3D) →** the
   newest run **→ Artifacts → `lr-car-racing-3d-apk`** (GitHub sign-in needed, kept for a limited
   time) and unzip it.
2. Copy it to the phone and open it. Android asks you to allow installs from that app the first time.

The APK is signed with a **test key**. That is fine for installing and testing. Google Play will not
accept it; see [before publishing](docs/RELEASE-REPORT.md#before-publishing-on-google-play).

## How to play

Tap **Play**, then **Start** for a race with the last settings used. The first time, the game offers a
short tutorial (also under *How to play*).

| Action | Touch | Keyboard (browser) |
| --- | --- | --- |
| Steer | Left / right arrows | Arrow keys or A / D |
| Accelerate | GAS | ↑ or W |
| Brake, then hold to reverse | BRAKE | ↓ or S |
| Handbrake drift | DRIFT | Space |
| Nitro boost | NITRO | Shift or N |
| Put a stuck car back on the road | Reset button | R |
| Pause | Pause button or Android Back | Esc or P |

Settings include button size, swapped sides, auto-accelerate, steering and stability assists, camera,
camera shake, speed effects, vibration, music and effects volume, and graphics quality.

### Cars

| Car | Class | Price (coins) | Career stars needed |
| --- | --- | --- | --- |
| LR Ember | Starter Sport | free | 0 |
| Shrike RS | Street Tuner | 4,000 | 2 |
| Ironclad V8 | Muscle | 8,000 | 6 |
| Sidewinder SX | Drift Spec | 11,000 | 10 |
| Seraph GT | Supercar | 18,000 | 16 |
| Apex LMX | Track Prototype | 25,000 | 22 |

Each car has five upgrades (engine, tyres, brakes, nitro, weight) with five levels, plus paint,
wheels, spoiler and decal choices.

### Tracks and career

Neon Harbor (city, dusk), Sunset Coast (coast, golden hour), Mirage Dunes (desert, midday) and Frost
Pass (mountain, cold evening). The career has four chapters of three events; up to 36 stars unlock
chapters and cars.

## Build from source

Needs Node 22.12 or newer. The APK also needs Java 21 and the Android SDK (platform 36).

```bash
cd lr-car-racing-3d
npm ci
npm run dev            # play in a desktop browser
npm run typecheck
npm test               # unit tests (physics, race rules, economy, saves, balance)
npm run e2e            # browser smoke test with headless Chromium (Linux x64)
npm run android:sync   # build the web assets and copy them into android/
cd android && ./gradlew assembleDebug
```

`.github/workflows/android.yml` runs the type check, the unit tests and the APK build on every change
to the game (Markdown files excluded), then installs and drives the APK on Android 14 and 16
emulators. A commit whose message contains `[apk]` also stores the signed APK as a Git blob, so it
can be fetched through the GitHub API.

## Project layout

```
src/config     cars, tracks, career, upgrades, cosmetics, difficulty (data only)
src/vehicle    car physics and upgraded specs
src/track      track geometry and racing line
src/race       race director, lap rules, AI, collisions, rewards (runs without graphics)
src/economy    coins, purchases, unlocks
src/save       versioned save data with backup and repair
src/render     three.js scenes: cars, tracks, scenery, effects, cameras, quality presets
src/audio      synthesised engine, tyre, effect and music audio
src/input      touch and keyboard input
src/ui         menus, garage, HUD, pause and results
src/app        app start-up, screen flow, race session, tutorial
android        Capacitor Android project
tests, e2e     unit tests, browser smoke test and screen layout check
scripts        emulator test, icon and licence-notice generators
```

## Architecture

- **Data and behaviour are separate.** Car stats, tracks, events, rewards and difficulty are plain
  data in `src/config`.
- **The simulation runs without graphics** at a fixed 120 Hz. The renderer interpolates between
  steps, so handling does not depend on frame rate, and tests can run whole races headlessly.
- **One owner for each state.** The race director owns countdown, laps, positions and finish; the
  economy owns coins, purchases and rewards; the save manager owns the save file.
- **Screens** are HTML over the 3D canvas, managed by one screen stack that also handles Back.

Screens: main menu, quick play (mode, track, laps, difficulty, car), career map, event details,
garage (cars, upgrades, paint, wheels, spoiler, decals), settings, how to play, credits and licences,
loading, race HUD, pause, results, and the tutorial overlay.

## Technology

| Item | Choice |
| --- | --- |
| Engine | three.js 0.188.0 (WebGL 2) inside an Android WebView through Capacitor 8.7.1 |
| Why not Unity or Godot | See [change request CR-001](docs/RELEASE-REPORT.md#cr-001-engine) |
| Render pipeline | Forward rendering, ACES filmic tone mapping; soft-edged shadow maps on Medium and High; bloom and clear-coat paint on High; instanced scenery; resolution drops automatically when frames are slow |
| Input | Pointer events for multi-touch, keyboard in browsers, Android Back through `@capacitor/app` |
| Physics | Own vehicle model, fixed 120 Hz step: speed-sensitive steering, friction-limited lateral grip, handbrake and power slides, surface grip, barrier response, two-circle car collisions |
| Language and tools | TypeScript 7.1, Vite 8.4, Vitest 5.1 |
| Android build | Gradle 8.14.3, Android Gradle Plugin 8.13.0, Java 21; min SDK 24, target and compile SDK 36; code shrinking off; landscape; screen kept on; system bars hidden; Android cloud backup off |
| Permissions | `VIBRATE`, plus AndroidX's own internal receiver permission. No `INTERNET` |
| Libraries in the app | three, @capacitor/core, /android, /app, /preferences, Barlow and Rajdhani fonts, AndroidX, Kotlin, Guava ListenableFuture, Apache Cordova runtime |
