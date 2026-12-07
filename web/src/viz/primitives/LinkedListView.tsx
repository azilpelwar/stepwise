/**
 * LinkedListView (VS-14, §6.1, VS-3, VS-53, EN-11): node boxes in a fixed row, `next` arrows, a `null` terminal,
 * pointer tags that stack, range bands ("reversed") and dashed ghost arrows previewing a future shape.
 *
 * Arrows pointing right curve above the nodes; arrows pointing left (reversed) curve below them, so a flip visibly
 * moves the arrow to the other side. Each arrow is keyed by its source and target: re-targeting an arrow mounts a
 * new curve that draws from source to target (`connect`, 300 ms) on an animated step.
 */
import { useRef, type CSSProperties } from 'react';
import {
  NULL_END_ID,
  NULL_START_ID,
  nullSide,
  type LinkedListViewState,
  type ListNodeState,
  type ListPointer,
  type ListRange,
} from '../engine/schemas/list';
import { POINTER_STEP } from './arrayGeometry';
import {
  arrowPath,
  endX,
  listGeometry,
  listPointerLevels,
  nodeX,
  slotCenter,
  type ListGeometry,
  type Target,
} from './listGeometry';
import { CellValue } from './CellValue';
import { useFlip } from './flip';
import { MOTION_CLASS, staggerStyle, useCompact, useMountValue, useVizMotion } from './motion';
import { elementProps } from './overlay/elements';
import { hasRangeLabels, rangeLabel } from './rangeLane';
import { StateCue } from './StateCue';
import './viz.css';
import './LinkedListView.css';
import { FitToWidth } from './FitToWidth';

export type LinkedListViewProps = {
  state: LinkedListViewState;
  panelId?: string;
  /** Play the staggered `enter` of all nodes on this frame (explainer Input). */
  enter?: boolean;
  /** Reserve the range-label lane even on frames without a labelled band (set from the whole frame sequence). */
  rangeLabels?: boolean;
};

function targetOf(state: LinkedListViewState, index: number, next: string | null, ids: Map<string, number>): Target {
  if (next === null) {
    const side = nullSide(state, index);
    return side === 'start' ? { kind: 'start' } : side === 'end' ? { kind: 'end' } : { kind: 'below' };
  }
  return { kind: 'node', index: ids.get(next) ?? index };
}

function targetKey(t: Target, nodes: readonly ListNodeState[]): string {
  return t.kind === 'node' ? (nodes[t.index]?.id ?? '?') : t.kind;
}

function Arrow({ d, tone, ghost }: { d: string; tone: 'default' | 'accent'; ghost?: boolean }) {
  const motion = useVizMotion();
  const animate = useMountValue(motion.transitions);
  const cls = animate ? (ghost ? 'viz-m-connect-fade' : MOTION_CLASS.connect) : undefined;
  return (
    <path
      d={d}
      pathLength={1}
      className={cls}
      data-tone={tone}
      data-ghost={ghost ? 'true' : undefined}
      style={ghost ? { strokeDasharray: '0.03 0.025' } : { strokeDasharray: '1 1' }}
    />
  );
}

