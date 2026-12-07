import { afterEach, describe, expect, it, vi } from 'vitest';
import '../engine/schemas/string';
import type { StringViewState } from '../engine/schemas/string';
import type { VisualState } from '../engine/types';
import { pointerLevels as arrayPointerLevels } from './arrayGeometry';
import { cellGeometry } from './motion';
import { stackPointerTags, tagWidth } from './pointerTags';
import { StringView } from './StringView';
import { renderInMotion } from './testUtils';

const str = (s: string, pointers: StringViewState['pointers']): StringViewState => ({
  kind: 'string',
  cells: [...s].map((value, k) => ({ value, id: String(k), state: 'default' as VisualState })),
  pointers,
  ranges: [],
  arcs: [],
});

/** Centres of evenly spaced cells, as the views compute them. */
const centres =
  ({ C, G }: { C: number; G: number }) =>
  (i: number) =>
    i * (C + G) + C / 2;

describe('pointer-tag stacking (VS-3, shared by ArrayView / StringView / LinkedListView)', () => {
  it('stacks tags on one index, as before, when no centres are given', () => {
    expect(
      stackPointerTags([
        { name: 'lo', index: 2 },
        { name: 'mid', index: 2 },
        { name: 'hi', index: 3 },
      ]),
    ).toEqual([0, 1, 0]);
  });

  it('at 375px (38px cells) left / right on neighbouring cells would touch, so right moves to the next row', () => {
    const compact = centres(cellGeometry(true));
    const lr = [
      { name: 'left', index: 2 },
      { name: 'right', index: 3 },
    ];
    expect(compact(3) - compact(2)).toBeLessThan((tagWidth('left') + tagWidth('right')) / 2);
    expect(stackPointerTags(lr, compact)).toEqual([0, 1]);
    expect(arrayPointerLevels(lr, compact)).toEqual([0, 1]);
    // Two cells apart they fit on one row; the first tag always keeps row 0.
    expect(
      stackPointerTags(
        [
          { name: 'left', index: 1 },
          { name: 'right', index: 3 },
        ],
        compact,
      ),
    ).toEqual([0, 0]);
    // A third tag takes the lowest free row.
    expect(stackPointerTags([...lr, { name: 'i', index: 5 }], compact)).toEqual([0, 1, 0]);
  });

  it('desktop cells (52px) leave room for left / right side by side', () => {
    expect(
      stackPointerTags(
        [
          { name: 'left', index: 2 },
          { name: 'right', index: 3 },
        ],
        centres(cellGeometry(false)),
      ),
    ).toEqual([0, 0]);
  });
});

describe('StringView pointer tags at 375px', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renders adjacent left / right tags on different rows, 22px apart', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: true,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const { container } = renderInMotion(
      <StringView
        state={str('abcde', [
          { name: 'left', index: 1, primary: true },
          { name: 'right', index: 2 },
        ])}
      />,
    );
    const tags = [...container.querySelectorAll<HTMLElement>('.viz-ptr')];
    expect(tags.map((t) => t.dataset.level)).toEqual(['0', '1']);
    expect(parseFloat(tags[0]!.style.top) - parseFloat(tags[1]!.style.top)).toBe(22);
  });

  it('keeps them on one row on desktop', () => {
    const { container } = renderInMotion(
      <StringView
        state={str('abcde', [
          { name: 'left', index: 1 },
          { name: 'right', index: 2 },
        ])}
      />,
    );
    expect([...container.querySelectorAll<HTMLElement>('.viz-ptr')].map((t) => t.dataset.level)).toEqual(['0', '0']);
  });
});
