/**
 * GraphView geometry (VS-16, VS-51, VS-52, VS-55) and the NFR-2 description of a graph panel.
 *
 * The layout depends only on the node ids (in order) and the real (non-`extra`) edges, never on states, so every frame
 * of a trace draws each node in the same place. Acyclic → layered top to bottom (layer = longest path from a source;
 * order inside a layer by the average position of the node's predecessors, ties by input order). Cyclic → circular,
 * clockwise from the top in input order. Authored `positions` win over both.
 */
import type { GraphEdgeState, GraphViewState } from '../engine/schemas/graph';
import type { PanelState } from '../engine/types';
import { formatValue } from './format';

export type GraphLayoutMode = 'layered' | 'circular' | 'authored';

/** Node centres in layout units: x across, y down (layered: y = layer). */
export type GraphLayout = {
  mode: GraphLayoutMode;
  pos: Map<string, { x: number; y: number }>;
  /** Layer of each node (layered mode only). */
  layer: Map<string, number>;
  /** Extent in units (max − min of the centres). */
  width: number;
  height: number;
};

type Shape = Pick<GraphViewState, 'nodes' | 'edges' | 'positions'>;

/** Topological order of the real edges (ties by input order), or null when they have a cycle. */
export function topoOrder(
  ids: readonly string[],
  edges: ReadonlyArray<Pick<GraphEdgeState, 'from' | 'to'>>,
): string[] | null {
  const index = new Map(ids.map((id, k) => [id, k]));
  const indeg = new Map(ids.map((id) => [id, 0]));
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const e of edges) {
    if (!index.has(e.from) || !index.has(e.to)) continue;
    out.get(e.from)?.push(e.to);
    indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
  }
  const ready = ids.filter((id) => indeg.get(id) === 0);
  const order: string[] = [];
  while (ready.length > 0) {
    ready.sort((a, b) => (index.get(a) ?? 0) - (index.get(b) ?? 0));
    const id = ready.shift() as string;
    order.push(id);
    for (const t of out.get(id) ?? []) {
      const d = (indeg.get(t) ?? 0) - 1;
      indeg.set(t, d);
      if (d === 0) ready.push(t);
    }
  }
  return order.length === ids.length ? order : null;
}

export function layoutGraph(s: Shape): GraphLayout {
  const ids = s.nodes.map((n) => n.id);
  const pos = new Map<string, { x: number; y: number }>();
  const layer = new Map<string, number>();
  const extent = (mode: GraphLayoutMode): GraphLayout => {
    const xs = [...pos.values()].map((p) => p.x);
    const ys = [...pos.values()].map((p) => p.y);
    const minX = xs.length ? Math.min(...xs) : 0;
    const minY = ys.length ? Math.min(...ys) : 0;
    for (const p of pos.values()) {
      p.x -= minX;
      p.y -= minY;
    }
    return {
      mode,
      pos,
      layer,
      width: xs.length ? Math.max(...xs) - minX : 0,
      height: ys.length ? Math.max(...ys) - minY : 0,
    };
  };

  if (s.positions) {
    for (const id of ids) {
      const p = s.positions[id];
      if (p) pos.set(id, { x: p.x, y: p.y });
    }
    return extent('authored');
  }

  const real = s.edges.filter((e) => !e.extra && e.from !== e.to);
  const order = topoOrder(ids, real);
  if (order === null) {
    const n = ids.length;
    // Neighbours on the circle sit 1.25 units apart.
    const r = n <= 1 ? 0 : n === 2 ? 0.7 : 1.25 / (2 * Math.sin(Math.PI / n));
    ids.forEach((id, k) => {
      const a = -Math.PI / 2 + (2 * Math.PI * k) / n;
      pos.set(id, { x: r * Math.cos(a), y: r * Math.sin(a) });
    });
    return extent('circular');
  }

  const index = new Map(ids.map((id, k) => [id, k]));
  const preds = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const e of real) preds.get(e.to)?.push(e.from);
  for (const id of order) {
    const l = Math.max(-1, ...(preds.get(id) ?? []).map((p) => layer.get(p) ?? 0)) + 1;
    layer.set(id, l);
  }
  const layers: string[][] = [];
  for (const id of ids) {
    const l = layer.get(id) ?? 0;
    (layers[l] ??= []).push(id);
  }
  const slot = new Map<string, number>();
  layers.forEach((row, l) => {
    if (l > 0) {
      const bary = (id: string) => {
        const ps = (preds.get(id) ?? []).map((p) => slot.get(p) ?? 0);
        return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : Number.POSITIVE_INFINITY;
      };
      row.sort((a, b) => bary(a) - bary(b) || (index.get(a) ?? 0) - (index.get(b) ?? 0));
    }
    // Centre each layer: slots −(k−1)/2 … (k−1)/2.
    row.forEach((id, k) => slot.set(id, k - (row.length - 1) / 2));
  });
  for (const id of ids) pos.set(id, { x: slot.get(id) ?? 0, y: layer.get(id) ?? 0 });
  return extent('layered');
}