function Node({
  node,
  index,
  g,
  panelId,
  enterIndex,
}: {
  node: ListNodeState;
  index: number;
  g: ListGeometry;
  panelId?: string;
  enterIndex: number | null;
}) {
  const motion = useVizMotion();
  const entering = useMountValue(enterIndex !== null && motion.effects);
  const style: CSSProperties = {
    left: nodeX(g, index),
    top: g.nodeTop,
    width: g.C,
    height: g.C,
    ...(entering && enterIndex !== null ? staggerStyle(enterIndex, motion) : null),
  };
  return (
    <div
      className={`viz-cell viz-ll-node${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
      data-state={node.state}
      style={style}
      {...elementProps(panelId, node.id)}
    >
      <CellValue value={node.value} struck={node.state === 'rejected'} />
      <StateCue state={node.state} />
    </div>
  );
}

function Band({ range, g }: { range: ListRange; g: ListGeometry }) {
  const lo = Math.min(range.from, range.to);
  const hi = Math.max(range.from, range.to);
  const left = nodeX(g, lo) - 5;
  const label = rangeLabel(range);
  const box = { x: left, y: g.nodeTop - 7, w: nodeX(g, hi) + g.C + 5 - left, h: g.C + 14 };
  const rangeRef = useRef<HTMLDivElement>(null);
  useFlip(rangeRef, box, { scale: true, counter: '.viz-range-l' });
  return (
    <div
      ref={rangeRef}
      className="viz-range viz-ll-range"
      data-state={range.state}
      data-from={lo}
      data-to={hi}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
    >
      {label ? (
        <span className="viz-range-l" data-place="lane">
          {label}
        </span>
      ) : null}
    </div>
  );
}

/** Smallest zoom: 40px nodes stay ≥ 22px, values ≥ 9px (VS-55 fit instead of scroll). */
const LIST_MIN_ZOOM = 0.55;

export function LinkedListView({ state, panelId, enter = false, rangeLabels = false }: LinkedListViewProps) {
  const compact = useCompact();
  const n = state.nodes.length;
  const lane = rangeLabels || hasRangeLabels(state);
  const flat = listGeometry(state, compact, [0], lane);
  const levels = listPointerLevels(state.pointers, (index) => slotCenter(flat, index, n));
  const g = listGeometry(state, compact, levels, lane);
  const ids = new Map(state.nodes.map((x, i) => [x.id, i]));
  const pointedEnd = state.pointers.some((p) => p.index >= n);

  const arrows = state.nodes.map((node, i) => {
    const t = targetOf(state, i, node.next, ids);
    const tone: 'default' | 'accent' = node.state === 'active' || node.state === 'new' ? 'accent' : 'default';
    return {
      key: `${node.id}>${targetKey(t, state.nodes)}`,
      d: arrowPath(g, n, i, t),
      tone,
      below: t.kind === 'below',
      i,
    };
  });
  const endUsed = arrows.some((a) => a.key.endsWith('>end')) || pointedEnd;
  const previews = (state.preview ?? []).flatMap((p) => {
    const i = ids.get(p.from);
    if (i === undefined) return [];
    const t = targetOf(state, i, p.to, ids);
    return [{ key: `ghost-${p.from}>${targetKey(t, state.nodes)}`, d: arrowPath(g, n, i, t) }];
  });

  return (
    // VS-55 does not let a list scroll sideways: it zooms to fit its column at every width (8 nodes and both null
    // slots need ≈ 0.7 at 375px).
    <FitToWidth floor={LIST_MIN_ZOOM} compactFloor={LIST_MIN_ZOOM} align="center" className="viz-ll-fit">
      <div
        className={`viz-ll${compact ? ' viz-compact' : ''}`}
        style={{ width: g.width, height: g.height }}
        data-panel-kind="list"
      >
        {state.ranges.map((r, k) => (
          <Band key={`${r.state}-${k}`} range={r} g={g} />
        ))}
        {state.nullStart ? (
          <div
            className="viz-ll-null"
            data-slot="start"
            style={{ left: 0, top: g.nodeTop + (g.C - 26) / 2, width: g.NW }}
            {...elementProps(panelId, NULL_START_ID)}
          >
            null
          </div>
        ) : null}
        {n === 0 ? (
          <div
            className="viz-empty viz-ll-empty"
            data-empty="true"
            style={{ left: g.offset, top: g.nodeTop + (g.C - 34) / 2, width: 64 }}
          >
            empty
          </div>
        ) : null}
        <div
          className="viz-ll-null"
          data-slot="end"
          data-used={endUsed ? 'true' : undefined}
          style={{ left: endX(g, n), top: g.nodeTop + (g.C - 26) / 2, width: g.NW }}
          {...elementProps(panelId, NULL_END_ID)}
        >
          null
        </div>
        <svg className="viz-ll-arrows" aria-hidden="true">
          {previews.map((a) => (
            <Arrow key={a.key} d={a.d} tone="default" ghost />
          ))}
          {arrows.map((a) => (
            <Arrow key={a.key} d={a.d} tone={a.tone} />
          ))}
        </svg>
        {arrows
          .filter((a) => a.below)
          .map((a) => (
            <span
              key={`stub-${a.key}`}
              className="viz-ll-stub"
              style={{ left: nodeX(g, a.i) + g.C / 2, top: g.nodeTop + g.C + 15 }}
            >
              null
            </span>
          ))}
        {state.nodes.map((node, i) => (
          <Node
            key={enter ? `${node.id}-enter` : node.id}
            node={node}
            index={i}
            g={g}
            panelId={panelId}
            enterIndex={enter ? i : null}
          />
        ))}
        {g.named
          ? state.nodes.map((node, i) =>
              node.name ? (
                <span
                  key={`name-${node.id}`}
                  className="viz-ll-name"
                  style={{ left: nodeX(g, i) + g.C / 2, top: g.nodeTop + g.C + 33 }}
                >
                  {node.name}
                </span>
              ) : null,
            )
          : null}
        {state.pointers.map((p: ListPointer, k) => (
          <div
            key={p.name}
            className="viz-ptr"
            data-primary={p.primary ? 'true' : undefined}
            data-index={p.index}
            data-level={levels[k]}
            style={{
              top: g.ptrTop - (levels[k] ?? 0) * POINTER_STEP,
              transform: `translateX(${slotCenter(g, p.index, n)}px) translateX(-50%)`,
            }}
          >
            {p.name}
          </div>
        ))}
      </div>
    </FitToWidth>
  );
}
