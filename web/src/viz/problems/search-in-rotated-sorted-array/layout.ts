/**
 * Panel layouts for the P05 page. Explainer: the lead `nums` panel with the step shape of its ascending runs
 * (ArrayView `runs`), the target badge, goal line and output card. Linear scan: `nums` then the counter column.
 * Binary search: `nums`, the `half` row (the one comparison of each step), then the counter column.
 */
import type { ProblemLayout } from '../types';

export const explainerLayout: ProblemLayout = [
  {
    panel: 'nums',
    title: [{ code: 'nums' }],
    badge: { label: 'target', input: 'target' },
    below: ['goal', 'result'],
    options: { runs: true },
  },
];

export const linearScanLayout: ProblemLayout = [
  { panel: 'nums', title: [{ code: 'nums' }], badge: { label: 'target', input: 'target' }, below: ['result'] },
  { below: ['counter'] },
];

export const binarySearchLayout: ProblemLayout = [
  { panel: 'nums', title: [{ code: 'nums' }], badge: { label: 'target', input: 'target' }, below: ['result'] },
  { panel: 'half' },
  { below: ['counter'] },
];
