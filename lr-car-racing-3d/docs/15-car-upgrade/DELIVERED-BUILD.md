# Delivered build — LR Car Racing 3D, with the 15-car model showroom

Delivered **25 December 2026**, from commit `015eb5c2b9e28f66601558c7e7cce8c88980e282`, CI run
**51748818971**.

## Installable app

| | |
| --- | --- |
| File | `apk/LR-Car-Racing-3D-1.0.0.apk` |
| Download | `https://raw.githubusercontent.com/crxraj786/my-coding-agent/arena/1ffdac03-my-coding-agent/lr-car-racing-3d/apk/LR-Car-Racing-3D-1.0.0.apk` |
| Size | **4,649,391 bytes** (4.43 MB) |
| sha256 | `80022f44af8cb6f24411af86caa8f0311c99217b6571893ea02ab752208a012f` |
| Git blob | `eb0ac2f1940435adecc222c07fe21838e69bbf68` |

Verified after download from CI: the byte count and the sha256 above match exactly, the zip passes an
integrity check with 454 entries, and the JavaScript bundle inside contains the showroom — `car_revuelto`,
`car_defender_octa`, `car_thar_roxx`, `Model showroom`, `collection-item` and `carShowroom` were all found
in the shipped bundle.

## Package details, as read from the built APK

| | |
| --- | --- |
| Package | `com.lrgames.carracing3d` |
| App label | **LR Car Racing 3D** |
| versionCode / versionName | 1 / 1.0.0 |
| minSdk / targetSdk | 24 (Android 7.0) / 36 (Android 16) |
| Permissions | `android.permission.VIBRATE` only, plus the app's own `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` that AndroidX adds |
| Signature | Android debug key — a **test key**, not a release key |

The application id, the version and the permissions are **identical to the previously shipped build**. No new
permission was added by this work; in particular there is still **no INTERNET permission**, so the game
remains fully offline.

## What is in this build

* The complete game exactly as previously delivered — six playable cars, Career, Quick Race, Time Trial,
  Free Drive, garage, upgrades, paint, settings, tutorial, save data. **Unchanged.**
* The Visual & Animation Upgrade (PRD v1.1) — intro with Skip, branding, motion polish. **Unchanged.**
* **New: the 15-car model showroom.** Garage → "Model showroom". Fifteen named real cars, each with a shaded
  model and a matching cyan/ice-blue hologram built from the same geometry, slow continuous 360° turn on a
  circular blue/red platform, eight inspection angles, cross-fade when switching, the PRD's colour palettes,
  and a small LR accent only.

## Testing on Android, for this build

Run **51755527543**, commit `fc355c5` — **all five jobs green**:

| Job | Android 14 (API 34) | Android 16 (API 36) |
| --- | --- | --- |
| Test and build APK | success | |
| **The game's own device test** | **26 / 26 passed** | **26 / 26 passed** |
| **The 15-car showroom device test** | **21 / 21 passed** | **21 / 21 passed** |
| Frame rate, showroom | 8.1 fps | 6.5 fps |
| Errors logged by the page during the showroom run | **none** | **none** |

The showroom checks are driven by **real taps on the installed APK**: open the garage, open the showroom,
tap each of the fifteen cars, tap all eight angles, switch the hologram on and off, pause and resume the
turn, and come back — with the picture verified as actually drawn rather than black at every step.

**No claim is made about Android 10–16 support.** minSdk 24 means the app installs from Android 7.0; what
has actually been executed is the API 34 and API 36 emulators. See `ISSUE-REGISTER.md` §2.

## Before you publish this anywhere

The fifteen real cars are **trademarked** and **no manufacturer permission has been obtained**. This APK is a
private test build for owner review. Do not publish it to Google Play, the App Store or any other public
channel until those rights are cleared, or until the fifteen cars are replaced with original designs. The
full position is in `../ASSET-REGISTER.md` §13 and `ISSUE-REGISTER.md` §1.
