/** Two Sum input and the small helpers its explainer and tracers share. */
import type { ArrayViewState } from '../../engine/schemas/array';
import type { ProblemInput, Scenario, VisualState } from '../../engine/types';
import { namesFor } from '../scenarioNames';

export type TwoSumInput = { nums: number[]; target: number };

export function asTwoSum(input: ProblemInput): TwoSumInput {
  return { nums: [...(input.nums as number[])], target: input.target as number };
}

/** Negative numbers in parentheses inside an equation: "13 − (-3)". */
export const par = (v: number): string => (v < 0 ? `(${v})` : String(v));

export type ArrayExtras = Partial<Pick<ArrayViewState, 'pointers' | 'arcs' | 'ranges'>>;

/** The `nums` ArrayView state: one cell per number with its state and scenario name. */
export function numsPanel(
  nums: readonly number[],
  state: (k: number) => VisualState,
  names: ReadonlyArray<string | undefined>,
  extras: ArrayExtras = {},
): ArrayViewState {
  return {
    kind: 'array',
    cells: nums.map((value, k) => {
      const name = names[k];
      return name ? { value, state: state(k), name } : { value, state: state(k) };
    }),
    pointers: extras.pointers ?? [],
    ranges: extras.ranges ?? [],
    arcs: extras.arcs ?? [],
  };
}

export function numsNames(names: Scenario['names'] | undefined, nums: readonly number[]): Array<string | undefined> {
  return namesFor(names, 'nums', nums);
}

/** " (Notebook)" or "" without names (EN-10). */
export const tagName = (name: string | undefined): string => (name ? ` (${name})` : '');

/** The first pair (i < j) adding up to target, or null. */
export function firstPair(nums: readonly number[], target: number): [number, number] | null {
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) if (nums[i]! + nums[j]! === target) return [i, j];
  }
  return null;
}

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
