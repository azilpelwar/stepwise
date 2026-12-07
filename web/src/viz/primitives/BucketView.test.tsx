import { describe, expect, it } from 'vitest';
import '../engine/schemas/bucket';
import { isExplainerKind, panelElementIds, validatePanel } from '../engine/schemas/registry';
import type { BucketViewState } from '../engine/schemas/bucket';
import { VISUAL_STATES, type VisualState } from '../engine/types';
import { BucketView } from './BucketView';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

/** Shelves 1…n; `on` maps shelf → values. */
const shelves = (
  n: number,
  on: Record<number, number[]> = {},
  over: Partial<BucketViewState> = {},
): BucketViewState => ({
  kind: 'bucket',
  bins: Array.from({ length: n }, (_, b) => ({
    id: String(b + 1),
    label: `×${b + 1}`,
    state: 'default' as VisualState,
    items: (on[b + 1] ?? []).map((v) => ({ id: String(v), value: v, state: 'default' as VisualState })),
  })),
  pointers: [],
  ...over,
});
const items = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-bk-item')];

describe('bucket schema (VS-23)', () => {
  it('accepts shelves; ids are the items and the bins; may appear in an explainer', () => {
    const s = shelves(3, { 3: [4], 1: [2, 3] });
    expect(validatePanel(s)).toEqual({ ok: true, kind: 'bucket' });
    expect([...panelElementIds(s)]).toEqual(['2', '3', '4', 'bin:1', 'bin:2', 'bin:3']);
    expect(isExplainerKind('bucket')).toBe(true);
  });

  it('rejects duplicate item ids and pointers out of bounds (EN-11)', () => {
    expect(validatePanel(shelves(2, { 1: [5], 2: [5] }))).toMatchObject({ ok: false });
    expect(validatePanel(shelves(2, {}, { pointers: [{ name: 'freq', index: 3 }] }))).toMatchObject({ ok: false });
    expect(validatePanel(shelves(2, {}, { pointers: [{ name: 'freq', index: 2 }] }))).toMatchObject({ ok: true });
  });
});

describe('BucketView', () => {
  it('draws shelves with the highest on top and items on their shelf', () => {
    const { container } = renderInMotion(<BucketView state={shelves(3, { 3: [4], 2: [1] })} panelId="buckets" />);
    const rows = [...container.querySelectorAll<HTMLElement>('.viz-bk-shelf')];
    expect(rows.map((r) => r.querySelector('.viz-bk-label')?.textContent)).toEqual(['×3', '×2', '×1']);
    expect(rows[0]).toHaveAttribute('data-viz-el', 'bin:3');
    expect(rows[0]?.querySelector('[data-viz-el="4"]')).toHaveTextContent('4');
  });

  it('marks the shelf being read with a pointer tag and a range band', () => {
    const s = shelves(3, { 3: [4] }, { pointers: [{ name: 'freq', index: 2, primary: true }] });
    s.bins[2]!.state = 'range';
    const { container } = renderInMotion(<BucketView state={s} />);
    const top = container.querySelector<HTMLElement>('.viz-bk-shelf')!;
    expect(top).toHaveAttribute('data-state', 'range');
    expect(top.querySelector('.viz-bk-ptr')).toHaveTextContent('freq');
    expect(top.querySelector('.viz-bk-ptr')).toHaveAttribute('data-primary', 'true');
  });

  it.each(VISUAL_STATES)('renders the %s item state with its non-colour cue', (state: VisualState) => {
    const s = shelves(1, { 1: [7] });
    s.bins[0]!.items[0]!.state = state;
    const { container } = renderInMotion(<BucketView state={s} />);
    const item = items(container)[0]!;
    expect(item).toHaveAttribute('data-state', state);
    expect(Boolean(item.querySelector('[data-cue="check"]'))).toBe(state === 'found');
    expect(Boolean(item.querySelector('s'))).toBe(state === 'rejected');
  });

  it('empty shelves keep their outline and say "empty" (VS-53); no bins at all is an empty outline', () => {
    const a = renderInMotion(<BucketView state={shelves(3)} />);
    expect(a.container.querySelectorAll('.viz-bk-shelf')).toHaveLength(3);
    expect(a.container.querySelector('[data-empty]')).toHaveTextContent('empty');
    a.unmount();
    const b = renderInMotion(<BucketView state={shelves(0)} />);
    expect(b.container.querySelector('[data-empty]')).toHaveTextContent('empty');
  });

  it('a placed item drops onto its shelf only on an animated step, and appears when its fly lands', () => {
    const s = shelves(2, { 2: [9] });
    s.bins[1]!.items[0]!.state = 'new';
    const a = renderInMotion(<BucketView state={s} />, 'forward-one');
    expect(items(a.container)[0]).toHaveClass('viz-bk-drop');
    expect(items(a.container)[0]).toHaveAttribute('data-viz-appear');
    a.unmount();
    const b = renderInMotion(<BucketView state={s} />, 'none');
    expect(items(b.container)[0]).not.toHaveClass('viz-bk-drop');
  });

  it('columns: one column per bin, items stacked, label below', () => {
    const s: BucketViewState = {
      kind: 'bucket',
      orient: 'columns',
      bins: [
        {
          id: '4',
          label: '×3',
          state: 'found',
          items: [0, 2, 5].map((i) => ({ id: String(i), value: 4, state: 'found' as VisualState, name: 'Pizza' })),
        },
        { id: '2', label: '×1', state: 'done', items: [{ id: '3', value: 2, state: 'done' }] },
      ],
      pointers: [],
    };
    const { container } = renderInMotion(<BucketView state={s} panelId="groups" />);
    const cols = [...container.querySelectorAll<HTMLElement>('.viz-bk-col')];
    expect(cols).toHaveLength(2);
    expect(cols[0]?.querySelectorAll('.viz-bk-item')).toHaveLength(3);
    expect(cols[0]?.querySelector('.viz-bk-label')).toHaveTextContent('×3');
    expect(cols[0]).toHaveAttribute('data-state', 'found');
    expect(cols[0]?.querySelector('small')).toHaveTextContent('Pizza');
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="buckets">
        <BucketView state={shelves(3, { 3: [4], 1: [2] }, { pointers: [{ name: 'freq', index: 2, primary: true }] })} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
