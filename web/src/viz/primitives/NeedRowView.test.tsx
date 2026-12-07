import { describe, expect, it } from 'vitest';
import '../engine/schemas';
import { panelElementIds, validatePanel } from '../engine/schemas/registry';
import type { NeedState } from '../engine/schemas/need';
import { NeedRowView } from './NeedRowView';
import { panelView } from './panelViews';
import { renderInMotion } from './testUtils';
import { testAxe } from './testAxe';

const need = (over: Partial<NeedState> = {}): NeedState => ({
  kind: 'need',
  label: 'partner needed',
  equation: 'need = 13 − 5 =',
  chip: 8,
  ...over,
});

describe('need panel schema', () => {
  it('accepts a need row and exposes the probe chip as its only element', () => {
    expect(validatePanel(need())).toEqual({ ok: true, kind: 'need' });
    expect(validatePanel(need({ label: undefined, chip: null }))).toEqual({ ok: true, kind: 'need' });
    expect([...panelElementIds(need())]).toEqual(['probe']);
  });

  it('rejects an empty equation or a missing chip', () => {
    expect(validatePanel(need({ equation: '' })).ok).toBe(false);
    const { chip: _chip, ...noChip } = need();
    expect(validatePanel(noChip).ok).toBe(false);
  });
});

describe('NeedRowView', () => {
  it('is the registered view of the need kind', () => {
    expect(panelView('need')).toBe(NeedRowView);
  });

  it('renders label, equation and an active probe chip addressable for a fly', async () => {
    const { container } = renderInMotion(<NeedRowView state={need()} panelId="need" />);
    const row = container.querySelector('[data-testid="need-row"]');
    expect(row).toHaveTextContent('partner needed');
    expect(row).toHaveTextContent('need = 13 − 5 =');
    const chip = container.querySelector('.viz-probe');
    expect(chip).toHaveTextContent('8');
    expect(chip).toHaveAttribute('data-on', 'true');
    expect(chip).toHaveAttribute('data-viz-panel', 'need');
    expect(chip).toHaveAttribute('data-viz-el', 'probe');
    expect(await testAxe(container)).toEqual([]);
  });

  it('shows a dashed "?" chip before the need is known', () => {
    const { container } = renderInMotion(
      <NeedRowView state={need({ label: undefined, equation: 'need = target − num', chip: null })} />,
    );
    const chip = container.querySelector('.viz-probe');
    expect(chip).toHaveTextContent('?');
    expect(chip).not.toHaveAttribute('data-on');
    expect(container.querySelector('.viz-lbl')).toBeNull();
  });
});
