/**
 * LinkedListView geometry (VS-14, VS-51, VS-55): node / null-slot positions, pointer slots and arrow paths, plus the
 * NFR-2 description of a list panel.
 */
import type { LinkedListViewState } from '../engine/schemas/list';
import type { PanelState } from '../engine/types';
import { POINTER_STEP } from './arrayGeometry';
import { formatValue } from './format';
import { RANGE_LANE } from './rangeLane';

export type ListGeometry = {
  /** Node box size, gap between slots, null slot width. */
  C: number;
  G: number;
  NW: number;
  offset: number;
  nodeTop: number;
  ptrTop: number;
  height: number;
  width: number;
  named: boolean;
};

/** VS-51/VS-55: 40px nodes (tree/graph node size) so 8 nodes and both null slots fit a 1024px page; 34px compact. */
export function listGeometry(state: LinkedListViewState, compact: boolean, levels: readonly number[], rangeLane = false): ListGeometry {
  const C = compact ? 34 : 40;
  const G = compact ? 10 : 14;
  const NW = compact ? 30 : 34;
  const n = state.nodes.length;
  const extra = Math.max(0, ...levels) * POINTER_STEP;
  const ptrTop = 4 + extra;
  // `rangeLane`: room for a range label ("reversed") between the pointer tags and the nodes (see rangeLane.ts).
  const nodeTop = ptrTop + 26 + 22 + (rangeLane ? RANGE_LANE : 0);
  const named = state.nodes.some((x) => x.name);
  const offset = state.nullStart ? NW + G : 0;
  const body = n === 0 ? 64 : n * (C + G);
  return {
    C,
    G,
    NW,
    offset,
    nodeTop,
    ptrTop,
    height: nodeTop + C + 30 + (named ? 21 : 0),
    width: offset + body + NW,
    named,
  };
}

export function nodeX(g: ListGeometry, index: number): number {
  return g.offset + index * (g.C + g.G);
}

/** Left edge of the end terminal. */
export function endX(g: ListGeometry, n: number): number {
  return g.offset + (n === 0 ? 64 + g.G : n * (g.C + g.G));
}

/** Horizontal centre of a pointer slot: −1 start null, n end null, else a node. */
export function slotCenter(g: ListGeometry, index: number, n: number): number {
  if (index <= -1) return g.NW / 2;
  if (index >= n) return endX(g, n) + g.NW / 2;
  return nodeX(g, index) + g.C / 2;
}

export type Target = { kind: 'node'; index: number } | { kind: 'start' } | { kind: 'end' } | { kind: 'below' };

/** SVG path of one arrow (curve + arrowhead in one path so `connect` draws both, source → target). */
export function arrowPath(g: ListGeometry, n: number, from: number, to: Target): string {
  const cx = nodeX(g, from) + g.C / 2;
  const top = g.nodeTop - 1;
  const bottom = g.nodeTop + g.C + 1;
  if (to.kind === 'below') {
    const y2 = bottom + 14;
    return `M${cx} ${bottom} L${cx} ${y2} M${cx - 4} ${y2 - 6} L${cx} ${y2} L${cx + 4} ${y2 - 6}`;
  }
  const targetCenter =
    to.kind === 'node' ? nodeX(g, to.index) + g.C / 2 : to.kind === 'start' ? g.NW / 2 : endX(g, n) + g.NW / 2;
  const right = targetCenter > cx;
  const span = Math.max(1, Math.round(Math.abs(targetCenter - cx) / (g.C + g.G)));
  const h = Math.min(40, 14 + (span - 1) * 8);
  const q = g.C / 4;
  if (right) {
    const x1 = cx + q;
    const x2 = targetCenter - (to.kind === 'node' ? q : 0);
    const y2 = to.kind === 'node' ? top : g.nodeTop + g.C / 2 - 12;
    return `M${x1} ${top} C${x1} ${top - h},${x2} ${top - h},${x2} ${y2} M${x2 - 4} ${y2 - 6} L${x2} ${y2} L${x2 + 4} ${y2 - 6}`;
  }
  const x1 = cx - q;
  const x2 = targetCenter + (to.kind === 'node' ? q : 0);
  const y2 = to.kind === 'node' ? bottom : g.nodeTop + g.C / 2 + 12;
  return `M${x1} ${bottom} C${x1} ${bottom + h},${x2} ${bottom + h},${x2} ${y2} M${x2 - 4} ${y2 + 6} L${x2} ${y2} L${x2 + 4} ${y2 + 6}`;
}

/** NFR-2 text for a list panel: "head = 1 → 2 → 3 → null, curr = 2". */
export function describeList(id: string, state: PanelState): string[] {
  const s = state as LinkedListViewState;
  const nodes = s.nodes ?? [];
  const byId = new Map(nodes.map((x) => [x.id, x]));
  const parts = [`${id}: ${nodes.length === 0 ? 'empty' : nodes.map((x) => `${formatValue(x.value)} → ${x.next === null ? 'null' : formatValue(byId.get(x.next)?.value ?? '?')}`).join(', ')}`];
  for (const p of s.pointers ?? []) {
    const at = p.index < 0 || p.index >= nodes.length ? 'null' : formatValue(nodes[p.index]?.value ?? null);
    parts.push(`${p.name} = ${at}`);
  }
  return parts;
}

/** Approximate pointer tag width: 12px mono glyphs (~7.3px) plus padding and border. */
export function tagWidth(name: string): number {
  return name.length * 7.3 + 20;
}

/**
 * Pointer stacking (VS-3) by overlap, not only by index: tags on one node stack, and so do tags on neighbouring
 * nodes that would touch (e.g. `head` and `newHead` side by side). Each tag takes the lowest level that is free.
 */
export function listPointerLevels(pointers: ReadonlyArray<{ name: string; index: number }>, centerOf: (index: number) => number): number[] {
  const placed: Array<{ lo: number; hi: number; level: number }> = [];
  return pointers.map((p) => {
    const w = tagWidth(p.name);
    const c = centerOf(p.index);
    const lo = c - w / 2 - 2;
    const hi = c + w / 2 + 2;
    let level = 0;
    while (placed.some((q) => q.level === level && q.lo < hi && lo < q.hi)) level++;
    placed.push({ lo, hi, level });
    return level;
  });
}
