/**
 * Panel layouts: the lead `prices` series with the goal line and output / result card; brute force adds the
 * 3fr / 2fr row with the buy × sell pair grid and the counter column (counter + comparison bars).
 */
import type { ProblemLayout } from '../types';

export const explainerLayout: ProblemLayout = [
  { panel: 'prices', title: [{ code: 'prices' }], below: ['goal', 'result'] },
];

export const onePassLayout: ProblemLayout = [
  { panel: 'prices', title: [{ code: 'prices' }, ' · ', { code: 'low' }, ' is the min so far'], below: ['result'] },
  { below: ['counter'] },
];

export const bruteForceLayout: ProblemLayout = [
  { panel: 'prices', title: [{ code: 'prices' }], below: ['result'] },
  {
    columns: [
      { panel: 'pairs', title: ['buy × sell · ', { code: 'prices[sell] - prices[buy]' }] },
      { below: ['counter'] },
    ],
    template: '3fr 2fr',
  },
];
