/**
 * Number of Islands custom input (D-007, §9 P08 "Limits: 1–8 rows, 1–8 columns, cells 0/1", EN-21). The grid editor
 * (§7.5) gives rows as strings of "0"/"1" (the content format). §9 names no further guarantee; the messages follow
 * the other problems' wording (D-039).
 */
import { mulberry32, randInt } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

/** `maxLength` is the most rows and the most columns (the grid editor's steppers read it). */
export const LIMITS = {
  grid: { minLength: 1, maxLength: 8 },
} as const;

export const MESSAGES = {
  gridFormat: 'Use a grid of 0s and 1s.',
  gridRows: 'Use 1 to 8 rows.',
  gridCols: 'Use 1 to 8 columns.',
  gridShape: 'Every row must have the same number of columns.',
} as const;

export const validateIslands: ProblemInputs['validate'] = (input) => {
  const { grid } = (input ?? {}) as { grid?: unknown };
  let error: string | null = null;
  if (!Array.isArray(grid) || !grid.every((row) => typeof row === 'string' && /^[01]*$/.test(row)))
    error = MESSAGES.gridFormat;
  else if (grid.length < LIMITS.grid.minLength || grid.length > LIMITS.grid.maxLength) error = MESSAGES.gridRows;
  else {
    const rows = grid as string[];
    const cols = rows[0]?.length ?? 0;
    if (cols < LIMITS.grid.minLength || cols > LIMITS.grid.maxLength) error = MESSAGES.gridCols;
    else if (rows.some((row) => row.length !== cols)) error = MESSAGES.gridShape;
  }
  return error === null ? { ok: true } : { ok: false, errors: { grid: error } };
};

/**
 * A seeded random valid input (EN-13, EN-22): 1–8 rows × 1–8 columns; the land share varies per seed (from almost
 * none to almost all), so maps range from open sea to one big island.
 */
export function randomIslands(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  const rows = randInt(rng, 1, LIMITS.grid.maxLength);
  const cols = randInt(rng, 1, LIMITS.grid.maxLength);
  const share = randInt(rng, 0, 10) / 10;
  const grid = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => (rng() < share ? '1' : '0')).join(''),
  );
  return { grid };
}

export const inputs: ProblemInputs = { limits: LIMITS, validate: validateIslands, randomValid: randomIslands };
