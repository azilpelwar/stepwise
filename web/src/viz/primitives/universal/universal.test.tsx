import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { comparisonLabel, truncateValue } from '../format';
import { renderInMotion } from '../testUtils';
import { testAxe } from '../testAxe';
import { ComparisonBars } from './ComparisonBars';
import { Counter } from './Counter';
import { NarrationBand } from './NarrationBand';
import { NeedRow } from './NeedRow';
import { LONG_VALUE, OutputCard, ResultCard } from './ResultCard';
import { ScenarioStrip } from './ScenarioStrip';
import { GoalLine, TargetBadge } from './TargetBadge';
import { VariablesPanel } from './VariablesPanel';

const scenario = {
  icon: 'gift',
  title: 'Spend a gift card exactly',
  story: 'You have a $13 gift card and want two different items that use it up exactly.',
  mapping: [
    ['nums', 'item prices'],
    ['target', 'gift card value'],
    ['answer', 'the two items to buy'],
  ] as const,
};

describe('ScenarioStrip (FR-12)', () => {
  it('shows "Real world", the title, the story, the mapping chips and the icon', () => {
    const { container } = render(<ScenarioStrip {...scenario} />);
    expect(screen.getByText('Real world')).toBeInTheDocument();
    expect(screen.getByText('Spend a gift card exactly')).toBeInTheDocument();
    expect(screen.getByText(scenario.story)).toBeInTheDocument();
    expect([...container.querySelectorAll('.viz-chip')].map((c) => c.textContent)).toEqual([
      'nums = item prices',
      'target = gift card value',
      'answer = the two items to buy',
    ]);
    expect(container.querySelector('.viz-well svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('the compact variant (Stage 2) hides the story but keeps the chips', () => {
    const { container } = render(<ScenarioStrip {...scenario} compact />);
    expect(screen.queryByText(scenario.story)).toBeNull();
    expect(container.querySelectorAll('.viz-chip')).toHaveLength(3);
  });

  it('falls back to a generic icon for an unknown name', () => {
    const { container } = render(<ScenarioStrip {...scenario} icon="nope" />);
    expect(container.querySelector('.viz-well svg')).not.toBeNull();
  });
});

describe('NarrationBand (FR-42)', () => {
  it('announces politely and prefixes a key-moment chip', () => {
    render(<NarrationBand text="5 is already in seen at index 3." keyMoment="Found the pair" />);
    const band = screen.getByTestId('narration');
    expect(band).toHaveAttribute('aria-live', 'polite');
    expect(band.querySelector('.viz-km')).toHaveTextContent('Found the pair');
    expect(band).toHaveTextContent('Found the pair5 is already in seen at index 3.');
  });

  it('has no chip without a key moment', () => {
    render(<NarrationBand text="Look at nums[0] = 3." />);
    expect(screen.getByTestId('narration').querySelector('.viz-km')).toBeNull();
  });
});

describe('Counter (VS-27)', () => {
  it('shows the title, the value and what is counted', () => {
    render(<Counter label="lookups in seen" value={3} />);
    expect(screen.getByText('comparisons')).toBeInTheDocument();
    expect(screen.getByTestId('counter-value')).toHaveTextContent('3');
    expect(screen.getByText('lookups in seen')).toBeInTheDocument();
  });

  it('takes another title', () => {
    render(<Counter title="calls" label="calls made" value={7} />);
    expect(screen.getByText('calls')).toBeInTheDocument();
  });
});

describe('ResultCard / OutputCard', () => {
  it('keeps the value on one line: short values as they are, long ones marked for the smaller font and scrollable by keyboard', () => {
    const short = renderInMotion(<ResultCard value={[4, 3, 2, 1]} />);
    const v = short.container.querySelector<HTMLElement>('.viz-v')!;
    expect(v.textContent).toBe('[4, 3, 2, 1]');
    expect(v).not.toHaveAttribute('data-len');
    expect(v).not.toHaveAttribute('tabindex');
    short.unmount();
    const value = [99, 98, 97, 96, 95, 94, 93, 92];
    const long = renderInMotion(<ResultCard value={value} />);
    const lv = long.container.querySelector<HTMLElement>('.viz-v')!;
    expect(lv.textContent!.length).toBeGreaterThan(LONG_VALUE);
    expect(lv).toHaveAttribute('data-len', 'long');
    expect(lv).toHaveAttribute('tabindex', '0');
  });

  it('found: value, details and a check cue', () => {
    renderInMotion(<ResultCard value={[1, 3]} details={['index 1 → 8 · Notebook', 'index 3 → 5 · Socks']} />);
    const card = screen.getByTestId('result-card');
    expect(card).toHaveAttribute('data-state', 'found');
    expect(card).toHaveTextContent('Returned');
    expect(card).toHaveTextContent('[1, 3]');
    expect(card).toHaveTextContent('index 1 → 8 · Notebook');
    expect(card).toHaveTextContent('(found)');
  });

  it.each([[false], [-1], [[]], [''], [null]])('rejected for %j', (value) => {
    renderInMotion(<ResultCard value={value} />);
    const card = screen.getByTestId('result-card');
    expect(card).toHaveAttribute('data-state', 'rejected');
    expect(card).toHaveTextContent('(nothing found)');
  });

  it('OutputCard is labelled "Output" and rises only on an animated step', () => {
    const a = renderInMotion(<OutputCard value={[1, 3]} />, 'forward-one');
    expect(screen.getByTestId('result-card')).toHaveTextContent('Output');
    expect(screen.getByTestId('result-card')).toHaveClass('viz-m-rise');
    a.unmount();
    renderInMotion(<OutputCard value={[1, 3]} />, 'none');
    expect(screen.getByTestId('result-card')).not.toHaveClass('viz-m-rise');
  });
});

describe('ComparisonBars (FR-23, D-025)', () => {
  it('labels each bar "<approach> · <n> <unit>" and scales widths to the larger count', () => {
    render(
      <ComparisonBars
        title="Same answer, more work"
        mine={{ approach: 'Brute force', value: 6, unit: 'checks' }}
        optimal={{ approach: 'Hash map', value: 3, unit: 'lookups' }}
      />,
    );
    const list = screen.getByRole('list', { name: 'Same answer, more work' });
    const items = [...list.querySelectorAll('li')];
    expect(items.map((li) => li.textContent)).toEqual(['Brute force · 6 checks', 'Hash map · 3 lookups']);
    expect(items[0]?.querySelector('i')).toHaveStyle({ width: '100%' });
    expect(items[1]?.querySelector('i')).toHaveStyle({ width: '50%' });
    expect(items[1]).toHaveAttribute('data-optimal', 'true');
    expect(comparisonLabel({ approach: 'Recursive', value: 5, unit: 'frames' })).toBe('Recursive · 5 frames');
  });

  it('a smaller "mine" (memory comparison) gets the shorter bar', () => {
    render(
      <ComparisonBars
        mine={{ approach: 'A', value: 2, unit: 'rows' }}
        optimal={{ approach: 'B', value: 8, unit: 'rows' }}
      />,
    );
    const bars = screen.getAllByRole('listitem').map((li) => li.querySelector('i'));
    expect(bars[0]).toHaveStyle({ width: '25%' });
    expect(bars[1]).toHaveStyle({ width: '100%' });
  });
});

describe('VariablesPanel (FR-39)', () => {
  const prev = [
    ['target', 13],
    ['i', 0],
    ['seen', '{}'],
  ] as const;
  const next = [
    ['target', 13],
    ['i', 1],
    ['seen', '{3: 0}'],
    ['num', 8],
  ] as const;

  it('lists vars in insertion order with names as in code', () => {
    const { container } = render(<VariablesPanel vars={next} previous={prev} />);
    expect([...container.querySelectorAll('dt')].map((d) => d.textContent)).toEqual(['target', 'i', 'seen', 'num']);
  });

  it('marks changed values with a dot and a visually hidden "(changed)"', () => {
    const { container } = render(<VariablesPanel vars={next} previous={prev} />);
    const rows = [...container.querySelectorAll<HTMLElement>('.viz-vars > div')];
    expect(rows.map((r) => r.dataset.changed ?? '')).toEqual(['', 'true', 'true', 'true']);
    expect(rows[1]?.querySelector('.viz-dot')).not.toBeNull();
    expect(rows[1]?.querySelector('.sr-only')).toHaveTextContent('(changed)');
    expect(rows[0]?.querySelector('.sr-only')).toBeNull();
  });

  it('marks nothing on the first frame', () => {
    const { container } = render(<VariablesPanel vars={next} />);
    expect(container.querySelector('[data-changed]')).toBeNull();
  });

  it('truncates values over 60 characters and puts the full value in a tooltip', () => {
    const long = 'x'.repeat(61);
    const { container } = render(
      <VariablesPanel
        vars={[
          ['s', long],
          ['t', 'y'.repeat(60)],
        ]}
      />,
    );
    const dds = container.querySelectorAll('dd');
    expect(dds[0]).toHaveTextContent(`${'x'.repeat(59)}…`);
    expect(dds[0]).toHaveAttribute('title', long);
    expect(dds[1]).toHaveTextContent('y'.repeat(60));
    expect(dds[1]).not.toHaveAttribute('title');
    expect(truncateValue('abc')).toEqual({ text: 'abc', truncated: false });
  });

  it('formats JSON values like the prototype', () => {
    const { container } = render(
      <VariablesPanel
        vars={[
          ['pair', [1, 3]],
          ['m', { a: 1 }],
          ['x', null],
        ]}
      />,
    );
    expect([...container.querySelectorAll('dd')].map((d) => d.textContent)).toEqual(['[1, 3]', '{a: 1}', 'null']);
  });

  it('shows a short message when there are no variables', () => {
    render(<VariablesPanel vars={[]} />);
    expect(screen.getByText('No variables yet.')).toBeInTheDocument();
  });
});

describe('TargetBadge, GoalLine, NeedRow', () => {
  it('badge shows label and value; emphasized and hidden states', () => {
    const { rerender } = render(<TargetBadge label="target" value={13} />);
    const badge = screen.getByTestId('target-badge');
    expect(badge).toHaveTextContent('target 13');
    expect(badge).not.toHaveAttribute('data-emphasized');
    rerender(<TargetBadge label="target" value={13} emphasized />);
    expect(screen.getByTestId('target-badge')).toHaveAttribute('data-emphasized', 'true');
    rerender(<TargetBadge label="target" value={13} visible={false} />);
    expect(screen.getByTestId('target-badge')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('target-badge')).toHaveStyle({ opacity: '0' });
  });

  it('goal line keeps its place when empty', () => {
    const { container, rerender } = render(<GoalLine text="? + ? = 13" />);
    expect(container.querySelector('.viz-goal')).toHaveTextContent('? + ? = 13');
    rerender(<GoalLine />);
    expect(container.querySelector('.viz-goal')).toBeInTheDocument();
  });

  it('need row: label, equation and probe chip (fly source)', () => {
    const { rerender } = render(<NeedRow label="partner needed" equation="need = 13 − 5 =" chip={8} />);
    const row = screen.getByTestId('need-row');
    expect(row).toHaveTextContent('partner needed');
    expect(row).toHaveTextContent('need = 13 − 5 =');
    const chip = row.querySelector('.viz-probe');
    expect(chip).toHaveTextContent('8');
    expect(chip).toHaveAttribute('data-on', 'true');
    expect(chip).toHaveAttribute('data-viz-panel', 'need');
    expect(chip).toHaveAttribute('data-viz-el', 'probe');
    rerender(<NeedRow equation="need = target − num" chip={null} />);
    expect(screen.getByTestId('need-row').querySelector('.viz-probe')).toHaveTextContent('?');
    expect(screen.getByTestId('need-row').querySelector('.viz-probe')).not.toHaveAttribute('data-on');
  });
});

describe('accessibility', () => {
  it('universal pieces have no serious axe violations', async () => {
    const { container } = renderInMotion(
      <main>
        <ScenarioStrip {...scenario} />
        <NarrationBand text="Look at nums[1] = 8." keyMoment="Found the pair" />
        <Counter label="lookups in seen" value={2} />
        <ResultCard value={[1, 3]} details={['index 1 → 8']} />
        <ComparisonBars
          title="Same answer, more work"
          mine={{ approach: 'Brute force', value: 6, unit: 'checks' }}
          optimal={{ approach: 'Hash map', value: 3, unit: 'lookups' }}
        />
        <VariablesPanel vars={[['i', 1]]} previous={[['i', 0]]} />
        <TargetBadge label="target" value={13} />
        <NeedRow equation="need = 13 − 8 =" chip={5} />
      </main>,
    );
    expect(await testAxe(container)).toEqual([]);
  });
});
