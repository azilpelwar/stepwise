/** Merge Intervals input and the helpers its explainer and tracers share. */
import type { TimelineBar, TimelineEvent, TimelineOutputBar, TimelineViewState } from '../../engine/schemas/timeline';
import type { Json, ProblemInput, Scenario, VisualState } from '../../engine/types';
import { namesFor } from '../scenarioNames';

export type Interval = [number, number];

export function asIntervals(input: ProblemInput): Interval[] {
  const raw = Array.isArray(input.intervals) ? (input.intervals as Json[]) : [];
  return raw.map((pair) => {
    const [s, e] = pair as number[];
    return [s as number, e as number];
  });
}

export function intervalNames(
  names: Scenario['names'] | undefined,
  intervals: readonly Interval[],
): Array<string | undefined> {
  return namesFor(names, 'intervals', intervals as unknown as Json[]);
}

/** The visible number line: one unit of air on each side, never below 0 for non-negative input. */
export function timelineAxis(intervals: readonly Interval[]): TimelineViewState['axis'] {
  if (intervals.length === 0) return { min: 0, max: 1 };
  const lo = Math.min(...intervals.map(([s]) => s));
  const hi = Math.max(...intervals.map(([, e]) => e));
  return { min: lo >= 0 ? Math.max(0, lo - 1) : lo - 1, max: hi + 1 };
}

/** "[9, 11]". */
export const iv = ([s, e]: readonly [number, number] | readonly number[]): string => `[${s}, ${e}]`;

/** "[[9, 12], [14, 17]]". */
export const ivList = (list: ReadonlyArray<readonly number[]>): string => `[${list.map((x) => iv(x)).join(', ')}]`;

/** Intervals as plain JSON (copies). */
export const toJson = (list: ReadonlyArray<readonly number[]>): number[][] =>
  list.map((x) => [x[0] as number, x[1] as number]);

/** The long narration when it fits in 140 characters, else the short one (FR-42). */
export const fit = (long: string, short: string): string => (long.length <= 140 ? long : short);

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Input bars, each on its lane (`lanes[k]`, default: input order). */
export function barsOf(
  intervals: readonly Interval[],
  state: (k: number) => VisualState,
  names: ReadonlyArray<string | undefined>,
  lanes?: readonly number[],
): TimelineBar[] {
  return intervals.map(([start, end], k) => {
    const name = names[k];
    const bar: TimelineBar = { id: String(k), start, end, state: state(k), lane: lanes?.[k] ?? k };
    return name ? { ...bar, name } : bar;
  });
}

export const outputId = (g: number): string => `m${g}`;

export function outputOf(
  merged: ReadonlyArray<readonly number[]>,
  state: (g: number) => VisualState,
): TimelineOutputBar[] {
  return merged.map((m, g) => ({ id: outputId(g), start: m[0] as number, end: m[1] as number, state: state(g) }));
}

export function timelinePanel(
  axis: TimelineViewState['axis'],
  bars: TimelineBar[],
  output: TimelineOutputBar[],
  extras: { sweep?: TimelineViewState['sweep']; events?: TimelineEvent[] } = {},
): TimelineViewState {
  return {
    kind: 'timeline',
    axis,
    bars,
    output,
    sweep: extras.sweep ?? null,
    ...(extras.events ? { events: extras.events } : {}),
  };
}

/** Indices of `intervals` in order of start (stable, as Python's and JavaScript's sorts). */
export function startOrder(intervals: readonly Interval[]): number[] {
  return intervals
    .map((_, k) => k)
    .sort((a, b) => (intervals[a]?.[0] as number) - (intervals[b]?.[0] as number) || a - b);
}

/** Groups of input indices that merge together, in output order, with the merged interval of each. */
export function mergeGroups(intervals: readonly Interval[]): Array<{ members: number[]; span: Interval }> {
  const groups: Array<{ members: number[]; span: Interval }> = [];
  for (const k of startOrder(intervals)) {
    const [s, e] = intervals[k] as Interval;
    const last = groups.at(-1);
    if (last && s <= last.span[1]) {
      last.members.push(k);
      last.span[1] = Math.max(last.span[1], e);
    } else {
      groups.push({ members: [k], span: [s, e] });
    }
  }
  return groups;
}
