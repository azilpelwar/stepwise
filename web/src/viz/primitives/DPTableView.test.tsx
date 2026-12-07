import { describe, expect, it } from 'vitest';
import '../engine/schemas/dp';
import { validatePanel } from '../engine/schemas/registry';
import type { DPTableViewState } from '../engine/schemas/dp';
import { DPTableView } from './DPTableView';
import { arrowCurve, boxOf, dpGeometry } from './dpGeometry';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const stairs = (over: Partial<DPTableViewState> = {}): DPTableViewState => ({
  kind: 'dp',
  mode: 'stairs',
  rows: [{ cells: [1, 1, 2, null, null].map((value, i) => ({ value, state: i === 2 ? 'active' : 'default' })) }],
  colLabels: ['ground', '1', '2', '3', '4'],
  arrows: [
    { from: '0,0', to: '0,2', state: 'compare' },
    { from: '0,1', to: '0,2', state: 'compare' },
  ],
  paths: [],
  tags: [
    { name: 'a', col: 0 },
    { name: 'b', col: 1, primary: true },
  ],
  ...over,
});

const table: DPTableViewState = {
  kind: 'dp',
  mode: 'table',
  rows: [
    { key: 'r0', label: '∅', cells: [0, 0, 0].map((value) => ({ value, state: 'done' })) },
    {
      key: 'r1',
      label: 'a',
      cells: [
        { value: 0, state: 'done' },
        { value: 1, state: 'found' },
        { value: null, state: 'default' },
      ],
    },
  ],
  colLabels: ['∅', 'a', 'b'],
  corner: 'dp',
  arrows: [{ from: '0,0', to: '1,1', state: 'found' }],
  paths: [{ cells: ['1,1', '0,0'], state: 'found', label: 'backtrack' }],
  tags: [],
};

describe('dp schema', () => {
  it('accepts stairs and 2-D tables', () => {
    expect(validatePanel(stairs())).toEqual({ ok: true, kind: 'dp' });
    expect(validatePanel(table)).toEqual({ ok: true, kind: 'dp' });
  });

  it('rejects ragged rows, a multi-row staircase, unknown cells and tags out of bounds (EN-11)', () => {
    const ragged = { ...table, rows: [table.rows[0]!, { cells: [{ value: 1, state: 'default' }] }] };
    expect(validatePanel(ragged).ok).toBe(false);
    expect(validatePanel({ ...table, mode: 'stairs' }).ok).toBe(false);
    expect(validatePanel(stairs({ arrows: [{ from: '0,9', to: '0,2', state: 'compare' }] })).ok).toBe(false);
    expect(validatePanel(stairs({ paths: [{ cells: ['2,0'], state: 'found' }] })).ok).toBe(false);
    const v = validatePanel(stairs({ tags: [{ name: 'b', col: 6 }] }));
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errors.join()).toMatch(/EN-11/);
    expect(validatePanel(stairs({ tags: [{ name: 'b', col: -1 }] })).ok).toBe(true);
    expect(validatePanel(stairs({ colLabels: ['x'] })).ok).toBe(false);
  });
});

