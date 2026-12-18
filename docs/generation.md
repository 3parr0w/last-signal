# Deterministic level generator, catalog and CLI (T2.3/T2.4)

The level content pipeline is pure TypeScript tooling plus generated data:

| Piece                                                                 | Responsibility                                                                                      |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [tools/random.ts](../tools/random.ts)                                 | Seeded LCG; no wall clock and no `Math.random()` (D-03)                                             |
| [tools/levelGenerator.ts](../tools/levelGenerator.ts)                 | Ten difficulty bands, solved-tree generator, scramble/cost allocation, solver-proven optimum (T2.3) |
| [tools/levelArtifacts.ts](../tools/levelArtifacts.ts)                 | Filenames, manifest reading/writing, catalog source rendering (T2.4)                                |
| [tools/levelsCli.ts](../tools/levelsCli.ts)                           | `levels:build` / `levels:check` commands (T2.4)                                                     |
| [assets/levels/](../assets/levels/)                                   | Generated `level-001.json`..`level-100.json` plus `manifest.json`                                   |
| [src/levels/catalog.generated.ts](../src/levels/catalog.generated.ts) | Generated static imports of the 100 JSON files (do not edit)                                        |
| [src/levels/catalog.ts](../src/levels/catalog.ts)                     | App-facing catalog wrapper with runtime structural validation                                       |

The generator and CLI are tooling-only. The app-facing layer imports only the JSON
data and `validateLevel`; it never imports the solver or any file-reading code (D-27).

## Generator (T2.3)

`generateLevel(id, options?)` returns a `GeneratedLevel`:

```ts
{
  level: LevelDefinition;
  optimalMoves: number;
  recommendedMoves: number;
  optimalMin: number;
  optimalMax: number;
  attempts: number;
  nodes: number;
  taps: readonly SolverTap[];
}
```

`generateLevels()` produces ids 1..100 in order. The generator is deterministic: the
same id and options always produce the same JSON and tap list.

### Solved-tree construction and scrambling

1. Pick a source cell and a random simple path of a band-specific vertex count using a
   seeded randomized DFS. Its last cell is the first target.
2. For multi-target bands, attach branch paths at distinct internal degree-2 vertices
   without touching existing tree cells. A branch vertex becoming degree 3 is a `tee`;
   a degree-2 vertex is `straight` when its two directions are opposite and `corner`
   when adjacent. Terminals have degree 1 and keep their one open side pointing into
   the path.
3. Convert the path's **solved** orientation to its clockwise tap class. Each rotatable
   path tile has capacity `states - 1` taps (straight 1, corner/tee 3). Costs are
   allocated across path tiles so their sum is a chosen value inside the band's optimum
   range. The initial rotation is `(solved - cost + states) % states`, so rotating
   clockwise `cost` times restores the solved path.
4. Unused cells optionally receive distractors: fixed `obstacle`/`cross`, or a random
   unlocked/locked `straight`/`corner`/`tee` with a random rotation. Distractor rates
   and the conditional lock rate rise in later bands.
5. Run `solveLevel` on the candidate (default `GENERATOR_DEFAULT_MAX_NODES = 20_000`).
   Accept only an exact `optimal` result inside the band range; `unsolvable`,
   `inconclusive`, or a shortcut lowering the optimum out of range discards the
   candidate and retries with a derived seed. Default attempt cap:
   `GENERATOR_DEFAULT_MAX_ATTEMPTS = 300`.
6. Set the declared counts to the solver result and
   `recommendedMovesFor(optimalMoves) = ceil(optimalMoves * 135 / 100)` (review P1-6).

The solved tree always gives a witness solution, while distractors can create shorter
routes; solving and range-filtering is what makes the stored `optimalMoves` the true
minimum rather than just the scramble total. The generator sets `optimalMin`/
`optimalMax` per id and `levels:check` enforces them (review P1-14).

### Bands

`LEVEL_GENERATION_BANDS` is the source of truth; the shipped set uses:

| Ids    | Board | Solver optimum range | Targets | Notes                           |
| ------ | ----- | -------------------- | ------- | ------------------------------- |
| 1–10   | 3×3   | 1–2                  | 1       | small paths, sparse distractors |
| 11–20  | 3×3   | 2–3                  | 1       | more scrambling/distractors     |
| 21–30  | 4×4   | 3–4                  | 1       | larger paths                    |
| 31–40  | 4×4   | 4–5                  | 1       | locked distractors appear       |
| 41–50  | 5×5   | 5–6                  | 1       | larger board                    |
| 51–60  | 5×5   | 5–7                  | 2       | branch paths / `tee` junctions  |
| 61–70  | 6×6   | 7–9                  | 2       | longer paths                    |
| 71–80  | 6×6   | 8–10                 | 2       | more distractors                |
| 81–90  | 7×7   | 9–11                 | 3       | three targets                   |
| 91–100 | 7×7   | 10–13                | 3       | largest set, most distractors   |

