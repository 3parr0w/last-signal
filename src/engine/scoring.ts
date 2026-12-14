export type Stars = 1 | 2 | 3;

/**
 * Star thresholds from the design plan:
 *  3 stars — at or under the optimal tap count
 *  2 stars — at or under the recommended move limit
 *  1 star  — any completion
 *
 * The optimal check comes first on purpose: if inconsistent level data ever passes
 * `recommended < optimal`, a genuinely optimal run still earns 3 stars. The level
 * validator (T2.1) rejects such data anyway (D-14).
 */
export function calculateStars(moves: number, recommended: number, optimal: number): Stars {
  if (moves <= optimal) return 3;
  if (moves <= recommended) return 2;
  return 1;
}
