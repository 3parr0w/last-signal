# DECISIONS

One entry per decision that had a real trade-off. An implementing agent that has to
guess something records the guess here instead of leaving it implicit. Newest at the
bottom.

## D-01 — Expo SDK 58, pinned

SDK 58.1.3 ships React Native 0.88.2 and React 19.3.0. That matters because
`react-native-google-mobile-ads` v17 requires RN >= 0.86 (verified against the package's
`peerDependencies`); anything older cannot install the ads module at all.

**Consequence:** do not bump React Native independently of the Expo SDK. Upgrade SDK and
RN together, then re-run `npx expo install --check`.

## D-02 — Android only, portrait only

`app.json` has no `ios` block and declares `platforms: ["android"]`, `orientation:
"portrait"`. No iOS-specific code is written.

**Consequence:** `npm run ios` does not exist. `react-native-svg` and friends are chosen
with Android in mind.

## D-03 — Engine purity is enforced by lint, not by discipline

`eslint.config.js` adds `no-restricted-imports` for `src/engine/**` and `tools/**`:
React, React Native, any `expo-*`/`@expo/*` package, `react-native-*`, and the Zustand
stores are errors there. It also blocks `Math.random()` and `Date.now()` inside the
engine via `no-restricted-properties`.

**Consequence:** randomness is injected as a seeded RNG and time is passed in as an
argument. This is what makes the solver reproducible and its unit tests stable.

## D-04 — Vitest for `src/engine` + `tools` (no Jest)

The engine and tooling are plain TypeScript; Vitest runs them in a Node environment with
no React Native transform, so the suite stays fast. `npm test` is `vitest run`.

**Consequence:** a second runner (Jest + `jest-expo`) would be needed only if UI-level
tests are ever added. Do not mix them inside the same test folder.

## D-05 — Tests live next to the code as `*.test.ts`

`src/theme/colors.test.ts` sets the pattern. `vitest.config.mts` only collects
`src/**/*.test.ts` and `tools/**/*.test.ts`, so no stray test runner config is needed.

## D-06 — No path aliases yet (superseded by D-22)

Imports were relative (`../src/theme/colors`). Metro resolves tsconfig `paths` only with
extra configuration; adding aliases at scaffold time would have cost a debugging detour.

**Status:** superseded by D-22 (2026-12-16). Imports now use the `@/` alias; see D-22.

## D-07 — Ads module deliberately not installed in T0.1

`react-native-google-mobile-ads` contains native code, so installing it ends the Expo Go
workflow permanently. It belongs to T0.2 together with `expo-dev-client`,
`expo-build-properties` (`minSdkVersion: 24`, `targetSdkVersion: 36`) and the New
Architecture flag.

**Consequence:** from T0.2 onward every device test uses a development build. Re-read the
review document before starting T0.2.

## D-08 — `noUncheckedIndexedAccess` is on

Grid code (`cells[y][x]`) is the one place where TypeScript's default indexing is unsafe.
Turned on now, while there are ten lines of code, rather than after the engine exists.

## D-09 — `react-dom` pinned to 19.3.0 via npm overrides

`expo-router` and `expo` pull `react-dom@19.3.1`, whose peer range is `react@^19.3.1`,
while the SDK template pins `react@19.3.0`. Every `npm install` that re-resolves the tree
aborts with `ERESOLVE`. `react-dom` is only used for the web target, which this Android-only
project does not build, so an `overrides` entry sets it back to 19.3.0 to match React.

**Consequence:** keep the override until Expo publishes an SDK that pins both at the same
patch. Do not "fix" it by bumping React alone — that breaks the SDK's pinned version pair.

## D-10 — `babel-preset-expo` is an explicit devDependency

`babel.config.js` (needed for the Reanimated / worklets plugin) names `babel-preset-expo`,
but npm installs that package nested under `expo/node_modules`, where Babel cannot resolve
it from the project root; Metro then fails with `Cannot find module 'babel-preset-expo'`.
Declaring it at the root fixes the lookup.

## D-11 — Board cells are a flat, row-major array

