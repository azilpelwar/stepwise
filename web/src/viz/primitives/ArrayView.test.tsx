import { describe, expect, it } from 'vitest';
import { VISUAL_STATES, type VisualState } from '../engine/types';
import type { ArrayViewState } from '../engine/schemas/array';
import { ArrayView } from './ArrayView';
import { arcPath, boundLabel, pointerLevels } from './arrayGeometry';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';
import { RANGE_LANE } from './rangeLane';

const base = (over: Partial<ArrayViewState> = {}): ArrayViewState => ({
  kind: 'array',
  cells: [
    { value: 3, state: 'default', name: 'Pens' },
    { value: 8, state: 'default', name: 'Notebook' },
    { value: 11, state: 'default', name: 'Mug' },
    { value: 5, state: 'default', name: 'Socks' },
  ],
  pointers: [],
  ranges: [],
  arcs: [],
  ...over,
});

const cells = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.viz-cell')];

describe('ArrayView cells (VS-10, FR-13)', () => {
  it('renders value, index and scenario name per cell, addressable by panel and index', () => {
    const { container } = renderInMotion(<ArrayView state={base()} panelId="nums" />);
    const cs = cells(container);
    expect(cs).toHaveLength(4);
    expect(cs[1]).toHaveTextContent('8');
    expect(cs[1]?.querySelector('.viz-ix')).toHaveTextContent('1');
    expect(cs[1]?.querySelector('.viz-cap')).toHaveTextContent('Notebook');
    expect(cs[1]).toHaveAttribute('data-viz-panel', 'nums');
    expect(cs[1]).toHaveAttribute('data-viz-el', '1');
  });

  it('uses 52px cells with 10px gaps (prototype geometry)', () => {
    const { container } = renderInMotion(<ArrayView state={base()} />);
    const cs = cells(container);
    expect(cs[0]?.style.width).toBe('52px');
    expect(cs[2]?.style.left).toBe('124px');
    expect(cs[0]?.style.top).toBe('62px');
    const box = container.querySelector<HTMLElement>('.viz-arr');
    expect(box?.style.width).toBe(`${4 * 62 - 10}px`);
    expect(box?.style.height).toBe('162px');
  });

  it('without names the box is 140px high and the index label is the link anchor', () => {
    const plain = base({
      cells: [
        { value: 1, state: 'default' },
        { value: 2, state: 'default' },
      ],
    });
    const { container } = renderInMotion(<ArrayView state={plain} />);
    expect(container.querySelector<HTMLElement>('.viz-arr')?.style.height).toBe('140px');
    expect(container.querySelector('.viz-ix')).toHaveAttribute('data-viz-anchor');
  });
});

describe('noPointerRow (static legends)', () => {
  it('drops the empty pointer-tag row: cells sit 12px from the top and the box shrinks by the same amount', () => {
    const { container } = renderInMotion(<ArrayView state={base()} noPointerRow />);
    expect(cells(container)[0]?.style.top).toBe('12px');
    expect(container.querySelector<HTMLElement>('.viz-arr')?.style.height).toBe('112px');
  });

  it('is ignored when the state has pointers', () => {
    const { container } = renderInMotion(
      <ArrayView state={base({ pointers: [{ name: 'i', index: 0, primary: true }] })} noPointerRow />,
    );
    expect(cells(container)[0]?.style.top).toBe('62px');
  });
});

describe('element states with non-colour cues (§6.1, VS-1)', () => {
  it.each(VISUAL_STATES)('renders the %s state', (state: VisualState) => {
    const s = base({ cells: [{ value: 7, state }] });
    const { container } = renderInMotion(<ArrayView state={s} />);
    const cell = cells(container)[0]!;
    expect(cell).toHaveAttribute('data-state', state);
    const check = cell.querySelector('[data-cue="check"]');
    const best = cell.querySelector('[data-cue="best"]');
    const struck = cell.querySelector('s');
    expect(Boolean(check)).toBe(state === 'found');
    expect(Boolean(best)).toBe(state === 'ghost');
    expect(Boolean(struck)).toBe(state === 'rejected');
    if (state === 'found') expect(check).toHaveTextContent('✓');
    if (state === 'ghost') expect(best).toHaveTextContent('best');
    if (state === 'rejected') expect(struck).toHaveTextContent('7');
  });
});

