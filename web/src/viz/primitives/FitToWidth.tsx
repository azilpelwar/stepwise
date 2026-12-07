/**
 * VS-55 / EC-6: from 640px a panel that would be wider than its column (a 12 × 12 pair grid, a long queue) shrinks
 * with CSS `zoom` instead of scrolling, down to `floor`. Below 640px nothing is zoomed by default: the panel keeps
 * its own sideways scroll, which VS-55 allows there for the array, string, grid, pair-grid and DP views. A panel
 * VS-55 does not list passes `compactFloor` and is zoomed to fit below 640px as well.
 *
 * The wrapper is always the same three elements, so switching across 640px never remounts the panel. The natural
 * width is the inner box's on-screen width divided by the zoom applied at that moment, so a measurement taken
 * while zoomed gives the same number as one taken unzoomed (the zoom is stable once applied). The first size is
 * measured in a layout effect after every commit, before paint, so a panel whose content just grew (a queue that
 * gained an item) is zoomed in the same frame and never sticks out for a frame; a ResizeObserver catches size changes
 * that come from outside (the viewport, the column, a late web font). The effect only reads two widths and sets state
 * when one moved by half a pixel or more, so it settles after at most one extra render.
 */
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { fitZoom } from './fitZoom';
import { useCompact } from './motion';

type Size = { available: number; natural: number };

export function FitToWidth({
  children,
  floor = 0.6,
  compactFloor,
  align = 'start',
  className,
}: {
  children: ReactNode;
  floor?: number;
  /** Below 640px: zoom to fit down to this value instead of leaving the panel to scroll. */
  compactFloor?: number;
  /** Where a panel narrower than its column sits. */
  align?: 'start' | 'center';
  className?: string;
}) {
  const compact = useCompact();
  const fit = !compact || compactFloor !== undefined;
  const min = compact ? (compactFloor ?? floor) : floor;
  const outer = useRef<HTMLDivElement>(null);
  const zoomBox = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ available: 0, natural: 0 });
  const measure = useCallback(() => {
    const o = outer.current;
    const z = zoomBox.current;
    const i = inner.current;
    if (!fit || !o || !z || !i) return;
    const applied = parseFloat(z.style.zoom) || 1;
    const next = { available: o.clientWidth, natural: i.getBoundingClientRect().width / applied };
    setSize((s) =>
      Math.abs(s.available - next.available) < 0.5 && Math.abs(s.natural - next.natural) < 0.5 ? s : next,
    );
  }, [fit]);
  // Every commit: new content (children) is measured before the browser paints it (no one-frame overflow).
  useLayoutEffect(() => measure());
  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i || typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [measure]);
  const zoom = fit ? fitZoom(size.natural, size.available, min) : 1;
  return (
    <div
      className={className ? `viz-fit ${className}` : 'viz-fit'}
      ref={outer}
      data-zoom={zoom}
      data-mode={fit ? 'fit' : 'scroll'}
      data-align={align}
    >
      <div ref={zoomBox} style={zoom === 1 ? undefined : { zoom }}>
        <div className="viz-fit-natural" ref={inner}>
          {children}
        </div>
      </div>
    </div>
  );
}
