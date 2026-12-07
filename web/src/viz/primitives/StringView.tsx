/**
 * StringView (VS-26, §6.1, VS-3, EN-11, VS-53, VS-55): characters as cells with index labels (and optional scenario
 * names), pointer tags that stack, range / window bands, arcs between characters that nest by depth (a self-loop
 * for `from === to`), and cells that collapse out (`exit`) while the rest of the string closes the gap (`move`).
 *
 * Cells are keyed by their stable id, so a removed pair fades and falls into its neighbour while the following
 * cells slide left (transform transitions, 250 ms × speed). Jumps and reduced motion render the end state at once.
 * Long strings shrink their cells to fit the panel on desktop (VS-55); below 640px they scroll and keep the active
 * cell in view.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import {
  stringCellId,
  type StringArc,
  type StringCell,
  type StringRange,
  type StringViewState,
} from '../engine/schemas/string';
import { CellValue } from './CellValue';
import { ANCHOR_ATTR, elementProps } from './overlay/elements';
import { MOTION_CLASS, staggerStyle, useCompact, useMountValue, useVizMotion } from './motion';
import { hasRangeLabels, rangeLabel } from './rangeLane';
import { StateCue } from './StateCue';
import {
  POINTER_STEP,
  arcDepths,
  arcLabelTop,
  pointerLevels,
  slotCenter,
  slotX,
  stringArcPath,
  stringGeometry,
  type StringGeometry,
} from './stringGeometry';
import './viz.css';
import './StringView.css';

export type StringViewProps = {
  state: StringViewState;
  /** Panel id, used to address cells from effects (`ElementRef.panel`). */
  panelId?: string;
  /** Stagger every character in on this frame (explainer Input). */
  enter?: boolean;
  /** Without pointers, leave out the pointer-tag row above the cells. */
  noPointerRow?: boolean;
  /**
   * Reserve room for arcs (explainer): `true` reserves the deepest nesting the string can have (half its length),
   * a number reserves that depth. Keeps the cells still while arcs appear frame by frame.
   */
  arcRoom?: boolean | number;
  /** Show the index under each character (default true). */
  showIndex?: boolean;
  /** Reserve the range-label lane for the whole sequence (set when any frame has a labelled band, rangeLane.ts). */
  rangeLabels?: boolean;
};

const ARC_COLOUR: Record<StringArc['state'], string> = {
  found: 'var(--ds-success)',
  rejected: 'var(--ds-danger)',
  compare: 'var(--ds-accent)',
};

/** EN-11: −1 and `length` render as "before start" / "past end". */
function boundLabel(index: number, length: number): string | null {
  if (index === -1) return 'before start';
  if (index === length) return 'past end';
  return null;
}

