/**
 * Climbing Stairs (P10): three approaches on two owned primitives, RecursionTreeView (`rtree`) and DPTableView
 * (`dp`). Importing this module registers both panel schemas (views register in primitives/panelViews.ts).
 */
import '../../engine/schemas/dp';
import '../../engine/schemas/rtree';
import type { ProblemModule } from '../types';
import { BOTTOM_UP_COUNTER, traceBottomUp } from './bottom-up.trace';
import { explainClimbingStairs } from './explainer';
import { inputs } from './inputs';
import { bottomUpLayout, explainerLayout, memoLayout, recursionLayout } from './layout';
import { MEMO_COUNTER, traceMemo } from './memo.trace';
import { RECURSION_COUNTER, traceRecursion } from './recursion.trace';
import { referenceClimbingStairs } from './reference';

/** EN-9: the staircase carries over from the explainer to bottom-up; the call-tree approaches lead with the tree. */
export const LEAD_PANEL_EXEMPT = ['recursion', 'memo'] as const;

const climbingStairs: ProblemModule = {
  slug: 'climbing-stairs',
  explainer: explainClimbingStairs,
  explainerLayout,
  approaches: {
    recursion: {
      trace: traceRecursion,
      panelKinds: { calls: 'rtree' },
      effectKinds: ['enter', 'connect'],
      counterLabel: RECURSION_COUNTER,
      layout: recursionLayout,
    },
    memo: {
      trace: traceMemo,
      panelKinds: { calls: 'rtree', memo: 'dp' },
      effectKinds: ['enter', 'connect', 'fly', 'fill'],
      counterLabel: MEMO_COUNTER,
      layout: memoLayout,
    },
    'bottom-up': {
      trace: traceBottomUp,
      panelKinds: { stairs: 'dp' },
      effectKinds: ['fill', 'connect', 'move'],
      counterLabel: BOTTOM_UP_COUNTER,
      layout: bottomUpLayout,
    },
  },
  inputs,
  reference: referenceClimbingStairs,
  leadPanel: 'stairs',
  leadPanelExempt: LEAD_PANEL_EXEMPT,
  orderInsensitive: false,
  resultDetails: (input, result) => {
    const n = input.n as number;
    return typeof result === 'number' ? [`${result} ${result === 1 ? 'way' : 'ways'} to reach step ${n}`] : [];
  },
};

export default climbingStairs;
