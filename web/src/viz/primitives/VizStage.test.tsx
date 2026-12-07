import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PanelState } from '../engine/types';
import { Code, VizStage, type VizRow } from './VizStage';
import { describeFrame } from './describe';
import { Counter } from './universal/Counter';
import { renderWithSettings } from './testUtils';
import { testAxe } from './testAxe';

const panels: Record<string, PanelState> = {
  nums: {
    kind: 'array',
    cells: [
      { value: 3, state: 'done' },
      { value: 8, state: 'active' },
    ],
    pointers: [{ name: 'i', index: 1, primary: true }],
    ranges: [],
    arcs: [],
  },
  seen: { kind: 'hashmap', rows: [{ key: 3, value: 0, state: 'default' }], columns: ['value', 'index'] },
};

const layout: VizRow[] = [
  { panel: 'nums', title: <Code>nums</Code> },
  {
    columns: [
      {
        panel: 'seen',
        title: (
          <>
            <Code>seen</Code> · value → index
          </>
        ),
      },
      { title: 'comparisons', content: <Counter label="lookups in seen" value={1} title="lookups" /> },
    ],
  },
];

describe('VizStage (VS-50, NFR-2)', () => {
  it('exposes role="img" with the aria-label', () => {
    renderWithSettings(
      <VizStage
        panels={panels}
        layout={layout}
        label="Look at nums[1] = 8. nums = [3, 8], i = 1."
        animate="none"
        frameKey={0}
      />,
    );
    expect(screen.getByRole('img', { name: 'Look at nums[1] = 8. nums = [3, 8], i = 1.' })).toBeInTheDocument();
  });

  it('lays out panels by id with titles; code-like names keep their case', () => {
    const { container } = renderWithSettings(
      <VizStage panels={panels} layout={layout} label="x" animate="none" frameKey={0} />,
    );
    expect(container.querySelector('[data-slot="nums"] .viz-arr')).not.toBeNull();
    expect(container.querySelector('[data-slot="seen"] .viz-map')).not.toBeNull();
    const titles = [...container.querySelectorAll('.viz-label')].map((t) => t.textContent);
    expect(titles).toContain('nums');
    expect(titles).toContain('seen · value → index');
    expect(container.querySelector('[data-slot="nums"] .viz-code')).toHaveTextContent('nums');
    expect(container.querySelector('.viz-sides')).toHaveClass('viz-last');
    expect(container.querySelector('.viz-sides')?.children).toHaveLength(2);
  });

  it('the first full-width panel is the lead (title row with an aside, e.g. the target badge)', () => {
    const lead: VizRow[] = [
      { panel: 'nums', title: <Code>nums</Code>, aside: <span>target 13</span>, content: <p>goal</p> },
    ];
    const { container } = renderWithSettings(
      <VizStage panels={panels} layout={lead} label="x" animate="none" frameKey={0} />,
    );
    const slot = container.querySelector('.viz-lead');
    expect(slot?.querySelector('.viz-phead')).toHaveTextContent('numstarget 13');
    expect(slot).toHaveTextContent('goal');
  });

  it('jumps and reduced motion render without transitions; speed sets --viz-k', () => {
    const jump = renderWithSettings(<VizStage panels={panels} layout={layout} label="x" animate="none" frameKey={0} />);
    expect(screen.getByRole('img')).toHaveClass('viz-noanim');
    jump.unmount();
    const fast = renderWithSettings(
      <VizStage panels={panels} layout={layout} label="x" animate="forward-one" frameKey={1} />,
      { speed: 2 },
    );
    expect(screen.getByRole('img')).not.toHaveClass('viz-noanim');
    expect(screen.getByRole('img').style.getPropertyValue('--viz-k')).toBe('0.5');
    fast.unmount();
    const slow = renderWithSettings(
      <VizStage panels={panels} layout={layout} label="x" animate="plain" frameKey={1} />,
      { speed: 0.5 },
    );
    expect(screen.getByRole('img').style.getPropertyValue('--viz-k')).toBe('1.6');
    slow.unmount();
    renderWithSettings(<VizStage panels={panels} layout={layout} label="x" animate="forward-one" frameKey={1} />, {
      reducedMotion: true,
    });
    expect(screen.getByRole('img')).toHaveClass('viz-noanim');
  });

  it('renders "before" content first (scenario strip)', () => {
    const { container } = renderWithSettings(
      <VizStage
        panels={panels}
        layout={layout}
        label="x"
        animate="none"
        frameKey={0}
        before={<div data-testid="strip" />}
      />,
    );
    expect(container.querySelector('.viz-stage')?.firstElementChild).toHaveAttribute('data-testid', 'strip');
  });

  it('describeFrame: narration plus values and pointers, with bound names (NFR-2, EN-11)', () => {
    expect(describeFrame('Look at nums[1] = 8.', panels)).toBe(
      'Look at nums[1] = 8. nums = [3, 8], i = 1, seen = {3: 0}.',
    );
    const bounds = {
      nums: {
        ...panels.nums!,
        pointers: [
          { name: 'lo', index: -1 },
          { name: 'hi', index: 2 },
        ],
      },
    };
    expect(describeFrame('Search.', bounds)).toBe('Search. nums = [3, 8], lo = -1 (before start), hi = 2 (past end).');
    expect(describeFrame('Check.', { pairs: { kind: 'pairgrid', n: 4, cells: [{}, {}] } })).toBe(
      'Check. 2 of 6 pairs checked.',
    );
  });

  it('has no serious axe violations', async () => {
    const { container } = renderWithSettings(
      <VizStage panels={panels} layout={layout} label="nums = [3, 8], i = 1" animate="none" frameKey={0} />,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
