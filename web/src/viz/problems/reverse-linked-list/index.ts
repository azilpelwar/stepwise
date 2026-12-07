/**
 * Reverse Linked List (P06): two approaches over the lead `list` panel. Iterative "flip one arrow, walk on"
 * (default) and recursive "dive to the end, flip on the way back" with the call stack.
 */
import type { Json } from '../../engine/types';
import type { ProblemModule } from '../types';
import { explainReverse } from './explainer';
import { inputs } from './inputs';
import { ITERATIVE_COUNTER, traceIterative } from './iterative.trace';
import { explainerLayout, iterativeLayout, recursiveLayout } from './layout';
import { asReverse, chain, headNames } from './model';
import { RECURSIVE_COUNTER, traceRecursive } from './recursive.trace';
import { referenceReverse } from './reference';

const reverseLinkedList: ProblemModule = {
  slug: 'reverse-linked-list',
  explainer: explainReverse,
  explainerLayout,
  approaches: {
    iterative: {
      trace: traceIterative,
      panelKinds: { list: 'list' },
      effectKinds: ['connect', 'move'],
      counterLabel: ITERATIVE_COUNTER,
      layout: iterativeLayout,
    },
    recursive: {
      trace: traceRecursive,
      panelKinds: { list: 'list', calls: 'calls' },
      effectKinds: ['connect', 'enter'],
      counterLabel: RECURSIVE_COUNTER,
      layout: recursiveLayout,
    },
  },
  inputs,
  reference: referenceReverse,
  leadPanel: 'list',
  orderInsensitive: false,
  resultDetails: (input, result, names) => {
    if (!Array.isArray(result)) return [];
    const values = result as Json[] as number[];
    if (values.length === 0) return ['head is null'];
    const { head } = asReverse(input);
    const named = headNames(names, head);
    const lines = [chain(values)];
    if (named.every((x) => x)) lines.push([...named].reverse().join(' → '));
    return lines;
  },
};

export default reverseLinkedList;
