/**
 * Tidy layout for RecursionTreeView (VS-20): a contour-based (Reingold–Tilford style) layout in slot units. Each
 * subtree is packed as close to its left sibling as the two contours allow, level by level, and a parent sits
 * centred over its first and last child. Hidden (not yet called) nodes take part, so positions never change while
 * the tree fills in.
 */
export type TreeNodeLike = { id: string; parent: string | null };

export type TreeLayout = {
  /** x in slot units (leftmost node at 0) and depth, by node id. */
  pos: Map<string, { x: number; depth: number }>;
  width: number;
  depth: number;
};

type Contour = { l: number[]; r: number[] };

export function tidyLayout(nodes: readonly TreeNodeLike[]): TreeLayout {
  const children = new Map<string, string[]>();
  let root: string | null = null;
  for (const n of nodes) {
    if (n.parent === null) root ??= n.id;
    else {
      const list = children.get(n.parent) ?? [];
      list.push(n.id);
      children.set(n.parent, list);
    }
  }
  const pos = new Map<string, { x: number; depth: number }>();
  if (root === null) return { pos, width: 0, depth: 0 };

  const offset = new Map<string, number>();
  const place = (id: string): Contour => {
    const kids = children.get(id) ?? [];
    if (kids.length === 0) return { l: [0], r: [0] };
    const acc: Contour = { l: [], r: [] };
    const offs: number[] = [];
    kids.forEach((kid, i) => {
      const c = place(kid);
      let shift = 0;
      if (i > 0) {
        for (let d = 0; d < Math.min(acc.r.length, c.l.length); d++) shift = Math.max(shift, acc.r[d]! - c.l[d]! + 1);
      }
      offs.push(shift);
      c.l.forEach((v, d) => {
        acc.l[d] = d < acc.l.length && acc.l[d] !== undefined ? Math.min(acc.l[d]!, v + shift) : v + shift;
      });
      c.r.forEach((v, d) => {
        acc.r[d] = d < acc.r.length && acc.r[d] !== undefined ? Math.max(acc.r[d]!, v + shift) : v + shift;
      });
    });
    const mid = (offs[0]! + offs[offs.length - 1]!) / 2;
    kids.forEach((kid, i) => offset.set(kid, offs[i]! - mid));
    return { l: [0, ...acc.l.map((v) => v - mid)], r: [0, ...acc.r.map((v) => v - mid)] };
  };
  const contour = place(root);
  const min = Math.min(...contour.l);
  const max = Math.max(...contour.r);

  const walk = (id: string, x: number, depth: number) => {
    pos.set(id, { x: x - min, depth });
    for (const kid of children.get(id) ?? []) walk(kid, x + (offset.get(kid) ?? 0), depth + 1);
  };
  walk(root, 0, 0);
  return { pos, width: max - min + 1, depth: contour.l.length };
}
