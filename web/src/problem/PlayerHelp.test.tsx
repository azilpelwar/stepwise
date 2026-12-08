import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { VISUAL_STATES } from '@/viz/engine/types';
import { PlayerHelpButton, PlayerHelpContent } from './PlayerHelp';

describe('Player help panel (CR-5.6)', () => {
  it('the "?" button opens a "Player help" dialog with the shortcuts and the legend, and closes again', async () => {
    render(<PlayerHelpButton />);
    const button = screen.getByRole('button', { name: 'Player help' });
    expect(button).toHaveTextContent('?');
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull();
    await userEvent.click(button);
    const dialog = screen.getByRole('dialog', { hidden: true });
    expect(within(dialog).getByRole('heading', { level: 2, name: 'Player help', hidden: true })).toBeInTheDocument();
    expect(within(dialog).getByRole('table', { name: 'Player keyboard shortcuts', hidden: true })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close', hidden: true }));
    // Closing the native dialog fires `close`; jsdom has no showModal/close, so fire it as the browser would.
    dialog.dispatchEvent(new Event('close'));
    expect(await screen.findByRole('button', { name: 'Player help' })).toBeInTheDocument();
  });

  it('lists the player shortcuts exactly as FR-24..FR-28 name the keys', () => {
    render(<PlayerHelpContent />);
    const table = screen.getByRole('table', { name: 'Player keyboard shortcuts' });
    const rows = within(table).getAllByRole('row').slice(1);
    const keys = rows.map((r) => [...r.querySelectorAll('td')[0]!.querySelectorAll('kbd')].map((k) => k.textContent));
    expect(keys).toEqual([['Space'], ['←', '→'], ['Home', 'End'], ['Shift', '←', 'Shift', '→'], ['←', '→']]);
    expect(rows[0]).toHaveTextContent(/Play or pause/);
    expect(rows[3]).toHaveTextContent(/key moment/);
    expect(rows[4]).toHaveTextContent(/scrubber/);
  });

  it('draws all nine §6.1 states with the real ArrayView, plus a pointer tag and a range band', () => {
    render(<PlayerHelpContent />);
    const legend = screen.getByRole('region', { name: 'What the colours and marks mean' });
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
});
