# Engine (Phase 1)

Pure TypeScript with no React / React Native / Expo imports (lint-enforced, D-03).
The public surface is [src/engine/index.ts](../src/engine/index.ts). Tests sit next to
their modules as `*.test.ts`; run `npm test`.

| Module                                     | Responsibility                                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| [types.ts](../src/engine/types.ts)         | `Direction`, `Rotation`, `TileType`, `Tile`, `Board`, `CellId`                                          |
| [tiles.ts](../src/engine/tiles.ts)         | base orientations, `getConnections`, `isRotatable`, `rotateDirection`, `opposite`, `DISTINCT_ROTATIONS` |
| [board.ts](../src/engine/board.ts)         | flat row-major board (`index = y * width + x`), bounds/index helpers                                    |
| [rotation.ts](../src/engine/rotation.ts)   | `rotateTile` (immutable, 90° clockwise), `normalizedRotation`                                           |
| [signal.ts](../src/engine/signal.ts)       | `computeSignal`: BFS from sources, returns `{ powered, edges, targetsReached, allTargetsPowered }`      |
| [gameState.ts](../src/engine/gameState.ts) | `createGameState`, `applyTap`, `undo`, `reset`                                                          |
| [scoring.ts](../src/engine/scoring.ts)     | `calculateStars(moves, recommended, optimal)`                                                           |

## Invariants

- **Source / target** have exactly one open side, encoded by `rotation`
  (0 = N, 1 = E, 2 = S, 3 = W), and are never rotated by gameplay (D-12).
- **Winning** is `computeSignal(board).allTargetsPowered`. A board with no target is
  never solved. `targetsReached` is ordered by target position in row-major order.
- `powered` and edges use numeric `CellId` values, not `"x,y"` strings (D-11);
  convert with `cellCoords(board, id)` at the UI boundary.
- **Taps:** one tap on a tile that actually rotates is one move. No-op taps (locked,
  non-rotatable, out of bounds) return the same `GameState` instance (D-13).
- `history.length === moves` after every operation. `reset` clears history and
  resets moves to 0; `undo` after `reset` is a no-op.
- The engine is deterministic: no `Math.random()`, no `Date.now()` (lint-enforced).
