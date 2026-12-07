/**
 * The call tree of `climb(k)` shared by the recursion and memo tracers. The whole tree is planned first (pure), so
 * every frame can carry it in full: calls not made yet are `hidden` and only hold their place in the layout.
 */
import type { RecursionTreeViewState, RTreeNode } from '../../engine/schemas/rtree';
import type { VisualState } from '../../engine/types';

export type Call = { id: string; parent: string | null; k: number; kind: 'base' | 'combine' | 'memo' };

/** Calls in the order they happen. With `memo`, a repeated k is a memo hit (no children) and k ≤ 2 is stored too. */
export function planCalls(n: number, memo: boolean): Call[] {
  const calls: Call[] = [];
  const known = new Set<number>();
  const visit = (k: number, parent: string | null) => {
    const id = `c${calls.length}`;
    const call: Call = { id, parent, k, kind: 'base' };
    calls.push(call);
    if (memo && known.has(k)) {
      call.kind = 'memo';
      return;
    }
    if (k > 2) {
      call.kind = 'combine';
      visit(k - 1, id);
      visit(k - 2, id);
    }
    if (memo) known.add(k);
  };
  visit(n, null);
  return calls;
}

const LETTERS = 'ABCDEFGH';

export class CallTree {
  readonly calls: Call[];
  private readonly byId: Map<string, Call>;
  /** Calls made so far (a prefix of `calls`). */
  made = 0;
  readonly values = new Map<string, number>();

  constructor(calls: Call[]) {
    this.calls = calls;
    this.byId = new Map(calls.map((c) => [c.id, c]));
  }

  call(id: string): Call {
    return this.byId.get(id) as Call;
  }

  /** k values solved by a full (non-memo) call that is already visible before call index `upTo`. */
  seenBefore(index: number): boolean {
    const k = this.calls[index]!.k;
    return this.calls.slice(0, index).some((c) => c.k === k && c.kind !== 'memo');
  }

  /**
   * Faint group letters for identical subtrees (VS-20): a subproblem k made by 2+ visible calls gets one letter,
   * placed on the outermost such subtrees only (no marked ancestor), so outlines never nest.
   */
  private groups(): Map<string, string> {
    const count = new Map<number, number>();
    const order: number[] = [];
    for (const c of this.calls.slice(0, this.made)) {
      if (c.kind === 'memo') continue;
      const seen = (count.get(c.k) ?? 0) + 1;
      count.set(c.k, seen);
      if (seen === 2) order.push(c.k);
    }
    const repeated = new Set(order);
    const marked = new Map<string, number>();
    for (const c of this.calls.slice(0, this.made)) {
      if (!repeated.has(c.k) || c.kind === 'memo') continue;
      let p = c.parent;
      let inside = false;
      while (p) {
        if (marked.has(p)) inside = true;
        p = this.call(p).parent;
      }
      if (!inside) marked.set(c.id, c.k);
    }
    // Letters only for the subproblems that are outlined, in the order they first repeated.
    const shown = new Set(marked.values());
    const letterOf = new Map(
      order
        .filter((k) => shown.has(k))
        .slice(0, LETTERS.length)
        .map((k, i) => [k, LETTERS[i]!] as const),
    );
    const out = new Map<string, string>();
    for (const [id, k] of marked) {
      const letter = letterOf.get(k);
      if (letter) out.set(id, letter);
    }
    return out;
  }

  panel(opts: {
    fn: string;
    active?: string | null;
    stack?: readonly string[];
    groups?: boolean;
    rootFound?: boolean;
    compare?: string;
  }): RecursionTreeViewState {
    const stack = new Set(opts.stack ?? []);
    const groups = opts.groups ? this.groups() : new Map<string, string>();
    const nodes: RTreeNode[] = this.calls.map((c, i) => {
      const hidden = i >= this.made;
      const value = this.values.get(c.id);
      let state: VisualState = 'default';
      if (!hidden) {
        if (c.id === opts.active) state = 'active';
        else if (opts.rootFound && c.parent === null) state = 'found';
        else if (c.id === opts.compare) state = 'compare';
        else if (stack.has(c.id)) state = 'range';
        else if (value !== undefined) state = 'done';
      }
      const node: RTreeNode = { id: c.id, parent: c.parent, label: String(c.k), state };
      if (hidden) node.hidden = true;
      if (!hidden && value !== undefined) node.value = value;
      if (!hidden && c.kind === 'memo' && value !== undefined) node.memo = true;
      const g = groups.get(c.id);
      if (g) node.group = g;
      return node;
    });
    return { kind: 'rtree', fn: opts.fn, nodes };
  }
}
