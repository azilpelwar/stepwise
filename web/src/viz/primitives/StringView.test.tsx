import { describe, expect, it } from 'vitest';
import '../engine/schemas/string';
import { validatePanel, panelElementIds } from '../engine/schemas/registry';
import type { StringViewState } from '../engine/schemas/string';
import { VISUAL_STATES, type VisualState } from '../engine/types';
import { panelView } from './panelViews';
import { StringView } from './StringView';
import { arcDepths, fitCell, MIN_FIT_CELL, sequenceArcRoom } from './stringGeometry';
import { mockAnimate, renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const str = (s: string, over: Partial<StringViewState> = {}): StringViewState => ({
  kind: 'string',
  cells: [...s].map((value, k) => ({ value, id: String(k), state: 'default' as VisualState })),
  pointers: [],
  ranges: [],
  arcs: [],
  ...over,
});

const cells = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-cell')];
const slots = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.viz-str-slot')];

describe('string schema (VS-26, EN-11)', () => {
  it('accepts cells with ids, exit, pointers, ranges and arcs (incl. a self-loop)', () => {
    const s = str('([)]', {
      pointers: [{ name: 'i', index: 4 }],
      ranges: [{ from: 0, to: 1, state: 'range' }],
      arcs: [
        { from: 0, to: 2, label: 'pairs cross', state: 'rejected' },
        { from: 3, to: 3, label: '', state: 'rejected' },
      ],
    });
    s.cells[1]!.exit = true;
    expect(validatePanel(s)).toEqual({ ok: true, kind: 'string' });
    expect([...panelElementIds(s)]).toEqual(['0', '1', '2', '3']);
  });

  it('rejects out-of-bounds pointers, spans, duplicate ids and empty characters', () => {
    const bad = (over: Partial<StringViewState>) => validatePanel(str('()', over));
    expect(bad({ pointers: [{ name: 'i', index: 3 }] })).toMatchObject({ ok: false });
    expect(bad({ arcs: [{ from: 0, to: 2, label: '', state: 'found' }] })).toMatchObject({ ok: false });
    expect(bad({ ranges: [{ from: 1, to: 0, state: 'range' }] })).toMatchObject({ ok: false });
    expect(
      validatePanel({
        ...str('()'),
        cells: [
          { value: '(', id: 'a', state: 'default' },
          { value: ')', id: 'a', state: 'default' },
        ],
      }),
    ).toMatchObject({ ok: false });
    expect(validatePanel({ ...str(''), cells: [{ value: '', state: 'default' }] })).toMatchObject({ ok: false });
  });

  it('element ids default to the index without an id', () => {
    expect([
      ...panelElementIds({
        ...str(''),
        cells: [
          { value: 'a', state: 'default' },
          { value: 'b', state: 'default' },
        ],
      }),
    ]).toEqual(['0', '1']);
  });
});

describe('StringView cells', () => {
  it('is registered for the "string" panel kind', () => {
    expect(panelView('string')).toBe(StringView);
  });

  it('renders each character with its index, addressable by panel and id, 52px cells / 10px gaps', () => {
    const { container } = renderInMotion(<StringView state={str('([]{})')} panelId="s" />);
    const cs = cells(container);
    expect(cs.map((c) => c.textContent?.slice(0, 1))).toEqual([...'([]{})']);
    expect(cs[2]).toHaveAttribute('data-viz-panel', 's');
    expect(cs[2]).toHaveAttribute('data-viz-el', '2');
    expect(cs[2]?.querySelector('.viz-ix')).toHaveTextContent('2');
    expect(cs[0]?.style.width).toBe('52px');
    expect(slots(container)[2]?.style.transform).toBe('translateX(124px)');
    expect(container.querySelector<HTMLElement>('.viz-str')?.style.width).toBe(`${6 * 62 - 10}px`);
  });

  it.each(VISUAL_STATES)('renders the %s state with its non-colour cue', (state: VisualState) => {
    const { container } = renderInMotion(<StringView state={str('(', { cells: [{ value: '(', state }] })} />);
    const cell = cells(container)[0]!;
    expect(cell).toHaveAttribute('data-state', state);
    expect(Boolean(cell.querySelector('[data-cue="check"]'))).toBe(state === 'found');
    expect(Boolean(cell.querySelector('[data-cue="best"]'))).toBe(state === 'ghost');
    expect(Boolean(cell.querySelector('s'))).toBe(state === 'rejected');
  });

  it('an empty string renders its outline with "empty" (VS-53)', () => {
    const { container } = renderInMotion(<StringView state={str('')} />);
    expect(container.querySelector('[data-empty]')).toHaveTextContent('empty');
    expect(cells(container)).toHaveLength(0);
  });
});

describe('collapse out (VS-26 exit, move)', () => {
  it('exiting cells take no slot: they fall into the gap and the cells after them close it', () => {
    const s = str('([]{})');
    s.cells[1]!.exit = true;
    s.cells[2]!.exit = true;
    const { container } = renderInMotion(<StringView state={s} panelId="s" />);
    const sl = slots(container);
    expect(sl[1]).toHaveAttribute('data-exit', 'true');
    expect(sl[1]?.style.transform).toBe('translateX(62px) translateY(8px) scale(0.5)');
    expect(sl[2]?.style.transform).toBe('translateX(62px) translateY(8px) scale(0.5)');
    expect(sl[3]?.style.transform).toBe('translateX(62px)');
    // Index labels count only the characters that stay; the box is 4 cells wide.
    expect(cells(container)[3]?.querySelector('.viz-ix')).toHaveTextContent('1');
    expect(cells(container)[1]?.querySelector('.viz-ix')).toBeNull();
    expect(container.querySelector<HTMLElement>('.viz-str')?.style.width).toBe(`${4 * 62 - 10}px`);
  });

  it('keeps each cell element across frames (keyed by id), so the remaining cells slide instead of re-mounting', () => {
    const before = str('([]{})');
    const { container, rerenderIn } = renderInMotion(<StringView state={before} panelId="s" />, 'forward-one');
    const fourth = cells(container)[3];
    const after: StringViewState = { ...before, cells: before.cells.filter((c) => c.id !== '1' && c.id !== '2') };
    rerenderIn(<StringView state={after} panelId="s" />);
    expect(cells(container)[1]).toBe(fourth);
    expect(slots(container)[1]?.style.transform).toBe('translateX(62px)');
  });
});

describe('pointers, ranges and arcs', () => {
  it('pointer tags show the variable name and stack on one index (VS-3); −1 and length show bound slots (EN-11)', () => {
    const s = str('()', {
      pointers: [
        { name: 'i', index: 0, primary: true },
        { name: 'j', index: 0 },
        { name: 'k', index: 2 },
      ],
    });
    const { container } = renderInMotion(<StringView state={s} />);
    const ptrs = [...container.querySelectorAll<HTMLElement>('.viz-ptr')];
    expect(ptrs.map((p) => p.textContent)).toEqual(['i', 'j', 'k']);
    expect(ptrs[0]).toHaveAttribute('data-primary', 'true');
    expect(ptrs.map((p) => p.dataset.level)).toEqual(['0', '1', '0']);
    expect(container.querySelector('.viz-slot[data-bound="after"]')).toHaveTextContent('past end');
  });

  it('draws range bands with labels', () => {
    const s = str('abc', { ranges: [{ from: 0, to: 1, state: 'range', label: 'window' }] });
    const { container } = renderInMotion(<StringView state={s} />);
    expect(container.querySelector('.viz-range')).toHaveTextContent('window');
  });

  it('nested arcs are drawn higher than the arcs inside them; crossing arcs share a height', () => {
    expect(
      arcDepths([
        { from: 1, to: 2 },
        { from: 3, to: 4 },
        { from: 0, to: 5 },
      ]),
    ).toEqual([1, 1, 2]);
    expect(
      arcDepths([
        { from: 0, to: 2 },
        { from: 1, to: 3 },
      ]),
    ).toEqual([1, 1]);
    expect(
      arcDepths([
        { from: 0, to: 7 },
        { from: 1, to: 6 },
        { from: 2, to: 5 },
        { from: 4, to: 4 },
      ]),
    ).toEqual([4, 3, 2, 1]);
    const s = str('([])', {
      arcs: [
        { from: 1, to: 2, label: '', state: 'found' },
        { from: 0, to: 3, label: 'pairs cross', state: 'rejected' },
      ],
    });
    const { container } = renderInMotion(<StringView state={s} />);
    const paths = [...container.querySelectorAll('path')];
    expect(paths.map((p) => p.getAttribute('data-state'))).toEqual(['found', 'rejected']);
    const apex = (d: string | null) => Number(d?.split(' ')[3]?.split(',')[0]);
    expect(apex(paths[1]!.getAttribute('d'))).toBeLessThan(apex(paths[0]!.getAttribute('d')));
    expect(container.querySelectorAll('.viz-arcl')).toHaveLength(1);
  });

  it('arcRoom reserves space for the deepest possible nesting, so cells do not move as arcs appear', () => {
    const plain = renderInMotion(<StringView state={str('([]{})')} arcRoom noPointerRow />);
    const top = slots(plain.container)[0]?.style.top;
    plain.unmount();
    const withArcs = renderInMotion(
      <StringView
        state={str('([]{})', { arcs: [{ from: 0, to: 5, label: '', state: 'found' }] })}
        arcRoom
        noPointerRow
      />,
    );
    expect(slots(withArcs.container)[0]?.style.top).toBe(top);
  });

  it('sequenceArcRoom is 0 for a sequence without arcs (no empty gutter) and the deepest nesting otherwise', () => {
    const none = [str('([]{})'), str('([]{})', { ranges: [{ from: 0, to: 1, state: 'range' }] })];
    expect(sequenceArcRoom(none)).toBe(0);
    expect(sequenceArcRoom([undefined, { kind: 'array' } as never])).toBe(0);
    const nested = str('([]{})', {
      arcs: [
        { from: 0, to: 5, label: '', state: 'found' },
        { from: 1, to: 2, label: '', state: 'found' },
      ],
    });
    expect(sequenceArcRoom([...none, nested])).toBe(2);

    // Room 0: the cells sit right under the (absent) pointer row, well above where `arcRoom` (len / 2) puts them.
    const tight = renderInMotion(<StringView state={str('([]{})')} arcRoom={0} noPointerRow />);
    const tightTop = parseFloat(slots(tight.container)[0]!.style.top);
    tight.unmount();
    const roomy = renderInMotion(<StringView state={str('([]{})')} arcRoom noPointerRow />);
    expect(tightTop).toBeLessThan(parseFloat(slots(roomy.container)[0]!.style.top) - 40);
    roomy.unmount();
    // Room from the sequence: cells stay put when the nested arcs appear.
    const before = renderInMotion(<StringView state={str('([]{})')} arcRoom={2} noPointerRow />);
    const top = slots(before.container)[0]?.style.top;
    before.unmount();
    const after = renderInMotion(<StringView state={nested} arcRoom={2} noPointerRow />);
    expect(slots(after.container)[0]?.style.top).toBe(top);
  });
});

describe('motion and fit', () => {
  it('staggers characters in only on an animated step with `enter`', () => {
    const a = renderInMotion(<StringView state={str('()')} enter />, 'forward-one');
    expect(cells(a.container)[1]).toHaveClass('viz-m-enter');
    a.unmount();
    const b = renderInMotion(<StringView state={str('()')} enter />, 'none');
    expect(cells(b.container)[1]).not.toHaveClass('viz-m-enter');
  });

  it('a growing string never starts outside the union of its old and new box (no FLIP on the string box)', () => {
    const mock = mockAnimate();
    // Layout stub: the box is centred in a 600px panel, so its drawn box is [(600 - w) / 2, (600 + w) / 2].
    const left = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft')!;
    const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!;
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get(this: HTMLElement) {
        return parseFloat(this.style.width) || 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
      configurable: true,
      get(this: HTMLElement) {
        return (600 - (parseFloat(this.style.width) || 0)) / 2;
      },
    });
    try {
      const r = renderInMotion(<StringView state={str('ab')} />, 'forward-one');
      const box = r.container.querySelector<HTMLElement>('.viz-str')!;
      const oldW = parseFloat(box.style.width);
      r.rerenderIn(<StringView state={str('abcdef')} />, 'forward-one');
      const newW = parseFloat(box.style.width);
      expect(newW).toBeGreaterThan(oldW);
      // Start box = the new box (no transform plays on it), which lies inside the union of old and new.
      expect(mock.animations.filter((a) => a.target === box)).toHaveLength(0);
      const start = { l: (600 - newW) / 2, r: (600 + newW) / 2 };
      const union = { l: Math.min((600 - oldW) / 2, start.l), r: Math.max((600 + oldW) / 2, start.r) };
      expect(start.l).toBeGreaterThanOrEqual(union.l);
      expect(start.r).toBeLessThanOrEqual(union.r);
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'offsetLeft', left);
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', width);
      mock.restore();
    }
  });

  it('shrinks cells to fit the panel on desktop (VS-55), never below the minimum; compact keeps 38px', () => {
    expect(fitCell(6, false, 1000)).toEqual({ C: 52, G: 10 });
    expect(fitCell(16, false, 507).C).toBeLessThan(52);
    expect(16 * (fitCell(16, false, 507).C + 6) - 6).toBeLessThanOrEqual(507);
    expect(fitCell(40, false, 300).C).toBe(MIN_FIT_CELL);
    expect(fitCell(16, true, 300)).toEqual({ C: 38, G: 6 });
    expect(fitCell(16, false, 0)).toEqual({ C: 52, G: 10 });
  });

  it('has no serious axe violations', async () => {
    const s = str('([)]', {
      pointers: [{ name: 'i', index: 1, primary: true }],
      arcs: [{ from: 0, to: 2, label: 'pairs cross', state: 'rejected' }],
    });
    const { container } = renderInMotion(
      <div role="img" aria-label="s = ([)]">
        <StringView state={s} />
      </div>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