/** Geometry in px: node diameter, unit sizes across and down, and the tag lane above the top row. */
export type GraphGeo = { node: number; unitX: number; unitY: number; top: number; pad: number; bottom: number };

export const GRAPH_TAG_H = 22;

/** VS-51 40px nodes (34px compact); named graphs get wider units so names under neighbouring nodes never touch. */
export function graphGeo(opts: {
  compact: boolean;
  named: boolean;
  mode: GraphLayoutMode;
  tagRows: number;
  lift?: number;
}): GraphGeo {
  const node = opts.compact ? 34 : 40;
  let unitX = opts.named ? (opts.compact ? 88 : 104) : opts.compact ? 56 : 66;
  let unitY = opts.named ? (opts.compact ? 78 : 88) : opts.compact ? 66 : 74;
  // A circle stays round.
  if (opts.mode === 'circular') unitX = unitY = Math.max(unitX, unitY);
  const pad = opts.named ? unitX / 2 : node / 2 + 18;
  return {
    node,
    unitX,
    unitY,
    top: 6 + (opts.lift ?? 0) + GRAPH_TAG_H * Math.max(1, opts.tagRows),
    pad,
    bottom: opts.named ? 26 : 10,
  };
}

export type Point = { cx: number; cy: number };

/** Node centres in px and the drawing's size. */
export function placeGraph(
  layout: GraphLayout,
  g: GraphGeo,
): { at: Map<string, Point>; width: number; height: number } {
  const at = new Map<string, Point>();
  for (const [id, p] of layout.pos) at.set(id, { cx: g.pad + p.x * g.unitX, cy: g.top + g.node / 2 + p.y * g.unitY });
  return { at, width: 2 * g.pad + layout.width * g.unitX, height: g.top + g.node + layout.height * g.unitY + g.bottom };
}

export type EdgeShape = {
  /** SVG path of the stroke (ends just before the arrowhead). */
  d: string;
  /** Arrowhead triangle (`points` of a polygon). */
  arrow: string;
  /** Point for the edge label (the curve's middle). */
  mid: Point;
  /** The curve's ends and control point (not for self-loops), for sliding a label along it. */
  curve?: { start: Point; c: Point; tip: Point };
};

export type Rect = { x0: number; y0: number; x1: number; y1: number };

const overlapArea = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** The point at t (0…1) along an edge's curve (its middle for a self-loop). */
export function curvePoint(shape: EdgeShape, t: number): Point {
  if (!shape.curve) return shape.mid;
  const { start, c, tip } = shape.curve;
  return {
    cx: (1 - t) * (1 - t) * start.cx + 2 * t * (1 - t) * c.cx + t * t * tip.cx,
    cy: (1 - t) * (1 - t) * start.cy + 2 * t * (1 - t) * c.cy + t * t * tip.cy,
  };
}

/** Small boxes along an edge's stroke, so another edge's label is not placed on it. */
export function edgeSamples(shape: EdgeShape): Rect[] {
  if (!shape.curve) return [];
  return [0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85].map((t) => {
    const p = curvePoint(shape, t);
    return { x0: p.cx - 2, x1: p.cx + 2, y0: p.cy - 2, y1: p.cy + 2 };
  });
}

/** Rough label box: 10.5px sans at ~5.6px a character, 5px padding each side, 18px tall. */
export function edgeLabelSize(label: string): { w: number; h: number } {
  return { w: 12 + label.length * 5.6, h: 18 };
}

/**
 * Where an edge label goes: the curve's middle unless that box touches an obstacle (nodes with their tag lane and
 * names, other edges' strokes); then the first clear spot inside the drawing's `width`, sliding along the curve and
 * stepping off it sideways, else the least covered one.
 */
export function placeEdgeLabel(
  shape: EdgeShape,
  size: { w: number; h: number },
  obstacles: readonly Rect[],
  width = Number.POSITIVE_INFINITY,
): Point {
  const box = (p: Point): Rect => ({
    x0: p.cx - size.w / 2 - 3,
    x1: p.cx + size.w / 2 + 3,
    y0: p.cy - size.h / 2 - 3,
    y1: p.cy + size.h / 2 + 3,
  });
  const cost = (p: Point) => obstacles.reduce((sum, o) => sum + overlapArea(box(p), o), 0);
  if (!shape.curve || cost(shape.mid) === 0) return shape.mid;
  const { start, tip } = shape.curve;
  const at = (t: number) => curvePoint(shape, t);
  const dx = tip.cx - start.cx;
  const dy = tip.cy - start.cy;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  let best = shape.mid;
  let bestCost = cost(shape.mid);
  for (const off of [0, 14, -14, 26, -26, 38, -38, 50, -50]) {
    for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
      const m = at(t);
      const p = { cx: m.cx + nx * off, cy: m.cy + ny * off };
      // A moved label stays inside the drawing (never grows it, which would move the nodes).
      if (p.cx - size.w / 2 < 0 || p.cx + size.w / 2 > width || p.cy - size.h / 2 < 0) continue;
      const k = cost(p);
      if (k === 0) return p;
      if (k < bestCost) {
        best = p;
        bestCost = k;
      }
    }
  }
  return best;
}

