import { afterEach, describe, expect, it, vi } from 'vitest';
import '../engine/schemas/rtree';
import { validatePanel } from '../engine/schemas/registry';
import type { RecursionTreeViewState, RTreeNode } from '../engine/schemas/rtree';
import { RecursionTreeView, RTREE_MIN_SCALE } from './RecursionTreeView';
import { tidyLayout } from './rtreeLayout';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

/** climb(4): c0=4 → c1=3 (→ c2=2, c3=1), c4=2. */
const nodes = (over: Record<string, Partial<RTreeNode>> = {}): RTreeNode[] =>
  (
    [
      { id: 'c0', parent: null, label: '4', state: 'range' },
      { id: 'c1', parent: 'c0', label: '3', state: 'done', value: 3 },
      { id: 'c2', parent: 'c1', label: '2', state: 'done', value: 2, group: 'A' },
      { id: 'c3', parent: 'c1', label: '1', state: 'done', value: 1 },
      { id: 'c4', parent: 'c0', label: '2', state: 'active', group: 'A' },
    ] as RTreeNode[]
  ).map((n) => ({ ...n, ...over[n.id] }));

const tree = (list = nodes()): RecursionTreeViewState => ({ kind: 'rtree', fn: 'climb', nodes: list });

describe('rtree schema', () => {
  it('accepts a call tree and rejects broken ones', () => {
    expect(validatePanel(tree())).toEqual({ ok: true, kind: 'rtree' });
    expect(validatePanel(tree([...nodes(), { id: 'c0', parent: null, label: '9', state: 'default' }])).ok).toBe(false);
    expect(validatePanel(tree(nodes({ c1: { parent: 'c9' } }))).ok).toBe(false);
    expect(validatePanel(tree(nodes({ c1: { hidden: true } }))).ok).toBe(false);
    expect(validatePanel(tree([])).ok).toBe(true);
  });
});

