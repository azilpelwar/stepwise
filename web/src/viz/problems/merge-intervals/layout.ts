/**
 * Panel layouts for the Merge Intervals page: the lead `timeline` panel (shared by the explainer and both
 * approaches, EN-9) with the goal line and the output / result card; sort and sweep adds the counter row; event
 * count adds a 3fr / 2fr row with the `active` step line and the counter column (counter + comparison bars).
 */
import type { ProblemLayout } from '../types';

export const explainerLayout: ProblemLayout = [
  { panel: 'timeline', title: [{ code: 'intervals' }], below: ['goal', 'result'] },
];

export const sortAndSweepLayout: ProblemLayout = [
  {
    panel: 'timeline',
    title: [{ code: 'intervals' }, ' · sorted by start, ', { code: 'merged' }, ' below'],
    below: ['result'],
  },
  { below: ['counter'] },
];

export const eventCountLayout: ProblemLayout = [
  { panel: 'timeline', title: [{ code: 'intervals' }, ' · ', { code: 'events' }, ' +1 / −1'], below: ['result'] },
  {
    columns: [{ panel: 'count', title: [{ code: 'active' }, ' after each event'] }, { below: ['counter'] }],
    template: '3fr 2fr',
  },
];
