import { describe, expect, it } from 'vitest';
import type { PairGridViewState } from '../engine/schemas/pairgrid';
import { PairGridView } from './PairGridView';
import { pairsCheckedLabel } from './format';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const grid = (over: Partial<PairGridViewState> = {}): PairGridViewState => ({
  kind: 'pairgrid',
  n: 4,
  cells: [
    { i: 0, j: 1, value: 11, state: 'done' },
    { i: 0, j: 2, value: 14, state: 'done' },
    { i: 0, j: 3, value: 8, state: 'active' },
  ],
  ...over,
});

describe('PairGridView (VS-25)', () => {
  it('draws the upper triangle with headers and "k of n pairs checked"', () => {
    const { container, getByText } = renderInMotion(<PairGridView state={grid()} panelId="pairs" />);
    const all = container.querySelectorAll('.viz-pc');
    expect(all).toHaveLength(6);
    expect(container.querySelector<HTMLElement>('.viz-pairs')?.style.gridTemplateColumns).toContain('repeat(4');
    expect(getByText('3 of 6 pairs checked')).toBeInTheDocument();
    expect([...container.querySelectorAll('.viz-ph')].map((h) => h.textContent)).toEqual([
      'i \\ j',
      '1',
      '2',
      '3',
      '0',
      '1',
      '2',
    ]);
  });

  it('fills checked pairs with their value and state, addressable as i,j', () => {
    const { container } = renderInMotion(<PairGridView state={grid()} panelId="pairs" />);
    const active = container.querySelector<HTMLElement>('[data-viz-el="0,3"]');
    expect(active).toHaveTextContent('8');
    expect(active).toHaveAttribute('data-state', 'active');
    expect(container.querySelectorAll('.viz-pc[data-state="empty"]')).toHaveLength(3);
  });

  it('found pairs carry the check cue, rejected values are struck, negatives can be muted', () => {
    const s = grid({
      muteNegative: true,
      cells: [
        { i: 0, j: 1, value: 13, state: 'found' },
        { i: 0, j: 2, value: 4, state: 'rejected' },
        { i: 1, j: 2, value: -3, state: 'done' },
      ],
    });
    const { container } = renderInMotion(<PairGridView state={s} />);
    expect(container.querySelector('[data-state="found"] [data-cue="check"]')).not.toBeNull();
    expect(container.querySelector('[data-state="rejected"] s')).toHaveTextContent('4');
    expect(container.querySelector('[data-negative="true"]')).toHaveTextContent('-3');
  });

  it('the newest cell fills in (scale from 60%) only on a forward step', () => {
    const a = renderInMotion(<PairGridView state={grid()} />, 'forward-one');
    expect(a.container.querySelector('[data-state="active"]')).toHaveClass('viz-m-fill');
    a.unmount();
    const b = renderInMotion(<PairGridView state={grid()} />, 'plain');
    expect(b.container.querySelector('[data-state="active"]')).not.toHaveClass('viz-m-fill');
  });

  it('fewer than two elements: "empty" outline and 0 of 0', () => {
    const { container } = renderInMotion(<PairGridView state={grid({ n: 1, cells: [] })} />);
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
    expect(pairsCheckedLabel({ n: 1, cells: [] })).toBe('0 of 0 pairs checked');
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="3 of 6 pairs checked">
        <PairGridView state={grid()} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
