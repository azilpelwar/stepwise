/**
 * Invert Binary Tree custom input (D-007, §9 P07 "Limits: 0–15 nodes, values 0…99, level-order input", EN-21).
 * §9 names no further guarantee; the messages follow Two Sum's wording (D-039) and the tree editor's format line.
 * A level-order list gives each node, in order, the next two entries as its children; an entry with no node left to
 * hang under has no parent and is rejected (trailing nulls are fine).
 */
import { mulberry32, randInt, type Rng } from '../../engine/random';
import type { ProblemInput } from '../../engine/types';
import type { ProblemInputs } from '../types';

export const LIMITS = {
  root: { minLength: 0, maxLength: 15, min: 0, max: 99 },
} as const;

export const MESSAGES = {
  rootFormat: 'Use a level-order list like [5, 3, 8, null, 4].',
  rootSize: 'Use 0 to 15 nodes.',
  rootRange: 'Each value must be between 0 and 99.',
  rootShape: 'Every value after the root needs a node above it: there are more values than free child spots.',
} as const;

/** 15 nodes take at most 1 + 2 × 15 entries (every node lists two children, null or not). */
const MAX_ENTRIES = 1 + 2 * LIMITS.root.maxLength;

const isEntry = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isInteger(v));

/** Entries consumed by LeetCode's level-order build; values after that have no parent. */
function orphanAt(values: ReadonlyArray<number | null>): number {
  if (values.length === 0) return -1;
  let open = 1; // nodes still waiting for their two children (the root)
  let i = 1;
  while (open > 0 && i < values.length) {
    open--;
    for (let k = 0; k < 2 && i < values.length; k++, i++) if (values[i] !== null) open++;
  }
  for (; i < values.length; i++) if (values[i] !== null) return i;
  return -1;
}

export const validateInvert: ProblemInputs['validate'] = (input) => {
  const { root } = (input ?? {}) as { root?: unknown };
  let error: string | null = null;
  if (!Array.isArray(root) || !root.every(isEntry) || (root.length > 0 && root[0] === null))
    error = MESSAGES.rootFormat;
  else {
    const values = root as Array<number | null>;
    const count = values.filter((v) => v !== null).length;
    if (count > LIMITS.root.maxLength || values.length > MAX_ENTRIES) error = MESSAGES.rootSize;
    else if (values.some((v) => v !== null && (v < LIMITS.root.min || v > LIMITS.root.max))) error = MESSAGES.rootRange;
    else if (orphanAt(values) >= 0) error = MESSAGES.rootShape;
  }
  return error === null ? { ok: true } : { ok: false, errors: { root: error } };
};

type Shape = { value: number; kids: [Shape | null, Shape | null] };

function serialize(root: Shape | null): Array<number | null> {
  const out: Array<number | null> = [];
  const queue: Array<Shape | null> = root ? [root] : [];
  for (let k = 0; k < queue.length; k++) {
    const node = queue[k] ?? null;
    out.push(node ? node.value : null);
    if (node) queue.push(...node.kids);
  }
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}

/** A random tree: each new node takes a random free child spot, so shapes range from chains to full trees. */
function randomTree(rng: Rng, n: number): Shape | null {
  if (n === 0) return null;
  const val = () => randInt(rng, LIMITS.root.min, LIMITS.root.max);
  const root: Shape = { value: val(), kids: [null, null] };
  const free: Array<[Shape, 0 | 1]> = [
    [root, 0],
    [root, 1],
  ];
  for (let k = 1; k < n; k++) {
    const [parent, side] = free.splice(randInt(rng, 0, free.length - 1), 1)[0] as [Shape, 0 | 1];
    const node: Shape = { value: val(), kids: [null, null] };
    parent.kids[side] = node;
    free.push([node, 0], [node, 1]);
  }
  return root;
}

/** A seeded random valid input (EN-13, EN-22): 0–15 nodes, values 0…99 (repeats allowed), any shape. */
export function randomInvert(seed: number): ProblemInput {
  const rng = mulberry32(seed);
  const n = randInt(rng, 0, LIMITS.root.maxLength);
  return { root: serialize(randomTree(rng, n)) };
}

export const inputs: ProblemInputs = { limits: LIMITS, validate: validateInvert, randomValid: randomInvert };
