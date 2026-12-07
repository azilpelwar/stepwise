/**
 * PairGridView (VS-25): the upper triangle of (i, j) pairs; each check fills one cell with its value
 * (`fill`: scales in from 60%); "k of n pairs checked" below. Reproduces the prototype's `.pairs` grid.
 */
import type { ReactNode } from 'react';
import type { PairCell, PairGridViewState } from '../engine/schemas/pairgrid';
import { isNegative, pairsCheckedLabel } from './format';
import { elementProps } from './overlay/elements';
import { MOTION_CLASS, useCompact, useMountValue, useVizMotion } from './motion';
import { StateCue } from './StateCue';
import './viz.css';

export type PairGridViewProps = {
  state: PairGridViewState;
  panelId?: string;
};

function Filled({ cell, panelId, muteNegative }: { cell: PairCell; panelId?: string; muteNegative: boolean }) {
  const motion = useVizMotion();
  const filling = useMountValue(motion.effects);
  return (
    <span
      className={`viz-pc${filling ? ` ${MOTION_CLASS.fill}` : ''}`}
      data-state={cell.state}
      data-negative={muteNegative && isNegative(cell.value) ? 'true' : undefined}
      {...elementProps(panelId, `${cell.i},${cell.j}`)}
    >
      {cell.state === 'rejected' ? <s className="viz-strike">{cell.value}</s> : cell.value}
      <StateCue state={cell.state} />
    </span>
  );
}

export function PairGridView({ state, panelId }: PairGridViewProps) {
  const compact = useCompact();
  const n = state.n;
  const byId = new Map(state.cells.map((c) => [`${c.i},${c.j}`, c]));
  const items: ReactNode[] = [
    <span key="corner" className="viz-ph">
      i \ j
    </span>,
  ];
  for (let j = 1; j < n; j++) {
    items.push(
      <span key={`h${j}`} className="viz-ph">
        {j}
      </span>,
    );
  }
  for (let i = 0; i < n - 1; i++) {
    items.push(
      <span key={`r${i}`} className="viz-ph">
        {i}
      </span>,
    );
    for (let j = 1; j < n; j++) {
      if (j <= i) {
        items.push(<span key={`${i},${j}`} aria-hidden="true" />);
        continue;
      }
      const cell = byId.get(`${i},${j}`);
      items.push(
        cell ? (
          <Filled key={`${i},${j}`} cell={cell} panelId={panelId} muteNegative={state.muteNegative ?? false} />
        ) : (
          <span key={`${i},${j}`} className="viz-pc" data-state="empty" />
        ),
      );
    }
  }
  return (
    <>
      {n < 2 ? (
        <div className="viz-empty" data-empty="true">
          empty
        </div>
      ) : (
        <div
          className={`viz-pairs${compact ? ' viz-compact' : ''}`}
          style={{ gridTemplateColumns: `repeat(${n}, var(--pc))` }}
          data-panel-kind="pairgrid"
        >
          {items}
        </div>
      )}
      <div className="viz-muted" data-pairs-checked="true">
        {pairsCheckedLabel(state)}
      </div>
    </>
  );
}
