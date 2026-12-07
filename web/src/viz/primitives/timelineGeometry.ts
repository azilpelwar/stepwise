/** TimelineView geometry (VS-21): positions are percentages of the track, so any width fits without scrolling (VS-55). */
import type { TimelineEvent, TimelineViewState } from '../engine/schemas/timeline';

export const TIMELINE_LANE = { normal: 30, compact: 26 } as const;
export const TIMELINE_EVENT_ROW = { plain: 24, ordered: 36 } as const;

/** Percent position of `v` on the axis. */
export function timelinePct(axis: TimelineViewState['axis'], v: number): number {
  const span = axis.max - axis.min;
  return span > 0 ? ((v - axis.min) / span) * 100 : 0;
}

/** Tick values of the number line: every unit up to 12 units, then every 2 (every 4 compact), always both ends. */
export function timelineTicks(axis: TimelineViewState['axis'], compact: boolean): number[] {
  const span = axis.max - axis.min;
  let step = span <= 12 ? 1 : span <= 24 ? 2 : 5;
  if (compact && span > 8) step *= 2;
  const ticks: number[] = [];
  const first = Math.ceil(axis.min / step) * step;
  for (let v = first; v <= axis.max; v += step) ticks.push(v);
  if (ticks[0] !== axis.min) ticks.unshift(axis.min);
  if (ticks.at(-1) !== axis.max) ticks.push(axis.max);
  // Ends added above may crowd their neighbour; drop the neighbour.
  return ticks.filter((v, k) => k === 0 || k === ticks.length - 1 || (v - axis.min >= step && axis.max - v >= step));
}

/** Where an input bar's label goes: after the bar, before it, or inside a bar that spans most of the axis. */
export function barLabelPlace(startPct: number, endPct: number): 'after' | 'before' | 'inside' {
  if (endPct <= 72) return 'after';
  if (startPct >= 28) return 'before';
  return 'inside';
}

/** Width of an event marker (px), as in TimelineView.css. */
export const TIMELINE_EVENT_W = 34;

/**
 * Stack row of each event: events at the same point stack, sorted events by `order`, unsorted in list order. With the
 * track `width` (px) known, markers at nearby points that would touch also take the next free row (phones, close
 * points); without it (0, not measured yet) only same-point markers stack.
 * Returns the row per event (same order as `events`) and the number of rows.
 */
export function eventRows(
  events: readonly TimelineEvent[],
  axis?: TimelineViewState['axis'],
  width = 0,
): { rows: number[]; count: number } {
  const rows = new Array<number>(events.length).fill(0);
  const ordered = events
    .map((_, k) => k)
    .sort(
      (a, b) =>
        events[a]!.at - events[b]!.at || (events[a]?.order ?? Infinity) - (events[b]?.order ?? Infinity) || a - b,
    );
  const px = (at: number) => (axis && width > 0 ? (timelinePct(axis, at) / 100) * width : NaN);
  const rowEnds: Array<{ at: number; right: number }> = [];
  for (const k of ordered) {
    const e = events[k]!;
    const x = px(e.at);
    const free = (r: { at: number; right: number }) =>
      Number.isNaN(x) ? r.at !== e.at : x - TIMELINE_EVENT_W / 2 >= r.right + 2;
    let row = rowEnds.findIndex(free);
    if (row < 0) row = rowEnds.length;
    rowEnds[row] = { at: e.at, right: Number.isNaN(x) ? 0 : x + TIMELINE_EVENT_W / 2 };
    rows[k] = row;
  }
  return { rows, count: rowEnds.length };
}

/** "[9, 12]". */
export const intervalText = (start: number, end: number): string => `[${start}, ${end}]`;

/** Approximate width of an output label ("[14, 17]") at 12px mono, plus a small gap. */
const LABEL_CHAR_PX = 7.4;
const LABEL_GAP_PX = 8;

/**
 * Row of each output label (same order as `output`): 0 under its bar, or a lower row when it would touch a label
 * already placed on that row (close or narrow merged intervals, phones). `width` is the lane width in px; 0 (not
 * measured yet) keeps every label on row 0.
 */
export function outputLabelRows(
  axis: TimelineViewState['axis'],
  output: ReadonlyArray<{ start: number; end: number }>,
  width: number,
): number[] {
  if (width <= 0) return output.map(() => 0);
  const rowEnds: number[] = [];
  return output.map((b) => {
    const half = (intervalText(b.start, b.end).length * LABEL_CHAR_PX) / 2;
    const mid = (timelinePct(axis, (b.start + b.end) / 2) / 100) * width;
    let row = rowEnds.findIndex((end) => mid - half >= end + LABEL_GAP_PX);
    if (row < 0) row = rowEnds.length;
    rowEnds[row] = mid + half;
    return row;
  });
}
