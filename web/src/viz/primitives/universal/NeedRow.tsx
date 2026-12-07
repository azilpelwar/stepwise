/**
 * Need row (P01 hash map; generic): an optional label, an equation and a probe chip. The chip is addressable as
 * `{ panel: panelId, id: chipId }` so a lookup `fly` can start from it. Reproduces the prototype's `.needrow`.
 */
import type { Json } from '../../engine/types';
import { elementProps } from '../overlay/elements';
import { formatValue } from '../format';
import { CellValue } from '../CellValue';
import '../viz.css';

export type NeedRowProps = {
  /** e.g. "partner needed" (small uppercase). */
  label?: string;
  /** e.g. "need = 13 − 5 =". */
  equation: string;
  /** Probe chip value; null shows "?" in the dashed (inactive) chip. */
  chip: Json | null;
  /** Accent chip; defaults to "chip has a value". */
  active?: boolean;
  panelId?: string;
  chipId?: string;
};

export function NeedRow({ label, equation, chip, active, panelId = 'need', chipId = 'probe' }: NeedRowProps) {
  const on = active ?? chip !== null;
  return (
    <div className="viz-needrow" data-testid="need-row">
      {label ? <span className="viz-lbl">{label}</span> : null}
      <span>{equation}</span>
      <span className="viz-probe" data-on={on ? 'true' : undefined} {...elementProps(panelId, chipId)}>
        {chip === null ? '?' : <CellValue value={formatValue(chip)} />}
      </span>
    </div>
  );
}
