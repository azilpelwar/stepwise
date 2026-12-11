# Content format

`content/` is the source of truth for every problem (SPEC §8.4, D-005). The API validates it at startup with zod
(`src/content/schema.ts`, `src/content/load.ts`), tokenizes the code (`src/content/tokenize.ts`) and seeds Postgres
(`src/content/seed.ts`). Any problem stops startup with one line per issue:

```
content/problems/two-sum/meta.json: examples.0.scenario.title: must be at most 40 characters
```

Lengths are counted in Unicode code points. Strings must not be empty or start/end with whitespace. Unknown keys
are rejected (strict objects).

```
content/
  icons.json                 # { "icons": ["gift", ...] }: scenario icon names (orchestrator-owned)
  patterns.json              # { "patterns": [{ slug, name, description, sortOrder }] }
  problems/<slug>/           # <slug> = the LeetCode slug, ^[a-z0-9-]+$, ≤ 80 chars (CT-8, D-020)
    meta.json  summary.md  tests.json
    <approach>.py  <approach>.js  <approach>.ts   # one trio per approach key, nothing else
```

## patterns.json

| Field | Rule |
|---|---|
| `slug` | `^[a-z0-9-]+$`, unique |
| `name` | ≤ 60 |
| `description` | one sentence, ≤ 200 |
| `sortOrder` | integer ≥ 1, unique |

## problem-ids.json

The append-only ledger of every problem id ever assigned (D-057): `{ "problems": [{ "id": 1, "slug": "two-sum" }, …] }`.
Never edit or remove an entry, also when a problem is deleted. Loading fails when a problem's `id` is not in the
ledger under its slug, when a slug's id changed, or when an id is listed twice. Problem directory names must contain
a letter (an all-digit `/p/<ref>` is always an id).

## summary.md

Plain text (trimmed), 1–600 characters (FR-8). `` `code` `` in backticks marks identifiers; nothing else is markup,
and the web renders it as text (NFR-5).

## meta.json

| Field | Rule |
|---|---|
| `id` | Stepwise's permanent problem id, 1-9999 (D-057): the page is `/p/<id>`. Never change or reuse one. A new problem takes the next unused number and gets a line in `content/problem-ids.json` |
| `lcNumber` | integer ≥ 1, unique across problems |
| `title` | ≤ 100, as on leetcode.com (CT-8) |
| `difficulty` | `easy` \| `medium` \| `hard` |
| `pattern` | a slug from patterns.json |
| `sortOrder` | integer ≥ 1, unique within the pattern |
| `hint` | ≤ 160 (CT-7: no algorithm or data-structure names) |
| `watchOut` | ≤ 140, or `null` / absent |
| `io.inputs[]` | 1–6 of `{ name, type, description }`: `name` an identifier (unique), `type` one of `int`, `int[]`, `string`, `int[][]`, `grid`, `tree`, `list` (the §7.5 editors), `description` ≤ 140 |
| `io.output` | `{ type, description }`: `type` one of `int`, `int[]`, `int[][]`, `string`, `bool`, `list`, `tree`; `description` ≤ 140 |
| `constraints[]` | 1–10 strings, ≤ 200 each |
| `approaches[]` | 1–3, in display order; exactly one `isDefault: true`; unique keys |
| `approaches[].key` | `^[a-z0-9-]+$`, ≤ 40; names the code files |
| `approaches[].name` | ≤ 40 |
| `approaches[].insight` | ≤ 220 (FR-20) |
| `approaches[].time`, `.space` | ≤ 30, e.g. `O(n)` |
| `approaches[].timeWhy`, `.spaceWhy` | ≤ 160 each |
| `examples[]` | exactly 3 (FR-48) |
| `examples[].label` | `Example 1`, `Example 2`, then `Example 3` or `Edge: <edge>` (edge ≤ 40) |
| `examples[].input` | object whose keys are exactly the `io.inputs` names |
| `examples[].expected` | any JSON |
| `examples[].scenario` | see below |

### Scenario (§8.3)

| Field | Rule |
|---|---|
| `icon` | a name in `content/icons.json` |
| `title` | ≤ 40, sentence case |
| `story` | ≤ 140, one sentence |
| `names` | optional. `{ <input name>: string[] }`: one name per element of that input (array length, or string length), or `{ <input name>: { <value>: name } }` (by value: every key must be a value present in that input, e.g. `"4"` for `nums=[4,1]`, or a character of a string input). Every name ≤ 12 |
| `mapping` | 2–4 rows `[from, meaning]`; `from` is an input name or `"answer"` (≤ 30), meaning ≤ 60 |
| `narration` | `{ goal, answer, watchOut? }`, each ≤ 140 |

