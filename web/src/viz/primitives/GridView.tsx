/**
 * GridView (VS-17, §6.1, VS-3, VS-53, VS-55): cells with row/column indices and a value; land filled, water empty;
 * a small label in the top-left corner (island number) and a ring index in the bottom-right (BFS distance); pointer
 * tags above the marked column (their row index is emphasized too); a path overlay through cell centres whose new
 * segments draw (`connect`); straight links between cells, their labels in a lane under the cells (clear of values). Cells shrink to fit the panel width, so the largest
 * custom grid never scrolls (D-040 e2e check at 1024 and 375).
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { GridCell, GridLink, GridPath, GridViewState } from '../engine/schemas/grid';
import { CellValue } from './CellValue';
import {
  cellCenter,
  cellLeft,
  cellTopOf,
  colCenter,
  gridGeometry,
  gridTagLevels,
  linkLabelPlacement,
  rowCenter,
  tagPlacement,
  type GridGeometry,
} from './gridGeometry';
import { elementProps } from './overlay/elements';
import { MOTION_CLASS, staggerStyle, useCompact, useMountValue, useVizMotion } from './motion';
import { StateCue } from './StateCue';
import './viz.css';
import './GridView.css';

export type GridViewProps = {
  state: GridViewState;
  /** Panel id, used to address cells from effects (`ElementRef.panel`). */
  panelId?: string;
  /** Play the staggered `enter` of the cells on this frame (explainer Input). */
  enter?: boolean;
  /** Tag rows to keep even on frames with fewer tags (no layout jump while tags come and go). */
  pointerRows?: number;
};

const STROKE: Record<GridLink['state'] | GridPath['state'], string> = {
  compare: 'var(--ds-accent)',
  found: 'var(--ds-success)',
  rejected: 'var(--ds-danger)',
};

