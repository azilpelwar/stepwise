/**
 * Merge Intervals · sort and sweep (default). Signature "sort, then stretch" (§9 P12, VS-42): panel `timeline`. The
 * bars first `move` into start order (lanes); a sweep line walks them; the current merged bar on the output lane
 * stretches (`value` on its end) to absorb an overlap, or a new merged bar `enter`s after a gap.
 */
import type { Frame, Json, Tracer, VisualState } from '../../engine/types';
import {
  asIntervals,
  barsOf,
  fit,
  intervalNames,
  iv,
  ivList,
  outputOf,
  plural,
  startOrder,
  timelineAxis,
  timelinePanel,
  toJson,
} from './model';

export const SORT_AND_SWEEP_COUNTER = 'intervals read';

export const traceSortAndSweep: Tracer = (input, options) => {
  const intervals = asIntervals(input);
  const n = intervals.length;
  const names = intervalNames(options?.names, intervals);
  const axis = timelineAxis(intervals);
  const order = startOrder(intervals);
  const frames: Frame[] = [];
  const merged: Array<[number, number]> = [];
  let lanes: number[] = intervals.map((_, k) => k);
  let read = 0;
  let keyMoments = 0;

  const vars = (start?: number, end?: number, sorted = false): Frame['vars'] => [
    ['intervals', toJson(sorted ? order.map((k) => intervals[k] as number[]) : intervals)],
    ['merged', toJson(merged)],
    ['start', start ?? '—'],
    ['end', end ?? '—'],
  ];
  const panels = (bar: (k: number) => VisualState, out: (g: number) => VisualState, sweepAt?: number) => ({
    timeline: timelinePanel(axis, barsOf(intervals, bar, names, lanes), outputOf(merged, out), {
      sweep: sweepAt === undefined ? null : { at: sweepAt, label: 'start' },
    }),
  });
  const push = (f: Omit<Frame, 'counter'>) => {
    if (f.keyMoment) keyMoments++;
    frames.push({ ...f, counter: { label: SORT_AND_SWEEP_COUNTER, value: read } });
  };

  push({
    step: 'init',
    narration: 'Start with an empty list called merged. The intervals are still in input order.',
    panels: panels(
      () => 'default',
      () => 'default',
    ),
    vars: vars(),
  });

  const rank = new Array<number>(n);
  order.forEach((k, r) => {
    rank[k] = r;
  });
  lanes = rank;
  push({
    step: 'sort',
    narration:
      n > 1
        ? 'Sort by start: each bar moves to its lane. Now an interval can only overlap the group just before it.'
        : n === 1
          ? 'Sort by start. With one interval the order is already right.'
          : 'Sort by start. There is nothing to sort.',
    panels: panels(
      () => 'default',
      () => 'default',
    ),
    vars: vars(undefined, undefined, true),
  });

  order.forEach((k, r) => {
    const [start, end] = intervals[k] as [number, number];
    read++;
    const bar = (j: number): VisualState => {
      const rj = rank[j] as number;
      return rj < r ? 'done' : rj === r ? 'active' : 'default';
    };
    const last = merged.at(-1);
    const lastG = merged.length - 1;
    const reading = (g: number): VisualState => (g === lastG ? 'compare' : 'done');
    let narration: string;
    if (!last) narration = `Read ${iv([start, end])}. merged is empty, so it starts the first group.`;
    else if (start === last[1])
      narration = `Read ${iv([start, end])}. It starts at ${start}, exactly where the group ends: touching counts as overlap.`;
    else if (start < last[1])
      narration = `Read ${iv([start, end])}. It starts at ${start}, before the group ends at ${last[1]}: they overlap.`;
    else
      narration = `Read ${iv([start, end])}. It starts at ${start}, after the group ends at ${last[1]}: there is a gap.`;
    push({ step: 'loop', narration, panels: panels(bar, reading, start), vars: vars(start, end, true) });

    if (last && start <= last[1]) {
      const before = last[1];
      last[1] = Math.max(last[1], end);
      push({
        step: 'extend',
        narration:
          last[1] > before
            ? `Stretch the group's end from ${before} to ${last[1]}: it is now ${iv(last)}.`
            : `${iv([start, end])} fits inside ${iv(last)}, so the end stays at ${last[1]}.`,
        panels: panels(bar, (g) => (g === lastG ? 'active' : 'done'), start),
        vars: vars(start, end, true),
        keyMoment: { label: 'Overlap: stretch' },
      });
    } else {
      merged.push([start, end]);
      const g = merged.length - 1;
      push({
        step: 'start-new',
        narration:
          g === 0
            ? `Start the first group: merged = ${ivList(merged)}.`
            : `Start a new group ${iv([start, end])} after the gap.`,
        panels: panels(bar, (h) => (h === g ? 'new' : 'done'), start),
        vars: vars(start, end, true),
        ...(g > 0 ? { keyMoment: { label: 'Gap: new interval' } } : {}),
      });
    }
  });

  const result: Json = toJson(merged);
  push({
    step: 'return',
    narration:
      n === 0
        ? 'Nothing to read. Return an empty list.'
        : n === 1
          ? `Return ${ivList(merged)}: a single interval has nothing to merge with.`
          : fit(
              `Return ${ivList(merged)}: after the sort, each of the ${plural(n, 'interval', 'intervals')} was read once.`,
              `Return the ${plural(merged.length, 'merged interval', 'merged intervals')}: after the sort, each interval was read once.`,
            ),
    panels: panels(
      () => 'done',
      () => 'found',
    ),
    vars: vars(undefined, undefined, true),
    ...(keyMoments === 0 ? { keyMoment: { label: 'Nothing to merge' } } : {}),
    result,
  });
  return frames;
};
