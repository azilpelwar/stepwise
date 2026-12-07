import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FitToWidth } from './FitToWidth';

/**
 * Chrome-like layout: the column is 300px, the panel 600px wide unzoomed; on screen (getBoundingClientRect) the
 * panel is its natural width times the zoom applied to its wrapper.
 */
let NATURAL = 600;
const COLUMN = 300;
let observers: { cb: ResizeObserverCallback; ro: ResizeObserver }[] = [];

beforeEach(() => {
  NATURAL = 600;
  observers = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: ResizeObserverCallback) {
        observers.push({ cb, ro: this as unknown as ResizeObserver });
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
    return this.classList.contains('viz-fit') ? COLUMN : 0;
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (!this.classList.contains('viz-fit-natural')) return new DOMRect(0, 0, 0, 0);
    const zoom = parseFloat((this.parentElement as HTMLElement).style.zoom) || 1;
    return new DOMRect(0, 0, NATURAL * zoom, 40 * zoom);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const fire = () =>
  act(() => {
    for (const o of observers) o.cb([], o.ro);
  });

describe('FitToWidth (VS-55)', () => {
  it('zooms on the first layout, before any ResizeObserver callback', () => {
    const { container } = render(
      <FitToWidth floor={0.4}>
        <div>panel</div>
      </FitToWidth>,
    );
    expect(container.querySelector('.viz-fit')).toHaveAttribute('data-zoom', '0.5');
  });

  it('keeps the zoom once applied: later measurements of the zoomed panel give the same natural width', () => {
    const { container } = render(
      <FitToWidth floor={0.4}>
        <div>panel</div>
      </FitToWidth>,
    );
    const fit = container.querySelector('.viz-fit')!;
    for (let k = 0; k < 3; k++) {
      fire();
      expect(fit).toHaveAttribute('data-zoom', '0.5');
    }
    expect((fit.firstElementChild as HTMLElement).style.zoom).toBe('0.5');
  });

  it('re-measures content that grew in the same commit, without waiting for a ResizeObserver callback', () => {
    // A queue gaining an item: before this, the new width waited for the observer (a task later), and the panel
    // stuck out of the card for a frame (the max-input e2e flake on invert-binary-tree at 375px).
    const { container, rerender } = render(
      <FitToWidth floor={0.2}>
        <div>3 items</div>
      </FitToWidth>,
    );
    const fit = container.querySelector('.viz-fit')!;
    expect(fit).toHaveAttribute('data-zoom', '0.5');
    NATURAL = 1000;
    rerender(
      <FitToWidth floor={0.2}>
        <div>5 items</div>
      </FitToWidth>,
    );
    expect(fit).toHaveAttribute('data-zoom', '0.3');
  });

  it('stops at the floor', () => {
    const { container } = render(
      <FitToWidth floor={0.6}>
        <div>panel</div>
      </FitToWidth>,
    );
    fire();
    expect(container.querySelector('.viz-fit')).toHaveAttribute('data-zoom', '0.6');
  });

  it('below 640px leaves the panel to scroll, unless it has a compact floor (lists, recursion trees)', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q.includes('max-width'),
      media: q,
      addEventListener() {},
      removeEventListener() {},
    }));
    const scroll = render(
      <FitToWidth>
        <div>panel</div>
      </FitToWidth>,
    );
    const s = scroll.container.querySelector('.viz-fit')!;
    expect(s).toHaveAttribute('data-mode', 'scroll');
    expect(s).toHaveAttribute('data-zoom', '1');
    const fit = render(
      <FitToWidth compactFloor={0.55}>
        <div>panel</div>
      </FitToWidth>,
    );
    const f = fit.container.querySelector('.viz-fit')!;
    expect(f).toHaveAttribute('data-mode', 'fit');
    expect(f).toHaveAttribute('data-zoom', '0.55');
  });
});

describe('FitToWidth zoom-independent measurement', () => {
  it('measures the natural width unzoomed, so a zoom-dependent reading cannot make it flip (no update-depth error)', () => {
    // A browser whose zoomed reading disagrees with the unzoomed one: dividing the zoomed width by the zoom flips
    // between two sizes forever (CI: "Maximum update depth exceeded").
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (!this.classList.contains('viz-fit-natural')) return new DOMRect(0, 0, 0, 0);
      const zoom = parseFloat((this.parentElement as HTMLElement).style.zoom) || 1;
      const natural = zoom >= 0.5 ? 900 : 400;
      return new DOMRect(0, 0, natural * zoom, 40 * zoom);
    });
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container, rerender } = render(<FitToWidth floor={0.3}>wide</FitToWidth>);
    rerender(<FitToWidth floor={0.3}>wider</FitToWidth>);
    const zoom = Number(container.querySelector('.viz-fit')?.getAttribute('data-zoom'));
    // Measured unzoomed: 900px natural in a 300px column.
    expect(zoom).toBeCloseTo(300 / 900, 2);
    expect(errors.mock.calls.flat().join(' ')).not.toMatch(/Maximum update depth/);
  });
});
