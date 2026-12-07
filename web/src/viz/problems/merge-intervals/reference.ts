/**
 * Independent Merge Intervals reference (EN-22): paints each interval onto doubled coordinates (so a touching pair
 * shares a painted point while a gap of one unit leaves an unpainted one), then reads the painted runs back.
 * Shares no code with the tracers.
 */
import type { Reference } from '../../engine/types';

export const referenceMergeIntervals: Reference = (input) => {
  const intervals = (input.intervals as number[][]) ?? [];
  if (intervals.length === 0) return [];
  const lo = Math.min(...intervals.map((x) => x[0] as number));
  const hi = Math.max(...intervals.map((x) => x[1] as number));
  const painted = new Array<boolean>(2 * (hi - lo) + 1).fill(false);
  for (const [s, e] of intervals) {
    for (let p = 2 * ((s as number) - lo); p <= 2 * ((e as number) - lo); p++) painted[p] = true;
  }
  const out: number[][] = [];
  let runStart = -1;
  for (let p = 0; p <= painted.length; p++) {
    const on = p < painted.length && painted[p];
    if (on && runStart < 0) runStart = p;
    if (!on && runStart >= 0) {
      out.push([runStart / 2 + lo, (p - 1) / 2 + lo]);
      runStart = -1;
    }
  }
  return out;
};
