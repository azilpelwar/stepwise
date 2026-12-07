import { describe, expect, it } from 'vitest';
import type { ArrayViewState } from '../engine/schemas/array';
import { ArrayView } from './ArrayView';
import { runBreaks } from './arrayGeometry';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const state = (values: Array<number | string>, over: Partial<ArrayViewState> = {}): ArrayViewState => ({
  kind: 'array',
  cells: values.map((value) => ({ value, state: 'default' })),
  pointers: [],
  ranges: [],
  arcs: [],
  ...over,
});

describe('ArrayView `runs` step shape (P05 explainer)', () => {
  it('finds where each ascending run starts', () => {
    expect(runBreaks([21, 22, 23, 1, 3, 5])).toEqual([3]);
    expect(runBreaks([1, 2, 3])).toEqual([]);
    expect(runBreaks([8])).toEqual([]);
    expect(runBreaks([])).toEqual([]);
  });

  it('draws one line per run and marks the rotation point with a dashed cut and a text label', () => {
    const { container } = renderInMotion(<ArrayView state={state([21, 22, 23, 1, 3, 5])} runs />);
    const svg = container.querySelector('[data-testid="array-runs"]');
    expect(svg).toHaveAttribute('data-breaks', '3');
    expect(svg?.querySelectorAll('polyline')).toHaveLength(2);
    expect(svg?.querySelectorAll('circle')).toHaveLength(6);
    expect(svg?.querySelectorAll('.viz-runs-cut')).toHaveLength(1);
    expect(container.querySelector('.viz-runs-l')).toHaveTextContent('rotation');
    // The cut sits in the gap before cell 3: 3 × 62px − 5px.
    expect(svg?.querySelector('.viz-runs-cut')?.getAttribute('x1')).toBe('181');
  });

  it('an unrotated list is one run with no rotation mark; a single value is a dot', () => {
    const one = renderInMotion(<ArrayView state={state([1, 4, 9])} runs />);
    expect(one.container.querySelectorAll('polyline')).toHaveLength(1);
    expect(one.container.querySelector('.viz-runs-l')).toBeNull();
    one.unmount();
    const dot = renderInMotion(<ArrayView state={state([8])} runs />);
    expect(dot.container.querySelectorAll('.viz-runs circle')).toHaveLength(1);
    expect(dot.container.querySelectorAll('.viz-runs polyline')).toHaveLength(0);
  });

  it('is off by default, for non-numeric cells, while arcs use the space, and for empty arrays', () => {
    expect(renderInMotion(<ArrayView state={state([3, 1, 2])} />).container.querySelector('.viz-runs')).toBeNull();
    expect(
      renderInMotion(<ArrayView state={state(['b', 'a'])} runs />).container.querySelector('.viz-runs'),
    ).toBeNull();
    const arcs = state([3, 1, 2], { arcs: [{ from: 0, to: 1, label: '3 → 1', state: 'rejected' }] });
    expect(renderInMotion(<ArrayView state={arcs} runs />).container.querySelector('.viz-runs')).toBeNull();
    const empty = renderInMotion(<ArrayView state={state([])} runs />).container;
    expect(empty.querySelector('[data-empty="true"]')).toHaveTextContent('empty');
  });

  it('has no serious axe violations', async () => {
    const { container } = renderInMotion(
      <div role="img" aria-label="nums = [21, 22, 23, 1, 3, 5]">
        <ArrayView state={state([21, 22, 23, 1, 3, 5])} runs />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
