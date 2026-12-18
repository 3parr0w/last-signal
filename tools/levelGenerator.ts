import { DISTINCT_ROTATIONS, createTile, getConnections, opposite } from '@/engine/tiles';
import { DIRECTIONS, ROTATIONS, type Direction, type Rotation } from '@/engine/types';
import {
  MAX_LEVEL_ID,
  MIN_LEVEL_ID,
  validateLevel,
  type LevelDefinition,
  type LevelTerminal,
  type LevelTile,
} from '@/levels/levelSchema';
import { createSeededRng, type SeededRng } from '@tools/random';
import { solveLevel, type SolveOptions, type SolverTap } from '@tools/solver';

/**
 * Deterministic level generator (T2.3).
 *
 * Every level starts as a solved tree connecting a source to one or more targets.
 * Path tiles are then rotated backwards by a planned number of clockwise taps, which
 * gives a known upper bound and a controlled target range for the true optimum. The
 * T2.2 solver computes the actual minimum; distractors are accepted only when that
 * true optimum stays inside the band's range (review P1-14). Randomness comes only
 * from the seeded LCG in `@tools/random`, so rebuilding the set is reproducible.
 */

export interface GenerationBand {
  readonly firstId: number;
  readonly lastId: number;
  readonly width: number;
  readonly height: number;
  /** Inclusive range the solver must prove for the true optimum. */
  readonly optimalMin: number;
  readonly optimalMax: number;
  readonly targetCount: number;
  readonly mainPathMin: number;
  readonly mainPathMax: number;
  readonly branchMin: number;
  readonly branchMax: number;
  /** Probability that an unused cell gets a fixed/rotatable distractor. */
  readonly distractorRate: number;
  /** Conditional probability that a rotatable distractor is locked. */
  readonly lockedDistractorRate: number;
}

export interface LevelGenerationSpec extends GenerationBand {
  readonly id: number;
  readonly seed: number;
}

export interface GeneratedLevel {
  readonly level: LevelDefinition;
  readonly optimalMoves: number;
  readonly recommendedMoves: number;
  readonly optimalMin: number;
  readonly optimalMax: number;
  readonly attempts: number;
  readonly nodes: number;
  readonly taps: readonly SolverTap[];
}

export interface GenerateLevelOptions {
  readonly maxAttempts?: number;
  readonly solverOptions?: SolveOptions;
}

export const GENERATOR_DEFAULT_MAX_NODES = 20_000;
export const GENERATOR_DEFAULT_MAX_ATTEMPTS = 300;
export const RECOMMENDED_MOVE_PERCENT = 135;

/**
 * Ten difficulty bands, ten ids each. Dimensions and optimum ranges increase across
 * the set; later bands introduce multiple targets and more locked distractors. These
 * are deliberately generator bands, not the T7 chapter metadata (chapter names/counts
 * arrive later).
 */
