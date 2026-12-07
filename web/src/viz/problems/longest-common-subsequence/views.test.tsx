import { describe, expect, it } from 'vitest';
import { panelElementIds, validatePanel } from '../../engine/schemas/registry';
import { panelView } from '../../primitives/panelViews';
import { renderInMotion } from '../../primitives/testUtils';
import { testAxe } from '../../primitives/testAxe';
import { LcsStringsView } from './LcsStringsView';
import { fitZoom } from './fit';
import { LcsTableView } from './LcsTableView';
import { stringsPanel, tablePanel, tableRow } from './model';
import { describeFrame } from '../../primitives/describe';
import './views';

describe('lcs-strings panel (P11 lead panel over two StringViews)', () => {
  const state = stringsPanel('ab', 'ba', {
    top: (k) => (k === 0 ? 'found' : 'rejected'),
    links: [
      { from: 0, to: 1, state: 'found' },
      { from: 1, to: 0, state: 'rejected', label: 'order must be kept' },
    ],
    topPointers: [{ name: 'i - 1', index: 2 }],
  });

  it('validates, addresses characters as a<k> / b<k> and rejects links outside the strings', () => {
    expect(validatePanel(state)).toEqual({ ok: true, kind: 'lcs-strings' });
    expect([...panelElementIds(state)]).toEqual(['a0', 'a1', 'b0', 'b1']);
    expect(validatePanel({ ...state, links: [{ from: 2, to: 0, state: 'found' }] })).toMatchObject({ ok: false });
    expect(validatePanel(stringsPanel('ab', '', { topPointers: [{ name: 'i - 1', index: 3 }] }))).toMatchObject({
      ok: false,
    });
  });

  it('renders both strings with labels, states and a line per link', async () => {
    const { container, getByText } = renderInMotion(<LcsStringsView state={state} panelId="strings" />);
    expect(getByText('text1')).toBeTruthy();
    expect(getByText('text2')).toBeTruthy();
    expect(container.querySelectorAll('[data-panel-kind="string"]')).toHaveLength(2);
    expect(container.querySelector('[data-viz-panel="strings"][data-viz-el="a0"]')?.getAttribute('data-state')).toBe(
      'found',
    );
    expect(container.querySelector('[data-viz-el="a1"] s')).not.toBeNull();
    expect(container.querySelectorAll('.lcs-lines path')).toHaveLength(2);
    expect(container.querySelector('.lcs-lines path[data-state="rejected"]')).not.toBeNull();
    expect(getByText('order must be kept')).toBeTruthy();
    expect(await testAxe(container)).toEqual([]);
  });

  it('found lines differ from compare lines by more than colour: heavier stroke and end dots', () => {
    const s = stringsPanel('ab', 'ab', {
      links: [
        { from: 0, to: 0, state: 'found' },
        { from: 1, to: 1, state: 'compare' },
      ],
    });
    const { container } = renderInMotion(<LcsStringsView state={s} />);
    const found = container.querySelector<SVGPathElement>('.lcs-lines path[data-state="found"]');
    const compare = container.querySelector<SVGPathElement>('.lcs-lines path[data-state="compare"]');
    expect(found?.style.strokeWidth).toBe('2.5');
    expect(compare?.style.strokeWidth).toBe('');
    expect(container.querySelectorAll('.lcs-lines g[data-state="found"] circle.lcs-line-dot')).toHaveLength(2);
    expect(container.querySelectorAll('.lcs-lines g[data-state="compare"] circle')).toHaveLength(0);
  });

  it('puts the text2 label under its string, so pairing lines never cross it', () => {
    const { container } = renderInMotion(<LcsStringsView state={state} />);
    const kids = [...(container.querySelector('.lcs-strings')?.children ?? [])];
    const bottomRow = kids.findIndex((el) => el.getAttribute('data-lcs-row') === 'bottom');
    const label = kids.findIndex((el) => el.getAttribute('data-lcs-label') === 'bottom');
    expect(kids[label]?.textContent).toBe('text2');
    expect(label).toBe(bottomRow + 1);
    // Nothing but the gap sits between the two strings.
    const topRow = kids.findIndex((el) => el.getAttribute('data-lcs-row') === 'top');
    expect(kids.slice(topRow + 1, bottomRow).map((el) => el.className)).toEqual(['lcs-gap']);
  });

  it('empty strings render their outlines with "empty" (VS-53)', () => {
    const { container } = renderInMotion(<LcsStringsView state={stringsPanel('', '')} />);
    expect(container.querySelectorAll('[data-empty="true"]')).toHaveLength(2);
  });

  it('is registered as a panel view', () => {
    expect(panelView('lcs-strings')).toBe(LcsStringsView);
    expect(panelView('lcs-table')).toBe(LcsTableView);
  });
});

describe('lcs-table panel (DPTableView that fits its panel, VS-55)', () => {
  const t = tablePanel(
    [
      tableRow(
        2,
        () => 0,
        () => 'done',
      ),
      tableRow(
        2,
        (j) => (j === 0 ? 0 : null),
        () => 'default',
        'a',
      ),
    ],
    'xy',
    {
      tags: [{ name: 'j', col: 1, primary: true }],
    },
  );

  it('validates as a DP table under its own kind', () => {
    expect(validatePanel(t)).toEqual({ ok: true, kind: 'lcs-table' });
    expect([...panelElementIds(t)]).toContain('1,2');
    expect(validatePanel({ ...t, rows: [t.rows[0]!, { cells: [] }] })).toMatchObject({ ok: false });
  });

  it('renders the shared table and zooms only on desktop when too wide', () => {
    const { container } = renderInMotion(<LcsTableView state={t} panelId="dp" />);
    expect(container.querySelector('[data-mode="table"]')).not.toBeNull();
    expect(container.querySelectorAll('.viz-dp-cell')).toHaveLength(6);
    expect(fitZoom(580, 507, false)).toBeCloseTo(0.874, 3);
    expect(fitZoom(400, 507, false)).toBe(1);
    expect(fitZoom(334, 300, true)).toBeCloseTo(0.898, 3);
    expect(fitZoom(580, 300, true)).toBe(0.7);
    expect(fitZoom(580, 0, false)).toBe(1);
  });
});

describe('lcs frame description (NFR-2)', () => {
  it('describes both strings, their pointers and every pairing line', () => {
    const strings = stringsPanel('ab', 'ba', {
      topPointers: [{ name: 'i - 1', index: 0 }],
      links: [
        { from: 0, to: 1, state: 'found' },
        { from: 1, to: 0, state: 'rejected', label: 'order must be kept' },
      ],
    });
    expect(describeFrame('Pairs.', { strings })).toBe(
      'Pairs. text1 = "ab", text2 = "ba", i - 1 = 0, text1[0] a ↔ text2[1] a matched, text1[1] b ↔ text2[0] b not allowed (order must be kept).',
    );
  });

  it('describes the lcs-table as a DP table', () => {
    const table = tablePanel(
      [
        tableRow(
          1,
          () => 0,
          () => 'done',
          '""',
        ),
        tableRow(
          1,
          (j) => (j === 0 ? 0 : null),
          () => 'default',
          'a',
        ),
      ],
      'a',
    );
    expect(describeFrame('Fill.', { table })).toBe('Fill. table: "" [0, 0]; a [0, _].');
  });
});
