import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ProblemInputs } from '@/viz/problems/types';
import { CustomInputForm } from './CustomInputForm';

const accept: ProblemInputs = { limits: {}, validate: () => ({ ok: true }), randomValid: () => ({}) };

describe('CustomInputForm: one editor per io type (§7.5)', () => {
  it('int + int[]: parsed preview, format errors per field, then validate messages', async () => {
    const onRun = vi.fn().mockReturnValue(null);
    const inputs: ProblemInputs = {
      limits: { nums: { minLength: 2, maxLength: 12, min: -99, max: 99 }, target: { min: -198, max: 198 } },
      validate: (i) =>
        (i as { target: number }).target > 100 ? { ok: false, errors: { target: 'Too big.' } } : { ok: true },
      randomValid: () => ({}),
    };
    render(
      <CustomInputForm
        fields={[
          { name: 'nums', type: 'int[]', description: '' },
          { name: 'target', type: 'int', description: '' },
        ]}
        inputs={inputs}
        initial={{ nums: [3, 8], target: 11 }}
        onRun={onRun}
      />,
    );
    expect(screen.getByLabelText('nums')).toHaveValue('3, 8');
    expect(screen.getByTestId('nums-preview')).toHaveTextContent('38');
    expect(screen.getByText('2–12 numbers, each −99 to 99.')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('target'));
    await userEvent.type(screen.getByLabelText('target'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Use a whole number.');
    expect(onRun).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText('target'));
    await userEvent.type(screen.getByLabelText('target'), '150');
    await userEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Too big.');
    await userEvent.clear(screen.getByLabelText('target'));
    await userEvent.type(screen.getByLabelText('target'), '11');
    await userEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(onRun).toHaveBeenCalledWith({ nums: [3, 8], target: 11 });
  });

  it('Run is a secondary button: the screen keeps one primary action (design system)', () => {
    render(
      <CustomInputForm
        fields={[{ name: 's', type: 'string', description: '' }]}
        inputs={accept}
        initial={{ s: '()' }}
        onRun={() => null}
      />,
    );
    expect(screen.getByRole('button', { name: 'Run' })).not.toHaveClass('sw-pri');
    expect(screen.getByRole('button', { name: 'Run' })).toHaveClass('sw-btn');
  });

  it('shows the onRun refusal (EC-9) as a form message', async () => {
    render(
      <CustomInputForm
        fields={[{ name: 's', type: 'string', description: '' }]}
        inputs={accept}
        initial={{ s: '()' }}
        onRun={() => 'This input is too large to animate. Try a smaller one.'}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(screen.getByTestId('form-error')).toHaveTextContent('too large');
  });

  it('int[][]: add and remove rows', async () => {
    const onRun = vi.fn().mockReturnValue(null);
    render(
      <CustomInputForm
        fields={[{ name: 'intervals', type: 'int[][]', description: '' }]}
        inputs={accept}
        initial={{ intervals: [[1, 3]] }}
        onRun={onRun}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Add row' }));
    await userEvent.type(screen.getByLabelText('intervals row 2, first'), '5');
    await userEvent.type(screen.getByLabelText('intervals row 2, second'), '6');
    await userEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(onRun).toHaveBeenLastCalledWith({
      intervals: [
        [1, 3],
        [5, 6],
      ],
    });
    await userEvent.click(screen.getByRole('button', { name: 'Remove row 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(onRun).toHaveBeenLastCalledWith({ intervals: [[5, 6]] });
  });

  it('grid: toggle cells and resize', async () => {
    const onRun = vi.fn().mockReturnValue(null);
    render(
      <CustomInputForm
        fields={[{ name: 'grid', type: 'grid', description: '' }]}
        inputs={accept}
        initial={{ grid: ['10'] }}
        onRun={onRun}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Row 1, column 2: water' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add a row' }));
    await userEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(onRun).toHaveBeenLastCalledWith({ grid: ['11', '00'] });
  });

  it('tree and list: live previews and parsing', async () => {
    const onRun = vi.fn().mockReturnValue(null);
    render(
      <CustomInputForm
        fields={[
          { name: 'root', type: 'tree', description: '' },
          { name: 'head', type: 'list', description: '' },
        ]}
        inputs={accept}
        initial={{ root: [5, 3, 8, null, 4], head: [1, 2] }}
        onRun={onRun}
      />,
    );
    expect(screen.getByLabelText('root')).toHaveValue('[5, 3, 8, null, 4]');
    expect(screen.getByText('null')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(onRun).toHaveBeenCalledWith({ root: [5, 3, 8, null, 4], head: [1, 2] });
  });
});
