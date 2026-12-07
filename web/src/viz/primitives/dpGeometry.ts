/**
 * DPTableView geometry (VS-18, VS-51, VS-52, VS-55): cell boxes in table and staircase mode, dependency arrows that
 * start and end on cell borders (so they curve around the numbers, never across them) and path hops.
 */
import type { DPTableViewState } from '../engine/schemas/dp';
import { cellGeometry } from './motion';

export type Box = { x: number; y: number; w: number; h: number };

export type DPGeometry = {
  mode: DPTableViewState['mode'];
  C: number;
  G: number;
  rows: number;
  cols: number;
  width: number;
  height: number;
  /** Left edge of column 0 and top of row 0 (table) / of the highest step (stairs). */
  left: number;
  top: number;
  /** Stairs: each step is `rise` px higher than the one before it. */
  rise: number;
  /** Bottom of the risers (stairs) or of the last row (table). */
  base: number;
  /** Top of the pointer-tag row (table) / of the tags inside the risers (stairs, per column via `tagTop`). */
  tagTop: number;
  labelTop: number;
  rowLabelWidth: number;
};

const TAG_ROW = 30;
const COL_LABEL_ROW = 22;
const ARC_ROOM = 44;
const RISER_MIN = 30;

/** Width of the row-label column: wide enough for the longest label (≈ 7px per character at 11px). */
function rowLabelWidth(s: DPTableViewState): number {
  const longest = Math.max(0, ...s.rows.map((r) => [...(r.label ?? '')].length));
  return longest === 0 ? 0 : Math.max(24, longest * 7 + 14);
}

export function dpGeometry(s: DPTableViewState, compact: boolean): DPGeometry {
  const rows = s.rows.length;
  const cols = s.rows[0]?.cells.length ?? 0;
  if (s.mode === 'stairs') {
    // Up to 9 steps fit 507px (a 1024px viewport's Stage 2 card) without scrolling (VS-55).
    const C = compact ? 34 : 48;
    const G = compact ? 4 : 6;
    const rise = compact ? 16 : 22;
    const top = ARC_ROOM;
    const base = top + Math.max(0, cols - 1) * rise + C + RISER_MIN;
    const width = Math.max(0, cols * (C + G) - G);
    return {
      mode: 'stairs',
      C,
      G,
      rows,
      cols,
      width,
      height: base + COL_LABEL_ROW,
      left: 0,
      top,
      rise,
      base,
      tagTop: 0,
      labelTop: base + 4,
      rowLabelWidth: 0,
    };
  }
  const { C, G } = cellGeometry(compact);
  const rl = rowLabelWidth(s);
  const left = rl ? rl + 8 : 0;
  const tagTop = 0;
  const labelTop = s.tags.length ? TAG_ROW : 0;
  const top = labelTop + (s.colLabels ? COL_LABEL_ROW : 0);
  const base = top + Math.max(0, rows * (C + G) - G);
  const width = left + Math.max(0, cols * (C + G) - G);
  return {
    mode: 'table',
    C,
    G,
    rows,
    cols,
    width,
    height: base + 4,
    left,
    top,
    rise: 0,
    base,
    tagTop,
    labelTop,
    rowLabelWidth: rl,
  };
}

/** Box of cell (r, c). */
export function cellBox(g: DPGeometry, r: number, c: number): Box {
  if (g.mode === 'stairs') {
    return { x: c * (g.C + g.G), y: g.top + (g.cols - 1 - c) * g.rise, w: g.C, h: g.C };
  }
  return { x: g.left + c * (g.C + g.G), y: g.top + r * (g.C + g.G), w: g.C, h: g.C };
}

export function parseCellId(id: string): [number, number] {
  const [r, c] = id.split(',').map(Number) as [number, number];
  return [r, c];
}

export function boxOf(g: DPGeometry, id: string): Box {
  const [r, c] = parseCellId(id);
  return cellBox(g, r, c);
}

/** Centre x of column c (tags, labels); −1 and `cols` sit one slot before / after (EN-11). */
export function colCenter(g: DPGeometry, c: number): number {
  const x = g.mode === 'stairs' ? c * (g.C + g.G) : g.left + c * (g.C + g.G);
  return x + g.C / 2;
}

type Pt = { x: number; y: number };

/** Point where the ray from the box centre towards `d` leaves the box, `pad` px outside. */
function exitPoint(b: Box, d: Pt, pad: number): Pt {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const len = Math.hypot(d.x, d.y) || 1;
  const ux = d.x / len;
  const uy = d.y / len;
  const t = Math.min(ux === 0 ? Infinity : b.w / 2 / Math.abs(ux), uy === 0 ? Infinity : b.h / 2 / Math.abs(uy));
  return { x: cx + ux * (t + pad), y: cy + uy * (t + pad) };
}

/** Arrowhead triangle at `end`, pointing along `from → end`. */
export function arrowHead(from: Pt, end: Pt, size = 6): string {
  const a = Math.atan2(end.y - from.y, end.x - from.x);
  const p = (da: number) =>
    `${(end.x - size * Math.cos(a + da)).toFixed(1)} ${(end.y - size * Math.sin(a + da)).toFixed(1)}`;
  return `M${end.x.toFixed(1)} ${end.y.toFixed(1)} L${p(0.45)} L${p(-0.45)} Z`;
}

export type Curve = { d: string; head: string };

/**
 * A dependency arrow (VS-52). Table: from the source's border to the target's border, bowed to the left of the
 * direction of travel. Stairs: an arc over the steps in between, landing on the target's tread.
 */
export function arrowCurve(g: DPGeometry, fromId: string, toId: string, withHead = true): Curve {
  const a = boxOf(g, fromId);
  const b = boxOf(g, toId);
  let s: Pt;
  let e: Pt;
  let c: Pt;
  if (g.mode === 'stairs') {
    const dist = Math.abs(parseCellId(toId)[1] - parseCellId(fromId)[1]);
    const dir = b.x >= a.x ? 1 : -1;
    s = { x: a.x + a.w / 2 + (dir * a.w) / 6, y: a.y - 3 };
    e = { x: b.x + b.w / 2 - dir * (dist <= 1 ? 4 : 12), y: b.y - 3 };
    c = { x: (s.x + e.x) / 2, y: Math.min(s.y, e.y) - 14 - 10 * Math.max(0, dist - 1) };
  } else {
    const ca = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    const cb = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const d = { x: cb.x - ca.x, y: cb.y - ca.y };
    s = exitPoint(a, d, 2);
    e = exitPoint(b, { x: -d.x, y: -d.y }, 3);
    const len = Math.hypot(e.x - s.x, e.y - s.y) || 1;
    const bow = Math.max(6, len * 0.25);
    c = { x: (s.x + e.x) / 2 + ((e.y - s.y) / len) * bow, y: (s.y + e.y) / 2 - ((e.x - s.x) / len) * bow };
  }
  const f = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  return { d: `M${f(s)} Q${f(c)} ${f(e)}`, head: withHead ? arrowHead(c, e) : '' };
}

/** A path through cells: hops over the steps (stairs) or straight segments between cell centres (table). */
export function pathCurves(g: DPGeometry, cells: readonly string[]): Curve[] {
  if (g.mode === 'stairs') {
    return cells.slice(1).map((id, k) => arrowCurve(g, cells[k] as string, id, true));
  }
  if (cells.length === 1) return [];
  const pts = cells.map((id) => {
    const b = boxOf(g, id);
    return `${(b.x + b.w / 2).toFixed(1)} ${(b.y + b.h / 2).toFixed(1)}`;
  });
  return [{ d: `M${pts.join(' L')}`, head: '' }];
}
