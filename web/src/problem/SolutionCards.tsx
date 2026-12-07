/**
 * Stage 2 cards: problem bar (FR-19), insight callout (FR-20), complexity card (FR-22), approach selector (FR-7),
 * and the collapsible card shell used by Variables and Input below 640px.
 */
import { forwardRef, useState, type ReactNode } from 'react';
import type { Approach } from '@/api/types';
import { Icon } from '@/components/ui';

export const ProblemBar = forwardRef<
  HTMLElement,
  { text: string; showProblem: boolean; onToggleProblem: () => void; onHide: () => void }
>(function ProblemBar({ text, showProblem, onToggleProblem, onHide }, ref) {
  return (
    <section ref={ref} className="sw-card sw-flush" aria-label="Problem" data-testid="problem-bar" data-reveal="fade">
      <div className="sw-pbar">
        <span className="sw-label">Problem</span>
        <span className="sw-mono sw-pbtxt">{text}</span>
        <span className="sw-pbar-actions">
          <button
            type="button"
            className="sw-btn sw-sm"
            aria-expanded={showProblem}
            aria-controls="sw-problem-card"
            onClick={onToggleProblem}
          >
            {showProblem ? 'Hide problem' : 'Show problem'}
          </button>
          <button type="button" className="sw-btn sw-sm sw-ghost" onClick={onHide}>
            Hide solution
          </button>
        </span>
      </div>
    </section>
  );
});

export function InsightCard({ text }: { text: string }) {
  return (
    <section className="sw-card" aria-label="Key insight" data-reveal="fade">
      <div className="sw-insight">
        <div className="sw-well">
          <Icon name="lightbulb" size={18} />
        </div>
        <div>
          <div className="sw-label" style={{ marginBottom: 4 }}>
            Key insight
          </div>
          <div data-testid="insight">{text}</div>
        </div>
      </div>
    </section>
  );
}

export function ComplexityCard({ approaches, selected }: { approaches: readonly Approach[]; selected: string }) {
  return (
    <section className="sw-card sw-flush sw-cx" aria-labelledby="sw-cx-h" data-reveal="fade">
      <div className="sw-ch">
        <h2 id="sw-cx-h">Complexity</h2>
      </div>
      <div className="sw-cx-scroll" tabIndex={0} role="region" aria-label="Complexity table">
        <table>
          <caption className="sr-only">Time and space of every approach</caption>
          <thead>
            <tr>
              <th scope="col">Approach</th>
              <th scope="col">Time</th>
              <th scope="col">Space</th>
              <th scope="col">Why</th>
            </tr>
          </thead>
          <tbody>
            {approaches.map((a) => (
              <tr
                key={a.key}
                data-on={a.key === selected ? 'true' : undefined}
                aria-current={a.key === selected ? 'true' : undefined}
              >
                <td>
                  {a.name}
                  {a.isDefault ? <span className="sw-chip sw-chip-in">optimal</span> : null}
                  {a.key === selected ? <span className="sr-only"> (shown)</span> : null}
                </td>
                <td className="sw-mono sw-nowrap" data-label="Time">
                  {a.time}
                </td>
                <td className="sw-mono sw-nowrap" data-label="Space">
                  {a.space}
                </td>
                <td className="sw-muted-c sw-cx-why">
                  {a.timeWhy} {a.spaceWhy}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ApproachSelector({
  approaches,
  selected,
  onSelect,
}: {
  approaches: readonly Approach[];
  selected: string;
  onSelect: (key: string) => void;
}) {
  return (
    <div className="sw-seg" role="group" aria-label="Approach">
      {approaches.map((a) => (
        <button key={a.key} type="button" aria-pressed={a.key === selected} onClick={() => onSelect(a.key)}>
          {a.name}
        </button>
      ))}
    </div>
  );
}

/**
 * A flush card with a title row. When `collapsible` (below 640px) the title is a disclosure button and the body
 * starts collapsed (FR: Variables and Input collapsed by default on phones).
 */
export function PanelCard({
  title,
  id,
  collapsible,
  children,
  actions,
  testId,
}: {
  title: string;
  id: string;
  collapsible: boolean;
  children: ReactNode;
  actions?: ReactNode;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const expanded = !collapsible || open;
  return (
    <section className="sw-card sw-flush" aria-labelledby={`${id}-h`} data-reveal="slide" data-testid={testId}>
      <div className="sw-ch">
        <h2 id={`${id}-h`}>
          {collapsible ? (
            <button
              type="button"
              className="sw-disclose"
              aria-expanded={expanded}
              aria-controls={`${id}-body`}
              onClick={() => setOpen((o) => !o)}
            >
              {title}
              <Icon name="chevron-down" size={16} className={expanded ? 'sw-rot' : ''} />
            </button>
          ) : (
            title
          )}
        </h2>
        {actions}
      </div>
      <div id={`${id}-body`} hidden={!expanded}>
        {children}
      </div>
    </section>
  );
}
