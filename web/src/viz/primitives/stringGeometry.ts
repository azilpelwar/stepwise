/**
 * StringView geometry (VS-26, VS-51, VS-55): slots for the visible characters (a collapsing cell takes no slot, so
 * the cells after it close the gap), pointer rows, arc heights by nesting depth, and the fit-to-width cell size.
 */
import type { StringArc, StringPointer, StringViewState } from '../engine/schemas/string';
import type { PanelState } from '../engine/types';
import { cellGeometry } from './motion';
import { stackPointerTags } from './pointerTags';
import { RANGE_LANE } from './rangeLane';

export const POINTER_STEP = 22;
const PTR_ROW = { regular: 50, compact: 44 } as const;
/** Smallest cell when a long string is fitted to its panel (desktop, VS-55). */
export const MIN_FIT_CELL = 24;
const FIT_GAP = 6;
const ARC_BASE = 18;
const ARC_STEP = 12;
const ARC_LABEL_ROW = 24;

export type StringGeometry = {
  C: number;
  G: number;
  slot: number;
  /** One slot when a pointer sits "before start". */
  offset: number;
  cellTop: number;
  ptrTop: number;
  height: number;
  width: number;
  /** Visible position of each cell (exiting cells: the slot they collapse into). */
  pos: number[];
  visible: number;
};

/**
 * Pointer stacking (VS-3, pointerTags.ts): tags on one index stack; with `centerOf` (cell centres from a geometry
 * computed with flat levels), tags on neighbouring cells that would touch stack too.
 */
export function pointerLevels(pointers: readonly StringPointer[], centerOf?: (index: number) => number): number[] {
  return stackPointerTags(pointers, centerOf);
}

/** Visible positions: the number of non-exiting cells before each cell. */
export function visiblePositions(cells: ReadonlyArray<{ exit?: boolean }>): { pos: number[]; visible: number } {
  let v = 0;
  const pos = cells.map((c) => {
    const p = v;
    if (!c.exit) v++;
    return p;
  });
  return { pos, visible: v };
}

/**
 * Nesting depth of each arc: 1, plus the deepest arc strictly inside it. Crossing arcs are not inside each other,
 * so they get the same height and visibly cross (P02 watch-out). Self-loops have depth 1.
 */
export function arcDepths(arcs: ReadonlyArray<Pick<StringArc, 'from' | 'to'>>): number[] {
  const span = arcs.map((a) => [Math.min(a.from, a.to), Math.max(a.from, a.to)] as const);
  const memo = new Map<number, number>();
  const depth = (k: number): number => {
    const hit = memo.get(k);
    if (hit !== undefined) return hit;
    const [lo, hi] = span[k]!;
    let d = 1;
    span.forEach(([l, h], j) => {
      if (j !== k && lo <= l && h <= hi && (lo < l || h < hi)) d = Math.max(d, depth(j) + 1);
    });
    memo.set(k, d);
    return d;
  };
  return span.map((_, k) => depth(k));
}

/**
 * The arc room a whole frame sequence needs for one string panel: the deepest arc nesting in any of its frames, 0 when
 * no frame has arcs. Passed as StringView `arcRoom`, it keeps the cells still while arcs come and go, without
 * reserving empty space for arcs the sequence never draws.
 */
export function sequenceArcRoom(states: ReadonlyArray<PanelState | undefined>): number {
  let deepest = 0;
  for (const s of states) {
    if (!s || s.kind !== 'string') continue;
    deepest = Math.max(deepest, ...arcDepths((s as StringViewState).arcs ?? []));
  }
  return deepest;
}

/** Height of an arc of nesting depth `d` (VS-52: outer arcs clear inner ones). */
export function arcHeight(d: number): number {
  return ARC_BASE + (Math.max(1, d) - 1) * ARC_STEP;
}

