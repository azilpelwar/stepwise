/**
 * Comparison bars (FR-23, D-025): this approach's count vs the default approach's on the same input.
 * Labels read "<approach> · <n> <unit>"; the default (optimal) approach's bar is success-coloured.
 */
import { comparisonLabel } from '../format';
import '../viz.css';

/** `label` overrides the computed "<approach> · <n> <unit>" (a frame's `compare.mineLabel` comes preformatted). */
export type BarSide = { approach: string; value: number; unit: string; label?: string };

export type ComparisonBarsProps = {
  mine: BarSide;
  optimal: BarSide;
  /** "Same answer, more work" or the memory label from §9 (shown as the list's accessible name). */
  title?: string;
};

function width(value: number, max: number): string {
  if (max <= 0) return '0%';
  return `${Math.max(0, Math.round((value / max) * 100))}%`;
}

export function ComparisonBars({ mine, optimal, title }: ComparisonBarsProps) {
  const max = Math.max(mine.value, optimal.value);
  return (
    <ul className="viz-bars" aria-label={title} data-testid="comparison-bars">
      <li>
        <span>{mine.label ?? comparisonLabel(mine)}</span>
        <i aria-hidden="true" style={{ width: width(mine.value, max) }} />
      </li>
      <li data-optimal="true">
        <span>{optimal.label ?? comparisonLabel(optimal)}</span>
        <i aria-hidden="true" style={{ width: width(optimal.value, max) }} />
      </li>
    </ul>
  );
}
