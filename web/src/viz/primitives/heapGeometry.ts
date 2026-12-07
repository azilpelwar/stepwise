/** HeapView geometry (VS-22, VS-51): node centres of the implicit tree and the array form's cell positions. */
import { cellGeometry } from './motion';

/** Tree geometry in px: node diameter (VS-51), slot width per bottom-level node, level height, room above the root. */
export const HEAP_TREE = { node: 40, slot: 50, level: 58, top: 50 } as const;
/** Gap between the tree and the array form. */
const ARRAY_GAP = 26;

export type Point = { x: number; y: number };

export function heapLevel(i: number): number {
  return Math.floor(Math.log2(i + 1));
}

/** Tree geometry for `slots` places: width, depth and the centre of node `i`. */
export function heapGeometry(slots: number, compact: boolean) {
  const n = Math.max(1, slots);
  const depth = heapLevel(n - 1) + 1;
  const treeW = 2 ** (depth - 1) * HEAP_TREE.slot;
  const { C, G } = cellGeometry(compact);
  const arrayW = n * C + (n - 1) * G;
  const width = Math.max(treeW, arrayW);
  const treeX = (width - treeW) / 2;
  const treeH = HEAP_TREE.top + (depth - 1) * HEAP_TREE.level + HEAP_TREE.node;
  const arrayTop = treeH + ARRAY_GAP;
  const arrayX = (width - arrayW) / 2;
  const node = (i: number): Point => {
    const d = heapLevel(i);
    const p = i - (2 ** d - 1);
    const span = treeW / 2 ** d;
    return { x: treeX + (p + 0.5) * span, y: HEAP_TREE.top + d * HEAP_TREE.level + HEAP_TREE.node / 2 };
  };
  const cell = (i: number): Point => ({ x: arrayX + i * (C + G), y: arrayTop });
  return { n, depth, width, height: arrayTop + C + 22, C, node, cell, rootTop: HEAP_TREE.top };
}

