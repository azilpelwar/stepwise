/**
 * Panel layouts for the Valid Parentheses page: the lead `s` string (goal line and output / result card below),
 * then a row with the approach's structure and the counter column (counter + comparison bars).
 */
import type { ProblemLayout } from '../types';

export const explainerLayout: ProblemLayout = [
  { panel: 's', title: [{ code: 's' }], below: ['goal', 'result'], options: { arcRoom: true, noPointerRow: true } },
];

export const stackLayout: ProblemLayout = [
  { panel: 's', title: [{ code: 's' }], below: ['result'] },
  {
    columns: [
      { panel: 'stack', title: [{ code: 'stack' }, ' · openers still open'] },
      { below: ['counter'] },
    ],
    template: '3fr 2fr',
  },
];

export const removePairsLayout: ProblemLayout = [
  { panel: 's', title: [{ code: 's' }, ' · remove side-by-side pairs'], below: ['result'] },
  { columns: [{ below: ['counter'] }], template: '1fr' },
];
