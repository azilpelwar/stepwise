/** Throwaway panel schemas for engine tests only. Real kinds are registered by primitive owners. */
import { z } from 'zod';
import { cellSchema, panelKind, pointerSchema, refinePointerBounds, visualStateSchema } from '../schemas/base';
import { registerPanelSchema } from '../schemas/registry';

export const testArraySchema = z
  .object({
    kind: panelKind('test-array'),
    cells: z.array(cellSchema),
    pointers: z.array(pointerSchema),
  })
  .superRefine(refinePointerBounds((s) => s.cells.length));

export const testMapSchema = z.object({
  kind: panelKind('test-map'),
  rows: z.array(z.object({ key: z.string(), value: z.number(), state: visualStateSchema })),
});

/** Like test-array but without `refinePointerBounds`: the generic EN-11 check must still catch bad pointers. */
export const testArrayNoBoundsSchema = z.object({
  kind: panelKind('test-array-no-bounds'),
  cells: z.array(cellSchema),
  pointers: z.array(pointerSchema),
});

export function registerTestSchemas(): void {
  registerPanelSchema('test-array-no-bounds', testArrayNoBoundsSchema);
  registerPanelSchema('test-array', testArraySchema, { explainer: true });
  registerPanelSchema('test-map', testMapSchema);
}
