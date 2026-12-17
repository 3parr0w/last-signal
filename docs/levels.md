# Level schema and validator (T2.1a)

The level layer lives in `src/levels/` and is pure TypeScript: the schema types, the
structural validator and the conversion to the engine's `Board`. It imports only
`src/engine/` (D-03 applies to the engine itself; this module has the same no-UI, no-I/O
shape). The public surface is [src/levels/index.ts](../src/levels/index.ts);
implementation and tests are [levelSchema.ts](../src/levels/levelSchema.ts) and
[levelSchema.test.ts](../src/levels/levelSchema.test.ts).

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
| `optimalMoves` | integer >= 1; the real optimum is checked in T2.1b (solver) |
| `recommendedMoves` | integer >= `optimalMoves` |

Coordinates are zero-based `x` (column), `y` (row). Cells not listed in `tiles` are
`empty`. `direction` is the terminal's single open side: a source emits through it, a
target accepts energy through it (D-12). The coordinate/direction fields match the
proposal in [review-task-breakdown.fa.md](review-task-breakdown.fa.md) P0-1.

## Validation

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

Not checked here — these are **T2.1b**, which can now consume the T2.2 solver
([solver.md](solver.md)):

- the level is solvable;
- the initial state is unsolved;
- `optimalMoves` equals the solver's true optimum.

This is the T2.1a/T2.1b split recorded in [DECISIONS.md](../DECISIONS.md) D-21; the
original T2.1 depended on the solver that comes after it (review P0-4). The solver now
exists in `tools/solver.ts`, but the semantic validator is still not implemented.

At runtime the loader must use the `ok: false` result to show a "level unavailable"
message instead of crashing (review P1-19). `validateLevel` is safe to call on untrusted
JSON; no zod or other schema library is used (D-20).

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

## Outside T2.1a

- Level JSON files, the ordered catalog, `levels:build` / `levels:check` (T2.3/T2.4).
- The T2.2 minimum-tap solver now lives in `tools/solver.ts` (see [solver.md](solver.md));
  generator and curating are still pending (T2.3, T7.x).
- A chapter/name field: the schema is intentionally minimal until T7.1 needs grouping.
