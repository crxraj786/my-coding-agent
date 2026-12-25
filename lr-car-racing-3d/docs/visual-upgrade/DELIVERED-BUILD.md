# Delivered build — Visual & Animation Upgrade (PRD v1.1)

| | |
| --- | --- |
| Version | 1.0.0, versionCode 1 (unchanged, as instructed) |
| File | `apk/LR-Car-Racing-3D-1.0.0.apk` in this repository |
| Size | 4 637 103 bytes |
| SHA-256 | `d1a8cc2e64ba13a8dce2412abd4fecdbe0e1fb8d02786841b4b7e0dc29aa8c01` |
| Git blob | `ae94cc8c3dd5a413d6e5a721163680683a241ff9` |
| Package | `com.lrgames.carracing3d` |
| SDK | minSdk 24 (Android 7.0), targetSdk 36, compileSdk 36 |
| Permissions | `android.permission.VIBRATE` only |
| Signed | yes, with the Android debug key (same as the 1.0.0 release build) |
| Built by | GitHub Actions run 51693750581 from commit `4abbed7` |

Direct download:
`https://raw.githubusercontent.com/crxraj786/my-coding-agent/arena/1ffdac03-my-coding-agent/lr-car-racing-3d/apk/LR-Car-Racing-3D-1.0.0.apk`

## Verified on Android

Both emulator jobs in that CI run installed **this exact APK** and drove the game:

| Emulator | Result |
| --- | --- |
| Android API 34, Pixel 2, 4 cores, ANGLE/SwiftShader | **26 / 26 checks passed** |
| Android API 36, Pixel 2, 4 cores, ANGLE/SwiftShader | **26 / 26 checks passed** |

Including: the menu's 3D scene drawn in the canvas *and* on the screen, the race's 3D scene drawn,
the tutorial prompt on first Play, driving under touch control, Back pausing, resume, background and
return, quitting, settings surviving a restart, the save surviving an in-place upgrade, a second WebGL
context, the release build not debuggable and staying open, **no crashes or ANRs** (27 272 and 44 486
log lines examined) and **no errors logged by the game**.

This is the first build of this upgrade that passes the device matrix; the previous commit scored
25/26 on both because of the frozen-menu bug described in `CHANGELOG.md`.
