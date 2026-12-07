/**
 * Merge Intervals · event count. Signature "+1 at a start, −1 at an end" (§9 P12, VS-43): panels `timeline` (with
 * event markers) and `count` (SeriesView step line of active intervals). Each interval adds two markers (`enter`);
 * the events sort; reading one `fly`s its +1/−1 into the count line, which steps up or down; a merged span opens on
 * the output lane when the count leaves 0 and closes when it returns to 0 (starts before ends at the same point).
 * Ends on the comparison bars: same O(n log n) time, so it compares stored entries (D-025).
 */
import type { SeriesViewState } from '../../engine/schemas/series';
import type { TimelineEvent } from '../../engine/schemas/timeline';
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
  timelineAxis,
  timelinePanel,
  toJson,
} from './model';

export const EVENT_COUNT_COUNTER = 'events read';

type Ev = { id: string; at: number; delta: 1 | -1; owner: number };

export const traceEventCount: Tracer = (input, options) => {
  const intervals = asIntervals(input);
  const n = intervals.length;
  const names = intervalNames(options?.names, intervals);
  const axis = timelineAxis(intervals);
  const frames: Frame[] = [];

  const events: Ev[] = [];
  let sorted: Ev[] | null = null;
  /** Spans closed so far: what the code's `merged` holds (it appends only when `active` returns to 0). */
  const merged: Array<[number, number]> = [];
  /** The span being built while `active` > 0; drawn on the output lane but not yet in `merged`. */
  let open: [number, number] | null = null;
  const lane = (): Array<[number, number]> => (open ? [...merged, open] : merged);
  const points: SeriesViewState['points'] = [];
  let active = 0;
  let begin = 0;
  let read = 0;

  // Peak of the count, so the step line's scale stays fixed for the whole trace.
  const all = intervals
    .flatMap(
      ([s, e]) =>
        [
          [s, 1],
          [e, -1],
        ] as const,
    )
    .sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let peak = 0;
  all.reduce((c, [, d]) => {
    peak = Math.max(peak, c + d);
    return c + d;
  }, 0);
  const domain = { min: 0, max: Math.max(1, peak) };

  const eventsJson = (): Json => (sorted ?? events).map((e) => [e.at, e.delta]);
  const vars = (cur: { start?: number; end?: number; point?: number; delta?: number } = {}): Frame['vars'] => [
    ['events', eventsJson()],
    ['merged', toJson(merged)],
    ['active', active],
    ['begin', begin],
    ['start', cur.start ?? '—'],
    ['end', cur.end ?? '—'],
    ['point', cur.point ?? '—'],
    ['delta', cur.delta ?? '—'],
  ];
  const orderOf = new Map<string, number>();
  const markers = (state: (e: Ev) => VisualState): TimelineEvent[] =>
    events.map((e) => {
      const m: TimelineEvent = { id: e.id, at: e.at, delta: e.delta, state: state(e) };
      const order = orderOf.get(e.id);
      return order === undefined ? m : { ...m, order };
    });
  const countPanel = (last: VisualState = 'active'): SeriesViewState => ({
    kind: 'series',
    mode: 'step',
    points: points.map((p, k) => (k === points.length - 1 ? { ...p, state: last } : { ...p, state: 'default' })),
    domain,
  });
  const panels = (
    bar: (k: number) => VisualState,
    ev: (e: Ev) => VisualState,
    out: (g: number) => VisualState,
    sweepAt?: number,
    countLast: VisualState = 'active',
  ) => ({
    timeline: timelinePanel(axis, barsOf(intervals, bar, names), outputOf(lane(), out), {
      sweep: sweepAt === undefined ? null : { at: sweepAt, label: 'point' },
      events: markers(ev),
    }),
    count: countPanel(countLast),
  });
  const push = (f: Omit<Frame, 'counter'>) =>
    frames.push({ ...f, counter: { label: EVENT_COUNT_COUNTER, value: read } });

  push({
    step: 'init',
    narration:
      'Each interval will become two events: +1 where it starts and −1 where it ends. active counts the open ones.',
    panels: panels(
      () => 'default',
      () => 'default',
      () => 'default',
    ),
    vars: vars(),
  });

  intervals.forEach(([start, end], k) => {
    events.push({ id: `s${k}`, at: start, delta: 1, owner: k }, { id: `e${k}`, at: end, delta: -1, owner: k });
    push({
      step: 'make-events',
      narration: `${iv([start, end])} gives two events: +1 at ${start} and −1 at ${end}.`,
      panels: panels(
        (j) => (j === k ? 'active' : j < k ? 'done' : 'default'),
        (e) => (e.owner === k ? 'new' : 'default'),
        () => 'default',
      ),
      vars: vars({ start, end }),
    });
  });

  sorted = [...events].sort((a, b) => a.at - b.at || b.delta - a.delta);
  sorted.forEach((e, r) => orderOf.set(e.id, r + 1));
  push({
    step: 'sort-events',
    narration:
      n > 0
        ? 'Sort the events by point. At the same point +1 comes first, so touching intervals stay joined.'
        : 'There are no events to sort.',
    panels: panels(
      () => 'default',
      () => 'default',
      () => 'default',
    ),
    vars: vars(),
  });

  const opened = new Set<number>();
  const closed = new Set<number>();
  sorted.forEach((e, r) => {
    read++;
    const { at: point, delta } = e;
    const done = (x: Ev) => (orderOf.get(x.id) as number) <= r;
    const bar = (j: number): VisualState =>
      j === e.owner ? 'active' : closed.has(j) ? 'done' : opened.has(j) ? 'range' : 'default';
    const evState = (x: Ev): VisualState => (x.id === e.id ? 'active' : done(x) ? 'done' : 'default');
    const fly = {
      kind: 'fly' as const,
      from: { panel: 'timeline', id: e.id },
      to: { panel: 'count', id: String(r) },
      label: delta > 0 ? '+1' : '−1',
    };

    if (delta === 1) {
      const opens = active === 0;
      if (opens) {
        begin = point;
        open = [begin, point];
      }
      active += 1;
      opened.add(e.owner);
      const g = merged.length;
      (open as [number, number])[1] = point;
      points.push({ value: active, state: 'active', label: String(point) });
      push({
        step: 'open',
        narration: opens
          ? `+1 at ${point}: the count leaves 0, so a merged span opens at ${point}.`
          : `+1 at ${point}: the count rises to ${active}. The span stays open.`,
        panels: panels(bar, evState, (h) => (h === g ? (opens ? 'new' : 'active') : 'done'), point),
        vars: vars({ point, delta }),
        effects: [fly],
        ...(opens ? { keyMoment: { label: 'Span opens' } } : {}),
      });
    } else {
      active -= 1;
      closed.add(e.owner);
      const g = merged.length;
      (open as [number, number])[1] = point;
      points.push({ value: active, state: 'active', label: String(point) });
      const closes = active === 0;
      if (closes) {
        merged.push(open as [number, number]);
        open = null;
      }
      push({
        step: 'close',
        narration: closes
          ? `−1 at ${point}: the count is back to 0, so the span ${iv([begin, point])} closes.`
          : `−1 at ${point}: the count drops to ${active}. Still inside the span.`,
        panels: panels(bar, evState, (h) => (h === g ? (closes ? 'found' : 'active') : 'done'), point),
        vars: vars({ point, delta }),
        effects: [fly],
        ...(closes ? { keyMoment: { label: 'Span closes' } } : {}),
      });
    }
  });

  const result: Json = toJson(merged);
  const stored = events.length + merged.length;
  push({
    step: 'return',
    narration:
      n === 0
        ? 'No events. Return an empty list.'
        : fit(
            `Return ${ivList(merged)}. Same answer, but it also stored ${plural(events.length, 'event', 'events')}.`,
            `Return the ${plural(merged.length, 'merged interval', 'merged intervals')}. Same answer, but it also stored ${plural(events.length, 'event', 'events')}.`,
          ),
    panels: panels(
      () => 'done',
      () => 'done',
      () => 'found',
      undefined,
      'done',
    ),
    vars: vars(),
    keyMoment: { label: 'Same answer, more memory' },
    compare: {
      mine: stored,
      optimal: merged.length,
      mineLabel: `Event count · ${plural(stored, 'entry', 'entries')}`,
      optimalLabel: `Sort and sweep · ${plural(merged.length, 'entry', 'entries')}`,
    },
    result,
  });
  return frames;
};
