/**
 * Course Schedule · DFS cycle check. Signature "follow the trail, catch the loop" (§9 P09): panels `graph` and
 * `calls`. Courses in three states: not seen (`default`), on the current path (`active`, with the trail band under
 * the path's arrows, drawn as it grows), finished (`done`). Meeting a course that is still on the path draws that
 * back edge `rejected` (dashed, labelled) and the loop it closes. Counter: edges followed. Both approaches take
 * O(n + m) time, so the final "Same answer, … memory" compares the deepest call stack with Kahn's largest queue
 * (D-025).
 */
import type { CallFrame, CallStackViewState } from '../../engine/schemas/calls';
import type { GraphEdgeState, GraphPointer } from '../../engine/schemas/graph';
import type { Frame, Json, Tracer, VisualState } from '../../engine/types';
import { asCourses, courseName, graphPanel, label, nodeId, plural, runKahn, short, unlockLists } from './model';

export const DFS_COUNTER = 'edges followed';
const FN = 'visit';

/** "Same answer, more|less|same memory" (D-025). */
export function memoryLabel(mine: number, optimal: number): string {
  return `Same answer, ${mine > optimal ? 'more' : mine < optimal ? 'less' : 'same'} memory`;
}

type Call = { id: string; course: number };

export const traceDfs: Tracer = (input, options) => {
  const c = asCourses(input);
  const names = options?.names;
  const n = c.numCourses;
  const frames: Frame[] = [];
  const unlocks = unlockLists(c);
  const state = new Array<number>(n).fill(0);
  const stack: Call[] = [];
  const followed = new Set<number>();
  let edgesFollowed = 0;
  let calls = 0;
  let peak = 0;
  const lbl = (k: number) => label(names, k);

  type View = {
    later?: number;
    edge?: number;
    /** Top call shows its return value (one step before it pops). */
    returns?: string;
    cycle?: { edge: number; courses: Set<number>; edges: Set<number> };
    final?: boolean;
  };

  const nodeState =
    (v: View) =>
    (k: number): VisualState => {
      if (v.cycle?.courses.has(k)) return 'rejected';
      if (v.final) return v.cycle ? (state[k] === 2 ? 'done' : 'default') : 'found';
      if (k === v.later && state[k] !== 1) return 'compare';
      return state[k] === 1 ? 'active' : state[k] === 2 ? 'done' : 'default';
    };
  const edgeState =
    (v: View) =>
    (i: number): GraphEdgeState['state'] => {
      if (v.cycle?.edges.has(i)) return 'rejected';
      if (i === v.edge) return 'active';
      const [course, before] = c.prerequisites[i] as [number, number];
      // An arrow along the open path stays highlighted; followed arrows behind finished courses fade.
      if (
        state[before] === 1 &&
        state[course] === 1 &&
        stack.some((s, d) => s.course === course && stack[d - 1]?.course === before)
      )
        return 'active';
      if (followed.has(i)) return 'done';
      return 'default';
    };

  const callsPanel = (v: View): CallStackViewState => ({
    kind: 'calls',
    frames: v.final
      ? []
      : stack.map((s, d): CallFrame => {
          const top = d === stack.length - 1;
          const f: CallFrame = { id: s.id, fn: FN, args: String(s.course), state: top ? 'active' : 'default' };
          const name = courseName(names, s.course);
          if (name) f.note = name;
          if (top && v.returns !== undefined) f.returns = v.returns;
          return f;
        }),
  });

  const push = (
    f: Pick<Frame, 'step' | 'narration'> & Partial<Pick<Frame, 'keyMoment' | 'result' | 'compare'>>,
    v: View = {},
  ) => {
    peak = Math.max(peak, stack.length);
    const top = stack[stack.length - 1]?.course;
    const pointers: GraphPointer[] = [];
    if (!v.final && top !== undefined) pointers.push({ name: 'course', node: nodeId(top), primary: true });
    if (!v.final && v.later !== undefined) pointers.push({ name: 'later', node: nodeId(v.later) });
    frames.push({
      ...f,
      panels: {
        graph: graphPanel(c, names, nodeState(v), {
          edge: edgeState(v),
          edgeLabel: (i) => (v.cycle?.edge === i ? 'back edge' : undefined),
          pointers,
          trail: v.final ? [] : stack.map((s) => s.course),
        }),
        calls: callsPanel(v),
      },
      vars: [
        ['course', top ?? '—'],
        ['later', v.later ?? '—'],
        ['state', [...state]],
      ] as Array<[string, Json]>,
      counter: { label: DFS_COUNTER, value: edgesFollowed },
    });
  };

  push({
    step: 'init',
    narration:
      c.prerequisites.length === 0
        ? `No arrows at all. Every course starts not seen (state 0); visit each in turn.`
        : `Turn the pairs into arrows before → course. Every course starts not seen (state 0).`,
  });

  let cycleFound = false;
  let cycleView: View['cycle'];
  let lastFinish = -1;

  /** Mirrors the code's `visit`: false once a cycle is found. */
  const visit = (course: number, from?: number): boolean => {
    stack.push({ id: `v${calls}`, course });
    calls++;
    state[course] = 1;
    push({
      step: 'visit',
      narration:
        from === undefined
          ? `Start at ${lbl(course)}, not seen yet: call visit and mark it on the current path (state 1).`
          : `Visit ${lbl(course)}: it joins the current path (state 1), ${plural(stack.length, 'call', 'calls')} deep.`,
    });
    for (const { course: later, edge } of unlocks[course] ?? []) {
      edgesFollowed++;
      followed.add(edge);
      const s = state[later];
      push(
        {
          step: 'follow',
          narration:
            s === 2
              ? `Arrow ${short(names, course)} → ${short(names, later)}: ${lbl(later)} is already finished, so there is nothing new behind it.`
              : s === 1
                ? `Arrow ${short(names, course)} → ${short(names, later)}: ${lbl(later)} is still on the current path…`
                : `Arrow ${short(names, course)} → ${short(names, later)}: ${lbl(later)} is not seen yet, so follow it.`,
        },
        { later, edge },
      );
      if (s === 1) {
        // The loop: from `later` down the open path to `course`, then back along this arrow.
        const from = stack.findIndex((x) => x.course === later);
        const loop = stack.slice(from).map((x) => x.course);
        const courses = new Set(loop);
        const edges = new Set<number>([edge]);
        for (let k = 1; k < loop.length; k++) {
          const i = c.prerequisites.findIndex(([a, b]) => b === loop[k - 1] && a === loop[k]);
          if (i >= 0) edges.add(i);
        }
        cycleFound = true;
        cycleView = { edge, courses, edges };
        push(
          {
            step: 'back-edge',
            narration: `${lbl(later)} is on the path already: the arrow loops back. ${loop.map((k) => short(names, k)).join(' → ')} → ${short(names, later)} is a cycle.`,
            keyMoment: { label: 'Cycle found' },
          },
          { later, edge, cycle: { edge, courses, edges } },
        );
        return false;
      }
      if (s === 0 && !visit(later, course)) return false;
    }
    state[course] = 2;
    push(
      {
        step: 'finish',
        narration: `Every arrow out of ${lbl(course)} is explored: mark it finished (state 2) and return true.`,
      },
      { returns: 'true' },
    );
    lastFinish = frames.length - 1;
    stack.pop();
    return true;
  };

  for (let course = 0; course < n && !cycleFound; course++) {
    if (state[course] === 0 && !visit(course)) break;
  }

  const kahnPeak = runKahn(c).peakQueue;
  const mine = peak;
  const compare = {
    mine,
    optimal: kahnPeak,
    mineLabel: `DFS · ${plural(mine, 'call', 'calls')} deep`,
    optimalLabel: `Kahn · ${plural(kahnPeak, 'course', 'courses')} queued at most`,
  };
  if (cycleFound) {
    stack.length = 0;
    push(
      {
        step: 'return',
        narration:
          'A cycle means some course can never come first: every open call returns false, so canFinish returns false.',
        keyMoment: { label: memoryLabel(mine, kahnPeak) },
        compare,
        result: false,
      },
      { final: true, cycle: cycleView },
    );
  } else {
    const at = frames[lastFinish];
    if (at) at.keyMoment = { label: 'No cycles' };
    push(
      {
        step: 'return',
        narration: `Every course finished without meeting its own path again: no cycles, so return true.`,
        keyMoment: { label: memoryLabel(mine, kahnPeak) },
        compare,
        result: true,
      },
      { final: true },
    );
  }
  return frames;
};
