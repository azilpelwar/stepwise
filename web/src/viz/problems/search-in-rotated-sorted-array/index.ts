/**
 * Search in Rotated Sorted Array (P05): explainer, two approaches with their signatures (panel kinds, motions,
 * counter) and layouts, inputs, an independent reference. Same shape as Two Sum's module.
 */
import type { ProblemModule } from '../types';
import { BINARY_SEARCH_COUNTER, traceBinarySearch } from './binary-search.trace';
import { explainSearch } from './explainer';
import { inputs } from './inputs';
import { binarySearchLayout, explainerLayout, linearScanLayout } from './layout';
import { LINEAR_SCAN_COUNTER, traceLinearScan } from './linear-scan.trace';
import { asSearch } from './model';
import { referenceSearch } from './reference';

const searchInRotatedSortedArray: ProblemModule = {
  slug: 'search-in-rotated-sorted-array',
  explainer: explainSearch,
  explainerLayout,
  approaches: {
    'linear-scan': {
      trace: traceLinearScan,
      panelKinds: { nums: 'array' },
      effectKinds: ['move'],
      counterLabel: LINEAR_SCAN_COUNTER,
      layout: linearScanLayout,
    },
    'binary-search': {
      trace: traceBinarySearch,
      panelKinds: { nums: 'array', half: 'need' },
      effectKinds: ['move', 'fold'],
      counterLabel: BINARY_SEARCH_COUNTER,
      layout: binarySearchLayout,
    },
  },
  inputs,
  reference: referenceSearch,
  leadPanel: 'nums',
  orderInsensitive: false,
  resultDetails: (input, result) => {
    if (typeof result !== 'number' || result < 0) return ['not in nums'];
    const { nums } = asSearch(input);
    return [`index ${result} → ${nums[result]}`];
  },
};

export default searchInRotatedSortedArray;
