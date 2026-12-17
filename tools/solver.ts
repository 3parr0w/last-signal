import { computeSignal } from '@/engine/signal';
import { DISTINCT_ROTATIONS, getConnections, isRotatable } from '@/engine/tiles';
import { DIRECTIONS, type Board, type CellId, type Rotation, type Tile } from '@/engine/types';
import { levelToBoard, type LevelDefinition } from '@/levels/levelSchema';

/**
 * Minimum-tap solver (T2.2).
 *
 * A state is the number of clockwise taps applied to every rotatable tile, capped at
 * one full visual cycle (`states - 1` per tile). Extra full turns never help, so every
 * optimal assignment has exactly one such canonical state. Iterative deepening A*
 * (IDA*) searches those states one tap at a time in increasing total tap count.
 *
 * The admissible heuristic is the cheapest relaxed path from the currently powered
 * region to the most expensive unpowered target. For a tile on such a path it charges
 * the clockwise taps needed to open the incoming port and, if the path continues, the
 * extra taps needed to open both the incoming and outgoing ports. It also charges the
 * start tile to open the departing port. It ignores whether rotating an already
 * powered start tile disconnects the source, and it ignores every other target, so it
 * can only underestimate the real remaining cost — never overestimate it.
 *
 * The search is exact and deterministic. Work is capped by a deterministic number of
 * heuristic evaluations, plus an optional wall-clock limit whose clock is injected by
 * the caller. Reaching a cap returns `inconclusive`; it never returns a guessed optimum.
 */

export interface SolverTap {
  readonly x: number;
  readonly y: number;
}

export type SolverStopReason = 'node-limit' | 'time-limit';

export type SolveResult =
  | {
      readonly status: 'optimal';
      readonly optimalMoves: number;
      readonly taps: readonly SolverTap[];
      /** Heuristic evaluations performed; also the unit used by `maxNodes`. */
      readonly nodes: number;
    }
  | {
      readonly status: 'unsolvable';
      readonly nodes: number;
    }
  | {
      readonly status: 'inconclusive';
      readonly stopReason: SolverStopReason;
      readonly nodes: number;
    };

export interface SolveOptions {
  /**
   * Deterministic work cap: the maximum number of orientation states whose heuristic
   * may be evaluated. Defaults to DEFAULT_MAX_NODES. Exceeding it returns
   * `inconclusive` with `stopReason: 'node-limit'`.
   */
  readonly maxNodes?: number;
  /**
   * Optional wall-clock cap in milliseconds. Pass `now` as well so the solver itself
   * never reads the clock (D-03).
   */
  readonly timeLimitMs?: number;
  /** Monotonic clock used only when `timeLimitMs` is set, e.g. `() => performance.now()`. */
  readonly now?: () => number;
}

export const DEFAULT_MAX_NODES = 6_000;

const INF = 1_000_000_000;
const TIME_CHECK_INTERVAL = 64;
const DELTA_X = [0, 1, 0, -1] as const;
const DELTA_Y = [-1, 0, 1, 0] as const;

/**
 * Number of clockwise quarter-turn taps needed to move a tile from `fromState` to
 * `toState` when the tile has `stateCount` distinct orientations.
 *
 * JavaScript's `%` keeps the sign of the dividend; adding `stateCount` before the
 * outer modulo is required when the target state is numerically below the current one
 * (review P1-4). For example a corner at state 3 needs one tap to reach state 0.
 */
export function clockwiseTaps(fromState: number, toState: number, stateCount: number): number {
  if (!Number.isInteger(stateCount) || stateCount < 1) {
    throw new RangeError(`stateCount must be a positive integer, got ${stateCount}`);
  }
  return (((toState - fromState) % stateCount) + stateCount) % stateCount;
}

interface SolverVariable {
  readonly cell: CellId;
  readonly x: number;
  readonly y: number;
  readonly states: number;
  /** Normalized orientation at zero taps: `tile.rotation % states`. */
  readonly initial: number;
  /** Open-port bitmask for each distinct orientation class. */
  readonly portMasks: readonly number[];
  /**
   * `supportCost[current][required]` is the minimum clockwise taps needed to move a
   * tile from orientation class `current` to a class opening all ports in `required`.
   */
  readonly supportCost: readonly (readonly number[])[];
}

interface MoveEdge {
  readonly to: CellId;
  /** Direction index from this cell to `to` (N=0, E=1, S=2, W=3). */
  readonly direction: number;
}

