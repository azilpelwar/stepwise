/**
 * Invert Binary Tree explainer (FR-14, FR-15, §9 P07): what, never how. Input (nodes enter level by level with
 * scenario names; then the left / right children of the root) → Goal (a vertical mirror axis and a dashed ghost of
 * the mirrored tree beside the real one) → Answer (the mirrored tree; then the output) → Watch out ("Every level
 * flips, not just the root's children": the tree with only the root's children swapped, the wrong levels rejected).
 */
import type { TreePointer } from '../../engine/schemas/tree';
import type { VisualState } from '../../engine/types';
import { MAX_NARRATION } from '../../engine/checks';
import type { ProblemExplainer, ProblemExplainerFrame } from '../types';
import {
  asInvert,
  buildTree,
  byLevel,
  cloneTree,
  height,
  label,
  levelOrder,
  mirrored,
  plural,
  subtree,
  treePanel,
  type Tree,
} from './model';

const WATCH_OUT = "Every level flips, not just the root's children.";

/** "[5, 8, 3, 9, 7, 4, 1]" with null for gaps. */
const show = (values: ReadonlyArray<number | null>): string =>
  `[${values.map((v) => (v === null ? 'null' : String(v))).join(', ')}]`;

/**
 * `prefix + list + suffix` within the 140-character narration limit (EN-25): a level-order list too long for it keeps
 * its first values and ends in "…" ("[3, 7, null, 16, …]"). Short lists are shown whole, as before.
 */
export function fitList(prefix: string, values: ReadonlyArray<number | null>, suffix: string): string {
  const full = `${prefix}${show(values)}${suffix}`;
  if ([...full].length <= MAX_NARRATION) return full;
  const room = MAX_NARRATION - [...prefix].length - [...suffix].length;
  const cells = values.map((v) => (v === null ? 'null' : String(v)));
  let kept = 0;
  while (kept < cells.length && `[${[...cells.slice(0, kept + 1), '…'].join(', ')}]`.length <= room) kept++;
  return `${prefix}[${[...cells.slice(0, kept), '…'].join(', ')}]${suffix}`;
}

