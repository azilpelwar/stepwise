/**
 * Independent Invert Binary Tree reference (EN-22): build real linked tree nodes from the level-order array, mirror
 * them with an explicit stack (pre-order, swap then descend), and read the level order back. Shares no code with
 * the tracers.
 */
import type { Reference } from '../../engine/types';

type Node = { val: number; left: Node | null; right: Node | null };

function build(values: ReadonlyArray<number | null>): Node | null {
  if (values.length === 0 || values[0] === null || values[0] === undefined) return null;
  const root: Node = { val: values[0], left: null, right: null };
  const pending: Node[] = [root];
  let i = 1;
  while (pending.length > 0 && i < values.length) {
    const node = pending.shift() as Node;
    const a = values[i++];
    if (a !== null && a !== undefined) pending.push((node.left = { val: a, left: null, right: null }));
    const b = i < values.length ? values[i++] : null;
    if (b !== null && b !== undefined) pending.push((node.right = { val: b, left: null, right: null }));
  }
  return root;
}

export const referenceInvert: Reference = (input) => {
  const root = build((input.root as Array<number | null> | undefined) ?? []);
  const stack: Array<Node | null> = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node) continue;
    const tmp = node.left;
    node.left = node.right;
    node.right = tmp;
    stack.push(node.left, node.right);
  }
  const out: Array<number | null> = [];
  const level: Array<Node | null> = root ? [root] : [];
  for (let k = 0; k < level.length; k++) {
    const node = level[k] ?? null;
    out.push(node ? node.val : null);
    if (node) level.push(node.left, node.right);
  }
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
};
