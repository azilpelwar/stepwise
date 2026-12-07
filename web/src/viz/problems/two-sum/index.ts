/**
 * Two Sum (P01): the reference problem module. Later problems copy this shape: explainer, one tracer per approach
 * with its signature (panel kinds, motions, counter) and layout, inputs, an independent reference.
 */
import type { ProblemModule } from '../types';
import { BRUTE_FORCE_COUNTER, traceBruteForce } from './brute-force.trace';
import { explainTwoSum } from './explainer';
import { HASH_MAP_COUNTER, traceHashMap } from './hash-map.trace';
import { inputs } from './inputs';
import { bruteForceLayout, explainerLayout, hashMapLayout } from './layout';
import { asTwoSum, numsNames } from './model';
import { referenceTwoSum } from './reference';

const twoSum: ProblemModule = {
  slug: 'two-sum',
  explainer: explainTwoSum,
  explainerLayout,
  approaches: {
    'brute-force': {
      trace: traceBruteForce,
      panelKinds: { nums: 'array', pairs: 'pairgrid' },
      effectKinds: ['connect', 'fill'],
      counterLabel: BRUTE_FORCE_COUNTER,
      layout: bruteForceLayout,
    },
    'hash-map': {
      trace: traceHashMap,
      panelKinds: { nums: 'array', need: 'need', seen: 'hashmap' },
      effectKinds: ['fly', 'link'],
      counterLabel: HASH_MAP_COUNTER,
      layout: hashMapLayout,
    },
  },
  inputs,
  reference: referenceTwoSum,
  leadPanel: 'nums',
  orderInsensitive: true,
  resultDetails: (input, result, names) => {
    if (!Array.isArray(result)) return [];
    const { nums } = asTwoSum(input);
    const named = numsNames(names, nums);
    return result.map((q) => {
      const k = q as number;
      const name = named[k];
      return `index ${k} → ${nums[k]}${name ? ` · ${name}` : ''}`;
    });
  },
};

export default twoSum;
