/**
 * Input panel (FR-40, FR-41): chips "Example 1", "Example 2", "Edge: …", "Custom". Custom opens the problem's
 * form; a valid run restarts the animation on the new input without a scenario.
 */
import { useState } from 'react';
import type { IoField } from '@/api/types';
import type { ProblemInput } from '@/viz/engine/types';
import type { ProblemInputs } from '@/viz/problems/types';
import { CustomInputForm } from './inputs/CustomInputForm';
import { PanelCard } from './SolutionCards';

export type InputPanelProps = {
  labels: readonly string[];
  /** Selected example index, or -1 for custom input. */
  active: number;
  onExample: (idx: number) => void;
  fields: readonly IoField[];
  inputs: ProblemInputs;
  current: ProblemInput;
  onRun: (input: ProblemInput) => string | null;
  collapsible: boolean;
};

export function InputPanel({
  labels,
  active,
  onExample,
  fields,
  inputs,
  current,
  onRun,
  collapsible,
}: InputPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  return (
    <PanelCard title="Input" id="sw-input" collapsible={collapsible} testId="input-panel">
      <div className="sw-chips" role="group" aria-label="Input">
        {labels.map((label, k) => (
          <button
            key={label}
            type="button"
            className="sw-pill"
            aria-pressed={active === k}
            onClick={() => {
              setFormOpen(false);
              onExample(k);
            }}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="sw-pill"
          aria-pressed={active === -1}
          aria-expanded={formOpen}
          onClick={() => {
            if (!formOpen) setFormKey((k) => k + 1);
            setFormOpen((o) => !o);
          }}
        >
          Custom
        </button>
      </div>
      {formOpen ? (
        <CustomInputForm key={formKey} fields={fields} inputs={inputs} initial={current} onRun={onRun} />
      ) : null}
    </PanelCard>
  );
}
