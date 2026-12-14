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

All versions except the dev tools come from `node_modules/expo/bundledNativeModules.json`,
the SDK's own compatibility map — not from `latest`.

## What the scaffold does

- `app/_layout.tsx` + `app/index.tsx` — expo-router stack with a dark placeholder screen.
- `src/theme/colors.ts`, `src/theme/spacing.ts` — the palette from the design plan
  (dark navy, cyan = powered, orange = obstacle).
- `src/theme/colors.test.ts` — one real test so `npm test` is green from day one.
- `babel.config.js` — `react-native-worklets/plugin`, required for Reanimated 4.
- `eslint.config.js` — enforces engine purity and determinism (see D-03).
- `tsconfig.json` — `strict` plus `noUncheckedIndexedAccess`.
- `vitest.config.mts` — collects `src/**/*.test.ts` and `tools/**/*.test.ts` only, and uses
  the worker-thread pool (`.mts` keeps Vite from treating the config as CommonJS).
- `app.json` — Android only, portrait, dark, new architecture on.

## Not installed on purpose

`react-native-google-mobile-ads` is **not** a dependency yet. It ships native code, so
installing it ends the Expo Go workflow for good. It belongs to T0.2, together with:

```bash
npx expo install react-native-google-mobile-ads expo-dev-client expo-build-properties
```

and this in `app.json` (numbers verified against the library's own prerequisites page):

```json
["expo-build-properties", {
  "android": { "minSdkVersion": 24, "targetSdkVersion": 36, "compileSdkVersion": 36 }
}]
```

`minSdkVersion` 24 is the ads library's Android floor. `targetSdkVersion` 36 is what
Google Play requires for new apps and updates from 31 August 2026.

## Verify locally

```bash
npm run typecheck   # tsc --noEmit
npm test            # vitest run
npm run lint
npm start           # then scan the QR with Expo Go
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

## Next step

T0.2 (ads + native build spike). Read
[review-task-breakdown.fa.md](review-task-breakdown.fa.md) §P0-3 and §P0-1 first — P0-1
(the source/target connection rules) has to be settled before T1.1, and P0-2 before
Chapter 4.
