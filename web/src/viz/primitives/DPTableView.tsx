/**
 * DPTableView (VS-18, VS-52, VS-53, VS-55, §6.3 `fill`): a 1-D or 2-D DP table with column/row header labels,
 * dependency arrows into the active cell that start and end on cell borders (they curve around the numbers), cell
 * paths (a backtrack path, or climbs drawn as hops), pointer tags (VS-3) and a staircase mode for 1-D tables (P10).
 * Rows keep their `key`, so a row that rolls (P11 two-row mode) moves instead of re-entering.
 */
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { DPArrow, DPCell, DPPath, DPTableViewState, DPTag } from '../engine/schemas/dp';
import { arrowCurve, cellBox, colCenter, dpGeometry, pathCurves, type DPGeometry } from './dpGeometry';
import { elementProps } from './overlay/elements';
import { MOTION_CLASS, useCompact, useMountValue, useVizMotion } from './motion';
import { StateCue } from './StateCue';
import './viz.css';
import './DPTableView.css';

export type DPTableViewProps = {
  state: DPTableViewState;
  panelId?: string;
  /** Play the staggered `enter` of the cells on this frame (explainer Input). */
  enter?: boolean;
};

const STROKE: Record<DPArrow['state'] | DPPath['state'], string> = {
  compare: 'var(--ds-accent)',
  found: 'var(--ds-success)',
  done: 'var(--ds-border-strong)',
  rejected: 'var(--ds-danger)',
};

/** The value of a cell; a cell that gets its value on an animated forward step scales in from 60% (`fill`). */
function FillValue({ value, struck, delayed }: { value: string | number | null; struck: boolean; delayed: boolean }) {
  const motion = useVizMotion();
  const filling = useMountValue(motion.effects) && value !== null;
  if (value === null) return null;
  const cls = ['viz-v', struck ? 'viz-strike' : '', filling ? MOTION_CLASS.fill : ''].filter(Boolean).join(' ');
  // Dependency arrows draw first (connect, 300ms), then the value lands.
  const style: CSSProperties | undefined =
    filling && delayed ? { animationDelay: 'calc(200ms * var(--viz-k))', animationFillMode: 'backwards' } : undefined;
  return struck ? (
    <s className={cls} style={style}>
      {value}
    </s>
  ) : (
    <span className={cls} style={style}>
      {value}
    </span>
  );
}

