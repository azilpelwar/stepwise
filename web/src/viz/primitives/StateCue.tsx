/**
 * Non-colour cues of the element states (§6.1, VS-1): `found` → check badge, `ghost` → "best" label.
 * `rejected` strikes the value (see `CellValue`); `active`/`compare` use ring/outline weight in CSS.
 */
import type { VisualState } from '../engine/types';

export function StateCue({ state }: { state: VisualState }) {
  if (state === 'found') {
    return (
      <span className="viz-check" data-cue="check" aria-hidden="true">
        ✓
      </span>
    );
  }
  if (state === 'ghost') {
    return (
      <span className="viz-best" data-cue="best" aria-hidden="true">
        best
      </span>
    );
  }
  return null;
}
