/**
 * Course Schedule custom input (D-007, §9 P09 "Limits: 1–8 courses, 0–12 prerequisite pairs, no duplicates, no
 * self-loops", EN-21). §9 gives no message text; the messages follow Two Sum's wording (D-039).
 */
import { mulberry32, randInt, shuffle } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

export const LIMITS = {
  numCourses: { min: 1, max: 8 },
  prerequisites: { minLength: 0, maxLength: 12, min: 0, max: 7 },
} as const;

export const MESSAGES = {
  numCourses: 'numCourses must be a whole number from 1 to 8.',
  pairsFormat: 'Each prerequisite must be a pair of whole numbers [course, before].',
  pairsSize: 'Use 0 to 12 prerequisite pairs.',
  pairsRange: (n: number) =>
    n === 1 ? 'With 1 course, the only course number is 0.' : `Course numbers must be from 0 to ${n - 1}.`,
  selfLoop: 'A course cannot be its own prerequisite.',
  duplicate: 'Each prerequisite pair may appear only once.',
} as const;

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

export const validateCourses: ProblemInputs['validate'] = (input) => {
  const { numCourses, prerequisites } = (input ?? {}) as { numCourses?: unknown; prerequisites?: unknown };
  const errors: Record<string, string> = {};
  const nOk = isInt(numCourses) && numCourses >= LIMITS.numCourses.min && numCourses <= LIMITS.numCourses.max;
  if (!nOk) errors.numCourses = MESSAGES.numCourses;
  if (
    !Array.isArray(prerequisites) ||
    !prerequisites.every((p) => Array.isArray(p) && p.length === 2 && p.every(isInt))
  ) {
    errors.prerequisites = MESSAGES.pairsFormat;
  } else if (prerequisites.length > LIMITS.prerequisites.maxLength) {
    errors.prerequisites = MESSAGES.pairsSize;
  } else if (nOk) {
    const n = numCourses as number;
    const pairs = prerequisites as Array<[number, number]>;
    const seen = new Set<string>();
    for (const [a, b] of pairs) {
      if (a < 0 || b < 0 || a >= n || b >= n) {
        errors.prerequisites = MESSAGES.pairsRange(n);
        break;
      }
      if (a === b) {
        errors.prerequisites = MESSAGES.selfLoop;
        break;
      }
      const key = `${a},${b}`;
      if (seen.has(key)) {
        errors.prerequisites = MESSAGES.duplicate;
        break;
      }
      seen.add(key);
    }
  }
  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, errors };
};

/**
 * A seeded random valid input (EN-13, EN-22): 1–8 courses, 0–12 distinct pairs, no self-loops. Half the inputs
 * only use arrows that follow a hidden order (always finishable); the rest use any pairs (often a cycle).
 */
export function randomCourses(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  const n = randInt(rng, LIMITS.numCourses.min, LIMITS.numCourses.max);
  const acyclic = randInt(rng, 0, 1) === 0;
  const rank = shuffle(
    rng,
    Array.from({ length: n }, (_, k) => k),
  );
  const all: Array<[number, number]> = [];
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      if (a === b) continue;
      // [a, b]: b before a. Acyclic inputs only allow b earlier than a in the hidden order.
      if (acyclic && rank.indexOf(b) > rank.indexOf(a)) continue;
      all.push([a, b]);
    }
  }
  const m = randInt(rng, 0, Math.min(LIMITS.prerequisites.maxLength, all.length));
  return { numCourses: n, prerequisites: shuffle(rng, all).slice(0, m) };
}

export const inputs: ProblemInputs = { limits: LIMITS, validate: validateCourses, randomValid: randomCourses };
