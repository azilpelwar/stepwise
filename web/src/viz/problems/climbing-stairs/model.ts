/** Climbing Stairs input and the helpers its explainer and tracers share. */
import type { DPArrow, DPCell, DPPath, DPTableViewState, DPTag } from '../../engine/schemas/dp';
import type { ProblemInput, VisualState } from '../../engine/types';

export type StairsInput = { n: number };

export function asStairs(input: ProblemInput): StairsInput {
  return { n: input.n as number };
}

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Column labels of the staircase: the ground, then steps 1..n. */
export function stairLabels(n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => (i === 0 ? 'ground' : String(i)));
}

export type StairsExtras = { arrows?: DPArrow[]; paths?: DPPath[]; tags?: DPTag[] };

/** The `stairs` panel: one DPTableView row drawn as a staircase, ground (step 0) to step n. */
export function stairsPanel(
  n: number,
  value: (i: number) => number | null,
  state: (i: number) => VisualState,
  extras: StairsExtras = {},
): DPTableViewState {
  const cells: DPCell[] = Array.from({ length: n + 1 }, (_, i) => ({ value: value(i), state: state(i) }));
  return {
    kind: 'dp',
    mode: 'stairs',
    rows: [{ cells }],
    colLabels: stairLabels(n),
    arrows: extras.arrows ?? [],
    paths: extras.paths ?? [],
    tags: extras.tags ?? [],
  };
}

/** Cell id of step i on the staircase (one row). */
export const stepId = (i: number): string => `0,${i}`;

/** Every ordered sequence of 1-step and 2-step moves that adds up to n, 1s first. */
export function climbSequences(n: number): number[][] {
  if (n === 0) return [[]];
  if (n < 0) return [];
  return [...climbSequences(n - 1).map((s) => [1, ...s]), ...climbSequences(n - 2).map((s) => [2, ...s])];
}

/** Steps visited by a sequence, starting on the ground: [1, 2, 1] → [0, 1, 3, 4]. */
export function visitedSteps(seq: readonly number[]): number[] {
  const out = [0];
  for (const m of seq) out.push(out[out.length - 1]! + m);
  return out;
}

/** Number of loop fills of the bottom-up approach (steps 2..n): the comparison bars' optimal side. */
export const bottomUpFills = (n: number): number => Math.max(0, n - 1);