interface PreparedBoard {
  readonly variables: readonly SolverVariable[];
  readonly variableAt: readonly number[];
  readonly fixedPorts: readonly number[];
  readonly sources: readonly CellId[];
  readonly targets: readonly CellId[];
  readonly isTarget: readonly boolean[];
  readonly adjacency: readonly (readonly MoveEdge[])[];
}

interface SearchContext {
  readonly prepared: PreparedBoard;
  readonly taps: number[];
  readonly cache: Map<string, number>;
  seen: Set<string>;
  readonly maxNodes: number;
  readonly deadline: number | null;
  readonly now: (() => number) | null;
  evaluations: number;
  aborted: SolverStopReason | null;
  nextBound: number;
}

function portMask(tile: Tile): number {
  let mask = 0;
  for (const direction of getConnections(tile)) {
    mask |= 1 << DIRECTIONS.indexOf(direction);
  }
  return mask;
}

function prepareBoard(board: Board): PreparedBoard {
  const n = board.cells.length;
  const variables: SolverVariable[] = [];
  const variableAt = new Array<number>(n).fill(-1);
  const fixedPorts = new Array<number>(n).fill(0);
  const sources: CellId[] = [];
  const targets: CellId[] = [];
  const isTarget = new Array<boolean>(n).fill(false);
  const adjacency: MoveEdge[][] = Array.from({ length: n }, () => []);

  for (let cell = 0; cell < n; cell += 1) {
    const tile = board.cells[cell] as Tile;
    if (tile.type === 'source') sources.push(cell);
    if (tile.type === 'target') {
      targets.push(cell);
      isTarget[cell] = true;
    }

    if (isRotatable(tile)) {
      const states = DISTINCT_ROTATIONS[tile.type];
      const portMasks: number[] = [];
      for (let state = 0; state < states; state += 1) {
        portMasks.push(portMask({ ...tile, rotation: state as Rotation }));
      }
      const supportCost: number[][] = [];
      for (let current = 0; current < states; current += 1) {
        const row: number[] = [];
        for (let required = 0; required < 16; required += 1) {
          let best = INF;
          for (let option = 0; option < states; option += 1) {
            if (((portMasks[option] as number) & required) !== required) continue;
            best = Math.min(best, clockwiseTaps(current, option, states));
          }
          row.push(best);
        }
        supportCost.push(row);
      }
      variableAt[cell] = variables.length;
      variables.push({
        cell,
        x: cell % board.width,
        y: Math.floor(cell / board.width),
        states,
        initial: tile.rotation % states,
        portMasks,
        supportCost,
      });
    } else {
      fixedPorts[cell] = portMask(tile);
    }
  }

  for (let cell = 0; cell < n; cell += 1) {
    const x = cell % board.width;
    const y = Math.floor(cell / board.width);
    for (let direction = 0; direction < 4; direction += 1) {
      const nx = x + (DELTA_X[direction] as number);
      const ny = y + (DELTA_Y[direction] as number);
      if (nx >= 0 && ny >= 0 && nx < board.width && ny < board.height) {
        adjacency[cell]?.push({ to: ny * board.width + nx, direction });
      }
    }
  }

  return { variables, variableAt, fixedPorts, sources, targets, isTarget, adjacency };
}

/** Ports after `taps` clockwise rotations: class = (initial + taps) mod states. */
function portsForState(
  prepared: PreparedBoard,
  taps: readonly number[],
): { readonly ports: number[]; readonly classes: readonly number[] } {
  const ports = prepared.fixedPorts.slice();
  const classes: number[] = [];
  for (let i = 0; i < prepared.variables.length; i += 1) {
    const variable = prepared.variables[i] as SolverVariable;
    const orientation = (variable.initial + (taps[i] as number)) % variable.states;
    classes.push(orientation);
    ports[variable.cell] = variable.portMasks[orientation] as number;
  }
  return { ports, classes };
}

function reachableFromSource(prepared: PreparedBoard, ports: readonly number[]): Uint8Array {
  const seen = new Uint8Array(ports.length);
  const queue: number[] = [];
  for (const source of prepared.sources) {
    if (seen[source] === 1) continue;
    seen[source] = 1;
    queue.push(source);
  }

  let head = 0;
  while (head < queue.length) {
    const cell = queue[head] as number;
    head += 1;
    const cellPorts = ports[cell] as number;
    for (const step of prepared.adjacency[cell] ?? []) {
      if (seen[step.to] === 1) continue;
      if ((cellPorts & (1 << step.direction)) === 0) continue;
      if (((ports[step.to] as number) & (1 << ((step.direction + 2) % 4))) === 0) {
        continue;
      }
      seen[step.to] = 1;
      queue.push(step.to);
    }
  }
  return seen;
}

