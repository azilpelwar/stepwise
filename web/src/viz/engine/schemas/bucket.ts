/**
 * BucketView panel state (VS-23, VS-53): labelled bins holding items.
 * - `shelves` (default): horizontal shelves, the first bin at the bottom (frequency 1 … n, highest on top); items drop
 *   onto their shelf. A `freq` pointer tag marks the shelf being read.
 * - `columns`: one column per bin with its items stacked upward, e.g. equal values grouped and stacked by count (the
 *   P13 explainer), so this kind may appear in an explainer as a view of the input.
 * Element ids: item ids, plus `bucketBinId(id)` for each bin. Pointer indices are bin indices (EN-11).
 */
import { z } from 'zod';
import {
  cellValueSchema,
  panelKind,
  pointerSchema,
  refinePointerBounds,
  scenarioNameSchema,
  visualStateSchema,
} from './base';
import { registerPanelSchema } from './registry';

/** Element id of a bin (shelf or column) with id `id`. */
export const bucketBinId = (id: string): string => `bin:${id}`;

export const bucketItemSchema = z.object({
  id: z.string().min(1),
  value: cellValueSchema,
  state: visualStateSchema,
  name: scenarioNameSchema.optional(),
});

export const bucketBinSchema = z.object({
  id: z.string().min(1),
  /** Shelf or column label, e.g. "×3". */
  label: z.string().min(1).max(12),
  /** `range` marks the bin being read; `found` / `done` / `rejected` colour the whole bin. */
  state: visualStateSchema,
  items: z.array(bucketItemSchema),
});

export const bucketStateSchema = z
  .object({
    kind: panelKind('bucket'),
    orient: z.enum(['shelves', 'columns']).optional(),
    /** Bottom → top for shelves, left → right for columns. */
    bins: z.array(bucketBinSchema),
    pointers: z.array(pointerSchema),
  })
  .superRefine(refinePointerBounds((s) => s.bins.length))
  .superRefine((s, ctx) => {
    const bins = new Set<string>();
    const items = new Set<string>();
    s.bins.forEach((bin, b) => {
      if (bins.has(bin.id))
        ctx.addIssue({ code: 'custom', path: ['bins', b, 'id'], message: `duplicate bin id "${bin.id}"` });
      bins.add(bin.id);
      bin.items.forEach((item, i) => {
        if (items.has(item.id) || item.id.startsWith('bin:')) {
          ctx.addIssue({
            code: 'custom',
            path: ['bins', b, 'items', i, 'id'],
            message: `duplicate or reserved item id "${item.id}"`,
          });
        }
        items.add(item.id);
      });
    });
  });

export type BucketViewState = z.infer<typeof bucketStateSchema>;
export type BucketBin = BucketViewState['bins'][number];
export type BucketItem = BucketBin['items'][number];

export function bucketElementIds(s: BucketViewState): string[] {
  const bins = s.bins ?? [];
  return [...bins.flatMap((bin) => bin.items.map((item) => item.id)), ...bins.map((bin) => bucketBinId(bin.id))];
}

registerPanelSchema('bucket', bucketStateSchema, {
  explainer: true,
  elementIds: (s) => bucketElementIds(s as BucketViewState),
});
