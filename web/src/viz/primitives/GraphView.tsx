/**
 * GraphView (VS-16, §6.1, VS-3, VS-52, VS-53, VS-55): nodes as 40px circles with scenario names under them, pointer
 * tags above them and a small badge (in-degree, order) at their top-left; directed edges as 1.5px curves with an
 * arrowhead at the target. Layered top to bottom when the edges are acyclic, else circular (see `graphGeometry.ts`);
 * the layout ignores states and `extra` edges, so nodes never jump between frames.
 *
 * Edge states carry non-colour cues: `active` is heavier, `done` fades, `found` is heavier with a solid stroke,
 * `rejected` is dashed (a cycle edge), `ghost` is dotted; an edge label (e.g. "back edge") names it. The `trail`
 * (current path) is a soft band drawn under its edges, each segment drawing source → target (`connect`). A badge
 * that changes slides its new value in (`value`). The drawing scales down to fit its panel, so 8 nodes fit at 375px.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { GraphEdgeState, GraphNodeState, GraphViewState } from '../engine/schemas/graph';
import { CellValue } from './CellValue';
import { MOTION_CLASS, staggerStyle, useCompact, useMountValue, useVizMotion } from './motion';
import { APPEAR_ATTR, elementProps } from './overlay/elements';
import { StateCue } from './StateCue';
import {
  edgeBend,
  edgeLabelSize,
  edgeSamples,
  edgeShape,
  graphGeo,
  GRAPH_TAG_H,
  layoutGraph,
  placeEdgeLabel,
  placeGraph,
  nameSamples,
  routeBend,
  type Point,
  type Rect,
} from './graphGeometry';
import './viz.css';
import './GraphView.css';

export type GraphViewProps = {
  state: GraphViewState;
  panelId?: string;
  /** Play the staggered `enter` of all nodes on this frame, layer by layer (explainer Input). */
  enter?: boolean;
};

const MIN_SCALE = 0.35;
/** Extra room between a pointer tag and the node when nodes carry badges. */
const BADGE_LIFT = 8;

/** Width available to the drawing, for scaling it down to fit (VS-55). `mounted` re-attaches the observer once the
 * box first renders (the empty view has none). */
function useAvailableWidth(ref: RefObject<HTMLDivElement | null>, mounted: boolean): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || null));
    ro.observe(el);
    setWidth(el.clientWidth || null);
    return () => ro.disconnect();
  }, [ref, mounted]);
  return width;
}

function Badge({ text }: { text: string }) {
  const motion = useVizMotion();
  const animate = useMountValue(motion.transitions);
  return (
    <span className="viz-graph-badge" data-badge="true">
      <span className={animate ? MOTION_CLASS.value : undefined}>{text}</span>
    </span>
  );
}

function Node({
  node,
  at,
  size,
  panelId,
  enterIndex,
}: {
  node: GraphNodeState;
  at: Point;
  size: number;
  panelId?: string;
  enterIndex: number | null;
}) {
  const motion = useVizMotion();
  const entering = useMountValue(enterIndex !== null && motion.effects);
  const appear = node.state === 'new' ? { [APPEAR_ATTR]: '' } : {};
  const style: CSSProperties = {
    left: at.cx - size / 2,
    top: at.cy - size / 2,
    width: size,
    height: size,
    ...(entering && enterIndex !== null ? staggerStyle(enterIndex, motion) : null),
  };
  return (
    <div
      className={`viz-cell viz-graph-node${entering ? ` ${MOTION_CLASS.enter}` : ''}`}
      data-state={node.state}
      data-node={node.id}
      style={style}
      {...elementProps(panelId, node.id)}
      {...appear}
    >
      <CellValue value={node.value} struck={node.state === 'rejected'} />
      {node.badge ? <Badge key={node.badge} text={node.badge} /> : null}
      <StateCue state={node.state} />
    </div>
  );
}

function Edge({ edge, d, arrow }: { edge: GraphEdgeState; d: string; arrow: string }) {
  return (
    <g
      data-edge={edge.id}
      data-state={edge.state}
      data-extra={edge.extra ? 'true' : undefined}
      className="viz-graph-edge"
    >
      <path d={d} />
      <polygon points={arrow} />
    </g>
  );
}

/** One segment of the current path: a soft band that draws from source to target when it appears. */
function TrailSegment({ d }: { d: string }) {
  const motion = useVizMotion();
  const animate = useMountValue(motion.effects);
  return <path d={d} pathLength={1} className={animate ? MOTION_CLASS.connect : undefined} />;
}

