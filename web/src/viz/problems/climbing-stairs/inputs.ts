/**
 * Climbing Stairs custom input (D-007, §9 P10 "Limits", EN-21): n is a whole number from 1 to 8 for every approach,
 * so the recursion tree stays legible.
 */
import { mulberry32, randInt } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

export const LIMITS = { n: { min: 1, max: 8 } } as const;

export const MESSAGES = {
  n: 'n must be a whole number from 1 to 8.',
} as const;

export const validateClimbingStairs: ProblemInputs['validate'] = (input) => {
  const { n } = (input ?? {}) as { n?: unknown };
  const ok = typeof n === 'number' && Number.isInteger(n) && n >= LIMITS.n.min && n <= LIMITS.n.max;
  return ok ? { ok: true } : { ok: false, errors: { n: MESSAGES.n } };
};

/** A seeded random valid input (EN-13, EN-22): same seed → same input. */
export function randomClimbingStairs(seed: number): ProblemInput {
  return { n: randInt(mulberry32(seed), LIMITS.n.min, LIMITS.n.max) };
}

export const inputs: ProblemInputs = {
  limits: LIMITS,
  validate: validateClimbingStairs,
  randomValid: randomClimbingStairs,
};