function allTargetsPowered(reached: Uint8Array, targets: readonly CellId[]): boolean {
  for (const target of targets) {
    if (reached[target] !== 1) return false;
  }
  return true;
}

function encodeTaps(taps: readonly number[]): string {
  let key = '';
  for (const value of taps) key += String.fromCharCode(value);
  return key;
}

/**
 * Admissible lower bound on the taps still needed from the state described by `taps`.
 * Returns 0 exactly when every target is already powered, and INF when no assignment
 * of rotations can power every target (the relaxed graph is disconnected).
 */
function evaluateState(prepared: PreparedBoard, taps: readonly number[]): number {
  const { ports, classes } = portsForState(prepared, taps);
  const powered = reachableFromSource(prepared, ports);
  if (allTargetsPowered(powered, prepared.targets)) return 0;

  const n = ports.length;
  const dist = new Int32Array(n * 4);
  dist.fill(INF);
  const heapDistances: number[] = [];
  const heapNodes: number[] = [];

  const pushHeap = (distance: number, node: number): void => {
    let index = heapDistances.length;
    heapDistances.push(distance);
    heapNodes.push(node);
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if ((heapDistances[parent] as number) <= distance) break;
      heapDistances[index] = heapDistances[parent] as number;
      heapNodes[index] = heapNodes[parent] as number;
      index = parent;
    }
    heapDistances[index] = distance;
    heapNodes[index] = node;
  };

  let poppedDistance = 0;
  const popHeap = (): number => {
    const topNode = heapNodes[0] as number;
    poppedDistance = heapDistances[0] as number;
    const lastDistance = heapDistances.pop() as number;
    const lastNode = heapNodes.pop() as number;
    if (heapDistances.length > 0) {
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        if (left >= heapDistances.length) break;
        const right = left + 1;
        let child = left;
        if (
          right < heapDistances.length &&
          (heapDistances[right] as number) < (heapDistances[left] as number)
        ) {
          child = right;
        }
        if ((heapDistances[child] as number) >= lastDistance) break;
        heapDistances[index] = heapDistances[child] as number;
        heapNodes[index] = heapNodes[child] as number;
        index = child;
      }
      heapDistances[index] = lastDistance;
      heapNodes[index] = lastNode;
    }
    return topNode;
  };

  const relax = (stateIndex: number, distance: number): void => {
    if (distance < (dist[stateIndex] as number)) {
      dist[stateIndex] = distance;
      pushHeap(distance, stateIndex);
    }
  };

  const directionBit = (direction: number): number => 1 << direction;

  const enterCost = (cell: CellId, incomingBit: number): number => {
    const variableIndex = prepared.variableAt[cell] as number;
    if (variableIndex < 0) {
      return ((ports[cell] as number) & incomingBit) !== 0 ? 0 : INF;
    }
    const variable = prepared.variables[variableIndex] as SolverVariable;
    return variable.supportCost[classes[variableIndex] as number]?.[incomingBit] ?? INF;
  };

  // Enter the outside of the powered region from every powered boundary cell. The
  // start cell is charged for opening its outgoing port, but the relaxation ignores
  // whether that rotation would disconnect it from the source.
  for (let cell = 0; cell < n; cell += 1) {
    if (powered[cell] !== 1) continue;
    for (const step of prepared.adjacency[cell] ?? []) {
      if (powered[step.to] === 1) continue;
      const outgoingBit = directionBit(step.direction);
      const startVariable = prepared.variableAt[cell] as number;
      let startCost = 0;
      if (startVariable >= 0) {
        const variable = prepared.variables[startVariable] as SolverVariable;
        startCost = variable.supportCost[classes[startVariable] as number]?.[outgoingBit] ?? INF;
        if (startCost >= INF) continue;
      } else if (((ports[cell] as number) & outgoingBit) === 0) {
        continue;
      }

      const incomingDir = (step.direction + 2) % 4;
      const entering = enterCost(step.to, directionBit(incomingDir));
      if (entering < INF) relax(step.to * 4 + incomingDir, startCost + entering);
    }
  }

  while (heapDistances.length > 0) {
    const stateIndex = popHeap();
    const currentDistance = poppedDistance;
    if (currentDistance !== (dist[stateIndex] as number)) continue;
    const cell = Math.floor(stateIndex / 4);
    const incomingDir = stateIndex % 4;
    if (prepared.isTarget[cell] === true) continue;

    const incomingBit = directionBit(incomingDir);
    const variableIndex = prepared.variableAt[cell] as number;
    let baseCost: number;
    if (variableIndex >= 0) {
      const variable = prepared.variables[variableIndex] as SolverVariable;
      baseCost = variable.supportCost[classes[variableIndex] as number]?.[incomingBit] ?? INF;
    } else {
      baseCost = ((ports[cell] as number) & incomingBit) !== 0 ? 0 : INF;
    }
    if (baseCost >= INF) continue;

    for (const step of prepared.adjacency[cell] ?? []) {
      if (step.direction === incomingDir) continue;
      if (powered[step.to] === 1) continue;
      const outgoingBit = directionBit(step.direction);
      const required = incomingBit | outgoingBit;

      let extraCost: number;
      if (variableIndex >= 0) {
        const variable = prepared.variables[variableIndex] as SolverVariable;
        const jointCost = variable.supportCost[classes[variableIndex] as number]?.[required] ?? INF;
        if (jointCost >= INF) continue;
        extraCost = jointCost - baseCost;
      } else {
        if (((ports[cell] as number) & required) !== required) continue;
        extraCost = 0;
      }

      const nextIncomingDir = (step.direction + 2) % 4;
      const entering = enterCost(step.to, directionBit(nextIncomingDir));
      if (entering >= INF) continue;
      relax(step.to * 4 + nextIncomingDir, currentDistance + extraCost + entering);
    }
  }

  let lowerBound = 0;
  for (const target of prepared.targets) {
    if (powered[target] === 1) continue;
    let targetBest = INF;
    for (let side = 0; side < 4; side += 1) {
      targetBest = Math.min(targetBest, dist[target * 4 + side] as number);
    }
    if (targetBest >= INF) return INF;
    lowerBound = Math.max(lowerBound, targetBest);
  }
  return lowerBound;
}

