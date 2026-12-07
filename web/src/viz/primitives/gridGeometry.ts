/**
 * GridView geometry (VS-17, VS-51, VS-55): cell size fitted to the panel width (so an 8 × 8 grid never scrolls the
 * page, at 1024 or at 375), the row-index gutter on the left, the column-index row on top, and the pointer-tag lane
 * above that. Tags stack by overlap (pointerTags.ts) and are clamped inside the grid's width, their caret shifted
 * back onto the column they mark.
 */
import type { GridPointer, GridViewState } from '../engine/schemas/grid';
import { cellGeometry } from './motion';
import { stackPointerTags, tagWidth } from './pointerTags';

/** Row-index gutter width and column-index row height. */
export const GRID_GUTTER = 20;
export const GRID_HEAD = 18;
/** Height of one pointer-tag row. */
export const GRID_TAG_STEP = 22;
/** Height of the lane under the cells that holds link labels (kept clear of the cells' values and labels). */
export const GRID_LINK_LANE = 28;
/** Smallest cell when a wide grid is fitted to its panel. */
export const GRID_MIN_CELL = 22;
const GAP = { regular: 6, compact: 4 } as const;

export type GridGeometry = {
  rows: number;
  cols: number;
  C: number;
  G: number;
  /** Top of the column-index row (below the tag lane). */
  headTop: number;
  /** Top of the first cell row. */
  cellTop: number;
  /** Left of the first cell column. */
  cellLeft: number;
  width: number;
  height: number;
  /** Number of tag rows reserved. */
  tagRows: number;
  /** Top of the link-label lane under the cells (only when a link has a label; else the bottom of the cells). */
  labelTop: number;
};

/** Cell size and gap: 52 / 6 (38 / 4 below 640px), shrunk so `cols` cells and the gutter fit in `available` px. */
export function fitGridCell(cols: number, compact: boolean, available: number): { C: number; G: number } {
  const base = { C: cellGeometry(compact).C, G: compact ? GAP.compact : GAP.regular };
  if (available <= 0 || cols <= 0) return base;
  const room = available - GRID_GUTTER;
  if (cols * (base.C + base.G) - base.G <= room) return base;
  const G = GAP.compact;
  const C = Math.floor((room + G) / cols) - G;
  return { C: Math.max(GRID_MIN_CELL, Math.min(base.C, C)), G };
}

/** Tag rows of each pointer: tags whose chips would touch stack (VS-3). */
export function gridTagLevels(pointers: readonly GridPointer[], colCenter: (c: number) => number): number[] {
  return stackPointerTags(
    pointers.map((p) => ({ name: p.name, index: p.c })),
    colCenter,
  );
}

/**
 * `reserveTags`: tag rows kept even on frames with fewer tags, so the grid does not jump while tags come and go
 * (solution layouts pass 2: the scan tag and the visit tag).
 */
export function gridGeometry(
  state: GridViewState,
  compact: boolean,
  available: number,
  levels: readonly number[],
  reserveTags = 0,
): GridGeometry {
  const rows = state.cells.length;
  const cols = state.cells[0]?.length ?? 0;
  const { C, G } = fitGridCell(cols, compact, available);
  const used = state.pointers.length ? Math.max(0, ...levels) + 1 : 0;
  const tagRows = Math.max(reserveTags, used);
  const lane = tagRows > 0 ? tagRows * GRID_TAG_STEP + 10 : 0;
  const headTop = lane;
  const cellTop = headTop + GRID_HEAD;
  const width = GRID_GUTTER + Math.max(0, cols * (C + G) - G);
  const cellsBottom = cellTop + Math.max(0, rows * (C + G) - G);
  const labelled = state.links.some((l) => l.label);
  const height = cellsBottom + 4 + (labelled ? GRID_LINK_LANE : 0);
  return {
    rows,
    cols,
    C,
    G,
    headTop,
    cellTop,
    cellLeft: GRID_GUTTER,
    width,
    height,
    tagRows,
    labelTop: cellsBottom + 8,
  };
}

export const cellLeft = (g: GridGeometry, c: number): number => g.cellLeft + c * (g.C + g.G);
export const cellTopOf = (g: GridGeometry, r: number): number => g.cellTop + r * (g.C + g.G);
export const colCenter = (g: GridGeometry, c: number): number => cellLeft(g, c) + g.C / 2;
export const rowCenter = (g: GridGeometry, r: number): number => cellTopOf(g, r) + g.C / 2;

/** Centre of cell `r,c`. */
export function cellCenter(g: GridGeometry, id: string): { x: number; y: number } {
  const [r, c] = id.split(',').map(Number) as [number, number];
  return { x: colCenter(g, c), y: rowCenter(g, r) };
}

/**
 * Where a tag sits: its centre is clamped so the chip stays inside the grid; `caret` is the shift (px) that moves the
 * caret back over the marked column.
 */
export function tagPlacement(
  g: GridGeometry,
  p: GridPointer,
  level: number,
): { x: number; top: number; caret: number } {
  const want = colCenter(g, p.c);
  const half = tagWidth(p.name) / 2;
  const x = g.width < 2 * half ? g.width / 2 : Math.min(Math.max(want, half), g.width - half);
  const top = g.headTop - 6 - (level + 1) * GRID_TAG_STEP + 2;
  return { x, top, caret: want - x };
}

/** Approximate width of a link label chip (11px mono, 8px side padding). */
export const linkLabelWidth = (text: string): number => Math.ceil(text.length * 6.7) + 18;

/**
 * Where a link label sits: in the lane under the cells, centred under the link's midpoint and clamped inside the
 * grid's width, so it never covers a cell value, an island number or a ring index.
 */
export function linkLabelPlacement(
  g: GridGeometry,
  from: string,
  to: string,
  text: string,
): { left: number; top: number } {
  const a = cellCenter(g, from);
  const b = cellCenter(g, to);
  const half = linkLabelWidth(text) / 2;
  const want = (a.x + b.x) / 2;
  const left = g.width < 2 * half ? g.width / 2 : Math.min(Math.max(want, half), g.width - half);
  return { left, top: g.labelTop };
}
