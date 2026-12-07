/**
 * Pointer-tag stacking shared by ArrayView, StringView and LinkedListView (VS-3). Tags stack by overlap, not only by
 * index: tags on one cell stack, and so do tags on neighbouring cells that would touch (P04 `left` / `right` side by
 * side at 375px). Like the range-label lane, a tag that would collide moves to the next free row; each tag takes the
 * lowest row that is free, in pointer order, so the first tag keeps row 0.
 */

/** Approximate pointer tag width: 12px mono glyphs (~7.3px) plus padding and border (viz.css `.viz-ptr`). */
export function tagWidth(name: string): number {
  return name.length * 7.3 + 20;
}

/** Breathing room kept between two tags on one row. */
const TAG_GAP = 2;

/**
 * Row of each pointer tag (0 = the row next to the cells). `centerOf` gives the x centre of the cell a pointer marks;
 * without it, tags stack only when they share an index.
 */
export function stackPointerTags(
  pointers: ReadonlyArray<{ name: string; index: number }>,
  centerOf?: (index: number) => number,
): number[] {
  const placed: Array<{ lo: number; hi: number; level: number; index: number }> = [];
  return pointers.map((p) => {
    const w = tagWidth(p.name);
    const c = centerOf ? centerOf(p.index) : 0;
    const lo = c - w / 2 - TAG_GAP;
    const hi = c + w / 2 + TAG_GAP;
    const hits = (q: (typeof placed)[number]) => (centerOf ? q.lo < hi && lo < q.hi : q.index === p.index);
    let level = 0;
    while (placed.some((q) => q.level === level && hits(q))) level++;
    placed.push({ lo, hi, level, index: p.index });
    return level;
  });
}
