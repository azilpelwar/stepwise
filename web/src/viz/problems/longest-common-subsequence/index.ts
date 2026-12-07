/**
 * Longest Common Subsequence (P11): two approaches over two problem-scoped panel kinds that wrap the shared
 * StringView (`lcs-strings`) and DPTableView (`lcs-table`). Importing this module registers both kinds.
 */
import './views';
import type { ProblemModule } from '../types';
import { DP_TABLE_COUNTER, traceDpTable } from './dp-table.trace';
import { explainLcs } from './explainer';
import { inputs } from './inputs';
import { dpTableLayout, explainerLayout, twoRowLayout } from './layout';
import { matchedPairs } from './model';
import { referenceLcs } from './reference';
import { TWO_ROW_COUNTER, traceTwoRow } from './two-row.trace';

const longestCommonSubsequence: ProblemModule = {
  slug: 'longest-common-subsequence',
  explainer: explainLcs,
  explainerLayout,
  approaches: {
    'dp-table': {
      trace: traceDpTable,
      panelKinds: { strings: 'lcs-strings', dp: 'lcs-table' },
      effectKinds: ['fill', 'connect'],
      counterLabel: DP_TABLE_COUNTER,
      layout: dpTableLayout,
    },
    'two-row': {
      trace: traceTwoRow,
      panelKinds: { strings: 'lcs-strings', dp: 'lcs-table' },
      effectKinds: ['fill', 'move', 'exit'],
      counterLabel: TWO_ROW_COUNTER,
      layout: twoRowLayout,
    },
  },
  inputs,
  reference: referenceLcs,
  leadPanel: 'strings',
  orderInsensitive: false,
  resultDetails: (input, result) => {
    if (typeof result !== 'number') return [];
    if (result === 0) return ['no character in common'];
    const t1 = typeof input.text1 === 'string' ? input.text1 : '';
    const t2 = typeof input.text2 === 'string' ? input.text2 : '';
    return [
      `one longest: "${matchedPairs(t1, t2)
        .map(([a]) => t1[a])
        .join('')}"`,
    ];
  },
};

export default longestCommonSubsequence;
