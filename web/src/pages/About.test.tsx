import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { VISUAL_STATES } from '@/viz/engine/types';

const FOOTER =
  'Not affiliated with LeetCode. Problem summaries, examples and scenarios are original. Solutions are MIT licensed.';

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
      'Player shortcuts',
      'What the colours and marks mean',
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

  it('lists the player shortcuts exactly as FR-24..FR-28 name the keys', async () => {
    await renderAbout();
    const table = within(section('Player shortcuts')).getByRole('table', { name: 'Player keyboard shortcuts' });
    const rows = within(table).getAllByRole('row').slice(1);
    const keys = rows.map((r) => [...r.querySelectorAll('td')[0]!.querySelectorAll('kbd')].map((k) => k.textContent));
    expect(keys).toEqual([['Space'], ['←', '→'], ['Home', 'End'], ['Shift', '←', 'Shift', '→'], ['←', '→']]);
    expect(rows[0]).toHaveTextContent(/Play or pause/);
    expect(rows[3]).toHaveTextContent(/key moment/);
    expect(rows[4]).toHaveTextContent(/scrubber/);
  });

  it('draws all nine §6.1 states with the real ArrayView, plus a pointer tag and a range band', async () => {
    await renderAbout();
    const legend = section('What the colours and marks mean');
    for (const state of VISUAL_STATES) {
      const item = legend.querySelector(`[data-legend="${state}"]`);
      expect(item, state).not.toBeNull();
      expect(item!).toHaveTextContent(state);
      expect(item!.querySelector(`.viz-cell[data-state="${state}"]`), state).not.toBeNull();
    }
    expect(legend.querySelector('[data-legend="found"] [data-cue="check"]')).not.toBeNull();
    expect(legend.querySelector('[data-legend="ghost"] [data-cue="best"]')).not.toBeNull();
    expect(legend.querySelector('[data-legend="range"] .viz-range[data-state="range"]')).not.toBeNull();
    const ptrs = legend.querySelectorAll('[data-legend="pointer"] .viz-ptr');
    expect([...ptrs].map((p) => p.textContent)).toEqual(['i', 'j']);
    expect(ptrs[0]).toHaveAttribute('data-primary', 'true');
  });

  it('shows the FR-2 disclaimer and the MIT licence', async () => {
    await renderAbout();
    expect(within(section('Credits and disclaimer')).getByText(FOOTER)).toBeInTheDocument();
    expect(section('Licence')).toHaveTextContent(/MIT licence/);
  });

  it('has no "How Stepwise was built" section (D-048)', async () => {
    await renderAbout();
    expect(screen.queryByRole('heading', { name: 'How Stepwise was built' })).toBeNull();
  });
});
