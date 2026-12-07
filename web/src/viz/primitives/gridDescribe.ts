/** NFR-2 description of a grid panel (VS-17). */
import type { GridViewState } from '../engine/schemas/grid';
import type { PanelState } from '../engine/types';
import { formatValue } from './format';

/**
 * "grid: 4 × 5, rows 11000 / 11010 / 00100 / 00011, labelled 1: 4 cells, 2: 1 cell, (r, c) = (1, 2)". Rows read as
 * their values joined; labelled cells are counted per label.
 */
export function describeGrid(id: string, state: PanelState): string[] {
  const s = state as GridViewState;
  const cells = s.cells ?? [];
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  if (rows === 0 || cols === 0) return [`${id}: empty`];
  const parts = [
    `${id}: ${rows} × ${cols}, rows ${cells.map((row) => row.map((c) => formatValue(c.value)).join('')).join(' / ')}`,
  ];
  const byLabel = new Map<string, number>();
  for (const row of cells)
    for (const c of row)
      if (c.label !== undefined) byLabel.set(String(c.label), (byLabel.get(String(c.label)) ?? 0) + 1);
  if (byLabel.size > 0) {
    parts.push(`labelled ${[...byLabel].map(([l, n]) => `${l}: ${n} ${n === 1 ? 'cell' : 'cells'}`).join(', ')}`);
  }
  for (const p of s.pointers ?? []) parts.push(`${p.name} = (${p.r}, ${p.c})`);
  return parts;
}
