/**
 * Valid Parentheses custom input (D-007, §9 P02 "Limits", EN-21): 0–16 characters from ( ) [ ] { }. The character
 * message is §9's verbatim; the length message follows the other problems' style.
 */
import { chance, mulberry32, pick, randInt, type Rng } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

export const LIMITS = { s: { minLength: 0, maxLength: 16, chars: '()[]{}' } } as const;

export const MESSAGES = {
  chars: 'Use only the characters ( ) [ ] { }',
  length: 'Use at most 16 characters.',
} as const;

export const validateValidParentheses: ProblemInputs['validate'] = (input) => {
  const { s } = (input ?? {}) as { s?: unknown };
  if (typeof s !== 'string' || [...s].some((c) => !LIMITS.s.chars.includes(c)))
    return { ok: false, errors: { s: MESSAGES.chars } };
  if (s.length > LIMITS.s.maxLength) return { ok: false, errors: { s: MESSAGES.length } };
  return { ok: true };
};

const OPEN = ['(', '[', '{'] as const;
const CLOSE: Readonly<Record<string, string>> = { '(': ')', '[': ']', '{': '}' };

/** A balanced string of `pairs` pairs with random nesting. */
function balanced(rng: Rng, pairs: number): string {
  let out = '';
  const open: string[] = [];
  let left = pairs;
  while (left > 0 || open.length > 0) {
    if (left > 0 && (open.length === 0 || chance(rng, 0.5))) {
      const o = pick(rng, OPEN);
      open.push(o);
      out += o;
      left--;
    } else {
      out += CLOSE[open.pop()!]!;
    }
  }
  return out;
}

/** A seeded random valid input (EN-13, EN-22): balanced strings, near misses and random brackets, 0–16 long. */
export function randomValidParentheses(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  const roll = rng();
  if (roll < 0.35) return { s: balanced(rng, randInt(rng, 0, 8)) };
  if (roll < 0.7) {
    // A near miss: a balanced string with one character changed, dropped or added.
    const chars = [...balanced(rng, randInt(rng, 1, 7))];
    const k = randInt(rng, 0, chars.length - 1);
    const how = randInt(rng, 0, 2);
    if (how === 0) chars[k] = pick(rng, [...'()[]{}']);
    else if (how === 1) chars.splice(k, 1);
    else chars.splice(k, 0, pick(rng, [...'()[]{}']));
    return { s: chars.join('').slice(0, 16) };
  }
  const n = randInt(rng, 0, 16);
  return { s: Array.from({ length: n }, () => pick(rng, [...'()[]{}'])).join('') };
}

export const inputs: ProblemInputs = {
  limits: LIMITS,
  validate: validateValidParentheses,
  randomValid: randomValidParentheses,
};
