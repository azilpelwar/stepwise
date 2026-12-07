/**
 * Merge Intervals (P12): explainer, two approaches with their signatures, inputs, reference. Same module shape as
 * Two Sum (D-035).
 */
import '../../engine/schemas/series';
import '../../engine/schemas/timeline';
import type { ProblemModule } from '../types';
import { EVENT_COUNT_COUNTER, traceEventCount } from './event-count.trace';
import { explainMergeIntervals } from './explainer';
import { inputs } from './inputs';
import { eventCountLayout, explainerLayout, sortAndSweepLayout } from './layout';
import { asIntervals, iv, mergeGroups } from './model';
import { referenceMergeIntervals } from './reference';
import { SORT_AND_SWEEP_COUNTER, traceSortAndSweep } from './sort-and-sweep.trace';

const mergeIntervals: ProblemModule = {
  slug: 'merge-intervals',
  explainer: explainMergeIntervals,
  explainerLayout,
  approaches: {
    'sort-and-sweep': {
      trace: traceSortAndSweep,
      panelKinds: { timeline: 'timeline' },
      effectKinds: ['move', 'value', 'enter'],
      counterLabel: SORT_AND_SWEEP_COUNTER,
      layout: sortAndSweepLayout,
    },
    'event-count': {
      trace: traceEventCount,
      panelKinds: { timeline: 'timeline', count: 'series' },
      effectKinds: ['enter', 'fly', 'move'],
      counterLabel: EVENT_COUNT_COUNTER,
      layout: eventCountLayout,
    },
  },
  inputs,
  reference: referenceMergeIntervals,
  leadPanel: 'timeline',
  orderInsensitive: false,
  resultDetails: (input, result) => {
    if (!Array.isArray(result)) return [];
    const intervals = asIntervals(input);
    const groups = mergeGroups(intervals);
    return groups.map((g) => {
      const parts = g.members.map((k) => iv(intervals[k] as number[]));
      const from =
        parts.length === 1
          ? 'on its own'
          : parts.length <= 3
            ? `from ${parts.join(' + ')}`
            : `from ${parts.length} intervals`;
      return `${iv(g.span)} ${from}`;
    });
  },
};

export default mergeIntervals;
