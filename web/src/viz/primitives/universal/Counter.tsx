/**
 * Operation counter (VS-27): a small title, the big number and what it counts ("lookups in seen").
 * The prototype titles it "comparisons"; the title is a prop because the counted operation differs per approach.
 */
import { CellValue } from '../CellValue';
import '../viz.css';

export type CounterProps = {
  /** What is counted, from `Frame.counter.label` ("pair sums checked", "calls"). */
  label: string;
  value: number;
  /** Small uppercase title above the number. */
  title?: string;
};

export function Counter({ label, value, title = 'comparisons' }: CounterProps) {
  return (
    <div className="viz-counter" style={{ display: 'grid', gap: 10 }}>
      <div className="viz-label">{title}</div>
      <div className="viz-big" data-testid="counter-value">
        <CellValue value={value} />
      </div>
      <div className="viz-muted">{label}</div>
    </div>
  );
}
