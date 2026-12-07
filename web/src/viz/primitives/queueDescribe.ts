/** NFR-2 description of a queue panel (VS-13). */
import { queueStaying, type QueueViewState } from '../engine/schemas/queue';
import type { PanelState } from '../engine/types';
import { formatValue } from './format';

/** NFR-2 text for a queue: "queue: 3, 8 (front first)". */
export function describeQueue(id: string, state: PanelState): string[] {
  const items = queueStaying(state as QueueViewState);
  if (items.length === 0) return [`${id}: empty`];
  return [`${id}: ${items.map((i) => formatValue(i.value)).join(', ')} (front first)`];
}
