/**
 * ArrayView (VS-10, §6.1, VS-3, EN-11): cells with value, index and optional scenario name; pointer tags that stack;
 * range bands with bracket ends; labelled arcs (incl. a self-loop); folded (discarded) regions.
 * Geometry reproduces the prototype's `.arrbox` (52px cells / 10px gaps; 38px / 6px below 640px).
 */
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { ArrayArc, ArrayCell, ArrayFold, ArrayPointer, ArrayRange, ArrayViewState } from '../engine/schemas/array';
import { POINTER_STEP, arcPath, boundLabel, cellX, centerX, foldOf, foldTransform, geometry, pointerLevels, type Geometry } from './arrayGeometry';
import { CellValue } from './CellValue';
import { ANCHOR_ATTR, elementProps } from './overlay/elements';
import { MOTION_CLASS, staggerStyle, useCompact, useMountValue, useVizMotion } from './motion';
import { StateCue } from './StateCue';
import './viz.css';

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
};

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
    ...(fold ? { transform: foldTransform(g, index, fold.fold, fold.edge), transformOrigin: fold.edge === 'start' ? 'left center' : 'right center', opacity: 0.7 } : null),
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
  const label = range.label ?? (range.state === 'ghost' ? 'best' : undefined);
  return (
    <div
      className="viz-range"
      data-state={range.state}
      data-from={lo}
      data-to={hi}
      style={{ left, top: g.cellTop - 6, width: cellX(g, hi) + g.C + 4 - left, height: g.C + 12 }}
    >
      {label ? <span className="viz-range-l">{label}</span> : null}
    </div>
  );
}

export function ArrayView({ state, panelId, tall = false, enter = false, noPointerRow = false }: ArrayViewProps) {
  const compact = useCompact();
  const levels = pointerLevels(state.pointers);
  const g = geometry(state, compact, tall, levels, noPointerRow);
  const n = state.cells.length;
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeIndex = state.cells.findIndex((c) => c.state === 'active' || c.state === 'compare' || c.state === 'found');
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

  return (
    <div className="viz-scroll" ref={scrollRef}>
      <div className={`viz-arr${compact ? ' viz-compact' : ''}`} style={{ width: g.width, height: g.height }} data-panel-kind="array">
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
            style={{ top: g.ptrTop - (levels[k] ?? 0) * POINTER_STEP, transform: `translateX(${centerX(g, p.index)}px) translateX(-50%)` }}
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
