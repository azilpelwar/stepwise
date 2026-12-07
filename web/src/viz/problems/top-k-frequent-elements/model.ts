/** Top K Frequent Elements input and the small helpers its explainer and tracers share. */
import type { ArrayViewState } from '../../engine/schemas/array';
import type { HashMapViewState } from '../../engine/schemas/hashmap';
import type { ProblemInput, Scenario, VisualState } from '../../engine/types';
import { namesFor } from '../scenarioNames';

export type TopKInput = { nums: number[]; k: number };

export function asTopK(input: ProblemInput): TopKInput {
  return { nums: [...((input.nums as number[] | undefined) ?? [])], k: (input.k as number | undefined) ?? 0 };
}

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

/** Scenario names per position (names are given by value, e.g. 4 → Pizza). */
export function numsNames(names: Scenario['names'] | undefined, nums: readonly number[]): Array<string | undefined> {
  return namesFor(names, 'nums', nums);
}

/** Name of a value (first position holding it), or undefined. */
export function nameOf(
  nums: readonly number[],
  names: ReadonlyArray<string | undefined>,
  value: number,
): string | undefined {
  const at = nums.indexOf(value);
  return at >= 0 ? names[at] : undefined;
}

/** Counts in first-seen order, as Python dicts and JS Maps iterate. */
export function countValues(nums: readonly number[]): Map<number, number> {
  const count = new Map<number, number>();
  for (const num of nums) count.set(num, (count.get(num) ?? 0) + 1);
  return count;
}

/** The `count` HashMapView: value → times seen, in insertion order. */
export function countPanel(
  count: ReadonlyMap<number, number>,
  state: (num: number) => VisualState,
  nameFor: (num: number) => string | undefined,
): HashMapViewState {
  return {
    kind: 'hashmap',
    columns: ['num', 'count'],
    rows: [...count].map(([key, value]) => {
      const name = nameFor(key);
      return name ? { key, value, state: state(key), name } : { key, value, state: state(key) };
    }),
  };
}

/** "{4: 3, 1: 2}" */
export const mapText = (count: ReadonlyMap<number, number>): string =>
  `{${[...count].map(([k, v]) => `${k}: ${v}`).join(', ')}}`;

/** " (Pizza)" or "" without names (EN-10). */
export const tagName = (name: string | undefined): string => (name ? ` (${name})` : '');

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** "[4, 1]" */
export const listText = (values: readonly number[]): string => `[${values.join(', ')}]`;
