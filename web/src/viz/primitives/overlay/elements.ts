/**
 * Element registry for effects (SPEC §6.2, §7.1): every addressable element carries `data-viz-panel` and
 * `data-viz-el` attributes, so an `ElementRef { panel, id }` resolves to its DOM node inside a stage.
 */
import type { ElementRef } from '../../engine/types';

export const PANEL_ATTR = 'data-viz-panel';
export const ELEMENT_ATTR = 'data-viz-el';
/** Set on an element that should appear only when a `fly` lands on it (a new map row, the miss row). */
export const APPEAR_ATTR = 'data-viz-appear';
/** Marks the child a `link` ends at (scenario name, else index label), as the prototype's `.cap || .ix`. */
export const ANCHOR_ATTR = 'data-viz-anchor';

export function elementProps(panel: string | undefined, id: string | number): Record<string, string> {
  return panel === undefined ? { [ELEMENT_ATTR]: String(id) } : { [PANEL_ATTR]: panel, [ELEMENT_ATTR]: String(id) };
}

/** Finds the element of `ref` inside `root` (no CSS escaping needed: attributes are compared as strings). */
export function findElement(root: ParentNode | null | undefined, ref: ElementRef): HTMLElement | null {
  if (!root) return null;
  for (const el of root.querySelectorAll<HTMLElement>(`[${ELEMENT_ATTR}]`)) {
    if (el.getAttribute(ELEMENT_ATTR) === ref.id && el.getAttribute(PANEL_ATTR) === ref.panel) return el;
  }
  return null;
}

/** Elements of one panel in DOM order, keyed by id. */
export function panelElements(root: ParentNode | null | undefined, panel: string): Map<string, HTMLElement> {
  const out = new Map<string, HTMLElement>();
  if (!root) return out;
  for (const el of root.querySelectorAll<HTMLElement>(`[${ELEMENT_ATTR}]`)) {
    if (el.getAttribute(PANEL_ATTR) === panel) out.set(el.getAttribute(ELEMENT_ATTR) ?? '', el);
  }
  return out;
}

/** Ids from `from` to `to` inclusive for index-addressed panels; for other ids, the DOM-order span between them. */
export function spanElements(
  root: ParentNode | null | undefined,
  panel: string,
  from: string,
  to: string,
): HTMLElement[] {
  const all = [...panelElements(root, panel).entries()];
  const a = all.findIndex(([id]) => id === from);
  const b = all.findIndex(([id]) => id === to);
  if (a < 0 || b < 0) return [];
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  return all.slice(lo, hi + 1).map(([, el]) => el);
}
