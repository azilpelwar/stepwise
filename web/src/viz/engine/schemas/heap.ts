/**
 * HeapView panel state (VS-22, VS-53): a binary heap drawn twice, as a tree and as its array form below, linked by
 * index. `items` is the heap array (index 0 = root); item `i`'s children are `2i + 1` and `2i + 2`. A sift swap is two
 * items trading places between frames: the view animates the trade in both forms.
 * Element ids: item ids (tree nodes), `@<i>` for array cell `i`, and `EVICTED_ID` while `evicted` is set.
 */
import { z } from 'zod';
import { cellValueSchema, panelKind, scenarioNameSchema, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

/** Element id of the item that just left the heap (shown above the root with "evicted"). */
export const EVICTED_ID = '~evicted';

/** Element id of array cell `i` in the array form. */
export const heapCellId = (i: number): string => `@${i}`;

export const heapItemSchema = z.object({
  /** Stable id, so a swap moves the same element (e.g. the value it holds). */
  id: z.string().min(1),
  value: cellValueSchema,
  /** The priority shown as a small badge, e.g. "×3" for a count. */
  sub: cellValueSchema.optional(),
  state: visualStateSchema,
  name: scenarioNameSchema.optional(),
});

export const heapStateSchema = z
  .object({
    kind: panelKind('heap'),
    /** Heap order: index 0 is the root. */
    items: z.array(heapItemSchema),
    /** The most items the heap will hold in this trace: the tree and array reserve their places (no reflow). */
    slots: z.number().int().min(0).max(31).optional(),
    /** Size limit shown in the caption ("size ≤ k"). */
    limit: z.number().int().min(0).optional(),
    /** The item removed on this frame: drawn above the root, struck, with the label "evicted". */
    evicted: heapItemSchema.omit({ state: true }).nullable().optional(),
  })
  .superRefine((s, ctx) => {
    const ids = new Set<string>();
    s.items.forEach((item, i) => {
      if (item.id.startsWith('@') || item.id === EVICTED_ID) {
        ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: `"${item.id}" is reserved` });
      }
      if (ids.has(item.id))
        ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: `duplicate item id "${item.id}"` });
      ids.add(item.id);
    });
    if (s.slots !== undefined && s.items.length > s.slots) {
      ctx.addIssue({ code: 'custom', path: ['slots'], message: `${s.items.length} items exceed ${s.slots} slots` });
    }
  });

export type HeapViewState = z.infer<typeof heapStateSchema>;
export type HeapItem = HeapViewState['items'][number];

export function heapElementIds(s: HeapViewState): string[] {
  const items = s.items ?? [];
  const ids = [...items.map((item) => item.id), ...items.map((_, i) => heapCellId(i))];
  if (s.evicted) ids.push(EVICTED_ID);
  return ids;
}

registerPanelSchema('heap', heapStateSchema, {
  explainer: false,
  elementIds: (s) => heapElementIds(s as HeapViewState),
});