export const LEVEL_GENERATION_BANDS: readonly GenerationBand[] = [
  {
    firstId: 1,
    lastId: 10,
    width: 3,
    height: 3,
    optimalMin: 1,
    optimalMax: 2,
    targetCount: 1,
    mainPathMin: 4,
    mainPathMax: 6,
    branchMin: 1,
    branchMax: 2,
    distractorRate: 0.2,
    lockedDistractorRate: 0,
  },
  {
    firstId: 11,
    lastId: 20,
    width: 3,
    height: 3,
    optimalMin: 2,
    optimalMax: 3,
    targetCount: 1,
    mainPathMin: 5,
    mainPathMax: 8,
    branchMin: 1,
    branchMax: 2,
    distractorRate: 0.25,
    lockedDistractorRate: 0.15,
  },
  {
    firstId: 21,
    lastId: 30,
    width: 4,
    height: 4,
    optimalMin: 3,
    optimalMax: 4,
    targetCount: 1,
    mainPathMin: 6,
    mainPathMax: 10,
    branchMin: 1,
    branchMax: 2,
    distractorRate: 0.25,
    lockedDistractorRate: 0.2,
  },
  {
    firstId: 31,
    lastId: 40,
    width: 4,
    height: 4,
    optimalMin: 4,
    optimalMax: 5,
    targetCount: 1,
    mainPathMin: 7,
    mainPathMax: 11,
    branchMin: 1,
    branchMax: 2,
    distractorRate: 0.3,
    lockedDistractorRate: 0.25,
  },
  {
    firstId: 41,
    lastId: 50,
    width: 5,
    height: 5,
    optimalMin: 5,
    optimalMax: 6,
    targetCount: 1,
    mainPathMin: 8,
    mainPathMax: 13,
    branchMin: 1,
    branchMax: 3,
    distractorRate: 0.3,
    lockedDistractorRate: 0.3,
  },
  {
    firstId: 51,
    lastId: 60,
    width: 5,
    height: 5,
    optimalMin: 5,
    optimalMax: 7,
    targetCount: 2,
    mainPathMin: 7,
    mainPathMax: 10,
    branchMin: 2,
    branchMax: 4,
    distractorRate: 0.25,
    lockedDistractorRate: 0.3,
  },
  {
    firstId: 61,
    lastId: 70,
    width: 6,
    height: 6,
    optimalMin: 7,
    optimalMax: 9,
    targetCount: 2,
    mainPathMin: 9,
    mainPathMax: 14,
    branchMin: 2,
    branchMax: 4,
    distractorRate: 0.3,
    lockedDistractorRate: 0.35,
  },
  {
    firstId: 71,
    lastId: 80,
    width: 6,
    height: 6,
    optimalMin: 8,
    optimalMax: 10,
    targetCount: 2,
    mainPathMin: 10,
    mainPathMax: 15,
    branchMin: 2,
    branchMax: 4,
    distractorRate: 0.35,
    lockedDistractorRate: 0.4,
  },
  {
    firstId: 81,
    lastId: 90,
    width: 7,
    height: 7,
    optimalMin: 9,
    optimalMax: 11,
    targetCount: 3,
    mainPathMin: 9,
    mainPathMax: 14,
    branchMin: 2,
    branchMax: 4,
    distractorRate: 0.35,
    lockedDistractorRate: 0.35,
  },
  {
    firstId: 91,
    lastId: 100,
    width: 7,
    height: 7,
    optimalMin: 10,
    optimalMax: 13,
    targetCount: 3,
    mainPathMin: 10,
    mainPathMax: 16,
    branchMin: 2,
    branchMax: 4,
    distractorRate: 0.4,
    lockedDistractorRate: 0.4,
  },
];

const PATH_SEARCH_BUDGET = 5_000;
const ROTATABLE_DISTRACTORS = ['straight', 'corner', 'tee'] as const;
type PathTileType = 'straight' | 'corner' | 'tee';

export function levelGenerationSpec(id: number): LevelGenerationSpec {
  if (!Number.isInteger(id) || id < MIN_LEVEL_ID || id > MAX_LEVEL_ID) {
    throw new RangeError(`level id must be an integer in ${MIN_LEVEL_ID}..${MAX_LEVEL_ID}`);
  }
  const band = LEVEL_GENERATION_BANDS.find((entry) => id >= entry.firstId && id <= entry.lastId);
  if (band === undefined) throw new Error(`no generation band covers level ${id}`);
  return {
    ...band,
    id,
    seed: (Math.imul(id, 0x9e3779b1) ^ 0x51a7c0de) >>> 0,
  };
}

/** Relative two-star margin proposed by review P1-6: ceil(optimal * 1.35). */
export function recommendedMovesFor(optimalMoves: number): number {
  if (!Number.isInteger(optimalMoves) || optimalMoves < 1) {
    throw new RangeError(`optimalMoves must be a positive integer, got ${optimalMoves}`);
  }
  return Math.ceil((optimalMoves * RECOMMENDED_MOVE_PERCENT) / 100);
}

function neighborsOf(cell: number, width: number, height: number): number[] {
  const x = cell % width;
  const y = Math.floor(cell / width);
  const result: number[] = [];
  if (y > 0) result.push(cell - width);
  if (x + 1 < width) result.push(cell + 1);
  if (y + 1 < height) result.push(cell + width);
  if (x > 0) result.push(cell - 1);
  return result;
}

function directionBetween(from: number, to: number, width: number): Direction {
  const dx = (to % width) - (from % width);
  const dy = Math.floor(to / width) - Math.floor(from / width);
  if (dy === -1 && dx === 0) return 'N';
  if (dy === 0 && dx === 1) return 'E';
  if (dy === 1 && dx === 0) return 'S';
  if (dy === 0 && dx === -1) return 'W';
  throw new Error(`cells ${from} and ${to} are not neighbors`);
}

