import { describe, expect, it } from 'vitest';
import {
  listStateSchema,
  NULL_END_ID,
  NULL_START_ID,
  nullSide,
  type LinkedListViewState,
} from '../engine/schemas/list';
import { validatePanel, panelElementIds } from '../engine/schemas/registry';
import { LinkedListView } from './LinkedListView';
import { arrowPath, describeList, listGeometry } from './listGeometry';
import { panelView } from './panelViews';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';
import { RANGE_LANE } from './rangeLane';

const list = (over: Partial<LinkedListViewState> = {}): LinkedListViewState => ({
  kind: 'list',
  nullStart: true,
  nodes: [
    { id: 'n0', value: 1, state: 'default', name: 'Typed', next: null },
    { id: 'n1', value: 2, state: 'active', name: 'Bolded', next: 'n2' },
    { id: 'n2', value: 3, state: 'found', name: 'Moved', next: null },
  ],
  pointers: [
    { name: 'prev', index: 0 },
    { name: 'curr', index: 1, primary: true },
    { name: 'next', index: 1 },
  ],
  ranges: [{ from: 0, to: 0, label: 'reversed', state: 'range' }],
  ...over,
});

describe('list panel schema (VS-14, EN-11)', () => {
  it('accepts a valid state and exposes node ids plus both null slots as elements', () => {
    expect(validatePanel(list())).toEqual({ ok: true, kind: 'list' });
    expect([...panelElementIds(list())]).toEqual(['n0', 'n1', 'n2', NULL_START_ID, NULL_END_ID]);
  });

  it('rejects pointers out of [-1, n], unknown next ids, duplicate ids and a start null without nullStart', () => {
    expect(listStateSchema.safeParse(list({ pointers: [{ name: 'curr', index: 4 }] })).success).toBe(false);
    expect(listStateSchema.safeParse(list({ pointers: [{ name: 'prev', index: -1 }], nullStart: false })).success).toBe(
      false,
    );
    const badNext = list();
    badNext.nodes[1]!.next = 'n9';
    expect(listStateSchema.safeParse(badNext).success).toBe(false);
    const dup = list();
    dup.nodes[1]!.id = 'n0';
    expect(listStateSchema.safeParse(dup).success).toBe(false);
    const start = list({ nullStart: false, ranges: [], pointers: [] });
    start.nodes[0]!.nullAt = 'start';
    expect(listStateSchema.safeParse(start).success).toBe(false);
    expect(listStateSchema.safeParse(list({ ranges: [{ from: 0, to: 3, state: 'range' }] })).success).toBe(false);
  });

  it('places null arrows: last → end, first → start, middle → below, unless nullAt says otherwise', () => {
    const s = list();
    expect(nullSide(s, 2)).toBe('end');
    expect(nullSide(s, 0)).toBe('start');
    const mid = list({
      nodes: [
        ...list()
          .nodes.slice(0, 1)
          .map((n) => ({ ...n, next: 'n1' })),
        { ...list().nodes[1]!, next: null },
        list().nodes[2]!,
      ],
    });
    expect(nullSide(mid, 1)).toBe('below');
    expect(
      nullSide({ nodes: [{ id: 'a', value: 1, state: 'default', next: null, nullAt: 'start' }], nullStart: true }, 0),
    ).toBe('start');
  });
});

