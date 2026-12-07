/**
 * SeriesView panel state (VS-24): a line through points over days (or any ordered positions), with pointer tags,
 * horizontal lines (a labelled `reference` line that can move, e.g. "min so far", or a dashed `guide`), vertical
 * profit brackets between two points (a `ghost` one keeps the best so far), curved arrows between points (e.g. a
 * `rejected` back-arrow "sell before buy") and an optional left-to-right time arrow under the axis.
 * `mode: 'step'` draws a step line instead (P12: count of active intervals). Element ids are point indices.
 */
import { z } from 'zod';
import { panelKind, pointerSchema, scenarioNameSchema, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

export const seriesPointSchema = z.object({
  value: z.number(),
  state: visualStateSchema,
  /** Scenario name under the point (Mon, D1, …). */
  name: scenarioNameSchema.optional(),
  /** x-axis label; defaults to the point's index. */
  label: z.string().min(1).max(12).optional(),
});

export const seriesLineSchema = z.object({
  /** Stable id, so a moving line keeps its element and slides (`move`). */
  id: z.string().min(1),
  value: z.number(),
  label: z.string().min(1).optional(),
  /** `reference`: solid accent line with a label chip; `guide`: dashed muted line. */
  kind: z.enum(['reference', 'guide']),
});

export const seriesBracketSchema = z.object({
  /** Point whose value is one end (e.g. the buy day). */
  from: z.number().int(),
  /** Point whose value is the other end; the bracket stands beside it (e.g. the sell day). */
  to: z.number().int(),
  label: z.string().min(1),
  state: z.enum(['compare', 'active', 'found', 'rejected', 'ghost']),
});

export const seriesArrowSchema = z.object({
  from: z.number().int(),
  to: z.number().int(),
  label: z.string().min(1).optional(),
  state: z.enum(['compare', 'found', 'rejected']),
});

export const seriesStateSchema = z
  .object({
    kind: panelKind('series'),
    mode: z.enum(['line', 'step']).optional(),
    points: z.array(seriesPointSchema),
    pointers: z.array(pointerSchema).optional(),
    lines: z.array(seriesLineSchema).optional(),
    brackets: z.array(seriesBracketSchema).optional(),
    arrows: z.array(seriesArrowSchema).optional(),
    /** Left-to-right arrow under the axis; `hidden` keeps its room so the layout does not jump. */
    timeArrow: z.object({ label: z.string().min(1), hidden: z.boolean().optional() }).optional(),
    /** y range; defaults to [min(0, values), max(values)]. */
    domain: z.object({ min: z.number(), max: z.number() }).optional(),
  })
  .superRefine((s, ctx) => {
    const n = s.points.length;
    (s.pointers ?? []).forEach((p, i) => {
      if (!Number.isInteger(p.index) || p.index < -1 || p.index > n) {
        ctx.addIssue({
          code: 'custom',
          path: ['pointers', i, 'index'],
          message: `EN-11: pointer "${p.name}" index ${p.index} is outside [-1, ${n}]`,
        });
      }
    });
    for (const key of ['brackets', 'arrows'] as const) {
      (s[key] ?? []).forEach((b, i) => {
        for (const end of ['from', 'to'] as const) {
          if (b[end] < 0 || b[end] >= n) {
            ctx.addIssue({
              code: 'custom',
              path: [key, i, end],
              message: `${key}[${i}].${end} ${b[end]} is outside [0, ${n - 1}]`,
            });
          }
        }
      });
    }
    const ids = new Set<string>();
    (s.lines ?? []).forEach((l, i) => {
      if (ids.has(l.id))
        ctx.addIssue({ code: 'custom', path: ['lines', i, 'id'], message: `duplicate line id "${l.id}"` });
      ids.add(l.id);
    });
    if (s.domain && !(s.domain.min < s.domain.max)) {
      ctx.addIssue({ code: 'custom', path: ['domain'], message: 'domain.min must be below domain.max' });
    }
  });

export type SeriesViewState = z.infer<typeof seriesStateSchema>;
export type SeriesPoint = SeriesViewState['points'][number];
export type SeriesLine = z.infer<typeof seriesLineSchema>;
export type SeriesBracket = z.infer<typeof seriesBracketSchema>;
export type SeriesArrow = z.infer<typeof seriesArrowSchema>;

registerPanelSchema('series', seriesStateSchema, {
  explainer: true,
  elementIds: (s) => ((s as SeriesViewState).points ?? []).map((_, i) => String(i)),
});
