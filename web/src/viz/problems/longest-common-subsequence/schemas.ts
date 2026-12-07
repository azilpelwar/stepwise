/**
 * Problem-scoped panel kinds for Longest Common Subsequence (P11). Both wrap shared primitives instead of changing
 * them (see the slice report for what the shared views could gain):
 * - `lcs-strings`: `text1` above `text2`, each drawn by StringView, with lines between paired characters (the
 *   explainer's "lines that never cross", the walk-back's matches). Element ids: `a<k>` (text1), `b<k>` (text2).
 * - `lcs-table`: a DPTableView state (`mode: 'table'`) that shrinks to fit its panel on desktop (VS-55: a 9 × 9
 *   table must fit a 1024px viewport). Element ids `r,c` as DPTableView.
 * Importing this module registers both schemas; `views.ts` registers the views.
 */
import { z } from 'zod';
import { panelKind, pointerSchema, refinePointerBounds, visualStateSchema } from '../../engine/schemas/base';
import { dpElementIds, dpStateSchema, type DPTableViewState } from '../../engine/schemas/dp';
import { registerPanelSchema } from '../../engine/schemas/registry';
import type { PanelState } from '../../engine/types';

export const lcsRowSchema = z
  .object({
    /** Small label above the row: the parameter name, plus its scenario meaning in the explainer. */
    label: z.string().max(80).optional(),
    cells: z.array(z.object({ value: z.string().min(1).max(4), state: visualStateSchema })),
    /** Pointer tags over the characters (VS-3, EN-11). */
    pointers: z.array(pointerSchema),
  })
  .superRefine(refinePointerBounds((s) => s.cells.length));

export const lcsLinkSchema = z.object({
  /** Character index in `top` (text1). */
  from: z.number().int(),
  /** Character index in `bottom` (text2). */
  to: z.number().int(),
  state: z.enum(['found', 'compare', 'rejected']),
  /** Short chip on the line, e.g. "order must be kept". */
  label: z.string().max(30).optional(),
});

export const lcsStringsSchema = z
  .object({
    kind: panelKind('lcs-strings'),
    top: lcsRowSchema,
    bottom: lcsRowSchema,
    links: z.array(lcsLinkSchema),
  })
  .superRefine((s, ctx) => {
    s.links.forEach((l, i) => {
      if (l.from < 0 || l.from >= s.top.cells.length) {
        ctx.addIssue({ code: 'custom', path: ['links', i, 'from'], message: `character ${l.from} is outside text1` });
      }
      if (l.to < 0 || l.to >= s.bottom.cells.length) {
        ctx.addIssue({ code: 'custom', path: ['links', i, 'to'], message: `character ${l.to} is outside text2` });
      }
    });
  });

export type LcsStringsState = z.infer<typeof lcsStringsSchema>;
export type LcsRow = LcsStringsState['top'];
export type LcsLink = LcsStringsState['links'][number];

/** A DPTableView state under the `lcs-table` kind. */
export type LcsTableState = Omit<DPTableViewState, 'kind'> & { kind: 'lcs-table' };

export const lcsTableSchema = z
  .object({ kind: panelKind('lcs-table') })
  .passthrough()
  .superRefine((s, ctx) => {
    const parsed = dpStateSchema.safeParse({ ...s, kind: 'dp' });
    if (parsed.success) return;
    for (const issue of parsed.error.issues) ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
  });

/** The DPTableView state a `lcs-table` panel renders. */
export const asDpState = (s: LcsTableState): DPTableViewState => ({ ...s, kind: 'dp' });

export const topId = (k: number): string => `a${k}`;
export const bottomId = (k: number): string => `b${k}`;

registerPanelSchema('lcs-strings', lcsStringsSchema, {
  explainer: true,
  elementIds: (s: PanelState) => {
    const st = s as LcsStringsState;
    return [...(st.top?.cells ?? []).map((_, k) => topId(k)), ...(st.bottom?.cells ?? []).map((_, k) => bottomId(k))];
  },
});

registerPanelSchema('lcs-table', lcsTableSchema, {
  elementIds: (s: PanelState) => dpElementIds(asDpState(s as LcsTableState)),
});