`Board = { width, height, cells: Tile[] }` with `index = y * width + x`, and `CellId` is
that number. The plan's T1.3 signature said `powered: Set<string>`; this uses
`Set<CellId>` (numbers) instead, which is what the engine and solver actually index by.

**Consequence:** signal results (`powered`, edges) are numeric ids, converted to
coordinates with `cellCoords(board, id)`. `T3.1` rendering does that conversion at the
UI boundary. Any code that wants `"x,y"` strings is a bug, not the API.

## D-12 — Source and target: one open side, encoded by rotation (provisional Q-04)

`source` and `target` each have exactly one open side. That side is their base
connection (`N`) rotated by `rotation`: 0 = N, 1 = E, 2 = S, 3 = W. Both are
non-rotatable in gameplay — their `rotation` is level data (`direction`), not a move.
`empty` and `obstacle` have no open sides. A level's winning condition is
`allTargetsPowered` everywhere (engine, solver, UI); a target counts only if energy
actually enters through its open side.

**Status:** provisional. Q-04 asked for this rule to be confirmed; it was needed to
start T1.1. If the answer changes, only `BASE_CONNECTIONS` in `tiles.ts` and the level
schema need to move.

## D-13 — Taps, undo and reset semantics

- One tap on a tile that actually rotates = one move. Taps on locked or
  non-rotatable tiles (`cross`, `source`, `target`, `empty`, `obstacle`) and taps
  outside the board are ignored: the same `GameState` instance is returned and no
  move is counted.
- `undo` restores the previous board and decrements the move counter; it is a no-op
  with an empty history.
- `reset` returns to the initial board **and** sets moves to 0 and clears the undo
  history. Reset is irreversible — `undo` after `reset` does nothing.
- Invariant: `history.length === moves` after every operation.

## D-14 — Star thresholds are computed in one place

`calculateStars(moves, recommended, optimal)` checks the optimal bound first, then the
recommended bound, then falls back to 1 star. The level validator (T2.1) must reject
levels where `recommendedMoves < optimalMoves`; the function still behaves sanely if
bad data slips through.

## D-15 — Ads spike uses Google's official test ids, and the Expo project is `gameslab`

`react-native-google-mobile-ads` is installed from T0.2 on, together with
`expo-dev-client` and `expo-build-properties`. The config plugin gets Google's **test**
App ID (`ca-app-pub-3940256099942544~3347511713`); the debug screen uses
`TestIds.REWARDED` / `TestIds.INTERSTITIAL`. The link to the debug route is only rendered
when `__DEV__` is true. `app/ads-debug.tsx` is scaffolding: T5.1 replaces it, and T5.3
must put consent before `mobileAds().initialize()`.

The EAS project created by the account owner is named `gameslab`, so `expo.slug` (and
`owner`) in `app.json` are `gameslab`. Keep the slug aligned with the EAS project;
the user-facing name and Android package stay `The Last Signal` / `com.thelastsignal.game`.

## D-16 — Android build properties and EAS profiles

`expo-build-properties` pins the Android baseline: `minSdkVersion: 24`,
`compileSdkVersion: 37`, `targetSdkVersion: 36`. `minSdkVersion` 24 is the ads library's
floor; `targetSdkVersion` 36 is the Play requirement for new apps and updates since
31 Aug 2026. **`compileSdkVersion` must stay 37**: Expo SDK 58's own modules
(`expo.modules.asset`, filesystem, font, audio, haptics, linking, router, statusbar)
declare AAR metadata requiring compileSdk 37, and pinning 36 fails
`:app:checkDebugAarMetadata` (seen in the first EAS build). `eas.json`: `development` =
`developmentClient`, internal distribution, APK; `production` = AAB, `autoIncrement`;
versions are remote-managed (`appVersionSource: "remote"`).

`expo-asset` is a required peer dependency of `expo-audio` and must be a direct
dependency (expo-doctor flags it otherwise). `android.edgeToEdgeEnabled` is not a valid
field in the SDK 58 app config schema and is removed; edge-to-edge is the platform
default.

