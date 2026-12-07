/**
 * Range-label lane (VS-10, VS-14): a labelled range band ("sorted", "reversed", ghost "best") puts its label in a
 * lane of its own between the pointer tags and the cells, so the label never touches a tag, its caret or a cell.
 * The lane is reserved for a whole frame sequence when any of its frames has a labelled band (no layout jump when
 * the band appears), and otherwise only while the current frame has one.
 */
import type { PanelState } from '../engine/types';

/** Height of the lane: a 16px label line plus a 2px gap above the band. */
export const RANGE_LANE = 18;

type Ranged = { ranges?: ReadonlyArray<{ label?: string; state: string }> };

/** The text a band shows: its own label, or "best" for a ghost band (same rule as the views). */
export function rangeLabel(range: { label?: string; state: string }): string | undefined {
  return range.label ?? (range.state === 'ghost' ? 'best' : undefined);
}

export function hasRangeLabels(state: Ranged | undefined): boolean {
  return (state?.ranges ?? []).some((r) => !!rangeLabel(r));
}

/** Whether any frame of a sequence draws a labelled band in this panel (array, list and string panels). */
export function sequenceRangeLabels(states: ReadonlyArray<PanelState | undefined>): boolean {
  return states.some(
    (s) => !!s && (s.kind === 'array' || s.kind === 'list' || s.kind === 'string') && hasRangeLabels(s as Ranged),
  );
}
