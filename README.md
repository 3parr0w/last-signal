# THE LAST SIGNAL

Minimalist logic puzzle for Android: rotate circuit tiles until the energy source
reaches every target. Expo (React Native) + TypeScript.

- **Platform:** Android only (iOS deferred)
- **Stack:** Expo SDK 58, TypeScript strict, expo-router, Zustand, Reanimated, expo-audio
- **Status:** Phase 0 + Phase 1, T2.1a, T2.2 and T2.1b — scaffold, EAS dev build, ads/audio debug screens, the pure-TypeScript engine (`src/engine`), the level JSON schema + structural validator (`src/levels`), the budgeted exact minimum-tap solver (`tools/solver.ts`), and the three-way semantic level validator (`tools/levelValidator.ts`, `valid | invalid | unverified`). No gameplay UI, generator or level JSON yet; device acceptance for T0.2/T0.3 is pending.

## Requirements

- Node 24+
- An Android phone with **Expo Go** (shell and audio spike) or the **EAS development build**
  (required for the ads spike, because `react-native-google-mobile-ads` is a native module
  that Expo Go does not include)
- No Android Studio / Android SDK / Gradle needed on this machine

## Commands

```bash
npm install          # dependencies
npm start            # Metro for the development build (expo start --dev-client)
npm run start:go     # Metro for Expo Go (ads debug screen shows an "unavailable" note)
npm test             # Vitest (pure TypeScript: engine, levels, tools)
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint (enforces engine purity)
npm run format       # Prettier
```

## Layout

```
app/          expo-router screens
src/engine/   pure TS: types, tiles, rotation, signal, board, scoring
src/levels/   level schema, structural validator, board conversion (level JSON later)
src/store/    Zustand stores
src/components/  Board, Tile, HUD, overlays
src/services/ ads, audio, haptics, save
src/theme/    colors, spacing
tools/        solver + semantic validator; generator and CLI later
docs/         working notes and reviews
```

## Docs

- [docs/scaffold.md](docs/scaffold.md) — what exists today, versions, next step
- [docs/engine.md](docs/engine.md) — engine modules, public API, invariants
- [docs/levels.md](docs/levels.md) — level JSON format, structural and semantic validators, board conversion (T2.1a/T2.1b)
- [docs/solver.md](docs/solver.md) — minimum-tap solver API, IDA* search, budgets (T2.2)
- [docs/review-task-breakdown.fa.md](docs/review-task-breakdown.fa.md) — review of the task plan
- [DECISIONS.md](DECISIONS.md) — decisions and open questions
