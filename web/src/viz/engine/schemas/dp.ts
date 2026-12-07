/**
 * DPTableView panel state (VS-18, VS-52, §6.3 `fill`). One schema for every DP table:
 * - `mode: 'table'`: rows × columns with optional row/column header labels (1-D = one row; P11's 2-D table and its
 *   two-row variant = more rows; a row `key` keeps its identity when rows roll, `move`).
 * - `mode: 'stairs'`: one row drawn as a staircase, column k one step higher than column k − 1 (P10).
 * Element ids are `r,c` (row, column) in both modes. `arrows` are dependency arrows into a cell, `paths` are cell
 * sequences (backtrack path, or a climb drawn as hops on the staircase), `tags` are pointer tags on columns (VS-3).
 */
import { z } from 'zod';
import { cellValueSchema, panelKind, scenarioNameSchema, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

export const dpCellSchema = z.object({
  /** null = not filled yet (drawn as an empty cell). */
  value: cellValueSchema.nullable(),
  state: visualStateSchema,
  name: scenarioNameSchema.optional(),
});

export const dpRowSchema = z.object({
  /** Row identity for React (rows that roll keep their key and `move`); defaults to the row index. */
  key: z.string().min(1).optional(),
  /** Row header label, e.g. a character of the first string, "prev", "memo". */
  label: z.string().optional(),
  cells: z.array(dpCellSchema),
});

const cellIdSchema = z.string().regex(/^\d+,\d+$/, 'must be a "r,c" cell id');

export const dpArrowSchema = z.object({
  from: cellIdSchema,
  to: cellIdSchema,
  /** `compare`: a dependency being read; `found`: the one chosen (e.g. the larger of up/left); `done`: faint. */
  state: z.enum(['compare', 'found', 'done']),
});

export const dpPathSchema = z.object({
  cells: z.array(cellIdSchema).min(1),
  state: z.enum(['found', 'compare', 'rejected']),
  /** Legend text under the panel, e.g. "1 + 2 + 1". */
  label: z.string().optional(),
});

export const dpTagSchema = z.object({
  name: z.string().min(1),
  /** Column; −1 and the column count mean "before start" / "past end" (EN-11). */
  col: z.number().int(),
  /** Row of a 2-D table; defaults to the last row. */
  row: z.number().int().min(0).optional(),
  primary: z.boolean().optional(),
});

export const dpStateSchema = z
  .object({
    kind: panelKind('dp'),
    mode: z.enum(['table', 'stairs']),
    rows: z.array(dpRowSchema),
    /** Column header labels (one per column). In stairs mode they sit under each step. */
    colLabels: z.array(z.string()).optional(),
    /** Top-left header cell text of a 2-D table. */
    corner: z.string().optional(),
    arrows: z.array(dpArrowSchema),
    paths: z.array(dpPathSchema),
    tags: z.array(dpTagSchema),
  })
  .superRefine((s, ctx) => {
    const cols = s.rows[0]?.cells.length ?? 0;
    s.rows.forEach((r, i) => {
      if (r.cells.length !== cols) {
        ctx.addIssue({
          code: 'custom',
          path: ['rows', i, 'cells'],
          message: `row ${i} has ${r.cells.length} cells, row 0 has ${cols}`,
        });
      }
    });
    if (s.mode === 'stairs' && s.rows.length > 1) {
      ctx.addIssue({ code: 'custom', path: ['rows'], message: 'stairs mode draws exactly one row' });
    }
    if (s.colLabels && s.colLabels.length !== cols) {
      ctx.addIssue({
        code: 'custom',
        path: ['colLabels'],
        message: `${s.colLabels.length} column labels for ${cols} columns`,
      });
    }
    const keys = new Set<string>();
    s.rows.forEach((r, i) => {
      if (r.key === undefined) return;
      if (keys.has(r.key))
        ctx.addIssue({ code: 'custom', path: ['rows', i, 'key'], message: `duplicate row key "${r.key}"` });
      keys.add(r.key);
    });
    const exists = (id: string) => {
      const [r, c] = id.split(',').map(Number) as [number, number];
      return r < s.rows.length && c < cols;
    };
    s.arrows.forEach((a, i) => {
      for (const end of ['from', 'to'] as const) {
        if (!exists(a[end]))
          ctx.addIssue({ code: 'custom', path: ['arrows', i, end], message: `cell ${a[end]} does not exist` });
      }
    });
    s.paths.forEach((p, i) => {
      p.cells.forEach((id, k) => {
        if (!exists(id))
          ctx.addIssue({ code: 'custom', path: ['paths', i, 'cells', k], message: `cell ${id} does not exist` });
      });
    });
    s.tags.forEach((t, i) => {
      if (t.col < -1 || t.col > cols) {
        ctx.addIssue({
          code: 'custom',
          path: ['tags', i, 'col'],
          message: `EN-11: pointer "${t.name}" index ${t.col} is outside [-1, ${cols}]`,
        });
      }
      if (t.row !== undefined && t.row >= s.rows.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['tags', i, 'row'],
          message: `tag "${t.name}" row ${t.row} does not exist`,
        });
      }
    });
  });

export type DPTableViewState = z.infer<typeof dpStateSchema>;
export type DPCell = DPTableViewState['rows'][number]['cells'][number];
export type DPRow = DPTableViewState['rows'][number];
export type DPArrow = DPTableViewState['arrows'][number];
export type DPPath = DPTableViewState['paths'][number];
export type DPTag = DPTableViewState['tags'][number];

/** Element id of a table cell. */
export const dpCellId = (row: number, col: number): string => `${row},${col}`;

export function dpElementIds(s: DPTableViewState): string[] {
  return (s.rows ?? []).flatMap((r, i) => r.cells.map((_, c) => dpCellId(i, c)));
}

// The staircase shows the input `n` (P10 explainer), and P11's table holds the answer: an input/output panel.
registerPanelSchema('dp', dpStateSchema, {
  explainer: true,
  elementIds: (s) => dpElementIds(s as DPTableViewState),
});