/**
 * Randomized-DFS search for a simple path of exactly `nodeCount` cells. Existing
 * tree cells are blocked for branch paths. The step budget keeps a bad random start
 * from hanging; the caller simply retries with another seed/attempt.
 */
function findSimplePath(
  start: number,
  nodeCount: number,
  blocked: ReadonlySet<number>,
  width: number,
  height: number,
  rng: SeededRng,
): number[] | null {
  if (nodeCount < 1 || blocked.has(start)) return null;
  const path = [start];
  const inPath = new Set<number>([start]);
  let stepsLeft = PATH_SEARCH_BUDGET;

  const visit = (current: number): boolean => {
    if (path.length === nodeCount) return true;
    if (stepsLeft <= 0) return false;
    stepsLeft -= 1;

    const options = neighborsOf(current, width, height).filter(
      (next) => !blocked.has(next) && !inPath.has(next),
    );
    const ordered = rng.shuffle(options).sort((a, b) => {
      const degree = (cell: number): number =>
        neighborsOf(cell, width, height).filter((next) => !blocked.has(next) && !inPath.has(next))
          .length;
      return degree(a) - degree(b);
    });

    for (const next of ordered) {
      inPath.add(next);
      path.push(next);
      if (visit(next)) return true;
      path.pop();
      inPath.delete(next);
      if (stepsLeft <= 0) return false;
    }
    return false;
  };

  return visit(start) ? path : null;
}

interface TreeStructure {
  readonly source: number;
  readonly targets: readonly number[];
  readonly adjacency: ReadonlyMap<number, readonly number[]>;
}

function tryBuildTree(spec: LevelGenerationSpec, rng: SeededRng): TreeStructure | null {
  const area = spec.width * spec.height;
  const branchCount = spec.targetCount - 1;
  const maxMain = Math.min(spec.mainPathMax, area - branchCount * spec.branchMin);
  if (maxMain < spec.mainPathMin) return null;

  const source = rng.int(0, area - 1);
  const mainLength = rng.int(spec.mainPathMin, maxMain);
  const mainPath = findSimplePath(
    source,
    mainLength,
    new Set<number>(),
    spec.width,
    spec.height,
    rng,
  );
  if (mainPath === null) return null;

  const adjacency = new Map<number, number[]>();
  for (const node of mainPath) adjacency.set(node, []);
  for (let i = 1; i < mainPath.length; i += 1) {
    const from = mainPath[i - 1] as number;
    const to = mainPath[i] as number;
    adjacency.get(from)?.push(to);
    adjacency.get(to)?.push(from);
  }

  const targets = [mainPath[mainPath.length - 1] as number];
  for (let extra = 0; extra < branchCount; extra += 1) {
    let attached = false;
    const possibleStarts = rng
      .shuffle(
        [...adjacency.keys()].filter(
          (node) =>
            node !== source && !targets.includes(node) && (adjacency.get(node)?.length ?? 0) < 3,
        ),
      )
      .filter((node) =>
        neighborsOf(node, spec.width, spec.height).some((next) => !adjacency.has(next)),
      );

    for (const start of possibleStarts) {
      const firstChoices = rng
        .shuffle(neighborsOf(start, spec.width, spec.height))
        .filter((next) => !adjacency.has(next));
      for (const first of firstChoices) {
        const room = area - adjacency.size;
        const maxAdded = Math.min(spec.branchMax, room);
        if (maxAdded < spec.branchMin) break;
        const addedLength = rng.int(spec.branchMin, maxAdded);
        const branch = findSimplePath(
          first,
          addedLength,
          new Set<number>(adjacency.keys()),
          spec.width,
          spec.height,
          rng,
        );
        if (branch === null) continue;

        for (const node of branch) adjacency.set(node, []);
        adjacency.get(start)?.push(first);
        adjacency.get(first)?.push(start);
        for (let i = 1; i < branch.length; i += 1) {
          const from = branch[i - 1] as number;
          const to = branch[i] as number;
          adjacency.get(from)?.push(to);
          adjacency.get(to)?.push(from);
        }
        targets.push(branch[branch.length - 1] as number);
        attached = true;
        break;
      }
      if (attached) break;
    }
    if (!attached) return null;
  }

  const targetSet = new Set(targets);
  for (const [node, links] of adjacency) {
    if (node === source || targetSet.has(node)) {
      if (links.length !== 1) return null;
    } else if (links.length !== 2 && links.length !== 3) {
      return null;
    }
  }

  return { source, targets, adjacency };
}

