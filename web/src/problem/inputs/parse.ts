/**
 * Custom input parsing per `io` type (§7.5): text → value, or a format message. Range and problem guarantees
 * are checked afterwards by the problem module's `inputs.validate` (EN-21) with the §9 messages.
 */
import type { Json } from '@/viz/engine/types';

export const INPUT_TYPES = ['int', 'int[]', 'string', 'int[][]', 'grid', 'tree', 'list'] as const;
export type InputType = (typeof INPUT_TYPES)[number];

export type Parsed = { ok: true; value: Json } | { ok: false; error: string };

const INT = /^[-−]?\d{1,9}$/;
const toInt = (s: string) => Number(s.replace('−', '-'));

export const FORMAT = {
  int: 'Use a whole number.',
  intList: 'Use whole numbers separated by commas.',
  pairs: 'Fill both numbers in every row with whole numbers.',
  tree: 'Use a level-order list like [5, 3, 8, null, 4].',
  grid: 'Use a grid of 0s and 1s.',
} as const;

export function parseInt1(text: string): Parsed {
  const t = text.trim();
  return INT.test(t) ? { ok: true, value: toInt(t) } : { ok: false, error: FORMAT.int };
}

/** "3, 8, 11, 5" (brackets optional, empty allowed) → [3, 8, 11, 5]. */
export function parseIntList(text: string): Parsed {
  const t = text.trim().replace(/^\[/, '').replace(/\]$/, '').trim();
  if (t === '') return { ok: true, value: [] };
  const parts = t.split(',').map((s) => s.trim());
  if (parts.some((p) => !INT.test(p))) return { ok: false, error: FORMAT.intList };
  return { ok: true, value: parts.map(toInt) };
}

/** Level-order tree "[5,3,8,null,4]" → (number | null)[]. */
export function parseTree(text: string): Parsed {
  const t = text.trim().replace(/^\[/, '').replace(/\]$/, '').trim();
  if (t === '') return { ok: true, value: [] };
  const parts = t.split(',').map((s) => s.trim());
  if (parts.some((p) => p !== 'null' && !INT.test(p))) return { ok: false, error: FORMAT.tree };
  const values = parts.map((p) => (p === 'null' ? null : toInt(p)));
  if (values[0] === null) return { ok: false, error: FORMAT.tree };
  return { ok: true, value: values };
}

export function parseString(text: string): Parsed {
  return { ok: true, value: text };
}

/** Rows of two number fields → [[a, b], …]. */
export function parsePairs(rows: ReadonlyArray<readonly [string, string]>): Parsed {
  const out: number[][] = [];
  for (const [a, b] of rows) {
    if (!INT.test(a.trim()) || !INT.test(b.trim())) return { ok: false, error: FORMAT.pairs };
    out.push([toInt(a.trim()), toInt(b.trim())]);
  }
  return { ok: true, value: out };
}

/** Grid of 0/1 → rows as strings ("11000"), the content format (§9 P08). */
export function gridValue(cells: ReadonlyArray<ReadonlyArray<0 | 1>>): Json {
  return cells.map((r) => r.join(''));
}

export function gridFromValue(value: Json | undefined): Array<Array<0 | 1>> {
  if (!Array.isArray(value)) return [[0]];
  const rows = value.map((r) =>
    typeof r === 'string'
      ? [...r].map((c) => (c === '1' ? 1 : 0))
      : Array.isArray(r)
        ? r.map((c) => (c === 1 || c === '1' ? 1 : 0))
        : [],
  ) as Array<Array<0 | 1>>;
  return rows.length && rows[0]!.length ? rows : [[0]];
}

/** Text shown in a text editor for a value (custom form defaults to the current example). */
export function textOf(type: InputType, value: Json | undefined): string {
  if (value === undefined || value === null) return '';
  if (type === 'string') return typeof value === 'string' ? value : '';
  if (type === 'int') return String(value);
  if (type === 'tree')
    return Array.isArray(value) ? `[${value.map((v) => (v === null ? 'null' : String(v))).join(', ')}]` : '';
  if (Array.isArray(value)) return value.map(String).join(', ');
  return String(value);
}

export function pairsOf(value: Json | undefined): Array<[string, string]> {
  if (!Array.isArray(value)) return [];
  return value.map((r) => (Array.isArray(r) ? [String(r[0] ?? ''), String(r[1] ?? '')] : ['', '']));
}

export function isInputType(t: string): t is InputType {
  return (INPUT_TYPES as readonly string[]).includes(t);
}
