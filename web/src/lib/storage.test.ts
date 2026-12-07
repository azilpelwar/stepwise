import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetStorageForTests,
  addToSet,
  getSet,
  getString,
  hasInSet,
  parseSet,
  removeFromSet,
  removeKey,
  setString,
  STORAGE_KEYS,
  subscribe,
  toggleInSet,
} from './storage';

describe('storage keys (D-021)', () => {
  it('uses exactly the documented key names', () => {
    expect(STORAGE_KEYS).toEqual({
      speed: 'stepwise.speed',
      lang: 'stepwise.lang',
      viewed: 'stepwise.viewed',
      revealed: 'stepwise.revealed',
      bookmarks: 'stepwise.bookmarks',
      lastOpened: 'stepwise.lastOpened',
      explainerPlayed: 'stepwise.explainerPlayed',
      theme: 'theme',
    });
  });
});

describe('storage with a working localStorage', () => {
  beforeEach(() => {
    localStorage.clear();
    __resetStorageForTests();
  });

  it('stores sets as JSON arrays of slugs', () => {
    addToSet(STORAGE_KEYS.bookmarks, 'two-sum');
    addToSet(STORAGE_KEYS.bookmarks, 'two-sum');
    addToSet(STORAGE_KEYS.bookmarks, 'valid-parentheses');
    expect(localStorage.getItem('stepwise.bookmarks')).toBe('["two-sum","valid-parentheses"]');
    expect(getSet(STORAGE_KEYS.bookmarks)).toEqual(['two-sum', 'valid-parentheses']);
    removeFromSet(STORAGE_KEYS.bookmarks, 'two-sum');
    expect(getSet(STORAGE_KEYS.bookmarks)).toEqual(['valid-parentheses']);
  });

  it('toggles membership and reports the new state', () => {
    expect(toggleInSet(STORAGE_KEYS.viewed, 'two-sum')).toBe(true);
    expect(hasInSet(STORAGE_KEYS.viewed, 'two-sum')).toBe(true);
    expect(toggleInSet(STORAGE_KEYS.viewed, 'two-sum')).toBe(false);
    expect(hasInSet(STORAGE_KEYS.viewed, 'two-sum')).toBe(false);
  });

  it('reads values written by an earlier page view', () => {
    localStorage.setItem('stepwise.viewed', '["two-sum"]');
    localStorage.setItem('theme', 'dark');
    expect(getSet(STORAGE_KEYS.viewed)).toEqual(['two-sum']);
    expect(getString(STORAGE_KEYS.theme)).toBe('dark');
  });

  it('keeps theme as a raw string (the pre-paint script reads it directly)', () => {
    setString(STORAGE_KEYS.theme, 'light');
    expect(localStorage.getItem('theme')).toBe('light');
    removeKey(STORAGE_KEYS.theme);
    expect(localStorage.getItem('theme')).toBeNull();
    expect(getString(STORAGE_KEYS.theme)).toBeNull();
  });

  it('notifies subscribers on writes and stops after unsubscribe', () => {
    const seen: string[] = [];
    const off = subscribe((k) => seen.push(k));
    addToSet(STORAGE_KEYS.bookmarks, 'two-sum');
    off();
    addToSet(STORAGE_KEYS.bookmarks, 'other');
    expect(seen).toEqual(['stepwise.bookmarks']);
  });

  it('picks up changes made in another tab', () => {
    addToSet(STORAGE_KEYS.viewed, 'a');
    const seen: string[] = [];
    const off = subscribe((k) => seen.push(k));
    localStorage.setItem('stepwise.viewed', '["a","b"]');
    window.dispatchEvent(new StorageEvent('storage', { key: 'stepwise.viewed' }));
    off();
    expect(seen).toEqual(['stepwise.viewed']);
    expect(getSet(STORAGE_KEYS.viewed)).toEqual(['a', 'b']);
  });
});

describe('parseSet', () => {
  it.each([
    [null, []],
    ['', []],
    ['not json', []],
    ['{"a":1}', []],
    ['"two-sum"', []],
    ['["a",1,null,"b","a"]', ['a', 'b']],
  ])('parses %j as %j', (raw, expected) => {
    expect(parseSet(raw)).toEqual(expected);
  });
});

describe('storage when localStorage throws (FR-51, EC-12)', () => {
  beforeEach(() => {
    __resetStorageForTests();
    const boom = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(boom);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(boom);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(boom);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    __resetStorageForTests();
  });

  it('never throws, reads empty, and keeps writes in memory for the visit', () => {
    expect(getString(STORAGE_KEYS.lastOpened)).toBeNull();
    expect(getSet(STORAGE_KEYS.bookmarks)).toEqual([]);
    expect(() => toggleInSet(STORAGE_KEYS.bookmarks, 'two-sum')).not.toThrow();
    expect(hasInSet(STORAGE_KEYS.bookmarks, 'two-sum')).toBe(true);
    expect(() => setString(STORAGE_KEYS.theme, 'dark')).not.toThrow();
    expect(getString(STORAGE_KEYS.theme)).toBe('dark');
    expect(() => removeKey(STORAGE_KEYS.theme)).not.toThrow();
    expect(getString(STORAGE_KEYS.theme)).toBeNull();
  });

  it('survives the localStorage property itself throwing', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(getSet(STORAGE_KEYS.viewed)).toEqual([]);
    expect(() => addToSet(STORAGE_KEYS.viewed, 'two-sum')).not.toThrow();
    expect(getSet(STORAGE_KEYS.viewed)).toEqual(['two-sum']);
  });

  it('keeps working when only writes fail (quota exceeded)', () => {
    vi.restoreAllMocks();
    localStorage.clear();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    addToSet(STORAGE_KEYS.bookmarks, 'two-sum');
    expect(getSet(STORAGE_KEYS.bookmarks)).toEqual(['two-sum']);
  });
});
