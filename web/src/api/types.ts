/**
 * Request and response types copied from docs/API.md (same field names). The UI never invents fields.
 */

/** Every error response (FR-57, D-003). */
export interface ApiErrorBody {
  error: string;
  message: string;
}

/** `GET /health` (not under /api). */
export interface HealthResponse {
  status: 'ok';
}

export type Difficulty = 'easy' | 'medium' | 'hard';

/** `GET /api/patterns` item (FR-53). */
export interface Pattern {
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  problemCount: number;
}

/** `GET /api/problems` item (FR-54). `pattern` is the pattern slug (D-022). */
export interface ProblemListItem {
  /** Stepwise's short, permanent problem id: the page is /p/<id> (D-057). */
  id: number;
  slug: string;
  lcNumber: number;
  title: string;
  difficulty: Difficulty;
  pattern: string;
  sortOrder: number;
  approachCount: number;
  scenarioTitle: string;
}

export type TokenType = 'kw' | 'num' | 'str' | 'com' | 'id' | 'punct' | 'ws';

export interface Token {
  t: TokenType;
  v: string;
}

export interface SnippetLine {
  tokens: Token[];
  steps: string[];
}

export interface CollapsedBlock {
  lines: SnippetLine[];
}

export interface Snippet {
  lines: SnippetLine[];
  helpers: CollapsedBlock | null;
  definitions: CollapsedBlock | null;
}

export type SnippetLanguage = 'python' | 'javascript' | 'typescript';

export interface Approach {
  key: string;
  name: string;
  isDefault: boolean;
  insight: string;
  time: string;
  space: string;
  timeWhy: string;
  spaceWhy: string;
  snippets: Record<SnippetLanguage, Snippet>;
}

export interface IoField {
  name: string;
  type: string;
  description: string;
}

export interface Scenario {
  icon: string;
  title: string;
  story: string;
  /** Per input field: an array (per index) or an object (per key). */
  names?: Record<string, string[] | Record<string, string>>;
  mapping: [string, string][];
  narration: { goal: string; answer: string; watchOut: string };
}

export interface Example {
  idx: 1 | 2 | 3;
  label: string;
  input: Record<string, unknown>;
  expected: unknown;
  scenario: Scenario;
}

/** `GET /api/problems/:ref` (FR-55), `:ref` = id or slug (D-057). */
export interface ProblemDetail {
  /** Stepwise's short, permanent problem id (D-057). */
  id: number;
  slug: string;
  lcNumber: number;
  title: string;
  difficulty: Difficulty;
  pattern: { slug: string; name: string };
  leetcodeUrl: string;
  summary: string;
  hint: string;
  watchOut: string | null;
  io: { inputs: IoField[]; output: { type: string; description: string } };
  constraints: string[];
  examples: Example[];
  approaches: Approach[];
}
