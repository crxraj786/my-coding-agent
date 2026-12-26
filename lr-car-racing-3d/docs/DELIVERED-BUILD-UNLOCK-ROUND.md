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
| Job | API 34 | API 36 |
| --- | --- | --- |
| Game device test (26 checks) | 26 / 26 | 26 / 26 |
| Showroom device test (21 checks) | see note | 21 / 21 |

Note: the API 34 showroom job failed twice on this build, at different points, and never on app logic: the game's
own test on the same emulator passed both times. Each failure was a tap the WebView did not register. The harness
now repeats lost navigation taps (commit `3da080b`); the re-run result is recorded in `TEST-EVIDENCE.md`.

## Still not in this build — see docs/ROUND-UNLOCK-HANDLING-ROADS.md
Photoreal car models, driving the 15 showroom cars in races, and the mixed desert/city/nature map.
