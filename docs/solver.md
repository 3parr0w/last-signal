# Minimum-tap solver (T2.2)

The solver lives in [tools/solver.ts](../tools/solver.ts); its tests are
[tools/solver.test.ts](../tools/solver.test.ts). It is pure TypeScript under `tools/`
(no React Native, Expo, store or clock imports — D-03) and imports the engine plus
`levelToBoard` from the level layer. The tools test imports `@tools/solver` through the
new `@tools/*` path alias.

## Public API

```ts
export function clockwiseTaps(fromState: number, toState: number, stateCount: number): number;
export function solveBoard(board: Board, options?: SolveOptions): SolveResult;
export function solveLevel(level: LevelDefinition, options?: SolveOptions): SolveResult;
export const DEFAULT_MAX_NODES = 6_000;
```

`clockwiseTaps` uses `(((toState - fromState) % stateCount) + stateCount) % stateCount`.
That is the P1-4 wrap fix: for a corner at state 3, reaching state 0 costs one tap, not
`-1` or `3`. A straight tile has two distinct states; corner and tee have four.

`solveBoard` returns a discriminated union:

```ts
type SolveResult =
  | { status: 'optimal'; optimalMoves: number; taps: readonly SolverTap[]; nodes: number }
  | { status: 'unsolvable'; nodes: number }
  | { status: 'inconclusive'; stopReason: 'node-limit' | 'time-limit'; nodes: number };
```

- `taps` is the ordered list of `{ x, y }` taps to apply from the initial board. A tile
  appears `0..states-1` times (one per clockwise tap). `taps.length === optimalMoves`;
  applying the taps with the engine yields a board where
  `computeSignal(board).allTargetsPowered === true`.
- `unsolvable` means the search finished and no tap sequence can power every target (or
  the board has no source/target). The engine's rule that a board with no target is never
  solved applies here too.
- `inconclusive` means a work cap was reached before optimality was proved. It is **not**
  evidence that the board is unsolvable and has no `taps`/`optimalMoves` field. The T2.1b
  validator keeps this case distinct as `unverified` (see
  [levels.md](levels.md#semantic-validation-t21b)).
- `nodes` counts heuristic evaluations actually performed; this is the unit of `maxNodes`
  (cache hits are free). A solved initial board returns `nodes: 0`.

`solveLevel` is a thin wrapper around `levelToBoard`. It expects a structurally valid
`LevelDefinition` (run `validateLevel` on untrusted JSON first) and **ignores** the
level's declared `optimalMoves`/`recommendedMoves`: it computes the real optimum from the
board. The T2.1b validator compares that real optimum against the declared value; its
`valid` result includes the true optimum and solution only after the exact solver finishes.

### Budget options

| Option | Meaning |
| --- | --- |
| `maxNodes` | Deterministic cap on heuristic evaluations; default `DEFAULT_MAX_NODES` (6,000). Exceeding it returns `inconclusive` with `stopReason: 'node-limit'`. |
| `timeLimitMs` | Optional positive wall-clock cap. Requires `now`; the solver never calls `Date.now()` itself (D-03). |
| `now` | Injected monotonic clock, e.g. `() => performance.now()`. Required when `timeLimitMs` is set. |

Both caps can be used together; whichever trips first is reported. Initial-solved and
structurally impossible boards return before any budget check can fire. Invalid option
values throw (`RangeError` for non-positive/non-integer `maxNodes` or a non-positive/
non-finite `timeLimitMs`, `TypeError` for `timeLimitMs` without `now`).

The default is deliberately a deterministic amount of work, so results are reproducible.
On this machine, dense scrambled fixtures up to 12×12 stayed below about 0.5 s at the
default 6,000-evaluation cap; this is a measurement, not a wall-clock guarantee. Callers
that need a measured time cap should pass `timeLimitMs` and `now`. The T2.3 generator
and `levels:check` pass a higher deterministic cap (`20,000` evaluations) so harder
generated boards finish within budget ([generation.md](generation.md)).

## How it searches

The search is IDA* (iterative-deepening A*) over canonical clockwise tap counts:

1. A state stores `taps[i]` for every unlocked `straight`/`corner`/`tee`: the number of
   clockwise taps applied to tile `i` from its level rotation, from `0` to
   `states[i] - 1`. Orientation class is `(initialClass + taps[i]) % states[i]`.
   Extra full turns are never useful, so every optimal assignment has exactly one
   canonical state. State cost is the sum of taps; a move raises one tile by one tap.
2. The admissible heuristic (`evaluateState`) finds the cheapest **relaxed path** from
   the currently powered region to each unpowered target with a Dijkstra search over
   `(cell, incoming side)`. It charges clockwise taps needed to support a tile's
   incoming and outgoing ports, and charges the powered start cell for opening its
   departing port. It ignores whether rotating that start cell disconnects it from the
   source, and it ignores every other target. The reported lower bound is the maximum
   of the per-target costs. Both relaxations can only under-estimate, so the heuristic
   is admissible.
3. IDA* starts at the root lower bound, expands unit-tap moves in increasing
   `cost + heuristic`, prunes states above the bound, caches the heuristic per state,
   and uses a per-iteration transposition set (`seen`). If one iteration fails, the next
   bound is the smallest estimate that exceeded it. A goal is reached only when the
   actual engine-compatible ports power every target (heuristic 0). When a threshold
   completes without a goal and no next bound exists, the board is `unsolvable`.

The review risk P1-5 (DFS branch-and-bound worst-case blow-up) is handled by the
admissible path lower bound, deterministic state cap and optional injected clock, rather
than by promising that every adversarial board finishes within a fixed wall-clock time.
A hard dense board can therefore return `inconclusive`; that is intentional and is
tested.

## Tests

`tools/solver.test.ts` has 14 cases (the full suite has 183 after the generator/catalog
additions; this includes the 12 T2.1b semantic-validator tests):

- forward-wrap costs for `clockwiseTaps`, including a corner costing 3;
- one-tap straight path, already-solved board (0 taps), locked tile, empty-target board;
- tee branching to two targets and straight's two-state cycle;
- level adapter ignores bogus declared move counts;
- node-limit, injected time-limit, invalid budgets, and `inconclusive` not being reported
  as a solution;
- a deterministic 300-board oracle: random 3×3 boards with source/target(s) are solved
  both by the solver and by an independent exhaustive enumeration of all orientation
  assignments; status and optimum must match and every returned tap list is replayed
  through `rotateTile`/`computeSignal`.

## Integration and out of scope

- T2.1b semantic validation is implemented in `tools/levelValidator.ts`; it composes
  `validateLevel` with this solver and reports `inconclusive` as `unverified`
  ([levels.md](levels.md#semantic-validation-t21b)). This module itself only provides the
  solver.
- The T2.3 generator and T2.4 level JSON/manifest/catalog/CLI now consume the solver
  ([generation.md](generation.md)).
- The solver module itself has no UI, no I/O and no standalone CLI entry point.
