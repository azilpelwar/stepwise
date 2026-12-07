/**
 * Panel layouts for the Course Schedule page: the lead `graph` panel (shared by the explainer and both approaches,
 * EN-9) with the numCourses badge, the goal line and the output / result card, then the queue (Kahn) or the call
 * stack (DFS) beside the counter, 3fr / 2fr like the prototype's sides.
 */
import type { ProblemLayout } from '../types';

const badge = { label: 'numCourses', input: 'numCourses' };

export const explainerLayout: ProblemLayout = [
  { panel: 'graph', title: [{ code: 'prerequisites' }, ' · before → course'], badge, below: ['goal', 'result'] },
];

export const kahnLayout: ProblemLayout = [
  { panel: 'graph', title: [{ code: 'prerequisites' }, ' · badge = ', { code: 'indegree' }], badge, below: ['result'] },
  {
    columns: [{ panel: 'queue', title: [{ code: 'queue' }, ' · ready, front first'] }, { below: ['counter'] }],
    template: '3fr 2fr',
  },
];

export const dfsLayout: ProblemLayout = [
  { panel: 'graph', title: [{ code: 'prerequisites' }, ' · current path'], badge, below: ['result'] },
  {
    columns: [{ panel: 'calls', title: ['call stack · top first'] }, { below: ['counter'] }],
    template: '3fr 2fr',
  },
];
