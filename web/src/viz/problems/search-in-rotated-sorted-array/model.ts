/** Search in Rotated Sorted Array input and the small helpers its explainer and tracers share. */
import type { ArrayViewState } from '../../engine/schemas/array';
import type { ProblemInput, VisualState } from '../../engine/types';

export type SearchInput = { nums: number[]; target: number };

export function asSearch(input: ProblemInput): SearchInput {
  const nums = Array.isArray(input.nums) ? (input.nums as number[]) : [];
  return { nums: [...nums], target: input.target as number };
}

export type ArrayExtras = Partial<Pick<ArrayViewState, 'pointers' | 'arcs' | 'ranges' | 'folds'>>;

/** The `nums` ArrayView state. Scenario names are not used: §9 gives none for P05 (D-028). */
export function numsPanel(
  nums: readonly number[],
  state: (k: number) => VisualState,
  extras: ArrayExtras = {},
): ArrayViewState {
  return {
    kind: 'array',
    cells: nums.map((value, k) => ({ value, state: state(k) })),
    pointers: extras.pointers ?? [],
    ranges: extras.ranges ?? [],
    arcs: extras.arcs ?? [],
    ...(extras.folds && extras.folds.length > 0 ? { folds: extras.folds } : {}),
  };
}

/** Index where the second ascending run starts (the rotation point), or 0 when the list is one run. */
export function rotationPoint(nums: readonly number[]): number {
  for (let k = 1; k < nums.length; k++) if (nums[k]! < nums[k - 1]!) return k;
  return 0;
}

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "cells 0–2" or "cell 4". */
export const span = (from: number, to: number): string => (from === to ? `cell ${from}` : `cells ${from}–${to}`);

/** Typographic minus for −1 in narration. */
export const show = (v: number): string => (v < 0 ? `−${-v}` : String(v));
