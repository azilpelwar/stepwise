/**
 * Top K Frequent Elements (P13). Same module shape as Two Sum: explainer, one tracer per approach with its signature
 * (panel kinds, motions, counter) and layout, inputs, an independent reference. Importing it registers the HeapView
 * and BucketView views, which ship in this problem's own chunk (NFR-1). The heap and bucket schemas are small and are
 * also imported globally by engine/schemas/index.ts (kept there so engine checks validate every panel kind); the
 * imports below only make this module self-contained.
 */
import '../../engine/schemas/heap';
import '../../engine/schemas/bucket';
import { BucketView } from '../../primitives/BucketView';
import { HeapView } from '../../primitives/HeapView';
import { registerPanelView } from '../../primitives/panelViews';
import type { ProblemModule } from '../types';
import { BUCKET_COUNTER, traceBucketSort } from './bucket-sort.trace';
import { explainTopK } from './explainer';
import { HEAP_COUNTER, traceHeap } from './heap.trace';
import { inputs } from './inputs';
import { bucketSortLayout, explainerLayout, heapLayout } from './layout';
import { asTopK, countValues, nameOf, numsNames, times } from './model';
import { referenceTopK } from './reference';

registerPanelView('heap', HeapView);
registerPanelView('bucket', BucketView);

const topKFrequentElements: ProblemModule = {
  slug: 'top-k-frequent-elements',
  explainer: explainTopK,
  explainerLayout,
  approaches: {
    heap: {
      trace: traceHeap,
      panelKinds: { nums: 'array', count: 'hashmap', heap: 'heap' },
      effectKinds: ['fly', 'swap', 'exit', 'value'],
      counterLabel: HEAP_COUNTER,
      layout: heapLayout,
    },
    'bucket-sort': {
      trace: traceBucketSort,
      panelKinds: { nums: 'array', count: 'hashmap', buckets: 'bucket' },
      effectKinds: ['fly', 'enter', 'value', 'emphasize'],
      counterLabel: BUCKET_COUNTER,
      layout: bucketSortLayout,
    },
  },
  inputs,
  reference: referenceTopK,
  leadPanel: 'nums',
  orderInsensitive: true,
  resultDetails: (input, result, names) => {
    if (!Array.isArray(result)) return [];
    const { nums } = asTopK(input);
    const count = countValues(nums);
    const named = numsNames(names, nums);
    return result.map((v) => {
      const value = v as number;
      const name = nameOf(nums, named, value);
      return `${value} → ${times(count.get(value) ?? 0)}${name ? ` · ${name}` : ''}`;
    });
  },
};

export default topKFrequentElements;
