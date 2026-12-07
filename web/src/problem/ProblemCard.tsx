/**
 * Problem card (FR-8..FR-11): summary, Input / Output rows (hover or focus highlights the matching explainer
 * element), collapsible constraints (open on desktop, closed below 640px), three example cards with a static mini
 * preview of the lead panel (answer elements `found`), the input → output line and the scenario line.
 */
import { forwardRef, useState } from 'react';
import type { ProblemDetail } from '@/api/types';
import { Icon, isIconName } from '@/components/ui/Icon';
import type { PanelState } from '@/viz/engine/types';
import { InlineCode } from './InlineCode';
import { matches, PHONE_QUERY } from './useMedia';

export type ExampleView = {
  label: string;
  line: string;
  scenarioTitle: string;
  scenarioIcon: string;
  /** The lead panel of the explainer's answer frame (drawn small). */
  preview: PanelState | null;
};

/** The lead panel drawn statically at small scale: array-like cells, answer elements in `found` (FR-11). */
export function MiniPreview({ state }: { state: PanelState | null }) {
  const cells = (state?.cells as Array<{ value: unknown; state: string }> | undefined) ?? [];
  if (!cells.length) return null;
  return (
    <span className="sw-mini" aria-hidden="true">
      {cells.map((c, i) => (
        <i key={i} data-found={c.state === 'found' ? 'true' : undefined}>
          {String(c.value)}
        </i>
      ))}
    </span>
  );
}

export type ProblemCardProps = {
  problem: ProblemDetail;
  examples: ExampleView[];
  /** Index of the selected example, or -1 for custom input. */
  active: number;
  onExample: (idx: number) => void;
  onIoFocus: (target: string | null) => void;
  /** Which explainer element each IO row highlights: input name → panel id or badge input. */
  ioTargets: Record<string, string>;
  headingId?: string;
};

export const ProblemCard = forwardRef<HTMLElement, ProblemCardProps>(function ProblemCard(
  { problem, examples, active, onExample, onIoFocus, ioTargets, headingId = 'sw-problem-h' },
  ref,
) {
  const [consOpen] = useState(() => !matches(PHONE_QUERY));
  const rows = [
    ...problem.io.inputs.map((f) => ({ key: f.name, name: f.name, type: f.type, description: f.description, output: false })),
    { key: 'output', name: 'Output', type: problem.io.output.type, description: problem.io.output.description, output: true },
  ];
  return (
    <section ref={ref} className="sw-card" aria-labelledby={headingId} data-testid="problem-card">
      <h2 id={headingId} className="sw-h2">
        The problem
      </h2>
      <p className="sw-sum">
        <InlineCode text={problem.summary} />
      </p>
      <ul className="sw-io" aria-label="Input and output" onMouseLeave={() => onIoFocus(null)}>
        {rows.map((r) => {
          const target = r.output ? 'output' : (ioTargets[r.key] ?? r.key);
          return (
            <li
              key={r.key}
              tabIndex={0}
              data-io-row={r.key}
              onMouseEnter={() => onIoFocus(target)}
              onFocus={() => onIoFocus(target)}
              onBlur={() => onIoFocus(null)}
            >
              {r.output ? <span className="sw-label">Output</span> : <code className="sw-code">{r.name}</code>}
              <span className="sw-chip">{r.type}</span>
              <span className="sw-t">{r.description}</span>
            </li>
          );
        })}
      </ul>
      <details className="sw-cons" open={consOpen}>
        <summary>Constraints</summary>
        <ul>
          {problem.constraints.map((c) => (
            <li key={c}>
              <InlineCode text={c} />
            </li>
          ))}
        </ul>
      </details>
      <h3 className="sw-label sw-exl">Examples</h3>
      <div className="sw-exs">
        {examples.map((ex, k) => (
          <button
            key={ex.label}
            type="button"
            className="sw-ex"
            aria-pressed={k === active}
            onClick={() => onExample(k)}
            data-testid={`example-${k + 1}`}
          >
            <span className="sw-ex-l">{ex.label}</span>
            <MiniPreview state={ex.preview} />
            <span className="sw-ex-o sw-mono">{ex.line}</span>
            <span className="sw-rwl">
              <Icon name={isIconName(ex.scenarioIcon) ? ex.scenarioIcon : 'info'} size={14} />
              {ex.scenarioTitle}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
});
