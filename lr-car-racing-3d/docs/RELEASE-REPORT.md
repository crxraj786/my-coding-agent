# Release report: LR Car Racing 3D 1.0.0 (build 1)

Built by [CI run 51385231286](https://github.com/crxraj786/my-coding-agent/actions/runs/51385231286)
from commit `f7f5309`. Signed APK: 4,624,815 bytes, SHA-256
`ed8cce392878306047251d4278f3bd426064d19aace0c9f55565329345d623f6`.

**State:** a playable, offline Android game with the P0 and P1 content of the PRD and most of P2.
It has **not been tried on a physical phone**, so performance, heat, touch feel and sound on real
hardware are unknown. It is ready for your own testing, not yet for a store release.

## Results at a glance

- Android 14 and Android 16 emulators: 26 of 26 checks passed on each.
- Unit tests: 72 of 72 passed.
- Browser test: 53 of 53 checks passed.
- No Critical or High bugs are known.

## CR-001: engine

The PRD asks for a change to platform to be recorded as a versioned change request.

| | |
| --- | --- |
| PRD | §13.1: evaluate Unity and Godot with a benchmark before committing; §19 phase 0: engine decision record |
| Decision | three.js 0.188.0 (WebGL 2), packaged for Android with Capacitor 8.7.1 |
| Why | The game could be written, unit-tested and play-tested in a headless browser inside the development environment, and built and run on Android emulators in GitHub Actions. The environment has no Unity licence or access to Unity's servers |
| Not done | No Unity or Godot prototype was built, so there is no engine comparison |
| Effect | Same features. The game runs in Android System WebView 111 or newer, so speed depends on the phone's WebView and GPU driver. Physics and rendering are custom code |
| Cost to reverse | Rules, data and tuning would be ported by hand; the art is generated in code and would need to be rebuilt |

## Milestones and scenes

§22 asks for a plan before coding and a build after each milestone, and §19.2 for exit gates. None
of that happened: the game was built in one pass and documented afterwards. The §19 phases stand as
follows.

| Phase | State |
| --- | --- |
| 0. Pre-production | Structure, asset register and risks done; no engine comparison or device benchmark |
| 1. Driving prototype | Built; no frame-rate notes from a real device |
| 2. Race loop | Done and tested |
| 3. Content foundation | Done and tested |
| 4. Progression | Done and tested |
| 5. Modes and polish | Done apart from the deferred items below |
| 6. QA and release | **Open:** physical devices, performance, release signing |

The 3D scenes are a showroom (menu and garage) and a race scene built from data for each of the four
tracks. Menus and the race display are HTML screens over them. Screens, architecture and engine
versions are listed in the [README](../README.md#architecture).

## Change log

| Commit | Change |
| --- | --- |
| `3bb8489` | First playable game and Android project |
| `6961d10` | Emulator test checks the 3D picture; headlights fixed on two low-nosed cars |
| `d49b76a` | Browser test fixes and more coverage |
| `da6e0c3` | Interface scales up on tablets; CI produces a signed release APK |
| `845c1c8` | Emulator tests on Android 14 and 16 |
| `2f57b5a` | Full licence texts in Credits; race also pauses on Android's pause event; safe areas handled natively (removes a start-up error) |
| `f7f5309` | Close camera no longer hides the car behind the speed panel; more browser-test checks for touch buttons and reset |

## Requirements

How each was checked: **U** unit tests, **B** browser test, **E** Android emulator, **I** code
review or screenshots only.

| Area (PRD) | Delivered | Checked |
| --- | --- | --- |
| Modes (§4) | Circuit race, time trial with medal times, free drive, 12-event career in four chapters | U, B |
| Race rules (§4.1, §4.2, §8.3, §9.4) | 3-2-1-GO with locked controls, ordered checkpoints, no shortcut or reverse laps, wrong-way warning, one race director | U, B |
| Cars and garage (§5) | Six fictional cars in six classes, turntable with drag and pinch, stats, lock reasons, saved selection | U, B; drag and pinch by a one-off script |
| Driving (§6) | Fixed 120 Hz physics, speed-sensitive steering, braking and reverse, drifting, nitro, seven surface types, barrier and car collisions, reset | U, B |
| Camera and input (§7) | Two chase cameras, multi-touch buttons, size and side options, keyboard, inputs released on pause or focus loss | B, E; camera switch by screenshots |
| Tracks (§8) | Four tracks with barriers, run-off surfaces and elevation | U (AI laps every track) |
| AI (§9) | Five rivals, three difficulties, overtaking, mistakes, stuck recovery. Mild catch-up: rivals' pace varies by up to 4% (Easy), 3% (Normal), 1.5% (Hard) with the gap to you | U |
| Screens (§10) | All screens in the PRD table; mode, track, laps and difficulty share one screen; two taps from menu to race | B, E |
| Progression (§11) | Coins, unlocks, five upgrades with diminishing returns, paint, wheels, spoilers, decals; rewards paid once | U, B |
| Effects and audio (§12) | Tyre smoke, dust, spray, sparks, skid marks, nitro flames, brake and reverse lights, wheel rotation, body roll and pitch, speed lines; synthesised engine, tyre, nitro, impact, shift and interface sounds; separate volume sliders | I (sound has not been heard by a tester) |
| Save (§14) | Versioned save with validation, backup and recovery; fully offline | U, B, E |
| Quality and comfort (§15) | Auto/Low/Medium/High, automatic resolution scaling, camera shake and speed effect switches, replayable tutorial | B, I |
| Error states (§16) | Damaged save, lost focus, not enough coins, lost graphics context. A failed track load offers retry (not tested) | B |

### Deferred or partly done (§19.2)

| Item | Reason | Impact | Revised target |
| --- | --- | --- | --- |
| Elimination mode (§4.4) | PRD: add only once AI ranking is proven | Mode missing | Next release |
| Time-trial ghost (§4.3) | PRD allows deferring it | Race the clock and medal times only | Next release |
| Achievements, replay camera (P2) | Optional | None for the MVP | Later |
| Tilt steering (§7.3) | Optional; needs calibration on real devices | Buttons only | After device testing |
| Cosmetic damage (§6.5), drift assist (§6.2) | Optional | Stability assist is the only driving aid beside steering assist | Later |
| Lower texture resolution on Low (§15.2) | Textures are small and generated in code | Low saves through resolution, shadows, particles, scenery and draw distance | After benchmarks |
| Low-memory handling (§16.1) | Not built beyond recovering a lost graphics context | Android may close the game on very small devices | Phase 6 |
| Other languages | PRD: English first | English only | When scoped |
| Unity/Godot benchmark (§19 phase 0) | See CR-001 | No engine comparison | Only if the engine is revisited |
| Device test matrix (§15.3, appendix A) | No physical device available | Real performance unknown | Before release |

## Test steps and results

| Test | How to repeat it | Result |
| --- | --- | --- |
| Type check | `npm run typecheck` | Clean |
| Unit tests: each car's speed and braking, race rules, AI laps on every track and difficulty, economy, saves, career balance, terrain | `npm test` | 72/72 passed (also in CI) |
| Browser test: menus, touch controls, pause, finish, rewards, saves, career, tutorial | `npm run e2e` | 53/53 passed (headless Chromium, software graphics) |
| Layout: every screen at 640x360, 915x412, 800x360 with a notch, 1280x800 | `npm run build:e2e && node e2e/screens.mjs` | No problems (run on `2f57b5a`; the later change only moves the 3D camera) |
| Android 14 emulator (WebView 113) | CI run 51385231286 | 26/26 passed |
| Android 16 emulator (WebView 133) | CI run 51385231286 | 26/26 passed |

The emulator run installs the app, turns on airplane mode and checks: no internet permission, offline
start, landscape, the 3D picture on menu and race, tutorial offer and skip, the accelerator by touch,
Back to pause, resume, pause when leaving the app, quit with confirmation, settings kept after a
restart, upgrade install from 1.0.0 to 1.0.1 keeping data (debug builds), exit with confirmation, the
signed release APK (installs, not debuggable, draws 3D), and no crashes or errors in the log.

## Acceptance criteria (§20)

| Area | Result | Note |
| --- | --- | --- |
| Startup | Met | Starts offline on both emulators |
| Controls | Met in tests | Not tried on a real touch screen |
| Vehicle | Met in tests | Driving feel needs a human judge |
| Race flow | Met | |
| Track | Met | Lap and checkpoint rules are unit-tested |
| AI | Met | Finishes full races on every track and difficulty |
| Garage | Met | |
| Economy | Met | |
| Save | Met | Survives restart and upgrade; damaged save restores the backup |
| Settings | Met | |
| Performance | **Not met** | Not measured on any physical device |
| Assets | **Partly** | The owner still has to confirm the logo rights |
| Release | Met so far | No known Critical or High bugs |

## Release checklist (§20.1)

| Item | State |
| --- | --- |
| Version and build number | 1.0.0, build 1 |
| Icon, launch screen, package ID, display name | Set; package ID `com.lrgames.carracing3d` (chosen for you; it cannot change after publishing), name "LR Car Racing 3D" |
| Clean and upgrade install | Both on emulators; the upgrade used debug builds |
| Offline launch and race | Done on emulators in airplane mode |
| Permissions | Vibration only; no internet |
| Crash logs and performance report | Emulator logs: no crashes. No real-device performance report |
| Privacy policy | No data is collected, so the PRD does not need one; Google Play does (below) |
| Third-party licences and notices | In the app and in the asset register |
| Backup of source and release files | Source pushed to GitHub. CI keeps the APK artifact for a limited time: keep your own copy |

## Known limitations

- Never run on a physical phone or tablet: frame rate, heat, battery, touch response, sound and
  vibration are unverified.
- Career balance was checked only with the AI driver, not by a person.
- Sound, vibration and the failed-load retry have no automated check.
- The game runs in the system WebView, so very old or unusual WebViews may not run it (see CR-001).
- The APK is signed with a throwaway test key (standard debug password).

## Open bugs

| Rank | Open items |
| --- | --- |
| Critical | None known |
| High | None known |
| Medium | On the emulator's other software GPU (`swiftshader_indirect`), the emulator itself shut down while a track loaded (two runs; the app logged no crash). Not seen with the ANGLE renderer. Real GPUs are untested, so check the first race on your phone |
| Low | CI warns that Gradle 8.14.3 is out of date |

## Benchmarks

No physical device was available, so there is **no real performance benchmark**.

| Scene (browser) | Draw calls | Triangles |
| --- | --- | --- |
| Neon Harbor race, six cars | 333 | 121,710 |
| Frost Pass race | 244 | 134,360 |
| Sunset Coast time trial | 86 | 108,016 |
| Mirage Dunes free drive | 82 | 89,922 |
| Garage | 34 | 7,102 |

| Emulator, graphics drawn by the CPU | Menu | Race | Start-up to menu | Memory in race (PSS) |
| --- | --- | --- | --- | --- |
| Android 14 | 6.6 fps | 6.0 fps | 12.6 s | 98 MB |
| Android 16 | 4.8 fps | 4.1 fps | 17.9 s | 125 MB |

The frame rates and start-up times come from software rendering on shared CI machines. They change
from run to run and say nothing about phone speed.
The emulator was detected as a low-end device, so **Auto** chose Low.

## Test it on your phone (PRD appendix A)

About 15 minutes. Note the phone model, Android version and what happens.

1. Turn on airplane mode, install the APK and open it.
2. Skip or play the tutorial, then start a quick race.
3. Drive for five minutes: accelerate, brake, reverse, drift, use nitro, hit a barrier, reset.
4. Finish a race; check the result and the coins.
5. Pause, resume, restart, quit to the menu. Press the Android back button on each screen.
6. Buy something in the garage, close the app from recents, reopen: coins, car and settings remain.
7. Repeat a race on Low and on High. Note stutter, heat, battery drain and any crash.
8. Check sound and vibration, and that nothing sits under the camera notch or gesture bar.

## Risks

| Risk | What to do |
| --- | --- |
| Speed on entry-level phones is unknown | Test a low-end phone first; lower Medium/High settings if needed |
| Older or unusual WebViews | The app asks for an update below 111; test at least one older phone |
| The test signing key lives only in the CI cache, which GitHub drops after about a week without use. A later build signed with a new key will not install over this one, and uninstalling erases progress | Create your own release key and keep a backup before giving the game to players |
| Logo rights and names not verified | Confirm the logo rights; search the title and car names for trademarks |

## Before publishing on Google Play

Not part of this release:

- An upload key of your own, and an Android App Bundle (`./gradlew bundleRelease`) instead of an APK.
- A privacy policy on a public web page, linked in Play Console and inside the app. Google requires
  it even when nothing is collected
  ([User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311)).
  Draft text: *"LR Car Racing 3D does not collect or share personal data. It has no internet
  permission. Progress and settings are stored only on your device and are removed when you uninstall
  the app. Contact: [name and email]."*
- The Data safety form, content rating and store screenshots. New personal developer accounts must
  also run a closed test before production access.