const ARROW_LEN = 8;
const ARROW_HALF = 4.5;

function arrowAt(tip: Point, ux: number, uy: number): string {
  const bx = tip.cx - ux * ARROW_LEN;
  const by = tip.cy - uy * ARROW_LEN;
  const f = (n: number) => n.toFixed(1);
  return `${f(tip.cx)},${f(tip.cy)} ${f(bx - uy * ARROW_HALF)},${f(by + ux * ARROW_HALF)} ${f(bx + uy * ARROW_HALF)},${f(by - ux * ARROW_HALF)}`;
}

/**
 * A directed edge from circle `a` to circle `b` (radius `r`): a quadratic curve bent to its left by `bend` × length
 * (reciprocal edges therefore bend apart), trimmed at both circles, with an arrowhead touching `b`. A self-loop is a
 * small loop above the node.
 */
export function edgeShape(a: Point, b: Point, r: number, bend: number): EdgeShape {
  const f = (n: number) => n.toFixed(1);
  if (a.cx === b.cx && a.cy === b.cy) {
    const s = { cx: a.cx - r * 0.6, cy: a.cy - r * 0.8 };
    const tip = { cx: a.cx + r * 0.6, cy: a.cy - r * 0.8 };
    const c1 = { cx: a.cx - r * 1.6, cy: a.cy - r * 2.6 };
    const c2 = { cx: a.cx + r * 1.6, cy: a.cy - r * 2.6 };
    const dx = tip.cx - c2.cx;
    const dy = tip.cy - c2.cy;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const end = { cx: tip.cx - ux * ARROW_LEN * 0.6, cy: tip.cy - uy * ARROW_LEN * 0.6 };
    return {
      d: `M${f(s.cx)} ${f(s.cy)} C${f(c1.cx)} ${f(c1.cy)} ${f(c2.cx)} ${f(c2.cy)} ${f(end.cx)} ${f(end.cy)}`,
      arrow: arrowAt(tip, ux, uy),
      mid: { cx: a.cx, cy: a.cy - r * 2.2 },
    };
  }
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  const len = Math.hypot(dx, dy) || 1;
  // Left normal of the direction a → b (screen coordinates).
  const nx = dy / len;
  const ny = -dx / len;
  const c = { cx: (a.cx + b.cx) / 2 + nx * bend * len, cy: (a.cy + b.cy) / 2 + ny * bend * len };
  const unit = (p: Point, q: Point) => {
    const l = Math.hypot(q.cx - p.cx, q.cy - p.cy) || 1;
    return { x: (q.cx - p.cx) / l, y: (q.cy - p.cy) / l };
  };
  const u0 = unit(a, c);
  const u1 = unit(c, b);
  const start = { cx: a.cx + u0.x * r, cy: a.cy + u0.y * r };
  const tip = { cx: b.cx - u1.x * (r + 1), cy: b.cy - u1.y * (r + 1) };
  const end = { cx: tip.cx - u1.x * ARROW_LEN * 0.6, cy: tip.cy - u1.y * ARROW_LEN * 0.6 };
  return {
    d: `M${f(start.cx)} ${f(start.cy)} Q${f(c.cx)} ${f(c.cy)} ${f(end.cx)} ${f(end.cy)}`,
    arrow: arrowAt(tip, u1.x, u1.y),
    mid: { cx: 0.25 * start.cx + 0.5 * c.cx + 0.25 * tip.cx, cy: 0.25 * start.cy + 0.5 * c.cy + 0.25 * tip.cy },
    curve: { start, c, tip },
  };
}

/**
 * How much an edge bends: a little for every edge (so a pair of opposite edges separates), more when it skips a
 * layer (so it clears the nodes in between).
 */
export function edgeBend(layout: GraphLayout, e: Pick<GraphEdgeState, 'from' | 'to'>, reciprocal: boolean): number {
  if (layout.mode === 'layered') {
    const span = Math.abs((layout.layer.get(e.to) ?? 0) - (layout.layer.get(e.from) ?? 0));
    if (span > 1 || span === 0) return 0.45;
  }
  return reciprocal ? 0.2 : 0.08;
}