## tests.json

```json
{
  "function": "twoSum",
  "cases": [
    { "input": { "nums": [3, 8, 11, 5], "target": 13 }, "expected": [1, 3], "anyOrder": true }
  ]
}
```

| Field | Rule |
|---|---|
| `function` | the method/function name every code file declares (checked against the signature, below) |
| `cases` | ≥ 8; must include each of the 3 examples (same `input` and `expected`) plus ≥ 5 original edge cases |
| `cases[].input` | keys exactly the `io.inputs` names; **arguments are passed in `io.inputs` order** (meta.json), not object-key order |
| `cases[].expected` | the return value as JSON |
| `cases[].anyOrder` | optional, default `false`. When `true` and both values are arrays, compare as multisets (sort a copy of each by canonical JSON, then deep-equal) |

How a runner calls each language (EN-23):

- **Python 3.12**: prepend `from typing import *` (LeetCode does; snippets use `List[int]`, `Optional[...]` without
  importing them) and any helpers/definitions the file holds, then `Solution().<function>(*args)`.
- **JavaScript (Node 22)**: the file declares `var <function> = function(...) {...};`; call `<function>(...args)`.
- **TypeScript 5**: the file declares `function <function>(...): T {...}`; compile with `tsc --strict`, then call it.
- Comparison is deep JSON equality (`anyOrder` as above). Linked lists and trees, when a later problem needs them,
  are given in LeetCode's array form in `tests.json`; the runner converts with the problem's definitions.

Step markers are comments in every language, so files run unchanged.

## Code files

One file per approach and language: `<key>.py`, `<key>.js`, `<key>.ts`. A missing file or a file whose stem is not
an approach key fails validation.

**Style (EN-16–EN-20).** Python `class Solution:` with `def <function>(self, ...)` and type hints; JavaScript
`var <function> = function(...) {` at the start of a line; TypeScript `function <function>(...): T {` at the start
of a line, no `any`, passes `tsc --strict`. Same algorithm, variable names and line structure in all three; JS and TS
differ only in type annotations. Four-space indentation. At most one short comment per 10 lines.

**Step markers (§7.3, EN-12).** At the end of a line, after the code:

```
need = target - num  #@ compute-need          # Python
const need = target - num;  //@ compute-need  // JavaScript / TypeScript
for (...) {  //@ loop, lookup                 // several keys, comma separated
```

- Keys match `^[a-z0-9-]+$`; a key may tag several lines.
- The marker and the whitespace before it are removed; keys go to the line's `steps` (`[]` when none).
- A marker on a line with no code is an error. `#@` / `//@` inside a string literal (also a multi-line one: Python
  triple quotes, JS/TS template literals) is not a marker.
- Every file has `init` and `return` (EN-14), and the set of keys is identical in all three languages of an approach.
  Keys inside `helpers` / `definitions` regions do not count for either check.
- The loader (`src/content/tokenize.ts`) and the engine checks (`web/src/viz/engine/snippets.ts`) apply the same rules
  (parity table: `web/src/viz/engine/__fixtures__/snippet-parity.json`).

**Collapsed blocks (EN-18, EN-20).** Lines between region markers become a separate block, and the marker lines are
dropped:

```
#region helpers        //#region helpers
...                    ...
#endregion             //#endregion
```

Use `helpers` (e.g. the JS/TS `MinHeap`) or `definitions` (`ListNode`, `TreeNode`); each at most once, not nested.

**Tokens (FR-59).** Each line is `{ "tokens": [{ "t": <class>, "v": <text> }], "steps": [...] }`; joining the `v`s
gives the line without its marker. Classes: `kw` (language keyword; TS also its type keywords such as `number`),
`num`, `str` (whole literal incl. Python prefixes, template literals), `com`, `id`, `punct` (multi-character
operators such as `===` and `=>` are one token), `ws`.

API shape per language: `{ "lines": [...], "helpers": { "lines": [...] } | null, "definitions": { "lines": [...] } | null }`.

## Seeding (CT-5)

`server.ts`: migrate → validate content → seed → listen (D-010). The seeder runs in one transaction under
`pg_advisory_xact_lock`, skips when the bundle hash equals `content_state.content_hash`, upserts patterns, deletes
problems that are no longer in `content/` (children cascade) and patterns that are no longer in patterns.json, and
rewrites only problems whose hash changed. Each problem's hash (sha256 of its normalized content, including its
pattern name and the content-format version) is its `ETag`.
