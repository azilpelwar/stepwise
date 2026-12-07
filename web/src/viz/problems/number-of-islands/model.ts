/**
 * Number of Islands input and the helpers its explainer and tracers share: the grid input (rows as strings of
 * "0"/"1", the content format), the `grid` panel, cell labels that read without scenario names (EN-10: §9 gives none
 * for P08, D-028), the four neighbour directions in code order, and the islands of a grid (for the explainer).
 */
import {
  gridCellId,
  type GridCell,
  type GridLink,
  type GridPath,
  type GridPointer,
  type GridViewState,
} from '../../engine/schemas/grid';
import type { ProblemInput, VisualState } from '../../engine/types';

export type IslandsInput = { grid: string[] };

export function asIslands(input: ProblemInput): IslandsInput {
  const raw = input.grid;
  return { grid: Array.isArray(raw) ? raw.map((r) => String(r)) : [] };
}

export type Cell = readonly [r: number, c: number];

/** The order the code tries neighbours: down, up, right, left; with "(1, 0) below" and "below (0, 0)" wording. */
export const DIRECTIONS: ReadonlyArray<readonly [dr: number, dc: number, side: string, of: string]> = [
  [1, 0, 'below', 'below'],
  [-1, 0, 'above', 'above'],
  [0, 1, 'to the right', 'to the right of'],
  [0, -1, 'to the left', 'to the left of'],
];

export const isLand = (grid: readonly string[], r: number, c: number): boolean => grid[r]?.[c] === '1';
export const inside = (grid: readonly string[], r: number, c: number): boolean =>
  r >= 0 && r < grid.length && c >= 0 && c < (grid[0]?.length ?? 0);

/** "(1, 2)". */
export const at = (r: number, c: number): string => `(${r}, ${c})`;

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Islands in scan order (row by row), each a list of cells in flood order from its first cell (breadth first). */
export function islandsOf(grid: readonly string[]): Cell[][] {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const seen = new Set<string>();
  const out: Cell[][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isLand(grid, r, c) || seen.has(gridCellId(r, c))) continue;
      const cells: Cell[] = [[r, c]];
      seen.add(gridCellId(r, c));
      for (let k = 0; k < cells.length; k++) {
        const [cr, cc] = cells[k] as Cell;
        for (const [dr, dc] of DIRECTIONS) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (inside(grid, nr, nc) && isLand(grid, nr, nc) && !seen.has(gridCellId(nr, nc))) {
            seen.add(gridCellId(nr, nc));
            cells.push([nr, nc]);
          }
        }
      }
      out.push(cells);
    }
  }
  return out;
}

export type CellExtras = { state: VisualState; label?: number; ring?: number };

/** The `grid` panel: every cell's value and water flag from the input, state/label/ring from `cell`. */
export function gridPanel(
  grid: readonly string[],
  cell: (r: number, c: number) => CellExtras,
  extras: { pointers?: GridPointer[]; links?: GridLink[]; path?: GridPath } = {},
): GridViewState {
  const panel: GridViewState = {
    kind: 'grid',
    cells: grid.map((row, r) =>
      [...row].map((ch, c): GridCell => {
        const x = cell(r, c);
        const out: GridCell = { value: ch, state: x.state };
        if (ch !== '1') out.water = true;
        if (x.label !== undefined) out.label = x.label;
        if (x.ring !== undefined) out.ring = x.ring;
        return out;
      }),
    ),
    pointers: extras.pointers ?? [],
    links: extras.links ?? [],
  };
  if (extras.path && extras.path.cells.length > 0) panel.path = extras.path;
  return panel;
}

/** "[[1, 0], [0, 1]]" style value for the Variables panel. */
export const cellsJson = (cells: readonly Cell[]): number[][] => cells.map(([r, c]) => [r, c]);

/**
 * Deepest stack of `visit` calls the depth-first trace shows: calls on map cells, including the call on water or
 * already-marked land that returns at once (the trace shows it as a probe frame). Calls on cells outside the map
 * return before any marker line, so the trace never shows them and they are not counted. 0 when the map has no land.
 */
export function dfsPeakDepth(grid: readonly string[]): number {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const seen = new Set<string>();
  let peak = 0;
  const visit = (r: number, c: number, depth: number) => {
    if (!inside(grid, r, c)) return;
    peak = Math.max(peak, depth);
    if (!isLand(grid, r, c) || seen.has(gridCellId(r, c))) return;
    seen.add(gridCellId(r, c));
    for (const [dr, dc] of DIRECTIONS) visit(r + dr, c + dc, depth + 1);
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) if (isLand(grid, r, c) && !seen.has(gridCellId(r, c))) visit(r, c, 1);
  return peak;
}
