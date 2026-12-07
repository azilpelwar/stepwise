/**
 * ArrayView panel state (SPEC §7.2, VS-10, EN-11). Element ids are cell indices.
 */
import { z } from 'zod';
import {
  arcSchema,
  cellSchema,
  panelKind,
  pointerSchema,
  rangeSchema,
  refinePointerBounds,
  refineSpanBounds,
} from './base';
import { registerPanelSchema } from './registry';

/** A discarded region (binary search half, popped scope): drawn compressed toward `edge` and `done` (§6.3 `fold`). */
export const foldSchema = z.object({
  from: z.number().int(),
  to: z.number().int(),
  /** The side the region compresses toward; defaults to the side away from the kept cells. */
  edge: z.enum(['start', 'end']).optional(),
});

export const arrayStateSchema = z
  .object({
    kind: panelKind('array'),
    cells: z.array(cellSchema),
    pointers: z.array(pointerSchema),
    ranges: z.array(rangeSchema),
    /** `from === to` draws a self-loop (explainer watch-out "same position"). */
    arcs: z.array(arcSchema),
    folds: z.array(foldSchema).optional(),
  })
  .superRefine(refinePointerBounds((s) => s.cells.length))
  .superRefine(
    refineSpanBounds(
      (s) => s.cells.length,
      (s) => s.ranges,
      'ranges',
      { ordered: true },
    ),
  )
  .superRefine(
    refineSpanBounds(
      (s) => s.cells.length,
      (s) => s.arcs,
      'arcs',
    ),
  )
  .superRefine(
    refineSpanBounds(
      (s) => s.cells.length,
      (s) => s.folds ?? [],
      'folds',
      { ordered: true },
    ),
  );

export type ArrayViewState = z.infer<typeof arrayStateSchema>;
export type ArrayCell = ArrayViewState['cells'][number];
export type ArrayPointer = ArrayViewState['pointers'][number];
export type ArrayRange = ArrayViewState['ranges'][number];
export type ArrayArc = ArrayViewState['arcs'][number];
export type ArrayFold = NonNullable<ArrayViewState['folds']>[number];

registerPanelSchema('array', arrayStateSchema, {
  explainer: true,
  elementIds: (s) => ((s as ArrayViewState).cells ?? []).map((_, i) => String(i)),
});
