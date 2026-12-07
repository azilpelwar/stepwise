import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as client from '@/api/client';
import { renderRoute } from '@/test/render';

describe('Home (placeholder)', () => {
  beforeEach(() => {
    document.documentElement.setAttribute('data-theme', 'light');
    localStorage.clear();
  });

  it('renders the app shell with the Stepwise brand and one h1', () => {
    renderRoute('/');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Stepwise' })).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveTextContent('Stepwise');
  });

  it('shows the static success state without calling the API', () => {
    const spy = vi.spyOn(client, 'apiGet');
    renderRoute('/');
    expect(screen.getByRole('status')).toHaveTextContent('The app is running.');
    expect(spy).not.toHaveBeenCalled();
  });

  it('has Problems and About nav links, Problems active, and no logout control', () => {
    renderRoute('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Problems' })).toHaveAttribute('href', '/');
    expect(within(nav).getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
    expect(within(nav).getByRole('link', { name: 'Problems' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('button', { name: /log ?out|sign ?out/i })).not.toBeInTheDocument();
  });

  it('toggles the theme and remembers the choice', async () => {
    renderRoute('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    await userEvent.click(within(nav).getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(within(nav).getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument();
  });

  it('shows the not-found view for an unknown route', () => {
    renderRoute('/no-such-page');
    expect(screen.getByRole('heading', { name: 'Problem not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all problems' })).toHaveAttribute('href', '/');
  });
});