/** Font metrics of a node name (11.5px Inter 500): half its width, as the label obstacles use. */
export const nameHalfWidth = (name: string): number => 4 + name.length * 3.4;

/**
 * Points along a node's name (under the circle of radius `r`), every 6 px across its width: a curve kept 14 px from
 * each clears the whole name, not only its centre.
 */
export function nameSamples(c: Point, r: number, name: string): Point[] {
  const half = nameHalfWidth(name);
  const n = Math.max(1, Math.ceil((2 * half) / 6));
  return Array.from({ length: n + 1 }, (_, k) => ({ cx: c.cx - half + (2 * half * k) / n, cy: c.cy + r + 12 }));
}

/**
 * VS-55: the bend for an edge from `a` to `b` that keeps the curve clear of every other node (`others`: their centres,
 * and the points under them where names sit). Tries `base` first, then each side with growing bends; returns the first
 * that keeps `r + 12` px from every centre (and 14 px from every name point), else the one with the most room. Depends
 * only on positions, so every frame routes an edge the same way. `fits` limits the bends tried (an `extra` edge, which
 * only some frames have, must not grow the drawing and so move the nodes).
 */
export function routeBend(
  a: Point,
  b: Point,
  r: number,
  base: number,
  others: readonly Point[],
  names: readonly Point[] = [],
  fits?: (shape: EdgeShape) => boolean,
): number {
  const fitsGiven = fits !== undefined;
  fits ??= () => true;
  if (others.length === 0 && names.length === 0) return base;
  const room = (bend: number) => {
    const shape = edgeShape(a, b, r, bend);
    let worst = Number.POSITIVE_INFINITY;
    for (let k = 1; k < 20; k++) {
      const p = curvePoint(shape, k / 20);
      for (const o of others) worst = Math.min(worst, Math.hypot(p.cx - o.cx, p.cy - o.cy) - (r + 12));
      for (const o of names) worst = Math.min(worst, Math.hypot(p.cx - o.cx, p.cy - o.cy) - 14);
    }
    return worst;
  };
  let best = base;
  let bestRoom = Number.NEGATIVE_INFINITY;
  const coarse = [base, -base, 0.25, -0.25, 0.35, -0.35, 0.45, -0.45, 0.6, -0.6, 0.75, -0.75];
  // An edge held inside the drawing (`fits`) may find no bend with full room: fine steps then centre it in the
  // widest gap it has (e.g. between two node names) instead of grazing one.
  const fine = fitsGiven ? Array.from({ length: 41 }, (_, k) => Number(((k - 20) / 100).toFixed(2))) : [];
  for (const bend of [...coarse, ...fine]) {
    if (bend !== base && !fits(edgeShape(a, b, r, bend))) continue;
    const k = room(bend);
    if (k >= 0) return bend;
    if (k > bestRoom) {
      best = bend;
      bestRoom = k;
    }
  }
  return best;
}

/**
 * NFR-2 text for a graph: "graph: 4 nodes, 0 → 1, 0 → 2, cycle edges 2 → 0, course = 1". Real rejected edges read
 * "cycle edges" (or "blocked edges" when the panel says `rejectedAs: 'blocked'`); hypothetical `extra` edges read
 * "if added 3 → 0".
 */
export function describeGraph(id: string, state: PanelState): string[] {
  const s = state as GraphViewState;
  const nodes = s.nodes ?? [];
  if (nodes.length === 0) return [`${id}: empty`];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const v = (nid: string) => formatValue(byId.get(nid)?.value ?? nid);
  const edges = (s.edges ?? []).filter((e) => !e.extra);
  const list = edges.length === 0 ? 'no edges' : edges.map((e) => `${v(e.from)} → ${v(e.to)}`).join(', ');
  const parts = [`${id}: ${nodes.length} ${nodes.length === 1 ? 'node' : 'nodes'}, ${list}`];
  const arrows = (list: typeof edges) => list.map((e) => `${v(e.from)} → ${v(e.to)}`).join(', ');
  const rejected = edges.filter((e) => e.state === 'rejected');
  if (rejected.length)
    parts.push(`${s.rejectedAs === 'blocked' ? 'blocked edges' : 'cycle edges'} ${arrows(rejected)}`);
  const extra = (s.edges ?? []).filter((e) => e.extra);
  if (extra.length) parts.push(`if added ${arrows(extra)}`);
  const badges = nodes.filter((n) => n.badge);
  if (badges.length) parts.push(`badges ${badges.map((n) => `${formatValue(n.value)}: ${n.badge}`).join(', ')}`);
  for (const p of s.pointers ?? []) parts.push(`${p.name} = ${v(p.node)}`);
  return parts;
}
