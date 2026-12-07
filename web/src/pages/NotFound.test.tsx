import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { apiGet } from '@/api/client';
import { renderRoute } from '@/test/render';

vi.mock('@/api/client', async (orig) => ({
  ...(await orig<typeof import('@/api/client')>()),
  apiGet: vi.fn(() => new Promise(() => {})),
}));

describe('Not found (SPEC line 74)', () => {
  it('shows "Problem not found" for an unknown route, headings in order', () => {
    renderRoute('/no-such-page/deeper');
    expect(screen.getByRole('heading', { level: 1, name: 'Not found' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Problem not found' })).toBeInTheDocument();
  });

  it('"Back to all problems" goes to the catalogue', async () => {
    const { router } = renderRoute('/nope');
    await userEvent.click(screen.getByRole('link', { name: 'Back to all problems' }));
    expect(router.state.location.pathname).toBe('/');
    expect(vi.mocked(apiGet)).toHaveBeenCalled();
  });
});
