/**
 * LinkedListView panel state (VS-14, EN-11). Nodes sit in a fixed row (their original order); each node's `next`
 * names another node id or null, so re-targeting an arrow is a change of `next`, drawn as a new curve.
 *
 * Element ids: node ids, plus `NULL_START_ID` (the null slot before the first node, when `nullStart`) and
 * `NULL_END_ID` (the null terminal after the last node). Pointer indices are node positions in `[-1, nodes.length]`:
 * −1 sits on the start null slot, `nodes.length` on the end terminal.
 */
import { z } from 'zod';
import {
  cellValueSchema,
  panelKind,
  pointerSchema,
  rangeSchema,
  refinePointerBounds,
  refineSpanBounds,
  scenarioNameSchema,
  visualStateSchema,
} from './base';
import { registerPanelSchema } from './registry';

export const NULL_START_ID = 'null-start';
export const NULL_END_ID = 'null-end';

export const listNodeSchema = z.object({
  id: z.string().min(1),
  value: cellValueSchema,
  state: visualStateSchema,
  name: scenarioNameSchema.optional(),
  /** Id of the node this one points to, or null. */
  next: z.string().min(1).nullable(),
  /**
   * Where a null `next` is drawn: `start` (the slot before the first node), `end` (the terminal after the last node)
   * or `below` (a short stub under the node). Default: `end` for the last node, `start` for the first node when
   * `nullStart`, else `below`.
   */
  nullAt: z.enum(['start', 'end', 'below']).optional(),
});

/** A preview arrow (explainer ghost): drawn dashed and muted, `to: null` points at the start/end null. */
export const listPreviewSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1).nullable(),
});

export const listStateSchema = z
  .object({
    kind: panelKind('list'),
    nodes: z.array(listNodeSchema),
    pointers: z.array(pointerSchema),
    /** Bands behind node positions (e.g. "reversed"), `from`/`to` are node indices. */
    ranges: z.array(rangeSchema),
    /** Show the null slot before the first node (where reversed arrows end). */
    nullStart: z.boolean().optional(),
    /** Ghost arrows previewing a future shape (explainer Goal). */
    preview: z.array(listPreviewSchema).optional(),
  })
  .superRefine(refinePointerBounds((s) => s.nodes.length))
  .superRefine(
    refineSpanBounds(
      (s) => s.nodes.length,
      (s) => s.ranges,
      'ranges',
      { ordered: true },
    ),
  )
  .superRefine((s, ctx) => {
    const ids = new Set<string>();
    s.nodes.forEach((n, i) => {
      if (n.id === NULL_START_ID || n.id === NULL_END_ID) {
        ctx.addIssue({ code: 'custom', path: ['nodes', i, 'id'], message: `node id "${n.id}" is reserved` });
      }
      if (ids.has(n.id))
        ctx.addIssue({ code: 'custom', path: ['nodes', i, 'id'], message: `duplicate node id "${n.id}"` });
      ids.add(n.id);
    });
    s.nodes.forEach((n, i) => {
      if (n.next !== null && !ids.has(n.next)) {
        ctx.addIssue({ code: 'custom', path: ['nodes', i, 'next'], message: `next "${n.next}" is not a node id` });
      }
      if (n.nullAt === 'start' && !s.nullStart) {
        ctx.addIssue({ code: 'custom', path: ['nodes', i, 'nullAt'], message: 'nullAt "start" needs nullStart' });
      }
    });
    (s.preview ?? []).forEach((p, i) => {
      if (!ids.has(p.from))
        ctx.addIssue({ code: 'custom', path: ['preview', i, 'from'], message: `"${p.from}" is not a node id` });
      if (p.to !== null && !ids.has(p.to))
        ctx.addIssue({ code: 'custom', path: ['preview', i, 'to'], message: `"${p.to}" is not a node id` });
    });
    if (s.pointers.some((p) => p.index === -1) && !s.nullStart) {
      ctx.addIssue({ code: 'custom', path: ['pointers'], message: 'a pointer at -1 needs nullStart' });
    }
  });

export type LinkedListViewState = z.infer<typeof listStateSchema>;
export type ListNodeState = LinkedListViewState['nodes'][number];
export type ListPointer = LinkedListViewState['pointers'][number];
export type ListRange = LinkedListViewState['ranges'][number];
export type ListPreview = NonNullable<LinkedListViewState['preview']>[number];

/** Where a node's null arrow is drawn (see `nullAt`). */
export function nullSide(
  state: Pick<LinkedListViewState, 'nodes' | 'nullStart'>,
  index: number,
): 'start' | 'end' | 'below' {
  const node = state.nodes[index];
  if (node?.nullAt) return node.nullAt;
  if (index === state.nodes.length - 1) return 'end';
  if (index === 0 && state.nullStart) return 'start';
  return 'below';
}

export function listElementIds(s: LinkedListViewState): string[] {
  const ids = (s.nodes ?? []).map((n) => n.id);
  if (s.nullStart) ids.push(NULL_START_ID);
  ids.push(NULL_END_ID);
  return ids;
}

registerPanelSchema('list', listStateSchema, {
  explainer: true,
  elementIds: (s) => listElementIds(s as LinkedListViewState),
});
