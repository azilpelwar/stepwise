/**
 * Custom input (D-007, §9 P05 "Limits", EN-21): length 1–12, distinct values −99…99 forming a sorted list rotated at
 * most once, target −99…99. The rotation message is §9's verbatim; the others follow Two Sum's wording.
 */
import { chance, distinctInts, mulberry32, pick, randInt } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

export const LIMITS = {
  nums: { minLength: 1, maxLength: 12, min: -99, max: 99 },
  target: { min: -99, max: 99 },
} as const;

export const MESSAGES = {
  numsFormat: 'Use whole numbers separated by commas.',
  numsLength: 'Use 1 to 12 numbers.',
  numsRange: 'Each value must be between −99 and 99.',
  target: 'Target must be a whole number between −99 and 99.',
  rotated: 'Values must be distinct and form a sorted list rotated once',
} as const;

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Distinct values that read as one ascending run, or two where the second ends below the first's start. */
export function isRotatedSorted(nums: readonly number[]): boolean {
  if (new Set(nums).size !== nums.length) return false;
  let drops = 0;
  for (let k = 1; k < nums.length; k++) if (nums[k]! < nums[k - 1]!) drops++;
  if (drops === 0) return true;
  return drops === 1 && nums[nums.length - 1]! < nums[0]!;
}

export const validateSearch: ProblemInputs['validate'] = (input) => {
  const errors: Record<string, string> = {};
  const { nums, target } = (input ?? {}) as { nums?: unknown; target?: unknown };
  if (!Array.isArray(nums) || !nums.every(isInt)) errors.nums = MESSAGES.numsFormat;
  else if (nums.length < LIMITS.nums.minLength || nums.length > LIMITS.nums.maxLength)
    errors.nums = MESSAGES.numsLength;
  else if (nums.some((v) => v < LIMITS.nums.min || v > LIMITS.nums.max)) errors.nums = MESSAGES.numsRange;
  else if (!isRotatedSorted(nums)) errors.nums = MESSAGES.rotated;
  if (!(isInt(target) && target >= LIMITS.target.min && target <= LIMITS.target.max)) errors.target = MESSAGES.target;
  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, errors };
};

/** A seeded random valid input (EN-13, EN-22): same seed → same input. About 70% contain the target. */
export function randomSearch(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  const n = randInt(rng, 1, 12);
  const span = chance(rng, 0.3) ? 20 : 99;
  const sorted = distinctInts(rng, n, -span, span).sort((a, b) => a - b);
  const k = randInt(rng, 0, n - 1);
  const nums = [...sorted.slice(k), ...sorted.slice(0, k)];
  const target = chance(rng, 0.7) ? pick(rng, nums) : randInt(rng, -99, 99);
  return { nums, target };
}

export const inputs: ProblemInputs = { limits: LIMITS, validate: validateSearch, randomValid: randomSearch };