function Cell({
  cell,
  index,
  g,
  panelId,
  enterIndex,
  showIndex,
}: {
  cell: StringCell;
  index: number;
  g: StringGeometry;
  panelId?: string;
  enterIndex: number | null;
  showIndex: boolean;
}) {
  const motion = useVizMotion();
  const entering = useMountValue(enterIndex !== null && motion.effects);
  const x = slotX(g, index);
  const slotStyle: CSSProperties = {
    top: g.cellTop,
    width: g.C,
    height: g.C,
    transform: cell.exit ? `translateX(${x}px) translateY(8px) scale(0.5)` : `translateX(${x}px)`,
  };
  const cellStyle: CSSProperties = {
    left: 0,
    top: 0,
    width: g.C,
    height: g.C,
    ...(entering && enterIndex !== null ? staggerStyle(enterIndex, motion) : null),
  };
  const id = stringCellId(cell, index);
  return (
    <div className="viz-str-slot" data-exit={cell.exit ? 'true' : undefined} style={slotStyle}>
      <div
        className={`viz-cell${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
        data-state={cell.state}
        data-exit={cell.exit ? 'true' : undefined}
        style={cellStyle}
        {...elementProps(panelId, id)}
      >
        <CellValue value={cell.value} struck={cell.state === 'rejected'} />
        {showIndex && !cell.exit ? (
          <span className="viz-ix" {...(cell.name ? {} : { [ANCHOR_ATTR]: '' })}>
            {g.pos[index]}
          </span>
        ) : null}
        {cell.name && !cell.exit ? (
          <span className="viz-cap" {...{ [ANCHOR_ATTR]: '' }}>
            {cell.name}
          </span>
        ) : null}
        <StateCue state={cell.state} />
      </div>
    </div>
  );
}

function ArcPath({ d, state }: { d: string; state: StringArc['state'] }) {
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

function Range({ range, g }: { range: StringRange; g: StringGeometry }) {
  const lo = Math.min(range.from, range.to);
  const hi = Math.max(range.from, range.to);
  const left = slotX(g, lo) - 4;
  const label = rangeLabel(range);
  return (
    <div
      className="viz-range viz-str-range"
      data-state={range.state}
      data-from={lo}
      data-to={hi}
      style={{ left, top: g.cellTop - 6, width: slotX(g, hi) + g.C + 4 - left, height: g.C + 12 }}
    >
      {label ? (
        <span className="viz-range-l" data-place="lane">
          {label}
        </span>
      ) : null}
    </div>
  );
}

/** Width available to the string (its scroll box), re-measured on resize (EC-5). 0 when unknown (jsdom). */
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

export function StringView({
  state,
  panelId,
  enter = false,
  noPointerRow = false,
  arcRoom = false,
  showIndex = true,
  rangeLabels = false,
}: StringViewProps) {
  const compact = useCompact();
  const scrollRef = useRef<HTMLDivElement>(null);
  const available = useAvailableWidth(scrollRef);
  const n = state.cells.length;
  const visibleCount = state.cells.filter((c) => !c.exit).length;
  const room = arcRoom === true ? Math.max(1, Math.floor(visibleCount / 2)) : typeof arcRoom === 'number' ? arcRoom : 0;
  const geoOptions = {
    compact,
    available,
    noPointerRow,
    arcRoom: room,
    showIndex,
    rangeLane: rangeLabels || hasRangeLabels(state),
  };
  // VS-3: slot centres do not depend on the tag rows, so measure them flat, then stack tags that would touch.
  const flat = stringGeometry(state, [0], geoOptions);
  const levels = pointerLevels(state.pointers, (index) => slotCenter(flat, index));
  const g = stringGeometry(state, levels, geoOptions);
  const depths = arcDepths(state.arcs);

  const activeIndex = state.cells.findIndex(
    (c) => !c.exit && (c.state === 'active' || c.state === 'compare' || c.state === 'found'),
  );
  const primary = state.pointers.find((p) => p.primary) ?? state.pointers[0];
  const focusIndex = primary && primary.index >= 0 && primary.index < n ? primary.index : activeIndex;
  const focusX = focusIndex >= 0 ? slotX(g, focusIndex) : -1;
  const cellSize = g.C;
  // VS-55: below 640px the string may scroll inside its panel; keep the active character in view.
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || focusX < 0 || box.scrollWidth <= box.clientWidth) return;
    if (focusX < box.scrollLeft || focusX + cellSize > box.scrollLeft + box.clientWidth) {
      box.scrollLeft = Math.max(0, focusX - (box.clientWidth - cellSize) / 2);
    }
  }, [focusX, cellSize]);

  if (n === 0) {
    return (
      <div className="viz-scroll" ref={scrollRef}>
        <div className="viz-empty viz-str-empty" data-empty="true" data-panel-kind="string">
          empty
        </div>
      </div>
    );
  }

  const slots = state.pointers
    .map((p) => ({ p, label: boundLabel(p.index, n) }))
    .filter((s): s is { p: (typeof state.pointers)[number]; label: string } => s.label !== null);
  const uniqueSlots = [...new Map(slots.map((s) => [s.p.index, s])).values()];
  const small = g.C < 40;

  return (
    <div className="viz-scroll" ref={scrollRef}>
      <div
        className={`viz-str${compact ? ' viz-compact' : ''}${small ? ' viz-str-small' : ''}`}
        style={{ width: g.width, height: g.height }}
        data-panel-kind="string"
      >
        {state.ranges.map((r, k) => (
          <Range key={`${r.state}-${k}`} range={r} g={g} />
        ))}
        <svg className="viz-arcs" aria-hidden="true">
          {state.arcs.map((a, k) => (
            <ArcPath key={`${a.from}-${a.to}`} d={stringArcPath(g, a, depths[k] ?? 1)} state={a.state} />
          ))}
        </svg>
        {state.cells.map((cell, k) => (
          <Cell
            key={enter ? `${stringCellId(cell, k)}-enter` : stringCellId(cell, k)}
            cell={cell}
            index={k}
            g={g}
            panelId={panelId}
            enterIndex={enter ? (g.pos[k] ?? k) : null}
            showIndex={showIndex}
          />
        ))}
        {uniqueSlots.map(({ p, label }) => (
          <div
            key={`slot-${p.index}`}
            className="viz-slot"
            data-bound={p.index === -1 ? 'before' : 'after'}
            style={{ left: slotX(g, p.index), top: g.cellTop, width: g.C, height: g.C }}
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
              transform: `translateX(${slotCenter(g, p.index)}px) translateX(-50%)`,
            }}
          >
            {p.name}
          </div>
        ))}
        {state.arcs.map((a, k) =>
          a.label ? (
            <div
              key={`l-${a.from}-${a.to}`}
              className="viz-arcl"
              data-state={a.state}
              style={{
                left: (slotCenter(g, a.from) + slotCenter(g, a.to)) / 2,
                top: arcLabelTop(g, a, depths[k] ?? 1),
              }}
            >
              {a.label}
            </div>
          ) : null,
        )}
      </div>
    </div>
  );
}
