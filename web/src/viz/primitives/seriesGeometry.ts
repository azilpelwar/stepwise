/**
 * SeriesView geometry (VS-24, VS-51): x per point index, y per value, the rows above and below the plot, bracket
 * positions and arrow curves. Pure functions so tests can check positions without layout.
 */
import type { SeriesArrow, SeriesBracket, SeriesViewState } from '../engine/schemas/series';

export type SeriesGeometry = {
  /** Distance between two points. */
  S: number;
  padL: number;
  n: number;
  lo: number;
  hi: number;
  /** Top of the pointer-tag rows. */
  ptrTop: number;
  plotTop: number;
  plotH: number;
  /** y of the axis hairline. */
  axisY: number;
  /** Top of the index labels, scenario names and time arrow rows. */
  indexTop: number;
  nameTop: number;
  timeTop: number;
  width: number;
  height: number;
};

export const SERIES_POINTER_STEP = 24;
/** Room right of the last point for brackets and the line labels (which sit past the line's end). */
const RIGHT_GUTTER = 112;
/** Extra room above the plot for arrows; reserved whenever a time arrow or an arrow is present (explainer). */
const ARROW_ROOM = 44;

/** Stacking level of each pointer: several pointers on one point stack upwards (VS-3). */
export function seriesPointerLevels(pointers: ReadonlyArray<{ index: number }>): number[] {
  const used = new Map<number, number>();
  return pointers.map((p) => {
    const level = used.get(p.index) ?? 0;
    used.set(p.index, level + 1);
    return level;
  });
}

export function seriesDomain(state: SeriesViewState): { lo: number; hi: number } {
  if (state.domain) return { lo: state.domain.min, hi: state.domain.max };
  const values = [...state.points.map((p) => p.value), ...(state.lines ?? []).map((l) => l.value)];
  const lo = Math.min(0, ...values);
  const hi = Math.max(lo + 1, ...values);
  return { lo, hi };
}

export function seriesGeometry(state: SeriesViewState, compact: boolean): SeriesGeometry {
  const n = state.points.length;
  const S = compact ? 44 : 62;
  // Desktop: a left gutter as wide as the right one, so the plot itself sits centred in the panel. Compact: the chart
  // is scaled to fit the phone width, so a matching left gutter would only shrink it; keep a small one.
  const padL = compact ? 8 : RIGHT_GUTTER;
  const { lo, hi } = seriesDomain(state);
  const levels = seriesPointerLevels(state.pointers ?? []);
  const maxLevel = levels.length ? Math.max(...levels) : 0;
  const ptrTop = 4 + maxLevel * SERIES_POINTER_STEP;
  // Pointer row (24px), then room for the value labels above the highest point.
  const arrowRoom = state.timeArrow || (state.arrows ?? []).length > 0 ? ARROW_ROOM : 0;
  const plotTop = ptrTop + 24 + 30 + arrowRoom;
  const plotH = compact ? 120 : 150;
  const axisY = plotTop + plotH + 14;
  const indexTop = axisY + 6;
  const hasNames = state.points.some((p) => p.name);
  const nameTop = indexTop + 18;
  const timeTop = (hasNames ? nameTop + 18 : nameTop) + 4;
  const height = state.timeArrow ? timeTop + 26 : timeTop;
  return {
    S,
    padL,
    n,
    lo,
    hi,
    ptrTop,
    plotTop,
    plotH,
    axisY,
    indexTop,
    nameTop,
    timeTop,
    width: padL + n * S + RIGHT_GUTTER,
    height,
  };
}

/** Centre x of point `index` (−1 and n are the "before start" / "past end" slots, EN-11). */
export function seriesX(g: SeriesGeometry, index: number): number {
  return g.padL + g.S / 2 + index * g.S;
}

export function seriesY(g: SeriesGeometry, value: number): number {
  return Math.round((g.plotTop + ((g.hi - value) / (g.hi - g.lo)) * g.plotH) * 10) / 10;
}

/** The polyline (`line`) or step line (`step`: flat until the next point, then up or down). */
export function seriesPath(g: SeriesGeometry, values: readonly number[], mode: 'line' | 'step' = 'line'): string {
  if (values.length === 0) return '';
  const pts = values.map((v, i) => [seriesX(g, i), seriesY(g, v)] as const);
  const [x0, y0] = pts[0]!;
  let d = `M ${x0} ${y0}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i]!;
    d += mode === 'step' ? ` H ${x} V ${y}` : ` L ${x} ${y}`;
  }
  return d;
}

export type BracketBox = { x: number; top: number; height: number; fromX: number; fromY: number; midY: number };

/**
 * A vertical bracket beside point `to`, spanning the values of `from` and `to`. Several brackets beside the same
 * point step right by 12px (`slot`). `fromX/fromY` start the dashed connector from the `from` point.
 */
export function bracketBox(g: SeriesGeometry, b: SeriesBracket, values: readonly number[], slot: number): BracketBox {
  const yFrom = seriesY(g, values[b.from] ?? 0);
  const yTo = seriesY(g, values[b.to] ?? 0);
  const top = Math.min(yFrom, yTo);
  const height = Math.max(2, Math.round(Math.abs(yFrom - yTo) * 10) / 10);
  return {
    x: seriesX(g, b.to) + 14 + slot * 12,
    top,
    height,
    fromX: seriesX(g, b.from),
    fromY: yFrom,
    midY: top + height / 2,
  };
}

/** Slot index of each bracket among the brackets standing beside the same point. */
export function bracketSlots(brackets: readonly SeriesBracket[]): number[] {
  const used = new Map<number, number>();
  return brackets.map((b) => {
    const k = used.get(b.to) ?? 0;
    used.set(b.to, k + 1);
    return k;
  });
}

export type ArrowCurve = { d: string; head: string; labelX: number; labelY: number };

/** A curve above the points from `from` to `to`, with an arrowhead at `to` and the label at its apex. */
export function arrowCurve(g: SeriesGeometry, a: SeriesArrow, values: readonly number[]): ArrowCurve {
  const x0 = seriesX(g, a.from);
  // Ends sit just above the value labels.
  const y0 = seriesY(g, values[a.from] ?? 0) - 38;
  const x2 = seriesX(g, a.to);
  const y2 = seriesY(g, values[a.to] ?? 0) - 38;
  const cx = (x0 + x2) / 2;
  const cy = Math.min(y0, y2) - 30 - Math.min(40, Math.abs(x2 - x0) / 4);
  const d = `M ${x0} ${y0} Q ${cx} ${cy} ${x2} ${y2}`;
  // Arrowhead along the tangent at the end (control point → end).
  const dx = x2 - cx;
  const dy = y2 - cy;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const size = 7;
  const lx = x2 - ux * size - uy * size * 0.6;
  const ly = y2 - uy * size + ux * size * 0.6;
  const rx = x2 - ux * size + uy * size * 0.6;
  const ry = y2 - uy * size - ux * size * 0.6;
  const head = `M ${lx} ${ly} L ${x2} ${y2} L ${rx} ${ry}`;
  const labelY = Math.min(0.25 * y0 + 0.5 * cy + 0.25 * y2, Math.min(y0, y2) - 16);
  return { d, head, labelX: 0.25 * x0 + 0.5 * cx + 0.25 * x2, labelY };
}
