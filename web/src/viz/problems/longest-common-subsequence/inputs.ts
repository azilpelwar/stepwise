/**
 * Longest Common Subsequence custom input (D-007, §9 P11 "Limits", EN-21): each string 0–8 lowercase letters. §9
 * gives no message text, so the messages follow the other problems' style (D-039).
 */
import { chance, mulberry32, pick, randInt, type Rng } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

export const LIMITS = {
  text1: { minLength: 0, maxLength: 8, chars: LETTERS },
  text2: { minLength: 0, maxLength: 8, chars: LETTERS },
} as const;

export const MESSAGES = {
  chars: 'Use only lowercase letters a to z.',
  length: 'Use at most 8 letters.',
} as const;

function check(value: unknown): string | null {
  if (typeof value !== 'string' || [...value].some((c) => !LETTERS.includes(c))) return MESSAGES.chars;
  if (value.length > 8) return MESSAGES.length;
  return null;
}

export const validateLcs: ProblemInputs['validate'] = (input) => {
  const { text1, text2 } = (input ?? {}) as { text1?: unknown; text2?: unknown };
  const errors: Record<string, string> = {};
  const e1 = check(text1);
  const e2 = check(text2);
  if (e1) errors.text1 = e1;
  if (e2) errors.text2 = e2;
  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, errors };
};

/** A word of `length` letters from the first `k` letters of the alphabet (small k gives many matches). */
function word(rng: Rng, length: number, k: number): string {
  return Array.from({ length }, () => pick(rng, [...LETTERS.slice(0, k)])).join('');
}

/** A seeded random valid input (EN-13, EN-22): same seed → same input. Mostly small alphabets, sometimes empty. */
export function randomLcs(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  const k = chance(rng, 0.2) ? 26 : randInt(rng, 2, 5);
  const len = () => (chance(rng, 0.08) ? 0 : randInt(rng, 1, 8));
  return { text1: word(rng, len(), k), text2: word(rng, len(), k) };
}

export const inputs: ProblemInputs = { limits: LIMITS, validate: validateLcs, randomValid: randomLcs };
