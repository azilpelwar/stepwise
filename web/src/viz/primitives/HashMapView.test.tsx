import { describe, expect, it } from 'vitest';
import { MISS_ID, type HashMapViewState } from '../engine/schemas/hashmap';
import { HashMapView } from './HashMapView';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const map = (over: Partial<HashMapViewState> = {}): HashMapViewState => ({
  kind: 'hashmap',
  rows: [
    { key: 3, value: 0, state: 'default', name: 'Pens' },
    { key: 8, value: 1, state: 'found', name: 'Notebook' },
  ],
  columns: ['value', 'index'],
  ...over,
});

describe('HashMapView (VS-11)', () => {
  it('renders header and key → value rows with scenario names', () => {
    const { container } = renderInMotion(<HashMapView state={map()} panelId="seen" />);
    expect(container.querySelector('.viz-mh')).toHaveTextContent('valueindex');
    const rows = [...container.querySelectorAll<HTMLElement>('.viz-mr')];
    expect(rows.map((r) => r.textContent?.replace('✓', ''))).toEqual(['3→0Pens', '8→1Notebook']);
    expect(rows[1]).toHaveAttribute('data-viz-panel', 'seen');
    expect(rows[1]).toHaveAttribute('data-viz-el', '8');
  });

  it('hides names when showNames is false', () => {
    const { container } = renderInMotion(<HashMapView state={map()} showNames={false} />);
    expect(container.querySelector('small')).toBeNull();
  });

  it('found rows carry the check cue; rejected keys are struck through', () => {
    const s = map({
      rows: [
        { key: 8, value: 1, state: 'found' },
        { key: 4, value: 2, state: 'rejected' },
      ],
    });
    const { container } = renderInMotion(<HashMapView state={s} />);
    const rows = [...container.querySelectorAll<HTMLElement>('.viz-mr')];
    expect(rows[0]?.querySelector('[data-cue="check"]')).not.toBeNull();
    expect(rows[1]?.querySelector('s')).toHaveTextContent('4');
  });

  it('shows the dashed "x → not found" row for a miss, addressable as the miss target', () => {
    const { container } = renderInMotion(<HashMapView state={map({ miss: 10 })} panelId="seen" />);
    const miss = container.querySelector<HTMLElement>('.viz-miss');
    expect(miss).toHaveTextContent('10 → not found');
    expect(miss).toHaveAttribute('data-viz-el', MISS_ID);
    expect(miss).toHaveAttribute('data-viz-appear');
  });

  it('an empty map renders its outline with "empty" (VS-53), but not when a miss row shows', () => {
    const empty = renderInMotion(<HashMapView state={map({ rows: [] })} />);
    expect(empty.container.querySelector('[data-empty]')).toHaveTextContent('empty');
    empty.unmount();
    const missOnly = renderInMotion(<HashMapView state={map({ rows: [], miss: 10 })} />);
    expect(missOnly.container.querySelector('[data-empty]')).toBeNull();
  });

  it('renders a set (rows without values) as single-column rows', () => {
    const s: HashMapViewState = {
      kind: 'hashmap',
      rows: [
        { key: 'a', state: 'default' },
        { key: 'b', state: 'new' },
      ],
    };
    const { container } = renderInMotion(<HashMapView state={s} />);
    expect(container.querySelector('.viz-map')).toHaveAttribute('data-set', 'true');
    expect(container.querySelector('.viz-arrow')).toBeNull();
    expect(container.querySelectorAll('.viz-mr')).toHaveLength(2);
  });

  it('marks new rows to appear when their fly lands, and fades rows in only on an animated step', () => {
    const s = map({ rows: [{ key: 5, value: 3, state: 'new', name: 'Socks' }] });
    const a = renderInMotion(<HashMapView state={s} />, 'forward-one');
    const row = a.container.querySelector('.viz-mr');
    expect(row).toHaveAttribute('data-viz-appear');
    expect(row).toHaveClass('viz-m-enter');
    a.unmount();
    const b = renderInMotion(<HashMapView state={s} />, 'plain');
    expect(b.container.querySelector('.viz-mr')).not.toHaveClass('viz-m-enter');
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="seen = {3: 0}">
        <HashMapView state={map({ miss: 10 })} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
