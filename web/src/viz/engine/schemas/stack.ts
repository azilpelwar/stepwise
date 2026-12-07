/**
 * StackView panel state (VS-12, VS-53): a vertical stack, items listed bottom → top. A new item drops in from above
 * (`enter`, or lands with a `fly`); a popped item is kept for one frame with `exit` and leaves up and out.
 * Element ids: item ids, plus `STACK_TOP_ID` for the "top" tag (the target of a `fly` "to the top" when the stack
 * is empty).
 */
import { z } from 'zod';
import { cellValueSchema, panelKind, scenarioNameSchema, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

/** Element id of the "top" tag beside the top item (or beside the empty outline). */
export const STACK_TOP_ID = '~top';

export const stackItemSchema = z.object({
  /** Stable id, e.g. the index of the input element that was pushed. */
  id: z.string().min(1),
  value: cellValueSchema,
  state: visualStateSchema,
  name: scenarioNameSchema.optional(),
  /** Popped on this frame: rises up and out (`exit`), then the next frame leaves it out. */
  exit: z.boolean().optional(),
});

export const stackStateSchema = z
  .object({
    kind: panelKind('stack'),
    /** Bottom → top. */
    items: z.array(stackItemSchema),
  })
  .superRefine((s, ctx) => {
    const ids = new Set<string>();
    s.items.forEach((item, i) => {
      if (item.id === STACK_TOP_ID)
        ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: `"${STACK_TOP_ID}" is reserved` });
      if (ids.has(item.id))
        ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: `duplicate item id "${item.id}"` });
      ids.add(item.id);
    });
  });

export type StackViewState = z.infer<typeof stackStateSchema>;
export type StackItem = StackViewState['items'][number];

/** The item the "top" tag points at: the highest item that is not leaving. */
export function stackTop(state: Pick<StackViewState, 'items'>): StackItem | undefined {
  for (let k = state.items.length - 1; k >= 0; k--) {
    const item = state.items[k];
    if (item && !item.exit) return item;
  }
  return undefined;
}

registerPanelSchema('stack', stackStateSchema, {
  explainer: false,
  elementIds: (s) => [...((s as StackViewState).items ?? []).map((item) => item.id), STACK_TOP_ID],
});
