/**
 * `lcs-table` view (P11): the shared DPTableView, shrunk with CSS `zoom` when the table is wider than its panel, so
 * the largest custom input (a 9 × 9 table) fits a 1024px viewport without scrolling (VS-55, EC-6). On phones it
 * shrinks to at most 0.7; a wider table scrolls inside its panel and keeps the active cell in view.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { DPTableView } from '../../primitives/DPTableView';
import { dpGeometry } from '../../primitives/dpGeometry';
import { useCompact } from '../../primitives/motion';
import { fitZoom } from './fit';
import { asDpState, type LcsTableState } from './schemas';
import './lcs.css';

export type LcsTableViewProps = {
  state: LcsTableState;
  panelId?: string;
  enter?: boolean;
};

export function LcsTableView({ state, panelId, enter = false }: LcsTableViewProps) {
  const compact = useCompact();
  const outer = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);
  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const measure = () => setAvailable(el.clientWidth);
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const dp = asDpState(state);
  const zoom = fitZoom(dpGeometry(dp, compact).width, available, compact);
  return (
    <div className="lcs-fit" ref={outer} data-panel-kind="lcs-table" data-zoom={zoom}>
      <div style={zoom === 1 ? undefined : { zoom }}>
        <DPTableView state={dp} panelId={panelId} enter={enter} />
      </div>
    </div>
  );
}
