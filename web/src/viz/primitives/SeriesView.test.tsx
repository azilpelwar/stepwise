import { describe, expect, it, vi } from 'vitest';
import { validatePanel } from '../engine/schemas/registry';
import '../engine/schemas/series';
import type { SeriesViewState } from '../engine/schemas/series';
import { VISUAL_STATES, type VisualState } from '../engine/types';
import { SeriesView } from './SeriesView';
import { panelView } from './panelViews';
import { bracketBox, seriesGeometry, seriesPath, seriesX, seriesY } from './seriesGeometry';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const base = (over: Partial<SeriesViewState> = {}): SeriesViewState => ({
  kind: 'series',
  points: [5, 2, 9, 4, 8].map((value, k) => ({
    value,
    state: 'default' as VisualState,
    name: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][k],
  })),
  pointers: [],
  lines: [],
  brackets: [],
  arrows: [],
  ...over,
});

const dots = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-sp-dot')];

describe('series schema (VS-24, EN-11)', () => {
  it('accepts a full state and a minimal one', () => {
    expect(validatePanel(base({ timeArrow: { label: 'time' }, mode: 'step', domain: { min: 0, max: 10 } }))).toEqual({
      ok: true,
      kind: 'series',
    });
    expect(validatePanel({ kind: 'series', points: [] })).toEqual({ ok: true, kind: 'series' });
  });

  it('rejects out-of-bound pointers, brackets, arrows, duplicate line ids and an empty domain', () => {
    const bad = validatePanel(
      base({
        pointers: [{ name: 'price', index: 6 }],
        brackets: [{ from: 0, to: 5, label: '+1', state: 'compare' }],
        arrows: [{ from: -1, to: 2, state: 'rejected' }],
        lines: [
          { id: 'low', kind: 'reference', value: 2 },
          { id: 'low', kind: 'guide', value: 3 },
        ],
        domain: { min: 4, max: 4 },
      }),
    );
    expect(bad.ok).toBe(false);
    const errors = bad.ok ? [] : bad.errors.join('\n');
    expect(errors).toMatch(/EN-11: pointer "price" index 6/);
    expect(errors).toMatch(/brackets\[0\]\.to 5/);
    expect(errors).toMatch(/arrows\[0\]\.from -1/);
    expect(errors).toMatch(/duplicate line id "low"/);
    expect(errors).toMatch(/domain/);
    expect(
      validatePanel(
        base({
          pointers: [
            { name: 'i', index: -1 },
            { name: 'j', index: 5 },
          ],
        }),
      ).ok,
    ).toBe(true);
  });
});

describe('SeriesView points', () => {
  it('is registered as the "series" panel view', () => {
    expect(panelView('series')).toBe(SeriesView);
  });

  it('renders one addressable point per value with its value, index label and scenario name', () => {
    const { container } = renderInMotion(<SeriesView state={base()} panelId="prices" />);
    const ds = dots(container);
    expect(ds).toHaveLength(5);
    expect(ds[2]).toHaveAttribute('data-viz-panel', 'prices');
    expect(ds[2]).toHaveAttribute('data-viz-el', '2');
    expect([...container.querySelectorAll('.viz-sp-v')].map((e) => e.textContent)).toEqual(['5', '2', '9', '4', '8']);
    expect([...container.querySelectorAll('.viz-s-ix')].map((e) => e.textContent)).toEqual(['0', '1', '2', '3', '4']);
    expect([...container.querySelectorAll('.viz-s-name')].map((e) => e.textContent)).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
    ]);
  });

  it('places higher values higher, on a 62px pitch (44px compact)', () => {
    const g = seriesGeometry(base(), false);
    expect(seriesX(g, 1) - seriesX(g, 0)).toBe(62);
    expect(seriesY(g, 9)).toBeLessThan(seriesY(g, 2));
    expect(seriesY(g, 9)).toBe(g.plotTop);
    expect(seriesY(g, 0)).toBe(g.plotTop + g.plotH);
    expect(seriesGeometry(base(), true).S).toBe(44);
    const { container } = renderInMotion(<SeriesView state={base()} />);
    const pts = [...container.querySelectorAll<HTMLElement>('.viz-sp')];
    expect(pts[0]?.style.transform).toBe(`translate(${seriesX(g, 0)}px, ${seriesY(g, 5)}px)`);
  });

  it('centres the plot on desktop: the left gutter matches the right one kept for line labels and brackets', () => {
    for (const n of [1, 5, 12]) {
      const s = base({ points: Array.from({ length: n }, (_, k) => ({ value: k, state: 'default' as VisualState })) });
      const g = seriesGeometry(s, false);
      const plotMid = (seriesX(g, 0) - g.S / 2 + seriesX(g, n - 1) + g.S / 2) / 2;
      expect(plotMid).toBe(g.width / 2);
    }
  });

  it('uses a custom label instead of the index when given', () => {
    const s = base({ points: [{ value: 1, state: 'default', label: 't=9' }] });
    const { container } = renderInMotion(<SeriesView state={s} />);
    expect(container.querySelector('.viz-s-ix')).toHaveTextContent('t=9');
  });

  it.each(VISUAL_STATES)('renders the %s state with its non-colour cue', (state: VisualState) => {
    const { container } = renderInMotion(<SeriesView state={base({ points: [{ value: 7, state }] })} />);
    const dot = dots(container)[0]!;
    expect(dot).toHaveAttribute('data-state', state);
    expect(Boolean(dot.querySelector('[data-cue="check"]'))).toBe(state === 'found');
    expect(Boolean(dot.querySelector('[data-cue="best"]'))).toBe(state === 'ghost');
    expect(Boolean(container.querySelector('.viz-sp-v s'))).toBe(state === 'rejected');
  });

  it('renders an "empty" outline for no points (VS-53)', () => {
    const { container } = renderInMotion(<SeriesView state={{ kind: 'series', points: [] }} />);
    expect(container.querySelector('[data-empty="true"]')).toHaveTextContent('empty');
    expect(dots(container)).toHaveLength(0);
  });
});

