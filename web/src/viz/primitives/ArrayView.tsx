/**
 * ArrayView (VS-10, §6.1, VS-3, EN-11): cells with value, index and optional scenario name; pointer tags that stack;
 * range bands with bracket ends; labelled arcs (incl. a self-loop); folded (discarded) regions.
 * Geometry reproduces the prototype's `.arrbox` (52px cells / 10px gaps; 38px / 6px below 640px).
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { ArrayArc, ArrayCell, ArrayFold, ArrayPointer, ArrayRange, ArrayViewState } from '../engine/schemas/array';
import {
  POINTER_STEP,
  arcPath,
  boundLabel,
  cellX,
  centerX,
  foldOf,
  foldTransform,
  geometry,
  pointerLevels,
  runBreaks,
  type Geometry,
} from './arrayGeometry';
import { CellValue } from './CellValue';
import { ANCHOR_ATTR, elementProps } from './overlay/elements';
import { MOTION_CLASS, staggerStyle, useCompact, useMountValue, useVizMotion } from './motion';
import { hasRangeLabels, rangeLabel } from './rangeLane';
import { StateCue } from './StateCue';
import './viz.css';
import './ArrayView.css';

export type ArrayViewProps = {
  state: ArrayViewState;
  /** Panel id, used to address cells from effects (`ElementRef.panel`). */
  panelId?: string;
  /** Extra room above the cells so arcs draw over pointer tags (prototype `.arrbox.tall`, brute force). */
  tall?: boolean;
  /** Play the staggered `enter` of all cells on this frame (explainer Input). */
  enter?: boolean;
  /** Without pointers, leave out the empty pointer-tag row above the cells (static legends, About page). */
  noPointerRow?: boolean;
  /**
   * Draw the values as a faint step shape above the cells: one rising line per ascending run, with each drop marked
   * as a rotation point (P05 explainer). Numeric cells only; hidden while the panel has arcs, which use that space.
   */
  runs?: boolean;
  /** Reserve the range-label lane even on frames without a labelled band (set from the whole frame sequence). */
  rangeLabels?: boolean;
};

function Runs({ values, g }: { values: number[]; g: Geometry }) {
  const breaks = runBreaks(values);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  // Room between the "rotation" label (top 16px) and the cells (10px gap).
  const top = 18;
  const h = Math.max(10, g.cellTop - 10 - top);
  const y = (v: number) => (hi === lo ? top + h / 2 : top + (1 - (v - lo) / (hi - lo)) * h);
  const starts = [0, ...breaks];
  const runs = starts.map((from, k) =>
    values.slice(from, starts[k + 1] ?? values.length).map((v, j) => [centerX(g, from + j), y(v)] as const),
  );
  return (
    <>
      <svg className="viz-runs" aria-hidden="true" data-testid="array-runs" data-breaks={breaks.join(',')}>
        {runs.map((pts, k) => (
          <g key={k} data-run={k}>
            {pts.length > 1 ? <polyline points={pts.map(([px, py]) => `${px},${py}`).join(' ')} /> : null}
            {pts.map(([px, py], j) => (
              <circle key={j} cx={px} cy={py} r={2.5} />
            ))}
          </g>
        ))}
        {breaks.map((b) => {
          const x = cellX(g, b) - g.G / 2;
          return <line key={`b-${b}`} className="viz-runs-cut" x1={x} x2={x} y1={top - 2} y2={g.cellTop + g.C} />;
        })}
      </svg>
      {breaks.map((b) => (
        <span key={`l-${b}`} className="viz-runs-l" style={{ left: cellX(g, b) - g.G / 2, top: 0 }}>
          rotation
        </span>
      ))}
    </>
  );
}

const ARC_COLOUR: Record<ArrayArc['state'], string> = {
  found: 'var(--ds-success)',
  rejected: 'var(--ds-danger)',
  compare: 'var(--ds-accent)',
};

