# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [Semantic Versioning](https://semver.org/). Change requests after 0.1.0 are CR-1 onward.

## [Unreleased]

### Changed

- Problem pages have short, permanent addresses: `/p/4` instead of
  `/p/longest-substring-without-repeating-characters` (D-057). Each problem's id is stored in its `meta.json` and
  guarded by the append-only ledger `content/problem-ids.json`; old slug links still open and move to `/p/<id>`.
  API: `id` added to `GET /api/problems` items and `GET /api/problems/:ref`, which now accepts the id or the slug
  (backward compatible). Migration `003_problem_public_id.sql` adds `problems.public_id` (it empties the content
  cache tables; the seeder refills them at startup). Saved bookmarks and progress are unaffected.

- Theme always follows the OS light/dark setting and updates live when it changes. The manual theme toggle and
  the saved `theme` preference are removed; an old saved value is cleared on load (D-056, changes FR-52). No API change.

### Added

- Live site on GitHub Pages at stepwise.zilpelwar.com (D-055): `.github/workflows/pages.yml` deploys on every merge
  to `main` and from "Run workflow". It boots the real stack, saves the API's answers as JSON
  (`deploy/pages-snapshot.mjs`) and publishes the static web build (`VITE_STATIC_API=1`: `/api/<path>.json`, CSP as
  a meta tag, `404.html` for deep links). Docker and dev builds unchanged; no migration, no API change.

- **CR-5** Player help panel: a "?" button after the step count opens the shortcuts table and the colour/mark legend
  (moved from About). Footer adds "More apps by Ankur Zilpelwar: zilpelwar.com". About gets back a two-sentence "How
  Stepwise was built" with a link to the repository, and Credits opens with "Not affiliated with LeetCode." (D-053).
- **CR-5** CI job `fresh-clone` runs `make fresh-clone` on a normal runner and checks the production ports;
  `docker-compose.prod.yml` publishes nginx on `127.0.0.1:8080` only and hides the API port; `docs/DEPLOY.md` has the
  host-proxy steps for stepwise.zilpelwar.com with `HOST_PROXY_CIDR` (D-054).

### Changed

- **CR-5** Example and test inputs that matched LeetCode's published examples, or were one element off, are replaced
  with original values that teach the same thing: Invert Binary Tree Example 2, Course Schedule Example 1 (and two
  tests), Number of Islands Example 1, Valid Parentheses Example 2 (and the watch-out text), Reverse Linked List
  Example 1, Longest Common Subsequence's edge example, Merge Intervals Example 2 (and one test), plus the custom
  inputs in the e2e and unit tests and the `int[]` placeholder (full list: D-052). Scenarios and narration follow
  the new values; EN-27 baselines regenerated in the pinned image. No migration, no API change: the content is
  re-seeded on start because its hash changes.

- **CI** runs e2e in the pinned Playwright Docker image (`docker-compose.e2e.yml`), split across five parallel
  jobs, and no longer re-runs on the merge to main; EN-27 baselines regenerated in that image, so CI is green again.
  `make visual` now runs in the same image; `make check` no longer includes the visual project (D-051).
- **CR-1** Stage 1 explainer plays slower: each frame stays up long enough to read its narration (2.4–6 s instead of
  0.9 s) and its motions run at the 0.5× durations (D-047). Stage 2 timing unchanged. No migration, no API change.
- **CR-3** Primary buttons ("Reveal solution", Play, kit primary `Button`/`LinkButton`) darken to the new
  `--ds-accent-hover` on hover instead of turning grey with unreadable text; pressed buttons keep their fill on
  hover (D-049).
- **CR-4** The top-left brand links to the home page; the catalogue's Continue hint reads "Last opened: <title>"
  (D-050).

### Removed

- **CR-2** The About page's "How Stepwise was built" section (FR-44, AC-10), with its `VITE_REPO_URL` and
  `docs/auto` build config (D-048). No migration, no API change.

## [0.1.0] - 2026-12-07

First release candidate, built in auto mode from `SPEC.md` v2.0 (steps S01-S30 in `docs/auto/RUN.md`). Not yet
deployed to stepwise.zilpelwar.com (S-14). Migrations: `001_init.sql`, `002_content.sql`. No breaking changes (first
release).

### Added

