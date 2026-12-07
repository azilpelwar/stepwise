/**
 * Independent Reverse Linked List reference (EN-22): build real linked nodes from the array, reverse them with an
 * explicit stack of nodes, and read the values back. Shares no code with the tracers.
 */
import type { Reference } from '../../engine/types';

type Node = { val: number; next: Node | null };

export const referenceReverse: Reference = (input) => {
  const values = (input.head as number[] | undefined) ?? [];
  let head: Node | null = null;
  for (let k = values.length - 1; k >= 0; k--) head = { val: values[k] as number, next: head };
  const stack: Node[] = [];
  for (let node = head; node !== null; node = node.next) stack.push(node);
  const out: number[] = [];
  while (stack.length > 0) out.push((stack.pop() as Node).val);
  return out;
};