`buildArchs` is limited to `arm64-v8a` and `armeabi-v7a`. The default four-ABI set
doubles the dev APK with `x86`/`x86_64` binaries that only matter for emulators, and
this machine has no Android Studio/emulator. The first dev APK (280 MB) had
~70 MB `x86` + ~68 MB `x86_64` native libraries. Production AABs benefit the same way
(Play still splits per device).

## D-17 — T0.3 audio/haptics approach: one preloaded player + Light impact

`app/audio-debug.tsx` preloads `assets/sounds/tap.wav` with a single `useAudioPlayer`
instance for the lifetime of the screen. Each press does `seekTo(0)` + `play()` and
`Haptics.impactAsync(ImpactFeedbackStyle.Light)`. `AppState` pauses the player when the
app leaves the foreground. The 60 ms wav was generated locally (simple decaying click),
so there is no third-party asset licence to track.

**Pending (HUMAN-GATE):** the perceived-latency note the task asks for can only be
written after testing the development build on a real (preferably low-end) phone; fill
in the results table in [docs/audio-haptics.md](docs/audio-haptics.md).

## D-18 — SDK 58 config: drop `newArchEnabled`, add the iOS AdMob test id

`app.json` no longer sets `newArchEnabled`. The New Architecture has been mandatory since
SDK 55 (RN 0.82+) and the SDK 58 config schema rejects the field as an additional
property; `npx expo-doctor` failed its schema check because of it. The
`react-native-google-mobile-ads` config plugin warns whenever `iosAppId` is missing, even
for an Android-only project, so the plugin now gets Google's official iOS **test** App ID
(`ca-app-pub-3940256099942544~1458002511`). iOS remains out of scope; no iOS build is
configured. Both apps ids are test ids and must be replaced with production values in
T5.1/T8.2.

## D-19 — Expo Go guard for the ads debug route

Expo Go does not ship `RNGoogleMobileAdsModule`, and
`react-native-google-mobile-ads` calls `TurboModuleRegistry.getEnforcing` at module load.
Because expo-router validates (loads) every route in development, statically importing the
library from `app/ads-debug.tsx` crashed the whole app in Expo Go with a missing-default-export
warning plus the TurboModule invariant. `app/ads-debug.tsx` now checks
`TurboModuleRegistry.get('RNGoogleMobileAdsModule') != null` and only then lazy-loads
`src/features/ads/AdsDebugScreen.tsx` (which keeps the static library import). Outside the
development build the route renders an "Ads spike unavailable" note. Ads testing still
requires the EAS development build (D-15). `npm start` stays `expo start --dev-client`;
`npm run start:go` is the explicit Expo Go entry point for the shell and audio spike.

## D-20 — Level JSON format and structural validator (T2.1a)

A level is a JSON object with these fields:

- `id` — stable integer, 1..100.
- `width`, `height` — integers, 2..12 independently (boards may be rectangular).
- `source` — `{ x, y, direction }`, exactly one per level.
- `targets` — non-empty array of `{ x, y, direction }`.
- `tiles` — sparse list of `{ x, y, type, rotation, locked }`. `type` is one of
  `straight`, `corner`, `tee`, `cross`, `empty`, `obstacle`; `source`/`target` are
  declared only through the fields above. Omitted `rotation` defaults to 0 and omitted
  `locked` to `false`; every cell not listed is `empty`.
- `optimalMoves`, `recommendedMoves` — positive integers with
  `recommendedMoves >= optimalMoves` (D-14).

`direction` (N/E/S/W) is the terminal's single open side (D-12). `validateLevel` in
`src/levels/levelSchema.ts` is a hand-written validator with no zod dependency. It never
throws on malformed data and returns either `{ ok: true, level }` (normalized, defaults
filled) or `{ ok: false, issues }`, where each issue is `{ path, message }` (for example
`targets[0].direction`). Structural checks cover field types and ranges, exactly one
source, at least one target, unique positions across source/targets/tiles, valid
rotation, both directions pointing into the board, and every target having at least one
neighbor that could connect to its open side (an unlocked rotatable neighbor may be
turned; locked and fixed tiles must already face it). `levelToBoard(level)` converts a
validated level to the engine `Board`, filling unlisted cells with `empty` and loading
source/target tiles as `locked: true` with rotation from `direction` through
`directionToRotation`.