/** Cell size: VS-51 sizes, shrunk (desktop only) so the whole string fits `available` px without scrolling (VS-55). */
export function fitCell(slots: number, compact: boolean, available: number): { C: number; G: number } {
  const base = cellGeometry(compact);
  if (compact || available <= 0 || slots <= 0) return base;
  if (slots * (base.C + base.G) - base.G <= available) return base;
  const slot = Math.floor((available + FIT_GAP) / slots);
  return { C: Math.max(MIN_FIT_CELL, Math.min(base.C, slot - FIT_GAP)), G: FIT_GAP };
}

export type GeometryOptions = {
  compact: boolean;
  available: number;
  noPointerRow: boolean;
  /** Reserve room for arcs nested this deep even when the frame has fewer (no layout jump while arcs appear). */
  arcRoom: number;
  showIndex: boolean;
  /** Reserve the range-label lane between the pointer tags and the cells (rangeLane.ts). Optional: default off. */
  rangeLane?: boolean;
};

export function stringGeometry(state: StringViewState, levels: number[], o: GeometryOptions): StringGeometry {
  const { pos, visible } = visiblePositions(state.cells);
  const n = state.cells.length;
  const before = state.pointers.some((p) => p.index === -1);
  const after = state.pointers.some((p) => p.index === n);
  const slots = Math.max(visible, 1) + (before ? 1 : 0) + (after ? 1 : 0);
  const { C, G } = fitCell(slots, o.compact, o.available);
  const slot = C + G;
  const hasPtrRow = !(o.noPointerRow && state.pointers.length === 0);
  const extra = Math.max(0, ...levels) * POINTER_STEP;
  const ptrRow = hasPtrRow ? (o.compact ? PTR_ROW.compact : PTR_ROW.regular) + extra : 0;
  const depths = arcDepths(state.arcs);
  const deepest = Math.max(o.arcRoom, ...depths, 0);
  const labelled = o.arcRoom > 0 || state.arcs.some((a) => a.label.length > 0);
  const arcSpace = deepest > 0 ? arcHeight(deepest) * 0.75 + (labelled ? ARC_LABEL_ROW : 8) : 0;
  const lane = o.rangeLane ? RANGE_LANE : 0;
  const cellTop = 12 + ptrRow + arcSpace + lane;
  const named = state.cells.some((c) => c.name);
  const below = !o.showIndex ? 8 : named ? 48 : 26;
  return {
    C,
    G,
    slot,
    offset: before ? slot : 0,
    cellTop,
    ptrTop: cellTop - lane - arcSpace - (o.compact ? 36 : 38),
    height: cellTop + C + below,
    width: Math.max(slots * slot - G, C),
    pos,
    visible,
  };
}

/** Left edge of the slot of cell `index` (or of a pointer bound slot: −1 and `cells.length`). */
export function slotX(g: Pick<StringGeometry, 'slot' | 'offset' | 'pos' | 'visible'>, index: number): number {
  if (index < 0) return 0;
  const p = index >= g.pos.length ? g.visible : (g.pos[index] ?? 0);
  return g.offset + p * g.slot;
}

export function slotCenter(
  g: Pick<StringGeometry, 'slot' | 'offset' | 'pos' | 'visible' | 'C'>,
  index: number,
): number {
  return slotX(g, index) + g.C / 2;
}

/** Arc over the characters, or a small loop when `from === to`. */
export function stringArcPath(g: StringGeometry, arc: Pick<StringArc, 'from' | 'to'>, depth: number): string {
  const y = g.cellTop - 2;
  const x0 = slotCenter(g, arc.from);
  if (arc.from === arc.to) return `M${x0 - 8} ${y} C${x0 - 26} ${y - 40},${x0 + 26} ${y - 40},${x0 + 8} ${y}`;
  const x1 = slotCenter(g, arc.to);
  const h = arcHeight(depth);
  return `M${x0} ${y} C${x0} ${y - h},${x1} ${y - h},${x1} ${y}`;
}

/** Top of an arc's label chip, just above its apex. */
export function arcLabelTop(g: StringGeometry, arc: Pick<StringArc, 'from' | 'to'>, depth: number): number {
  const h = arc.from === arc.to ? 40 : arcHeight(depth);
  return g.cellTop - 2 - h * 0.75 - 22;
}
