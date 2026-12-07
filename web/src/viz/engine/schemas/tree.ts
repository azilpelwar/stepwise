/**
 * TreeView panel state (VS-15, §6.1, VS-53): a rooted tree of nodes with stable ids. Each node lists its children
 * in order; a binary tree keeps `null` placeholders (`children: [null, "t2"]` = only a right child) so a lone child
 * stays on its side. Positions come from a tidy layout, so a swap of children (P07) is a change of `children` that
 * the view animates (`swap`, curved arcs). Optional: pointer tags on nodes, a per-node badge, level bands, a vertical
 * mirror axis and a ghost tree drawn beside the real one (a preview, e.g. the mirrored tree in the explainer Goal).
 *
 * Element ids: node ids (the `ghost` tree's nodes are not addressable). Used by P07 (and any later tree problem).
 */
import { z } from 'zod';
import { cellValueSchema, panelKind, scenarioNameSchema, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

export const treeNodeSchema = z.object({
  /** Stable id (e.g. the level-order index of the input), kept when the node moves. */
  id: z.string().min(1),
  value: cellValueSchema,
  state: visualStateSchema,
  /** Scenario name drawn under the node (≤ 12 chars, CT-4). */
  name: scenarioNameSchema.optional(),
  /** Child ids in order; `null` keeps an empty slot (binary trees: `[left, right]`). */
  children: z.array(z.string().min(1).nullable()),
  /** Small badge at the node's top-left (e.g. a level or a count). */
  badge: z.string().min(1).max(8).optional(),
});

/** A pointer tag on a node (VS-3): `name` exactly as in code. Tags on one node stack upward. */
export const treePointerSchema = z.object({
  name: z.string().min(1),
  node: z.string().min(1),
  primary: z.boolean().optional(),
});

/** A band behind one depth of the tree (0 = root), e.g. "level 1" while that level is processed. */
export const treeLevelSchema = z.object({
  depth: z.number().int().min(0),
  label: z.string().max(16).optional(),
  state: z.enum(['range', 'found', 'ghost', 'done']),
});

/** A second tree drawn dashed beside the real one (not addressable); same node shape, its own ids. */
export const treeGhostSchema = z.object({
  root: z.string().min(1).nullable(),
  nodes: z.array(treeNodeSchema),
  label: z.string().max(24).optional(),
});

type TreeShape = { root: string | null; nodes: ReadonlyArray<{ id: string; children: ReadonlyArray<string | null> }> };
type RefineCtx = { addIssue: (issue: { code: 'custom'; message: string; path: PropertyKey[] }) => void };

/** Ids unique, children exist, every node has one parent except the root, all reachable from the root (a tree). */
function checkTree(t: TreeShape, ctx: RefineCtx, path: PropertyKey[]): void {
  const ids = new Set<string>();
  t.nodes.forEach((n, i) => {
    if (ids.has(n.id))
      ctx.addIssue({ code: 'custom', path: [...path, 'nodes', i, 'id'], message: `duplicate node id "${n.id}"` });
    ids.add(n.id);
  });
  if (t.root === null) {
    if (t.nodes.length > 0)
      ctx.addIssue({ code: 'custom', path: [...path, 'root'], message: 'root is null but there are nodes' });
    return;
  }
  if (!ids.has(t.root)) {
    ctx.addIssue({ code: 'custom', path: [...path, 'root'], message: `root "${t.root}" is not a node id` });
    return;
  }
  const parents = new Map<string, number>();
  t.nodes.forEach((n, i) => {
    n.children.forEach((c, k) => {
      if (c === null) return;
      if (!ids.has(c))
        ctx.addIssue({
          code: 'custom',
          path: [...path, 'nodes', i, 'children', k],
          message: `child "${c}" is not a node id`,
        });
      parents.set(c, (parents.get(c) ?? 0) + 1);
    });
  });
  for (const [id, count] of parents) {
    if (count > 1)
      ctx.addIssue({ code: 'custom', path: [...path, 'nodes'], message: `node "${id}" has ${count} parents` });
  }
  if (parents.has(t.root)) ctx.addIssue({ code: 'custom', path: [...path, 'root'], message: 'the root has a parent' });
  // Reachability (no detached nodes, no cycles).
  const byId = new Map(t.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const stack = [t.root];
  while (stack.length > 0) {
    const id = stack.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const c of byId.get(id)?.children ?? []) if (c !== null && ids.has(c)) stack.push(c);
  }
  if (seen.size !== ids.size) {
    ctx.addIssue({
      code: 'custom',
      path: [...path, 'nodes'],
      message: `${ids.size - seen.size} node(s) are not reachable from the root`,
    });
  }
}

export const treeStateSchema = z
  .object({
    kind: panelKind('tree'),
    /** Root node id, or null for the empty tree (drawn as an "empty" outline, VS-53). */
    root: z.string().min(1).nullable(),
    nodes: z.array(treeNodeSchema),
    pointers: z.array(treePointerSchema),
    levels: z.array(treeLevelSchema).optional(),
    /** Draw a vertical mirror axis: through the root, or between the tree and its `ghost`. */
    axis: z.boolean().optional(),
    ghost: treeGhostSchema.optional(),
  })
  .superRefine((s, ctx) => {
    checkTree(s, ctx, []);
    if (s.ghost) checkTree(s.ghost, ctx, ['ghost']);
    const ids = new Set(s.nodes.map((n) => n.id));
    // EN-11 for trees: a pointer tag must sit on an existing node.
    s.pointers.forEach((p, i) => {
      if (!ids.has(p.node)) {
        ctx.addIssue({
          code: 'custom',
          path: ['pointers', i, 'node'],
          message: `EN-11: pointer "${p.name}" is on "${p.node}", not a node`,
        });
      }
    });
  });

export type TreeViewState = z.infer<typeof treeStateSchema>;
export type TreeNodeState = TreeViewState['nodes'][number];
export type TreePointer = TreeViewState['pointers'][number];
export type TreeLevel = NonNullable<TreeViewState['levels']>[number];
export type TreeGhost = NonNullable<TreeViewState['ghost']>;

registerPanelSchema('tree', treeStateSchema, {
  explainer: true,
  elementIds: (s) => ((s as TreeViewState).nodes ?? []).map((n) => n.id),
});
