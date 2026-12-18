# THE LAST SIGNAL

Minimalist logic puzzle for Android: rotate circuit tiles until the energy source
reaches every target. Expo (React Native) + TypeScript.

- **Platform:** Android only (iOS deferred)
- **Stack:** Expo SDK 58, TypeScript strict, expo-router, Zustand, Reanimated, expo-audio
- **Status:** Phase 0 + Phase 1, T2.1a, T2.2, T2.1b, T2.3, T2.4 and the **playable Phase 3 UI (T3.1–T3.5)** plus completion-progress persistence. The app has a home screen, 100-level map, SVG circuit board, retargetable clockwise rotation animation, Zustand game store, undo/reset, timer, HUD, completion overlay and versioned AsyncStorage progress. The pure engine, level tooling, deterministic **100-level JSON set + manifest**, generated catalog and `levels:build`/`levels:check` CLI remain in place. T3.6 phone playtest and Phase 4 polish (hints/ads/settings) are pending.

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
npm run levels:build # regenerate assets/levels + src/levels/catalog.generated.ts
npm run levels:check # revalidate all 100 levels with the solver (read-only)
```

## Layout

```
app/          expo-router screens
src/engine/   pure TS: types, tiles, rotation, signal, board, scoring
src/levels/   level schema, structural validator, board conversion, generated catalog
src/store/    Zustand game session, progress model/store
src/components/  SVG board/tiles, press feedback, stars, signal mark
src/features/ home, level map, gameplay/completion screens
src/services/ progress storage (AsyncStorage)
src/theme/    colors, spacing
tools/        solver, semantic validator, generator, artifact/CLI tooling
docs/         working notes and reviews
assets/levels/  100 generated level JSON files + manifest.json
```

## Docs

- [docs/scaffold.md](docs/scaffold.md) — what exists today, versions, next step
- [docs/engine.md](docs/engine.md) — engine modules, public API, invariants
- [docs/levels.md](docs/levels.md) — level JSON format, structural and semantic validators, board conversion (T2.1a/T2.1b)
- [docs/solver.md](docs/solver.md) — minimum-tap solver API, IDA* search, budgets (T2.2)
- [docs/generation.md](docs/generation.md) — generator bands, scramble algorithm, artifacts, catalog and CLI (T2.3/T2.4)
- [docs/ui.md](docs/ui.md) — playable UI architecture, SVG board, rotation animation, progress persistence and verification status
- [docs/review-task-breakdown.fa.md](docs/review-task-breakdown.fa.md) — review of the task plan
- [DECISIONS.md](DECISIONS.md) — decisions and open questions
