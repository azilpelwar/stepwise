/**
 * Target / goal badge used by explainers (FR-14, §7.1 `badge`): "target 13". Emphasized: accent inset ring
 * (outline weight is the non-colour cue). Hidden keeps its space (opacity 0) so the layout does not jump.
 */
import type { Json } from '../../engine/types';
import { formatValue } from '../format';
import '../viz.css';

export type TargetBadgeProps = {
  label: string;
  value: Json;
  emphasized?: boolean;
  visible?: boolean;
};

export function TargetBadge({ label, value, emphasized = false, visible = true }: TargetBadgeProps) {
  return (
    <div
      className="viz-badge"
      data-emphasized={emphasized ? 'true' : undefined}
      aria-hidden={visible ? undefined : true}
      style={{ opacity: visible ? 1 : 0 }}
      data-testid="target-badge"
    >
      {label} <b>{formatValue(value)}</b>
    </div>
  );
}

/** The explainer goal line ("? + ? = 13"); keeps its height when empty. */
export function GoalLine({ text }: { text?: string | null }) {
  return <div className="viz-goal">{text ?? ''}</div>;
}
