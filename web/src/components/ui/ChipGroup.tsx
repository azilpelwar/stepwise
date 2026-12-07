import { useId } from 'react';

/**
 * Single-choice filter chips (pill shape). Each chip is a toggle button with `aria-pressed`; the group has a
 * visible label like every form control. Selected: accent-soft fill + accent border, plus the pressed state for
 * assistive tech, so the choice is never conveyed by colour alone.
 */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <span id={id} className="block text-[13px] font-medium text-ds-muted">
        {label}
      </span>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(o.value)}
              className={`rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors duration-200 ${
                on
                  ? 'border-ds-accent-border bg-ds-accent-soft text-ds-accent-text'
                  : 'border-ds-border bg-ds-canvas text-ds-muted hover:border-ds-border-strong hover:text-ds-text'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
