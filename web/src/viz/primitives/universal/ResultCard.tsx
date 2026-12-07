/**
 * Result card (VS-27) and the explainer's output card (FR-14): `found` (success) or `rejected` for
 * false / −1 / empty. It rises 16px when it appears on an animated step (`rise`, 350 ms).
 * Non-colour cue: a check or cross icon before the label.
 */
import { Icon } from '@/components/ui/Icon';
import type { Json } from '../../engine/types';
import { formatValue, isEmptyResult } from '../format';
import { MOTION_CLASS, useMountValue, useVizMotion } from '../motion';
import '../viz.css';

/** Formatted values longer than this get the smaller font (e.g. `[4, 3, 2, 1, 0]` and longer). */
export const LONG_VALUE = 14;

export type ResultCardProps = {
  value: Json;
  /** "Returned" in Stage 2, "Output" in the explainer. */
  label?: string;
  /** Lines beside the value, e.g. "index 1 → 8 · Notebook". */
  details?: readonly string[];
  /** Overrides the automatic tone (rejected for false / −1 / empty). */
  tone?: 'found' | 'rejected';
};

export function ResultCard({ value, label = 'Returned', details = [], tone }: ResultCardProps) {
  const motion = useVizMotion();
  const rising = useMountValue(motion.transitions);
  const state = tone ?? (isEmptyResult(value) ? 'rejected' : 'found');
  const text = formatValue(value);
  // The value never wraps (a list split over lines reads as two values): a long one gets a smaller font, and if it
  // still does not fit it scrolls sideways inside the card, reachable by keyboard.
  const long = text.length > LONG_VALUE;
  return (
    <div
      className={`viz-out${rising ? ` ${MOTION_CLASS.rise}` : ''}`}
      data-state={state}
      data-testid="result-card"
    >
      <div>
        <div className="viz-out-head">
          <Icon name={state === 'found' ? 'check' : 'close'} size={14} className="viz-muted" />
          <span className="viz-label">{label}</span>
          <span className="sr-only">{state === 'found' ? '(found)' : '(nothing found)'}</span>
        </div>
        <div className="viz-v" data-len={long ? 'long' : undefined} tabIndex={long ? 0 : undefined}>
          {text}
        </div>
      </div>
      {details.length > 0 ? (
        <div className="viz-x">
          {details.map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The explainer's output card ("Output"). */
export function OutputCard(props: Omit<ResultCardProps, 'label'> & { label?: string }) {
  return <ResultCard label="Output" {...props} />;
}