**Consequence:** `src/levels/index.ts` is the public surface; generated level JSON and
the id-ordered catalog are wired in T2.3/T2.4. The app validates level data on load and
shows "level unavailable" for an `ok: false` result instead of crashing (review P1-19).

## D-21 — T2.1 split: structural validation now, semantic validation after the solver

The task plan's T2.1 required checking solvability and solver-consistent move counts
while the solver itself is T2.2 (review P0-4). T2.1a — schema, structural validation,
the level id rule and board conversion — is complete and depends only on the engine.
T2.1b (semantic validation) is deferred until the solver exists and will reuse the
normalized output of `validateLevel`.

**Consequence:** `validateLevel` must stay free of solver imports so the app can run it
at load. Solvability, "the initial state is unsolved", and "`optimalMoves` equals the
solver optimum" are checked in T2.1b, not here.

## D-22 — Path aliases: `@/*` → `src/*`, `@assets/*` → `assets/*`

Imports address project code through tsconfig `compilerOptions.paths` instead of relative
paths: `@/engine/board`, `@/levels/levelSchema`, `@/theme/colors`,
`@assets/sounds/tap.wav` for asset `require`s, and (since D-24) `@tools/solver` for tool
modules. Expo SDK 58's Metro resolver reads
`tsconfig.json` paths natively (`experiments.tsconfigPaths` defaults to true), so the app
needs no `metro.config.js` or Babel plugin. Vitest does not read tsconfig paths, so
`vitest.config.mts` repeats the same mapping in `resolve.alias`; keep the two in sync.
The engine purity lint patterns now also block `@/store` and `@/store/*`. D-24 extends
the same mechanism with `@tools/*`.

**Consequence:** every import under `app/`, `src/` and `tools/` uses an alias — no
relative imports. The `@/` prefix means `src/`. Adding a new top-level code directory
means adding a path entry in both `tsconfig.json` and `vitest.config.mts`. Supersedes
D-06.

## D-23 — T2.2 solver: budgeted IDA* with a relaxed-path lower bound

T2.2 needs the true minimum number of clockwise taps (and one tap sequence achieving it),
not just a feasible solve. A state in `tools/solver.ts` is the vector of canonical tap
counts per rotatable tile (`0..states-1`; one extra full turn never helps). Iterative
deepening A* explores those states one clockwise tap at a time. Its admissible heuristic
is a Dijkstra path relaxation from the currently powered region to each unpowered target:
it charges the taps required to open the incoming/outgoing ports along the path and the
start tile's departing port, but ignores disconnection of the currently powered region
and target sharing. The lower bound is the maximum over unpowered targets. States are
deduplicated per iteration (`seen`), heuristic values are cached, and a heuristic of 0
means the actual engine ports power every target.

The public API is `solveBoard(board, options?)`, `solveLevel(level, options?)` and
`clockwiseTaps(fromState, toState, stateCount)`. `SolveResult.status` is one of `optimal`,
`unsolvable` or `inconclusive`; only an exhausted exact search may say `unsolvable` or
`optimal`. `inconclusive` is returned when either work cap fires: `maxNodes` (deterministic
count of heuristic evaluations, default `DEFAULT_MAX_NODES = 6000`) or an optional
`timeLimitMs` checked against a caller-injected `now` clock (D-03). `solveLevel` ignores
the level's declared move counts and computes the real optimum; `taps.length` equals
`optimalMoves` and taps are repeated `{ x, y }` coordinates.

**Consequence:** typical boards solve in a few dozen to a few thousand evaluations; dense
adversarial boards may return `inconclusive` by design instead of blocking. T2.1b must
not equate `inconclusive` with unsolvable, and the generator can raise `maxNodes` for
hard candidates. `clockwiseTaps` owns the P1-4 modulo fix
(`(((to - from) % count) + count) % count`). `tools/solver.test.ts` adds 14 tests,
including an independent brute-force oracle over 300 deterministic random 3x3 boards.

## D-24 — `@tools/*` path alias for tool modules and tests