describe('pointer tags (VS-3, EN-11)', () => {
  it('shows the variable name; the primary pointer is marked', () => {
    const s = base({
      pointers: [
        { name: 'i', index: 1, primary: true },
        { name: 'j', index: 3 },
      ],
    });
    const { container } = renderInMotion(<ArrayView state={s} />);
    const tags = [...container.querySelectorAll<HTMLElement>('.viz-ptr')];
    expect(tags.map((t) => t.textContent)).toEqual(['i', 'j']);
    expect(tags[0]).toHaveAttribute('data-primary', 'true');
    expect(tags[1]).not.toHaveAttribute('data-primary');
    expect(tags[0]?.style.transform).toBe('translateX(88px) translateX(-50%)');
  });

  it('stacks two pointers on one element', () => {
    const s = base({
      pointers: [
        { name: 'lo', index: 2, primary: true },
        { name: 'mid', index: 2 },
        { name: 'hi', index: 3 },
      ],
    });
    const { container } = renderInMotion(<ArrayView state={s} />);
    const tags = [...container.querySelectorAll<HTMLElement>('.viz-ptr')];
    expect(tags.map((t) => t.dataset.level)).toEqual(['0', '1', '0']);
    const top0 = parseFloat(tags[0]!.style.top);
    const top1 = parseFloat(tags[1]!.style.top);
    expect(top0 - top1).toBe(22);
    expect(pointerLevels(s.pointers)).toEqual([0, 1, 0]);
  });

  it('renders −1 as "before start" and length as "past end"', () => {
    const s = base({
      pointers: [
        { name: 'lo', index: -1 },
        { name: 'hi', index: 4 },
      ],
    });
    const { container } = renderInMotion(<ArrayView state={s} />);
    const slots = [...container.querySelectorAll<HTMLElement>('.viz-slot')];
    expect(slots.map((e) => e.textContent)).toEqual(['before start', 'past end']);
    // the "before start" slot shifts the cells right by one slot
    expect(cells(container)[0]?.style.left).toBe('62px');
    expect(boundLabel(-1, 4)).toBe('before start');
    expect(boundLabel(4, 4)).toBe('past end');
    expect(boundLabel(2, 4)).toBeNull();
  });
});

