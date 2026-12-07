/**
 * StringView panel state (VS-26, §6.1, VS-3, EN-11). Characters as cells, with pointer tags, range / window bands,
 * arcs between characters (nested arcs nest visibly; a `from === to` arc is a self-loop) and cells that collapse out
 * of the string (`exit`, §6.3) while the rest closes the gap (`move`). Used by P02, P04 and P11.
 *
 * Indices: pointers, ranges and arcs index `cells` (exiting cells included). Element ids: a cell's `id` when given
 * (stable across frames, so a collapsing pair and the cells that slide keep their elements), else its index.
 */
import { z } from 'zod';
import {
  arcSchema,
  panelKind,
  pointerSchema,
  rangeSchema,
  refinePointerBounds,
  refineSpanBounds,
  scenarioNameSchema,
  visualStateSchema,
} from './base';
import { registerPanelSchema } from './registry';

export const stringCellSchema = z.object({
  /** One character (a few for an escape such as "\\n"). */
  value: z.string().min(1).max(4),
  state: visualStateSchema,
  /** Stable element id, e.g. the character's position in the original input. Defaults to the cell index. */
  id: z.string().min(1).optional(),
  /** Scenario name under the index (CT-4). */
  name: scenarioNameSchema.optional(),
  /** The cell collapses out on this frame (`exit`); it takes no slot and the cells after it close the gap. */
  exit: z.boolean().optional(),
});

export const stringStateSchema = z
  .object({
    kind: panelKind('string'),
    cells: z.array(stringCellSchema),
    pointers: z.array(pointerSchema),
    /** Window / range bands with bracket ends (P04 window, a pair being scanned). */
    ranges: z.array(rangeSchema),
    /** Arcs drawn above the characters; an arc around others is drawn higher (nesting). Empty label = no chip. */
    arcs: z.array(arcSchema),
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
  .superRefine((s, ctx) => {
    const ids = new Set<string>();
    s.cells.forEach((c, i) => {
      const id = stringCellId(c, i);
      if (ids.has(id)) ctx.addIssue({ code: 'custom', path: ['cells', i, 'id'], message: `duplicate cell id "${id}"` });
      ids.add(id);
    });
  });

export type StringViewState = z.infer<typeof stringStateSchema>;
export type StringCell = StringViewState['cells'][number];
export type StringPointer = StringViewState['pointers'][number];
export type StringRange = StringViewState['ranges'][number];
export type StringArc = StringViewState['arcs'][number];

/** Element id of the cell at `index`. */
export function stringCellId(cell: Pick<StringCell, 'id'>, index: number): string {
  return cell.id ?? String(index);
}

/** The string the visible (non-exiting) cells spell. */
export function visibleText(state: Pick<StringViewState, 'cells'>): string {
  return state.cells
    .filter((c) => !c.exit)
    .map((c) => c.value)
    .join('');
}

registerPanelSchema('string', stringStateSchema, {
  explainer: true,
  elementIds: (s) => ((s as StringViewState).cells ?? []).map((c, i) => stringCellId(c, i)),
});
