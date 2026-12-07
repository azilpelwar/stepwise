import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { getString, parseSet, subscribe, toggleInSet, type SetKey } from '@/lib/storage';

/**
 * A set of slugs kept in storage (D-021), re-rendering on every change in this tab or another one.
 * Works without localStorage: storage.ts then keeps the set in memory for the visit (FR-51).
 */
export function useStoredSet(key: SetKey) {
  const raw = useSyncExternalStore(
    useCallback(
      (onChange: () => void) =>
        subscribe((changed) => {
          if (changed === key) onChange();
        }),
      [key],
    ),
    () => getString(key),
    () => null,
  );
  const items = useMemo(() => new Set(parseSet(raw)), [raw]);
  const toggle = useCallback((slug: string) => toggleInSet(key, slug), [key]);
  return { items, toggle };
}

/** One stored string (e.g. `stepwise.lastOpened`), live. */
export function useStoredString(key: Parameters<typeof getString>[0]) {
  return useSyncExternalStore(
    useCallback(
      (onChange: () => void) =>
        subscribe((changed) => {
          if (changed === key) onChange();
        }),
      [key],
    ),
    () => getString(key),
    () => null,
  );
}
