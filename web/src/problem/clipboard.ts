/** Clipboard with the EC-15 fallback: callers select the text and show "Press Ctrl+C to copy" on false. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const COPY_FALLBACK = 'Press Ctrl+C to copy';

/** Selects the text content of an element (the code lines) so Ctrl+C copies it. */
export function selectContents(el: Element | null): void {
  if (!el || typeof window.getSelection !== 'function') return;
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  sel.removeAllRanges();
  sel.addRange(range);
}
