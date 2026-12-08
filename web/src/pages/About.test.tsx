import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';

/** /about is a lazy route (NFR-1): wait for its chunk before asserting. */
async function renderAbout() {
  renderRoute('/about');
  await screen.findByRole('heading', { level: 2, name: 'What Stepwise is' });
}

function section(name: string) {
  return screen.getByRole('region', { name });
}

describe('About (FR-43)', () => {
  it('renders every FR-43 section under one h1, headings in order', async () => {
    await renderAbout();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'About Stepwise' })).toBeInTheDocument();
    for (const name of [
      'What Stepwise is',
      'How a problem works',
      'How Stepwise was built',
      'Credits and disclaimer',
      'Licence',
    ]) {
      expect(within(section(name)).getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    const how = section('How a problem works');
    for (const t of ['1 · Understand the problem', '2 · Solution', 'Scenarios', 'Approaches']) {
      expect(within(how).getByRole('heading', { level: 3, name: t })).toBeInTheDocument();
    }
  });

  it('marks About as the current nav item', async () => {
    await renderAbout();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'About' })).toHaveAttribute('aria-current', 'page');
  });

  it('points to the player help panel in one line instead of listing shortcuts and the legend (CR-5.6)', async () => {
    await renderAbout();
    expect(screen.queryByRole('heading', { name: 'Player shortcuts' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'What the colours and marks mean' })).toBeNull();
    expect(screen.queryByRole('table', { name: 'Player keyboard shortcuts' })).toBeNull();
    expect(screen.getByTestId('about-help-pointer')).toHaveTextContent(
      'Player shortcuts and what the colours and marks mean are in the help panel: press the ? button',
    );
  });

  it('says how Stepwise was built in two sentences, links the repo and lists no build documents (CR-5.3)', async () => {
    await renderAbout();
    const built = section('How Stepwise was built');
    const text = built.querySelector('p')!.textContent!.replace(' (opens in a new tab)', '');
    expect(text).toBe(
      'Stepwise was built by coding agents inside Ankur Zilpelwar’s agent harness, working from a written spec. ' +
        'Ankur set the direction and reviewed the work; the code is on GitHub.',
    );
    expect(within(built).getByRole('link', { name: /on GitHub/ })).toHaveAttribute(
      'href',
      'https://github.com/azilpelwar/stepwise',
    );
    expect(within(built).queryByRole('list')).toBeNull();
    expect(built.querySelectorAll('code')).toHaveLength(0);
  });

  it('says plainly "Not affiliated with LeetCode." in Credits, and shows the MIT licence (CR-5.4)', async () => {
    await renderAbout();
    expect(within(section('Credits and disclaimer')).getByText('Not affiliated with LeetCode.')).toBeInTheDocument();
    expect(section('Licence')).toHaveTextContent(/MIT licence/);
  });
});
