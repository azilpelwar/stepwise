/**
 * Merge Intervals custom input (D-007, §9 P12 "Limits": 1–8 intervals, 0 ≤ start ≤ end ≤ 24, `int[][]` rows editor).
 * §9 gives no message text for P12, so the messages follow the Two Sum style (EN-21, as D-039 for P03).
 */
import { chance, mulberry32, randInt } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

export const LIMITS = {
  intervals: { minLength: 1, maxLength: 8, min: 0, max: 24 },
} as const;

export const MESSAGES = {
  intervalsFormat: 'Each interval needs two whole numbers: a start and an end.',
  intervalsLength: 'Use 1 to 8 intervals.',
  intervalsRange: 'Each start and end must be between 0 and 24.',
  intervalsOrder: 'Each interval must start before or at its end.',
} as const;

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isPair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(isInt);

export const validateMergeIntervals: ProblemInputs['validate'] = (input) => {
  const { intervals } = (input ?? {}) as { intervals?: unknown };
  let error: string | null = null;
  if (!Array.isArray(intervals) || !intervals.every(isPair)) error = MESSAGES.intervalsFormat;
  else if (intervals.length < LIMITS.intervals.minLength || intervals.length > LIMITS.intervals.maxLength)
    error = MESSAGES.intervalsLength;
  else if (
    intervals.some(
      ([s, e]) =>
        s < LIMITS.intervals.min || e < LIMITS.intervals.min || s > LIMITS.intervals.max || e > LIMITS.intervals.max,
    )
  ) {
    error = MESSAGES.intervalsRange;
  } else if (intervals.some(([s, e]) => s > e)) error = MESSAGES.intervalsOrder;
  return error ? { ok: false, errors: { intervals: error } } : { ok: true };
};

/**
 * A seeded random valid input (EN-13, EN-22): same seed → same input. Mixes a narrow range (many overlaps), the full
 * 0…24 range (gaps), single-point intervals, and intervals that start exactly where the previous one ended.
 */
export function randomMergeIntervals(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  const n = randInt(rng, 1, 8);
  const top = chance(rng, 0.4) ? 10 : 24;
  const intervals: number[][] = [];
  for (let k = 0; k < n; k++) {
    const prev = intervals[k - 1];
    const start = prev && chance(rng, 0.2) ? (prev[1] as number) : randInt(rng, 0, top);
    const len = chance(rng, 0.15) ? 0 : randInt(rng, 1, 6);
    intervals.push([start, Math.min(24, start + len)]);
  }
  return { intervals };
}

export const inputs: ProblemInputs = {
  limits: LIMITS,
  validate: validateMergeIntervals,
  randomValid: randomMergeIntervals,
};
