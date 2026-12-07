/**
 * VS-55: below 640px a panel may scroll inside itself; keep the focused element in view.
 *
 * NFR-1 (60 fps at maximum input): the content width comes from the view's geometry, the box width from its
 * ResizeObserver and the scroll offset from scroll events, so a step never forces a synchronous layout. The DOM is
 * read only when the box width is unknown (no ResizeObserver), and written only when the focus leaves the view.
 */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/**
 * Runs `bind(el)` for the element behind `ref`, and again whenever that element changes (it appears after an empty
 * state, or a view swaps its root element), running the previous binding's cleanup first. A ref object never
 * changes identity, so an effect keyed on `[ref]` would stay bound to the first element (or to none).
 */
export function useElementEffect<T extends HTMLElement>(
  ref: RefObject<T | null>,
  bind: (el: T) => (() => void) | void,
): void {
  const bound = useRef<{ el: T | null; cleanup?: () => void }>({ el: null });
  // No dependency list: one pointer comparison per render, a rebind only when the element changed.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === bound.current.el) return;
    bound.current.cleanup?.();
    bound.current = { el, cleanup: el ? (bind(el) ?? undefined) : undefined };
  });
  useLayoutEffect(
    () => () => {
      bound.current.cleanup?.();
      bound.current = { el: null };
    },
    [],
  );
}

export function useKeepInView(
  ref: RefObject<HTMLElement | null>,
  focusX: number,
  size: number,
  /** Box width from a ResizeObserver; 0 when unknown. */
  available: number,
  contentWidth: number,
): void {
  const left = useRef(0);
  useElementEffect(ref, (box) => {
    // A new box starts unscrolled (reading scrollLeft here would force a layout).
    left.current = 0;
    const onScroll = () => {
      left.current = box.scrollLeft;
    };
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => box.removeEventListener('scroll', onScroll);
  });

  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || focusX < 0) return;
    const width = available > 0 ? available : box.clientWidth;
    const content = available > 0 ? contentWidth : box.scrollWidth;
    if (content <= width) return;
    const sl = available > 0 ? left.current : box.scrollLeft;
    if (focusX >= sl && focusX + size <= sl + width) return;
    const target = Math.min(Math.max(0, focusX - (width - size) / 2), content - width);
    box.scrollLeft = target;
    left.current = target;
  }, [ref, focusX, size, available, contentWidth]);
}

/** The element's client width, kept current by a ResizeObserver; 0 when unknown (jsdom, no ResizeObserver). */
export function useBoxWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useElementEffect(ref, (el) => {
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentBoxSize?.[0]?.inlineSize ?? el.clientWidth;
      setWidth(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  });
  return width;
}

/**
 * The element's client width, measured when the element appears and on every resize (ResizeObserver); 0 before the
 * element exists. Used by views whose geometry depends on the box (ArrayView, StringView, GridView).
 */
export function useMeasuredWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useElementEffect(ref, (el) => {
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  });
  return width;
}
