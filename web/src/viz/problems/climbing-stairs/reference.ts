/**
 * Independent Climbing Stairs reference (EN-22): counts move sequences by dynamic programming over "moves still to
 * place" with exact integer arithmetic. Shares no code with the tracers.
 */
import type { Reference } from '../../engine/types';

export const referenceClimbingStairs: Reference = (input) => {
  const n = input.n as number;
  const count = new Array<number>(n + 1).fill(0);
  count[n] = 1;
  for (let at = n; at > 0; at--) {
    for (const move of [1, 2]) if (at - move >= 0) count[at - move]! += count[at]!;
  }
  return count[0]!;
};
