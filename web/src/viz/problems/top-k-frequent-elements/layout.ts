/**
 * Panel layouts for the Top K Frequent page: the lead `nums` panel with the `k` badge; the explainer's grouped
 * columns; for both approaches a row with `count` and the counter column (counter + comparison bars), then the
 * approach's structure full width (the heap's tree and array, or the shelves) so the maximum input fits (VS-55).
 */
import type { LayoutRow, ProblemLayout } from '../types';

export const explainerLayout: ProblemLayout = [
  { panel: 'nums', title: [{ code: 'nums' }], badge: { label: 'k', input: 'k' }, below: ['goal'] },
  { panel: 'groups', title: ['equal values, stacked'], below: ['result'] },
];

const countRow: LayoutRow = {
  columns: [{ panel: 'count', title: [{ code: 'count' }, ' · value → times seen'] }, { below: ['counter'] }],
  template: '3fr 2fr',
};

export const heapLayout: ProblemLayout = [
  { panel: 'nums', title: [{ code: 'nums' }], badge: { label: 'k', input: 'k' }, below: ['result'] },
  countRow,
  { panel: 'heap', title: [{ code: 'heap' }, ' · min-heap of (count, value), smallest on top'] },
];

export const bucketSortLayout: ProblemLayout = [
  { panel: 'nums', title: [{ code: 'nums' }], badge: { label: 'k', input: 'k' }, below: ['result'] },
  countRow,
  { panel: 'buckets', title: [{ code: 'buckets' }, ' · one shelf per count'] },
];
