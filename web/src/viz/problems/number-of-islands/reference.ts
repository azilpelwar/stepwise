/**
 * Independent Number of Islands reference (EN-22): union-find over the land cells (join each land cell with the land
 * to its right and below), then count the distinct roots. Shares no code with the tracers or the model.
 */
import type { Reference } from '../../engine/types';

export const referenceIslands: Reference = (input) => {
  const grid = Array.isArray(input.grid) ? (input.grid as unknown[]).map(String) : [];
  const rows = grid.length;
  const cols = rows > 0 ? (grid[0] as string).length : 0;
  const parent = Array.from({ length: rows * cols }, (_, k) => k);
  const find = (k: number): number => {
    let x = k;
    while (parent[x] !== x) {
      parent[x] = parent[parent[x] as number] as number;
      x = parent[x] as number;
    }
    return x;
  };
  const land = (r: number, c: number) => r < rows && c < cols && (grid[r] as string)[c] === '1';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!land(r, c)) continue;
      for (const [nr, nc] of [
        [r, c + 1],
        [r + 1, c],
      ] as const)
        if (land(nr, nc)) parent[find(r * cols + c)] = find(nr * cols + nc);
    }
  }
  const roots = new Set<number>();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (land(r, c)) roots.add(find(r * cols + c));
  return roots.size;
};
