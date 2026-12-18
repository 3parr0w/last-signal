# Scaffold (T0.1)

Status: **done, locally verified**. Not yet verified on a phone — that is the human part
of the T0.1 acceptance criteria.

## Versions

| Package | Version | Why this one |
| --- | --- | --- |
| expo | ~58.1.3 | Current SDK; ships RN 0.88.2, which clears the ads library's RN >= 0.86 floor |
| react-native | 0.88.2 | Pinned by the SDK template |
| react | 19.3.0 | Pinned by the SDK template |
| typescript | ~6.0.3 | Pinned by the SDK template |
| expo-router | ~58.1.0 | File-based routing |
| react-native-reanimated | 4.7.1 + react-native-worklets 0.13.0 | T3.3 rotation animation; worklets plugin required in `babel.config.js` |
| react-native-svg | 15.16.0 | Tile geometry (T3.1) |
| expo-audio / expo-haptics | ~58.0.12 / ~58.0.8 | T0.3 spike |
| @react-native-async-storage/async-storage | 2.2.0 | T4.1 save |
| zustand | ^5.1.0 | T3.2 game store |
| babel-preset-expo | ~58.0.30 (dev) | `babel.config.js` resolves it from the project root; npm nested it under `expo/`, so it is an explicit devDependency |
| vitest | ^5.1.2 | Engine + tooling tests |
| eslint / eslint-config-expo / prettier | 9.39.x / 58.0.4 / 3.10.x | Lint + formatting |
| tsx / @types/node | ^4.23.16 / ^24.19.5 (dev) | TypeScript runner for the level CLI and Node type declarations |

All versions except the dev tools come from `node_modules/expo/bundledNativeModules.json`,
the SDK's own compatibility map — not from `latest`.

## What the scaffold does

- `app/_layout.tsx`, `app/index.tsx`, `app/levels.tsx`, `app/play/[id].tsx` — expo-router
  stack for the T0.1 shell, later populated by the Phase 3 home/map/gameplay screens
  ([ui.md](ui.md)).
- `src/theme/colors.ts`, `src/theme/spacing.ts` — the palette from the design plan
  (dark navy, cyan = powered, orange = obstacle).
- `src/theme/colors.test.ts` — one real test so `npm test` is green from day one.
- `babel.config.js` — `react-native-worklets/plugin`, required for Reanimated 4.
- `eslint.config.js` — enforces engine purity and determinism (see D-03).
- `tsconfig.json` — `strict` plus `noUncheckedIndexedAccess`.
- `vitest.config.mts` — collects `src/**/*.test.ts` and `tools/**/*.test.ts` only, and uses
  the worker-thread pool (`.mts` keeps Vite from treating the config as CommonJS).
- `app.json` — Android only, portrait, dark. New Architecture is mandatory in SDK 58
  (RN 0.82+), so there is no `newArchEnabled` flag; the SDK 58 config schema rejects it
  (expo-doctor flagged it, removed in T0.3 follow-up).

## T0.2 additions (ads + development build)

T0.2 installed `react-native-google-mobile-ads`, `expo-dev-client` and
`expo-build-properties`, and linked the project to EAS (`owner: gameslab`,
`extra.eas.projectId`). The ads spike needs the development build: AdMob is a native module
that Expo Go does not ship. The shell and audio spike still run in Expo Go; the ads debug
route is guarded with `TurboModuleRegistry.get` and lazy-loads its real screen, so Expo Go
shows an "Ads spike unavailable" note instead of crashing (D-19). Run Expo Go explicitly with
`npm run start:go`. Build properties: `minSdkVersion: 24`, `compileSdkVersion: 37`,
`targetSdkVersion: 36`. The compile SDK must be 37 because Expo SDK 58's own modules
require it (see D-16); target 36 satisfies Play's requirement from 31 Aug 2026.

See [EAS_BUILD.md](EAS_BUILD.md) for the commands and the device verification steps.

## Verify locally

```bash
npm run typecheck   # tsc --noEmit
npm test            # vitest run
npm run lint
npm start           # expo start --dev-client; open the QR in the EAS development build
npm run levels:build # regenerate the deterministic 100-level set + catalog
npm run levels:check # semantic/artifact check without writing
```

## Environment notes for the next agent

- `npm` and the Expo CLI write outside the repo. In a sandboxed shell, set
  `npm_config_cache` to a temp directory, otherwise npm fails with `EPERM` on
  `~/AppData/Local/npm-cache`.
- `npx expo install` fails in a sandboxed shell because it creates `~/.expo` for its REST
  response cache. Workaround used here: read the versions from
  `node_modules/expo/bundledNativeModules.json` and add them to `package.json`, then run
  `npm install`. Do the same any time `expo install` is blocked.
- `npx create-expo-app@latest` crashes on Node 24 (`Cannot read properties of undefined
  (reading 'match')`). The scaffold was built from the `expo-template-blank-typescript`
  npm tarball instead. Do not retry `create-expo-app` on this machine without upgrading
  the CLI first.
- Vitest's default `forks` pool also fails in a sandboxed shell (`EPERM` on `spawn`,
  because a piped child process cannot open a named pipe). `pool: 'threads'` in
  `vitest.config.mts` fixes it and costs nothing for pure TypeScript tests.
- `npx expo export --platform android` bundles and transforms the app, then fails at the
  last step (`.hbc` via Hermes) with `spawn EPERM` — the same sandbox child-process rule,
  not a project problem. The JavaScript bundle itself compiles.
- `react-dom` is pinned to 19.3.0 through `overrides` in `package.json` (see D-09).
- Expo CLI rewrote `tsconfig.json`'s `include` (dropped `.expo/types/**` and
  `expo-env.d.ts` since typed routes are off). That version is committed.
- In some shells on this machine the `node` on PATH is v14.21.3 while nvm has
  v24.22.3 installed. Under Node 14, `npm test` fails inside Vitest with
  `SyntaxError: Unexpected token '??='` and ESLint fails on `Object.hasOwn`. Prepend
  `C:\Users\Office 3\AppData\Roaming\nvm\v24.22.3` to PATH (or switch nvm to 24.22.3)
  before running npm/npx; Node 24+ remains the project requirement.

## Next step

T0.2/T0.3 device acceptance is still pending (HUMAN-GATE; see the checklist in
[EAS_BUILD.md](EAS_BUILD.md) and [audio-haptics.md](audio-haptics.md)). The engine
(Phase 1), the level schema + structural validator (T2.1a, see [levels.md](levels.md)),
the minimum-tap solver (T2.2, see [solver.md](solver.md)), the semantic level validator
(T2.1b, see [levels.md](levels.md)), and the deterministic generator, 100 level JSON
files, manifest, catalog and CLI (T2.3/T2.4, see [generation.md](generation.md)) are
implemented. The playable Phase 3 UI (home, level map, SVG board, rotation animation,
game store, completion flow) and versioned completion-progress persistence are in
[ui.md](ui.md). Next is the **human phone playtest T3.6** plus T0.2/T0.3 acceptance;
Phase 4 polish (hints/ads/settings), T7 chapters/curation and the device feel checks
remain pending — see DECISIONS.md D-21, D-23, D-25..D-29.