function solvedRotationFor(type: PathTileType, directions: readonly Direction[]): Rotation {
  const wanted = [...directions].sort((a, b) => DIRECTIONS.indexOf(a) - DIRECTIONS.indexOf(b));
  for (const rotation of ROTATIONS) {
    const actual = getConnections(createTile(type, rotation)).sort(
      (a, b) => DIRECTIONS.indexOf(a) - DIRECTIONS.indexOf(b),
    );
    if (
      actual.length === wanted.length &&
      actual.every((direction, index) => direction === wanted[index])
    ) {
      return rotation;
    }
  }
  throw new Error(`no ${type} rotation supports ${wanted.join(',')}`);
}

interface SolvedPathTile {
  readonly type: PathTileType;
  readonly rotation: Rotation;
}

function solvedPathTiles(
  spec: LevelGenerationSpec,
  tree: TreeStructure,
): Map<number, SolvedPathTile> {
  const solved = new Map<number, SolvedPathTile>();
  const targetSet = new Set(tree.targets);
  for (const [node, links] of tree.adjacency) {
    if (node === tree.source || targetSet.has(node)) continue;
    const directions = links.map((link) => directionBetween(node, link, spec.width));
    if (directions.length === 2) {
      const first = directions[0] as Direction;
      const second = directions[1] as Direction;
      const type: PathTileType = opposite(first) === second ? 'straight' : 'corner';
      solved.set(node, { type, rotation: solvedRotationFor(type, directions) });
    } else if (directions.length === 3) {
      solved.set(node, {
        type: 'tee',
        rotation: solvedRotationFor('tee', directions),
      });
    } else {
      throw new Error(`path node ${node} has unsupported degree ${directions.length}`);
    }
  }
  return solved;
}

function assignScrambleCosts(
  spec: LevelGenerationSpec,
  solved: ReadonlyMap<number, SolvedPathTile>,
  rng: SeededRng,
): Map<number, number> | null {
  const nodes = rng.shuffle([...solved.keys()]);
  let capacity = 0;
  for (const node of nodes) {
    const tile = solved.get(node) as SolvedPathTile;
    capacity += DISTINCT_ROTATIONS[tile.type] - 1;
  }
  if (capacity < spec.optimalMin) return null;

  let remaining = rng.int(spec.optimalMin, Math.min(spec.optimalMax, capacity));
  let capacityAfter = capacity;
  const costs = new Map<number, number>();
  for (const node of nodes) {
    const tile = solved.get(node) as SolvedPathTile;
    const maximum = DISTINCT_ROTATIONS[tile.type] - 1;
    capacityAfter -= maximum;
    const low = Math.max(0, remaining - capacityAfter);
    const high = Math.min(maximum, remaining);
    const cost = rng.int(low, high);
    costs.set(node, cost);
    remaining -= cost;
  }
  if (remaining !== 0) throw new Error('scramble cost allocation did not balance');
  return costs;
}

function distractorTile(spec: LevelGenerationSpec, cell: number, rng: SeededRng): LevelTile | null {
  if (!rng.chance(spec.distractorRate)) return null;
  const x = cell % spec.width;
  const y = Math.floor(cell / spec.width);
  const roll = rng.next();
  if (roll < 0.3) return { x, y, type: 'obstacle', rotation: 0, locked: false };
  if (roll < 0.45) return { x, y, type: 'cross', rotation: 0, locked: false };

  const type = rng.pick(ROTATABLE_DISTRACTORS);
  const states = DISTINCT_ROTATIONS[type];
  const rotation = rng.int(0, states - 1) as Rotation;
  const locked = rng.chance(spec.lockedDistractorRate);
  return { x, y, type, rotation, locked };
}

