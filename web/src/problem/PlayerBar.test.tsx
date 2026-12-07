import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createPlayer } from '@/viz/engine/player';
import { PlayerBar } from './PlayerBar';

describe('PlayerBar (FR-24..FR-30)', () => {
  it('buttons, readout, disabled ends, markers and scrubber dispatch actions', async () => {
    const dispatch = vi.fn();
    const player = createPlayer({ frameCount: 48, markers: [5, 20], index: 11 });
    render(
      <PlayerBar
        player={player}
        dispatch={dispatch}
        variant="moments"
        markers={[
          { index: 5, label: 'Found the pair' },
          { index: 20, label: 'Same answer' },
        ]}
        onSpeed={vi.fn()}
      />,
    );
    expect(screen.getByTestId('readout')).toHaveTextContent('Step 12 of 48');
    await userEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'step-forward' });
    await userEvent.click(screen.getByRole('button', { name: 'Previous key moment' }));
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'prev-marker' });
    await userEvent.click(screen.getByRole('button', { name: 'Jump to Same answer' }));
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'seek', index: 20 });
    fireEvent.change(screen.getByRole('slider', { name: 'Timeline' }), { target: { value: '30' } });
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'seek', index: 30 });
    expect(screen.getByRole('combobox', { name: 'Speed' })).toHaveValue('1');
  });

  it('reads Replay at the end and disables forward controls; no speed menu in Stage 1', () => {
    const player = createPlayer({ frameCount: 6, markers: [0, 2], index: 5, speedLocked: true });
    render(
      <PlayerBar
        player={player}
        dispatch={vi.fn()}
        variant="chapters"
        markers={[
          { index: 0, label: 'Input' },
          { index: 2, label: 'Goal' },
        ]}
      />,
    );
    expect(screen.getByTestId('play')).toHaveTextContent('Replay');
    expect(screen.getByRole('button', { name: 'Step forward' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Jump to end' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Jump to Goal' })).toHaveTextContent('Goal');
    expect(screen.queryByRole('combobox', { name: 'Speed' })).toBeNull();
  });
});
