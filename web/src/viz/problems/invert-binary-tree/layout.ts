/**
 * Panel layouts for the Invert Binary Tree page: the lead `tree` panel (shared by the explainer and both approaches,
 * EN-9) with the goal line and the output / result card, then the call stack (recursive) or the queue (BFS) beside
 * the counter, 3fr / 2fr like the prototype's sides.
 */
import type { ProblemLayout } from '../types';

export const explainerLayout: ProblemLayout = [{ panel: 'tree', title: [{ code: 'root' }], below: ['goal', 'result'] }];

export const recursiveLayout: ProblemLayout = [
  { panel: 'tree', title: [{ code: 'root' }], below: ['result'] },
  {
    columns: [{ panel: 'calls', title: ['call stack · top first'] }, { below: ['counter'] }],
    template: '3fr 2fr',
  },
];

export const bfsLayout: ProblemLayout = [
  {
    panel: 'tree',
    title: [{ code: 'root' }, ' · ', { code: 'node' }],
    below: ['result'],
    options: { levelGutter: true },
  },
  {
    columns: [{ panel: 'queue', title: [{ code: 'queue' }, ' · front first'] }, { below: ['counter'] }],
    template: '3fr 2fr',
  },
];
