/**
 * Course Schedule · Kahn's BFS (default). Signature "peel off what's ready" (§9 P09): panels `graph` (in-degree
 * badges) and `queue`. Counting reads each pair: its arrow appears (from dotted to solid) and the target's badge
 * counts up. Ready courses (in-degree 0) `fly` into the queue; taking one fades its outgoing arrows and counts the
 * badges they point at down (`value`). Courses still waiting at the end are on or behind a cycle (`rejected`).
 * Counter: courses taken.
 */
import type { QueueItem, QueueViewState } from '../../engine/schemas/queue';
import type { GraphEdgeState, GraphPointer } from '../../engine/schemas/graph';
import type { Effect, Frame, Json, Tracer, VisualState } from '../../engine/types';
import {
  asCourses,
  courseName,
  cycleCore,
  graphPanel,
  label,
  listing,
  nodeId,
  plural,
  short,
  unlockLists,
} from './model';

export const KAHN_COUNTER = 'courses taken';

type Phase = 'count' | 'loop' | 'end';

export const traceKahn: Tracer = (input, options) => {
  const c = asCourses(input);
  const names = options?.names;
  const n = c.numCourses;
  const frames: Frame[] = [];
  const unlocks = unlockLists(c);
  const indegree = new Array<number>(n).fill(0);
  const queue: number[] = [];
  const taken = new Set<number>();
  const counted = new Set<number>();
  const usedEdges = new Set<number>();
  let takenCount = 0;
  const lbl = (k: number) => label(names, k);

  type View = {
    phase: Phase;
    course?: number;
    before?: number;
    later?: number;
    /** Edge index being read or used on this frame. */
    edge?: number;
    entering?: number;
    leaving?: number;
    final?: boolean;
  };

  const nodeState =
    (v: View) =>
    (k: number): VisualState => {
      if (v.final) return taken.has(k) ? 'found' : 'rejected';
      if (k === v.entering) return 'new';
      if (k === v.course && v.phase === 'loop') return 'active';
      if (k === v.later || (v.phase === 'count' && k === v.course)) return 'compare';
      if (taken.has(k)) return 'done';
      if (queue.includes(k)) return 'range';
      return 'default';
    };

  const edgeState =
    (v: View, stuck: Set<number>) =>
    (i: number): GraphEdgeState['state'] => {
      if (v.final && stuck.has(i)) return 'rejected';
      if (i === v.edge) return 'active';
      if (v.phase === 'count' && !counted.has(i)) return 'ghost';
      if (usedEdges.has(i)) return 'done';
      return 'default';
    };

  const queuePanel = (v: View): QueueViewState => {
    const item = (k: number, state: VisualState, exit?: boolean): QueueItem => {
      const it: QueueItem = { id: nodeId(k), value: k, state };
      const name = courseName(names, k);
      if (name) it.name = name;
      if (exit) it.exit = true;
      return it;
    };
    return {
      kind: 'queue',
      items: [
        ...(v.leaving !== undefined ? [item(v.leaving, 'active', true)] : []),
        ...queue.map((k) => item(k, k === v.entering ? 'new' : 'default')),
      ],
    };
  };

  const push = (
    f: Pick<Frame, 'step' | 'narration'> & Partial<Pick<Frame, 'effects' | 'keyMoment' | 'result'>>,
    v: View,
    stuck = new Set<number>(),
  ) => {
    const pointers: GraphPointer[] = [];
    const tag = (name: string, k: number | undefined, primary = false) => {
      if (k !== undefined) pointers.push({ name, node: nodeId(k), ...(primary ? { primary: true } : {}) });
    };
    if (!v.final) {
      tag('course', v.course, true);
      tag('before', v.before);
      tag('later', v.later);
    }
    const vars: Array<[string, Json]> =
      v.phase === 'count'
        ? [
            ['course', v.course ?? '—'],
            ['before', v.before ?? '—'],
            ['indegree', [...indegree]],
          ]
        : [
            ['course', v.course ?? '—'],
            ['later', v.later ?? '—'],
            ['indegree', [...indegree]],
            ['queue', [...queue]],
            ['taken', takenCount],
          ];
    frames.push({
      ...f,
      panels: {
        graph: graphPanel(c, names, nodeState(v), {
          badge: (k) => `in ${indegree[k] ?? 0}`,
          edge: edgeState(v, stuck),
          pointers,
          ...(stuck.size > 0 ? { rejectedAs: 'blocked' as const } : {}),
        }),
        queue: queuePanel(v),
      },
      vars,
      counter: { label: KAHN_COUNTER, value: takenCount },
    });
  };

  const fly = (k: number): Effect[] => [
    { kind: 'fly', from: { panel: 'graph', id: nodeId(k) }, to: { panel: 'queue', id: nodeId(k) }, label: String(k) },
  ];

  // ---- init
  push(
    {
      step: 'init',
      narration:
        c.prerequisites.length === 0
          ? `${plural(n, 'course', 'courses')} and no pairs: no course waits on any other.`
          : `Every course starts waiting on 0 others. Read the ${plural(c.prerequisites.length, 'pair', 'pairs')} to count what each waits on.`,
    },
    { phase: 'count' },
  );

  // ---- count-indegree: one frame per pair
  c.prerequisites.forEach(([course, before], i) => {
    indegree[course] = (indegree[course] ?? 0) + 1;
    counted.add(i);
    push(
      {
        step: 'count-indegree',
        narration: `[${course}, ${before}]: ${lbl(before)} comes before ${lbl(course)}, which now waits on ${plural(indegree[course] ?? 0, 'course', 'courses')}.`,
      },
      { phase: 'count', course, before, edge: i },
    );
  });

  // ---- the courses that are ready from the start
  for (let k = 0; k < n; k++) {
    if (indegree[k] !== 0) continue;
    queue.push(k);
    const first = queue.length === 1;
    push(
      {
        step: 'enqueue',
        narration: first
          ? `${lbl(k)} waits on nothing: it is ready, so it joins the queue.`
          : `${lbl(k)} waits on nothing either: queue it behind ${short(names, queue[queue.length - 2] as number)}.`,
        effects: fly(k),
      },
      { phase: 'loop', course: k, entering: k },
    );
  }

  // ---- take courses
  while (queue.length > 0) {
    const course = queue.shift() as number;
    takenCount++;
    taken.add(course);
    const outs = unlocks[course] ?? [];
    push(
      {
        step: 'take',
        narration:
          outs.length === 0
            ? `Take ${lbl(course)}: ${takenCount} of ${n} taken. No course waits on it.`
            : `Take ${lbl(course)}: ${takenCount} of ${n} taken. ${plural(outs.length, 'course waits', 'courses wait')} on it.`,
      },
      { phase: 'loop', course, leaving: course },
    );
    for (const { course: later, edge } of outs) {
      indegree[later] = (indegree[later] ?? 0) - 1;
      usedEdges.add(edge);
      const left = indegree[later] ?? 0;
      push(
        {
          step: 'decrement',
          narration:
            left === 0
              ? `${lbl(course)} is done, so ${lbl(later)} waits on nothing now.`
              : `${lbl(course)} is done, so ${lbl(later)} waits on one fewer: ${plural(left, 'course', 'courses')} left.`,
        },
        { phase: 'loop', course, later, edge },
      );
      if (left === 0) {
        queue.push(later);
        push(
          {
            step: 'enqueue',
            narration: `${lbl(later)} has all its prerequisites now: it is unlocked and joins the back of the queue.`,
            effects: fly(later),
            keyMoment: { label: 'Course unlocked' },
          },
          { phase: 'loop', course, later, entering: later },
        );
      }
    }
  }

  // ---- return
  const ok = takenCount === n;
  const leftovers = Array.from({ length: n }, (_, k) => k).filter((k) => !taken.has(k));
  const stuckEdges = new Set<number>();
  c.prerequisites.forEach(([course, before], i) => {
    if (!taken.has(course) && !taken.has(before)) stuckEdges.add(i);
  });
  const core = cycleCore(c, leftovers);
  const loopNames = listing([...core.courses].map((k) => short(names, k)));
  push(
    {
      step: 'return',
      narration: ok
        ? `taken = ${takenCount} = numCourses: every course found its turn. Return true.`
        : `The queue is empty but ${plural(leftovers.length, 'course was', 'courses were')} never ready: ${loopNames} wait on each other. Return false.`,
      keyMoment: { label: ok ? 'All courses taken' : 'Stuck: a cycle remains' },
      result: ok,
    },
    { phase: 'end', final: true },
    stuckEdges,
  );
  return frames;
};
