/**
 * Effect overlay (SPEC §6.3, §7.1): plays a frame's `fly`, `link` and `fold` effects over the panels.
 *
 * - `fly`: a copy chip travels from the source element to the target element (400 ms × speed factor); a target
 *   marked `data-viz-appear` (new map row, miss row) appears as the chip lands.
 * - `link`: a curve from one element to another that ends in a dot; it draws after the `fly` lands
 *   (700 ms including a 400 ms delay, D-032). Links stay drawn while the frame shows them and are re-measured on
 *   resize (EC-5); a link already shown on the previous frame is not drawn again.
 * - `fold`: the region's elements compress from their unfolded look to the frame's folded state (300 ms).
 *
 * Only entering a frame forward by one (or autoplay) animates (VS-32); a new frame first cancels in-flight chips and
 * animations (VS-33); only transform and opacity animate (VS-34); reduced motion draws links instantly and plays no
 * chips (VS-36). Geometry follows the prototype's `fly()` and `renderOvl()`.
 */
import { useEffectEvent, useLayoutEffect, useRef } from 'react';
import { EASING, linkDelay } from '../../engine/timing';
import type { Effect } from '../../engine/types';
import { durationFor, useVizMotion } from '../motion';
import { ANCHOR_ATTR, APPEAR_ATTR, findElement, spanElements } from './elements';
import { LINK_COLOUR, SVG_NS, linkGeometry, linkKey, rel, type LinkEffect } from './geometry';
import '../viz.css';

export type EffectOverlayProps = {
  /** The current frame's effects. */
  effects?: readonly Effect[];
  /** Changes on every new frame (index, or example + index). */
  frameKey: string | number;
};

function canAnimate(el: Element): el is Element & { animate: Element['animate'] } {
  return typeof (el as { animate?: unknown }).animate === 'function';
}

