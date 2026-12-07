/**
 * Course Schedule input and the helpers its explainer and tracers share: the `[course, before]` pairs as arrows
 * before → course (node ids `c<k>`, edge ids `e<i>` for prerequisites[i], so every frame addresses the same
 * elements), the `unlocks` lists in the order the code builds them, labels that read with or without scenario names
 * (EN-10), the `graph` panel, and a plain Kahn run (order, leftovers, peak queue size) for the explainer, the result
 * details and the memory comparison (D-025).
 */
import type { GraphEdgeState, GraphNodeState, GraphPointer, GraphViewState } from '../../engine/schemas/graph';
import type { ProblemInput, Scenario, VisualState } from '../../engine/types';

export type CoursesInput = { numCourses: number; prerequisites: Array<[number, number]> };

export function asCourses(input: ProblemInput): CoursesInput {
  const n = typeof input.numCourses === 'number' ? input.numCourses : 0;
  const raw = Array.isArray(input.prerequisites) ? input.prerequisites : [];
  return {
    numCourses: n,
    prerequisites: raw.map((p) => [Number((p as number[])[0]), Number((p as number[])[1])] as [number, number]),
  };
}

export const nodeId = (course: number): string => `c${course}`;
export const edgeId = (i: number): string => `e${i}`;

/** `unlocks[before]` = [course, …] with the edge index of each, in prerequisites order (as the code appends). */
export function unlockLists(c: CoursesInput): Array<Array<{ course: number; edge: number }>> {
  const out: Array<Array<{ course: number; edge: number }>> = Array.from({ length: c.numCourses }, () => []);
  c.prerequisites.forEach(([course, before], i) => out[before]?.push({ course, edge: i }));
  return out;
}

export type Names = Scenario['names'] | undefined;

/** Scenario name of a course (names are keyed by course number on `prerequisites`), or undefined. */
export function courseName(names: Names, course: number): string | undefined {
  const entry = names?.prerequisites;
  if (!entry || Array.isArray(entry)) return undefined;
  return entry[String(course)];
}

/** "Intro (0)" with names, "course 0" without (EN-10). */
export function label(names: Names, course: number): string {
  const name = courseName(names, course);
  return name ? `${name} (${course})` : `course ${course}`;
}

/** "Intro" with names, "0" without: for short lists. */
export function short(names: Names, course: number): string {
  return courseName(names, course) ?? String(course);
}

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "a, b and c". */
export function listing(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export type GraphExtras = {
  badge?: (course: number) => string | undefined;
  edge?: (i: number) => GraphEdgeState['state'];
  edgeLabel?: (i: number) => string | undefined;
  pointers?: GraphPointer[];
  trail?: number[];
  /** Hypothetical arrows (before → course), drawn `rejected` with a label, ignored by the layout. */
  extra?: Array<{ before: number; course: number; label?: string }>;
  /** How the text description names the rejected edges (Kahn's leftovers are `blocked`). */
  rejectedAs?: GraphViewState['rejectedAs'];
};

/** The `graph` panel: one node per course, one arrow before → course per pair. */
export function graphPanel(
  c: CoursesInput,
  names: Names,
  state: (course: number) => VisualState,
  extras: GraphExtras = {},
): GraphViewState {
  const nodes: GraphNodeState[] = Array.from({ length: c.numCourses }, (_, k) => {
    const node: GraphNodeState = { id: nodeId(k), value: k, state: state(k) };
    const name = courseName(names, k);
    if (name) node.name = name;
    const badge = extras.badge?.(k);
    if (badge) node.badge = badge;
    return node;
  });
  const edges: GraphEdgeState[] = c.prerequisites.map(([course, before], i) => {
    const e: GraphEdgeState = {
      id: edgeId(i),
      from: nodeId(before),
      to: nodeId(course),
      state: extras.edge?.(i) ?? 'default',
    };
    const l = extras.edgeLabel?.(i);
    if (l) e.label = l;
    return e;
  });
  (extras.extra ?? []).forEach((x, k) => {
    const e: GraphEdgeState = {
      id: `x${k}`,
      from: nodeId(x.before),
      to: nodeId(x.course),
      state: 'rejected',
      extra: true,
    };
    if (x.label) e.label = x.label;
    edges.push(e);
  });
  const panel: GraphViewState = { kind: 'graph', nodes, edges, pointers: extras.pointers ?? [] };
  if (extras.trail && extras.trail.length > 0) panel.trail = extras.trail.map(nodeId);
  if (extras.rejectedAs) panel.rejectedAs = extras.rejectedAs;
  return panel;
}

export type KahnRun = {
  /** Courses in the order they are taken. */
  order: number[];
  /** Courses never taken (on or behind a cycle). */
  left: number[];
  /** Largest number of courses waiting in the queue at once. */
  peakQueue: number;
};

/** Kahn's algorithm exactly as the code runs it (same queue order). */
export function runKahn(c: CoursesInput): KahnRun {
  const indegree = new Array<number>(c.numCourses).fill(0);
  for (const [course] of c.prerequisites) indegree[course] = (indegree[course] ?? 0) + 1;
  const unlocks = unlockLists(c);
  const queue: number[] = [];
  for (let k = 0; k < c.numCourses; k++) if (indegree[k] === 0) queue.push(k);
  let peakQueue = queue.length;
  const order: number[] = [];
  while (queue.length > 0) {
    const course = queue.shift() as number;
    order.push(course);
    for (const { course: later } of unlocks[course] ?? []) {
      indegree[later] = (indegree[later] ?? 0) - 1;
      if (indegree[later] === 0) queue.push(later);
    }
    peakQueue = Math.max(peakQueue, queue.length);
  }
  const taken = new Set(order);
  return { order, left: Array.from({ length: c.numCourses }, (_, k) => k).filter((k) => !taken.has(k)), peakQueue };
}

/**
 * Courses on a cycle among `left` (the courses Kahn could not take): repeatedly drop leftovers that unlock no other
 * leftover; what remains has an arrow out of every course, so it lies on cycles. Returns the courses and the edge
 * indices between them.
 */
export function cycleCore(c: CoursesInput, left: readonly number[]): { courses: Set<number>; edges: Set<number> } {
  const courses = new Set(left);
  let changed = true;
  while (changed) {
    changed = false;
    for (const k of [...courses]) {
      const out = c.prerequisites.some(([course, before]) => before === k && courses.has(course));
      const inn = c.prerequisites.some(([course, before]) => course === k && courses.has(before));
      if (!out || !inn) {
        courses.delete(k);
        changed = true;
      }
    }
  }
  const edges = new Set<number>();
  c.prerequisites.forEach(([course, before], i) => {
    if (courses.has(course) && courses.has(before)) edges.add(i);
  });
  return { courses, edges };
}

/** One cycle through the core, as courses in arrow order, starting at the smallest course. */
export function oneCycle(c: CoursesInput, core: Set<number>): number[] {
  if (core.size === 0) return [];
  const start = Math.min(...core);
  const unlocks = unlockLists(c);
  const path = [start];
  const seen = new Map([[start, 0]]);
  let cur = start;
  for (;;) {
    const next = (unlocks[cur] ?? []).map((u) => u.course).find((k) => core.has(k));
    if (next === undefined) return path;
    const at = seen.get(next);
    if (at !== undefined) return path.slice(at);
    seen.set(next, path.length);
    path.push(next);
    cur = next;
  }
}