describe('SeriesView line, step line, pointers', () => {
  it('draws a polyline through the points, or a step line in step mode', () => {
    const g = seriesGeometry(base(), false);
    expect(seriesPath(g, [5, 2], 'line')).toBe(
      `M ${seriesX(g, 0)} ${seriesY(g, 5)} L ${seriesX(g, 1)} ${seriesY(g, 2)}`,
    );
    expect(seriesPath(g, [5, 2], 'step')).toBe(
      `M ${seriesX(g, 0)} ${seriesY(g, 5)} H ${seriesX(g, 1)} V ${seriesY(g, 2)}`,
    );
    const { container } = renderInMotion(<SeriesView state={base({ mode: 'step' })} />);
    expect(container.querySelector('.viz-s-line')?.getAttribute('d')).toContain(' H ');
    expect(container.querySelector('[data-panel-kind="series"]')).toHaveAttribute('data-mode', 'step');
  });

  it('places pointer tags over their point and stacks two on one point (VS-3)', () => {
    const s = base({
      pointers: [
        { name: 'buy', index: 1, primary: true },
        { name: 'sell', index: 1 },
      ],
    });
    const { container } = renderInMotion(<SeriesView state={s} />);
    const tags = [...container.querySelectorAll<HTMLElement>('.viz-ptr')];
    expect(tags.map((t) => t.textContent)).toEqual(['buy', 'sell']);
    expect(tags[0]).toHaveAttribute('data-primary', 'true');
    expect(tags[0]?.style.transform).toContain(`translateX(${seriesX(seriesGeometry(s, false), 1)}px)`);
    expect(parseFloat(tags[1]!.style.top)).toBeLessThan(parseFloat(tags[0]!.style.top));
  });

  it('marks a pointer past the end (EN-11)', () => {
    const { container } = renderInMotion(<SeriesView state={base({ pointers: [{ name: 'i', index: 5 }] })} />);
    expect(container.querySelector('.viz-ptr')).toHaveAttribute('title', 'past end');
  });
});

