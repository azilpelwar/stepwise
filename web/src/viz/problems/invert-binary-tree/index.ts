/**
 * Invert Binary Tree (P07): two approaches over the lead `tree` panel. Recursive DFS "mirror from the bottom up"
 * (default, with the call stack) and BFS "mirror level by level, top down" (with the queue).
 */
import type { Json } from '../../engine/types';
import type { ProblemModule } from '../types';
import { BFS_COUNTER, traceBfs } from './bfs-queue.trace';
import { explainInvert } from './explainer';
import { inputs } from './inputs';
import { bfsLayout, explainerLayout, recursiveLayout } from './layout';
import { asInvert, buildTree, mirrored, nodeName } from './model';
import { RECURSIVE_COUNTER, traceRecursive } from './recursive-dfs.trace';
import { referenceInvert } from './reference';

const invertBinaryTree: ProblemModule = {
  slug: 'invert-binary-tree',
  explainer: explainInvert,
  explainerLayout,
  approaches: {
    'recursive-dfs': {
      trace: traceRecursive,
      panelKinds: { tree: 'tree', calls: 'calls' },
      effectKinds: ['swap', 'enter'],
      counterLabel: RECURSIVE_COUNTER,
      layout: recursiveLayout,
    },
    'bfs-queue': {
      trace: traceBfs,
      panelKinds: { tree: 'tree', queue: 'queue' },
      effectKinds: ['swap', 'fly'],
      counterLabel: BFS_COUNTER,
      layout: bfsLayout,
    },
  },
  inputs,
  reference: referenceInvert,
  leadPanel: 'tree',
  orderInsensitive: false,
  resultDetails: (input, result, names) => {
    if (!Array.isArray(result)) return [];
    if (result.length === 0) return ['root is null'];
    const values = (result as Json[]).map((v) => (v === null ? 'null' : String(v)));
    const lines = [`level order: [${values.join(', ')}]`];
    // With scenario names: the top two levels of the mirrored tree, left to right.
    const { root } = asInvert(input);
    const tree = mirrored(buildTree(root));
    const top = tree.root === null ? undefined : tree.nodes.get(tree.root);
    if (top && names) {
      const kids = [top.left, top.right]
        .map((id) => (id === null ? undefined : tree.nodes.get(id)))
        .filter((n) => n !== undefined);
      const named = [top, ...kids].map((n) => nodeName(names, root, n));
      if (kids.length > 0 && named.every((x) => x)) lines.push(`${named[0]} → ${named.slice(1).join(', ')}`);
    }
    return lines;
  },
};

export default invertBinaryTree;
