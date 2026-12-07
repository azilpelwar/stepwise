import type { PanelState } from '../engine/types';
import type { BucketViewState } from '../engine/schemas/bucket';
import type { DPTableViewState } from '../engine/schemas/dp';
import type { HeapViewState } from '../engine/schemas/heap';
import type { RecursionTreeViewState } from '../engine/schemas/rtree';
import type { SeriesViewState } from '../engine/schemas/series';
import type { StackViewState } from '../engine/schemas/stack';
import type { StringViewState } from '../engine/schemas/string';
import { describeCalls } from './callStackDescribe';
import { formatValue } from './format';
import { describeList } from './listGeometry';
import { describeQueue } from './queueDescribe';
import { describeGrid } from './gridDescribe';
import { describeGraph } from './graphGeometry';
import { describeTree } from './treeGeometry';
import { describeTimeline } from './timelineDescribe';

const pointerBound = (index: number, length: number) =>
  index === -1 ? ' (before start)' : index === length ? ' (past end)' : '';

function describeString(id: string, state: PanelState): string[] {
  const s = state as StringViewState;
  const cells = (s.cells ?? []).filter((c) => !c.exit);
  const parts = [`${id} = ${JSON.stringify(cells.map((c) => c.value).join(''))}`];
  for (const p of s.pointers ?? [])
    parts.push(`${p.name} = ${p.index}${pointerBound(p.index, (s.cells ?? []).length)}`);
  return parts;
}

function describeStack(id: string, state: PanelState): string[] {
  const items = ((state as StackViewState).items ?? []).filter((i) => !i.exit);
  if (items.length === 0) return [`${id}: empty`];
  return [`${id}: ${items.map((i) => formatValue(i.value)).join(', ')} (top)`];
}

function describeSeries(id: string, state: PanelState): string[] {
  const s = state as SeriesViewState;
  const points = s.points ?? [];
  const parts = [`${id} = ${formatValue(points.map((p) => p.value))}`];
  for (const p of s.pointers ?? []) parts.push(`${p.name} = ${p.index}${pointerBound(p.index, points.length)}`);
  for (const l of s.lines ?? []) parts.push(`${l.label ?? l.id} = ${l.value}`);
  for (const b of s.brackets ?? []) parts.push(`${b.label} from ${b.from} to ${b.to}`);
  return parts;
}

export function describeDp(id: string, state: PanelState): string[] {
  const s = state as DPTableViewState;
  const rows = s.rows ?? [];
  const cell = (v: unknown) => (v === null || v === undefined ? '_' : formatValue(v as never));
  const parts =
    rows.length <= 1
      ? [`${id} = [${(rows[0]?.cells ?? []).map((c) => cell(c.value)).join(', ')}]`]
      : [
          `${id}: ${rows.map((r, k) => `${r.label || `row ${k}`} [${r.cells.map((c) => cell(c.value)).join(', ')}]`).join('; ')}`,
        ];
  for (const t of s.tags ?? []) parts.push(`${t.name} = ${t.col}`);
  for (const p of s.paths ?? []) if (p.label) parts.push(p.label);
  return parts;
}

function describeRtree(id: string, state: PanelState): string[] {
  const s = state as RecursionTreeViewState;
  const nodes = (s.nodes ?? []).filter((n) => !n.hidden);
  if (nodes.length === 0) return [`${id}: no calls yet`];
  const returned = nodes.filter((n) => n.value !== null && n.value !== undefined).length;
  const memo = nodes.filter((n) => n.memo).length;
  const active = nodes.filter((n) => n.state === 'active' || n.state === 'compare').map((n) => `${s.fn}(${n.label})`);
  return [
    `${id}: ${nodes.length} ${nodes.length === 1 ? 'call' : 'calls'}, ${returned} returned${memo ? `, ${memo} from memo` : ''}${
      active.length ? `, at ${active.join(', ')}` : ''
    }`,
  ];
}

function describeHeap(id: string, state: PanelState): string[] {
  const s = state as HeapViewState;
  const item = (i: { value: unknown; sub?: unknown }) =>
    `${formatValue(i.value as never)}${i.sub !== undefined && i.sub !== null ? ` (${formatValue(i.sub as never)})` : ''}`;
  const items = s.items ?? [];
  const parts = [items.length === 0 ? `${id}: empty` : `${id}: ${items.map(item).join(', ')} (root first)`];
  if (s.limit !== undefined) parts.push(`size ${items.length} of at most ${s.limit}`);
  if (s.evicted) parts.push(`evicted ${item(s.evicted)}`);
  return parts;
}

function describeBucket(id: string, state: PanelState): string[] {
  const s = state as BucketViewState;
  const bins = (s.bins ?? []).filter((b) => b.items.length > 0);
  const parts = [
    bins.length === 0
      ? `${id}: all empty`
      : `${id}: ${bins.map((b) => `${b.label} [${b.items.map((i) => formatValue(i.value as never)).join(', ')}]`).join('; ')}`,
  ];
  for (const p of s.pointers ?? []) parts.push(`${p.name} at ${s.bins?.[p.index]?.label ?? p.index}`);
  return parts;
}

/** A panel kind's text for the frame description (NFR-2): one or more short "name = value" parts. */
export type PanelDescriber = (id: string, state: PanelState) => string[];

/**
 * Describers for panel kinds this file does not know, e.g. problem-scoped kinds (P11 `lcs-strings`), registered by the
 * module that registers the kind's schema and view.
 */
const describers = new Map<string, PanelDescriber>();

export function registerPanelDescriber(kind: string, fn: PanelDescriber): void {
  describers.set(kind, fn);
}

/**
 * NFR-2 label: the narration, then each panel's values and pointers, as the prototype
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
    } else if (state.kind === 'string') {
      parts.push(...describeString(id, state));
    } else if (state.kind === 'stack') {
      parts.push(...describeStack(id, state));
    } else if (state.kind === 'series') {
      parts.push(...describeSeries(id, state));
    } else if (state.kind === 'list') {
      parts.push(...describeList(id, state));
    } else if (state.kind === 'calls') {
      parts.push(...describeCalls(id, state));
    } else if (state.kind === 'dp') {
      parts.push(...describeDp(id, state));
    } else if (state.kind === 'rtree') {
      parts.push(...describeRtree(id, state));
    } else if (state.kind === 'tree') {
      parts.push(...describeTree(id, state));
    } else if (state.kind === 'graph') {
      parts.push(...describeGraph(id, state));
    } else if (state.kind === 'grid') {
      parts.push(...describeGrid(id, state));
    } else if (state.kind === 'queue') {
      parts.push(...describeQueue(id, state));
    } else if (state.kind === 'timeline') {
      parts.push(...describeTimeline(id, state));
    } else if (state.kind === 'heap') {
      parts.push(...describeHeap(id, state));
    } else if (state.kind === 'bucket') {
      parts.push(...describeBucket(id, state));
    } else {
      const fn = describers.get(state.kind);
      if (fn) parts.push(...fn(id, state));
    }
  }
  const tail = parts.length ? ` ${parts.join(', ')}.` : '';
  return `${narration}${tail}`.trim();
}
