/**
 * HeapView (VS-22, §6.1, VS-53, VS-55): a binary heap as a tree with its array form below, linked by index (each
 * node carries its array index; cell `i` sits under index `i`). A sift swap (two items trading places between frames)
 * animates in both forms along curved paths that don't overlap (`swap`, 350 ms). A new item appears as its `fly`
 * lands; an evicted item is drawn above the root, struck, labelled "evicted", and rises out (`exit`). Places for
 * `slots` items are reserved so the tree never reflows. An empty heap shows its outline with "empty".
 */
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { EVICTED_ID, heapCellId, type HeapItem, type HeapViewState } from '../engine/schemas/heap';
import { EASING } from '../engine/timing';
import { CellValue } from './CellValue';
import { APPEAR_ATTR, elementProps } from './overlay/elements';
import { HEAP_TREE as TREE, heapGeometry, type Point } from './heapGeometry';
import { MOTION_CLASS, durationFor, useCompact, useMountValue, useVizMotion } from './motion';
import { StateCue } from './StateCue';
import './viz.css';
import './HeapView.css';

export type HeapViewProps = {
  state: HeapViewState;
  panelId?: string;
};

function canAnimate(el: Element | null): el is Element & { animate: Element['animate'] } {
  return !!el && typeof (el as { animate?: unknown }).animate === 'function';
}

/** Curved swap path: through the midpoint pushed sideways, so two items trading places pass on opposite sides. */
function swapKeyframes(dx: number, dy: number): Keyframe[] {
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(18, len / 3);
  const ox = (-dy / len) * bend;
  const oy = (dx / len) * bend;
  return [
    { transform: `translate(${dx}px, ${dy}px)` },
    { transform: `translate(${dx / 2 + ox}px, ${dy / 2 + oy}px)`, offset: 0.5 },
    { transform: 'translate(0, 0)' },
  ];
}

