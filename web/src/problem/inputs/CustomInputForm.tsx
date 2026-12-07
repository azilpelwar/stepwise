/**
 * Custom input form (FR-40, §7.5, EN-21, EC-8, EC-9): one editor per `io.inputs` field by type, Run parses each
 * field, then runs the problem's `validate` (the §9 messages); errors show under each field and nothing runs.
 * `onRun` may still refuse (trace over 2,000 frames) with a form-level message.
 */
import { useId, useState, type FormEvent } from 'react';
import type { IoField } from '@/api/types';
import type { Json, ProblemInput } from '@/viz/engine/types';
import type { ProblemInputs } from '@/viz/problems/types';
import { GridEditor, IntArrayEditor, IntEditor, ListEditor, PairsEditor, StringEditor, TreeEditor } from './editors';
import { rangeHint } from './hints';
import {
  gridFromValue,
  gridValue,
  isInputType,
  pairsOf,
  parseInt1,
  parseIntList,
  parsePairs,
  parseString,
  parseTree,
  textOf,
  type InputType,
  type Parsed,
} from './parse';

type Raw = { text: string; rows: Array<[string, string]>; cells: Array<Array<0 | 1>> };

function initialRaw(type: InputType, value: Json | undefined): Raw {
  return { text: textOf(type, value), rows: pairsOf(value), cells: gridFromValue(value) };
}

function parseField(type: InputType, raw: Raw): Parsed {
  switch (type) {
    case 'int':
      return parseInt1(raw.text);
    case 'int[]':
    case 'list':
      return parseIntList(raw.text);
    case 'string':
      return parseString(raw.text);
    case 'tree':
      return parseTree(raw.text);
    case 'int[][]':
      return parsePairs(raw.rows);
    case 'grid':
      return { ok: true, value: gridValue(raw.cells) };
  }
}

export type CustomInputFormProps = {
  fields: readonly IoField[];
  inputs: ProblemInputs;
  initial: ProblemInput;
  /** Runs a valid input; returns a message when it cannot be animated (EC-9), else null. */
  onRun: (input: ProblemInput) => string | null;
};

export function CustomInputForm({ fields, inputs, initial, onRun }: CustomInputFormProps) {
  const uid = useId();
  const [raw, setRaw] = useState<Record<string, Raw>>(() =>
    Object.fromEntries(
      fields.map((f) => [f.name, initialRaw(isInputType(f.type) ? f.type : 'string', initial[f.name])]),
    ),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const patch = (name: string, p: Partial<Raw>) => setRaw((r) => ({ ...r, [name]: { ...r[name]!, ...p } }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const next: Record<string, string> = {};
    const input: Record<string, Json> = {};
    for (const f of fields) {
      const type: InputType = isInputType(f.type) ? f.type : 'string';
      const p = parseField(type, raw[f.name]!);
      if (p.ok) input[f.name] = p.value;
      else next[f.name] = p.error;
    }
    if (Object.keys(next).length === 0) {
      const v = inputs.validate(input);
      if (!v.ok) Object.assign(next, v.errors);
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      const extra = Object.entries(next).filter(([k]) => !fields.some((f) => f.name === k));
      if (extra.length) setFormError(extra.map(([, m]) => m).join(' '));
      return;
    }
    setFormError(onRun(input));
  };

  return (
    <form className="sw-cin" noValidate onSubmit={submit} aria-label="Custom input">
      {fields.map((f) => {
        const id = `${uid}-${f.name}`;
        const r = raw[f.name]!;
        const l = inputs.limits[f.name];
        const common = { id, name: f.name, error: errors[f.name] };
        switch (f.type) {
          case 'int':
            return (
              <IntEditor
                key={f.name}
                {...common}
                hint={rangeHint(l, 'int')}
                value={r.text}
                onChange={(text) => patch(f.name, { text })}
              />
            );
          case 'int[]':
            return (
              <IntArrayEditor
                key={f.name}
                {...common}
                hint={rangeHint(l, 'list')}
                value={r.text}
                onChange={(text) => patch(f.name, { text })}
              />
            );
          case 'list':
            return (
              <ListEditor
                key={f.name}
                {...common}
                hint={rangeHint(l, 'list')}
                value={r.text}
                onChange={(text) => patch(f.name, { text })}
              />
            );
          case 'tree':
            return (
              <TreeEditor
                key={f.name}
                {...common}
                hint={rangeHint(l, 'tree')}
                value={r.text}
                onChange={(text) => patch(f.name, { text })}
              />
            );
          case 'int[][]':
            return (
              <PairsEditor
                key={f.name}
                {...common}
                hint={rangeHint(l, 'list')}
                rows={r.rows}
                maxRows={l?.maxLength}
                onChange={(rows) => patch(f.name, { rows })}
              />
            );
          case 'grid':
            return (
              <GridEditor
                key={f.name}
                {...common}
                cells={r.cells}
                maxRows={l?.maxLength}
                maxCols={l?.maxLength}
                onChange={(cells) => patch(f.name, { cells })}
              />
            );
          default:
            return (
              <StringEditor
                key={f.name}
                {...common}
                hint={rangeHint(l, 'string')}
                maxLength={l?.maxLength}
                value={r.text}
                onChange={(text) => patch(f.name, { text })}
              />
            );
        }
      })}
      {formError ? (
        <p className="sw-err" role="alert" data-testid="form-error">
          {formError}
        </p>
      ) : null}
      <div>
        <button type="submit" className="sw-btn">
          Run
        </button>
      </div>
    </form>
  );
}
