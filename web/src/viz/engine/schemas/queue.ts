/**
 * QueueView panel state (VS-13, §6.1, VS-53): a horizontal queue, items listed front → back. A new item enters at
 * the back (and appears as its `fly` lands); a dequeued item is kept for one frame with `exit` and leaves out of the
 * front. Element ids: item ids, plus `QUEUE_FRONT_ID` / `QUEUE_BACK_ID` for the "front" / "back" labels (fly
 * targets when the queue is empty). Used by P07, P08, P09 (breadth-first approaches).
 */
import { z } from 'zod';
import { cellValueSchema, panelKind, scenarioNameSchema, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

export const QUEUE_FRONT_ID = '~front';
export const QUEUE_BACK_ID = '~back';

export const queueItemSchema = z.object({
  /** Stable id, e.g. the id of the tree node or grid cell that was enqueued. */
  id: z.string().min(1),
  value: cellValueSchema,
  state: visualStateSchema,
  name: scenarioNameSchema.optional(),
  /** Dequeued on this frame: leaves out of the front (`exit`), then the next frame leaves it out. */
  exit: z.boolean().optional(),
});

export const queueStateSchema = z
  .object({
    kind: panelKind('queue'),
    /** Front → back. */
    items: z.array(queueItemSchema),
  })
  .superRefine((s, ctx) => {
    const ids = new Set<string>();
    let staying = false;
    s.items.forEach((item, i) => {
      if (item.id === QUEUE_FRONT_ID || item.id === QUEUE_BACK_ID) {
        ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: `"${item.id}" is reserved` });
      }
      if (ids.has(item.id))
        ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: `duplicate item id "${item.id}"` });
      ids.add(item.id);
      // Only the front can leave: an exiting item behind a staying one is out of order.
      if (item.exit && staying)
        ctx.addIssue({ code: 'custom', path: ['items', i, 'exit'], message: 'only items at the front can leave' });
      if (!item.exit) staying = true;
    });
  });

export type QueueViewState = z.infer<typeof queueStateSchema>;
export type QueueItem = QueueViewState['items'][number];

/** Items still in the queue (not leaving), front → back. */
export function queueStaying(state: Pick<QueueViewState, 'items'>): QueueItem[] {
  return state.items.filter((i) => !i.exit);
}

registerPanelSchema('queue', queueStateSchema, {
  explainer: false,
  elementIds: (s) => [...((s as QueueViewState).items ?? []).map((item) => item.id), QUEUE_FRONT_ID, QUEUE_BACK_ID],
});
