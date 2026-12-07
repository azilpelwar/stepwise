/**
 * Custom input (D-007, §9 P04 "Limits": 0–12 characters, lowercase a–z). §9 gives no message text for P04, so the
 * messages follow the other problems' style (EN-21).
 */
import { chance, mulberry32, pick, randInt } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

export const LIMITS = { s: { minLength: 0, maxLength: 12, chars: ALPHABET } } as const;

export const MESSAGES = {
  chars: 'Use only lowercase letters a to z.',
  length: 'Use at most 12 characters.',
} as const;

export const validateLongestRun: ProblemInputs['validate'] = (input) => {
  const { s } = (input ?? {}) as { s?: unknown };
  if (typeof s !== 'string' || [...s].some((c) => !ALPHABET.includes(c)))
    return { ok: false, errors: { s: MESSAGES.chars } };
  if (s.length > LIMITS.s.maxLength) return { ok: false, errors: { s: MESSAGES.length } };
  return { ok: true };
};

/**
 * A seeded random valid input (EN-13, EN-22): 0–12 letters from a small alphabet (so repeats are common), now and
 * then from the whole alphabet (few or no repeats).
 */
export function randomLongestRun(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  const n = randInt(rng, 0, 12);
  const size = chance(rng, 0.15) ? 26 : randInt(rng, 1, 6);
  const letters = [...ALPHABET.slice(0, size)];
  return { s: Array.from({ length: n }, () => pick(rng, letters)).join('') };
}

export const inputs: ProblemInputs = { limits: LIMITS, validate: validateLongestRun, randomValid: randomLongestRun };