function measuredHeuristic(context: SearchContext, taps: readonly number[]): number {
  const key = encodeTaps(taps);
  const cached = context.cache.get(key);
  if (cached !== undefined) return cached;

  if (context.evaluations >= context.maxNodes) {
    context.aborted = 'node-limit';
    return INF;
  }
  if (
    context.deadline !== null &&
    context.now !== null &&
    context.evaluations % TIME_CHECK_INTERVAL === 0 &&
    context.now() >= context.deadline
  ) {
    context.aborted = 'time-limit';
    return INF;
  }

  context.evaluations += 1;
  const value = evaluateState(context.prepared, taps);
  context.cache.set(key, value);
  return value;
}

function depthFirstSearch(context: SearchContext, cost: number, bound: number): number[] | null {
  if (context.aborted !== null) return null;

  const key = encodeTaps(context.taps);
  if (context.seen.has(key)) return null;
  context.seen.add(key);

  const heuristic = measuredHeuristic(context, context.taps);
  if (context.aborted !== null) return null;
  if (heuristic >= INF) return null;
  const estimate = cost + heuristic;
  if (estimate > bound) {
    if (estimate < context.nextBound) context.nextBound = estimate;
    return null;
  }
  if (heuristic === 0) return context.taps.slice();

  const candidateMoves: { index: number; heuristic: number }[] = [];
  for (let i = 0; i < context.prepared.variables.length; i += 1) {
    const variable = context.prepared.variables[i] as SolverVariable;
    if ((context.taps[i] as number) >= variable.states - 1) continue;

    context.taps[i] = (context.taps[i] as number) + 1;
    const childHeuristic = measuredHeuristic(context, context.taps);
    context.taps[i] = (context.taps[i] as number) - 1;
    if (context.aborted !== null) return null;
    if (childHeuristic >= INF) continue;

    const childEstimate = cost + 1 + childHeuristic;
    if (childEstimate <= bound) {
      candidateMoves.push({ index: i, heuristic: childHeuristic });
    } else if (childEstimate < context.nextBound) {
      context.nextBound = childEstimate;
    }
  }

  candidateMoves.sort((a, b) => a.heuristic - b.heuristic || a.index - b.index);
  for (const candidate of candidateMoves) {
    context.taps[candidate.index] = (context.taps[candidate.index] as number) + 1;
    const solved = depthFirstSearch(context, cost + 1, bound);
    context.taps[candidate.index] = (context.taps[candidate.index] as number) - 1;
    if (solved !== null) return solved;
  }
  return null;
}

