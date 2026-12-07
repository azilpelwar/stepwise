/**
 * ArrayView geometry, from the prototype's `.arrbox`: cell/pointer/label rows, pointer stacking, EN-11 bound slots,
 * arc paths and folded regions.
 */
import type { ArrayArc, ArrayFold, ArrayPointer, ArrayViewState } from '../engine/schemas/array';
import { cellGeometry } from './motion';
import { stackPointerTags } from './pointerTags';
import { RANGE_LANE } from './rangeLane';
import { fitCell } from './stringGeometry';

export const POINTER_STEP = 22;
const FOLD_SCALE = 0.5;

export type Geometry = {
  C: number;
  G: number;
  slot: number;
  offset: number;
  cellTop: number;
  ptrTop: number;
  labelTop: number;
  height: number;
  width: number;
};

/**
 * Pointer stacking (VS-3, pointerTags.ts): tags on one index stack; with `centerOf` (cell centres from a geometry
 * computed with flat levels), tags on neighbouring cells that would touch stack too.
 */
export function pointerLevels(pointers: readonly ArrayPointer[], centerOf?: (index: number) => number): number[] {
  return stackPointerTags(pointers, centerOf);
}

/** EN-11: −1 and `length` render as "before start" / "past end". */
export function boundLabel(index: number, length: number): string | null {
  if (index === -1) return 'before start';
  if (index === length) return 'past end';
  return null;
}

/** Height of the pointer-tag row above the cells (desktop / compact), minus a 12px breathing gap. */
export const POINTER_ROW = { regular: 50, compact: 44 } as const;

/**
 * `noPointerRow`: when the state has no pointers, drop the row reserved for pointer tags so the cells sit 12px
 * from the top (static legends and thumbnails). Ignored when there are pointers.
 */
export function geometry(
  state: ArrayViewState,
  compact: boolean,
  tall: boolean,
  levels: number[],
  noPointerRow = false,
  rangeLane = false,
  available = 0,
): Geometry {
  const n = state.cells.length;
  const before = state.pointers.some((p) => p.index === -1);
  const after = state.pointers.some((p) => p.index === n);
  // Desktop: shrink the cells so the whole array fits the panel (`available` px) without scrolling (VS-55), as
  // StringView does; phones keep their size and scroll. 0 = not measured (jsdom, first render).
  const { C, G } =
    available > 0 ? fitCell(n + (before ? 1 : 0) + (after ? 1 : 0), compact, available) : cellGeometry(compact);
  const slot = C + G;
  const extra = Math.max(0, ...levels) * POINTER_STEP;
  const lift = tall ? 30 : 0;
  const drop = noPointerRow && state.pointers.length === 0 ? (compact ? POINTER_ROW.compact : POINTER_ROW.regular) : 0;
  // `rangeLane`: room for a range label between the pointer tags and the cells (see rangeLane.ts).
  const cellTop = (compact ? 56 : 62) + lift + extra - drop + (rangeLane ? RANGE_LANE : 0);
  const ptrTop = (compact ? 20 : 24) + lift + extra - drop;
  const named = tall || state.cells.some((c) => c.name);
  const slots = n + (before ? 1 : 0) + (after ? 1 : 0);
  return {
    C,
    G,
    slot,
    offset: before ? slot : 0,
    cellTop,
    ptrTop,
    labelTop: extra,
    height: cellTop + C + (named ? 48 : 26),
    width: Math.max(slots * slot - G, C),
  };
}

export type Slots = Pick<Geometry, 'C' | 'slot' | 'offset'>;

export function cellX(g: Pick<Geometry, 'slot' | 'offset'>, index: number): number {
  return g.offset + index * g.slot;
}

export function centerX(g: Slots, index: number): number {
  return cellX(g, index) + g.C / 2;
}

/** Arc path from the prototype: a cubic curve over the cells, or a small loop for `from === to`. */
export function arcPath(
  g: Slots & Pick<Geometry, 'cellTop'>,
  arc: Pick<ArrayArc, 'from' | 'to'>,
  inset: boolean,
): string {
  const y = g.cellTop - 2;
  const x0 = centerX(g, arc.from);
  if (arc.from === arc.to) return `M${x0 - 10} ${y} C${x0 - 30} ${y - 48},${x0 + 30} ${y - 48},${x0 + 10} ${y}`;
  const dir = arc.to > arc.from ? 1 : -1;
  const off = inset ? (g.C / 4) * dir : 0;
  const x1 = x0 + off;
  const x2 = centerX(g, arc.to) - off;
  const h = Math.min(44, 14 + Math.abs(arc.to - arc.from) * 10);
  return `M${x1} ${y} C${x1} ${y - h},${x2} ${y - h},${x2} ${y}`;
}

export function foldOf(
  folds: readonly ArrayFold[] | undefined,
  index: number,
  n: number,
): { fold: ArrayFold; edge: 'start' | 'end' } | null {
  for (const fold of folds ?? []) {
    const lo = Math.min(fold.from, fold.to);
    const hi = Math.max(fold.from, fold.to);
    if (index >= lo && index <= hi) {
      const edge = fold.edge ?? (lo === 0 ? 'start' : hi === n - 1 ? 'end' : 'start');
      return { fold: { from: lo, to: hi, edge }, edge };
    }
  }
  return null;
}

/** Transform of a folded cell: the region packs toward its edge at half spacing and shrinks (§6.3 `fold`). */
export function foldTransform(
  g: Pick<Geometry, 'slot'>,
  index: number,
  fold: ArrayFold,
  edge: 'start' | 'end',
): string {
  const anchor = edge === 'start' ? fold.from : fold.to;
  const dx = (anchor - index) * g.slot * (1 - FOLD_SCALE);
  return `translateX(${dx}px) scale(0.8)`;
}

/** Ascending runs of numeric values: start indices of every run after the first (where a value drops). */
export function runBreaks(values: readonly number[]): number[] {
  const breaks: number[] = [];
  for (let k = 1; k < values.length; k++) if (values[k]! < values[k - 1]!) breaks.push(k);
  return breaks;
}