function Node({ item, index, at, panelId }: { item: HeapItem; index: number; at: Point; panelId?: string }) {
  const motion = useVizMotion();
  const entering = useMountValue(motion.effects);
  const appear = item.state === 'new' ? { [APPEAR_ATTR]: '' } : {};
  const style: CSSProperties = {
    left: at.x - TREE.node / 2,
    top: at.y - TREE.node / 2,
    width: TREE.node,
    height: TREE.node,
  };
  return (
    <div
      className={`viz-cell viz-heap-node${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
      data-state={item.state}
      data-heap-id={item.id}
      data-index={index}
      style={style}
      {...elementProps(panelId, item.id)}
      {...appear}
    >
      <CellValue value={item.value} struck={item.state === 'rejected'} />
      {item.sub !== undefined ? (
        <span className="viz-heap-sub" data-sub="true">
          {item.sub}
        </span>
      ) : null}
      <span className="viz-heap-ix" aria-hidden="true">
        {index}
      </span>
      <StateCue state={item.state} />
    </div>
  );
}

function Cell({
  item,
  index,
  at,
  size,
  panelId,
}: {
  item: HeapItem;
  index: number;
  at: Point;
  size: number;
  panelId?: string;
}) {
  const style: CSSProperties = { left: at.x, top: at.y, width: size, height: size };
  return (
    <div
      className="viz-cell viz-heap-cell"
      data-state={item.state}
      data-heap-id={item.id}
      data-index={index}
      style={style}
      {...elementProps(panelId, heapCellId(index))}
    >
      <CellValue value={item.value} struck={item.state === 'rejected'} />
      {item.sub !== undefined ? <small className="viz-heap-csub">{item.sub}</small> : null}
      <span className="viz-ix">{index}</span>
      {item.name ? <span className="viz-cap viz-heap-name">{item.name}</span> : null}
      <StateCue state={item.state} />
    </div>
  );
}

export function HeapView({ state, panelId }: HeapViewProps) {
  const compact = useCompact();
  const motion = useVizMotion();
  const boxRef = useRef<HTMLDivElement>(null);
  const prev = useRef(new Map<string, number>());
  const slots = Math.max(state.slots ?? 0, state.items.length, 1);
  const g = heapGeometry(slots, compact);
  const items = state.items;
  const size = items.length;

  // `swap` / `move`: an item whose index changed slides from its old place along a curve, in the tree and the array.
  const order = items.map((i) => i.id).join('|');
  const play = motion.transitions;
  const ms = durationFor('swap', motion);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const before = prev.current;
    const now = new Map(items.map((item, i) => [item.id, i] as const));
    prev.current = now;
    if (!box || !play || ms === 0) return;
    for (const [id, i] of now) {
      const was = before.get(id);
      if (was === undefined || was === i) continue;
      for (const el of box.querySelectorAll<HTMLElement>('[data-heap-id]')) {
        if (el.dataset.heapId !== id || !canAnimate(el)) continue;
        const tree = el.classList.contains('viz-heap-node');
        const a = tree ? g.node(was) : g.cell(was);
        const b = tree ? g.node(i) : g.cell(i);
        el.animate(swapKeyframes(a.x - b.x, a.y - b.y), { duration: ms, easing: EASING });
      }
    }
    // Positions depend only on the order and the geometry; `items` itself is a new array every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, play, ms, slots, compact]);

  const root = g.node(0);
  const caption = `size ${size}${state.limit !== undefined ? ` · keeps at most ${state.limit}` : ''}`;
  const ev = state.evicted;

  return (
    <div className="viz-heap-box" data-panel-kind="heap">
      <div
        className={`viz-heap${compact ? ' viz-compact' : ''}`}
        ref={boxRef}
        style={{ width: g.width, height: g.height + (items.some((i) => i.name) ? 18 : 0) }}
        data-size={size}
      >
        <svg className="viz-heap-svg" aria-hidden="true">
          {items.map((item, i) => {
            if (i === 0) return null;
            const a = g.node(Math.floor((i - 1) / 2));
            const b = g.node(i);
            const r = TREE.node / 2;
            const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            const ux = (b.x - a.x) / len;
            const uy = (b.y - a.y) / len;
            return (
              <line
                key={`e-${i}`}
                x1={a.x + ux * r}
                y1={a.y + uy * r}
                x2={b.x - ux * r}
                y2={b.y - uy * r}
                data-hot={item.state === 'compare' || item.state === 'active' ? 'true' : undefined}
              />
            );
          })}
        </svg>
        {size === 0 ? (
          <div
            className="viz-empty viz-heap-empty"
            data-empty="true"
            style={{ left: root.x - 40, top: root.y - TREE.node / 2, width: 80, height: TREE.node }}
          >
            empty
          </div>
        ) : null}
        {items.map((item, i) => (
          <Node key={item.id} item={item} index={i} at={g.node(i)} panelId={panelId} />
        ))}
        {Array.from({ length: g.n }, (_, i) =>
          i < size ? null : (
            <div
              key={`slot-${i}`}
              className="viz-slot viz-heap-slot"
              style={{ left: g.cell(i).x, top: g.cell(i).y, width: g.C, height: g.C }}
            >
              <span className="viz-ix">{i}</span>
            </div>
          ),
        )}
        {items.map((item, i) => (
          <Cell key={`c-${item.id}`} item={item} index={i} at={g.cell(i)} size={g.C} panelId={panelId} />
        ))}
        {ev ? (
          <div
            key={`ev-${ev.id}`}
            className={`viz-heap-evicted${motion.effects ? ' viz-heap-exit' : ''}`}
            style={{ left: root.x - TREE.node / 2, top: 0 }}
            data-evicted="true"
          >
            <div
              className="viz-cell viz-heap-node"
              data-state="rejected"
              style={{ position: 'relative', width: TREE.node, height: TREE.node }}
              {...elementProps(panelId, EVICTED_ID)}
            >
              <CellValue value={ev.value} struck />
              {ev.sub !== undefined ? <span className="viz-heap-sub">{ev.sub}</span> : null}
            </div>
            <span className="viz-heap-tag">evicted</span>
          </div>
        ) : null}
      </div>
      <div className="viz-muted viz-heap-caption" data-caption="true">
        {caption}
      </div>
    </div>
  );
}
