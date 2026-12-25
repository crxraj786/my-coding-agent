# Visual & Animation Upgrade (PRD v1.1) — delivery folder

Presentation-only polish pass on LR Car Racing 3D 1.0.0. The game, engine, physics, controls, modes,
tracks, AI, save and economy are untouched, and `src/render/renderer.ts` is byte-identical to the
pre-upgrade commit.

| File | What it is |
| --- | --- |
| `CHANGELOG.md` | Every change made, screen by screen, and the three bugs that were found and fixed. |
| `TEST-EVIDENCE.md` | What was actually run, on what, and the results. |
| `KNOWN-ISSUES.md` | Remaining issues and deliberate decisions, for owner approval. |
| `REFERENCE-NOTES.md` | What was supplied as reference and what was taken from it. |
| `DELIVERED-BUILD.md` | The APK that was built, its checksum, and the Android emulator result for it. |
| `OWNER-DECISION-15-CAR-PRD.md` | **Needs your decision.** The separate 15-real-car PRD supplied 24 Dec 2026 was not implemented; options are laid out here. |
| `before/` | 20 screenshots of the game before the upgrade (844×390). |
| `after/` | The same 20 screens after the upgrade, same viewport and same script, plus the intro, the loading screen, the race-start banner and the reduced-motion variants. |

## Result

| Check | Result |
| --- | --- |
| `npm test` | 72 / 72 |
| `npm run e2e` (full game regression) | 53 / 53 |
| `e2e/presentation.mjs` (this upgrade) | 37 / 37 |
| `e2e/screens.mjs` (4 sizes × 18 screens) | No layout problems found |
| `npx tsc --noEmit` | clean |
| `npx vite build` | succeeds |
| Android emulator API 34 (CI, this APK) | 26 / 26 |
| Android emulator API 36 (CI, this APK) | 26 / 26 |

## What to do next

1. Read `OWNER-DECISION-15-CAR-PRD.md` and choose an option (A, B, or C with licensed assets).
2. Install the APK on a real Android phone and run through the list in `KNOWN-ISSUES.md` §3 before
   publishing — this pass was verified in a browser with a software renderer, not on hardware.
