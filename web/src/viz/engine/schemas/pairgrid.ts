/**
 * PairGridView panel state (VS-25): the upper triangle of (i, j) pairs, i < j < n. Element ids are `i,j`.
 */
import { z } from 'zod';
import { cellValueSchema, panelKind, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

export const pairCellSchema = z.object({
  i: z.number().int().min(0),
  j: z.number().int().min(0),
  value: cellValueSchema,
  state: visualStateSchema,
});

export const pairGridStateSchema = z
  .object({
    kind: panelKind('pairgrid'),
    /** Number of elements; the grid has n(n − 1)/2 pairs. */
    n: z.number().int().min(0),
    /** Pairs checked so far. */
    cells: z.array(pairCellSchema),
    /** P03: negative values shown muted. */
    muteNegative: z.boolean().optional(),
  })
  .superRefine((s, ctx) => {
    const seen = new Set<string>();
    s.cells.forEach((c, k) => {
      if (!(c.i < c.j && c.j < s.n)) {
        ctx.addIssue({
          code: 'custom',
          path: ['cells', k],
          message: `pair (${c.i}, ${c.j}) is not in the upper triangle of n = ${s.n}`,
        });
      }
      const id = `${c.i},${c.j}`;
      if (seen.has(id)) ctx.addIssue({ code: 'custom', path: ['cells', k], message: `duplicate pair (${id})` });
      seen.add(id);
    });
  });

export type PairGridViewState = z.infer<typeof pairGridStateSchema>;
export type PairCell = PairGridViewState['cells'][number];

export function pairTotal(n: number): number {
  return n < 2 ? 0 : (n * (n - 1)) / 2;
}

registerPanelSchema('pairgrid', pairGridStateSchema, {
  explainer: false,
  elementIds: (s) => ((s as PairGridViewState).cells ?? []).map((c) => `${c.i},${c.j}`),
});
