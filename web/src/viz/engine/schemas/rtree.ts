/**
 * RecursionTreeView panel state (VS-20). A call tree: one node per call, children in call order. Element ids are
 * node ids.
 * - `hidden` nodes are calls that have not happened yet: they keep their place in the tidy layout (so the tree grows
 *   into its final shape without reflowing) but are not drawn and are not addressable.
 * - `memo` nodes are memo hits, drawn as small "memo" stubs.
 * - `group` is a faint label shared by identical subtrees (the same subproblem solved again), drawn on the
 *   subtree's outline.
 */
import { z } from 'zod';
import { cellValueSchema, panelKind, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

export const rtreeNodeSchema = z.object({
  id: z.string().min(1),
  parent: z.string().min(1).nullable(),
  /** Text inside the node, e.g. the argument "4". */
  label: z.string().min(1),
  /** Return value, once known. */
  value: cellValueSchema.nullable().optional(),
  state: visualStateSchema,
  memo: z.boolean().optional(),
  hidden: z.boolean().optional(),
  group: z.string().min(1).max(4).optional(),
});

export const rtreeStateSchema = z
  .object({
    kind: panelKind('rtree'),
    /** Call text shown in the caption and node titles, e.g. "climb". */
    fn: z.string().min(1),
    nodes: z.array(rtreeNodeSchema),
  })
  .superRefine((s, ctx) => {
    const ids = new Map<string, number>();
    s.nodes.forEach((n, i) => {
      if (ids.has(n.id))
        ctx.addIssue({ code: 'custom', path: ['nodes', i, 'id'], message: `duplicate node id "${n.id}"` });
      ids.set(n.id, i);
    });
    let roots = 0;
    s.nodes.forEach((n, i) => {
      if (n.parent === null) {
        roots++;
        return;
      }
      const p = ids.get(n.parent);
      if (p === undefined || p >= i) {
        ctx.addIssue({
          code: 'custom',
          path: ['nodes', i, 'parent'],
          message: `parent "${n.parent}" must be an earlier node`,
        });
      } else if (s.nodes[p]?.hidden && !n.hidden) {
        ctx.addIssue({
          code: 'custom',
          path: ['nodes', i, 'hidden'],
          message: `visible node "${n.id}" under a hidden parent`,
        });
      }
    });
    if (s.nodes.length > 0 && roots !== 1)
      ctx.addIssue({ code: 'custom', path: ['nodes'], message: `${roots} roots (need 1)` });
  });

export type RecursionTreeViewState = z.infer<typeof rtreeStateSchema>;
export type RTreeNode = RecursionTreeViewState['nodes'][number];

/** Calls made so far: the drawn nodes, memo stubs included. */
export function rtreeCalls(s: { nodes: readonly { hidden?: boolean }[] }): number {
  return s.nodes.filter((n) => !n.hidden).length;
}

registerPanelSchema('rtree', rtreeStateSchema, {
  explainer: false,
  elementIds: (s) => ((s as RecursionTreeViewState).nodes ?? []).filter((n) => !n.hidden).map((n) => n.id),
});