export function EffectOverlay({ effects = [], frameKey }: EffectOverlayProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  const inflight = useRef<{ animations: Animation[]; chips: HTMLElement[] }>({ animations: [], chips: [] });
  const shownLinks = useRef<Set<string>>(new Set());
  const motion = useVizMotion();

  const cancelInflight = () => {
    for (const a of inflight.current.animations) a.cancel();
    for (const c of inflight.current.chips) c.remove();
    inflight.current = { animations: [], chips: [] };
  };

  const track = (a: Animation | undefined) => {
    if (a) inflight.current.animations.push(a);
    return a;
  };

  const drawLinks = (animateNew: boolean) => {
    const svg = svgRef.current;
    const root = svg?.parentElement;
    if (!svg || !root) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const links = effects.filter((e): e is LinkEffect => e.kind === 'link');
    const next = new Set<string>();
    for (const link of links) {
      const fromEl = findElement(root, link.from);
      const toEl = findElement(root, link.to);
      if (!fromEl || !toEl) continue;
      const anchors = toEl.querySelectorAll(`[${ANCHOR_ATTR}]`);
      const anchorEl = anchors.length > 0 ? anchors[anchors.length - 1]! : toEl;
      const { d, end } = linkGeometry(rel(fromEl, root), rel(toEl, root), rel(anchorEl, root));
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('pathLength', '1');
      path.setAttribute('stroke-dasharray', link.state === 'rejected' ? '0.04 0.03' : '1 1');
      path.setAttribute('data-link', link.state);
      path.style.stroke = LINK_COLOUR[link.state];
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('cx', String(end.x));
      dot.setAttribute('cy', String(end.y));
      dot.setAttribute('r', '3');
      dot.style.fill = LINK_COLOUR[link.state];
      svg.append(path, dot);
      const key = linkKey(link);
      next.add(key);
      if (animateNew && !shownLinks.current.has(key) && canAnimate(path) && canAnimate(dot)) {
        const total = durationFor('link', motion);
        const hold = total > 0 ? Math.min(1, linkDelay(motion.speed, motion.reducedMotion) / total) : 0;
        track(
          path.animate(
            [
              { strokeDashoffset: 1, offset: 0 },
              { strokeDashoffset: 1, offset: hold },
              { strokeDashoffset: 0, offset: 1 },
            ],
            { duration: total, easing: EASING },
          ),
        );
        track(
          dot.animate(
            [
              { opacity: 0, offset: 0 },
              { opacity: 0, offset: hold },
              { opacity: 1, offset: 1 },
            ],
            { duration: total, easing: EASING },
          ),
        );
      }
    }
    shownLinks.current = next;
  };

  const fly = (effect: Extract<Effect, { kind: 'fly' }>, root: HTMLElement) => {
    const layer = chipsRef.current;
    const fromEl = findElement(root, effect.from);
    const toEl = findElement(root, effect.to);
    if (!layer || !fromEl || !toEl) return;
    const a = rel(fromEl, root);
    const b = rel(toEl, root);
    const ms = durationFor('fly', motion);
    const chip = document.createElement('div');
    chip.className = 'viz-fly';
    chip.setAttribute('data-viz-fly', effect.label);
    chip.style.left = `${a.cx}px`;
    chip.style.top = `${a.cy}px`;
    const inner = document.createElement('span');
    inner.textContent = effect.label;
    chip.append(inner);
    layer.append(chip);
    inflight.current.chips.push(chip);
    if (!canAnimate(chip)) return;
    const anim = track(
      chip.animate(
        [
          { transform: 'translate(0, 0) scale(1)', opacity: 1 },
          { transform: `translate(${b.cx - a.cx}px, ${b.cy - a.cy}px) scale(0.9)`, opacity: 0.9 },
        ],
        { duration: ms, easing: EASING, fill: 'both' },
      ),
    );
    const done = () => {
      chip.remove();
      inflight.current.chips = inflight.current.chips.filter((c) => c !== chip);
    };
    anim?.finished.then(done, done);
    if (toEl.hasAttribute(APPEAR_ATTR) && canAnimate(toEl)) {
      track(
        toEl.animate([{ opacity: 0 }, { opacity: 0, offset: 0.85 }, { opacity: 1 }], {
          duration: ms * 1.15,
          easing: EASING,
          fill: 'backwards',
        }),
      );
    }
  };

  const fold = (effect: Extract<Effect, { kind: 'fold' }>, root: HTMLElement) => {
    const ms = durationFor('fold', motion);
    for (const el of spanElements(root, effect.panel, effect.from, effect.to)) {
      if (!canAnimate(el)) continue;
      // Implicit end keyframe: from the unfolded look to whatever the frame renders (folded, done).
      track(el.animate([{ transform: 'none', opacity: 1, offset: 0 }], { duration: ms, easing: EASING }));
    }
  };

  const onFrame = useEffectEvent(() => {
    cancelInflight();
    const root = svgRef.current?.parentElement;
    const play = motion.effects;
    drawLinks(play);
    if (!play || !root) return;
    for (const effect of effects) {
      if (effect.kind === 'fly') fly(effect, root);
      else if (effect.kind === 'fold') fold(effect, root);
    }
  });

  const onResize = useEffectEvent(() => drawLinks(false));

  useLayoutEffect(() => {
    onFrame();
  }, [frameKey]);

  useLayoutEffect(
    () => () => {
      for (const a of inflight.current.animations) a.cancel();
      for (const c of inflight.current.chips) c.remove();
    },
    [],
  );

  // EC-5: re-measure links when the stage or the window changes size.
  useLayoutEffect(() => {
    const root = svgRef.current?.parentElement;
    const handler = () => onResize();
    window.addEventListener('resize', handler);
    let ro: ResizeObserver | null = null;
    if (root && typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(handler);
      ro.observe(root);
    }
    return () => {
      window.removeEventListener('resize', handler);
      ro?.disconnect();
    };
  }, []);

  return (
    <>
      <svg ref={svgRef} className="viz-ovl" aria-hidden="true" data-testid="effect-links" />
      <div ref={chipsRef} className="viz-chips" aria-hidden="true" data-testid="effect-chips" />
    </>
  );
}
