/**
 * Invert Binary Tree · recursive DFS (default). Signature "mirror from the bottom up" (§9 P07): panels `tree` and
 * `calls`. Calls descend left first; a call on a missing child returns null at once; each node `swap`s its two
 * (already mirrored) subtrees as its call returns, so the finished, mirrored part (`done`) spreads upward until the
 * root swaps. The open call path is a `range`; the return value shows one step before the frame pops.
 * Counter: nodes visited.
 */
import type { CallFrame, CallStackViewState } from '../../engine/schemas/calls';
import type { Frame, Json, Tracer, VisualState } from '../../engine/types';
import { asInvert, buildTree, label, levelOrder, nodeName, plural, subtree, treePanel, type TNode } from './model';

export const RECURSIVE_COUNTER = 'nodes visited';
const FN = 'invertTree';

type Call = { id: string; node: string | null };

export const traceRecursive: Tracer = (input, options) => {
  const { root: values } = asInvert(input);
  const names = options?.names;
  const tree = buildTree(values);
  const frames: Frame[] = [];
  const stack: Call[] = [];
  const done = new Set<string>();
  let calls = 0;
  let visited = 0;
  let firstSwap = true;

  const get = (id: string | null): TNode | undefined => (id === null ? undefined : tree.nodes.get(id));
  const lbl = (id: string | null) => label(names, values, get(id));
  const show = (v: Json | undefined): Json => (v === undefined ? '—' : v);

  const callsPanel = (returns?: string): CallStackViewState => ({
    kind: 'calls',
    frames: stack.map((c, d): CallFrame => {
      const top = d === stack.length - 1;
      const n = get(c.node);
      const frame: CallFrame = {
        id: c.id,
        fn: FN,
        args: n ? String(n.value) : 'null',
        state: top ? 'active' : 'default',
      };
      const name = nodeName(names, values, n);
      if (name) frame.note = name;
      if (top && returns !== undefined) frame.returns = returns;
      return frame;
    }),
  });
  /** The node of the top call (null inside a call on a missing child). */
  const current = (): string | null => stack[stack.length - 1]?.node ?? null;
  const onPath = () => new Set(stack.map((c) => c.node).filter((id): id is string => id !== null));
  const state = (final: boolean) => {
    const cur = current();
    const path = onPath();
    return (id: string): VisualState =>
      final ? 'found' : id === cur ? 'active' : done.has(id) ? 'done' : path.has(id) ? 'range' : 'default';
  };
  const panelNow = (final = false) => {
    const cur = current();
    return treePanel(tree, values, names, state(final), {
      pointers: cur === null ? [] : [{ name: 'root', node: cur, primary: true }],
    });
  };
  const push = (f: Omit<Frame, 'counter' | 'panels'>, returns?: string, final = false) =>
    frames.push({
      ...f,
      panels: { tree: panelNow(final), calls: callsPanel(returns) },
      counter: { label: RECURSIVE_COUNTER, value: visited },
    });
  const call = (node: string | null) => {
    stack.push({ id: `c${calls}`, node });
    calls++;
    if (node !== null) visited++;
  };

  /** The call on `id` is on top and shown; mirror its subtree. Returns when its swap (and return-up) is shown. */
  const visit = (id: string): void => {
    const node = get(id) as TNode;
    const results: { left?: Json; right?: Json } = {};
    const vars = (): Frame['vars'] => [
      ['root', node.value],
      ['left', show(results.left)],
      ['right', show(results.right)],
    ];
    for (const side of ['left', 'right'] as const) {
      const child = node[side];
      if (child === null) {
        call(null);
        push(
          {
            step: 'null',
            narration: `${lbl(id)} has no ${side} child: ${FN}(null) returns null at once.`,
            vars: [
              ['root', null],
              ['left', '—'],
              ['right', '—'],
            ],
          },
          'null',
        );
        stack.pop();
        results[side] = null;
      } else {
        call(child);
        push({
          step: 'call',
          narration: `${lbl(id)} first mirrors its ${side} subtree: call ${FN} on ${lbl(child)}.`,
          vars: [
            ['root', (get(child) as TNode).value],
            ['left', '—'],
            ['right', '—'],
          ],
        });
        visit(child);
        results[side] = (get(child) as TNode).value;
      }
    }

    // Both subtrees are mirrored: swap them.
    const [a, b] = [node.left, node.right];
    node.left = b;
    node.right = a;
    for (const s of subtree(tree, id)) done.add(s);
    const isRoot = id === tree.root;
    const moves = a !== null || b !== null;
    const narration = isRoot
      ? `Back at the root ${lbl(id)}: swap its two mirrored subtrees. Now the whole tree is mirrored.`
      : !moves
        ? `${lbl(id)} is a leaf: swapping two empty children changes nothing.`
        : a !== null && b !== null
          ? `Both subtrees of ${lbl(id)} are mirrored. Swap them: ${lbl(a)} goes right, ${lbl(b)} goes left.`
          : `${lbl(id)} has one mirrored subtree: the swap moves ${lbl(a ?? b)} to the ${a !== null ? 'right' : 'left'}.`;
    const keyMoment = isRoot ? { label: 'Root swapped' } : moves && firstSwap ? { label: 'First swap' } : undefined;
    if (moves && !isRoot) firstSwap = false;
    push({ step: 'swap', narration, vars: vars(), ...(keyMoment ? { keyMoment } : {}) });

    if (!isRoot) {
      const parent = stack[stack.length - 2]?.node ?? null;
      push(
        {
          step: 'return-up',
          narration: `The subtree under ${lbl(id)} is mirrored: return ${lbl(id)} to its parent, ${lbl(parent)}.`,
          vars: vars(),
        },
        String(node.value),
      );
      stack.pop();
    }
  };

  call(tree.root);
  if (tree.root === null) {
    push({
      step: 'init',
      narration: `Call ${FN} on root, which is null: the tree is empty.`,
      vars: [
        ['root', null],
        ['left', '—'],
        ['right', '—'],
      ],
    });
    push(
      {
        step: 'null',
        narration: 'root is null: there is nothing to mirror. Return null.',
        vars: [
          ['root', null],
          ['left', '—'],
          ['right', '—'],
        ],
        keyMoment: { label: 'Nothing to mirror' },
      },
      'null',
    );
    push(
      {
        step: 'return',
        narration: `Return null, the empty tree. ${plural(visited, 'node', 'nodes')} visited.`,
        vars: [
          ['root', null],
          ['left', '—'],
          ['right', '—'],
        ],
        result: [],
      },
      'null',
      true,
    );
    return frames;
  }

  const root = get(tree.root) as TNode;
  push({
    step: 'init',
    narration: `Call ${FN} on the root, ${lbl(root.id)}. Each call mirrors the subtree under its node.`,
    vars: [
      ['root', root.value],
      ['left', '—'],
      ['right', '—'],
    ],
  });
  visit(root.id);

  const result: Json = levelOrder(tree);
  push(
    {
      step: 'return',
      narration: `Return the root, ${lbl(root.id)}: every node swapped its children, ${plural(visited, 'node', 'nodes')} visited.`,
      vars: [
        ['root', root.value],
        // `left` / `right` hold the mirrored old subtrees: after the swap, root.right and root.left.
        ['left', root.right === null ? null : (get(root.right) as TNode).value],
        ['right', root.left === null ? null : (get(root.left) as TNode).value],
      ],
      result,
    },
    String(root.value),
    true,
  );
  return frames;
};
