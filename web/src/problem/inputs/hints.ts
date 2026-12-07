/** Range hints shown under the custom-input editors (FR-40). */
import type { FieldLimits } from '@/viz/problems/types';

export function rangeHint(l: FieldLimits | undefined, kind: 'int' | 'list' | 'string' | 'tree'): string | undefined {
  if (!l) return undefined;
  const range = l.min !== undefined && l.max !== undefined ? `${l.min} to ${l.max}`.replace(/-/g, '−') : '';
  const len = l.minLength !== undefined && l.maxLength !== undefined ? `${l.minLength}–${l.maxLength}` : '';
  if (kind === 'int') return range ? `A whole number from ${range}.` : undefined;
  if (kind === 'string')
    return (
      [len ? `${len} characters` : '', l.chars ? `from ${[...l.chars].join(' ')}` : ''].filter(Boolean).join(' ') + '.'
    );
  const what = kind === 'tree' ? 'nodes' : 'numbers';
  return (
    [len ? `${len} ${what}` : '', range ? `each ${range}` : ''].filter(Boolean).join(', ') + (len || range ? '.' : '')
  );
}
