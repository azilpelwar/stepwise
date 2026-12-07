/**
 * Panel layouts for the Climbing Stairs page: the staircase leads the explainer and the bottom-up approach (with the
 * `n` badge); the recursion approaches lead with the call tree, which needs the full width, then the memo row (up to 8
 * cells fit a 1024px viewport's stage, VS-55) and the counter.
 */
import type { ProblemLayout } from '../types';

const stairsTitle = ['staircase · ', { code: 'n' }, ' steps'] as const;

export const explainerLayout: ProblemLayout = [
  { panel: 'stairs', title: stairsTitle, badge: { label: 'n', input: 'n' }, below: ['goal', 'result'] },
];

export const bottomUpLayout: ProblemLayout = [
  { panel: 'stairs', title: ['ways to reach each step'], badge: { label: 'n', input: 'n' }, below: ['result'] },
  { below: ['counter'] },
];

export const recursionLayout: ProblemLayout = [
  { panel: 'calls', title: ['calls · ', { code: 'climb(k)' }], badge: { label: 'n', input: 'n' }, below: ['result'] },
  { below: ['counter'] },
];

export const memoLayout: ProblemLayout = [
  { panel: 'calls', title: ['calls · ', { code: 'climb(k)' }], badge: { label: 'n', input: 'n' }, below: ['result'] },
  { panel: 'memo', title: [{ code: 'memo' }, ' · k → ways'] },
  { below: ['counter'] },
];
