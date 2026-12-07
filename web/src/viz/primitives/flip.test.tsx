/** useFlip (VS-34): position and size changes play as transform animations; layout is set at once. */
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFlip, type FlipBox } from './flip';
import { mockAnimate, renderInMotion, type FakeAnimation } from './testUtils';

function Box({ box, scale = false }: { box: FlipBox; scale?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useFlip(ref, box, { scale, counter: '.lab' });
  return (
    <div ref={ref} data-testid="box" style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
      <span className="lab">label</span>
    </div>
  );
}

/** A box laid out in percentages: the hook measures it (offsets stubbed from the inline style here). */
function PctBox({ at }: { at: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useFlip(ref, String(at));
  return <div ref={ref} data-testid="pct" style={{ left: `${at}%`, transform: 'translateX(-50%)' }} />;
}

let mock: ReturnType<typeof mockAnimate>;
beforeEach(() => {
  mock = mockAnimate();
});
afterEach(() => mock.restore());

const on = (el: Element) => mock.animations.filter((a: FakeAnimation) => a.target === el);

describe('useFlip', () => {
  it('moves a box from its old place by translate, with the move duration and --viz-ease', () => {
    const r = renderInMotion(<Box box={{ x: 10, y: 20, w: 50, h: 50 }} />, 'forward-one', 2);
    expect(mock.animations).toHaveLength(0);
    r.rerenderIn(<Box box={{ x: 70, y: 0, w: 50, h: 50 }} />);
    const el = r.getByTestId('box');
    expect(el.style.left).toBe('70px');
    const [a] = on(el);
    expect(a!.keyframes).toEqual([{ transform: 'translate(-60px, 20px)' }, { transform: 'none' }]);
    expect(a!.options).toEqual({ duration: 125, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  });

  it('stretches with scale from the left edge and keeps labels unscaled', () => {
    const r = renderInMotion(<Box box={{ x: 0, y: 0, w: 50, h: 40 }} scale />, 'plain');
    r.rerenderIn(<Box box={{ x: 0, y: 0, w: 100, h: 40 }} scale />);
    const [a] = on(r.getByTestId('box'));
    expect(a!.keyframes[0]).toMatchObject({ offset: 0, transform: 'translate(0px, 0px) scale(0.5, 1)' });
    // The origin lives in the stylesheet (.viz-range, .viz-tl-bar, .viz-tl-obar, .viz-sb), not in the keyframes.
    for (const f of a!.keyframes) expect(f).not.toHaveProperty('transformOrigin');
    expect(a!.keyframes.at(-1)).toMatchObject({ offset: 1, transform: 'translate(0px, 0px) scale(1, 1)' });
    const [lab] = on(r.container.querySelector('.lab')!);
    expect(lab!.keyframes[0]).toMatchObject({ offset: 0, transform: 'scale(2, 1)' });
    expect(lab!.keyframes.at(-1)).toMatchObject({ offset: 1, transform: 'scale(1, 1)' });
  });

  it('jumps and reduced motion place the box at once and cancel a running move (VS-33, VS-36)', () => {
    const r = renderInMotion(<Box box={{ x: 0, y: 0, w: 50, h: 50 }} />, 'forward-one');
    r.rerenderIn(<Box box={{ x: 60, y: 0, w: 50, h: 50 }} />);
    const [running] = mock.animations;
    r.rerenderIn(<Box box={{ x: 120, y: 0, w: 50, h: 50 }} />, 'none');
    expect(running!.cancel).toHaveBeenCalled();
    expect(mock.animations).toHaveLength(1);

    const reduced = renderInMotion(<Box box={{ x: 0, y: 0, w: 50, h: 50 }} />, 'forward-one', 1, true);
    reduced.rerenderIn(<Box box={{ x: 60, y: 0, w: 50, h: 50 }} />);
    expect(mock.animations).toHaveLength(1);
  });

  it('measures boxes given in percentages and keeps the element’s own transform', () => {
    const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft')!;
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
      configurable: true,
      get(this: HTMLElement) {
        return parseFloat(this.style.left) * 4 || 0;
      },
    });
    try {
      const r = renderInMotion(<PctBox at={10} />, 'forward-one');
      r.rerenderIn(<PctBox at={25} />);
      const [a] = on(r.getByTestId('pct'));
      expect(a!.keyframes).toEqual([
        { transform: 'translate(-60px, 0px) translateX(-50%)' },
        { transform: 'translateX(-50%)' },
      ]);
      r.rerenderIn(<PctBox at={25} />);
      expect(mock.animations).toHaveLength(1);
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'offsetLeft', desc);
    }
  });

  it('cancels the running move before reading the stylesheet transform (no mid-animation matrix in the base)', () => {
    const r = renderInMotion(<Box box={{ x: 0, y: 0, w: 50, h: 50 }} />, 'forward-one');
    r.rerenderIn(<Box box={{ x: 60, y: 0, w: 50, h: 50 }} />);
    const [running] = mock.animations;
    // While the FLIP runs, the computed transform is its current matrix; after cancel it is the resting `none`.
    const spy = vi.spyOn(window, 'getComputedStyle').mockImplementation(
      () =>
        ({
          transform: running!.cancel.mock.calls.length ? 'none' : 'matrix(1, 0, 0, 1, -30, 0)',
        }) as CSSStyleDeclaration,
    );
    try {
      r.rerenderIn(<Box box={{ x: 120, y: 0, w: 50, h: 50 }} />);
      const second = mock.animations[1]!;
      expect(running!.cancel).toHaveBeenCalled();
      expect(JSON.stringify(second.keyframes)).not.toContain('matrix');
      expect(second.keyframes.at(-1)).toEqual({ transform: 'none' });
    } finally {
      spy.mockRestore();
    }
  });

  it('an interrupted move starts from where the box is drawn now, not from its old resting box', () => {
    const r = renderInMotion(<Box box={{ x: 0, y: 0, w: 50, h: 50 }} />, 'forward-one');
    r.rerenderIn(<Box box={{ x: 60, y: 0, w: 50, h: 50 }} />);
    const el = r.getByTestId('box');
    const [running] = mock.animations;
    const rect = (left: number) => ({ left, top: 0, width: 50, height: 50 }) as DOMRect;
    // Mid-move the box is drawn at x 25; once cancelled it sits at its new resting x 120 (parent at 0).
    vi.spyOn(el, 'getBoundingClientRect').mockImplementation(() =>
      rect(running!.cancel.mock.calls.length ? Number.parseFloat(el.style.left) : 25),
    );
    vi.spyOn(el.parentElement!, 'getBoundingClientRect').mockReturnValue(rect(0));
    r.rerenderIn(<Box box={{ x: 120, y: 0, w: 50, h: 50 }} />);
    expect(mock.animations[1]!.keyframes[0]).toEqual({ transform: 'translate(-95px, 0px)' });
  });

  it('cancels a running move on unmount', () => {
    const r = renderInMotion(<Box box={{ x: 0, y: 0, w: 50, h: 50 }} />, 'forward-one');
    r.rerenderIn(<Box box={{ x: 60, y: 0, w: 50, h: 50 }} />);
    const [running] = mock.animations;
    expect(running!.cancel).not.toHaveBeenCalled();
    r.unmount();
    expect(running!.cancel).toHaveBeenCalled();
  });

  it('re-measures a percent box when the container width changes', () => {
    let width = 400;
    const left = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft')!;
    const cw = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')!;
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
      configurable: true,
      get(this: HTMLElement) {
        return ((parseFloat(this.style.left) || 0) * width) / 100;
      },
    });
    Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => width });
    try {
      // Same step, wider panel: the stored box moves from 40px to 80px, so the next move starts at 80px.
      const r = renderInMotion(<PctBox at={10} />, 'forward-one');
      width = 800;
      r.rerenderIn(<PctBox at={10} />);
      expect(mock.animations).toHaveLength(0);
      r.rerenderIn(<PctBox at={25} />);
      expect(mock.animations[0]!.keyframes[0]).toEqual({ transform: 'translate(-120px, 0px) translateX(-50%)' });
      // Width and step change together: the old box is carried over to the new width (25% of 800px = 200px becomes 100px; 50% of 400px is 200px).
      width = 400;
      r.rerenderIn(<PctBox at={50} />);
      expect(mock.animations[1]!.keyframes[0]).toEqual({ transform: 'translate(-100px, 0px) translateX(-50%)' });
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'offsetLeft', left);
      Object.defineProperty(Element.prototype, 'clientWidth', cw);
    }
  });
});