- **13 problems** across 8 patterns, each with every approach from SPEC §9, three examples with real-world scenarios
  (title, story, names, mapping, narration), hints, constraints and code in Python, JavaScript and TypeScript:
  Two Sum, Valid Parentheses, Best Time to Buy and Sell Stock, Longest Substring Without Repeating Characters,
  Search in Rotated Sorted Array, Reverse Linked List, Invert Binary Tree, Number of Islands, Course Schedule,
  Climbing Stairs, Longest Common Subsequence, Merge Intervals, Top K Frequent Elements. Content lives in `content/`
  (`docs/CONTENT-FORMAT.md`).
- **Read-only API** (Fastify 5, Postgres 16): `GET /api/patterns`, `GET /api/problems`, `GET /api/problems/:slug`,
  `GET /health`. Content is validated, tokenized and seeded into Postgres at startup in one transaction under an
  advisory lock (re-seeds only on a content hash change). Strong ETags with 304, `Cache-Control: public,
  max-age=300`, the spec's flat `{ error, message }` error shape, 405 for other methods (`docs/API.md`).
- **Visualization engine** (`web/src/viz/`): pure frame model with zod schemas per panel, trace and explainer
  invariant checks (step-key consistency across languages, signatures differ between approaches, comparison key
  moments), player reducer with speeds, and one React primitive per panel kind (array, string, hash map, pair grid,
  stack, series, linked list, call stack, recursion tree, DP table, tree, queue, grid, graph, timeline, heap, bucket)
  plus the `fly`, `link`, `fold` effect overlay. Every problem is checked on its examples and 200 seeded random
  inputs.
- **Web UI** (React 19, Vite, Tailwind, harness design system): Catalogue with search and filters mirrored to the URL,
  progress and bookmarks in localStorage; Problem screen with Stage 1 (summary, IO, examples, explainer, locked
  solution, hint) and Stage 2 (visualization, code with step highlighting, Variables, custom input, complexity,
  comparison bars) and the reveal transition; About with "How Stepwise was built"; Not found; deep links;
  light and dark themes; keyboard shortcuts; works at 375px; axe clean.
- **Verifier image** (`verifier/`, `make verify`): runs every `tests.json` case against every approach in all three
  languages, with `tsc --strict` on the TypeScript.
- **Quality gates**: Vitest API tests on real Postgres, component tests, Playwright e2e with axe, EN-27 visual
  regression baselines and the AC-9 prototype comparison (`make visual`), NFR-1 timings (`make perf`), k6 load test
  with integrity checks (`make load`), black-box red team (`make redteam`), spec audit (`make spec-audit`).
- **Hardening**: helmet with a strict CSP (no `'unsafe-inline'`) on the API and nginx, rate limiting (300/min per
  client), request ids, pino redaction, 100 kB body limit, bad URL rewriting to the API's 404 shape, pre-tokenized
  code rendered as text, defensive parsing of deep links and localStorage.
- **Docs**: README, `docs/API.md`, `docs/ARCHITECTURE.md`, `docs/SCREENS.md`, `docs/design/README.md` (CT-9),
  `docs/DECISIONS.md` (D-001 to D-045), `docs/SPEC-AUDIT.md`, `docs/REDTEAM.md`.

### Changed (S28 final red team)

- `/health` now has its own per-client rate-limit bucket (same size), so using up the `/api` budget never turns
  health checks into 429 (RT-9).
- nginx trusts `X-Forwarded-For` only from the host reverse proxy (`HOST_PROXY_CIDR`, default `172.30.240.1/32`;
  `web/nginx.conf` is now an envsubst template), so each visitor behind the proxy gets their own rate-limit bucket.
  **Deployment requirement:** keep port 8080 reachable only through that proxy (D-045).
- nginx request-line buffers raised to 12 KB, so over-long slugs reach the app and get the JSON 404; only longer URLs
  get nginx's 414.
- Red team: FR-46 approach-order probe added; the boot probe runs on its own compose project (`stepwise-rt`) so it
  never wipes the dev database.

### Fixed (S29 spec audit)

- VS-30: 41 of 66 visualization CSS transition parts and 2 overlay animations (link dot, fly-target appear) fell back
  to the default `ease`/`linear`; all now use `cubic-bezier(0.2, 0, 0, 1)`, guarded by `easing-css.test.ts` and
  `EffectOverlay.test.tsx`.
- Added e2e coverage for FR-4 (pattern, difficulty and search filters on all 13 real problems) and FR-51 (the app
  works fully without localStorage).

### Known gaps

See README "Known limitations" and `./scripts/spec-audit.sh --gaps`.
