/** Overlay geometry: element boxes relative to the stage, link keys and the prototype's link curve. */
import type { Effect, ElementRef } from '../../engine/types';

export type LinkEffect = Extract<Effect, { kind: 'link' }>;

export type Box = { x: number; y: number; w: number; h: number; cx: number; cy: number };

export function rel(el: Element, base: Element): Box {
  const r = el.getBoundingClientRect();
  const b = base.getBoundingClientRect();
  const x = r.left - b.left;
  const y = r.top - b.top;
  return { x, y, w: r.width, h: r.height, cx: x + r.width / 2, cy: y + r.height / 2 };
}

export const LINK_COLOUR: Record<LinkEffect['state'], string> = {
  found: 'var(--ds-success)',
  compare: 'var(--ds-accent)',
  rejected: 'var(--ds-danger)',
};

export const SVG_NS = 'http://www.w3.org/2000/svg';

function refKey(r: ElementRef): string {
  return `${r.panel}\u0000${r.id}`;
}

export function linkKey(l: LinkEffect): string {
  return `${refKey(l.from)}>${refKey(l.to)}:${l.state}`;
}

/**
 * Curve between two elements, as the prototype's map row → partner cell: it leaves the source's edge facing the
 * target at 1/6 of its width and ends 4px past the target's anchor (scenario name, else index label).
 */
export function linkGeometry(from: Box, to: Box, anchor: Box): { d: string; end: { x: number; y: number } } {
  const up = from.cy > to.cy;
  const x1 = from.x + from.w / 6;
  const y1 = up ? from.y : from.y + from.h;
  const x2 = anchor.cx;
  const y2 = up ? anchor.y + anchor.h + 4 : to.y - 4;
  const my = (y1 + y2) / 2;
  return { d: `M${x1} ${y1} C${x1} ${my},${x2} ${my},${x2} ${y2}`, end: { x: x2, y: y2 } };
}

