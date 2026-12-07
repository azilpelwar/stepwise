/** NFR-2 description of a call stack panel (VS-19). */
import type { CallStackViewState } from '../engine/schemas/calls';
import type { PanelState } from '../engine/types';

/** NFR-2 text for a call stack: "calls: reverseList(1), reverseList(2) (top)". */
export function describeCalls(id: string, state: PanelState): string[] {
  const frames = (state as CallStackViewState).frames ?? [];
  if (frames.length === 0) return [`${id}: empty`];
  return [
    `${id}: ${frames
      .map(
        (f, k) =>
          `${f.fn}(${f.args})${k === frames.length - 1 ? ' (top)' : ''}${f.returns !== undefined ? ` returns ${f.returns}` : ''}`,
      )
      .join(', ')}`,
  ];
}