describe('DPTableView (VS-18)', () => {
  it('draws the staircase: each step higher than the one before, with risers and labels', () => {
    const { container } = renderInMotion(<DPTableView state={stairs()} panelId="stairs" />);
    const cells = [...container.querySelectorAll<HTMLElement>('.viz-dp-cell')];
    expect(cells).toHaveLength(5);
    const tops = cells.map((c) => parseFloat(c.style.top));
    for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeLessThan(tops[i - 1]!);
    expect(container.querySelectorAll('.viz-dp-riser')).toHaveLength(5);
    expect([...container.querySelectorAll('[data-col-label]')].map((l) => l.textContent)).toEqual([
      'ground',
      '1',
      '2',
      '3',
      '4',
    ]);
    expect(container.querySelector('[data-viz-el="0,2"]')).toHaveAttribute('data-state', 'active');
    expect(container.querySelector('[data-viz-el="0,3"]')).toHaveAttribute('data-filled', 'false');
  });

  it('draws dependency arrows with heads into the active cell, and the tags a and b', () => {
    const { container } = renderInMotion(<DPTableView state={stairs()} panelId="stairs" />);
    expect(container.querySelectorAll('[data-arrow]')).toHaveLength(2);
    expect(container.querySelector('[data-arrow="0,0>0,2"] .viz-dp-head')).not.toBeNull();
    const tags = [...container.querySelectorAll('.viz-dp-tag')];
    expect(tags.map((t) => t.textContent)).toEqual(['a', 'b']);
    expect(tags[1]).toHaveAttribute('data-primary', 'true');
  });

  it('arrows start and end outside the cells, so they never cross a number (VS-52)', () => {
    for (const s of [stairs(), table]) {
      const g = dpGeometry(s, false);
      for (const a of s.arrows) {
        const m = /^M([\d.-]+) ([\d.-]+) Q[\d.-]+ [\d.-]+ ([\d.-]+) ([\d.-]+)$/.exec(arrowCurve(g, a.from, a.to).d)!;
        const [sx, sy, ex, ey] = m.slice(1).map(Number) as [number, number, number, number];
        const inside = (x: number, y: number, id: string) => {
          const b = boxOf(g, id);
          return x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;
        };
        expect(inside(sx, sy, a.from)).toBe(false);
        expect(inside(ex, ey, a.to)).toBe(false);
      }
    }
  });

  it('a value that arrives on a forward step fills in after the arrows; jumps render plainly', () => {
    const a = renderInMotion(<DPTableView state={stairs()} />, 'forward-one');
    expect(a.container.querySelector('[data-viz-el="0,2"] .viz-v')).toHaveClass('viz-m-fill');
    expect(a.container.querySelector<HTMLElement>('[data-viz-el="0,2"] .viz-v')?.style.animationDelay).toContain(
      '200ms',
    );
    a.unmount();
    const b = renderInMotion(<DPTableView state={stairs()} />, 'none');
    expect(b.container.querySelector('.viz-m-fill')).toBeNull();
  });

  it('2-D table: header labels, corner, row labels, found cue and the backtrack path legend', () => {
    const { container, getByText } = renderInMotion(<DPTableView state={table} panelId="dp" />);
    expect(container.querySelector('[data-mode="table"]')).not.toBeNull();
    expect([...container.querySelectorAll('[data-row-label]')].map((l) => l.textContent)).toEqual(['∅', 'a']);
    expect(container.querySelector('[data-corner]')).toHaveTextContent('dp');
    expect(container.querySelector('[data-viz-el="1,1"] [data-cue="check"]')).not.toBeNull();
    expect(container.querySelector('[data-layer="under"] [data-path="0"]')).not.toBeNull();
    expect(getByText('backtrack')).toBeInTheDocument();
  });

  it('rolling rows keep their key (move, P11 two-row mode)', () => {
    const { container } = renderInMotion(<DPTableView state={table} />);
    expect(container.querySelector('[data-viz-el="1,0"]')).toHaveAttribute('data-row-key', 'r1');
  });

  it('an empty table renders its outline with "empty" (VS-53)', () => {
    const { container } = renderInMotion(
      <DPTableView state={{ ...table, rows: [], colLabels: undefined, arrows: [], paths: [] }} />,
    );
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
  });

  it('nine steps fit a 1024px viewport’s stage (VS-55) and the compact size shrinks cells', () => {
    const nine = stairs({
      rows: [{ cells: Array.from({ length: 9 }, () => ({ value: null, state: 'default' as const })) }],
      colLabels: undefined,
      arrows: [],
      tags: [],
    });
    expect(dpGeometry(nine, false).width).toBeLessThanOrEqual(507);
    expect(dpGeometry(nine, true).width).toBeLessThanOrEqual(343);
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="staircase">
        <DPTableView state={stairs({ paths: [{ cells: ['0,0', '0,1', '0,3'], state: 'found', label: '1 + 2' }] })} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