describe('tidyLayout', () => {
  it('centres parents over their children and keeps subtrees one slot apart', () => {
    const { pos, width, depth } = tidyLayout(nodes());
    expect(depth).toBe(3);
    expect(pos.get('c2')!.x).toBe(0);
    expect(pos.get('c3')!.x).toBe(1);
    expect(pos.get('c1')!.x).toBe(0.5);
    expect(pos.get('c4')!.x).toBeGreaterThanOrEqual(1.5);
    expect(pos.get('c0')!.x).toBe((pos.get('c1')!.x + pos.get('c4')!.x) / 2);
    expect(width).toBeGreaterThan(2);
  });

  it('packs the 41-call tree of climb(8) into 17.5 slots (fits a 1024px stage)', () => {
    const list: Array<{ id: string; parent: string | null }> = [];
    const visit = (k: number, parent: string | null) => {
      const id = `c${list.length}`;
      list.push({ id, parent });
      if (k > 2) {
        visit(k - 1, id);
        visit(k - 2, id);
      }
    };
    visit(8, null);
    const { width, pos } = tidyLayout(list);
    expect(list).toHaveLength(41);
    expect(width).toBe(17.5);
    // No two nodes on one level closer than one slot.
    const byDepth = new Map<number, number[]>();
    for (const p of pos.values()) byDepth.set(p.depth, [...(byDepth.get(p.depth) ?? []), p.x]);
    for (const xs of byDepth.values()) {
      xs.sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('RecursionTreeView (VS-20)', () => {
  it('draws visible calls with labels, return values, states and edges', () => {
    const { container } = renderInMotion(<RecursionTreeView state={tree()} panelId="calls" />);
    const drawn = [...container.querySelectorAll('.viz-rt-node')];
    expect(drawn.map((n) => n.querySelector('.viz-rt-k')?.textContent)).toEqual(['4', '3', '2', '1', '2']);
    expect(container.querySelector('[data-viz-el="c1"] [data-value]')).toHaveTextContent('3');
    expect(container.querySelector('[data-viz-el="c4"]')).toHaveAttribute('data-state', 'active');
    expect(container.querySelectorAll('.viz-rt-svg path:not(.viz-rt-hull)')).toHaveLength(4);
    expect(container.querySelector('[data-calls]')).toHaveTextContent('5 calls');
  });

  it('hidden calls keep their place but are not drawn or counted', () => {
    const { container } = renderInMotion(
      <RecursionTreeView state={tree(nodes({ c4: { hidden: true, state: 'default' } }))} />,
    );
    expect(container.querySelectorAll('.viz-rt-node')).toHaveLength(4);
    expect(container.querySelector('[data-calls]')).toHaveTextContent('4 calls');
  });

  it('identical subtrees share a faint letter on a dashed outline', () => {
    const { container } = renderInMotion(<RecursionTreeView state={tree()} />);
    const hulls = [...container.querySelectorAll('[data-group]')];
    expect(hulls.map((h) => h.getAttribute('data-group'))).toEqual(['A', 'A']);
    expect(hulls[0]?.querySelector('text')).toHaveTextContent('A');
  });

  it('a memo hit is a small "memo" stub with its value', () => {
    const { container } = renderInMotion(
      <RecursionTreeView state={tree(nodes({ c4: { memo: true, value: 2, state: 'done', group: undefined } }))} />,
    );
    const stub = container.querySelector('[data-viz-el="c4"]');
    expect(stub).toHaveAttribute('data-memo', 'true');
    expect(stub).toHaveTextContent('memo');
    expect(stub?.querySelector('[data-value]')).toHaveTextContent('2');
  });

  it('a new call enters and its edge draws only on a forward step', () => {
    const a = renderInMotion(<RecursionTreeView state={tree()} />, 'forward-one');
    expect(a.container.querySelector('.viz-rt-node')).toHaveClass('viz-m-enter');
    expect(a.container.querySelector('.viz-rt-svg path.viz-m-connect:not(.viz-rt-hull)')).not.toBeNull();
    a.unmount();
    const b = renderInMotion(<RecursionTreeView state={tree()} />, 'none');
    expect(b.container.querySelector('.viz-m-enter')).toBeNull();
  });

  it('found root carries the check cue', () => {
    const { container } = renderInMotion(
      <RecursionTreeView state={tree(nodes({ c0: { state: 'found', value: 5 } }))} />,
    );
    expect(container.querySelector('[data-viz-el="c0"] [data-cue="check"]')).not.toBeNull();
  });

  it('no calls yet: "empty" outline and 0 calls (VS-53)', () => {
    const { container } = renderInMotion(
      <RecursionTreeView
        state={tree(
          nodes({
            c0: { hidden: true },
            c1: { hidden: true },
            c2: { hidden: true },
            c3: { hidden: true },
            c4: { hidden: true },
          }),
        )}
      />,
    );
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
    expect(container.querySelector('[data-calls]')).toHaveTextContent('0 calls');
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="call tree">
        <RecursionTreeView state={tree()} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});

describe('RecursionTreeView fits its panel at every width (VS-55)', () => {
  /** climb(8): 41 calls, 17.5 slots wide. */
  const climb8 = (): RecursionTreeViewState => {
    const list: RTreeNode[] = [];
    const visit = (k: number, parent: string | null) => {
      const id = `c${list.length}`;
      list.push({ id, parent, label: String(k), state: 'done', value: k });
      if (k > 2) {
        visit(k - 1, id);
        visit(k - 2, id);
      }
    };
    visit(8, null);
    return tree(list);
  };
  const stub = (box: number, compact: boolean) => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: compact && q.includes('max-width'),
      media: q,
      addEventListener() {},
      removeEventListener() {},
    }));
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
      return this.classList.contains('viz-rt-box') ? box : 0;
    });
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const scaled = (c: HTMLElement) => {
    const rt = c.querySelector<HTMLElement>('.viz-rt')!;
    const fit = c.querySelector<HTMLElement>('.viz-rt-fit')!;
    return {
      scale: Number(rt.dataset.scale),
      width: parseFloat(rt.style.width),
      fitWidth: parseFloat(fit.style.width),
    };
  };

  it('at 375px (a 309px panel) the largest tree uses the phone spacing and fits above the floor', () => {
    stub(309, true);
    const { container } = renderInMotion(<RecursionTreeView state={climb8()} />);
    const s = scaled(container);
    expect(s.width).toBe(17.5 * 30);
    expect(s.scale).toBeGreaterThanOrEqual(RTREE_MIN_SCALE);
    expect(s.fitWidth).toBeLessThanOrEqual(309);
  });

  it('at 1024px (a 505px panel) it keeps the desktop spacing and fits', () => {
    stub(505, false);
    const { container } = renderInMotion(<RecursionTreeView state={climb8()} />);
    const s = scaled(container);
    expect(s.width).toBe(17.5 * 34);
    expect(s.fitWidth).toBeLessThanOrEqual(505);
    expect(s.scale).toBeGreaterThan(0.8);
  });

  it('never scales below the floor', () => {
    stub(120, false);
    const { container } = renderInMotion(<RecursionTreeView state={climb8()} />);
    expect(scaled(container).scale).toBe(RTREE_MIN_SCALE);
  });
});