describe('range bands, arcs and folds', () => {
  it('draws range bands with bracket ends and labels; ghost defaults to "best"', () => {
    const s = base({
      ranges: [
        { from: 0, to: 1, state: 'range', label: 'sorted' },
        { from: 2, to: 3, state: 'ghost' },
      ],
    });
    const { container } = renderInMotion(<ArrayView state={s} />);
    const bands = [...container.querySelectorAll<HTMLElement>('.viz-range')];
    expect(bands.map((b) => b.dataset.state)).toEqual(['range', 'ghost']);
    expect(bands.map((b) => b.textContent)).toEqual(['sorted', 'best']);
    expect(bands[0]?.style.left).toBe('-4px');
    expect(bands[0]?.style.width).toBe(`${62 + 52 + 8}px`);
  });

  it('puts a range label in its own lane: below the pointer tags (caret included), above the band (P05 "sorted")', () => {
    const s = base({
      pointers: [
        { name: 'lo', index: 0 },
        { name: 'mid', index: 2, primary: true },
      ],
      ranges: [{ from: 0, to: 2, state: 'range', label: 'sorted' }],
    });
    const { container } = renderInMotion(<ArrayView state={s} />);
    const band = container.querySelector<HTMLElement>('.viz-range')!;
    const tag = container.querySelector<HTMLElement>('.viz-ptr')!;
    expect(band.querySelector('.viz-range-l')).toHaveAttribute('data-place', 'lane');
    const labelTop = parseFloat(band.style.top) - RANGE_LANE;
    // A tag is 20px tall plus a 5px caret.
    expect(labelTop).toBeGreaterThanOrEqual(parseFloat(tag.style.top) + 25);
  });

  it('reserves the range-label lane from the sequence (`rangeLabels`), so cells do not move when the band appears', () => {
    const top = (el: HTMLElement) => el.querySelector<HTMLElement>('.viz-cell')!.style.top;
    const a = renderInMotion(<ArrayView state={base({ pointers: [{ name: 'lo', index: 0 }] })} rangeLabels />);
    const before = top(a.container);
    a.unmount();
    const b = renderInMotion(
      <ArrayView
        state={base({
          pointers: [{ name: 'lo', index: 0 }],
          ranges: [{ from: 0, to: 1, state: 'range', label: 'sorted' }],
        })}
      />,
    );
    expect(top(b.container)).toBe(before);
    b.unmount();
    const c = renderInMotion(<ArrayView state={base({ pointers: [{ name: 'lo', index: 0 }] })} />);
    expect(parseFloat(top(c.container))).toBe(parseFloat(before) - RANGE_LANE);
  });

  it('draws labelled arcs, including a self-loop for "same position"', () => {
    const s = base({
      arcs: [
        { from: 1, to: 3, label: '8 + 5 = 13', state: 'found' },
        { from: 0, to: 0, label: '3 + 3: same position', state: 'rejected' },
      ],
    });
    const { container } = renderInMotion(<ArrayView state={s} />);
    const labels = [...container.querySelectorAll<HTMLElement>('.viz-arcl')];
    expect(labels.map((l) => [l.textContent, l.dataset.state])).toEqual([
      ['8 + 5 = 13', 'found'],
      ['3 + 3: same position', 'rejected'],
    ]);
    expect(labels[1]?.style.top).toBe('-6px');
    const paths = [...container.querySelectorAll('.viz-arcs path')];
    expect(paths).toHaveLength(2);
    expect(paths[0]?.getAttribute('d')).toBe('M88 60 C88 26,212 26,212 60');
    expect(paths[1]?.getAttribute('d')).toBe('M16 60 C-4 12,56 12,36 60');
    expect(paths[1]?.getAttribute('style')).toContain('stroke-dasharray: 0.04 0.03');
  });

  it('insets arcs by a quarter cell when tall (arcs over pointer tags)', () => {
    expect(arcPath({ C: 52, slot: 62, offset: 0, cellTop: 92 }, { from: 0, to: 1 }, true)).toBe(
      'M39 90 C39 66,75 66,75 90',
    );
  });

  it('folds a discarded region toward its edge and keeps the other cells', () => {
    const s = base({
      cells: base().cells.map((c, k) => ({ ...c, state: k < 2 ? 'done' : 'default' })),
      folds: [{ from: 0, to: 1 }],
    });
    const { container } = renderInMotion(<ArrayView state={s} />);
    const cs = cells(container);
    expect(cs[0]).toHaveAttribute('data-folded', 'start');
    expect(cs[1]).toHaveAttribute('data-folded', 'start');
    expect(cs[1]?.style.transform).toBe('translateX(-31px) scale(0.8)');
    expect(cs[2]).not.toHaveAttribute('data-folded');
  });

  it('an empty array renders its outline with "empty" (VS-53)', () => {
    const { container } = renderInMotion(<ArrayView state={base({ cells: [] })} />);
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
  });
});

describe('ArrayView motion', () => {
  it('staggers the entrance only when the step animates forward', () => {
    const moving = renderInMotion(<ArrayView state={base()} enter />, 'forward-one');
    const cs = cells(moving.container);
    expect(cs.every((c) => c.classList.contains('viz-m-enter'))).toBe(true);
    expect(cs[3]?.style.getPropertyValue('--viz-delay')).toBe('120ms');
    moving.unmount();
    const jump = renderInMotion(<ArrayView state={base()} enter />, 'none');
    expect(cells(jump.container).some((c) => c.classList.contains('viz-m-enter'))).toBe(false);
    jump.unmount();
    const reduced = renderInMotion(<ArrayView state={base()} enter />, 'forward-one', 1, true);
    expect(cells(reduced.container).some((c) => c.classList.contains('viz-m-enter'))).toBe(false);
  });

  it('a new arc draws (connect) on an animated step but not on a jump', () => {
    const s = base({ arcs: [{ from: 0, to: 1, label: '3 + 8 = 11 ≠ 13', state: 'compare' }] });
    const a = renderInMotion(<ArrayView state={s} />, 'forward-one');
    expect(a.container.querySelector('.viz-arcs path')).toHaveClass('viz-m-connect');
    a.unmount();
    const b = renderInMotion(<ArrayView state={s} />, 'none');
    expect(b.container.querySelector('.viz-arcs path')).not.toHaveClass('viz-m-connect');
  });

  it('has no serious axe violations', async () => {
    const s = base({
      pointers: [{ name: 'i', index: 1, primary: true }],
      arcs: [{ from: 1, to: 3, label: '8 + 5 = 13', state: 'found' }],
    });
    const { container } = renderInMotion(
      <div role="img" aria-label="nums = [3, 8, 11, 5], i = 1">
        <ArrayView state={s} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