function buildTaps(variables: readonly SolverVariable[], taps: readonly number[]): SolverTap[] {
  const solution: SolverTap[] = [];
  for (let i = 0; i < variables.length; i += 1) {
    const variable = variables[i] as SolverVariable;
    for (let tap = 0; tap < (taps[i] as number); tap += 1) {
      solution.push({ x: variable.x, y: variable.y });
    }
  }
  return solution;
}

function validateOptions(options: SolveOptions): {
  readonly maxNodes: number;
  readonly deadline: number | null;
  readonly now: (() => number) | null;
} {
  const maxNodes = options.maxNodes ?? DEFAULT_MAX_NODES;
  if (!Number.isInteger(maxNodes) || maxNodes < 1) {
    throw new RangeError(`maxNodes must be a positive integer, got ${maxNodes}`);
  }
  if (options.timeLimitMs !== undefined) {
    if (!Number.isFinite(options.timeLimitMs) || options.timeLimitMs <= 0) {
      throw new RangeError(
        `timeLimitMs must be a positive finite number, got ${options.timeLimitMs}`,
      );
    }
    if (options.now === undefined) {
      throw new TypeError('now is required when timeLimitMs is set');
    }
    const startedAt = options.now();
    return { maxNodes, deadline: startedAt + options.timeLimitMs, now: options.now };
  }
  return { maxNodes, deadline: null, now: null };
}

/**
 * Solve an arbitrary engine board. The returned taps are applied in order with the
 * engine's tap semantics; rotations on different tiles commute.
 */
export function solveBoard(board: Board, options: SolveOptions = {}): SolveResult {
  const timing = validateOptions(options);

  let targets = 0;
  let sources = 0;
  for (const tile of board.cells) {
    if (tile.type === 'target') targets += 1;
    else if (tile.type === 'source') sources += 1;
  }
  if (targets === 0 || sources === 0) return { status: 'unsolvable', nodes: 0 };

  const initialSignal = computeSignal(board);
  if (initialSignal.allTargetsPowered) {
    return { status: 'optimal', optimalMoves: 0, taps: [], nodes: 0 };
  }

  const prepared = prepareBoard(board);
  const context: SearchContext = {
    prepared,
    taps: prepared.variables.map(() => 0),
    cache: new Map<string, number>(),
    seen: new Set<string>(),
    maxNodes: timing.maxNodes,
    deadline: timing.deadline,
    now: timing.now,
    evaluations: 0,
    aborted: null,
    nextBound: INF,
  };

  const rootHeuristic = measuredHeuristic(context, context.taps);
  if (context.aborted !== null) {
    return {
      status: 'inconclusive',
      stopReason: context.aborted,
      nodes: context.evaluations,
    };
  }
  if (rootHeuristic >= INF) {
    return { status: 'unsolvable', nodes: context.evaluations };
  }

  let bound = rootHeuristic;
  for (;;) {
    context.nextBound = INF;
    context.seen = new Set<string>();
    const solved = depthFirstSearch(context, 0, bound);
    if (solved !== null) {
      let optimalMoves = 0;
      for (const value of solved) optimalMoves += value;
      return {
        status: 'optimal',
        optimalMoves,
        taps: buildTaps(prepared.variables, solved),
        nodes: context.evaluations,
      };
    }
    if (context.aborted !== null) {
      return {
        status: 'inconclusive',
        stopReason: context.aborted,
        nodes: context.evaluations,
      };
    }
    if (context.nextBound >= INF) {
      return { status: 'unsolvable', nodes: context.evaluations };
    }
    bound = context.nextBound;
  }
}

/**
 * Solve a structurally valid level. Its declared `optimalMoves` and
 * `recommendedMoves` are deliberately ignored: the solver computes the real optimum
 * from the board, which is what the T2.1b semantic validator will compare against.
 */
export function solveLevel(level: LevelDefinition, options: SolveOptions = {}): SolveResult {
  return solveBoard(levelToBoard(level), options);
}
