import { describe, expect, it, vi } from 'vitest';
import '../engine/schemas/tree';
import { panelElementIds, validatePanel } from '../engine/schemas/registry';
import type { TreeNodeState, TreeViewState } from '../engine/schemas/tree';
import { VISUAL_STATES, type VisualState } from '../engine/types';
import { describeFrame } from './describe';
import { panelView } from './panelViews';
import { mockAnimate, renderInMotion } from './testUtils';
import { testAxe } from './testAxe';
import { describeTree, levelOrder, placeTree } from './treeGeometry';
import { TreeView } from './TreeView';

const node = (
  id: string,
  value: number,
  children: Array<string | null> = [],
  over: Partial<TreeNodeState> = {},
): TreeNodeState => ({
  id,
  value,
  state: 'default',
  children,
  ...over,
});
/** 5 → (3 → 1, 4), (8 → 7, 9) */
const full = (over: Partial<TreeViewState> = {}): TreeViewState => ({
  kind: 'tree',
  root: 'a',
  nodes: [
    node('a', 5, ['b', 'c']),
    node('b', 3, ['d', 'e']),
    node('c', 8, ['f', 'g']),
    node('d', 1),
    node('e', 4),
    node('f', 7),
    node('g', 9),
  ],
  pointers: [],
  ...over,
});
const nodes = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-tree-node')];
const at = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-node="${id}"].viz-tree-node`);
const left = (el: HTMLElement | null) => Number.parseFloat(el?.style.left ?? 'NaN');
const top = (el: HTMLElement | null) => Number.parseFloat(el?.style.top ?? 'NaN');

describe('tree schema (VS-15)', () => {
  it('accepts a tree; element ids are the node ids', () => {
    expect(validatePanel(full())).toEqual({ ok: true, kind: 'tree' });
    expect([...panelElementIds(full())]).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(validatePanel({ kind: 'tree', root: null, nodes: [], pointers: [] })).toEqual({ ok: true, kind: 'tree' });
  });

  it('rejects broken trees and pointers on missing nodes (EN-11)', () => {
    const bad = (s: Partial<TreeViewState>) => validatePanel({ ...full(), ...s });
    expect(bad({ root: 'zz' })).toMatchObject({ ok: false });
    expect(bad({ nodes: [node('a', 5, ['b', 'zz']), node('b', 3)] })).toMatchObject({ ok: false });
    expect(bad({ nodes: [node('a', 5, ['b', 'b']), node('b', 3)] })).toMatchObject({ ok: false });
    expect(bad({ nodes: [node('a', 5, ['b']), node('b', 3), node('c', 1)] })).toMatchObject({ ok: false });
    expect(bad({ nodes: [node('a', 5, ['b']), node('b', 3, ['a'])] })).toMatchObject({ ok: false });
    expect(bad({ root: null })).toMatchObject({ ok: false });
    const v = bad({ pointers: [{ name: 'root', node: 'zz' }] });
    expect(v.ok).toBe(false);
    expect(!v.ok && v.errors.join(' ')).toContain('EN-11');
    expect(bad({ ghost: { root: 'x', nodes: [] } })).toMatchObject({ ok: false });
  });
});

describe('tree geometry', () => {
  it('lays out a full tree symmetrically and keeps a lone child on its side', () => {
    const p = placeTree(full());
    expect(p.depth).toBe(3);
    const x = (id: string) => p.pos.get(id)?.x ?? NaN;
    expect(x('a') - x('b')).toBe(x('c') - x('a'));
    expect(x('d')).toBeLessThan(x('e'));
    const lone = placeTree({ root: 'a', nodes: [node('a', 1, [null, 'b']), node('b', 2)] });
    expect(lone.pos.get('b')!.x).toBeGreaterThan(lone.pos.get('a')!.x);
    const leftOnly = placeTree({ root: 'a', nodes: [node('a', 1, ['b', null]), node('b', 2)] });
    expect(leftOnly.pos.get('b')!.x).toBeLessThan(leftOnly.pos.get('a')!.x);
  });

  it('a mirrored tree is laid out as the mirror image', () => {
    const t = full();
    const m: TreeViewState = { ...t, nodes: t.nodes.map((n) => ({ ...n, children: [...n.children].reverse() })) };
    const a = placeTree(t);
    const b = placeTree(m);
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) expect(b.pos.get(id)!.x).toBe(a.slots - 1 - a.pos.get(id)!.x);
  });

  it('describes a tree in level order with its tags (NFR-2)', () => {
    expect(levelOrder({ root: 'a', nodes: [node('a', 1, [null, 'b']), node('b', 2)] })).toEqual([1, null, 2]);
    expect(describeTree('tree', full({ pointers: [{ name: 'root', node: 'b' }] }))).toEqual([
      'tree = [5, 3, 8, 1, 4, 7, 9]',
      'root = 3',
    ]);
    expect(describeTree('tree', { kind: 'tree', root: null, nodes: [], pointers: [] })).toEqual(['tree: empty']);
    expect(describeFrame('Hi.', { tree: full() })).toBe('Hi. tree = [5, 3, 8, 1, 4, 7, 9].');
    expect(describeFrame('Hi.', { queue: { kind: 'queue', items: [{ id: 'a', value: 3, state: 'default' }] } })).toBe(
      'Hi. queue: 3 (front first).',
    );
  });
});

describe('TreeView', () => {
  it('is registered for the "tree" panel kind', () => {
    expect(panelView('tree')).toBe(TreeView);
  });

  it('draws 40px circles addressable by id, edges, names, the badge and pointer tags', () => {
    const s = full({ pointers: [{ name: 'root', node: 'b', primary: true }] });
    s.nodes[1] = { ...s.nodes[1]!, name: 'Ops', badge: 'L1' };
    const { container } = renderInMotion(<TreeView state={s} panelId="tree" />);
    const ns = nodes(container);
    expect(ns).toHaveLength(7);
    expect(ns[0]).toHaveAttribute('data-viz-el', 'a');
    expect(ns[0]).toHaveAttribute('data-viz-panel', 'tree');
    expect(ns[0]?.style.width).toBe('40px');
    expect(container.querySelectorAll('.viz-tree-svg path')).toHaveLength(6);
    expect(container.querySelector('.viz-tree-name')).toHaveTextContent('Ops');
    expect(at(container, 'b')?.querySelector('[data-badge]')).toHaveTextContent('L1');
    const tag = container.querySelector('.viz-tree-ptr');
    expect(tag).toHaveTextContent('root');
    expect(tag).toHaveAttribute('data-primary', 'true');
    expect(tag).toHaveAttribute('data-node', 'b');
    expect(top(at(container, 'b'))).toBeGreaterThan(top(at(container, 'a')));
  });

  it.each(VISUAL_STATES)('renders the %s state with its non-colour cue', (state: VisualState) => {
    const s: TreeViewState = { kind: 'tree', root: 'a', nodes: [node('a', 7, [], { state })], pointers: [] };
    const { container } = renderInMotion(<TreeView state={s} />);
    const n = nodes(container)[0]!;
    expect(n).toHaveAttribute('data-state', state);
    expect(Boolean(n.querySelector('[data-cue="check"]'))).toBe(state === 'found');
    expect(Boolean(n.querySelector('s'))).toBe(state === 'rejected');
  });

  it('an empty tree renders its outline with "empty" (VS-53)', () => {
    const { container } = renderInMotion(<TreeView state={{ kind: 'tree', root: null, nodes: [], pointers: [] }} />);
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
  });

  it('scales a tree that replaces the empty view (custom input [] → 15 nodes) to its panel (EC-7, VS-55)', () => {
    // The width observer used to attach only on mount; mounted on the empty view (no box) it never attached, so
    // the later tree stayed at 100% and stuck out of a narrow panel.
    const observed: Element[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(el: Element) {
          observed.push(el);
        }
        unobserve() {}
        disconnect() {}
      },
    );
    const width = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
      return this.classList.contains('viz-tree-box') ? 150 : 0;
    });
    try {
      const { container, rerenderIn } = renderInMotion(
        <TreeView state={{ kind: 'tree', root: null, nodes: [], pointers: [] }} />,
      );
      expect(observed).toHaveLength(0);
      rerenderIn(<TreeView state={full()} />);
      expect(observed).toHaveLength(1);
      expect(Number(container.querySelector('.viz-tree')!.getAttribute('data-scale'))).toBeLessThan(1);
    } finally {
      width.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('a swap moves the subtrees to their mirrored places, along arcs, only on animated steps', () => {
    const mock = mockAnimate();
    try {
      const t = full();
      const swapped: TreeViewState = {
        ...t,
        nodes: t.nodes.map((n) => (n.id === 'a' ? { ...n, children: ['c', 'b'] } : n)),
      };
      const r = renderInMotion(<TreeView state={t} />, 'forward-one');
      const before = { b: left(at(r.container, 'b')), c: left(at(r.container, 'c')) };
      r.rerenderIn(<TreeView state={swapped} />, 'forward-one');
      expect(left(at(r.container, 'b'))).toBe(before.c);
      expect(left(at(r.container, 'c'))).toBe(before.b);
      const moved = mock.animations.filter((a) => a.keyframes.length === 3);
      // b, c and their four children move; the root stays.
      expect(moved).toHaveLength(6);
      const arcB = moved.find((a) => (a.target as HTMLElement).dataset.node === 'b')!;
      const arcC = moved.find((a) => (a.target as HTMLElement).dataset.node === 'c')!;
      expect(arcB.options.duration).toBe(350);
      // b moves right and arcs down; c moves left and arcs up: the paths do not overlap.
      const midY = (a: typeof arcB) =>
        Number(/translate\([^,]+, (-?[\d.]+)px\)/.exec(String(a.keyframes[1]?.transform))?.[1]);
      expect(midY(arcB)).toBeGreaterThan(0);
      expect(midY(arcC)).toBeLessThan(0);
      mock.animations.length = 0;
      r.rerenderIn(<TreeView state={t} />, 'none');
      expect(mock.animations).toHaveLength(0);
    } finally {
      mock.restore();
    }
  });

  it('stagger-enters nodes level by level only on an animated forward step', () => {
    const a = renderInMotion(<TreeView state={full()} enter />, 'forward-one');
    const ns = nodes(a.container);
    expect(ns.every((n) => n.classList.contains('viz-m-enter'))).toBe(true);
    const delay = (id: string) =>
      Number.parseFloat(at(a.container, id)?.style.getPropertyValue('--viz-delay') ?? 'NaN');
    expect(delay('a')).toBeLessThan(delay('b'));
    expect(delay('c')).toBeLessThan(delay('d'));
    a.unmount();
    const b = renderInMotion(<TreeView state={full()} enter />, 'none');
    expect(nodes(b.container).some((n) => n.classList.contains('viz-m-enter'))).toBe(false);
  });

  it('draws a mirror axis, a dashed ghost tree beside the real one, and level bands', () => {
    const t = full();
    const ghost = {
      root: 'a',
      label: 'mirrored',
      nodes: t.nodes.map((n) => ({ ...n, state: 'ghost' as const, children: [...n.children].reverse() })),
    };
    const { container } = renderInMotion(
      <TreeView
        state={{ ...t, axis: true, ghost, levels: [{ depth: 1, label: 'level 1', state: 'range' }] }}
        panelId="tree"
      />,
    );
    expect(container.querySelector('[data-axis]')).toHaveTextContent('mirror');
    const ghosts = [...container.querySelectorAll<HTMLElement>('.viz-tree-ghost')];
    expect(ghosts).toHaveLength(7);
    expect(ghosts.every((g) => !g.hasAttribute('data-viz-el'))).toBe(true);
    const axis = left(container.querySelector('[data-axis]'));
    expect(Math.min(...ghosts.map(left))).toBeGreaterThan(axis);
    expect(Math.max(...nodes(container).map(left))).toBeLessThan(axis);
    expect(container.querySelector('.viz-tree-ghost-l')).toHaveTextContent('mirrored');
    const band = container.querySelector('.viz-tree-level');
    expect(band).toHaveAttribute('data-state', 'range');
    expect(band).toHaveTextContent('level 1');
  });

  it('a just-queued node appears when its fly lands', () => {
    const s = full();
    s.nodes[2] = { ...s.nodes[2]!, state: 'new' };
    const { container } = renderInMotion(<TreeView state={s} panelId="tree" />);
    expect(at(container, 'c')).toHaveAttribute('data-viz-appear');
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="tree = [5, 3, 8, 1, 4, 7, 9]">
        <TreeView state={full({ pointers: [{ name: 'root', node: 'a', primary: true }] })} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
