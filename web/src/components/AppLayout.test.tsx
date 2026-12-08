import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet } from '@/api/client';
import { __resetStorageForTests } from '@/lib/storage';
import { renderRoute } from '@/test/render';
import { PATTERNS, PROBLEMS } from '@/test/catalogueFixtures';
import { TWO_SUM } from '@/test/problemFixtures';

vi.mock('@/api/client', async (orig) => ({ ...(await orig<typeof import('@/api/client')>()), apiGet: vi.fn() }));

const FOOTER =
  'Not affiliated with LeetCode. Problem summaries, examples and scenarios are original. Solutions are MIT licensed.';

describe('App shell (FR-1, FR-2, FR-52)', () => {
  beforeEach(() => {
    document.documentElement.setAttribute('data-theme', 'light');
    localStorage.clear();
    __resetStorageForTests();
    vi.mocked(apiGet).mockImplementation((path: string) =>
      Promise.resolve((path === '/patterns' ? PATTERNS : path === '/problems/two-sum' ? TWO_SUM : PROBLEMS) as never),
    );
  });
  afterEach(() => vi.mocked(apiGet).mockReset());

  it('publishes the mobile nav height as the --app-nav-h CSS variable', () => {
    renderRoute('/');
    expect(document.documentElement.style.getPropertyValue('--app-nav-h')).toMatch(/^\d+px$/);
  });

  it('shows the brand, one h1, and Problems/About nav with Problems active', () => {
    renderRoute('/');
    expect(screen.getByRole('banner')).toHaveTextContent('Stepwise');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Problems' })).toHaveAttribute('href', '/');
    expect(within(nav).getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
    expect(within(nav).getByRole('link', { name: 'Problems' })).toHaveAttribute('aria-current', 'page');
    const mobile = screen.getByRole('navigation', { name: 'Main mobile' });
    expect(within(mobile).getByRole('link', { name: 'Problems' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /log ?out|sign ?out/i })).not.toBeInTheDocument();
  });

  it('links the brand to the home page from any screen', async () => {
    renderRoute('/about');
    const brand = within(screen.getByRole('banner')).getByRole('link', { name: 'Stepwise home' });
    expect(brand).toHaveAttribute('href', '/');
    await userEvent.click(brand);
    expect(await screen.findByRole('heading', { level: 1, name: 'Problems' })).toBeInTheDocument();
  });

  it.each(['/', '/p/two-sum', '/no-such-page'])('shows the exact footer on %s', (path) => {
    renderRoute(path);
    expect(screen.getByRole('contentinfo')).toHaveTextContent(FOOTER);
  });

  it('links the author\'s other apps in the footer (CR-5.5)', () => {
    renderRoute('/');
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent('More apps by Ankur Zilpelwar: zilpelwar.com');
    expect(within(footer).getByRole('link', { name: 'zilpelwar.com' })).toHaveAttribute('href', 'https://zilpelwar.com');
  });

  it('toggles the theme and remembers the choice', async () => {
    renderRoute('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    await userEvent.click(within(nav).getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(within(nav).getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument();
  });

  it('toggles the theme without error when localStorage throws', async () => {
    const boom = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(boom);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(boom);
    try {
      renderRoute('/');
      const nav = screen.getByRole('navigation', { name: 'Main' });
      await userEvent.click(within(nav).getByRole('button', { name: 'Switch to dark theme' }));
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('shows the not-found view for an unknown route', () => {
    renderRoute('/no-such-page');
    expect(screen.getByRole('heading', { name: 'Problem not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all problems' })).toHaveAttribute('href', '/');
  });

  it('routes /p/:slug to the Problem screen inside the shell, with Problems active', async () => {
    renderRoute('/p/two-sum');
    expect(screen.getByRole('status', { name: 'Loading problem' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: /Two Sum/ })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Problems' }).className).toContain('bg-ds-accent-soft');
  });
});
