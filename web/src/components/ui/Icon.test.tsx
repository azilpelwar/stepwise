import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import registry from '../../../../content/icons.json';
import { Icon, isIconName } from './Icon';

describe('Icon registry (D-014)', () => {
  it('registers every scenario icon from content/icons.json', () => {
    const missing = registry.icons.filter((name) => !isIconName(name));
    expect(missing).toEqual([]);
  });

  it('renders a scenario icon as a decorative svg', () => {
    for (const name of registry.icons) {
      if (!isIconName(name)) continue;
      const { container, unmount } = render(<Icon name={name} />);
      expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      unmount();
    }
  });

  it('registers the UI bookmark icon', () => {
    expect(isIconName('bookmark')).toBe(true);
    const { container } = render(<Icon name="bookmark" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('rejects unknown names', () => {
    expect(isIconName('unicorn')).toBe(false);
    expect(isIconName('toString')).toBe(false);
  });
});