T2.2 needs to import `tools/solver.ts` from its sibling test without a relative import.
D-22 only defines `@/*` (src) and `@assets/*`. `tsconfig.json` now maps `@tools/*` to
`./tools/*`; `vitest.config.mts` mirrors it. This extends D-22 rather than changing how
app/src imports work; the app does not import tool modules.

**Consequence:** tools tests use `@tools/solver`; adding another tools module is imported
the same way. TypeScript, Vitest and Metro all read the same tsconfig path mapping.

## D-25 — T2.1b semantic validator: three-way tooling-layer composition

`validateLevel` remains the solver-free structural entry point in `src/levels/levelSchema.ts`
(D-21); it stays on the app-facing level surface. T2.1b adds
`validateLevelSemantics(input, options?)` in `tools/levelValidator.ts`. It accepts an
untrusted JSON value, runs `validateLevel` first, and only for a normalized valid level
checks the initial signal, solves the level, and compares the declared move counts with
the real optimum. The semantic validator is deliberately not re-exported from
`src/levels/index.ts`, so importing app level code cannot pull in the solver.

The result is a three-way discriminated union:

- `valid` carries the normalized level, the proven `optimalMoves`, the replayable
  minimum-tap `taps` solution, and solver `nodes`;
- `invalid` carries `LevelIssue` objects (same `{ path, message }` shape as structural
  validation) for structural failures, an already-solved initial state (path `''`), an
  unsolvable board (path `''`), an `optimalMoves` mismatch, or a `recommendedMoves` below
  the true optimum;
- `unverified` carries the solver's `stopReason` and `nodes`, with no issues and no
  solution. It is returned when the solver hits `node-limit` or `time-limit`; it is never
  treated as `invalid` or `unsolvable`.

Checks are ordered: structure, then initial state (`computeSignal` must not already power
every target), then the exact solver. `recommendedMoves` must be at least the computed
optimum even when the declared `optimalMoves` is itself wrong, so a too-low pair can
report both field paths. `SolveOptions` are forwarded unchanged; the default remains the
solver's deterministic 6,000-evaluation cap, and a caller can raise `maxNodes` (or pass
`timeLimitMs` with an injected `now`) for a harder candidate. Invalid solver option values
throw the solver's existing `RangeError`/`TypeError` when the solver runs.

**Consequence:** T2.3/T2.4 generator and catalog/check tooling can call this complete
validator; app runtime loading can keep calling the structural validator. 12 new Vitest
cases cover valid one/two/multi-target levels, replayable taps, structural pass-through,
initial-solved and unsolvable rejection, both move-count mismatches, both node/time caps,
and invalid options (suite total 163).

## D-26 — T2.3 deterministic banded generator: solved tree, scramble, solver range filter

`tools/levelGenerator.ts` generates ids 1..100 from ten difficulty bands (ten ids each,
3×3 through 7×7, optimum ranges 1–2 through 10–13, one to three targets). Each attempt
uses a seeded LCG (`tools/random.ts`; no `Math.random()`/`Date.now()`) to build a
simple solved tree from a random source path, plus branch paths for later bands. Tile
types follow the tree: degree-2 opposite directions are `straight`, adjacent directions
are `corner`, degree-3 is `tee`, and terminals have one open side. The solved
orientation is converted to per-tile clockwise tap capacity (`states - 1`, so straight
1, corner/tee 3); costs summing to a target inside the band are allocated across path
tiles, and initial rotations are chosen backwards from the solved orientation.

Unused cells optionally get fixed `obstacle`/`cross` or random rotatable distractors
(increasing lock probability in later bands). Because a distractor can create a
shortcut, the generator sends each candidate through the exact T2.2 solver with a
default deterministic cap of 20,000 evaluations. Only an `optimal` result inside the
band's range is accepted; `unsolvable`, `inconclusive`, or an out-of-range shortcut
retries with a derived seed (default cap 300 attempts). The final
`recommendedMoves = ceil(optimalMoves * 135 / 100)` follows review P1-6, and the actual
band range is saved on `GeneratedLevel` and enforced later by `levels:check`
(review P1-14).

