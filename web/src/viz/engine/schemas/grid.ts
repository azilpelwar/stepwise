/**
 * GridView panel state (VS-17, §6.1, VS-53): a rows × columns grid of cells with row/column indices, a value, an
 * optional label (P08: the island number) and an optional ring index (P08 BFS: distance from the island's first
 * cell). Water-like cells (`water`) draw as empty, land as filled. Extras: pointer tags on a cell (VS-3, shown above
 * its column), a `path` overlay through cell centres (P08 DFS: the current call path), and straight `links` between
 * two cells (explainer: touching land, a `rejected` diagonal). Element ids are `r,c`. Used by P08.
 */
import { z } from 'zod';
import { cellValueSchema, panelKind, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

const cellIdSchema = z.string().regex(/^\d+,\d+$/, 'must be a "r,c" cell id');

export const gridCellSchema = z.object({
  value: cellValueSchema,
  state: visualStateSchema,
  /** Drawn as empty (water); otherwise filled (land). */
  water: z.boolean().optional(),
  /** Small label in the top-left corner, e.g. the island number. */
  label: z.union([z.string().max(4), z.number().int()]).optional(),
  /** Small ring index in the bottom-right corner (BFS distance). */
  ring: z.number().int().min(0).optional(),
});

export const gridPointerSchema = z.object({
  /** Tag text, the variable names exactly as in code, e.g. "(r, c)". */
  name: z.string().min(1),
  r: z.number().int(),
  c: z.number().int(),
  primary: z.boolean().optional(),
});

export const gridLinkSchema = z.object({
  from: cellIdSchema,
  to: cellIdSchema,
  state: z.enum(['compare', 'found', 'rejected']),
  label: z.string().max(30).optional(),
});

export const gridPathSchema = z.object({
  /** Cell ids in order; consecutive cells are joined by a segment. */
  cells: z.array(cellIdSchema).min(1),
  state: z.enum(['compare', 'found']),
});

export const gridStateSchema = z
  .object({
    kind: panelKind('grid'),
    /** Row-major: `cells[r][c]`. */
    cells: z.array(z.array(gridCellSchema)),
    pointers: z.array(gridPointerSchema),
    links: z.array(gridLinkSchema),
    path: gridPathSchema.optional(),
  })
  .superRefine((s, ctx) => {
    const rows = s.cells.length;
    const cols = s.cells[0]?.length ?? 0;
    s.cells.forEach((row, r) => {
      if (row.length !== cols)
        ctx.addIssue({
          code: 'custom',
          path: ['cells', r],
          message: `row ${r} has ${row.length} cells, row 0 has ${cols}`,
        });
    });
    const exists = (id: string) => {
      const [r, c] = id.split(',').map(Number) as [number, number];
      return r < rows && c < cols;
    };
    s.pointers.forEach((p, i) => {
      if (p.r < 0 || p.r >= rows || p.c < 0 || p.c >= cols) {
        ctx.addIssue({
          code: 'custom',
          path: ['pointers', i],
          message: `EN-11: pointer "${p.name}" at (${p.r}, ${p.c}) is outside the ${rows} × ${cols} grid`,
        });
      }
    });
    s.links.forEach((l, i) => {
      for (const end of ['from', 'to'] as const) {
        if (!exists(l[end]))
          ctx.addIssue({ code: 'custom', path: ['links', i, end], message: `cell ${l[end]} does not exist` });
      }
    });
    s.path?.cells.forEach((id, k) => {
      if (!exists(id))
        ctx.addIssue({ code: 'custom', path: ['path', 'cells', k], message: `cell ${id} does not exist` });
    });
  });

export type GridViewState = z.infer<typeof gridStateSchema>;
export type GridCell = GridViewState['cells'][number][number];
export type GridPointer = GridViewState['pointers'][number];
export type GridLink = GridViewState['links'][number];
export type GridPath = NonNullable<GridViewState['path']>;

/** Element id of a grid cell. */
export const gridCellId = (r: number, c: number): string => `${r},${c}`;

export function gridElementIds(s: GridViewState): string[] {
  return (s.cells ?? []).flatMap((row, r) => row.map((_, c) => gridCellId(r, c)));
}

// The grid is P08's input and holds its answer (island labels): an input/output panel.
registerPanelSchema('grid', gridStateSchema, {
  explainer: true,
  elementIds: (s) => gridElementIds(s as GridViewState),
});
