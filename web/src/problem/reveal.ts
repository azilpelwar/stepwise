/**
 * Reveal transition helpers (VS-35): Web Animations only on transform and opacity (plus the problem card's
 * collapse), ≤ 500 ms in total, all pinned to the click time. Everything is a no-op where `Element.animate` is missing (jsdom, old browsers).
 */
import { EASING } from '@/viz/engine/timing';

export const REVEAL = {
  /** Locked card fade (and Stage 2 panels fading out on Hide). */
  fade: 150,
  /** Problem card collapse, then the layout switch. */
  collapse: 250,
  /** Viz card glide (FLIP) and panels sliding / fading in. */
  glide: 250,
  /** Insight / problem bar / complexity fade in from here (ms after the click, VS-35). */
  fadeInAt: 200,
} as const;

/** VS-35 budget: every reveal animation ends by this many ms after the click. */
export const REVEAL_TOTAL = REVEAL.collapse + REVEAL.glide;

/**
 * Pins an animation to the reveal's clock: it starts `at` ms after `t0` (a document-timeline time, e.g. the click
 * event's `timeStamp`) whatever the timer jitter, so the whole transition ends on schedule. A late start skips
 * the first few ms instead of running long.
 */
export function pin(a: Animation | null, t0: number, at: number): Animation | null {
  if (a) a.startTime = t0 + at;
  return a;
}

export function canAnimate(el: Element | null | undefined): el is Element {
  return !!el && typeof (el as { animate?: unknown }).animate === 'function';
}

export function animate(
  el: Element | null | undefined,
  frames: Keyframe[],
  options: KeyframeAnimationOptions,
): Animation | null {
  if (!canAnimate(el)) return null;
  return el.animate(frames, { easing: EASING, ...options });
}

export const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/** FLIP: the element is already at its new place; play it from `before` to there. */
export function glide(el: HTMLElement | null, before: DOMRect | null, ms: number): Animation | null {
  if (!el || !before) return null;
  const after = el.getBoundingClientRect();
  const dx = before.left - after.left;
  const dy = before.top - after.top;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return null;
  return animate(el, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: ms });
}