**Consequence:** the committed set has 100 distinct boards, optimum 1..13, target
counts 1/2/3, sizes 3×3..7×7 and locked distractors in later bands; the seed build
used 153 candidates and 167,301 solver evaluations. Generation is deterministic:
rebuilding and comparing aggregate SHA-256 of all JSON/manifest/catalog files gave
identical output. These bands are generator ranges, not T7 chapter metadata; GDD
chapters/curation remain separate. Changing generator logic requires `levels:build`
and `levels:check`; tests cover RNG, bands, determinism and replayable solutions.

## D-27 — T2.4 generated JSON + manifest + catalog; tooling CLI

The generated content lives as `assets/levels/level-001.json` .. `level-100.json` plus
`assets/levels/manifest.json` (`schemaVersion: 1`, `count: 100`, ordered entries with
id/file/width/height/optimalMoves/recommendedMoves). `src/levels/catalog.generated.ts`
is generated with static JSON imports and exports `RAW_LEVELS`; it never imports the
generator/solver. `src/levels/catalog.ts` wraps it in the app-facing
`LEVEL_CATALOG: readonly { id, result }[]`, `LEVEL_COUNT` and `getLevel(id)`. The
catalog runs the solver-free structural `validateLevel` when the module is evaluated;
an invalid entry remains in its slot as `{ ok: false, issues }` (and a position whose
JSON id differs is rejected too), so a loader can show "level unavailable" instead of
crashing (review P1-19). The structural catalog is re-exported from
`src/levels/index.ts`; no tooling code enters the app path.

`levels:build` (`npm run levels:build`) deterministically regenerates all 100 files,
the manifest and the catalog, formats them with the project's Prettier settings and
removes stale `level-*.json`; it uses the generator defaults (20,000 solver
evaluations, 300 attempts). `levels:check` (`npm run levels:check`) is read-only and
re-parses the manifest/files, runs `validateLevelSemantics` with the 20,000 cap on
every level, checks manifest metadata, the generator band size/target/optimum range,
the `1.35` recommendation formula, unexpected level files, and exact stale-catalog
source. Solver `unverified` is reported as an error rather than accepted. Exit codes
are 0 success, 1 failure, 2 bad command.

The CLI is TypeScript under `tools/` and runs through the explicit devDependencies
`tsx ^4.23.16` and `@types/node ^24.19.5`; the CLI file carries an explicit Node type
reference. `tools/levelGenerator.ts` and `levelArtifacts.ts` stay pure/seed-driven,
while `levelsCli.ts` is the only non-test tool file doing fs I/O. 20 new Vitest cases (suite total
183) cover the RNG, generator bands/determinism/replay, artifact contracts, isolated
build/check corruption cases and the 100-entry runtime catalog; the full check also
runs in the suite. `npm test`, typecheck, lint, `levels:check` and Android export all
pass.

**Consequence:** generated data is committed and must not be hand-edited; run
`levels:build` after generator changes and `levels:check` before handoff. The 100
levels are a validated generated content set, not final T7 chapter-authored/curated
content; the optional T2.5 editor and gameplay UI remain out of scope.

## D-28 — Phase 3 UI: SVG board, retargetable rotation, Zustand session store

The T0 placeholder is replaced by a native-stack flow: `/` home/title, `/levels` ordered
level map, `/play/[id]` gameplay with a completion overlay. Thin files in `app/` render
screens from `src/features/`; debug routes remain reachable from home only in `__DEV__`.
All 100 generated levels are selectable in this build (no sequential chapter lock yet);
Continue opens the first unfinished id. Chapter gating/names stay T7.

**Board (T3.1).** Each tile is an SVG component inside a UIKit/Android flex-wrap board;
no Skia dependency was added because SVG is already installed, sufficient for at most
7×7 tiles in this set, and avoids extra native surface. Art follows the engine base
connections plus source/receiver/obstacle/lock marks. powered state uses fill/brightness,
trace width, opacity and a glow layer in addition to colour (not hue alone). Active
traces come only from `computeSignal` edges via `activePortMasks`; unmatched stubs stay
dim. Tiles expose row/column/type/powered/locked accessibility labels. Board width is
derived from `useWindowDimensions` and safe insets:
`min(width - 24, usableHeight * 0.55, 430)`; cells share one integer size, controls are
at least 48dp, and a ScrollView prevents clipping on short displays/large text.

