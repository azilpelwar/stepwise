import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Kbd } from './index';

describe('Kbd (kit)', () => {
  it('renders a <kbd> with the key text, exported from the kit index', () => {
    render(<Kbd>Shift</Kbd>);
    const key = screen.getByText('Shift');
    expect(key.tagName).toBe('KBD');
    expect(key).toHaveClass('rounded-ds-sm', 'border-ds-border', 'bg-ds-canvas');
  });
});
