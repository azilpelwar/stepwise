/**
 * `move` for elements laid out with left/top/width/height (VS-34: animate transform and opacity, never layout).
 *
 * FLIP: the element takes its new box at once; when the box changed on an animated step, a Web Animation plays a
 * transform from the old box (translate, plus scale for size changes) back to none, with the one easing and the
 * speed-scaled `move` duration. Children named by `counter` (labels, check marks) get the inverse scale so their
 * text is not stretched. Jumps, scrubbing and reduced motion render the new box instantly and cancel a running
 * move (VS-33, VS-36). The final layout is exactly the declared one.
 *
 * An interrupted move starts from where the element is drawn now (its bounding box relative to its parent, read
 * before the running animation is cancelled), not from its previous resting box. Measured boxes (percent targets)
 * are re-measured when the parent's width changes. Scaled elements need `transform-origin: 0 0` in their CSS
 * (.viz-range, .viz-tl-bar, .viz-tl-obar, .viz-sb). Running animations are cancelled on unmount.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { MotionName } from '../engine/timing';
import { EASING, durationFor, useVizMotion } from './motion';

export type FlipBox = { x: number; y: number; w: number; h: number };

export type FlipOptions = {
  /** Animate size changes with scale (default: position only). */
  scale?: boolean;
  /** Selector of children that keep their size while the element scales. */
  counter?: string;
  /** Motion whose duration is used (default `move`). */
  name?: MotionName;
};

/** Samples per scale animation, so the children's inverse scale tracks the element's closely. */
const STEPS = 8;

/** The element's own resting transform: the inline one, else the stylesheet's. Call only with no FLIP running. */
function restingTransform(el: HTMLElement): string {
  if (el.style.transform) return el.style.transform;
  if (typeof getComputedStyle !== 'function') return '';
  const t = getComputedStyle(el).transform;
  return !t || t === 'none' ? '' : t;
}

function measure(el: HTMLElement): FlipBox {
  return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
}

function parentWidth(el: HTMLElement): number {
  return el.parentElement?.clientWidth ?? 0;
}

/** The drawn box relative to the parent's drawn box (transforms included); null when layout is unknown (jsdom). */
function drawnBox(el: HTMLElement): FlipBox | null {
  if (typeof el.getBoundingClientRect !== 'function') return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 && r.height <= 0) return null;
  const p = el.parentElement?.getBoundingClientRect() ?? { left: 0, top: 0 };
  return { x: r.left - p.left, y: r.top - p.top, w: r.width, h: r.height };
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
const isRunning = (a: Animation) => a.playState !== 'finished' && a.playState !== 'idle';

/**
 * Plays a `move` on `ref` whenever its box changes. `target` is the declared box in px, or, for boxes given in
 * percentages, a string that changes with them (the box is then measured from layout).
 */
export function useFlip<T extends HTMLElement>(
  ref: RefObject<T | null>,
  target: FlipBox | string,
  options: FlipOptions = {},
): void {
  const motion = useVizMotion();
  const prev = useRef<{ key: string; box: FlipBox; inline: string; pw: number } | null>(null);
  const running = useRef<Animation[]>([]);
  const key = typeof target === 'string' ? target : `${target.x},${target.y},${target.w},${target.h}`;
  const measured = typeof target === 'string';
  useEffect(
    () => () => {
      for (const a of running.current) a.cancel();
      running.current = [];
    },
    [],
  );
  // No dependency list: compares with the previous render itself (only a changed box animates).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const pw = measured ? parentWidth(el) : 0;
    if (prev.current?.key === key) {
      // Same target, new container width: the measured px box is stale, so measure it again.
      if (measured && pw !== prev.current.pw) prev.current = { ...prev.current, box: measure(el), pw };
      return;
    }
    const box = measured ? measure(el) : target;
    const inline = el.style.transform;
    const before = prev.current;
    prev.current = { key, box, inline, pw };
    if (!before) return;
    // An interrupted move: "First" is where the element is drawn now, read before its animation is cancelled.
    const ms = durationFor(options.name ?? 'move', motion);
    const animate = motion.transitions && ms > 0 && typeof el.animate === 'function';
    const drawnFrom = animate && running.current.some(isRunning) ? drawnBox(el) : null;
    for (const a of running.current) a.cancel();
    running.current = [];
    if (!animate) return;
    // Only now, with no FLIP running, may the stylesheet's transform be read.
    const base = restingTransform(el);
    const beforeBase = before.inline || (inline ? '' : base);
    let from = before.box;
    if (measured && before.pw > 0 && pw > 0 && before.pw !== pw) {
      // Percent layout scales with the container: carry the old box over to the new width.
      const k = pw / before.pw;
      from = { x: from.x * k, y: from.y, w: from.w * k, h: from.h };
    }
    if (drawnFrom) {
      const rest = drawnBox(el);
      if (rest) {
        from = {
          x: box.x + drawnFrom.x - rest.x,
          y: box.y + drawnFrom.y - rest.y,
          w: rest.w > 0 ? (box.w * drawnFrom.w) / rest.w : box.w,
          h: rest.h > 0 ? (box.h * drawnFrom.h) / rest.h : box.h,
        };
      }
    }
    const dx = from.x - box.x;
    const dy = from.y - box.y;
    const scaled = options.scale === true;
    const sx = scaled && box.w > 0 && from.w > 0 ? from.w / box.w : 1;
    const sy = scaled && box.h > 0 && from.h > 0 ? from.h / box.h : 1;
    const timing: KeyframeAnimationOptions = { duration: ms, easing: EASING };
    if (sx === 1 && sy === 1) {
      if (near(dx, 0) && near(dy, 0) && beforeBase === base) return;
      running.current.push(
        el.animate(
          [{ transform: `translate(${dx}px, ${dy}px) ${beforeBase}`.trim() }, { transform: base || 'none' }],
          timing,
        ),
      );
      return;
    }
    const frames: Keyframe[] = [];
    const inverse: Keyframe[] = [];
    for (let i = 0; i <= STEPS; i++) {
      const q = i / STEPS;
      const kx = sx + (1 - sx) * q;
      const ky = sy + (1 - sy) * q;
      frames.push({
        offset: q,
        transform: [`translate(${dx * (1 - q)}px, ${dy * (1 - q)}px)`, base, `scale(${kx}, ${ky})`]
          .filter(Boolean)
          .join(' '),
      });
      inverse.push({ offset: q, transform: `scale(${1 / kx}, ${1 / ky})` });
    }
    running.current.push(el.animate(frames, timing));
    if (options.counter) {
      for (const child of el.querySelectorAll<HTMLElement>(options.counter)) {
        if (typeof child.animate !== 'function') continue;
        const childBase = restingTransform(child);
        running.current.push(
          child.animate(
            inverse.map((f) => ({ ...f, transform: `${childBase} ${String(f.transform)}`.trim() })),
            timing,
          ),
        );
      }
    }
  });
}
