/**
 * Invert Binary Tree input and the helpers its explainer and tracers share: the level-order input built into a
 * mutable binary tree (node ids = the level-order index, so a node keeps its id when it moves), the `tree` panel,
 * labels that read with or without scenario names (EN-10), and the LeetCode level-order output.
 */
import type { TreeLevel, TreeNodeState, TreePointer, TreeViewState } from '../../engine/schemas/tree';
import type { Json, ProblemInput, Scenario, VisualState } from '../../engine/types';
import { nameAt } from '../scenarioNames';

export type InvertInput = { root: Array<number | null> };

export function asInvert(input: ProblemInput): InvertInput {
  const raw = (input.root as Array<number | null> | undefined) ?? [];
  return { root: [...raw] };
}

/** A node of the working tree: value, children by id, and its position in the input (for scenario names). */
export type TNode = { id: string; value: number; left: string | null; right: string | null; index: number };
export type Tree = { root: string | null; nodes: Map<string, TNode> };

export const nodeId = (index: number): string => `t${index}`;

/** LeetCode's level-order build: each non-null node takes the next two entries as its left and right child. */
export function buildTree(values: ReadonlyArray<number | null>): Tree {
  const nodes = new Map<string, TNode>();
  if (values.length === 0 || values[0] === null || values[0] === undefined) return { root: null, nodes };
  const make = (index: number): TNode => {
    const node: TNode = { id: nodeId(index), value: values[index] as number, left: null, right: null, index };
    nodes.set(node.id, node);
    return node;
  };
  const queue: TNode[] = [make(0)];
  let i = 1;
  for (let k = 0; k < queue.length && i < values.length; k++) {
    const parent = queue[k] as TNode;
    for (const side of ['left', 'right'] as const) {
      if (i < values.length && values[i] !== null && values[i] !== undefined) {
        const child = make(i);
        parent[side] = child.id;
        queue.push(child);
      }
      i++;
    }
  }
  return { root: nodeId(0), nodes };
}

export function cloneTree(t: Tree): Tree {
  return { root: t.root, nodes: new Map([...t.nodes].map(([id, n]) => [id, { ...n }])) };
}

/** The mirror image of a tree (same ids), built without touching `t`. */
export function mirrored(t: Tree): Tree {
  const out = cloneTree(t);
  for (const n of out.nodes.values()) [n.left, n.right] = [n.right, n.left];
  return out;
}

/** LeetCode level-order output: values with null for missing children, trailing nulls dropped. */
export function levelOrder(t: Tree): Array<number | null> {
  if (t.root === null) return [];
  const out: Array<number | null> = [];
  const queue: Array<string | null> = [t.root];
  for (let k = 0; k < queue.length; k++) {
    const id = queue[k] ?? null;
    const n = id === null ? undefined : t.nodes.get(id);
    if (!n) {
      out.push(null);
      continue;
    }
    out.push(n.value);
    queue.push(n.left, n.right);
  }
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}

/** Node ids in level order (breadth first), each with its depth. */
export function byLevel(t: Tree): Array<{ id: string; depth: number }> {
  if (t.root === null) return [];
  const out: Array<{ id: string; depth: number }> = [{ id: t.root, depth: 0 }];
  for (let k = 0; k < out.length; k++) {
    const { id, depth } = out[k] as { id: string; depth: number };
    const n = t.nodes.get(id);
    for (const c of [n?.left, n?.right]) if (c) out.push({ id: c, depth: depth + 1 });
  }
  return out;
}

/** Number of levels (0 for the empty tree). */
export function height(t: Tree): number {
  return byLevel(t).reduce((h, x) => Math.max(h, x.depth + 1), 0);
}

/** Ids of the subtree under `id` (itself included). */
export function subtree(t: Tree, id: string | null): string[] {
  if (id === null) return [];
  const out: string[] = [];
  const stack = [id];
  while (stack.length > 0) {
    const cur = stack.pop() as string;
    out.push(cur);
    const n = t.nodes.get(cur);
    if (n?.right) stack.push(n.right);
    if (n?.left) stack.push(n.left);
  }
  return out;
}

export type Names = Scenario['names'] | undefined;

/** Scenario name of a node (by its index in the level-order input), or undefined. */
export function nodeName(names: Names, values: ReadonlyArray<number | null>, n: TNode | undefined): string | undefined {
  return n ? nameAt(names, 'root', n.index, values[n.index] as Json) : undefined;
}

/** "Ops (3)" with names, "node 3" without (EN-10). */
export function label(names: Names, values: ReadonlyArray<number | null>, n: TNode | undefined): string {
  if (!n) return 'null';
  const name = nodeName(names, values, n);
  return name ? `${name} (${n.value})` : `node ${n.value}`;
}

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export type TreeExtras = {
  pointers?: TreePointer[];
  levels?: TreeLevel[];
  axis?: boolean;
  ghost?: Tree;
  ghostLabel?: string;
};

function nodeStates(
  t: Tree,
  values: ReadonlyArray<number | null>,
  names: Names,
  state: (id: string) => VisualState,
): TreeNodeState[] {
  return [...t.nodes.values()]
    .sort((a, b) => a.index - b.index)
    .map((n) => {
      const node: TreeNodeState = { id: n.id, value: n.value, state: state(n.id), children: [n.left, n.right] };
      const name = nodeName(names, values, n);
      if (name) node.name = name;
      return node;
    });
}

/** The `tree` panel for the working tree `t`. */
export function treePanel(
  t: Tree,
  values: ReadonlyArray<number | null>,
  names: Names,
  state: (id: string) => VisualState,
  extras: TreeExtras = {},
): TreeViewState {
  const panel: TreeViewState = {
    kind: 'tree',
    root: t.root,
    nodes: nodeStates(t, values, names, state),
    pointers: extras.pointers ?? [],
  };
  if (extras.levels) panel.levels = extras.levels;
  if (extras.axis) panel.axis = true;
  if (extras.ghost) {
    const g = extras.ghost;
    panel.ghost = {
      root: g.root,
      nodes: nodeStates(g, values, undefined, () => 'ghost'),
      ...(extras.ghostLabel ? { label: extras.ghostLabel } : {}),
    };
  }
  return panel;
}
