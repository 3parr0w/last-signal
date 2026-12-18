import { computeSignal } from '@/engine/signal';
import {
  levelToBoard,
  validateLevel,
  type LevelDefinition,
  type LevelIssue,
} from '@/levels/levelSchema';
import {
  solveLevel,
  type SolveOptions,
  type SolverStopReason,
  type SolverTap,
} from '@tools/solver';

/**
 * Semantic level validation (T2.1b).
 *
 * Structural validation remains solver-free in `src/levels/levelSchema.ts`. This
 * tooling-layer validator runs `validateLevel` first, then uses the T2.2 solver to
 * prove solvability, an unsolved initial state, and move counts consistent with the
 * true optimum. A solver budget that runs out is reported as `unverified`, never as
 * `invalid` or as proof that the level is unsolvable (D-23).
 */

export type LevelSemanticValidationResult =
  | {
      readonly status: 'valid';
      /** Structurally validated and normalized level. */
      readonly level: LevelDefinition;
      /** True optimum computed by the solver; equals `level.optimalMoves`. */
      readonly optimalMoves: number;
      /** Minimum-tap solution for the normalized level. */
      readonly taps: readonly SolverTap[];
      /** Heuristic evaluations spent by the solver. */
      readonly nodes: number;
    }
  | {
      readonly status: 'invalid';
      /** Structural and/or semantic issues; every issue is a rejection. */
      readonly issues: readonly LevelIssue[];
    }
  | {
      readonly status: 'unverified';
      /** A solver work cap fired before semantic validation could finish. */
      readonly stopReason: SolverStopReason;
      readonly nodes: number;
    };

/**
 * Validate an untrusted level JSON value structurally and semantically.
 *
 * `invalid` means the input violates a rule. `unverified` means the structure is valid
 * and the initial state is unsolved, but the solver hit its work budget before proving
 * solvability and the optimum; callers must not present an `unverified` level as valid
 * or invalid. Pass a larger `maxNodes` (or a `timeLimitMs` + injected `now`) to give the
 * solver more room. Solver options are forwarded unchanged.
 */
export function validateLevelSemantics(
  input: unknown,
  options: SolveOptions = {},
): LevelSemanticValidationResult {
  const structural = validateLevel(input);
  if (!structural.ok) {
    return { status: 'invalid', issues: structural.issues };
  }

  const level = structural.level;
  const board = levelToBoard(level);
  if (computeSignal(board).allTargetsPowered) {
    return {
      status: 'invalid',
      issues: [
        {
          path: '',
          message: 'initial state is already solved; a level must start unsolved',
        },
      ],
    };
  }

  const solved = solveLevel(level, options);
  if (solved.status === 'inconclusive') {
    return { status: 'unverified', stopReason: solved.stopReason, nodes: solved.nodes };
  }
  if (solved.status === 'unsolvable') {
    return {
      status: 'invalid',
      issues: [
        {
          path: '',
          message: 'level is unsolvable: no sequence of clockwise taps powers every target',
        },
      ],
    };
  }

  const issues: LevelIssue[] = [];
  if (level.optimalMoves !== solved.optimalMoves) {
    issues.push({
      path: 'optimalMoves',
      message: `solver optimum is ${solved.optimalMoves}, but the level declares ${level.optimalMoves}`,
    });
  }
  if (level.recommendedMoves < solved.optimalMoves) {
    issues.push({
      path: 'recommendedMoves',
      message: `must be at least the solver optimum (${solved.optimalMoves})`,
    });
  }
  if (issues.length > 0) return { status: 'invalid', issues };

  return {
    status: 'valid',
    level,
    optimalMoves: solved.optimalMoves,
    taps: solved.taps,
    nodes: solved.nodes,
  };
}
