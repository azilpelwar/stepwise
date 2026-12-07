/** NFR-2 label parts of a TimelineView panel: intervals (lane order), merged output, sweep position, events read. */
import type { PanelState } from '../engine/types';
import type { TimelineViewState } from '../engine/schemas/timeline';
import { intervalText } from './timelineGeometry';

export function describeTimeline(id: string, state: PanelState): string[] {
  const s = state as TimelineViewState;
  const bars = [...(s.bars ?? [])].sort((a, b) => a.lane - b.lane);
  const output = s.output ?? [];
  const parts = [
    bars.length ? `${id}: ${bars.map((b) => intervalText(b.start, b.end)).join(', ')}` : `${id}: empty`,
    `${s.outputLabel ?? 'merged'}: ${output.length ? output.map((b) => intervalText(b.start, b.end)).join(', ') : 'empty'}`,
  ];
  if (s.sweep) parts.push(`sweep at ${s.sweep.at}`);
  const events = s.events ?? [];
  if (events.length)
    parts.push(
      `${events.length} events: ${[...events]
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((e) => `${e.delta > 0 ? '+1' : '−1'} at ${e.at}`)
        .join(', ')}`,
    );
  return parts;
}
