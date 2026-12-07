/**
 * Custom input (D-007, §9 P03 "Limits": length 1–12, prices 0…99). §9 gives no message text for P03, so the
 * messages follow the Two Sum style (EN-21).
 */
import { chance, intArray, mulberry32, randInt } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

export const LIMITS = {
  prices: { minLength: 1, maxLength: 12, min: 0, max: 99 },
} as const;

export const MESSAGES = {
  pricesFormat: 'Use whole numbers separated by commas.',
  pricesLength: 'Use 1 to 12 prices.',
  pricesRange: 'Each price must be between 0 and 99.',
} as const;

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

export const validateStock: ProblemInputs['validate'] = (input) => {
  const { prices } = (input ?? {}) as { prices?: unknown };
  let error: string | null = null;
  if (!Array.isArray(prices) || !prices.every(isInt)) error = MESSAGES.pricesFormat;
  else if (prices.length < LIMITS.prices.minLength || prices.length > LIMITS.prices.maxLength)
    error = MESSAGES.pricesLength;
  else if (prices.some((v) => v < LIMITS.prices.min || v > LIMITS.prices.max)) error = MESSAGES.pricesRange;
  return error ? { ok: false, errors: { prices: error } } : { ok: true };
};

/** A seeded random valid input (EN-13, EN-22): same seed → same input. Mixes wide, narrow and falling series. */
export function randomStock(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  const n = randInt(rng, 1, 12);
  const narrow = chance(rng, 0.3);
  const prices = intArray(rng, n, 0, narrow ? 9 : 99);
  if (chance(rng, 0.15)) prices.sort((a, b) => b - a);
  return { prices };
}

export const inputs: ProblemInputs = { limits: LIMITS, validate: validateStock, randomValid: randomStock };