These are generator bands, not the final T7 chapter metadata. The generated set has
100 distinct boards, optimum 1..13 (604 total optimal taps), size 3×3..7×7, target
counts 1, 2 and 3, and locked tile distractors from the later bands. The initial build
used 167,301 solver evaluations across 153 `generateLevel` attempts, including
rounds discarded by range filtering.

## Artifacts (T2.4)

### Files and manifest

- `assets/levels/level-001.json` through `level-100.json` are one normalized
  `LevelDefinition` object per file.
- `assets/levels/manifest.json` is ordered metadata:
  `schemaVersion: 1`, `count: 100`, and `levels` entries with
  `{ id, file, width, height, optimalMoves, recommendedMoves }`.
- `src/levels/catalog.generated.ts` statically imports all JSON files and exports
  `RAW_LEVELS: readonly unknown[]`. It is generated; do not edit it by hand.
- Generated JSON, the manifest and the generated catalog are formatted with Prettier
  options matching the project config by `levels:build`, so a fresh build is byte-identical
  on this toolchain (checked with aggregate SHA-256).

### App-facing catalog

`src/levels/index.ts` re-exports [catalog.ts](../src/levels/catalog.ts) with:

- `LEVEL_CATALOG: readonly LevelCatalogEntry[]` — entries `{ id, result }` in id order;
  `result` is a structural `LevelValidationResult` from `validateLevel` evaluated when
  the module loads. An invalid entry stays in its slot with `{ ok: false, issues }`, so
  the loader can show "level unavailable" instead of crashing (review P1-19). A
  catalog position whose embedded JSON id differs is also an `{ ok: false }` result.
- `LEVEL_COUNT` — 100.
- `getLevel(id)` — returns that entry's structural result, or `undefined` when no such
  slot exists.

Only the structural validator is imported by this runtime path. Semantic/solver
validation is a build/check-time concern in `tools/`.

## CLI commands

```bash
npm run levels:build   # regenerate all JSON files, manifest and catalog
npm run levels:check   # read-only verification of committed artifacts
```

Both scripts run `tsx tools/levelsCli.ts <build|check>` (tsx and `@types/node` are
devDependencies; the Node type reference is explicit in the CLI file).

`levels:build` generates the complete set deterministically, writes formatted files,
and removes stale `assets/levels/level-*.json` files. On this machine it took about ten
seconds and printed
`100 levels; optimum 1..13; 167301 solver evaluations in 153 candidates`.

`levels:check` never writes. It:

1. parses the manifest and checks its version, count, ids and filename mapping;
2. parses every level JSON and runs `validateLevelSemantics` with the generator budget
   (20,000 heuristic evaluations by default) — every `invalid` issue or solver
   `unverified`/budget stop is an error;
3. compares each level's id, dimensions, optimum and recommendation to the manifest,
   requires the generator band's size/target count/optimum range, and requires
   `recommendedMoves === ceil(optimalMoves * 1.35)`;
4. rejects unexpected `level-*.json` files;
5. compares `catalog.generated.ts` against the expected imports/`RAW_LEVELS` array
   rendered from the files and reports a stale catalog.

Exit codes are 0 for success, 1 for check failures or build errors, and 2 for an invalid
command. The seed check passed all 100 levels (`1..13`, 604 total optimal taps,
167,301 solver evaluations). The full Vitest suite also runs this read-only full check.

## Tests and scope

New coverage (20 cases; suite was **183**, 15 files at T2.4, now 197 with the UI tests): seeded RNG determinism/range,
band coverage and recommendation margin, deterministic generation with replayable
solutions across bands/target counts, artifact manifest/read/render contracts, isolated
build/check fixtures including stale-catalog and invalid/unverified detection, and the
100-entry runtime catalog. `npm test`, `npm run typecheck`, `npm run lint`,
`npm run levels:check` and `npx expo export --platform android --no-bytecode` all pass.

Still outside this tooling task: T7 chapter configuration/names and hand curation, the
optional T2.5 dev editor (Q-05), and any decision on handcrafted signature levels. The
playable UI that consumes the catalog is documented in [ui.md](ui.md); the 100 generated
levels are a validated content set, not final chapter-authored content.
