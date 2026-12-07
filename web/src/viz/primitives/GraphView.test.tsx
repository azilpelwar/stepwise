import { describe, expect, it, vi } from 'vitest';
import '../engine/schemas/graph';
import type { GraphEdgeState, GraphNodeState, GraphViewState } from '../engine/schemas/graph';
import { panelElementIds, validatePanel } from '../engine/schemas/registry';
import { VISUAL_STATES, type VisualState } from '../engine/types';
import { describeFrame } from './describe';
import {
  curvePoint,
  describeGraph,
  edgeLabelSize,
  edgeShape,
  layoutGraph,
  nameHalfWidth,
  nameSamples,
  placeEdgeLabel,
  routeBend,
  topoOrder,
} from './graphGeometry';
import { GraphView } from './GraphView';
import { panelView } from './panelViews';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const node = (id: string, value: number, over: Partial<GraphNodeState> = {}): GraphNodeState => ({
  id,
  value,
  state: 'default',
  ...over,
});
const edge = (id: string, from: string, to: string, over: Partial<GraphEdgeState> = {}): GraphEdgeState => ({
  id,
  from,
  to,
  state: 'default',
  ...over,
});
/** 0 → 1, 0 → 2, 1 → 3, 2 → 3 (a diamond). */
const diamond = (over: Partial<GraphViewState> = {}): GraphViewState => ({
  kind: 'graph',
  nodes: [node('c0', 0), node('c1', 1), node('c2', 2), node('c3', 3)],
  edges: [edge('e0', 'c0', 'c1'), edge('e1', 'c0', 'c2'), edge('e2', 'c1', 'c3'), edge('e3', 'c2', 'c3')],
  pointers: [],
  ...over,
});
/** 0 → 2 → 1 → 0 (a cycle). */
const ring = (over: Partial<GraphViewState> = {}): GraphViewState => ({
  kind: 'graph',
  nodes: [node('c0', 0), node('c1', 1), node('c2', 2)],
  edges: [edge('e0', 'c1', 'c0'), edge('e1', 'c2', 'c1'), edge('e2', 'c0', 'c2')],
  pointers: [],
  ...over,
});
const nodes = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-graph-node')];
const at = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-node="${id}"].viz-graph-node`);
const left = (el: HTMLElement | null) => Number.parseFloat(el?.style.left ?? 'NaN');
const top = (el: HTMLElement | null) => Number.parseFloat(el?.style.top ?? 'NaN');

describe('graph schema (VS-16)', () => {
  it('accepts a graph; element ids are the node ids', () => {
    expect(validatePanel(diamond())).toEqual({ ok: true, kind: 'graph' });
    expect([...panelElementIds(diamond())]).toEqual(['c0', 'c1', 'c2', 'c3']);
    expect(validatePanel({ kind: 'graph', nodes: [], edges: [], pointers: [] })).toEqual({ ok: true, kind: 'graph' });
    expect(validatePanel(diamond({ trail: ['c0', 'c1', 'c3'] }))).toEqual({ ok: true, kind: 'graph' });
  });

  it('rejects edges to missing nodes, duplicate ids, broken trails and pointers on missing nodes (EN-11)', () => {
    const bad = (s: Partial<GraphViewState>) => validatePanel({ ...diamond(), ...s });
    expect(bad({ edges: [edge('e0', 'c0', 'zz')] })).toMatchObject({ ok: false });
    expect(bad({ nodes: [node('c0', 0), node('c0', 1)], edges: [] })).toMatchObject({ ok: false });
    expect(bad({ edges: [edge('e0', 'c0', 'c1'), edge('e0', 'c1', 'c2')] })).toMatchObject({ ok: false });
    expect(bad({ trail: ['c0', 'c3'] })).toMatchObject({ ok: false });
    expect(bad({ positions: { c0: { x: 0, y: 0 } } })).toMatchObject({ ok: false });
    const v = bad({ pointers: [{ name: 'course', node: 'zz' }] });
    expect(v.ok).toBe(false);
    expect(!v.ok && v.errors.join(' ')).toContain('EN-11');
  });
});

describe('graph geometry', () => {
  it('lays an acyclic graph out in layers, top to bottom, each layer centred', () => {
    const l = layoutGraph(diamond());
    expect(l.mode).toBe('layered');
    const p = (id: string) => l.pos.get(id)!;
    expect([p('c0').y, p('c1').y, p('c2').y, p('c3').y]).toEqual([0, 1, 1, 2]);
    expect(p('c1').x).toBeLessThan(p('c2').x);
    expect(p('c0').x).toBe((p('c1').x + p('c2').x) / 2);
    expect(p('c3').x).toBe(p('c0').x);
    expect(topoOrder(['a', 'b'], [{ from: 'b', to: 'a' }])).toEqual(['b', 'a']);
  });

  it('a long edge puts its target below the longest chain', () => {
    const s = diamond({ edges: [edge('e0', 'c0', 'c1'), edge('e1', 'c1', 'c2'), edge('e2', 'c0', 'c2')] });
    const l = layoutGraph(s);
    expect(l.layer.get('c2')).toBe(2);
  });

  it('lays a cyclic graph out on a circle, first node on top, clockwise in input order', () => {
    const l = layoutGraph(ring());
    expect(l.mode).toBe('circular');
    const p = (id: string) => l.pos.get(id)!;
    expect(p('c0').y).toBe(0);
    expect(p('c1').x).toBeGreaterThan(p('c0').x);
    expect(p('c2').x).toBeLessThan(p('c0').x);
  });

  it('ignores states and extra edges, so frames never move a node; authored positions win', () => {
    const plain = layoutGraph(diamond());
    const busy = layoutGraph(
      diamond({
        nodes: diamond().nodes.map((n) => ({ ...n, state: 'done' as const, badge: 'in 2' })),
        edges: [
          ...diamond().edges.map((e) => ({ ...e, state: 'rejected' as const })),
          edge('x0', 'c3', 'c0', { extra: true, state: 'rejected' }),
        ],
      }),
    );
    expect(busy.mode).toBe('layered');
    expect([...busy.pos]).toEqual([...plain.pos]);
    const authored = layoutGraph(
      diamond({ positions: { c0: { x: 3, y: 1 }, c1: { x: 4, y: 1 }, c2: { x: 5, y: 1 }, c3: { x: 6, y: 2 } } }),
    );
    expect(authored.mode).toBe('authored');
    expect(authored.pos.get('c0')).toEqual({ x: 0, y: 0 });
    expect(authored.pos.get('c3')).toEqual({ x: 3, y: 1 });
  });

  it('edges stop at the circles, end in an arrowhead at the target and bend apart when they go both ways', () => {
    const a = { cx: 0, cy: 0 };
    const b = { cx: 100, cy: 0 };
    const there = edgeShape(a, b, 20, 0.2);
    const back = edgeShape(b, a, 20, 0.2);
    expect(there.d.startsWith('M')).toBe(true);
    const tip = there.arrow.split(' ')[0]!.split(',').map(Number);
    expect(Math.hypot(tip[0]! - 100, tip[1]!)).toBeCloseTo(21, 0);
    expect(Math.sign(there.mid.cy)).toBe(-Math.sign(back.mid.cy));
    expect(edgeShape(a, a, 20, 0).d).toContain('C');
  });

  it('describes a graph with its arrows, cycle edges, badges and tags (NFR-2)', () => {
    const s = ring({
      edges: ring().edges.map((e) => ({ ...e, state: 'rejected' as const })),
      nodes: ring().nodes.map((n) => ({ ...n, badge: 'in 1' })),
      pointers: [{ name: 'course', node: 'c2' }],
    });
    expect(describeGraph('graph', s)).toEqual([
      'graph: 3 nodes, 1 → 0, 2 → 1, 0 → 2',
      'cycle edges 1 → 0, 2 → 1, 0 → 2',
      'badges 0: in 1, 1: in 1, 2: in 1',
      'course = 2',
    ]);
    expect(describeGraph('graph', { kind: 'graph', nodes: [], edges: [], pointers: [] })).toEqual(['graph: empty']);
    // Kahn's leftovers are blocked edges; a hypothetical extra edge reads "if added", never as a cycle edge.
    expect(describeGraph('graph', { ...s, rejectedAs: 'blocked', pointers: [], nodes: ring().nodes })[1]).toBe(
      'blocked edges 1 → 0, 2 → 1, 0 → 2',
    );
    const hypo = ring({ edges: [...ring().edges, { id: 'x0', from: 'c0', to: 'c2', state: 'rejected', extra: true }] });
    expect(describeGraph('graph', hypo)).toEqual(['graph: 3 nodes, 1 → 0, 2 → 1, 0 → 2', 'if added 0 → 2']);
    expect(describeFrame('Hi.', { graph: diamond({ edges: [] }) })).toBe('Hi. graph: 4 nodes, no edges.');
  });
});

describe('edge routing and labels (VS-55)', () => {
  it('centres a hypothetical edge held inside the drawing between two names (P09 watch-out at 390)', () => {
    // P09 Example 1 at phone width: Intro on top, Data Struct and Databases side by side, Sys Design below.
    const at = { c0: { cx: 88, cy: 53 }, c1: { cx: 44, cy: 131 }, c2: { cx: 132, cy: 131 }, c3: { cx: 88, cy: 209 } };
    const r = 17;
    const inside = (shape: { mid: { cx: number; cy: number } }) =>
      shape.mid.cx - 30 >= 0 && shape.mid.cx + 30 <= 176 && shape.mid.cy >= 10;
    const names = [...nameSamples(at.c1, r, 'Data Struct'), ...nameSamples(at.c2, r, 'Databases')];
    const shape = edgeShape(at.c3, at.c0, r, routeBend(at.c3, at.c0, r, 0.45, [at.c1, at.c2], names, inside));
    let left = Infinity;
    let right = Infinity;
    for (let k = 1; k < 100; k++) {
      const p = curvePoint(shape, k / 100);
      if (p.cy < at.c1.cy + r + 4 || p.cy > at.c1.cy + r + 20) continue;
      left = Math.min(left, p.cx - (at.c1.cx + nameHalfWidth('Data Struct')));
      right = Math.min(right, at.c2.cx - nameHalfWidth('Databases') - p.cx);
    }
    expect(left).toBeGreaterThan(4);
    expect(right).toBeGreaterThan(4);
  });

  it('bends a layer-skipping edge around the node in its way', () => {
    const a = { cx: 100, cy: 20 };
    const mid = { cx: 100, cy: 100 };
    const b = { cx: 100, cy: 180 };
    const clearance = (bend: number) =>
      Math.min(
        ...Array.from({ length: 19 }, (_, k) => curvePoint(edgeShape(a, b, 20, bend), (k + 1) / 20)).map((p) =>
          Math.hypot(p.cx - mid.cx, p.cy - mid.cy),
        ),
      );
    expect(clearance(0)).toBeLessThan(20);
    const bend = routeBend(a, b, 20, 0.08, [mid]);
    expect(clearance(bend)).toBeGreaterThanOrEqual(32);
    // Nothing in the way: the base bend stays.
    expect(routeBend(a, b, 20, 0.08, [{ cx: 400, cy: 100 }])).toBe(0.08);
  });

  it("moves an edge label off a pointer tag that covers the curve's middle", () => {
    const shape = edgeShape({ cx: 0, cy: 0 }, { cx: 0, cy: 120 }, 20, 0);
    const size = edgeLabelSize('back edge');
    expect(placeEdgeLabel(shape, size, [])).toEqual(shape.mid);
    const tag = { x0: -30, x1: 30, y0: 50, y1: 72 };
    const p = placeEdgeLabel(shape, size, [tag]);
    const box = { x0: p.cx - size.w / 2, x1: p.cx + size.w / 2, y0: p.cy - size.h / 2, y1: p.cy + size.h / 2 };
    expect(box.x1 <= tag.x0 || box.x0 >= tag.x1 || box.y1 <= tag.y0 || box.y0 >= tag.y1).toBe(true);
  });
});

describe('GraphView', () => {
  it('is registered for the "graph" panel kind', () => {
    expect(panelView('graph')).toBe(GraphView);
  });

  it('draws 40px circles addressable by id, one arrow per edge, names, badges and pointer tags', () => {
    const s = diamond({ pointers: [{ name: 'course', node: 'c1', primary: true }] });
    s.nodes[1] = { ...s.nodes[1]!, name: 'Data Struct', badge: 'in 1' };
    const { container } = renderInMotion(<GraphView state={s} panelId="graph" />);
    const ns = nodes(container);
    expect(ns).toHaveLength(4);
    expect(ns[0]).toHaveAttribute('data-viz-el', 'c0');
    expect(ns[0]).toHaveAttribute('data-viz-panel', 'graph');
    expect(ns[0]?.style.width).toBe('40px');
    expect(container.querySelectorAll('.viz-graph-edge path')).toHaveLength(4);
    expect(container.querySelectorAll('.viz-graph-edge polygon')).toHaveLength(4);
    expect(container.querySelector('.viz-graph-name')).toHaveTextContent('Data Struct');
    expect(at(container, 'c1')?.querySelector('[data-badge]')).toHaveTextContent('in 1');
    const tag = container.querySelector('.viz-graph-ptr');
    expect(tag).toHaveTextContent('course');
    expect(tag).toHaveAttribute('data-primary', 'true');
    expect(top(at(container, 'c1'))).toBeGreaterThan(top(at(container, 'c0')));
    expect(top(at(container, 'c3'))).toBeGreaterThan(top(at(container, 'c1')));
    expect(container.querySelector('[data-panel-kind="graph"]')).toHaveAttribute('data-layout', 'layered');
  });

  it.each(VISUAL_STATES)('renders the %s node state with its non-colour cue', (state: VisualState) => {
    const s: GraphViewState = { kind: 'graph', nodes: [node('c0', 7, { state })], edges: [], pointers: [] };
    const { container } = renderInMotion(<GraphView state={s} />);
    const n = nodes(container)[0]!;
    expect(n).toHaveAttribute('data-state', state);
    expect(Boolean(n.querySelector('[data-cue="check"]'))).toBe(state === 'found');
    expect(Boolean(n.querySelector('s'))).toBe(state === 'rejected');
  });

  it('marks edge states (a cycle edge is rejected, with its label) and draws the trail under the path', () => {
    const s = ring({
      edges: [
        edge('e0', 'c1', 'c0', { state: 'rejected', label: 'back edge' }),
        edge('e1', 'c2', 'c1', { state: 'active' }),
        edge('e2', 'c0', 'c2', { state: 'done' }),
      ],
      trail: ['c0', 'c2', 'c1'],
    });
    const { container } = renderInMotion(<GraphView state={s} panelId="graph" />, 'forward-one');
    expect(container.querySelector('[data-edge="e0"]')).toHaveAttribute('data-state', 'rejected');
    expect(container.querySelector('[data-edge="e2"]')).toHaveAttribute('data-state', 'done');
    expect(container.querySelector('.viz-graph-edge-l')).toHaveTextContent('back edge');
    const trail = container.querySelectorAll('.viz-graph-trail path');
    expect(trail).toHaveLength(2);
    expect(trail[0]).toHaveClass('viz-m-connect');
    // The highlighted edges are drawn last, on top of the quiet ones.
    expect([...container.querySelectorAll('[data-edge]')].map((e) => e.getAttribute('data-edge'))).toEqual([
      'e2',
      'e1',
      'e0',
    ]);
  });

  it('an extra (hypothetical) edge is drawn but moves no node', () => {
    const a = renderInMotion(<GraphView state={diamond()} />);
    const before = nodes(a.container).map((n) => [left(n), top(n)]);
    a.unmount();
    const b = renderInMotion(
      <GraphView
        state={diamond({
          edges: [...diamond().edges, edge('x0', 'c3', 'c0', { extra: true, state: 'rejected', label: 'if added' })],
        })}
      />,
    );
    expect(nodes(b.container).map((n) => [left(n), top(n)])).toEqual(before);
    expect(b.container.querySelector('[data-edge="x0"]')).toHaveAttribute('data-extra', 'true');
  });

  it('a changed badge slides its new value in on an animated step only', () => {
    const one = diamond();
    one.nodes[3] = { ...one.nodes[3]!, badge: 'in 2' };
    const two = diamond();
    two.nodes[3] = { ...two.nodes[3]!, badge: 'in 1' };
    const r = renderInMotion(<GraphView state={one} />, 'forward-one');
    r.rerenderIn(<GraphView state={two} />, 'forward-one');
    expect(at(r.container, 'c3')?.querySelector('[data-badge] span')).toHaveClass('viz-m-value');
    r.rerenderIn(<GraphView state={one} />, 'none');
    expect(at(r.container, 'c3')?.querySelector('[data-badge] span')).not.toHaveClass('viz-m-value');
  });

  it('an empty graph renders its outline with "empty" (VS-53)', () => {
    const { container } = renderInMotion(<GraphView state={{ kind: 'graph', nodes: [], edges: [], pointers: [] }} />);
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
  });

  it('scales a graph that replaces the empty view (no nodes → a diamond) to its panel (EC-7, VS-55)', () => {
    // Same regression as TreeView: an observer attached only on mount never attaches when the first render is the
    // empty view (no box), so the later graph would stay at 100% and stick out of a narrow panel.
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
      return this.classList.contains('viz-graph-box') ? 60 : 0;
    });
    try {
      const { container, rerenderIn } = renderInMotion(
        <GraphView state={{ kind: 'graph', nodes: [], edges: [], pointers: [] }} />,
      );
      expect(observed).toHaveLength(0);
      rerenderIn(<GraphView state={diamond()} />);
      expect(observed).toHaveLength(1);
      expect(Number(container.querySelector('.viz-graph')!.getAttribute('data-scale'))).toBeLessThan(1);
    } finally {
      width.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('stagger-enters nodes layer by layer only on an animated forward step; a queued node appears as its fly lands', () => {
    const a = renderInMotion(<GraphView state={diamond()} enter />, 'forward-one');
    const delay = (id: string) =>
      Number.parseFloat(at(a.container, id)?.style.getPropertyValue('--viz-delay') ?? 'NaN');
    expect(nodes(a.container).every((n) => n.classList.contains('viz-m-enter'))).toBe(true);
    expect(delay('c0')).toBeLessThan(delay('c1'));
    expect(delay('c2')).toBeLessThan(delay('c3'));
    a.unmount();
    const s = diamond();
    s.nodes[2] = { ...s.nodes[2]!, state: 'new' };
    const b = renderInMotion(<GraphView state={s} panelId="graph" enter />, 'none');
    expect(nodes(b.container).some((n) => n.classList.contains('viz-m-enter'))).toBe(false);
    expect(at(b.container, 'c2')).toHaveAttribute('data-viz-appear');
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="graph: 4 nodes">
        <GraphView state={diamond({ pointers: [{ name: 'course', node: 'c0', primary: true }] })} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