**State and animation (T3.2/T3.3).** `src/store/game-store.ts` is a pure Zustand wrapper
around the engine state machine. It holds level/game/status/stars/elapsedSeconds and
unwrapped clockwise `turns` per cell plus `turnHistory`. `tapTile` increments moves and
turns once for a real rotation, checks `allTargetsPowered`, and sets `stars` through
`calculateStars`; `undo` restores the engine board and previous unwrapped turns; reset
and start clear turns/history/timer. The timer is a store `tick()` driven by a small
clock component and pauses when the app is not active. A target angle is
`initialRotation * 90 + turns[cell] * 90`, so 270°→0 moves 270°→360° and straight
tiles keep turning; a tap retargets `withTiming` from the current value instead of
queueing `+= 90°`. Rotation runs on the Reanimated UI thread (140 ms, ease-out cubic),
with reduced motion setting the target immediately. Press feedback is a 110 ms scale to
0.97; success overlay is a 220 ms opacity/translate/scale reveal after the save. The
existing tap sound and Light haptic fire once per real move and a Success haptic once
on win; visuals always carry the state independently.

**Consequence:** engine/solver purity is untouched; only UI stores import Zustand, and
native modules live in screen/hook/service layers. UI tests add store/visual coverage;
197 tests in 19 files, typecheck, lint and Android export pass. Touch feel, visual
layout, audio/haptic latency and fun are not verified from code — T3.6 phone playtest is
still HUMAN-GATE pending.

## D-29 — Versioned completion progress saved before the success overlay

`src/store/progress.ts` is a pure versioned model:
`{ version: 1, levels: Record<id, { stars, bestMoves, bestTimeSeconds }>, totalTimeSeconds }`.
`parseProgress` falls back to empty on missing/corrupt/unknown-version JSON and
sanitizes individual invalid entries. `mergeLevelCompletion` keeps the best stars,
fewest moves and shortest time per level, and adds each completed run's elapsed seconds
to total time. `firstUnfinishedLevel`, `getLevelProgress` and `summarizeProgress` serve
the Continue/level-map UI. The storage service uses AsyncStorage under
`last-signal/progress/v1`; `progress-store.ts` hydrates once from the root layout and
falls back to fresh progress with a visible notice if loading fails.

The winning tap triggers `recordCompletion` before revealing the completion overlay
(review P1-20). On a storage error the merged result remains visible for the session,
the return value is `false`, and the overlay shows an orange "could not be saved"
notice. On next successful save the in-memory data is persisted as a whole. Only
completed-run time is accumulated; an abandoned in-progress attempt is not persisted
and no v2 migration exists yet. No native rebuild was needed for these UI changes —
AsyncStorage/Reanimated/SVG/audio/haptics were already in the T0.2 development build;
JS reload is enough.

**Consequence:** Continue implements first-unfinished behavior and level-map stars/
counts update reactively after persistence. All levels stay open for testing (D-28);
chapter locks, hints, ads/settings and tutorial remain later. 7 progress tests cover the
pure model, hydration/save failure and merge rules.

## Open decisions (blockers, answer before Phase 1)

| ID | Question | Why it blocks |
| --- | --- | --- |
| Q-01 | Are "limited-move" levels a hard fail state or only a star threshold? | The engine has no `failed` state and no task adds one. Chapters 4 and 5 promise them. |
| Q-02 | Is "multi-stage puzzles" (Chapter 5) in scope? | Nothing in the level schema or engine models stages. |
| Q-03 | Do we keep the "multiple routes" promise for Chapter 2? | A generated network is forced; multiple routes need extra filled cells and a generator change. |
| Q-04 | Source and target connection semantics | **Provisional answer in D-12** — single open side, encoded by rotation. Confirm or override. |
| Q-05 | Generated-only content, or generated + hand-made signature levels? | A hand-made path needs a level editor, which currently has no task. |
| Q-06 | Is "Remove Ads" (one-time purchase) in scope? | The design plan mentions it, the task plan has no task for it. |
