import { fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../engine/schemas/string';
import type { StringViewState } from '../engine/schemas/string';
import type { VisualState } from '../engine/types';
import { useKeepInView } from './keepInView';
import { slotX, stringGeometry } from './stringGeometry';
import { StringView } from './StringView';

function Box(p: { focusX: number; available: number; content: number; onBox: (el: HTMLDivElement) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useKeepInView(ref, p.focusX, 40, p.available, p.content);
  return (
    <div
      ref={(el) => {
        ref.current = el;
        if (el) p.onBox(el);
      }}
    />
  );
}

function spyLayout(el: HTMLDivElement) {
  const reads = vi.fn();
  for (const prop of ['scrollWidth', 'clientWidth', 'scrollLeft'] as const) {
    Object.defineProperty(el, prop, {
      configurable: true,
      get: () => {
        reads(prop);
        return 0;
      },
      set: () => {},
    });
  }
  return reads;
}

describe('useKeepInView (VS-55, NFR-1)', () => {
  it('never reads layout when the content fits its box', () => {
    let reads = vi.fn();
    const { rerender } = render(
      <Box focusX={0} available={300} content={280} onBox={(el) => (reads = spyLayout(el))} />,
    );
    rerender(<Box focusX={240} available={300} content={280} onBox={() => {}} />);
    expect(reads).not.toHaveBeenCalled();
  });

  it('scrolls the focus into view without reading layout when the sizes are known', () => {
    let el!: HTMLDivElement;
    let written = -1;
    const onBox = (b: HTMLDivElement) => {
      if (el) return;
      el = b;
      Object.defineProperty(b, 'scrollLeft', {
        configurable: true,
        get: () => {
          throw new Error('read scrollLeft');
        },
        set: (v: number) => {
          written = v;
        },
      });
    };
    const { rerender } = render(<Box focusX={0} available={200} content={600} onBox={onBox} />);
    expect(written).toBe(-1);
    rerender(<Box focusX={500} available={200} content={600} onBox={onBox} />);
    // Centred, clamped to the end: 600 − 200.
    expect(written).toBe(400);
  });
});

/** A box whose scrollLeft is a plain value (a user scroll is `scrollTo` + a scroll event); records writes. */
function fakeScroll(box: HTMLElement) {
  const st = { left: 0, writes: [] as number[] };
  Object.defineProperty(box, 'scrollLeft', {
    configurable: true,
    get: () => st.left,
    set: (v: number) => {
      st.left = v;
      st.writes.push(v);
    },
  });
  return {
    st,
    userScroll(v: number) {
      st.left = v;
      fireEvent.scroll(box);
    },
  };
}

describe('useKeepInView follows the element, not the ref object', () => {
  function Swap(p: { which: 'a' | 'b'; focusX: number }) {
    const ref = useRef<HTMLDivElement>(null);
    useKeepInView(ref, p.focusX, 40, 200, 1000);
    return p.which === 'a' ? <div key="a" ref={ref} data-box="a" /> : <section key="b" ref={ref} data-box="b" />;
  }

  it('tracks the scroll position of a box that replaced the first one', () => {
    const { container, rerender } = render(<Swap which="a" focusX={0} />);
    rerender(<Swap which="b" focusX={0} />);
    const b = fakeScroll(container.querySelector<HTMLElement>('[data-box="b"]')!);
    b.userScroll(600);
    // 620–660 is inside 600–800: no write when the hook saw the user scroll on the new box.
    rerender(<Swap which="b" focusX={620} />);
    expect(b.st.writes).toEqual([]);
    rerender(<Swap which="b" focusX={100} />);
    expect(b.st.writes).toEqual([20]);
  });
});

describe('StringView: empty, then a long string (VS-55 keep in view)', () => {
  const str = (s: string, i: number): StringViewState => ({
    kind: 'string',
    cells: [...s].map((value, k) => ({ value, id: String(k), state: 'default' as VisualState })),
    pointers: s.length ? [{ name: 'i', index: i, primary: true }] : [],
    ranges: [],
    arcs: [],
  });
  const original = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')!;
  afterEach(() => Object.defineProperty(Element.prototype, 'clientWidth', original));

  it('scrolls the new box and keeps the focused character in view after the user scrolled', () => {
    // A 200px panel: 40 characters at the smallest fitted cell are wider, so the box scrolls.
    Object.defineProperty(Element.prototype, 'clientWidth', {
      configurable: true,
      get(this: Element) {
        return this.classList.contains('viz-scroll') ? 200 : 0;
      },
    });
    const text = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN';
    const { container, rerender } = render(<StringView state={str('', 0)} />);
    expect(container.querySelector('[data-empty="true"]')).not.toBeNull();
    rerender(<StringView state={str(text, 0)} />);
    const box = container.querySelector<HTMLElement>('.viz-scroll')!;
    const g = stringGeometry(str(text, 0), [0], {
      compact: false,
      available: 200,
      noPointerRow: false,
      arcRoom: 0,
      showIndex: true,
      rangeLane: false,
    });
    expect(g.width).toBeGreaterThan(200);
    const s = fakeScroll(box);
    // The user scrolls to the middle; a focus inside the visible part does not move the box.
    const mid = slotX(g, 20);
    s.userScroll(mid - 40);
    rerender(<StringView state={str(text, 20)} />);
    expect(s.st.writes).toEqual([]);
    // A focus left of the visible part scrolls back so it is in view.
    rerender(<StringView state={str(text, 1)} />);
    expect(s.st.writes).toHaveLength(1);
    const left = s.st.writes[0]!;
    expect(slotX(g, 1)).toBeGreaterThanOrEqual(left);
    expect(slotX(g, 1) + g.C).toBeLessThanOrEqual(left + 200);
  });
});
