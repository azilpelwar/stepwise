import { describe, expect, it } from 'vitest';
import '../engine/schemas/grid';
import { gridStateSchema, type GridViewState } from '../engine/schemas/grid';
import { isExplainerKind, panelElementIds, validatePanel } from '../engine/schemas/registry';
import { VISUAL_STATES, type VisualState } from '../engine/types';
import { describeFrame } from './describe';
import { describeGrid } from './gridDescribe';
import {
  GRID_GUTTER,
  GRID_MIN_CELL,
  cellTopOf,
  fitGridCell,
  gridGeometry,
  linkLabelPlacement,
  linkLabelWidth,
  tagPlacement,
} from './gridGeometry';
import { GridView } from './GridView';
import { panelView } from './panelViews';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const grid = (rows: string[], over: Partial<GridViewState> = {}): GridViewState => ({
  kind: 'grid',
  cells: rows.map((row) =>
    [...row].map((ch) => ({ value: ch, state: 'default' as VisualState, ...(ch === '0' ? { water: true } : {}) })),
  ),
  pointers: [],
  links: [],
  ...over,
});
const cells = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-grid-cell')];

describe('grid schema (VS-17)', () => {
  it('accepts a rectangular grid; element ids are "r,c"; it is an input/output kind', () => {
    const s = grid(['10', '01']);
    expect(validatePanel(s)).toEqual({ ok: true, kind: 'grid' });
    expect([...panelElementIds(s)]).toEqual(['0,0', '0,1', '1,0', '1,1']);
    expect(isExplainerKind('grid')).toBe(true);
  });

  it('rejects ragged rows, pointers off the grid (EN-11), and links or paths to missing cells', () => {
    expect(validatePanel(grid(['10', '1']))).toMatchObject({ ok: false });
    expect(validatePanel(grid(['10'], { pointers: [{ name: '(r, c)', r: 1, c: 0 }] }))).toMatchObject({ ok: false });
    expect(validatePanel(grid(['10'], { pointers: [{ name: '(r, c)', r: 0, c: -1 }] }))).toMatchObject({ ok: false });
    expect(validatePanel(grid(['10'], { links: [{ from: '0,0', to: '0,2', state: 'compare' }] }))).toMatchObject({
      ok: false,
    });
    expect(validatePanel(grid(['10'], { path: { cells: ['3,3'], state: 'compare' } }))).toMatchObject({ ok: false });
    expect(gridStateSchema.safeParse(grid(['10'], { path: { cells: ['0,0', '0,1'], state: 'found' } })).success).toBe(
      true,
    );
  });
});

describe('grid geometry (VS-51, VS-55)', () => {
  it('keeps 52px cells when they fit and shrinks them to fit the panel otherwise', () => {
    expect(fitGridCell(5, false, 0)).toEqual({ C: 52, G: 6 });
    expect(fitGridCell(5, false, 800)).toEqual({ C: 52, G: 6 });
    expect(fitGridCell(5, true, 800)).toEqual({ C: 38, G: 4 });
    // 8 columns at a 375px phone's panel (about 300px): everything fits.
    const small = fitGridCell(8, true, 300);
    expect(GRID_GUTTER + 8 * (small.C + small.G) - small.G).toBeLessThanOrEqual(300);
    expect(fitGridCell(8, true, 100).C).toBe(GRID_MIN_CELL);
  });

  it('reserves tag rows on request and clamps a tag inside the grid, shifting its caret onto the column', () => {
    const s = grid(['1']);
    expect(gridGeometry(s, false, 0, [0], 0).tagRows).toBe(0);
    expect(gridGeometry(s, false, 0, [0], 2).tagRows).toBe(2);
    const g = gridGeometry({ ...s, pointers: [{ name: '(row, col)', r: 0, c: 0 }] }, false, 0, [0]);
    expect(g.tagRows).toBe(1);
    const t = tagPlacement(g, { name: '(row, col)', r: 0, c: 0 }, 0);
    expect(t.top).toBeGreaterThanOrEqual(0);
    expect(t.x + t.caret).toBe(GRID_GUTTER + 26);
  });

  it('puts a link label in a lane under the cells, clear of every cell, and inside the grid width', () => {
    const plain = grid(['11000', '11010', '00100', '00011']);
    const label = "diagonals don't connect";
    const s = grid(['11000', '11010', '00100', '00011'], {
      links: [{ from: '1,1', to: '2,2', state: 'rejected', label }],
    });
    const g = gridGeometry(s, true, 300, [0], 0);
    expect(g.height).toBeGreaterThan(gridGeometry(plain, true, 300, [0], 0).height);
    const at = linkLabelPlacement(g, '1,1', '2,2', label);
    expect(at.top).toBeGreaterThanOrEqual(cellTopOf(g, 3) + g.C);
    expect(at.left - linkLabelWidth(label) / 2).toBeGreaterThanOrEqual(0);
    expect(at.left + linkLabelWidth(label) / 2).toBeLessThanOrEqual(g.width);
  });
});

