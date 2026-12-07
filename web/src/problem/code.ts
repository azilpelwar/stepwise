/** Plain-text helpers for the code panel (FR-36, FR-37). */
import type { Snippet, SnippetLanguage, SnippetLine } from '@/api/types';

export const LANGUAGE_TABS: ReadonlyArray<[SnippetLanguage, string]> = [
  ['python', 'Python'],
  ['javascript', 'JavaScript'],
  ['typescript', 'TypeScript'],
];

export function lineText(line: SnippetLine): string {
  return line.tokens.map((t) => t.v).join('');
}

/** The code as plain text: definitions and helpers first (so it runs), then the solution. */
export function snippetText(s: Snippet): string {
  const blocks = [s.definitions?.lines, s.helpers?.lines, s.lines].filter(
    (b): b is SnippetLine[] => !!b && b.length > 0,
  );
  return blocks.map((b) => b.map(lineText).join('\n')).join('\n\n');
}
