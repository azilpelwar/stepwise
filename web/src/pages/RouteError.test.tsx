import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet } from '@/api/client';
import { __resetStorageForTests } from '@/lib/storage';
import { renderRoute } from '@/test/render';
import { TWO_SUM } from '@/test/problemFixtures';

vi.mock('@/api/client', async (orig) => ({ ...(await orig<typeof import('@/api/client')>()), apiGet: vi.fn() }));
// Both lazy page chunks fail to load, as after a redeploy removed the old hashed assets.
vi.mock('@/pages/ProblemView', () => {
  throw new TypeError('Failed to fetch dynamically imported module: /assets/ProblemView-old.js');
});
vi.mock('@/pages/About', () => {
  throw new TypeError('Failed to fetch dynamically imported module: /assets/About-old.js');
});

const MESSAGE = 'This page could not load. Reload to get the latest version.';

describe('Route error view (lazy chunk fails to load)', () => {
  beforeEach(() => {
    localStorage.clear();
    __resetStorageForTests();
    localStorage.setItem('stepwise.explainerPlayed', '["two-sum"]');
    vi.mocked(apiGet).mockResolvedValue(TWO_SUM as never);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.mocked(apiGet).mockReset();
    vi.restoreAllMocks();
  });

  it('shows the reload alert inside the app shell when the Problem view chunk fails', async () => {
    renderRoute('/p/two-sum');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(MESSAGE);
    expect(screen.getByRole('banner')).toHaveTextContent('Stepwise');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('shows the reload alert when the About chunk fails, and Reload reloads the page', async () => {
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...original, reload } });
    try {
      renderRoute('/about');
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(MESSAGE);
      await userEvent.click(within(alert).getByRole('button', { name: 'Reload' }));
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: original });
    }
  });
});