export const explainInvert: ProblemExplainer = ({ input, scenario, watchOut }) => {
  const { root: values } = asInvert(input);
  const names = scenario?.names;
  const tree = buildTree(values);
  const mirror = mirrored(tree);
  const n = tree.nodes.size;
  const levels = height(tree);
  const meaning = scenario?.mapping.find(([from]) => from === 'root')?.[1];
  const output = levelOrder(mirror);
  const lbl = (t: Tree, id: string | null) => label(names, values, id === null ? undefined : t.nodes.get(id));
  const all = (s: VisualState) => () => s;
  const rootTag = (t: Tree): TreePointer[] => (t.root === null ? [] : [{ name: 'root', node: t.root, primary: true }]);
  const root = tree.root === null ? undefined : tree.nodes.get(tree.root);
  const kids = root ? [root.left, root.right] : [];

  const frames: ProblemExplainerFrame[] = [
    {
      chapter: 'input',
      narration:
        n === 0
          ? 'root is null: this tree has no nodes at all.'
          : meaning
            ? `root is ${meaning}: a tree of ${plural(n, 'node', 'nodes')} on ${plural(levels, 'level', 'levels')}.`
            : `root is the top of a binary tree of ${plural(n, 'node', 'nodes')} on ${plural(levels, 'level', 'levels')}.`,
      panels: { tree: treePanel(tree, values, names, all('default'), { pointers: rootTag(tree) }) },
      enter: true,
      goal: '',
    },
    {
      chapter: 'input',
      narration:
        n === 0
          ? 'With no nodes, there are no left or right children anywhere.'
          : n === 1
            ? `${lbl(tree, tree.root)} has no children: both its left and right are null.`
            : `Each node has a left and a right child, or null. ${lbl(tree, tree.root)} has ${kids
                .map((k, i) => `${lbl(tree, k)} on the ${i === 0 ? 'left' : 'right'}`)
                .join(' and ')}.`,
      panels: {
        tree: treePanel(tree, values, names, (id) => (kids.includes(id) ? 'compare' : 'default'), {
          pointers: rootTag(tree),
        }),
      },
      goal: '',
    },
    {
      chapter: 'goal',
      narration:
        scenario?.narration.goal ??
        (n === 0
          ? 'Mirror the tree. With no nodes, there is nothing to flip.'
          : 'Make the tree its mirror image: at every node, left and right trade places.'),
      panels: {
        tree: treePanel(tree, values, names, all('compare'), {
          pointers: rootTag(tree),
          axis: n > 0,
          ...(n > 0 ? { ghost: mirror, ghostLabel: 'mirrored' } : {}),
        }),
      },
      goal: n === 0 ? '' : 'left ↔ right at every node',
    },
    {
      chapter: 'answer',
      narration:
        n === 0
          ? 'Nothing changes: the mirror of an empty tree is still empty.'
          : n === 1
            ? `One node: ${lbl(tree, tree.root)} is already its own mirror.`
            : fitList("Every node's children traded places: the tree now reads ", output, ' level by level.'),
      panels: { tree: treePanel(mirror, values, names, all('found'), { pointers: rootTag(mirror), axis: n > 0 }) },
      goal: '',
    },
    {
      chapter: 'answer',
      narration:
        scenario?.narration.answer ??
        (n === 0 ? 'Return null, the empty tree.' : fitList('Return the same root. Level by level it reads ', output, '.')),
      panels: { tree: treePanel(mirror, values, names, all('found'), { pointers: rootTag(mirror) }) },
      output,
      goal: '',
    },
  ];

  // Without a watchOut the Answer chapter gets one more beat (FR-14's 6-frame minimum): the root's children trade
  // sides first, then the whole mirrored tree turns `found`, then the output (§9 P07).
  if (!watchOut) {
    const after = mirror.root === null ? undefined : mirror.nodes.get(mirror.root);
    const moved = (after ? [after.left, after.right] : []).filter((k): k is string => k !== null);
    const r = lbl(tree, tree.root);
    frames.splice(3, 0, {
      chapter: 'answer',
      narration:
        n === 0
          ? 'There is no node to flip.'
          : n === 1
            ? `${r} sits on the axis, so it stays where it is.`
            : moved.length === 2
              ? `${lbl(mirror, moved[0]!)} and ${lbl(mirror, moved[1]!)} trade sides under ${r}; every node below does the same.`
              : `${lbl(mirror, moved[0]!)} moves to the other side of ${r}; every node below does the same.`,
      panels: {
        tree: treePanel(mirror, values, names, (id) => (moved.includes(id) ? 'compare' : 'default'), {
          pointers: rootTag(mirror),
          axis: n > 0,
        }),
      },
      goal: n === 0 ? 'nothing to flip' : 'left ↔ right at every node',
    });
  }

  if (watchOut) {
    // The common slip: swap only the root's children. Below level 1 every subtree keeps its old order.
    const shallow = cloneTree(tree);
    const top = shallow.root === null ? undefined : shallow.nodes.get(shallow.root);
    if (top) [top.left, top.right] = [top.right, top.left];
    const wrong = new Set<string>();
    if (top) {
      for (const id of byLevel(shallow).map((x) => x.id)) {
        const node = shallow.nodes.get(id);
        if (!node || id === shallow.root) continue;
        // A node whose own children were never swapped (and would have to move) is still unmirrored.
        if (node.left !== null || node.right !== null) for (const s of subtree(shallow, id)) if (s !== id) wrong.add(s);
      }
    }
    frames.push({
      chapter: 'watch-out',
      narration: scenario?.narration.watchOut ?? WATCH_OUT,
      panels: {
        tree: treePanel(
          shallow,
          values,
          names,
          (id) => (wrong.has(id) ? 'rejected' : id === shallow.root ? 'found' : 'default'),
          {
            pointers: rootTag(shallow),
          },
        ),
      },
      output,
      goal: wrong.size > 0 ? 'only the top level flipped' : '',
    });
  }
  return frames;
};
