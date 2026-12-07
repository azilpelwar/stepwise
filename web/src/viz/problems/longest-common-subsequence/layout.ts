/**
 * Panel layouts for the Longest Common Subsequence page: the lead `strings` panel (text1 above text2) with the goal
 * line and the output / result card, then the approach's table at full width, then the counter (counter +
 * comparison bars).
 */
import type { ProblemLayout } from '../types';

const stringsTitle = [{ code: 'text1' }, ' and ', { code: 'text2' }] as const;

export const explainerLayout: ProblemLayout = [{ panel: 'strings', title: stringsTitle, below: ['goal', 'result'] }];

export const dpTableLayout: ProblemLayout = [
  { panel: 'strings', title: stringsTitle, below: ['result'] },
  { panel: 'dp', title: [{ code: 'dp[i][j]' }, ' · longest for the first i and j characters'] },
  { below: ['counter'] },
];

export const twoRowLayout: ProblemLayout = [
  { panel: 'strings', title: stringsTitle, below: ['result'] },
  { panel: 'dp', title: [{ code: 'prev' }, ' and ', { code: 'curr' }, ' · the only rows kept'] },
  { below: ['counter'] },
];
