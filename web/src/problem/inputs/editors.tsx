/**
 * Custom input editors (§7.5), one per `io` type, reusable by every problem:
 * int (number field) · int[] (comma field + parsed preview) · string (text field, allowed characters) ·
 * int[][] (rows of two numbers, add/remove) · grid (clickable land/water cells with row/col steppers) ·
 * tree (level-order field + live preview) · list (comma field, preview as nodes).
 * Every control has a visible label; the error sits under the field with role="alert" and sets aria-invalid.
 */
import type { ReactNode } from 'react';
import { parseIntList, parseTree } from './parse';

type Base = { id: string; name: string; error?: string; hint?: string };

function Shell({ id, name, error, hint, children }: Base & { children: ReactNode }) {
  return (
    <div className="sw-field">
      <label htmlFor={id} className="sw-field-l">
        <span className="sw-mono">{name}</span>
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="sw-field-h">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="sw-err" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const describedBy = (b: Base) =>
  [b.hint ? `${b.id}-hint` : '', b.error ? `${b.id}-error` : ''].filter(Boolean).join(' ') || undefined;

function TextInput(
  b: Base & {
    value: string;
    onChange: (v: string) => void;
    inputMode?: 'numeric' | 'text';
    placeholder?: string;
    maxLength?: number;
  },
) {
  return (
    <input
      id={b.id}
      className="sw-input"
      value={b.value}
      onChange={(e) => b.onChange(e.target.value)}
      inputMode={b.inputMode}
      placeholder={b.placeholder}
      maxLength={b.maxLength ?? 200}
      autoComplete="off"
      spellCheck={false}
      aria-invalid={b.error ? true : undefined}
      aria-describedby={describedBy(b)}
    />
  );
}

export function IntEditor(b: Base & { value: string; onChange: (v: string) => void }) {
  return (
    <Shell {...b}>
      <TextInput {...b} inputMode="numeric" maxLength={12} />
    </Shell>
  );
}

export function IntArrayEditor(b: Base & { value: string; onChange: (v: string) => void }) {
  const parsed = parseIntList(b.value);
  return (
    <Shell {...b}>
      <TextInput {...b} placeholder="2, 7, 11, 15" />
      {parsed.ok && Array.isArray(parsed.value) && parsed.value.length > 0 ? (
        <span className="sw-preview" aria-hidden="true" data-testid={`${b.name}-preview`}>
          {parsed.value.map((v, i) => (
            <i key={i}>{String(v)}</i>
          ))}
        </span>
      ) : null}
    </Shell>
  );
}

export function StringEditor(b: Base & { value: string; onChange: (v: string) => void; maxLength?: number }) {
  return (
    <Shell {...b}>
      <TextInput {...b} maxLength={b.maxLength ?? 60} />
    </Shell>
  );
}

export function ListEditor(b: Base & { value: string; onChange: (v: string) => void }) {
  const parsed = parseIntList(b.value);
  return (
    <Shell {...b}>
      <TextInput {...b} placeholder="1, 2, 3" />
      {parsed.ok && Array.isArray(parsed.value) ? (
        <span className="sw-preview sw-preview-list" aria-hidden="true">
          {parsed.value.map((v, i) => (
            <span key={i}>
              <i>{String(v)}</i>→
            </span>
          ))}
          <span className="sw-null">null</span>
        </span>
      ) : null}
    </Shell>
  );
}

export function TreeEditor(b: Base & { value: string; onChange: (v: string) => void }) {
  const parsed = parseTree(b.value);
  const levels: Array<Array<number | null>> = [];
  if (parsed.ok && Array.isArray(parsed.value)) {
    const vals = parsed.value as Array<number | null>;
    for (let start = 0, size = 1; start < vals.length; start += size, size *= 2)
      levels.push(vals.slice(start, start + size));
  }
  return (
    <Shell {...b}>
      <TextInput {...b} placeholder="[5, 3, 8, null, 4]" />
      {levels.length ? (
        <span className="sw-preview sw-preview-tree" aria-hidden="true">
          {levels.map((lv, k) => (
            <span key={k}>
              {lv.map((v, i) => (
                <i key={i} data-null={v === null ? 'true' : undefined}>
                  {v === null ? '·' : String(v)}
                </i>
              ))}
            </span>
          ))}
        </span>
      ) : null}
    </Shell>
  );
}

export function PairsEditor(
  b: Base & { rows: Array<[string, string]>; onChange: (rows: Array<[string, string]>) => void; maxRows?: number },
) {
  const set = (r: number, c: 0 | 1, v: string) =>
    b.onChange(b.rows.map((row, k) => (k === r ? ((c === 0 ? [v, row[1]] : [row[0], v]) as [string, string]) : row)));
  return (
    <fieldset className="sw-field" aria-describedby={describedBy(b)} aria-invalid={b.error ? true : undefined}>
      <legend className="sw-field-l">
        <span className="sw-mono">{b.name}</span>
      </legend>
      {b.rows.length === 0 ? <p className="sw-field-h">No rows.</p> : null}
      {b.rows.map((row, r) => (
        <div key={r} className="sw-pairrow">
          <label className="sr-only" htmlFor={`${b.id}-${r}-0`}>{`${b.name} row ${r + 1}, first`}</label>
          <input
            id={`${b.id}-${r}-0`}
            className="sw-input"
            inputMode="numeric"
            value={row[0]}
            maxLength={6}
            onChange={(e) => set(r, 0, e.target.value)}
          />
          <label className="sr-only" htmlFor={`${b.id}-${r}-1`}>{`${b.name} row ${r + 1}, second`}</label>
          <input
            id={`${b.id}-${r}-1`}
            className="sw-input"
            inputMode="numeric"
            value={row[1]}
            maxLength={6}
            onChange={(e) => set(r, 1, e.target.value)}
          />
          <button
            type="button"
            className="sw-btn sw-sm sw-ghost"
            aria-label={`Remove row ${r + 1}`}
            onClick={() => b.onChange(b.rows.filter((_, k) => k !== r))}
          >
            Remove
          </button>
        </div>
      ))}
      <div>
        <button
          type="button"
          className="sw-btn sw-sm"
          disabled={b.maxRows !== undefined && b.rows.length >= b.maxRows}
          onClick={() => b.onChange([...b.rows, ['', '']])}
        >
          Add row
        </button>
      </div>
      {b.hint ? (
        <p id={`${b.id}-hint`} className="sw-field-h">
          {b.hint}
        </p>
      ) : null}
      {b.error ? (
        <p id={`${b.id}-error`} className="sw-err" role="alert">
          {b.error}
        </p>
      ) : null}
    </fieldset>
  );
}

export function GridEditor(
  b: Base & {
    cells: Array<Array<0 | 1>>;
    onChange: (cells: Array<Array<0 | 1>>) => void;
    maxRows?: number;
    maxCols?: number;
  },
) {
  const rows = b.cells.length;
  const cols = b.cells[0]?.length ?? 0;
  const maxR = b.maxRows ?? 8;
  const maxC = b.maxCols ?? 8;
  const resize = (r: number, c: number) =>
    b.onChange(Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => b.cells[i]?.[j] ?? 0)));
  const toggle = (i: number, j: number) =>
    b.onChange(b.cells.map((row, r) => (r === i ? row.map((v, c) => (c === j ? (v ? 0 : 1) : v)) : row)));
  return (
    <fieldset className="sw-field" aria-describedby={describedBy(b)} aria-invalid={b.error ? true : undefined}>
      <legend className="sw-field-l">
        <span className="sw-mono">{b.name}</span>
      </legend>
      <div className="sw-steppers">
        <span>Rows {rows}</span>
        <button
          type="button"
          className="sw-btn sw-sm"
          aria-label="Remove a row"
          disabled={rows <= 1}
          onClick={() => resize(rows - 1, cols)}
        >
          −
        </button>
        <button
          type="button"
          className="sw-btn sw-sm"
          aria-label="Add a row"
          disabled={rows >= maxR}
          onClick={() => resize(rows + 1, cols)}
        >
          +
        </button>
        <span>Columns {cols}</span>
        <button
          type="button"
          className="sw-btn sw-sm"
          aria-label="Remove a column"
          disabled={cols <= 1}
          onClick={() => resize(rows, cols - 1)}
        >
          −
        </button>
        <button
          type="button"
          className="sw-btn sw-sm"
          aria-label="Add a column"
          disabled={cols >= maxC}
          onClick={() => resize(rows, cols + 1)}
        >
          +
        </button>
      </div>
      <div className="sw-gridedit" style={{ gridTemplateColumns: `repeat(${cols}, 32px)` }}>
        {b.cells.map((row, i) =>
          row.map((v, j) => (
            <button
              key={`${i},${j}`}
              type="button"
              aria-pressed={v === 1}
              aria-label={`Row ${i + 1}, column ${j + 1}: ${v ? 'land' : 'water'}`}
              data-land={v ? 'true' : undefined}
              onClick={() => toggle(i, j)}
            >
              {v}
            </button>
          )),
        )}
      </div>
      {b.hint ? (
        <p id={`${b.id}-hint`} className="sw-field-h">
          {b.hint}
        </p>
      ) : null}
      {b.error ? (
        <p id={`${b.id}-error`} className="sw-err" role="alert">
          {b.error}
        </p>
      ) : null}
    </fieldset>
  );
}
