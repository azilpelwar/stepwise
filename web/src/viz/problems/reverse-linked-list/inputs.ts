/**
 * Reverse Linked List custom input (D-007, §9 P06 "Limits: 0–8 nodes, values 0…99", EN-21). §9 names no further
 * guarantee; the messages follow Two Sum's wording.
 */
import { intArray, mulberry32, randInt } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

export const LIMITS = {
  head: { minLength: 0, maxLength: 8, min: 0, max: 99 },
} as const;

export const MESSAGES = {
  headFormat: 'Use whole numbers separated by commas.',
  headLength: 'Use 0 to 8 numbers.',
  headRange: 'Each value must be between 0 and 99.',
} as const;

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

export const validateReverse: ProblemInputs['validate'] = (input) => {
  const { head } = (input ?? {}) as { head?: unknown };
  let error: string | null = null;
  if (!Array.isArray(head) || !head.every(isInt)) error = MESSAGES.headFormat;
  else if (head.length < LIMITS.head.minLength || head.length > LIMITS.head.maxLength) error = MESSAGES.headLength;
  else if (head.some((v) => v < LIMITS.head.min || v > LIMITS.head.max)) error = MESSAGES.headRange;
  return error === null ? { ok: true } : { ok: false, errors: { head: error } };
};

/** A seeded random valid input (EN-13, EN-22): 0–8 values in 0…99, repeats allowed. */
export function randomReverse(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  const n = randInt(rng, 0, LIMITS.head.maxLength);
  return { head: intArray(rng, n, LIMITS.head.min, LIMITS.head.max) };
}

export const inputs: ProblemInputs = { limits: LIMITS, validate: validateReverse, randomValid: randomReverse };
