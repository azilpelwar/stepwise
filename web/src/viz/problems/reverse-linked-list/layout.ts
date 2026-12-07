/**
 * Panel layouts for the Reverse Linked List page: the lead `list` panel (shared by the explainer and both
 * approaches, EN-9) with the goal line and the output / result card, then the counter (iterative) or the call stack
 * beside the counter (recursive, 3fr / 2fr like the prototype's sides).
 */
import type { ProblemLayout } from '../types';

export const explainerLayout: ProblemLayout = [{ panel: 'list', title: [{ code: 'head' }], below: ['goal', 'result'] }];

export const iterativeLayout: ProblemLayout = [
  {
    panel: 'list',
    title: [{ code: 'head' }, ' · ', { code: 'prev' }, ' / ', { code: 'curr' }, ' / ', { code: 'next' }],
    below: ['result'],
  },
  { columns: [{ below: ['counter'] }], template: '1fr' },
];

export const recursiveLayout: ProblemLayout = [
  { panel: 'list', title: [{ code: 'head' }], below: ['result'] },
  {
    columns: [{ panel: 'calls', title: ['call stack · top first'] }, { below: ['counter'] }],
    template: '3fr 2fr',
  },
];