/** Width available to the grid (its box), re-measured on resize (EC-5). 0 when unknown (jsdom). */
function useAvailableWidth(ref: RefObject<HTMLDivElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

function Cell({
  cell,
  r,
  c,
  g,
  panelId,
  enterIndex,
}: {
  cell: GridCell;
  r: number;
  c: number;
  g: GridGeometry;
  panelId?: string;
  enterIndex: number | null;
}) {
  const motion = useVizMotion();
  const entering = useMountValue(enterIndex !== null && motion.effects);
  const style: CSSProperties = {
    left: cellLeft(g, c),
    top: cellTopOf(g, r),
    width: g.C,
    height: g.C,
    ...(entering && enterIndex !== null ? staggerStyle(enterIndex, motion) : null),
  };
  return (
    <div
      className={`viz-cell viz-grid-cell${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
      data-state={cell.state}
      data-water={cell.water ? 'true' : undefined}
      style={style}
      {...elementProps(panelId, `${r},${c}`)}
    >
      <CellValue value={cell.value} struck={cell.state === 'rejected'} />
      {cell.label !== undefined ? (
        <span className="viz-grid-label" data-testid="grid-label">
          {cell.label}
        </span>
      ) : null}
      {cell.ring !== undefined ? (
        <span className="viz-grid-ring" data-testid="grid-ring" title={`ring ${cell.ring}`}>
          {cell.ring}
        </span>
      ) : null}
      <StateCue state={cell.state} />
    </div>
  );
}

/** One straight segment between two cell centres; a segment that appears on an animated step draws (`connect`). */
function Segment({ d, stroke, dashed }: { d: string; stroke: string; dashed?: boolean }) {
  const motion = useVizMotion();
  const animate = useMountValue(motion.transitions);
  const cls = animate ? (dashed ? 'viz-m-connect-fade' : MOTION_CLASS.connect) : undefined;
  return (
    <path d={d} pathLength={1} className={cls} style={{ stroke, strokeDasharray: dashed ? '0.06 0.05' : '1 1' }} />
  );
}

/** `trim` px are left out at both ends, so a path segment stops short of the cell values instead of crossing them. */
const segment = (g: GridGeometry, from: string, to: string, trim = 0): string => {
  const a = cellCenter(g, from);
  const b = cellCenter(g, to);
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const k = Math.min(trim, len / 2 - 1) / len;
  const f = (n: number) => Number(n.toFixed(1));
  return `M${f(a.x + (b.x - a.x) * k)},${f(a.y + (b.y - a.y) * k)} L${f(b.x - (b.x - a.x) * k)},${f(b.y - (b.y - a.y) * k)}`;
};

/** Half the room a cell value takes, kept clear of the path overlay. */
const valueGap = (g: GridGeometry) => Math.max(6, Math.min(11, g.C * 0.24));

export function GridView({ state, panelId, enter = false, pointerRows = 0 }: GridViewProps) {
  const compact = useCompact();
  const boxRef = useRef<HTMLDivElement>(null);
  const available = useAvailableWidth(boxRef);
  const flat = gridGeometry(state, compact, available, [0], pointerRows);
  const levels = gridTagLevels(state.pointers, (c) => colCenter(flat, c));
  const g = gridGeometry(state, compact, available, levels, pointerRows);
  const rows = g.rows;
  const cols = g.cols;

  if (rows === 0 || cols === 0) {
    return (
      <div className="viz-scroll" ref={boxRef}>
        <div className="viz-empty" style={{ width: 52 * 3, margin: '0 auto' }} data-empty="true" data-panel-kind="grid">
          empty
        </div>
      </div>
    );
  }

  const taggedRows = new Set(state.pointers.map((p) => p.r));
  const taggedCols = new Set(state.pointers.map((p) => p.c));
  const path = state.path?.cells ?? [];
  const pathStroke = STROKE[state.path?.state ?? 'compare'];

  return (
    <div className="viz-scroll" ref={boxRef}>
      <div
        className={`viz-grid${compact ? ' viz-compact' : ''}${g.C < 36 ? ' viz-grid-small' : ''}`}
        style={{ width: g.width, height: g.height }}
        data-panel-kind="grid"
        data-rows={rows}
        data-cols={cols}
        data-cell={g.C}
      >
        {Array.from({ length: cols }, (_, c) => (
          <span
            key={`h${c}`}
            className="viz-grid-ix"
            data-axis="col"
            data-tagged={taggedCols.has(c) ? 'true' : undefined}
            style={{ left: colCenter(g, c), top: g.headTop }}
          >
            {c}
          </span>
        ))}
        {Array.from({ length: rows }, (_, r) => (
          <span
            key={`r${r}`}
            className="viz-grid-ix"
            data-axis="row"
            data-tagged={taggedRows.has(r) ? 'true' : undefined}
            style={{ left: g.cellLeft / 2 - 2, top: rowCenter(g, r) - 9 }}
          >
            {r}
          </span>
        ))}
        {state.cells.map((row, r) =>
          row.map((cell, c) => (
            <Cell
              key={enter ? `${r},${c}-enter` : `${r},${c}`}
              cell={cell}
              r={r}
              c={c}
              g={g}
              panelId={panelId}
              enterIndex={enter ? r * cols + c : null}
            />
          )),
        )}
        <svg className="viz-grid-svg" aria-hidden="true" width={g.width} height={g.height}>
          {path.slice(1).map((id, k) => (
            <Segment
              key={`p-${path[k]}>${id}`}
              d={segment(g, path[k] as string, id, valueGap(g))}
              stroke={pathStroke}
            />
          ))}
          {path.map((id) => {
            // The dot sits just under the value, so the digit stays readable.
            const p = cellCenter(g, id);
            return (
              <circle
                key={`d-${id}`}
                cx={p.x}
                cy={p.y + valueGap(g) + 2}
                r={2.5}
                style={{ fill: pathStroke }}
                data-path-dot={id}
              />
            );
          })}
          {state.links.map((l) => (
            <g key={`l-${l.from}>${l.to}:${l.state}`} data-link={`${l.from}>${l.to}`} data-state={l.state}>
              <Segment d={segment(g, l.from, l.to)} stroke={STROKE[l.state]} dashed={l.state === 'rejected'} />
            </g>
          ))}
        </svg>
        {state.links
          .filter((l) => l.label)
          .map((l) => {
            const at = linkLabelPlacement(g, l.from, l.to, l.label as string);
            return (
              <div
                key={`ll-${l.from}>${l.to}`}
                className="viz-arcl viz-grid-linkl"
                data-state={l.state}
                style={{ left: at.left, top: at.top }}
              >
                {l.label}
              </div>
            );
          })}
        {state.pointers.map((p, k) => {
          const t = tagPlacement(g, p, levels[k] ?? 0);
          return (
            <div
              key={p.name}
              className="viz-ptr viz-grid-tag"
              data-primary={p.primary ? 'true' : undefined}
              data-cell={`${p.r},${p.c}`}
              data-level={levels[k]}
              style={{
                top: t.top,
                transform: `translateX(${t.x}px) translateX(-50%)`,
                ['--viz-caret' as string]: `${t.caret}px`,
              }}
            >
              {p.name}
            </div>
          );
        })}
      </div>
    </div>
  );
}
