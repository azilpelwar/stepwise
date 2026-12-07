import { describe, expect, it } from 'vitest';
import '../engine/schemas/heap';
import { panelElementIds, validatePanel } from '../engine/schemas/registry';
import { EVICTED_ID, type HeapViewState } from '../engine/schemas/heap';
import { VISUAL_STATES, type VisualState } from '../engine/types';
import { HeapView } from './HeapView';
import { heapGeometry } from './heapGeometry';
import { mockAnimate, renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const heap = (values: number[], over: Partial<HeapViewState> = {}): HeapViewState => ({
  kind: 'heap',
  items: values.map((v, i) => ({ id: String(v), value: v, sub: `×${i + 1}`, state: 'default' as VisualState })),
  ...over,
});
const nodes = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-heap-node:not([data-viz-el="~evicted"])')];
const cells = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-heap-cell')];

describe('heap schema (VS-22)', () => {
  it('accepts a heap; ids are the items, the array cells and the evicted item', () => {
    const s = heap([1, 4], { evicted: { id: '2', value: 2 } });
    expect(validatePanel(s)).toEqual({ ok: true, kind: 'heap' });
    expect([...panelElementIds(s)]).toEqual(['1', '4', '@0', '@1', EVICTED_ID]);
  });

  it('rejects duplicate or reserved ids and more items than slots', () => {
    expect(validatePanel(heap([1, 1]))).toMatchObject({ ok: false });
    expect(validatePanel({ kind: 'heap', items: [{ id: '@0', value: 1, state: 'default' }] })).toMatchObject({
      ok: false,
    });
    expect(validatePanel(heap([1, 2, 3], { slots: 2 }))).toMatchObject({ ok: false });
  });
});

describe('HeapView', () => {
  it('draws the tree and the array form, linked by index', () => {
    const { container } = renderInMotion(<HeapView state={heap([1, 4, 2])} panelId="heap" />);
    // value, count badge, array index
    expect(nodes(container).map((n) => n.textContent)).toEqual(['1×10', '4×21', '2×32']);
    expect(nodes(container).map((n) => n.getAttribute('data-viz-el'))).toEqual(['1', '4', '2']);
    expect(cells(container).map((n) => [n.getAttribute('data-viz-el'), n.getAttribute('data-index')])).toEqual([
      ['@0', '0'],
      ['@1', '1'],
      ['@2', '2'],
    ]);
    expect(container.querySelectorAll('.viz-heap-svg line')).toHaveLength(2);
    expect(container.querySelector('[data-caption]')).toHaveTextContent('size 3');
  });

  it('places children under their parent (index 2i + 1, 2i + 2)', () => {
    const g = heapGeometry(7, false);
    expect(g.node(1).y).toBeGreaterThan(g.node(0).y);
    expect(g.node(1).x).toBeLessThan(g.node(0).x);
    expect(g.node(2).x).toBeGreaterThan(g.node(0).x);
    expect((g.node(3).x + g.node(4).x) / 2).toBeCloseTo(g.node(1).x);
  });

  it.each(VISUAL_STATES)('renders the %s state with its non-colour cue in both forms', (state: VisualState) => {
    const { container } = renderInMotion(<HeapView state={{ kind: 'heap', items: [{ id: 'a', value: 7, state }] }} />);
    for (const el of [nodes(container)[0]!, cells(container)[0]!]) {
      expect(el).toHaveAttribute('data-state', state);
      expect(Boolean(el.querySelector('[data-cue="check"]'))).toBe(state === 'found');
      expect(Boolean(el.querySelector('s'))).toBe(state === 'rejected');
    }
  });

  it('an empty heap renders its outline with "empty" (VS-53) and reserved array slots', () => {
    const { container } = renderInMotion(<HeapView state={heap([], { slots: 3, limit: 2 })} />);
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
    expect(container.querySelectorAll('.viz-heap-slot')).toHaveLength(3);
    expect(container.querySelector('[data-caption]')).toHaveTextContent('size 0 · keeps at most 2');
  });

  it('shows the evicted root struck, labelled "evicted"', () => {
    const { container } = renderInMotion(
      <HeapView state={heap([4], { evicted: { id: '2', value: 2, sub: '×1' } })} panelId="heap" />,
      'forward-one',
    );
    const ev = container.querySelector('[data-evicted]')!;
    expect(ev).toHaveTextContent('evicted');
    expect(ev.querySelector('s')).toHaveTextContent('2');
    expect(ev).toHaveClass('viz-heap-exit');
    expect(ev.querySelector(`[data-viz-el="${EVICTED_ID}"]`)).not.toBeNull();
  });

  it('a pushed item appears when its fly lands', () => {
    const s = heap([3]);
    s.items[0]!.state = 'new';
    const { container } = renderInMotion(<HeapView state={s} panelId="heap" />, 'forward-one');
    expect(nodes(container)[0]).toHaveAttribute('data-viz-appear');
  });

  it('animates a sift swap in both the tree and the array, on curved paths', () => {
    const anim = mockAnimate();
    try {
      const r = renderInMotion(<HeapView state={heap([4, 1])} />, 'forward-one');
      anim.animations.length = 0;
      r.rerenderIn(
        <HeapView
          state={{
            kind: 'heap',
            items: [
              { id: '1', value: 1, state: 'compare' },
              { id: '4', value: 4, state: 'compare' },
            ],
          }}
        />,
        'forward-one',
      );
      expect(anim.animations).toHaveLength(4);
      const mids = anim.animations.map((a) => a.keyframes[1]?.transform);
      expect(new Set(mids).size).toBe(4);
      expect(anim.animations[0]?.options.duration).toBe(350);
      // Jumps render without animation (VS-33).
      anim.animations.length = 0;
      r.rerenderIn(<HeapView state={heap([4, 1])} />, 'none');
      expect(anim.animations).toHaveLength(0);
    } finally {
      anim.restore();
    }
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="heap = [(1, 2), (3, 4)]">
        <HeapView state={heap([1, 4], { evicted: { id: '2', value: 2 } })} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
