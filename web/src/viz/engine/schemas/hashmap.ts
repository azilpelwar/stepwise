/**
 * HashMapView panel state (VS-11, VS-53). Element ids are row keys, plus `MISS_ID` for the dashed
 * "x → not found" row when `miss` is set.
 */
import { z } from 'zod';
import { cellValueSchema, panelKind, scenarioNameSchema, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

/** Element id of the "x → not found" row, the target of a missed lookup `fly`. */
export const MISS_ID = '~miss';

export const hashMapRowSchema = z.object({
  key: cellValueSchema,
  /** Omitted when the map is used as a set (P04 `window`). */
  value: cellValueSchema.optional(),
  state: visualStateSchema,
  /** Scenario name shown after the value (e.g. "Notebook"). */
  name: scenarioNameSchema.optional(),
});

export const hashMapStateSchema = z
  .object({
    kind: panelKind('hashmap'),
    rows: z.array(hashMapRowSchema),
    /** Key of a missed lookup: renders the dashed "<miss> → not found" row. */
    miss: cellValueSchema.nullable().optional(),
    /** Column headers, e.g. ["value", "index"]. */
    columns: z.tuple([z.string(), z.string()]).optional(),
  })
  .superRefine((s, ctx) => {
    const seen = new Set<string>();
    s.rows.forEach((r, i) => {
      const k = String(r.key);
      if (seen.has(k)) ctx.addIssue({ code: 'custom', path: ['rows', i, 'key'], message: `duplicate key "${k}"` });
      seen.add(k);
    });
  });

export type HashMapViewState = z.infer<typeof hashMapStateSchema>;
export type HashMapRow = HashMapViewState['rows'][number];

export function hashMapElementIds(s: HashMapViewState): string[] {
  const ids = (s.rows ?? []).map((r) => String(r.key));
  if (s.miss !== undefined && s.miss !== null) ids.push(MISS_ID);
  return ids;
}

registerPanelSchema('hashmap', hashMapStateSchema, {
  explainer: false,
  elementIds: (s) => hashMapElementIds(s as HashMapViewState),
});
