# Level schema and validators (T2.1a/T2.1b)

The level layer lives in `src/levels/` and is pure TypeScript: the schema types, the
structural validator and the conversion to the engine's `Board`. It imports only
`src/engine/` (D-03 applies to the engine itself; this module has the same no-UI, no-I/O
shape). The public surface is [src/levels/index.ts](../src/levels/index.ts);
implementation and tests are [levelSchema.ts](../src/levels/levelSchema.ts) and
[levelSchema.test.ts](../src/levels/levelSchema.test.ts).

Semantic validation needs the solver and therefore lives outside that app-facing surface
in [tools/levelValidator.ts](../tools/levelValidator.ts), with tests in
[tools/levelValidator.test.ts](../tools/levelValidator.test.ts). It composes the
structural validator with the solver and is intended for tooling/build-time checks
(D-21, D-25). The generated 100-level set, manifest, app-facing catalog and CLI
commands are covered in [generation.md](generation.md).

## Format

A level is a JSON object. `source` and `targets` carry their own `direction`; every other
board cell goes in the sparse `tiles` list.

```json
{
  "id": 12,
  "width": 3,
  "height": 3,
  "source": { "x": 0, "y": 1, "direction": "E" },
  "targets": [{ "x": 2, "y": 1, "direction": "W" }],
  "tiles": [{ "x": 1, "y": 1, "type": "straight", "rotation": 0, "locked": false }],
  "optimalMoves": 1,
  "recommendedMoves": 2
}
```

| Field | Rule |
| --- | --- |
| `id` | integer 1..100, stable across releases (planned numeric ids) |
| `width`, `height` | integers 2..12; independent, so rectangular boards are allowed |
| `source` | exactly one `{ x, y, direction }` |
| `targets` | non-empty array of `{ x, y, direction }` |
| `tiles` | array of `{ x, y, type, rotation?, locked? }`; an empty array is valid |
| `tiles[].type` | `straight` \| `corner` \| `tee` \| `cross` \| `empty` \| `obstacle` (not `source`/`target`) |
| `tiles[].rotation` | integer 0..3, default 0 |
| `tiles[].locked` | boolean, default `false` |
| `optimalMoves` | integer >= 1; T2.1b checks that it equals the solver's true optimum |
| `recommendedMoves` | integer >= `optimalMoves` |

Coordinates are zero-based `x` (column), `y` (row). Cells not listed in `tiles` are
`empty`. `direction` is the terminal's single open side: a source emits through it, a
target accepts energy through it (D-12). The coordinate/direction fields match the
proposal in [review-task-breakdown.fa.md](review-task-breakdown.fa.md) P0-1.

## Structural validation (T2.1a)

`validateLevel(input: unknown)` never throws on malformed data. It returns:

```ts
type LevelValidationResult =
  | { ok: true; level: LevelDefinition }            // normalized, defaults filled
  | { ok: false; issues: readonly { path: string; message: string }[] };
```

Issue paths point into the JSON, for example `source.direction`, `targets[0].x`,
`tiles[2].rotation` or `tiles[1]` (duplicate position). Structural checks:

- field types and ranges (id, board size, rotation, moves);
- exactly one source and at least one target;
- no duplicate positions across source, targets and tiles;
- `recommendedMoves >= optimalMoves` (D-14);
- every source/target `direction` points into the board (not at a wall);
- every target has at least one neighbor that could connect to its open side: an
  unlocked rotatable neighbor may be turned into place, a locked or fixed tile must
  already face the target.

Structural validation deliberately stops here: it is solver-free and safe to call on
level load. This is the T2.1a/T2.1b split recorded in [DECISIONS.md](../DECISIONS.md)
D-21; the original T2.1 depended on the solver that comes after it (review P0-4).

At runtime the loader must use the `ok: false` result to show a "level unavailable"
message instead of crashing (review P1-19). `validateLevel` is safe to call on untrusted
JSON; no zod or other schema library is used (D-20).

## Semantic validation (T2.1b)

`validateLevelSemantics(input, options?)` in `tools/levelValidator.ts` accepts the same
untrusted JSON value and returns a three-way result:

```ts
type LevelSemanticValidationResult =
  | {
      status: 'valid';
      level: LevelDefinition;        // normalized by validateLevel
      optimalMoves: number;          // proven optimum, equals level.optimalMoves
      taps: readonly SolverTap[];    // minimum-tap solution
      nodes: number;                 // solver heuristic evaluations
    }
  | { status: 'invalid'; issues: readonly LevelIssue[] }
  | { status: 'unverified'; stopReason: 'node-limit' | 'time-limit'; nodes: number };
```

It runs `validateLevel` first. Structural failures are returned unchanged as `invalid`;
only a structurally valid, normalized level reaches the semantic checks:

- the initial board must be unsolved (`computeSignal(...).allTargetsPowered === false`);
  otherwise the result is `invalid` with an issue at path `''`;
- `solveLevel(level, options)` must prove the board solvable; an exact solver
  `unsolvable` result is `invalid` at path `''`;
- `level.optimalMoves` must equal the solver's true optimum, otherwise there is an issue
  at `optimalMoves` whose message includes both numbers;
- `recommendedMoves` must be at least the true optimum. Structural validation already
  enforces `recommendedMoves >= optimalMoves`; this semantic check still reports
  `recommendedMoves` when a too-low declared optimum also made the recommendation too low.

Only when every rule passes is the result `valid`, carrying the normalized level, proven
`optimalMoves`, a replayable minimum `taps` list, and the solver's `nodes`. Applying
`taps` to `levelToBoard(level)` produces an all-targets-powered board.

If the solver returns `inconclusive`, the validator returns `unverified` with
`stopReason` and `nodes` — not `invalid` and not a solution. Callers must not present
such a level as accepted or rejected; they may retry with a larger `maxNodes` (or a
`timeLimitMs` + injected `now`). The validator forwards solver options unchanged and
uses the solver's default 6,000-evaluation cap unless overridden. Invalid solver option
values throw the same `RangeError`/`TypeError` as the solver when it is called.

The semantic validator is not re-exported from `src/levels/index.ts`: the app-facing
level layer stays solver-free. The generator and `levels:build` / `levels:check` tooling
import it from `tools/levelValidator.ts` (T2.3/T2.4).

## Converting to a board

`levelToBoard(level)` assumes a `LevelDefinition` produced by `validateLevel` (unique,
in-bounds positions) and returns the engine `Board`:

- unlisted cells become `empty`;
- listed tiles keep their type, rotation and `locked`;
- `source` and `targets` become `source`/`target` tiles with rotation from
  `directionToRotation(direction)` and `locked: true`.

Board cells are row-major (`index = y * width + x`, D-11). The conversion does not
mutate the level data and does not mutate anything in the engine (`createBoard` copies
the cell array).

## Still outside the current level tooling

- T7 chapter configuration/names and hand curation are still pending; the 100 generated
  levels are a validated content set, not final chapter-authored content.
- The optional T2.5 dev editor (Q-05) does not exist. The T2.2 solver, T2.1b semantic
  validator, T2.3 generator and T2.4 artifacts/CLI now exist under `tools/` and
  `assets/levels`.
- A chapter/name field: the schema is intentionally minimal until T7.1 needs grouping.