function candidateFor(spec: LevelGenerationSpec, seed: number): LevelDefinition | null {
  const rng = createSeededRng(seed);
  const tree = tryBuildTree(spec, rng);
  if (tree === null) return null;
  const solved = solvedPathTiles(spec, tree);
  const costs = assignScrambleCosts(spec, solved, rng);
  if (costs === null) return null;

  const targetSet = new Set(tree.targets);
  const treeNodes = [...tree.adjacency.keys()];
  const tiles: LevelTile[] = [];
  for (const node of treeNodes.sort((a, b) => a - b)) {
    if (node === tree.source || targetSet.has(node)) continue;
    const tile = solved.get(node) as SolvedPathTile;
    const states = DISTINCT_ROTATIONS[tile.type];
    const cost = costs.get(node) ?? 0;
    const initial = (tile.rotation - cost + states) % states;
    tiles.push({
      x: node % spec.width,
      y: Math.floor(node / spec.width),
      type: tile.type,
      rotation: initial as Rotation,
      locked: false,
    });
  }

  for (let cell = 0; cell < spec.width * spec.height; cell += 1) {
    if (tree.adjacency.has(cell)) continue;
    const distractor = distractorTile(spec, cell, rng);
    if (distractor !== null) tiles.push(distractor);
  }
  tiles.sort((a, b) => a.y * spec.width + a.x - (b.y * spec.width + b.x));

  const sourceNeighbor = (tree.adjacency.get(tree.source) as readonly number[])[0] as number;
  const source: LevelTerminal = {
    x: tree.source % spec.width,
    y: Math.floor(tree.source / spec.width),
    direction: directionBetween(tree.source, sourceNeighbor, spec.width),
  };
  const targets: LevelTerminal[] = [...tree.targets]
    .sort((a, b) => a - b)
    .map((target) => {
      const neighbor = (tree.adjacency.get(target) as readonly number[])[0] as number;
      return {
        x: target % spec.width,
        y: Math.floor(target / spec.width),
        direction: directionBetween(target, neighbor, spec.width),
      };
    });

  const candidate: LevelDefinition = {
    id: spec.id,
    width: spec.width,
    height: spec.height,
    source,
    targets,
    tiles,
    optimalMoves: 1,
    recommendedMoves: 2,
  };
  const structural = validateLevel(candidate);
  return structural.ok ? structural.level : null;
}

/**
 * Generate one level and prove its optimum with the solver. A candidate is retried
 * with a derived seed when its tree cannot be built, its solver budget is exhausted,
 * or distractors/shortcuts make the true optimum fall outside the band range.
 */
export function generateLevel(id: number, options: GenerateLevelOptions = {}): GeneratedLevel {
  const spec = levelGenerationSpec(id);
  const maxAttempts = options.maxAttempts ?? GENERATOR_DEFAULT_MAX_ATTEMPTS;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError(`maxAttempts must be a positive integer, got ${maxAttempts}`);
  }
  const solverOptions = options.solverOptions ?? {
    maxNodes: GENERATOR_DEFAULT_MAX_NODES,
  };
  let lastFailure = 'no candidate';

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const seed = (spec.seed + Math.imul(attempt - 1, 0x85ebca6b)) >>> 0;
    const candidate = candidateFor(spec, seed);
    if (candidate === null) {
      lastFailure = 'no structurally valid candidate';
      continue;
    }

    const result = solveLevel(candidate, solverOptions);
    if (result.status === 'inconclusive') {
      lastFailure = `solver ${result.stopReason} at ${result.nodes} evaluations`;
      continue;
    }
    if (result.status === 'unsolvable') {
      lastFailure = 'constructed level was unexpectedly unsolvable';
      continue;
    }
    if (result.optimalMoves < spec.optimalMin || result.optimalMoves > spec.optimalMax) {
      lastFailure = `optimum ${result.optimalMoves} outside ${spec.optimalMin}..${spec.optimalMax}`;
      continue;
    }

    const recommendedMoves = recommendedMovesFor(result.optimalMoves);
    const finalCandidate: LevelDefinition = {
      ...candidate,
      optimalMoves: result.optimalMoves,
      recommendedMoves,
    };
    const structural = validateLevel(finalCandidate);
    if (!structural.ok) throw new Error(`generated level ${id} became structurally invalid`);

    return {
      level: structural.level,
      optimalMoves: result.optimalMoves,
      recommendedMoves,
      optimalMin: spec.optimalMin,
      optimalMax: spec.optimalMax,
      attempts: attempt,
      nodes: result.nodes,
      taps: result.taps,
    };
  }

  throw new Error(`could not generate level ${id} after ${maxAttempts} attempts (${lastFailure})`);
}

export function generateLevels(options: GenerateLevelOptions = {}): GeneratedLevel[] {
  const generated: GeneratedLevel[] = [];
  for (let id = MIN_LEVEL_ID; id <= MAX_LEVEL_ID; id += 1) {
    generated.push(generateLevel(id, options));
  }
  return generated;
}
