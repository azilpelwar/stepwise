/**
 * Two Sum custom input (D-007, §9 P01 "Limits", EN-21): length 2–12, values −99…99, target −198…198, exactly one
 * valid pair. Messages are the prototype's; the pair message is §9's verbatim.
 */
import { chance, intArray, mulberry32, randInt, type Rng } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

export const LIMITS = {
  nums: { minLength: 2, maxLength: 12, min: -99, max: 99 },
  target: { min: -198, max: 198 },
} as const;

export const MESSAGES = {
  numsFormat: 'Use whole numbers separated by commas.',
  numsLength: 'Use 2 to 12 numbers.',
  numsRange: 'Each value must be between −99 and 99.',
  target: 'Target must be a whole number between −198 and 198.',
  onePair: 'Input must have exactly one pair that adds up to the target',
} as const;

/** Number of pairs (i < j) adding up to target. */
export function countPairs(nums: readonly number[], target: number): number {
  let count = 0;
  for (let i = 0; i < nums.length; i++)
    for (let j = i + 1; j < nums.length; j++) if (nums[i]! + nums[j]! === target) count++;
  return count;
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

export const validateTwoSum: ProblemInputs['validate'] = (input) => {
  const errors: Record<string, string> = {};
  const { nums, target } = (input ?? {}) as { nums?: unknown; target?: unknown };
  let numsOk = false;
  if (!Array.isArray(nums) || !nums.every(isInt)) errors.nums = MESSAGES.numsFormat;
  else if (nums.length < LIMITS.nums.minLength || nums.length > LIMITS.nums.maxLength)
    errors.nums = MESSAGES.numsLength;
  else if (nums.some((v) => v < LIMITS.nums.min || v > LIMITS.nums.max)) errors.nums = MESSAGES.numsRange;
  else numsOk = true;
  const targetOk = isInt(target) && target >= LIMITS.target.min && target <= LIMITS.target.max;
  if (!targetOk) errors.target = MESSAGES.target;
  if (numsOk && targetOk && countPairs(nums as number[], target) !== 1) errors.nums = MESSAGES.onePair;
  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, errors };
};

function attempt(rng: Rng): ProblemInput | null {
  const n = randInt(rng, 2, 12);
  // Sometimes a narrow range, so duplicates (and inserts of a known key) are exercised.
  const span = chance(rng, 0.3) ? 9 : 99;
  const nums = intArray(rng, n, -span, span);
  const p = randInt(rng, 0, n - 1);
  let q = randInt(rng, 0, n - 2);
  if (q >= p) q++;
  const target = nums[p]! + nums[q]!;
  return countPairs(nums, target) === 1 ? { nums, target } : null;
}

/** A seeded random valid input (EN-13, EN-22): same seed → same input. */
export function randomTwoSum(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  for (let k = 0; k < 500; k++) {
    const input = attempt(rng);
    if (input) return input;
  }
  return { nums: [1, 2], target: 3 };
}

export const inputs: ProblemInputs = { limits: LIMITS, validate: validateTwoSum, randomValid: randomTwoSum };