describe('LinkedListView (VS-14)', () => {
  it('is registered as the view of kind "list"', () => {
    expect(panelView('list')).toBe(LinkedListView);
  });

  it('renders node boxes with values, states, scenario names and addressable ids', () => {
    const { container } = renderInMotion(<LinkedListView state={list()} panelId="list" />);
    const nodes = [...container.querySelectorAll<HTMLElement>('.viz-ll-node')];
    expect(nodes.map((n) => n.textContent?.replace('✓', ''))).toEqual(['1', '2', '3']);
    expect(nodes[1]).toHaveAttribute('data-state', 'active');
    expect(nodes[1]).toHaveAttribute('data-viz-el', 'n1');
    expect(nodes[1]).toHaveAttribute('data-viz-panel', 'list');
    expect(nodes[2]?.querySelector('[data-cue="check"]')).not.toBeNull();
    expect([...container.querySelectorAll('.viz-ll-name')].map((n) => n.textContent)).toEqual([
      'Typed',
      'Bolded',
      'Moved',
    ]);
  });

  it('draws one arrow per node: forward above, reversed below, null to the start slot and the end terminal', () => {
    const { container } = renderInMotion(<LinkedListView state={list()} panelId="list" />);
    const paths = [...container.querySelectorAll<SVGPathElement>('.viz-ll-arrows path')];
    expect(paths).toHaveLength(3);
    expect(container.querySelector('[data-viz-el="null-start"]')).toHaveTextContent('null');
    expect(container.querySelector('[data-viz-el="null-end"]')).toHaveAttribute('data-used', 'true');
    // The active node's arrow is the accent one.
    expect(paths.filter((p) => p.getAttribute('data-tone') === 'accent')).toHaveLength(1);
  });

  it('arrow paths curve above for rightward targets and below for leftward ones', () => {
    const g = listGeometry(list(), false, [0, 0, 1]);
    const right = arrowPath(g, 3, 0, { kind: 'node', index: 1 });
    const left = arrowPath(g, 3, 1, { kind: 'node', index: 0 });
    expect(Number(right.match(/M[\d.]+ ([\d.]+)/)?.[1])).toBeLessThan(g.nodeTop);
    expect(Number(left.match(/M[\d.]+ ([\d.]+)/)?.[1])).toBeGreaterThan(g.nodeTop + g.C);
  });

  it('re-targeting an arrow mounts a new curve that draws on an animated step (connect)', () => {
    const before = list({ ranges: [] });
    before.nodes[1]!.next = 'n2';
    const r = renderInMotion(<LinkedListView state={before} />, 'forward-one');
    const after = list({ ranges: [] });
    after.nodes[1]!.next = 'n0';
    r.rerenderIn(<LinkedListView state={after} />, 'forward-one');
    const accent = r.container.querySelector('.viz-ll-arrows path[data-tone="accent"]');
    expect(accent).toHaveClass('viz-m-connect');
    r.rerenderIn(<LinkedListView state={after} />, 'none');
    expect(r.container.querySelector('.viz-ll-arrows path[data-tone="accent"]')).toHaveClass('viz-m-connect');
  });

  it('stacks pointer tags on one node and sits -1 / n tags on the null slots (EN-11)', () => {
    const s = list({
      pointers: [
        { name: 'prev', index: -1 },
        { name: 'curr', index: 3, primary: true },
        { name: 'next', index: 3 },
      ],
    });
    const { container } = renderInMotion(<LinkedListView state={s} />);
    const tags = [...container.querySelectorAll<HTMLElement>('.viz-ptr')];
    expect(tags.map((t) => [t.textContent, t.dataset.index, t.dataset.level])).toEqual([
      ['prev', '-1', '0'],
      ['curr', '3', '0'],
      ['next', '3', '1'],
    ]);
    expect(tags[1]).toHaveAttribute('data-primary', 'true');
    expect(Number.parseFloat(tags[2]!.style.top)).toBeLessThan(Number.parseFloat(tags[1]!.style.top));
  });

  it('draws the "reversed" range band with its label', () => {
    const { container } = renderInMotion(<LinkedListView state={list()} />);
    const band = container.querySelector('.viz-range');
    expect(band).toHaveAttribute('data-state', 'range');
    expect(band).toHaveTextContent('reversed');
  });

  it('puts the "reversed" label in its own lane: clear of node 1 and below every pointer tag and caret (VS-14)', () => {
    const { container } = renderInMotion(<LinkedListView state={list()} />);
    const band = container.querySelector<HTMLElement>('.viz-range')!;
    expect(band.querySelector('.viz-range-l')).toHaveAttribute('data-place', 'lane');
    const labelTop = parseFloat(band.style.top) - RANGE_LANE;
    const labelBottom = labelTop + 16;
    const lowestTagBottom = Math.max(
      ...[...container.querySelectorAll<HTMLElement>('.viz-ptr')].map((t) => parseFloat(t.style.top) + 25),
    );
    expect(labelTop).toBeGreaterThanOrEqual(lowestTagBottom);
    const g = listGeometry(list(), false, [0, 0, 1], true);
    expect(labelBottom).toBeLessThanOrEqual(g.nodeTop);
  });

  it('reserves the label lane from the sequence (`rangeLabels`), so nodes do not move when the band appears', () => {
    const flat = listGeometry(list({ ranges: [] }), false, [0]);
    const lane = listGeometry(list({ ranges: [] }), false, [0], true);
    expect(lane.nodeTop - flat.nodeTop).toBe(RANGE_LANE);
    const nodeTop = (c: HTMLElement) => c.querySelector<HTMLElement>('.viz-ll-node')!.style.top;
    const a = renderInMotion(<LinkedListView state={list({ ranges: [] })} rangeLabels />);
    const before = nodeTop(a.container);
    a.unmount();
    const b = renderInMotion(<LinkedListView state={list()} />);
    expect(nodeTop(b.container)).toBe(before);
  });

  it('draws ghost preview arrows dashed, in addition to the real arrows', () => {
    const s = list({
      preview: [
        { from: 'n1', to: 'n0' },
        { from: 'n0', to: null },
      ],
    });
    const { container } = renderInMotion(<LinkedListView state={s} />);
    expect(container.querySelectorAll('.viz-ll-arrows path[data-ghost="true"]')).toHaveLength(2);
    expect(container.querySelectorAll('.viz-ll-arrows path:not([data-ghost])')).toHaveLength(3);
  });

  it('a null arrow from a middle node is a short stub labelled null', () => {
    const s = list({ ranges: [], pointers: [] });
    s.nodes[0]!.next = 'n1';
    s.nodes[1]!.next = null;
    const { container } = renderInMotion(<LinkedListView state={s} />);
    expect(container.querySelectorAll('.viz-ll-stub')).toHaveLength(1);
  });

  it('an empty list renders its outline with "empty" and the null terminal (VS-53)', () => {
    const s: LinkedListViewState = {
      kind: 'list',
      nullStart: true,
      nodes: [],
      pointers: [{ name: 'head', index: 0, primary: true }],
      ranges: [],
    };
    const { container } = renderInMotion(<LinkedListView state={s} />);
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
    expect(container.querySelector('[data-viz-el="null-end"]')).toHaveAttribute('data-used', 'true');
  });

  it('staggers nodes in on an animated explainer step only', () => {
    const a = renderInMotion(<LinkedListView state={list()} enter />, 'forward-one');
    expect(a.container.querySelector('.viz-ll-node')).toHaveClass('viz-m-enter');
    a.unmount();
    const b = renderInMotion(<LinkedListView state={list()} enter />, 'none', 1, true);
    expect(b.container.querySelector('.viz-ll-node')).not.toHaveClass('viz-m-enter');
  });

  it('fits 8 nodes and both null slots in 520px at desktop size (VS-55 at 1024px)', () => {
    const nodes = Array.from({ length: 8 }, (_, k) => ({
      id: `n${k}`,
      value: 99,
      state: 'default' as const,
      next: k < 7 ? `n${k + 1}` : null,
    }));
    const g = listGeometry({ kind: 'list', nullStart: true, nodes, pointers: [], ranges: [] }, false, [0]);
    expect(g.width).toBeLessThanOrEqual(520);
  });

  it('describes itself for the stage label (NFR-2)', () => {
    expect(describeList('list', list())).toEqual([
      'list: 1 → null, 2 → 3, 3 → null',
      'prev = 1',
      'curr = 2',
      'next = 2',
    ]);
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="list">
        <LinkedListView state={list({ preview: [{ from: 'n1', to: 'n0' }] })} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
