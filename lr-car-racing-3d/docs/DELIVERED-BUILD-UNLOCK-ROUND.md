# Delivered build — unlock-everything round

| | |
| --- | --- |
| File | `apk/LR-Car-Racing-3D-1.0.0.apk` |
| Size | 4,649,391 bytes |
| sha256 | `5b99fede95ed4a19956d0cf26beeec1a1fea497b62a2c0c093f84a8f4fe2a86f` |
| Git blob | `1b466c0d74001a021bf01fcf4477621333ade504` |
| Built from | commit `870934e` (CI run 51921897640, `Hand over the installable APK` = success) |
| Download | https://raw.githubusercontent.com/crxraj786/my-coding-agent/arena/1ffdac03-my-coding-agent/lr-car-racing-3d/apk/LR-Car-Racing-3D-1.0.0.apk |

The commit after `870934e` (`3da080b`) changes only the device-test harness in `scripts/`, which is not part of
the APK, so this file is the build of the current application code.

## Package (read from the APK by CI)
`com.lrgames.carracing3d`, versionCode 1, versionName 1.0.0, minSdk 24, targetSdk 36, permission VIBRATE only.

## Device results on this build

Measured in CI on commit `3da080b` (the device-test harness fix; the application code is identical to `870934e`,
which this APK was built from). CI run 51923840892, the showroom re-run succeeded.

| Test | Android 14 (API 34) | Android 16 (API 36) |
| --- | --- | --- |
| Game's own device test | **26 / 26** | **26 / 26** |
| Showroom device test | **21 / 21** | **21 / 21** |
| Frame rate, menu (game test) | 4.3 fps | 3.1 fps |
| Frame rate, showroom | 5.7 fps | 7.5 fps |
| Memory on the menu | 88,611 kB PSS | 111,570 kB PSS |

Two honest notes:
* On API 34 the showroom job failed on two earlier runs of this build, each time at a different tap. The game's own
  test on the same emulator passed each time, so the cause is the test harness losing taps while the WebView is
  busy, not the game. The harness now repeats navigation taps that do not open their screen. On the run above the
  first Garage tap was lost and the retry opened it.
* The calibration taps that the harness sends at start-up do not reach the page on either emulator. The harness
  then uses the measured layout (`offset 0,0`), which is what the game's own test also measures.

## Still not in this build — see docs/ROUND-UNLOCK-HANDLING-ROADS.md
Photoreal car models, driving the 15 showroom cars in races, and the mixed desert/city/nature map.
