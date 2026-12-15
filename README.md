# THE LAST SIGNAL

Minimalist logic puzzle for Android: rotate circuit tiles until the energy source
reaches every target. Expo (React Native) + TypeScript.

- **Platform:** Android only (iOS deferred)
- **Stack:** Expo SDK 58, TypeScript strict, expo-router, Zustand, Reanimated, expo-audio
- **Status:** Phase 0 + Phase 1 — scaffold, EAS dev build, ads/audio debug screens, and the pure-TypeScript engine (`src/engine`). No UI gameplay yet; device acceptance for T0.2/T0.3 is pending.

## Requirements

- Node 24+
- An Android phone with the **EAS development build** (since T0.2 the ads native module means Expo Go can no longer run the project)
- No Android Studio / Android SDK / Gradle needed on this machine

## Commands

```bash
npm install          # dependencies
npm start            # Metro for the development build (expo start --dev-client)
npm test             # Vitest (pure TypeScript: engine, levels, tools)
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint (enforces engine purity)
npm run format       # Prettier
```

## Layout

```
app/          expo-router screens
src/engine/   pure TS: types, tiles, rotation, signal, board, scoring
src/levels/   level JSON (generated + curated)
src/store/    Zustand stores
src/components/  Board, Tile, HUD, overlays
src/services/ ads, audio, haptics, save
src/theme/    colors, spacing
tools/        solver, generator, validator, CLI
docs/         working notes and reviews
```

## Docs

- [docs/scaffold.md](docs/scaffold.md) — what exists today, versions, next step
- [docs/engine.md](docs/engine.md) — engine modules, public API, invariants
- [docs/review-task-breakdown.fa.md](docs/review-task-breakdown.fa.md) — review of the task plan
- [DECISIONS.md](DECISIONS.md) — decisions and open questions