function Cell({
  cell,
  index,
  g,
  panelId,
  fold,
  enterIndex,
}: {
  cell: ArrayCell;
  index: number;
  g: Geometry;
  panelId?: string;
  fold: { fold: ArrayFold; edge: 'start' | 'end' } | null;
  enterIndex: number | null;
}) {
  const motion = useVizMotion();
  const entering = useMountValue(enterIndex !== null && motion.effects);
  const style: CSSProperties = {
    left: cellX(g, index),
    top: g.cellTop,
    width: g.C,
    height: g.C,
    ...(fold
      ? {
          transform: foldTransform(g, index, fold.fold, fold.edge),
          transformOrigin: fold.edge === 'start' ? 'left center' : 'right center',
          opacity: 0.7,
        }
      : null),
    ...(entering && enterIndex !== null ? staggerStyle(enterIndex, motion) : null),
  };
  return (
    <div
      className={`viz-cell${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
      data-state={cell.state}
      data-folded={fold ? fold.edge : undefined}
      style={style}
      {...elementProps(panelId, index)}
    >
      <CellValue value={cell.value} struck={cell.state === 'rejected'} />
      <span className="viz-ix" {...(cell.name ? {} : { [ANCHOR_ATTR]: '' })}>
        {index}
      </span>
      {cell.name ? (
        <span className="viz-cap" {...{ [ANCHOR_ATTR]: '' }}>
          {cell.name}
        </span>
      ) : null}
      <StateCue state={cell.state} />
    </div>
  );
}

function ArcPath({ d, state }: { d: string; state: ArrayArc['state'] }) {
  const motion = useVizMotion();
  const animate = useMountValue(motion.transitions);
  const dashed = state === 'rejected';
  const cls = animate ? (dashed ? 'viz-m-connect-fade' : MOTION_CLASS.connect) : undefined;
  return (
    <path
      d={d}
      pathLength={1}
      className={cls}
      data-state={state}
      style={{ stroke: ARC_COLOUR[state], strokeDasharray: dashed ? '0.04 0.03' : '1 1' }}
    />
  );
}

function Range({ range, g }: { range: ArrayRange; g: Geometry }) {
  const lo = Math.min(range.from, range.to);
  const hi = Math.max(range.from, range.to);
  const left = cellX(g, lo) - 4;
  const label = rangeLabel(range);
  return (
    <div
      className="viz-range"
      data-state={range.state}
      data-from={lo}
      data-to={hi}
      style={{ left, top: g.cellTop - 6, width: cellX(g, hi) + g.C + 4 - left, height: g.C + 12 }}
    >
      {label ? (
        <span className="viz-range-l" data-place="lane">
          {label}
        </span>
      ) : null}
    </div>
  );
}

/** Width available to the array (its scroll box), re-measured on resize (EC-5). 0 when unknown (jsdom). */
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

export function ArrayView({
  state,
  panelId,
  tall = false,
  enter = false,
  noPointerRow = false,
  runs = false,
  rangeLabels = false,
}: ArrayViewProps) {
  const compact = useCompact();
  const scrollRef = useRef<HTMLDivElement>(null);
  const available = useAvailableWidth(scrollRef);
  const lane = rangeLabels || hasRangeLabels(state);
  // VS-3: cell centres do not depend on the tag rows, so measure them flat, then stack tags that would touch.
  const flat = geometry(state, compact, tall, [0], noPointerRow, lane, available);
  const levels = pointerLevels(state.pointers, (index) => centerX(flat, index));
  const g = geometry(state, compact, tall, levels, noPointerRow, lane, available);
  const n = state.cells.length;
  const activeIndex = state.cells.findIndex(
    (c) => c.state === 'active' || c.state === 'compare' || c.state === 'found',
  );
  const primary = state.pointers.find((p) => p.primary) ?? state.pointers[0];
  const focusIndex = primary && primary.index >= 0 && primary.index < n ? primary.index : activeIndex;

  // VS-55: below 640px the array may scroll inside its panel; keep the active element in view.
  const focusX = focusIndex >= 0 ? cellX(g, focusIndex) : -1;
  const cellSize = g.C;
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || focusX < 0 || box.scrollWidth <= box.clientWidth) return;
    if (focusX < box.scrollLeft || focusX + cellSize > box.scrollLeft + box.clientWidth) {
      box.scrollLeft = Math.max(0, focusX - (box.clientWidth - cellSize) / 2);
    }
  }, [focusX, cellSize]);

  if (n === 0) {
    return (
      <div className="viz-empty" style={{ width: g.C * 3 }} data-empty="true">
        empty
      </div>
    );
  }

  const slots = state.pointers
    .map((p) => ({ p, label: boundLabel(p.index, n) }))
    .filter((s): s is { p: ArrayPointer; label: string } => s.label !== null);
  const uniqueSlots = [...new Map(slots.map((s) => [s.p.index, s])).values()];
  const inset = tall && state.pointers.length > 0;
  const values = state.cells.map((c) => c.value);
  const showRuns = runs && state.arcs.length === 0 && values.every((v): v is number => typeof v === 'number');

  return (
    <div className="viz-scroll" ref={scrollRef}>
      <div
        className={`viz-arr${compact ? ' viz-compact' : ''}${!compact && g.C < 40 ? ' viz-arr-small' : ''}`}
        style={{ width: g.width, height: g.height }}
        data-panel-kind="array"
      >
        {showRuns ? <Runs values={values as number[]} g={g} /> : null}
        {state.ranges.map((r, k) => (
          <Range key={`${r.state}-${k}`} range={r} g={g} />
        ))}
        <svg className="viz-arcs" aria-hidden="true">
          {state.arcs.map((a) => (
            <ArcPath key={`${a.from}-${a.to}-${a.state}-${a.label}`} d={arcPath(g, a, inset)} state={a.state} />
          ))}
        </svg>
        {state.cells.map((cell, k) => (
          <Cell
            key={enter ? `${k}-enter` : k}
            cell={cell}
            index={k}
            g={g}
            panelId={panelId}
            fold={foldOf(state.folds, k, n)}
            enterIndex={enter ? k : null}
          />
        ))}
        {uniqueSlots.map(({ p, label }) => (
          <div
            key={`slot-${p.index}`}
            className="viz-slot"
            data-bound={p.index === -1 ? 'before' : 'after'}
            style={{ left: cellX(g, p.index), top: g.cellTop, width: g.C, height: g.C }}
          >
            <span className="viz-ix">{label}</span>
          </div>
        ))}
        {state.pointers.map((p, k) => (
          <div
            key={p.name}
            className="viz-ptr"
            data-primary={p.primary ? 'true' : undefined}
            data-index={p.index}
            data-level={levels[k]}
            style={{
              top: g.ptrTop - (levels[k] ?? 0) * POINTER_STEP,
              transform: `translateX(${centerX(g, p.index)}px) translateX(-50%)`,
            }}
          >
            {p.name}
          </div>
        ))}
        {state.arcs.map((a) => (
          <div
            key={`l-${a.from}-${a.to}-${a.state}-${a.label}`}
            className="viz-arcl"
            data-state={a.state}
            style={{ left: (centerX(g, a.from) + centerX(g, a.to)) / 2, top: g.labelTop + (a.from === a.to ? -6 : 0) }}
          >
            {a.label}
          </div>
        ))}
      </div>
    </div>
  );
}
