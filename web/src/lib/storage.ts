/**
 * The single localStorage wrapper (D-021). Every read and write of browser storage in the app goes through here.
 *
 * - Never throws: a blocked, missing or full localStorage (private mode, disabled cookies, quota) is swallowed,
 *   and the app keeps working for the visit from an in-memory copy, just without persistence (FR-51, EC-12).
 * - Sets of slugs are stored as JSON arrays of strings. Anything unreadable reads as an empty set.
 * - `theme` stays a raw string ('light' | 'dark'): the pre-paint script in index.html reads it directly.
 */

export const STORAGE_KEYS = {
  speed: 'stepwise.speed',
  lang: 'stepwise.lang',
  viewed: 'stepwise.viewed',
  revealed: 'stepwise.revealed',
  bookmarks: 'stepwise.bookmarks',
  lastOpened: 'stepwise.lastOpened',
  explainerPlayed: 'stepwise.explainerPlayed',
  theme: 'theme',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

/** Keys that hold a JSON array of slugs. */
export type SetKey =
  | typeof STORAGE_KEYS.viewed
  | typeof STORAGE_KEYS.revealed
  | typeof STORAGE_KEYS.bookmarks
  | typeof STORAGE_KEYS.explainerPlayed;

/** Values written during this page view. Authoritative over localStorage, so a failed write still "sticks". */
const memory = new Map<string, string | null>();
const listeners = new Set<(key: StorageKey) => void>();

function backend(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function notify(key: StorageKey): void {
  for (const listener of [...listeners]) {
    try {
      listener(key);
    } catch {
      // a listener's bug must not break storage
    }
  }
}

export function getString(key: StorageKey): string | null {
  if (memory.has(key)) return memory.get(key) ?? null;
  try {
    return backend()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function setString(key: StorageKey, value: string): void {
  memory.set(key, value);
  try {
    backend()?.setItem(key, value);
  } catch {
    // no persistence; the in-memory value lasts for this page view
  }
  notify(key);
}

export function removeKey(key: StorageKey): void {
  memory.set(key, null);
  try {
    backend()?.removeItem(key);
  } catch {
    // ignore
  }
  notify(key);
}

/** Parse a stored set. Not JSON, not an array, or non-string entries → those entries are dropped. */
export function parseSet(raw: string | null): string[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return [...new Set(parsed.filter((v): v is string => typeof v === 'string'))];
}

export function getSet(key: SetKey): string[] {
  return parseSet(getString(key));
}

export function hasInSet(key: SetKey, slug: string): boolean {
  return getSet(key).includes(slug);
}

export function addToSet(key: SetKey, slug: string): void {
  const current = getSet(key);
  if (current.includes(slug)) return;
  setString(key, JSON.stringify([...current, slug]));
}

export function removeFromSet(key: SetKey, slug: string): void {
  const current = getSet(key);
  if (!current.includes(slug)) return;
  setString(key, JSON.stringify(current.filter((s) => s !== slug)));
}

/** Toggle membership; returns whether the slug is in the set afterwards. */
export function toggleInSet(key: SetKey, slug: string): boolean {
  if (hasInSet(key, slug)) {
    removeFromSet(key, slug);
    return false;
  }
  addToSet(key, slug);
  return true;
}

/** Called after any write in this tab, and when another tab changes a key. Returns an unsubscribe function. */
export function subscribe(listener: (key: StorageKey) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const KNOWN_KEYS = new Set<string>(Object.values(STORAGE_KEYS));

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === null) {
      memory.clear();
      for (const k of KNOWN_KEYS) notify(k as StorageKey);
      return;
    }
    if (!KNOWN_KEYS.has(e.key)) return;
    memory.delete(e.key);
    notify(e.key as StorageKey);
  });
}

/** Tests only: forget values cached in memory. */
export function __resetStorageForTests(): void {
  memory.clear();
}
