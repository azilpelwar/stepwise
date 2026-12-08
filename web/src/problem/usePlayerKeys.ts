/**
 * Player keyboard shortcuts (FR-24..FR-28): Space play/pause (not in a text field, not on a button or link),
 * ←/→ one frame, Shift+←/→ previous/next key moment (chapter in Stage 1), Home/End. Keys typed into a field, a
 * select, the scrubber (native arrows) or a tab list (arrow navigation) are left alone. ←/→/Home/End inside a
 * focusable scroll region (the code block, the complexity table, anything marked `data-native-keys`) scroll it
 * natively instead of moving the player. Keys inside a dialog (the player help) never reach the player.
 */
import { useEffect, useEffectEvent } from 'react';
import type { PlayerAction } from '@/viz/engine/player';

const FIELD =
  'input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="tablist"], [role="slider"]';
const PRESSABLE = 'button, a, summary, [role="button"], [role="tab"]';
/** Horizontally scrollable regions where the arrows, Home and End keep their native meaning. */
const SCROLLER = '.sw-pre, [role="region"][tabindex], [data-native-keys]';
const SCROLL_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End']);

export function keyToAction(
  e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'>,
  target: Element | null,
): PlayerAction | null {
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  // An open dialog (the player help) owns the keyboard; the player behind it stays put.
  if (target?.closest('dialog')) return null;
  if (target?.closest(FIELD)) return null;
  if (SCROLL_KEYS.has(e.key) && target?.closest(SCROLLER)) return null;
  switch (e.key) {
    case ' ':
    case 'Spacebar':
      return target?.closest(PRESSABLE) ? null : { type: 'toggle' };
    case 'ArrowLeft':
      return e.shiftKey ? { type: 'prev-marker' } : { type: 'step-back' };
    case 'ArrowRight':
      return e.shiftKey ? { type: 'next-marker' } : { type: 'step-forward' };
    case 'Home':
      return { type: 'jump-start' };
    case 'End':
      return { type: 'jump-end' };
    default:
      return null;
  }
}

export function usePlayerKeys(dispatch: (a: PlayerAction) => void, enabled: boolean) {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!enabled || e.defaultPrevented) return;
    const action = keyToAction(e, e.target instanceof Element ? e.target : null);
    if (!action) return;
    e.preventDefault();
    dispatch(action);
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, []);
}
