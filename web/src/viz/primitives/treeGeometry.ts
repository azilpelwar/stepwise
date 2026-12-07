/**
 * TreeView geometry (VS-15, VS-51, VS-55): node positions from the tidy layout shared with RecursionTreeView, with
 * phantom slots for missing binary children (a lone right child stays right of its parent), plus the NFR-2
 * description of a tree panel.
 *
 * The layout of a node with two children is symmetric in them, so a mirrored tree is laid out as the exact mirror
 * image: a subtree swap moves nodes between mirrored places.
 */
import type { TreeGhost, TreeNodeState, TreeViewState } from '../engine/schemas/tree';
import type { PanelState } from '../engine/types';
import { formatValue } from './format';
import { tidyLayout, type TreeNodeLike } from './rtreeLayout';

export type TreeShape = { root: string | null; nodes: readonly TreeNodeState[] };

/** Geometry in px. `slot` = horizontal distance between neighbouring layout slots. */
export type TreeGeo = { node: number; slot: number; level: number; top: number; gutter: number };

export const TREE_TAG_H = 22;

/**
 * VS-51 40px nodes (34px compact). Named trees get wider slots and taller levels so names under a node clear the
 * tags above its children. Deep trees use shorter levels. `top` reserves the tag lane above the root.
 */
export function treeGeo(opts: {
  compact: boolean;
  named: boolean;
  depth: number;
  tagRows: number;
  gutter: boolean;
}): TreeGeo {
  const node = opts.compact ? 34 : 40;
  const slot = opts.named ? (opts.compact ? 52 : 60) : opts.compact ? 40 : 48;
  const base = opts.named ? 80 : 66;
  const level = opts.depth > 6 ? base - 10 : base;
  const top = 6 + TREE_TAG_H * Math.max(1, opts.tagRows);
  return { node, slot, level, top, gutter: opts.gutter ? (opts.compact ? 48 : 60) : 0 };
}

export type Placed = { x: number; y: number; depth: number };
export type TreePlacement = { pos: Map<string, Placed>; slots: number; depth: number };

/** Layout in slot units: x (leftmost slot 0), depth. Missing binary children become phantom slots. */
export function placeTree(t: TreeShape): TreePlacement {
  const pos = new Map<string, Placed>();
  if (t.root === null) return { pos, slots: 0, depth: 0 };
  const byId = new Map(t.nodes.map((n) => [n.id, n]));
  const flat: TreeNodeLike[] = [];
  const seen = new Set<string>();
  const visit = (id: string, parent: string | null) => {
    if (seen.has(id)) return;
    seen.add(id);
    flat.push({ id, parent });
    const kids = byId.get(id)?.children ?? [];
    const real = kids.filter((c) => c !== null && byId.has(c));
    if (real.length === 0) return;
    kids.forEach((c, k) => {
      if (c !== null && byId.has(c)) visit(c, id);
      else flat.push({ id: `~phantom:${id}:${k}`, parent: id });
    });
  };
  visit(t.root, null);
  const layout = tidyLayout(flat);
  for (const n of t.nodes) {
    const at = layout.pos.get(n.id);
    if (at) pos.set(n.id, { x: at.x, y: at.depth, depth: at.depth });
  }
  return { pos, slots: layout.width, depth: layout.depth };
}

/** Parent → child pairs of a tree (only nodes that exist). */
export function treeEdges(t: TreeShape): Array<[string, string]> {
  const ids = new Set(t.nodes.map((n) => n.id));
  return t.nodes.flatMap((n) =>
    n.children.filter((c): c is string => c !== null && ids.has(c)).map((c): [string, string] => [n.id, c]),
  );
}

/** Level-order values of a tree with `null` for missing children (LeetCode form, trailing nulls dropped). */
export function levelOrder(t: TreeShape | TreeGhost): Array<string | number | null> {
  if (t.root === null) return [];
  const byId = new Map(t.nodes.map((n) => [n.id, n]));
  const out: Array<string | number | null> = [];
  const queue: Array<string | null> = [t.root];
  for (let k = 0; k < queue.length; k++) {
    const id = queue[k] ?? null;
    const node = id === null ? undefined : byId.get(id);
    if (!node) {
      out.push(null);
      continue;
    }
    out.push(node.value);
    const kids = node.children.length === 0 ? [null, null] : node.children;
    for (const c of kids) queue.push(c);
  }
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}

/** NFR-2 text for a tree panel: "root: [5, 3, 8, 1, 4, 7, 9], root = 3". */
export function describeTree(id: string, state: PanelState): string[] {
  const s = state as TreeViewState;
  const nodes = s.nodes ?? [];
  if (s.root === null || nodes.length === 0) return [`${id}: empty`];
  const parts = [`${id} = ${formatValue(levelOrder(s).map((v) => (v === null ? 'null' : v)))}`];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const p of s.pointers ?? []) parts.push(`${p.name} = ${formatValue(byId.get(p.node)?.value ?? null)}`);
  return parts;
}
