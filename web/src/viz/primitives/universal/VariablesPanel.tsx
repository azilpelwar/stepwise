/**
 * Variables panel (FR-39): `vars` in insertion order, names exactly as in code. A changed value shows accent text,
 * a dot and a visually hidden "(changed)". Values over 60 characters are truncated with the full value as tooltip.
 */
import type { Json } from '../../engine/types';
import { changedNames, formatValue, truncateValue } from '../format';
import '../viz.css';

export type VarsList = ReadonlyArray<readonly [string, Json]>;

export type VariablesPanelProps = {
  vars: VarsList;
  /** The previous frame's vars; omitted on the first frame (nothing is marked changed). */
  previous?: VarsList | null;
};

export function VariablesPanel({ vars, previous }: VariablesPanelProps) {
  const changed = changedNames(vars, previous);
  if (vars.length === 0) {
    return (
      <p className="viz-muted" style={{ margin: 0, padding: '12px 20px' }}>
        No variables yet.
      </p>
    );
  }
  return (
    <dl className="viz-vars">
      {vars.map(([name, value]) => {
        const full = formatValue(value);
        const { text, truncated } = truncateValue(full);
        const isChanged = changed.has(name);
        return (
          <div key={name} data-changed={isChanged ? 'true' : undefined}>
            <dt>{name}</dt>
            <dd title={truncated ? full : undefined}>
              {text}
              {isChanged ? (
                <>
                  <span className="viz-dot" aria-hidden="true" />
                  <span className="sr-only"> (changed)</span>
                </>
              ) : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
