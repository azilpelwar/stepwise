/** Reverse Linked List input and the helpers its explainer and tracers share. */
import type { LinkedListViewState, ListNodeState } from '../../engine/schemas/list';
import type { ProblemInput, Scenario, VisualState } from '../../engine/types';
import { namesFor } from '../scenarioNames';

export type ReverseInput = { head: number[] };

export function asReverse(input: ProblemInput): ReverseInput {
  return { head: [...((input.head as number[] | undefined) ?? [])] };
}

export function headNames(names: Scenario['names'] | undefined, values: readonly number[]): Array<string | undefined> {
  return namesFor(names, 'head', values);
}

/** Node id of position k (positions never move; only arrows do). */
export const nodeId = (k: number): string => `n${k}`;

/** " (Typed)" or "" without names (EN-10). */
export const tagName = (name: string | undefined): string => (name ? ` (${name})` : '');

/** "Typed (1)" with names, "node 1" without (EN-10). */
export const nodeLabel = (value: number, name: string | undefined): string =>
  name ? `${name} (${value})` : `node ${value}`;

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export type ListExtras = Partial<Pick<LinkedListViewState, 'pointers' | 'ranges' | 'preview'>>;

/**
 * The `list` panel. `next[k]` is the position node k points to (null for null); `nullAt[k]` overrides where a
 * null arrow is drawn.
 */
export function listPanel(
  values: readonly number[],
  next: ReadonlyArray<number | null>,
  state: (k: number) => VisualState,
  names: ReadonlyArray<string | undefined>,
  extras: ListExtras = {},
  nullAt: ReadonlyArray<ListNodeState['nullAt'] | undefined> = [],
): LinkedListViewState {
  return {
    kind: 'list',
    nullStart: true,
    nodes: values.map((value, k) => {
      const to = next[k];
      const node: ListNodeState = {
        id: nodeId(k),
        value,
        state: state(k),
        next: to === null || to === undefined ? null : nodeId(to),
      };
      const name = names[k];
      if (name) node.name = name;
      const side = nullAt[k];
      if (node.next === null && side) node.nullAt = side;
      return node;
    }),
    pointers: extras.pointers ?? [],
    ranges: extras.ranges ?? [],
    ...(extras.preview ? { preview: extras.preview } : {}),
  };
}

/** Original arrows: k → k + 1, the last → null. */
export function forwardNext(n: number): Array<number | null> {
  return Array.from({ length: n }, (_, k) => (k + 1 < n ? k + 1 : null));
}

/** Reversed arrows: k → k − 1, the first → null. */
export function reversedNext(n: number): Array<number | null> {
  return Array.from({ length: n }, (_, k) => (k > 0 ? k - 1 : null));
}

/** "4 → 3 → 2 → 1 → null". */
export function chain(values: readonly (number | string)[]): string {
  return [...values.map(String), 'null'].join(' → ');
}