export function GraphView({ state, panelId, enter = false }: GraphViewProps) {
  const compact = useCompact();
  const boxRef = useRef<HTMLDivElement>(null);
  const available = useAvailableWidth(boxRef, state.nodes.length > 0);

  if (state.nodes.length === 0) {
    return (
      <div className="viz-graph-box" data-panel-kind="graph" data-size={0}>
        <div className="viz-empty viz-graph-empty" data-empty="true">
          empty
        </div>
      </div>
    );
  }

  const layout = layoutGraph(state);
  const named = state.nodes.some((n) => n.name);
  const tagRows = Math.max(1, ...countBy(state.pointers.map((p) => p.node)));
  // A tag sits above the badge (top-left of the node), never on it; always reserved so frames never shift.
  const lift = BADGE_LIFT;
  const g = graphGeo({ compact, named, mode: layout.mode, tagRows, lift });
  const placed = placeGraph(layout, g);
  const r = g.node / 2;
  const pairs = new Set(state.edges.map((e) => `${e.from}>${e.to}`));
  const othersOf = (at: Map<string, Point>, e: { from: string; to: string }) =>
    [...at].filter(([id]) => id !== e.from && id !== e.to).map(([, p]) => p);
  const nameOf = new Map(state.nodes.map((n) => [n.id, n.name]));
  // A hypothetical (`extra`) edge can't grow the drawing, so it is kept clear of each name's whole width.
  const namesOf = (at: Map<string, Point>, e: { from: string; to: string; extra?: boolean }) =>
    named
      ? [...at]
          .filter(([id]) => id !== e.from && id !== e.to)
          .flatMap(([id, p]) => {
            const name = nameOf.get(id);
            return e.extra && name ? nameSamples(p, r, name) : [{ cx: p.cx, cy: p.cy + r + 12 }];
          })
      : [];
  // A hypothetical edge stays inside the drawing the real edges make, so its frame moves no node.
  const inside = (e: { label?: string }) => (shape: { mid: Point }) => {
    const half = e.label ? 4 + e.label.length * 3.3 : 6;
    return shape.mid.cx - half >= 0 && shape.mid.cx + half <= placed.width && shape.mid.cy - 10 >= 0;
  };
  const shapesAt = (at: Map<string, Point>) =>
    new Map(
      state.edges.flatMap((e) => {
        const a = at.get(e.from);
        const b = at.get(e.to);
        if (!a || !b) return [];
        const reciprocal = pairs.has(`${e.to}>${e.from}`);
        const base = edgeBend(layout, e, reciprocal);
        // A pair of opposite edges keeps its fixed split; any other edge is routed around the nodes it would pass.
        const bend =
          reciprocal || e.from === e.to
            ? base
            : routeBend(a, b, r, base, othersOf(at, e), namesOf(at, e), e.extra ? inside(e) : undefined);
        return [[e.id, edgeShape(a, b, r, bend)] as const];
      }),
    );
  // Bent edges, self-loops and edge labels can reach past the nodes: grow the drawing so nothing sticks out (VS-55).
  const first = shapesAt(placed.at);
  // An edge label never sits on a node, its badge, a name or a pointer tag ("back edge" beside "course").
  const obstacles: Rect[] = [];
  for (const n of state.nodes) {
    const c = placed.at.get(n.id);
    if (!c) continue;
    obstacles.push({ x0: c.cx - r - 2, x1: c.cx + r + 2, y0: c.cy - r - lift, y1: c.cy + r });
    if (n.name) {
      const half = 4 + n.name.length * 3.4;
      obstacles.push({ x0: c.cx - half, x1: c.cx + half, y0: c.cy + r + 4, y1: c.cy + r + 20 });
    }
  }
  const tagRow = new Map<string, number>();
  for (const p of state.pointers) {
    const c = placed.at.get(p.node);
    if (!c) continue;
    const row = tagRow.get(p.node) ?? 0;
    tagRow.set(p.node, row + 1);
    const top = c.cy - r - lift - GRAPH_TAG_H - row * GRAPH_TAG_H;
    const half = 8 + p.name.length * 3.8;
    obstacles.push({ x0: c.cx - half, x1: c.cx + half, y0: top, y1: top + GRAPH_TAG_H });
  }
  const labelAt = new Map(
    state.edges.flatMap((e) => {
      const shape = first.get(e.id);
      if (!e.label || !shape) return [];
      const strokes = state.edges.flatMap((o) => {
        const os = o.id === e.id ? undefined : first.get(o.id);
        return os ? edgeSamples(os) : [];
      });
      return [[e.id, placeEdgeLabel(shape, edgeLabelSize(e.label), [...obstacles, ...strokes], placed.width)] as const];
    }),
  );
  const reach = state.edges.flatMap((e) => {
    const m = labelAt.get(e.id) ?? first.get(e.id)?.mid;
    const half = e.label ? 4 + e.label.length * 3.3 : 6;
    return m ? [{ x0: m.cx - half, x1: m.cx + half, y0: m.cy - 10 }] : [];
  });
  const shiftX = Math.max(0, ...reach.map((p) => -p.x0));
  const shiftY = Math.max(0, ...reach.map((p) => -p.y0));
  const at = new Map([...placed.at].map(([id, p]) => [id, { cx: p.cx + shiftX, cy: p.cy + shiftY }]));
  const width = Math.max(placed.width + shiftX, ...reach.map((p) => p.x1 + shiftX));
  const height = placed.height + shiftY;
  const shapes = shiftX || shiftY ? shapesAt(at) : first;
  const scale = available ? Math.min(1, Math.max(MIN_SCALE, available / width)) : 1;
  const edgeOf = new Map(state.edges.map((e) => [`${e.from}>${e.to}`, e]));
  const trail = (state.trail ?? []).slice(1).flatMap((id, k) => {
    const from = (state.trail ?? [])[k] as string;
    const e = edgeOf.get(`${from}>${id}`);
    const shape = e ? shapes.get(e.id) : undefined;
    return shape ? [{ key: `${from}>${id}`, d: shape.d }] : [];
  });
  // Layer by layer (then left to right) for the staggered `enter`.
  const order = new Map(
    [...layout.pos.entries()].sort((a, b) => a[1].y - b[1].y || a[1].x - b[1].x).map(([id], k) => [id, k]),
  );
  // Draw the quiet edges first so highlighted ones sit on top.
  const rank: Record<string, number> = { done: 0, ghost: 1, default: 2, compare: 3, found: 4, active: 5, rejected: 6 };
  const edges = [...state.edges].sort((a, b) => (rank[a.state] ?? 0) - (rank[b.state] ?? 0));
  const stacked = new Map<string, number>();

  return (
    <div className="viz-graph-box" ref={boxRef}>
      <div className="viz-graph-fit" style={{ width: width * scale, height: height * scale }}>
        <div
          className={`viz-graph${compact ? ' viz-compact' : ''}`}
          data-panel-kind="graph"
          data-layout={layout.mode}
          data-size={state.nodes.length}
          data-scale={scale.toFixed(2)}
          style={{ width, height, transform: scale === 1 ? undefined : `scale(${scale})` }}
        >
          <svg className="viz-graph-svg" aria-hidden="true">
            <g className="viz-graph-trail">
              {trail.map((t) => (
                <TrailSegment key={t.key} d={t.d} />
              ))}
            </g>
            {edges.map((e) => {
              const shape = shapes.get(e.id);
              return shape ? <Edge key={e.id} edge={e} d={shape.d} arrow={shape.arrow} /> : null;
            })}
          </svg>
          {state.edges.map((e) => {
            const shape = shapes.get(e.id);
            const l = labelAt.get(e.id);
            return e.label && shape && l ? (
              <span
                key={`l-${e.id}`}
                className="viz-graph-edge-l"
                data-state={e.state}
                style={{ left: l.cx + shiftX, top: l.cy + shiftY }}
              >
                {e.label}
              </span>
            ) : null;
          })}
          {state.nodes.map((n) => {
            const c = at.get(n.id);
            if (!c) return null;
            return (
              <Node
                key={enter ? `${n.id}-enter` : n.id}
                node={n}
                at={c}
                size={g.node}
                panelId={panelId}
                enterIndex={enter ? (order.get(n.id) ?? 0) : null}
              />
            );
          })}
          {named
            ? state.nodes.map((n) => {
                const c = at.get(n.id);
                return n.name && c ? (
                  <span key={`name-${n.id}`} className="viz-graph-name" style={{ left: c.cx, top: c.cy + r + 4 }}>
                    {n.name}
                  </span>
                ) : null;
              })
            : null}
          {state.pointers.map((p) => {
            const c = at.get(p.node);
            if (!c) return null;
            const row = stacked.get(p.node) ?? 0;
            stacked.set(p.node, row + 1);
            return (
              <div
                key={p.name}
                className="viz-ptr viz-graph-ptr"
                data-primary={p.primary ? 'true' : undefined}
                data-node={p.node}
                data-level={row}
                style={{
                  top: c.cy - r - lift - GRAPH_TAG_H - row * GRAPH_TAG_H,
                  transform: `translateX(${c.cx}px) translateX(-50%)`,
                }}
              >
                {p.name}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function countBy(keys: readonly string[]): number[] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m.values()];
}
