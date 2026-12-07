/**
 * Panel layouts for the Two Sum page, as the prototype's stage: the lead `nums` panel with the target badge, goal
 * line and output / result card; the hash map's need row; then a 3fr / 2fr row with the approach's structure and
 * the counter column (counter + comparison bars).
 */
import type { ProblemLayout } from '../types';

export const explainerLayout: ProblemLayout = [
  { panel: 'nums', title: [{ code: 'nums' }], badge: { label: 'target', input: 'target' }, below: ['goal', 'result'] },
];

export const hashMapLayout: ProblemLayout = [
  { panel: 'nums', title: [{ code: 'nums' }], badge: { label: 'target', input: 'target' }, below: ['result'] },
  { panel: 'need' },
  {
    columns: [
      { panel: 'seen', title: [{ code: 'seen' }, ' · value → index'], options: { showNames: true } },
      { below: ['counter'] },
    ],
    template: '3fr 2fr',
  },
];

export const bruteForceLayout: ProblemLayout = [
  {
    panel: 'nums',
    title: [{ code: 'nums' }],
    badge: { label: 'target', input: 'target' },
    below: ['result'],
    options: { tall: true },
  },
  {
    columns: [{ panel: 'pairs', title: ['pairs checked · ', { code: 'nums[i] + nums[j]' }] }, { below: ['counter'] }],
    template: '3fr 2fr',
  },
];
