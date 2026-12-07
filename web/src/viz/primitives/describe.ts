import type { PanelState } from '../engine/types';
import { formatValue } from './format';

/**
 * NFR-2 label: the narration, then each array-like panel's values and pointers, as the prototype
 * ("… nums = [3, 8, 11, 5], i = 1.").
 */
export function describeFrame(narration: string, panels: Record<string, PanelState>): string {
  const parts: string[] = [];
  for (const [id, state] of Object.entries(panels)) {
    if (state.kind === 'array') {
      const cells = (state.cells as Array<{ value: string | number }> | undefined) ?? [];
      parts.push(`${id} = ${formatValue(cells.map((c) => c.value))}`);
      const pointers = (state.pointers as Array<{ name: string; index: number }> | undefined) ?? [];
      for (const p of pointers) {
        const bound = p.index === -1 ? ' (before start)' : p.index === cells.length ? ' (past end)' : '';
        parts.push(`${p.name} = ${p.index}${bound}`);
      }
    } else if (state.kind === 'hashmap') {
      const rows = (state.rows as Array<{ key: string | number; value?: string | number }> | undefined) ?? [];
      const body = rows.map((r) => (r.value === undefined ? String(r.key) : `${r.key}: ${r.value}`)).join(', ');
      parts.push(`${id} = {${body}}`);
    } else if (state.kind === 'pairgrid') {
      const cells = (state.cells as unknown[] | undefined) ?? [];
      const n = typeof state.n === 'number' ? state.n : 0;
      parts.push(`${cells.length} of ${n < 2 ? 0 : (n * (n - 1)) / 2} pairs checked`);
    }
  }
  const tail = parts.length ? ` ${parts.join(', ')}.` : '';
  return `${narration}${tail}`.trim();
}
