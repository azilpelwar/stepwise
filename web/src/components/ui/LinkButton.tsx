import type { ReactNode } from 'react';
import { Link } from 'react-router';

const variants = {
  primary: 'bg-ds-accent text-white hover:bg-ds-accent-hover',
  secondary: 'border border-ds-border bg-transparent text-ds-text hover:border-ds-border-strong hover:bg-ds-canvas',
} as const;

/** A navigation link that looks like a `Button` (md size). Use when the action goes to another route. */
export function LinkButton({
  to,
  variant = 'primary',
  children,
  ...rest
}: {
  to: string;
  variant?: keyof typeof variants;
  children: ReactNode;
  'aria-describedby'?: string;
}) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center justify-center gap-2 rounded-ds px-5 py-2.5 text-[15px] font-medium transition-colors duration-200 ${variants[variant]}`}
      {...rest}
    >
      {children}
    </Link>
  );
}
