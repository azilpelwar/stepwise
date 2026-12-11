import { afterEach, describe, expect, it, vi } from 'vitest';
import { followSystemTheme } from './tokens';

/** A controllable prefers-color-scheme media query. */
function mockOs(dark: boolean) {
  const listeners = new Set<() => void>();
  const mq = {
    get matches() {
      return dark;
    },
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  };
  vi.stubGlobal('matchMedia', () => mq);
  return {
    set(next: boolean) {
      dark = next;
      listeners.forEach((cb) => cb());
    },
    listeners,
  };
}

describe('followSystemTheme (FR-52, D-056)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('applies the OS theme and updates live when the OS changes', () => {
    const os = mockOs(true);
    const seen: string[] = [];
    const onChange = (e: Event) => seen.push((e as CustomEvent<string>).detail);
    window.addEventListener('themechange', onChange);
    const stop = followSystemTheme();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    os.set(false);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(seen).toEqual(['dark', 'light']);
    stop();
    expect(os.listeners.size).toBe(0);
    window.removeEventListener('themechange', onChange);
  });

  it('ignores any old saved theme in localStorage', () => {
    mockOs(false);
    localStorage.setItem('theme', 'dark');
    followSystemTheme()();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    localStorage.clear();
  });
});