describe('SeriesView lines, brackets, arrows, time arrow', () => {
  it('draws a labelled reference line that keeps its element when it moves', () => {
    const at = (value: number) =>
      base({ lines: [{ id: 'low', kind: 'reference', value, label: `min so far = ${value}` }] });
    const { container, rerenderIn } = renderInMotion(<SeriesView state={at(5)} />, 'forward-one');
    const line = container.querySelector<HTMLElement>('[data-line="low"]')!;
    expect(line).toHaveAttribute('data-kind', 'reference');
    expect(line).toHaveTextContent('min so far = 5');
    rerenderIn(<SeriesView state={at(2)} />);
    const moved = container.querySelector<HTMLElement>('[data-line="low"]')!;
    expect(moved).toBe(line);
    expect(moved.style.transform).toBe(`translateY(${seriesY(seriesGeometry(at(2), false), 2)}px)`);
  });

  it('draws a dashed guide line', () => {
    const { container } = renderInMotion(
      <SeriesView state={base({ lines: [{ id: 'buy', kind: 'guide', value: 5, label: 'buy at 5' }] })} />,
    );
    expect(container.querySelector('[data-line="buy"]')).toHaveAttribute('data-kind', 'guide');
  });

  it('draws a profit bracket beside the sell point spanning both prices, and a ghost "best" bracket', () => {
    const s = base({
      brackets: [
        { from: 1, to: 2, label: 'best +7', state: 'ghost' },
        { from: 1, to: 4, label: '+6', state: 'compare' },
      ],
    });
    const { container } = renderInMotion(<SeriesView state={s} />);
    const bs = [...container.querySelectorAll<HTMLElement>('.viz-sb')];
    expect(bs.map((b) => b.dataset.state)).toEqual(['ghost', 'compare']);
    expect(bs[0]).toHaveTextContent('best +7');
    const g = seriesGeometry(s, false);
    const box = bracketBox(g, s.brackets![1]!, [5, 2, 9, 4, 8], 0);
    expect(bs[1]?.style.left).toBe(`${box.x}px`);
    expect(bs[1]?.style.height).toBe(`${box.height}px`);
    expect(box.height).toBeCloseTo(seriesY(g, 2) - seriesY(g, 8), 5);
    expect(container.querySelectorAll('.viz-sb-c')).toHaveLength(2);
  });

  it('draws a rejected back-arrow with its label', () => {
    const { container } = renderInMotion(
      <SeriesView state={base({ arrows: [{ from: 3, to: 2, label: '+5: sell before buy', state: 'rejected' }] })} />,
    );
    expect(container.querySelector('[data-arrow="3-2"]')).toHaveAttribute('data-state', 'rejected');
    expect(container.querySelector('.viz-s-al')).toHaveTextContent('+5: sell before buy');
  });

  it('keeps the time arrow room while hidden, then shows it', () => {
    const hidden = renderInMotion(<SeriesView state={base({ timeArrow: { label: 'time', hidden: true } })} />);
    expect(hidden.container.querySelector('.viz-s-timel')).toHaveAttribute('data-hidden', 'true');
    const g1 = seriesGeometry(base({ timeArrow: { label: 'time', hidden: true } }), false);
    const g2 = seriesGeometry(base({ timeArrow: { label: 'time' } }), false);
    expect(g1.height).toBe(g2.height);
    expect(g2.height).toBeGreaterThan(seriesGeometry(base(), false).height);
    const shown = renderInMotion(<SeriesView state={base({ timeArrow: { label: 'time' } })} />);
    expect(shown.container.querySelector('.viz-s-timel')).not.toHaveAttribute('data-hidden');
  });
});

describe('SeriesView motion', () => {
  it('staggers the points in on an animated explainer Input frame, never on a jump', () => {
    const anim = renderInMotion(<SeriesView state={base()} enter />, 'forward-one');
    const ins = [...anim.container.querySelectorAll<HTMLElement>('.viz-sp-in')];
    expect(ins.every((e) => e.classList.contains('viz-m-enter'))).toBe(true);
    expect(ins[1]?.style.getPropertyValue('--viz-delay')).toBe('40ms');
    const jump = renderInMotion(<SeriesView state={base()} enter />, 'none');
    expect(jump.container.querySelector('.viz-m-enter')).toBeNull();
  });

  it('has no axe violations', async () => {
    const s = base({
      pointers: [{ name: 'price', index: 2, primary: true }],
      lines: [{ id: 'low', kind: 'reference', value: 2, label: 'min so far = 2' }],
      brackets: [{ from: 1, to: 2, label: '+7', state: 'found' }],
      arrows: [{ from: 3, to: 2, label: 'sell before buy', state: 'rejected' }],
      timeArrow: { label: 'time' },
    });
    const { container } = renderInMotion(<SeriesView state={s} panelId="prices" />);
    expect(await testAxe(container)).toEqual([]);
  });

  it('scales to the panel width even when the panel starts empty (event-count step line)', () => {
    const spy = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(200);
    try {
      const { container, rerenderIn } = renderInMotion(<SeriesView state={base({ points: [] })} />);
      expect(container.querySelector('[data-empty="true"]')).not.toBeNull();
      rerenderIn(<SeriesView state={base()} />);
      expect(container.querySelector<HTMLElement>('.viz-series')?.dataset.scale).toBeDefined();
    } finally {
      spy.mockRestore();
    }
  });
});
