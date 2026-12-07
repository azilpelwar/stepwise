/**
 * Invert Binary Tree · level by level with a queue. Signature "mirror level by level, top down" (§9 P07): panels
 * `tree` and `queue`. The root enters the queue; each dequeued node `swap`s its children at once, then each child
 * `fly`s from the tree into the back of the queue; a level band shows which level is being mirrored. Counter: nodes
 * visited. Both approaches take O(n) time, so the final "Same answer, … memory" compares the queue's peak size with
 * the recursive approach's deepest call stack (D-025).
 */
import type { QueueItem, QueueViewState } from '../../engine/schemas/queue';
import type { TreeLevel } from '../../engine/schemas/tree';
import type { Effect, Frame, Json, Tracer, VisualState } from '../../engine/types';
import {
  asInvert,
  buildTree,
  byLevel,
  height,
  label,
  levelOrder,
  nodeName,
  plural,
  treePanel,
  type TNode,
} from './model';

export const BFS_COUNTER = 'nodes visited';

/** "Same answer, more|less|same memory" (D-025). */
export function memoryLabel(mine: number, optimal: number): string {
  return `Same answer, ${mine > optimal ? 'more' : mine < optimal ? 'less' : 'same'} memory`;
}

export const traceBfs: Tracer = (input, options) => {
  const { root: values } = asInvert(input);
  const names = options?.names;
  const tree = buildTree(values);
  const frames: Frame[] = [];
  const depthOf = new Map(byLevel(tree).map((x) => [x.id, x.depth]));
  // The recursive approach's deepest stack: one call per level on the longest path, plus the call on null below it.
  const recursiveDepth = height(tree) + 1;
  const queue: string[] = [];
  const done = new Set<string>();
  let visited = 0;
  let peak = 0;

  const get = (id: string | null): TNode | undefined => (id === null ? undefined : tree.nodes.get(id));
  const lbl = (id: string | null) => label(names, values, get(id));
  const queueValues = (): Json => queue.map((id) => (get(id) as TNode).value);

  const queuePanel = (leaving?: string, entering?: string): QueueViewState => {
    const item = (id: string, state: VisualState, exit?: boolean): QueueItem => {
      const n = get(id) as TNode;
      const it: QueueItem = { id, value: n.value, state };
      const name = nodeName(names, values, n);
      if (name) it.name = name;
      if (exit) it.exit = true;
      return it;
    };
    return {
      kind: 'queue',
      items: [
        ...(leaving ? [item(leaving, 'active', true)] : []),
        ...queue.map((id) => item(id, id === entering ? 'new' : 'default')),
      ],
    };
  };
  const levels = (depth: number | null): TreeLevel[] => {
    if (depth === null) return [];
    const out: TreeLevel[] = [];
    for (let d = 0; d < depth; d++) out.push({ depth: d, state: 'done' });
    out.push({ depth, label: `level ${depth}`, state: 'range' });
    return out;
  };
  const states =
    (current: string | null, entering?: string, final = false) =>
    (id: string): VisualState =>
      final ? 'found' : id === current ? 'active' : id === entering ? 'new' : done.has(id) ? 'done' : 'default';
  const push = (
    f: Omit<Frame, 'counter' | 'panels' | 'vars'>,
    current: string | null,
    opts: { leaving?: string; entering?: string; final?: boolean } = {},
  ) => {
    const staying = queue.length;
    peak = Math.max(peak, staying);
    const depth = current === null ? (queue[0] ? (depthOf.get(queue[0]) ?? 0) : null) : (depthOf.get(current) ?? 0);
    frames.push({
      ...f,
      panels: {
        tree: treePanel(tree, values, names, states(current, opts.entering, opts.final), {
          pointers: current === null ? [] : [{ name: 'node', node: current, primary: true }],
          levels: opts.final ? [] : levels(depth),
        }),
        queue: queuePanel(opts.leaving, opts.entering),
      },
      vars: [
        ['node', current === null ? '—' : (get(current) as TNode).value],
        ['queue', queueValues()],
      ],
      counter: { label: BFS_COUNTER, value: visited },
    });
  };

  const finish = () => {
    const mine = peak;
    push(
      {
        step: 'return',
        narration:
          tree.root === null
            ? 'Return null, the empty tree. No queue was needed.'
            : `The queue is empty: every level is mirrored. Return the root, ${lbl(tree.root)}.`,
        keyMoment: { label: memoryLabel(mine, recursiveDepth) },
        compare: {
          mine,
          optimal: recursiveDepth,
          mineLabel: `Queue · ${plural(mine, 'node', 'nodes')} at most`,
          optimalLabel: `Recursive · ${plural(recursiveDepth, 'call', 'calls')} deep`,
        },
        result: levelOrder(tree),
      },
      null,
      { final: true },
    );
  };

  if (tree.root === null) {
    push({ step: 'init', narration: 'root is null: there is no tree to mirror, so no queue is needed.' }, null);
    finish();
    return frames;
  }

  queue.push(tree.root);
  push(
    {
      step: 'init',
      narration: `Start a queue holding only the root, ${lbl(tree.root)}. Nodes leave it in level order.`,
    },
    null,
  );

  while (queue.length > 0) {
    const id = queue.shift() as string;
    const node = get(id) as TNode;
    visited++;
    const depth = depthOf.get(id) ?? 0;
    push({ step: 'dequeue', narration: `Take ${lbl(id)} from the front of the queue (level ${depth}).` }, id, {
      leaving: id,
    });

    const [a, b] = [node.left, node.right];
    node.left = b;
    node.right = a;
    done.add(id);
    const isRoot = id === tree.root;
    const last = queue.length === 0 && a === null && b === null;
    const narration =
      a === null && b === null
        ? `${lbl(id)} has no children: the swap changes nothing.${last ? ' That was the last node.' : ''}`
        : a !== null && b !== null
          ? `Swap ${lbl(id)}'s children now: ${lbl(a)} goes right, ${lbl(b)} goes left. Their own children swap later.`
          : `Swap ${lbl(id)}'s children now: ${lbl(a ?? b)} moves to the ${a !== null ? 'right' : 'left'}.`;
    const keyMoment = isRoot ? { label: 'Root swapped' } : last ? { label: 'Last level done' } : undefined;
    push({ step: 'swap', narration, ...(keyMoment ? { keyMoment } : {}) }, id);

    for (const side of ['left', 'right'] as const) {
      const child = node[side];
      if (child === null) continue;
      queue.push(child);
      const c = get(child) as TNode;
      const effects: Effect[] = [
        { kind: 'fly', from: { panel: 'tree', id: child }, to: { panel: 'queue', id: child }, label: String(c.value) },
      ];
      push(
        {
          step: 'enqueue',
          narration: `Queue ${lbl(child)}, now on the ${side}, so its own children get swapped on a later turn.`,
          effects,
        },
        id,
        { entering: child },
      );
    }
  }

  finish();
  return frames;
};
