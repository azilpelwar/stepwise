/** Formatting of JSON values for the visualization, matching the prototype (`[1, 3]`, `{3: 0, 8: 1}`). */
import { pairTotal } from '../engine/schemas/pairgrid';
import type { Json } from '../engine/types';

export function formatValue(value: Json | undefined): string {
  if (value === undefined) return '—';
  if (value === null) return 'null';
  if (Array.isArray(value)) return `[${value.map((v) => formatValue(v)).join(', ')}]`;
  if (typeof value === 'object') {
    return `{${Object.entries(value)
      .map(([k, v]) => `${k}: ${formatValue(v)}`)
      .join(', ')}}`;
  }
  return String(value);
}

/** `rejected` result: false, −1, null and empty lists/strings/objects (VS-27). */
export function isEmptyResult(value: Json | undefined): boolean {
  if (value === undefined || value === null || value === false || value === -1 || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') return Object.keys(value).length === 0;
  return false;
}

/** FR-39: values over 60 characters are cut to 59 + "…"; the full value goes in a tooltip. */
export const VALUE_MAX = 60;

export function truncateValue(text: string, max = VALUE_MAX): { text: string; truncated: boolean } {
  return text.length > max ? { text: `${text.slice(0, max - 1)}…`, truncated: true } : { text, truncated: false };
}

/** VS-25: "k of n pairs checked". */
export function pairsCheckedLabel(state: { n: number; cells: readonly unknown[] }): string {
  return `${state.cells.length} of ${pairTotal(state.n)} pairs checked`;
}

export function isNegative(value: string | number): boolean {
  return typeof value === 'number' ? value < 0 : /^[-−]\d/.test(value);
}

/** D-025: comparison bar label "<approach> · <n> <unit>". */
export function comparisonLabel(side: { approach: string; value: number; unit: string }): string {
  return `${side.approach} · ${side.value} ${side.unit}`;
}

/** FR-39: names whose value differs from the previous frame (none on the first frame). */
export function changedNames(
  vars: ReadonlyArray<readonly [string, Json]>,
  previous: ReadonlyArray<readonly [string, Json]> | null | undefined,
): Set<string> {
  const out = new Set<string>();
  if (!previous) return out;
  const prev = new Map(previous.map(([k, v]) => [k, formatValue(v)]));
  for (const [k, v] of vars) if (prev.get(k) !== formatValue(v)) out.add(k);
  return out;
}
