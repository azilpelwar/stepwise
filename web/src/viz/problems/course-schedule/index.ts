/**
 * Course Schedule (P09): two approaches over the lead `graph` panel. Kahn's BFS "peel off what's ready" (default,
 * with the queue) and DFS "follow the trail, catch the loop" (with the call stack). Same module shape as Two Sum
 * (D-035).
 */
import '../../engine/schemas/graph';
import '../../engine/schemas/queue';
import '../../engine/schemas/calls';
import type { ProblemModule } from '../types';
import { DFS_COUNTER, traceDfs } from './dfs-cycle.trace';
import { explainCourses } from './explainer';
import { inputs } from './inputs';
import { KAHN_COUNTER, traceKahn } from './kahn-bfs.trace';
import { dfsLayout, explainerLayout, kahnLayout } from './layout';
import { asCourses, cycleCore, oneCycle, runKahn, short } from './model';
import { referenceCourses } from './reference';

const courseSchedule: ProblemModule = {
  slug: 'course-schedule',
  explainer: explainCourses,
  explainerLayout,
  approaches: {
    'kahn-bfs': {
      trace: traceKahn,
      panelKinds: { graph: 'graph', queue: 'queue' },
      effectKinds: ['fly', 'value', 'enter'],
      counterLabel: KAHN_COUNTER,
      layout: kahnLayout,
    },
    'dfs-cycle': {
      trace: traceDfs,
      panelKinds: { graph: 'graph', calls: 'calls' },
      effectKinds: ['connect', 'emphasize'],
      counterLabel: DFS_COUNTER,
      layout: dfsLayout,
    },
  },
  inputs,
  reference: referenceCourses,
  leadPanel: 'graph',
  orderInsensitive: false,
  resultDetails: (input, result, names) => {
    if (typeof result !== 'boolean') return [];
    const c = asCourses(input);
    const kahn = runKahn(c);
    if (result) return [`order: ${kahn.order.map((k) => short(names, k)).join(' → ')}`];
    const loop = oneCycle(c, cycleCore(c, kahn.left).courses).map((k) => short(names, k));
    return loop.length ? [`cycle: ${[...loop, loop[0]].join(' → ')}`] : [];
  },
};

export default courseSchedule;