function Cell({
  cell,
  r,
  c,
  g,
  panelId,
  rowKey,
  hasArrowIn,
  enterIndex,
}: {
  cell: DPCell;
  r: number;
  c: number;
  g: DPGeometry;
  panelId?: string;
  rowKey: string;
  hasArrowIn: boolean;
  enterIndex: number | null;
}) {
  const motion = useVizMotion();
  const entering = useMountValue(enterIndex !== null && motion.effects);
  const b = cellBox(g, r, c);
  const style: CSSProperties = {
    left: b.x,
    top: b.y,
    width: b.w,
    height: b.h,
    ...(entering && enterIndex !== null
      ? { '--viz-delay': `calc(${Math.min(enterIndex * 40, 400)}ms * var(--viz-k))` }
      : null),
  } as CSSProperties;
  return (
    <div
      className={`viz-dp-cell${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
      data-state={cell.state}
      data-filled={cell.value === null ? 'false' : 'true'}
      data-row-key={rowKey}
      title={cell.name}
      style={style}
      {...elementProps(panelId, `${r},${c}`)}
    >
      <FillValue
        key={cell.value === null ? 'empty' : String(cell.value)}
        value={cell.value}
        struck={cell.state === 'rejected'}
        delayed={hasArrowIn}
      />
      <StateCue state={cell.state} />
    </div>
  );
}

function Curves({
  g,
  arrows,
  paths,
  layer,
}: {
  g: DPGeometry;
  arrows: DPArrow[];
  paths: DPPath[];
  layer: 'under' | 'over';
}) {
  const motion = useVizMotion();
  const animate = useMountValue(motion.transitions);
  const cls = animate ? MOTION_CLASS.connect : undefined;
  return (
    <svg className="viz-dp-svg" aria-hidden="true" data-layer={layer}>
      {paths.map((p, k) =>
        pathCurves(g, p.cells).map((curve, h) => (
          <g key={`p${k}-${h}-${p.cells.join('|')}`} data-path={k} data-state={p.state}>
            <path
              d={curve.d}
              pathLength={1}
              className={cls}
              data-dashed={p.state === 'rejected' ? 'true' : undefined}
              style={{ stroke: STROKE[p.state] }}
            />
            {curve.head ? <path d={curve.head} className="viz-dp-head" style={{ fill: STROKE[p.state] }} /> : null}
          </g>
        )),
      )}
      {arrows.map((a) => {
        const curve = arrowCurve(g, a.from, a.to);
        return (
          <g key={`a${a.from}>${a.to}:${a.state}`} data-arrow={`${a.from}>${a.to}`} data-state={a.state}>
            <path d={curve.d} pathLength={1} className={cls} style={{ stroke: STROKE[a.state] }} />
            <path d={curve.head} className="viz-dp-head" style={{ fill: STROKE[a.state] }} />
          </g>
        );
      })}
    </svg>
  );
}

function Tags({ tags, g }: { tags: DPTag[]; g: DPGeometry }) {
  const level = new Map<string, number>();
  return (
    <>
      {tags.map((t) => {
        const row = t.row ?? g.rows - 1;
        const slot = `${row},${t.col}`;
        const k = level.get(slot) ?? 0;
        level.set(slot, k + 1);
        const x = colCenter(g, t.col);
        let top: number;
        if (g.mode === 'stairs') {
          const col = Math.max(0, Math.min(g.cols - 1, t.col));
          const b = cellBox(g, 0, col);
          top = b.y + b.h + 8 + k * 22;
        } else {
          top = g.tagTop - k * 22;
        }
        return (
          <div
            key={t.name}
            className="viz-ptr viz-dp-tag"
            data-primary={t.primary ? 'true' : undefined}
            data-below={g.mode === 'stairs' ? 'true' : undefined}
            data-col={t.col}
            style={{ top, transform: `translateX(${x}px) translateX(-50%)` }}
          >
            {t.name}
          </div>
        );
      })}
    </>
  );
}

export function DPTableView({ state, panelId, enter = false }: DPTableViewProps) {
  const compact = useCompact();
  const g = dpGeometry(state, compact);
  const scrollRef = useRef<HTMLDivElement>(null);

  // VS-55: below 640px the table may scroll inside its panel; keep the active cell in view.
  let focusX = -1;
  state.rows.forEach((row, r) =>
    row.cells.forEach((cell, c) => {
      if (focusX < 0 && (cell.state === 'active' || cell.state === 'found')) focusX = cellBox(g, r, c).x;
    }),
  );
  const C = g.C;
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || focusX < 0 || box.scrollWidth <= box.clientWidth) return;
    if (focusX < box.scrollLeft || focusX + C > box.scrollLeft + box.clientWidth) {
      box.scrollLeft = Math.max(0, focusX - (box.clientWidth - C) / 2);
    }
  }, [focusX, C]);

  if (g.rows === 0 || g.cols === 0) {
    return (
      <div className="viz-empty" style={{ width: g.C * 3 }} data-empty="true" data-panel-kind="dp">
        empty
      </div>
    );
  }

  const into = new Set(state.arrows.map((a) => a.to));
  const labelled = state.paths.filter((p) => p.label);

  return (
    <>
      <div className="viz-scroll" ref={scrollRef}>
        <div
          className={`viz-dp${compact ? ' viz-compact' : ''}`}
          data-panel-kind="dp"
          data-mode={state.mode}
          style={{ width: g.width, height: g.height }}
        >
          {g.mode === 'stairs'
            ? state.rows[0]!.cells.map((_, c) => {
                const b = cellBox(g, 0, c);
                return (
                  <div
                    key={`riser-${c}`}
                    className="viz-dp-riser"
                    aria-hidden="true"
                    style={{ left: b.x, top: b.y + b.h, width: b.w, height: g.base - b.y - b.h }}
                  />
                );
              })
            : null}
          {state.colLabels?.map((label, c) => (
            <span
              key={`cl-${c}`}
              className="viz-dp-h"
              data-col-label={c}
              style={{ left: colCenter(g, c), top: g.labelTop, transform: 'translateX(-50%)' }}
            >
              {label}
            </span>
          ))}
          {g.mode === 'table' && state.corner && g.rowLabelWidth ? (
            <span className="viz-dp-h" data-corner="true" style={{ left: 0, top: g.labelTop, width: g.rowLabelWidth }}>
              {state.corner}
            </span>
          ) : null}
          {g.mode === 'table'
            ? state.rows.map((row, r) =>
                row.label ? (
                  <span
                    key={`rl-${row.key ?? r}`}
                    className="viz-dp-h viz-dp-rl"
                    data-row-label={r}
                    style={{ left: 0, top: cellBox(g, r, 0).y, width: g.rowLabelWidth, height: g.C }}
                  >
                    {row.label}
                  </span>
                ) : null,
              )
            : null}
          {g.mode === 'table' && state.paths.length ? (
            <Curves g={g} arrows={[]} paths={state.paths} layer="under" />
          ) : null}
          {state.rows.map((row, r) =>
            row.cells.map((cell, c) => (
              <Cell
                key={`${row.key ?? r}-${c}${enter ? '-enter' : ''}`}
                cell={cell}
                r={r}
                c={c}
                g={g}
                panelId={panelId}
                rowKey={row.key ?? String(r)}
                hasArrowIn={into.has(`${r},${c}`)}
                enterIndex={enter ? r * g.cols + c : null}
              />
            )),
          )}
          <Curves g={g} arrows={state.arrows} paths={g.mode === 'stairs' ? state.paths : []} layer="over" />
          <Tags tags={state.tags} g={g} />
        </div>
      </div>
      {labelled.length ? (
        <ul className="viz-dp-legend" data-legend="true">
          {labelled.map((p, k) => (
            <li key={`${k}-${p.label}`} data-state={p.state}>
              <i aria-hidden="true" style={{ borderColor: STROKE[p.state] }} />
              {p.label}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
