/**
 * Top K Frequent custom input (D-007, §9 P13 "Limits", EN-21): length 1–12, values 0…20, 1 ≤ k ≤ number of distinct
 * values, and the top k must be unique. The tie message is §9's verbatim; the others follow Two Sum's wording.
 */
import { chance, intArray, mulberry32, pick, randInt } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

export const LIMITS = {
  nums: { minLength: 1, maxLength: 12, min: 0, max: 20 },
  k: { min: 1, max: 12 },
} as const;

export const MESSAGES = {
  numsFormat: 'Use whole numbers separated by commas.',
  numsLength: 'Use 1 to 12 numbers.',
  numsRange: 'Each value must be between 0 and 20.',
  k: 'k must be a whole number from 1 to the number of distinct values.',
  tie: 'The top k values must be clear: no tie at position k',
} as const;

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Counts sorted from most to least frequent. */
export function sortedCounts(nums: readonly number[]): number[] {
  const count = new Map<number, number>();
  for (const v of nums) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count.values()].sort((a, b) => b - a);
}

/** true when the k-th highest count is strictly above the next one (or there is no next one). */
export function topKIsClear(nums: readonly number[], k: number): boolean {
  const c = sortedCounts(nums);
  return k >= c.length || (c[k - 1] as number) > (c[k] as number);
}

export const validateTopK: ProblemInputs['validate'] = (input) => {
  const errors: Record<string, string> = {};
  const { nums, k } = (input ?? {}) as { nums?: unknown; k?: unknown };
  let numsOk = false;
  if (!Array.isArray(nums) || !nums.every(isInt)) errors.nums = MESSAGES.numsFormat;
  else if (nums.length < LIMITS.nums.minLength || nums.length > LIMITS.nums.maxLength)
    errors.nums = MESSAGES.numsLength;
  else if (nums.some((v) => v < LIMITS.nums.min || v > LIMITS.nums.max)) errors.nums = MESSAGES.numsRange;
  else numsOk = true;
  const distinct = numsOk ? new Set(nums as number[]).size : LIMITS.k.max;
  if (!isInt(k) || k < LIMITS.k.min || k > distinct) errors.k = MESSAGES.k;
  else if (numsOk && !topKIsClear(nums as number[], k)) errors.k = MESSAGES.tie;
  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, errors };
};

/** A seeded random valid input (EN-13, EN-22): same seed → same input. */
export function randomTopK(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  const n = randInt(rng, 1, 12);
  // Usually a narrow range, so values repeat and counts differ.
  const span = chance(rng, 0.7) ? randInt(rng, 1, 5) : 20;
  const lo = randInt(rng, 0, 20 - span);
  const nums = intArray(rng, n, lo, lo + span);
  const distinct = new Set(nums).size;
  const ks = Array.from({ length: distinct }, (_, i) => i + 1).filter((k) => topKIsClear(nums, k));
  return { nums, k: pick(rng, ks) };
}

export const inputs: ProblemInputs = { limits: LIMITS, validate: validateTopK, randomValid: randomTopK };