describe('GridView', () => {
  it('is registered for the "grid" panel kind', () => {
    expect(panelView('grid')).toBe(GridView);
  });

  it('draws cells row by row, addressable by "r,c", with row and column indices; water is empty, land filled', () => {
    const { container } = renderInMotion(<GridView state={grid(['110', '001'])} panelId="grid" />);
    expect(cells(container).map((c) => c.getAttribute('data-viz-el'))).toEqual([
      '0,0',
      '0,1',
      '0,2',
      '1,0',
      '1,1',
      '1,2',
    ]);
    expect(cells(container).map((c) => c.textContent)).toEqual(['1', '1', '0', '0', '0', '1']);
    expect(cells(container)[2]).toHaveAttribute('data-water', 'true');
    expect(cells(container)[0]).not.toHaveAttribute('data-water');
    const ix = [...container.querySelectorAll('.viz-grid-ix')].map(
      (e) => `${e.getAttribute('data-axis')}${e.textContent}`,
    );
    expect(ix).toEqual(['col0', 'col1', 'col2', 'row0', 'row1']);
    expect(container.querySelector('[data-panel-kind="grid"]')).toHaveAttribute('data-cols', '3');
  });

  it.each(VISUAL_STATES)('renders the %s state with its non-colour cue', (state: VisualState) => {
    const { container } = renderInMotion(
      <GridView state={{ kind: 'grid', cells: [[{ value: '1', state }]], pointers: [], links: [] }} />,
    );
    const cell = cells(container)[0]!;
    expect(cell).toHaveAttribute('data-state', state);
    expect(Boolean(cell.querySelector('[data-cue="check"]'))).toBe(state === 'found');
    expect(Boolean(cell.querySelector('s'))).toBe(state === 'rejected');
  });

  it('shows the island label and the ring index small inside the cell', () => {
    const s = grid(['11']);
    s.cells[0]![0] = { value: '1', state: 'range', label: 2, ring: 0 };
    s.cells[0]![1] = { value: '1', state: 'new', label: 2, ring: 1 };
    const { getAllByTestId } = renderInMotion(<GridView state={s} />);
    expect(getAllByTestId('grid-label').map((e) => e.textContent)).toEqual(['2', '2']);
    expect(getAllByTestId('grid-ring').map((e) => e.textContent)).toEqual(['0', '1']);
  });

  it('pointer tags sit above their column and emphasize their row and column index', () => {
    const s = grid(['110', '011'], {
      pointers: [
        { name: '(r, c)', r: 0, c: 0 },
        { name: '(row, col)', r: 1, c: 2, primary: true },
      ],
    });
    const { container } = renderInMotion(<GridView state={s} pointerRows={2} />);
    const t = [...container.querySelectorAll<HTMLElement>('.viz-grid-tag')];
    expect(t.map((e) => [e.textContent, e.getAttribute('data-cell'), e.getAttribute('data-primary')])).toEqual([
      ['(r, c)', '0,0', null],
      ['(row, col)', '1,2', 'true'],
    ]);
    const tagged = [...container.querySelectorAll('.viz-grid-ix[data-tagged="true"]')].map(
      (e) => `${e.getAttribute('data-axis')}${e.textContent}`,
    );
    expect(tagged).toEqual(['col0', 'col2', 'row0', 'row1']);
  });

  it('draws the path overlay segment by segment (connect on animated steps only) and labelled links', () => {
    const s = grid(['11', '11'], {
      path: { cells: ['0,0', '1,0', '1,1'], state: 'compare' },
      links: [{ from: '0,1', to: '1,0', state: 'rejected', label: "diagonals don't connect" }],
    });
    const moving = renderInMotion(<GridView state={s} />, 'forward-one');
    const svg = moving.container.querySelector('.viz-grid-svg')!;
    expect(svg.querySelectorAll('[data-path-dot]')).toHaveLength(3);
    expect(svg.querySelectorAll(':scope > path')).toHaveLength(2);
    expect(svg.querySelector(':scope > path')).toHaveClass('viz-m-connect');
    // Path segments stop short of the cell centres, so the line never crosses a value; the dots sit under the values.
    const [x0, y0, x1, y1] = (svg.querySelector(':scope > path')!.getAttribute('d') ?? '')
      .match(/-?[\d.]+/g)!
      .map(Number);
    expect(x0).toBe(x1);
    expect(y1! - y0!).toBeGreaterThan(0);
    const dot = svg.querySelector('[data-path-dot="0,0"]')!;
    expect(Number(dot.getAttribute('cy'))).toBeGreaterThan(y0! - 1);
    expect(Number(dot.getAttribute('cy'))).toBeLessThan(y1!);
    expect(svg.querySelector('[data-link="0,1>1,0"]')).toHaveAttribute('data-state', 'rejected');
    expect(moving.container.querySelector('.viz-grid-linkl')).toHaveTextContent("diagonals don't connect");
    const jump = renderInMotion(<GridView state={s} />, 'none');
    expect(jump.container.querySelector('.viz-grid-svg > path')).not.toHaveClass('viz-m-connect');
  });

  it('staggers the cells in on an explainer Input frame', () => {
    const { container } = renderInMotion(<GridView state={grid(['10', '01'])} enter />, 'forward-one');
    expect(cells(container).every((c) => c.classList.contains('viz-m-enter'))).toBe(true);
    const still = renderInMotion(<GridView state={grid(['10'])} enter />, 'none');
    expect(cells(still.container).some((c) => c.classList.contains('viz-m-enter'))).toBe(false);
  });

  it('an empty grid renders its outline with "empty" (VS-53)', () => {
    const { container } = renderInMotion(<GridView state={grid([])} />);
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
  });

  it('describes the grid for screen readers (NFR-2)', () => {
    const s = grid(['110', '001'], { pointers: [{ name: '(r, c)', r: 0, c: 2 }] });
    s.cells[0]![0]!.label = 1;
    s.cells[0]![1]!.label = 1;
    s.cells[1]![2]!.label = 2;
    expect(describeGrid('grid', s)).toEqual([
      'grid: 2 × 3, rows 110 / 001',
      'labelled 1: 2 cells, 2: 1 cell',
      '(r, c) = (0, 2)',
    ]);
    expect(describeGrid('grid', grid([]))).toEqual(['grid: empty']);
    expect(describeFrame('Scan.', { grid: grid(['10']) })).toBe('Scan. grid: 1 × 2, rows 10.');
  });

  it('has no axe violations', async () => {
    const s = grid(['110', '011'], {
      pointers: [{ name: '(r, c)', r: 0, c: 1, primary: true }],
      path: { cells: ['0,0', '0,1'], state: 'compare' },
    });
    const { container } = renderInMotion(<GridView state={s} panelId="grid" />);
    expect(await testAxe(container)).toEqual([]);
  });
});
