/**
 * Panel layouts for the Number of Islands page: the lead `grid` panel (shared by the explainer and both approaches,
 * EN-9) with the goal line and the output / result card, then the call stack (depth-first) or the queue
 * (breadth-first) beside the counter, 3fr / 2fr like the prototype's sides. Solution grids keep two tag rows, for
 * the scan tag `(r, c)` and the flood tag `(row, col)`, so the grid does not jump while tags come and go.
 */
import type { ProblemLayout } from '../types';

export const explainerLayout: ProblemLayout = [{ panel: 'grid', title: [{ code: 'grid' }], below: ['goal', 'result'] }];

export const dfsLayout: ProblemLayout = [
  { panel: 'grid', title: [{ code: 'grid' }, ' · island numbers'], below: ['result'], options: { pointerRows: 2 } },
  {
    columns: [{ panel: 'calls', title: ['call stack · top first'] }, { below: ['counter'] }],
    template: '3fr 2fr',
  },
];

export const bfsLayout: ProblemLayout = [
  {
    panel: 'grid',
    title: [{ code: 'grid' }, ' · island numbers, rings'],
    below: ['result'],
    options: { pointerRows: 2 },
  },
  {
    columns: [{ panel: 'queue', title: [{ code: 'queue' }, ' · front first'] }, { below: ['counter'] }],
    template: '3fr 2fr',
  },
];
