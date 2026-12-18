# Playable UI (T3.1–T3.5 + T4.1 progress persistence)

The T0 placeholder is replaced by a playable, responsive English-language UI. The flow
is a native stack of three screens; ads/audio debug routes remain available from the
home screen in `__DEV__` only.

| Route        | Screen                                                              | Purpose                                                                           |
| ------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `/`          | [home-screen.tsx](../src/features/home/home-screen.tsx)             | Title, progress summary, Continue (first unfinished level), Level Map, dev checks |
| `/levels`    | [level-map-screen.tsx](../src/features/levels/level-map-screen.tsx) | 100 levels in ten ordered groups of ten, with completion stars                    |
| `/play/[id]` | [game-screen.tsx](../src/features/game/game-screen.tsx)             | Playable board, HUD, controls and completion flow                                 |

## Gameplay and rendering (T3.1/T3.2/T3.4)

- [game-tile.tsx](../src/components/game-tile.tsx) draws each tile as SVG: rounded
  surface, circuit traces from the engine's base connection map, source marker,
  receiver ring, obstacle X, and a lock badge. Powered cells change brightness/fill,
  trace width and opacity and add a glow layer, so state is not conveyed by hue alone.
  Active edges come from `computeSignal` through
  [visual-state.ts](../src/features/game/visual-state.ts); unmatched stubs stay dim.
- Each tile is a Pressable with a descriptive row/column label and disabled state for
  fixed/locked tiles. The board is a `width × height` flex-wrap of SVG tiles, not
  absolute pixels. Its size is derived from `useWindowDimensions` and safe-area insets:
  `min(width - 24, usableHeight * 0.55, 430)` then the integer cell size is shared by
  every tile. Controls are at least 48dp high; the screen scrolls for short displays or
  large text instead of clipping.
- [game-store.ts](../src/store/game-store.ts) is the T3.2 Zustand session store. It wraps
  the pure engine state (`createGameState`, `applyTap`, `undo`, `reset`), stores
  normalized `level`/`game`/`status`/`stars`, tracks unwrapped clockwise `turns` per
  cell plus `turnHistory`, and owns `elapsedSeconds` via `tick()`. A real tap increments
  moves and turns; fixed/out-of-bounds taps are no-ops. A win sets `status:'won'` and
  `stars = calculateStars(moves, recommended, optimal)` from the engine scoring module.
- `undo` restores both the engine board and the unwrapped turns; `reset`/`startLevel`
  clear turns, history, timer and stars. Undo/reset are disabled when they cannot do
  anything. After a win taps do nothing until Replay/Next.
- [use-game-feedback.ts](../src/features/game/use-game-feedback.ts) preloads the existing
  60 ms `tap.wav`, rewinds/plays it and fires a Light impact on a real move; the success
  haptic fires once on the win transition. App background pauses the sample; the clock
  pauses via its AppState listener. Visual changes are always present, so haptics/audio
  are never the only feedback.
- [pressable-scale.tsx](../src/components/pressable-scale.tsx) gives interactive
  buttons/grid cells a 110 ms UI-thread scale to `0.97` on press-in and back on release.
  Disabled tiles/controls are non-interactive. `SignalMark`, `StarRow`, `PressableScale`
  and `GameBoard` are reusable components under `src/components/`.

## Rotation animation (T3.3)

Each tile's target angle is derived from its **unwrapped tap count**:

```text
targetAngle = initialRotation * 90 + turns[cell] * 90
```

`initialRotation` comes from the level's initial board; `turns` is incremented on every
real clockwise tap and restored by undo/reset. This means the third tap from rotation 3
to logical 0 moves 270° → 360°, not backwards, and straight tiles keep their full-turn
continuity. The tile artwork is drawn in base orientation and the SVG is wrapped in a
Reanimated view whose shared value is retargeted with
`withTiming(targetAngle, { duration: 140, easing: Easing.bezier(0.23, 1, 0.32, 1) })`.
`useAnimatedStyle` applies only a `transform: [{ rotate }]` on the UI thread; repeated
taps retarget from the current animated value instead of queuing `+= 90°`.
`useReducedMotion()` sets the target immediately with no rotation animation.

The completion overlay is a rare success-state animation: after persistence resolves,
it enters over 220 ms with opacity, 18dp translate and scale `0.95 → 1`
(`useReducedMotion` shows it immediately). Script/spatial motion is native-stack
navigation; there is no hand-rolled screen transition. The gate for frequent press
feedback is a near-imperceptible 110 ms scale; scroll lists do not animate.

## Progress persistence (T4.1 milestone)

- [progress.ts](../src/store/progress.ts) is a pure versioned model: `ProgressData`
  `{ version:1, levels: Record<id, { stars, bestMoves, bestTimeSeconds }>, totalTimeSeconds }`.
  It parses/sanitizes saved JSON, ignores corrupt/unknown entries, merges completions by
  keeping the best stars/moves/time, adds completed-run time to the total, and exposes
  `firstUnfinishedLevel`, `summarizeProgress` and `getLevelProgress`.
- [progress-storage.ts](../src/services/progress-storage.ts) wraps AsyncStorage under
  `last-signal/progress/v1`. [progress-store.ts](../src/store/progress-store.ts) hydrates
  once from the root layout, exposes completion recording as an async store action, and
  falls back to fresh progress if loading fails (with a visible notice). A persistence
  failure keeps the result visible for the session, returns `false`, and the completion
  overlay shows an orange save warning. The root layout imports this storage-backed store;
  the pure engine and solver paths remain untouched.
- A winning tap starts saving immediately; the success overlay is only made visible
  after the async save resolves (review P1-20). The Continue button uses the first
  unfinished stable level id (T4.2 behavior); level map stars and totals are reactive
  from the same progress store.
- **All 100 levels are selectable in this build** (no sequential lock yet); chapter
  gating/chapter metadata is T7. This is recorded in DECISIONS D-28/D-29.

## Verification and limits

New tests: 14 cases across `src/store/game-store.test.ts` (5),
`src/store/progress.test.ts` (4), `src/store/progress-store.test.ts` (3), and
`src/features/game/visual-state.test.ts` (2). The full suite is **197 tests in 19
files**, all passing; `npm run typecheck`, `npm run lint`, and
`npx expo export --platform android --no-bytecode` pass. The Android bundle includes the
new SVG/Reanimated screens and 100-level catalog.

Not verified here: actual phone rendering, touch feel, haptics/audio latency, font
layout at large system scales, and playtest enjoyment (T3.6 HUMAN-GATE). These require
the installed development build and a human on the device. Hints (T4.4), integrated ads,
settings/tutorial, chapter gating and final content curation remain later work.
