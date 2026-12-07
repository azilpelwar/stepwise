/**
 * Panel layouts: the lead `s` string with the goal line and output / result card. Window with jumps adds the jump
 * row and a 3fr / 2fr row with `lastSeen` and the counter column; window with a set has the `window` set beside the
 * counter column (counter + comparison bars).
 */
import type { ProblemLayout } from '../types';

export const explainerLayout: ProblemLayout = [
  { panel: 's', title: [{ code: 's' }], below: ['goal', 'result'], options: { noPointerRow: true } },
];

export const windowJumpLayout: ProblemLayout = [
  // Room for the jump arc on every frame, so the cells don't shift when it appears.
  {
    panel: 's',
    title: [{ code: 's' }, ' · window ', { code: 'left' }, '…', { code: 'right' }],
    below: ['result'],
    options: { arcRoom: 1 },
  },
  { panel: 'jump' },
  {
    columns: [
      { panel: 'lastSeen', title: [{ code: 'lastSeen' }, ' · char → last index'], options: { showNames: true } },
      { below: ['counter'] },
    ],
    template: '3fr 2fr',
  },
];

export const windowSetLayout: ProblemLayout = [
  { panel: 's', title: [{ code: 's' }, ' · window ', { code: 'left' }, '…', { code: 'right' }], below: ['result'] },
  {
    columns: [{ panel: 'window', title: [{ code: 'window' }, ' · characters inside'] }, { below: ['counter'] }],
    template: '3fr 2fr',
  },
];
