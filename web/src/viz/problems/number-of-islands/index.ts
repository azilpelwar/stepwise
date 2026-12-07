/**
 * Number of Islands (P08): two approaches over the lead `grid` panel. Depth-first flood fill "ink that runs deep
 * first" (default, with the call stack) and breadth-first flood fill "ripples outward" (with the queue).
 */
import '../../engine/schemas/grid';
import type { ProblemModule } from '../types';
import { BFS_COUNTER, traceBfs } from './bfs-flood.trace';
import { DFS_COUNTER, traceDfs } from './dfs-flood.trace';
import { explainIslands } from './explainer';
import { inputs } from './inputs';
import { bfsLayout, dfsLayout, explainerLayout } from './layout';
import { asIslands, islandsOf, plural } from './model';
import { referenceIslands } from './reference';

const numberOfIslands: ProblemModule = {
  slug: 'number-of-islands',
  explainer: explainIslands,
  explainerLayout,
  approaches: {
    'dfs-flood': {
      trace: traceDfs,
      panelKinds: { grid: 'grid', calls: 'calls' },
      effectKinds: ['connect'],
      counterLabel: DFS_COUNTER,
      layout: dfsLayout,
    },
    'bfs-flood': {
      trace: traceBfs,
      panelKinds: { grid: 'grid', queue: 'queue' },
      effectKinds: ['fly'],
      counterLabel: BFS_COUNTER,
      layout: bfsLayout,
    },
  },
  inputs,
  reference: referenceIslands,
  leadPanel: 'grid',
  orderInsensitive: false,
  resultDetails: (input, result) => {
    if (typeof result !== 'number') return [];
    if (result === 0) return ['no land on the map'];
    const sizes = islandsOf(asIslands(input).grid).map((cells) => cells.length);
    return [
      `${plural(result, 'island', 'islands')} of ${sizes.join(', ')} ${sizes.length === 1 && sizes[0] === 1 ? 'cell' : 'cells'}`,
    ];
  },
};

export default numberOfIslands;
