# Build plan

UI layer: yes (D-001). Endpoints: 4 (3 under `/api` + `/health`). Screens: 4 (Catalogue, Problem, About, Not found).
The API is a read-only content service; most of the work is the web visualization engine and 13 problems × 27
approaches × 3 languages of content, tracers and primitives.

## Slices in build order

| # | Slice | Command | What | Audit ids |
|---|---|---|---|---|
| 1 | scaffold | scaffold | API + Postgres + web skeleton, compose, CI, design-system kit, fonts | NFR-7, NFR-8, AC-6 (boot only) |
| 2 | content-api | slice | migrations, `content/` schema + validator, tokenizer, seeder, the 3 read routes, ETag/304, 404, health gating. Seeds `patterns.json` and P01 content | FR-53–FR-59, FR-45–FR-48, CT-4 (validator), CT-5–CT-8, EN-12, S-9, S-10, S-11, S-12, S-13 |
| 3 | engine | slice | `web/src/viz/engine/`: Frame/Effect/ExplainerFrame types, zod schemas for all 17 panel kinds, invariant checks (EN-1..EN-8, EN-11, EN-25), step-key checks (EN-13..EN-15), signature check (EN-26), player reducer (FR-24..FR-33), timing (FR-29, FR-31, VS-31), shared test helper | EN-1–EN-11, EN-13–EN-15, EN-22, EN-24, EN-25, EN-26, S-6, S-7 (framework; per-primitive schemas by their owners) |
| 4 | verifier | slice | `verifier/` image, runners for py/js/ts, `make verify`, wired into `make check` | EN-16, EN-23 (AC-2 closes at release once all 13 pass) |
| 5 | primitives-core | ui-slice | ArrayView, HashMapView, PairGridView, universal pieces (scenario strip, narration band, counter, result card, comparison bars, Variables), effect overlay (`fly`, `link`, `fold`), element states, pointer tags, motion tokens, reduced motion | VS-1–VS-3, VS-10, VS-11, VS-25, VS-27, VS-30–VS-34, VS-36, VS-50–VS-54, S-4, S-5 |
| 6 | p01-two-sum | slice (problem) | Two Sum tracers, explainer, reference, inputs, tests | P01, VS-40–VS-43, CT-1–CT-3, EN-17–EN-21 (P01 part) |
| 7 | catalogue | ui-slice | AppShell, footer, theme, storage wrapper, catalogue screen | FR-1–FR-6, FR-50–FR-52 |
| 8 | about | ui-slice | About + Not found screens | FR-43, FR-44, AC-10, S-1 |
| 9 | problem | ui-slice | Problem screen: Stage 1, Stage 2, player, code panel, Variables, Input panel + custom forms, reveal, deep links, copy link; Two Sum matching the prototype | FR-7–FR-42, FR-49, VS-35, VS-61, EC-1–EC-5, EC-8–EC-23, S-2, S-3, S-8 |
| 10 | redteam mid-way | redteam | | |
| 11-22 | p02 … p13 | slice (problem) | one per problem: content files, snippets ×3 languages, tracers, explainer, reference, inputs, tests, plus the primitives it owns (below) | P02–P13, VS-12–VS-24, VS-26 (owners below), VS-40–VS-43, CT-1–CT-3, EC-6, EC-7 per problem |
| 23 | visual-regression | ui-slice | EN-27 baselines, AC-9 prototype comparison, NFR-1 chunk check | EN-27, VS-55, VS-60, AC-9, NFR-1, EC-6 (all problems) |
| 24+ | hardening and release | edge-cases, security-audit, load-test, redteam, spec-audit, docs (+CT-9, CT-10), release | | NFR-2–NFR-6, NFR-7 (compose part; live domain = S-14, human P-2), AC-1–AC-5, AC-7, AC-8, CT-9, CT-10 |

### Problem slice ("slice (problem)") checklist

Each problem slice writes only its own folders plus the primitives it owns:
- `content/problems/<slug>/meta.json`, `summary.md`, `tests.json` (3 examples + ≥ 5 original edge cases),
  `<approach>.py|.js|.ts` with step markers (EN-16–EN-20).
- `web/src/viz/problems/<slug>/explainer.ts`, `<approach>.trace.ts`, `reference.ts`, `inputs.ts`, `<slug>.test.ts`.
- New primitives in `web/src/viz/primitives/<Name>View.tsx` + test, and their state schema in
  `web/src/viz/engine/schemas/<name>.ts` (schema files are per primitive, so no overlap; the orchestrator adds the
  line to `schemas/index.ts`).
- The orchestrator adds the problem to `web/src/viz/problems/index.ts` (lazy import map) and any new icon to
  `content/icons.json` + `Icon.tsx` before dispatch.
Tests: tracer vs reference on 3 examples + 200 seeded random inputs (EN-22); frame invariants (EN-25); explainer
checks (EN-8, EN-24); step keys (EN-13–EN-15); signature check (EN-26, 2+ approaches); `inputs.validate` rejects each
§9 guarantee with the exact message (EN-21); verifier passes for all three languages (EN-23); primitive component
tests (renders each state, empty outline VS-53, pointer bounds EN-11); a Playwright smoke that opens the problem,
reveals, plays to the end of each approach with no console errors and axe clean.

| Problem | Owns primitives | Uses |
|---|---|---|
| P02 valid-parentheses | StackView, StringView | |
| P03 best-time-to-buy-and-sell-stock | SeriesView | PairGridView |
| P05 search-in-rotated-sorted-array | — | ArrayView (+ `fold`) |
| P06 reverse-linked-list | LinkedListView, CallStackView | |
| P10 climbing-stairs | RecursionTreeView, DPTableView | |
| P04 longest-substring-… | — | StringView, HashMapView |
| P07 invert-binary-tree | TreeView, QueueView | CallStackView |
| P11 longest-common-subsequence | — | DPTableView, StringView |
| P12 merge-intervals | TimelineView | SeriesView |
| P13 top-k-frequent-elements | HeapView, BucketView | ArrayView, HashMapView |
| P08 number-of-islands | GridView | CallStackView, QueueView |
| P09 course-schedule | GraphView | QueueView, CallStackView |

## Test lists per non-problem slice

- **content-api**: `GET /api/patterns` 200 shape and order, only non-empty patterns, counts; `GET /api/problems`
  shape, FR-45 order, `scenarioTitle` = Example 1; `GET /api/problems/two-sum` exact shape (every field in
  docs/API.md), markers stripped, tokens classified, `steps` keys; unknown slug 404 exact body; malformed slug
  (`../x`, 81 chars, uppercase, `%00`) 404; ETag present, `If-None-Match` → 304 empty body, stale ETag → 200;
  `Cache-Control` exact; POST → 405; unknown route 404 shape; `/health` exact body; seeder: invalid content fails
  with file + field, unchanged hash skips, changed hash re-seeds, removed problem deleted, two concurrent seeders
  (advisory lock) end with one consistent state; summary > 600 rejected; two defaults rejected; 2 examples rejected;
  missing language rejected; tokenizer unit tests per language.
- **engine**: schema accepts valid / rejects invalid state per panel kind; invariant checker catches each EN-25
  violation; player reducer: play/pause/replay, step ends disabled, key-moment nav, hold 2.5× (FR-31), speed
  durations (FR-29, VS-31), reset rules (FR-33), language keeps frame; signature check flags a re-skin.
- **verifier**: a correct snippet passes; a deliberately wrong one fails (fixture under `verifier/test/`);
  `tsc --strict` error fails.
- **primitives-core / catalogue / about / problem**: per `harness/rules/ui.md`: loading/empty/error/success,
  keyboard, axe light+dark+375px, screenshots; problem: deep-link fallbacks (FR-49 each rule), reveal focus and
  live region, reduced motion instant, tab hidden pauses, copy link, hide solution, EC-2..EC-23 each an e2e or
  component test.

## Risks

- Volume: 13 problems × 27 approaches × 3 languages. Each problem slice is large; keep the shared engine strict so
  each problem is mostly content.
- Highlight drift between languages (Goal 4): step-key tests are the guard.
- Animation timing bugs (stacked `fly` chips, EC-16) only show in a browser: e2e with rapid key presses.
- Prototype match (AC-9) is subjective; pixel thresholds plus human review.
- Content quality (CT-2 scenarios must fit exactly; CT-6 originality) cannot be fully machine-checked.
- No user input reaches the server; the attack surface is the slug param, headers, CSP and custom input parsing.

## Parallel plan (MAX_PARALLEL=5)

| wave | item | command | depends on | writes |
|---|---|---|---|---|
| 1 | scaffold | scaffold | — | everything skeleton |
| 2 | content-api | slice | scaffold | src/content/, src/modules/catalog/, src/plugins/etag.ts, migrations/002_content.sql, test/content*.test.ts, test/catalog.test.ts, content/patterns.json, content/problems/two-sum/ |
| 2 | engine | slice | scaffold | web/src/viz/engine/ except schemas/<kind>.ts and schemas/index.ts |
| 2 | verifier | slice | scaffold | verifier/, Makefile.local |
| 3 | primitives-core | ui-slice | engine | web/src/viz/primitives/{ArrayView,HashMapView,PairGridView,overlay,universal}/, web/src/viz/engine/schemas/{array,hashmap,pairgrid}.ts |
| 3 | catalogue | ui-slice | content-api | web/src/pages/Catalogue*, web/src/hooks/useCatalog*, web/src/lib/storage.ts, web/src/components/{Footer,Shell}* , web/e2e/catalogue.spec.ts |
| 4 | p01-two-sum | slice (problem) | content-api, engine, primitives-core | web/src/viz/problems/two-sum/ (content already in wave 2; the Playwright smoke moves to the problem slice) |
| 4 | about | ui-slice | catalogue, primitives-core | web/src/pages/{About,NotFound}*, web/e2e/about.spec.ts |
| 5 | problem | ui-slice | primitives-core, p01-two-sum, catalogue | web/src/pages/Problem*, web/src/problem/, web/src/hooks/useProblem*, web/e2e/problem*.spec.ts |
| 6 | redteam mid-way | redteam | problem | redteam/, docs/REDTEAM.md |
| 7 | p02, p03, p05, p06, p10 | slice (problem) | problem | their own folders + owned primitives |
| 8 | p04, p07, p11, p12, p13 | slice (problem) | wave 7 owners | their own folders + owned primitives |
| 9 | p08, p09 | slice (problem) | p06, p07 | their own folders + owned primitives |
| 10 | visual-regression | ui-slice | all problems | web/e2e/visual/, web/e2e/__screenshots__/, scripts-free perf helpers in web/e2e/perf/ |
| 11 | edge-cases, security-audit | (test-only) | all | test/, web/e2e/ new files |

Shared files the orchestrator owns: `src/app.ts`, `src/config.ts`, `src/plugins/*` (except etag in wave 2),
`web/src/router.tsx`, `web/src/viz/problems/index.ts`, `web/src/viz/engine/schemas/index.ts`,
`web/src/components/ui/Icon.tsx`, `content/icons.json`, `docs/*`.

## Trap list

| Trap | SPEC line |
|---|---|
| 404 body is exactly `{"error":"not_found","message":"Problem not found"}` | 220 |
| `Cache-Control: public, max-age=300` exactly; `ETag` from content hash; `If-None-Match` → 304 | 221 |
| `/health` body exactly `{"status":"ok"}` and only after seeding | 186, 478, 673 |
| `/api/problems` `pattern` is the pattern slug (D-022); `/api/problems/:slug` `pattern` is `{slug,name}` | 184, 192 |
| `/api/patterns` lists only patterns with problems | 183 |
| `scenarioTitle` is Example 1's | 184 |
| Token classes exactly `kw num str com id punct ws` | 222 |
| Exactly 3 examples, 1-3 approaches, one default, exactly 3 languages | 166-168 |
| Summary ≤ 600, hint ≤ 160, insight ≤ 220, watchOut ≤ 140, narration ≤ 140, key moment ≤ 30, scenario title ≤ 40, names ≤ 12 | 95, 109, 116, 156, 334, 436-450 |
| Speed 1× = 900 ms per frame; frame interval and motion durations scale ×1.6 / ×1 / ×0.5 / ×0.25 at 0.5× / 1× / 2× / 4× (D-023) | 130, 292 |
| Key-moment hold = 2.5× frame duration | 133 |
| Explainer 6-20 frames; trace ≤ 2,000 frames; "too large" message text exact | 103, 151, 353 |
| Explainer autoplay after 400 ms, once per problem per browser; reduced motion never autoplays | 105, 297 |
| Deep link fallbacks: unknown `approach` → default; unknown `lang` → stored else Python; `ex` outside 1-3 → 1; `frame` < 0 or non-integer → 0; past end → last; invalid `in` → Example 1 + exact notice; `view=solution` → Stage 2 + remembered; missing/unknown `view` → Stage 2 only if revealed | 170-171 |
| URL updated with `replaceState`; frame only via Copy link | 172 |
| Language tabs fixed order Python, JavaScript, TypeScript; default stored else Python | 141 |
| Custom inputs have no scenario | 152 |
| Cells 52px desktop / 38px mobile; nodes 40px; values 17px / 15px | 309 |
| Layout breakpoints 900px and 640px | 92, 113 |
| Catalogue search 0-60 chars, trimmed, case-insensitive, title or number | 82 |
| Comparison: time rule "Same answer, more work"; equal-time approaches compare peak memory (D-025; P06 keeps "Same answer, more work", P11 "Same answer, less memory") | 119, 560, 626 |
| P13 tie rule message "The top k values must be clear: no tie at position k" | 657 |
| P01 "Input must have exactly one pair that adds up to the target" | 500 |
| P05 "Values must be distinct and form a sorted list rotated once" | 552 |
| P02 "Use only the characters ( ) [ ] { }" | 513 |
| P12 touching intervals merge; event-count: starts before ends at the same point | 637, 639 |
| P10 n 1-8 for every approach | 618 |
| Footer text exact | 77 |
| Catalogue description exact "13 interview problems, explained step by step." | 81 |

## CR integration

### CR-5 (docs/CHANGE-REQUESTS.md) — 2026-12-08

Every slice CR-5 touches is built (✅ on main): content for P02, P06, P07, P08, P09, P11, P12; the Problem screen
player; About; the app shell footer; CI. No new slice, no migration, no API change (content re-seeds on its new
hash). Retrofit, in the order done:

1. Content: new example/test inputs, scenarios and narration (`content/problems/*`), verifier green (`make verify`).
2. Unit tests that copied the old examples re-derived from the traces; S26 watch-out hashes re-taken.
3. e2e and unit custom inputs that were LeetCode examples replaced; `int[]` placeholder changed.
4. Player help panel (`web/src/problem/PlayerHelp.tsx`, kit `Dialog size="lg"`), About and footer.
5. EN-27 baselines regenerated in the pinned image (`make visual UPDATE=1`), AC-9 re-measured.
6. CI `fresh-clone` job, `docker-compose.prod.yml`, `docs/DEPLOY.md`.

Checklist:

- [x] CR-5.1 Four named examples original — content/problems — test web/src/viz/problems/*/<slug>.test.ts "passes every engine check on the examples" + `make verify`
- [x] CR-5.2 Sweep, matches replaced and listed (D-052) — content, e2e, unit — test e2e/problems-smoke.spec.ts custom runs, Problem.test.tsx "runs a valid input"
- [x] CR-5.3 Two-sentence build note + repo link — About — test About.test.tsx "says how Stepwise was built in two sentences"
- [x] CR-5.4 "Not affiliated with LeetCode." in Credits — About — test About.test.tsx "says plainly"
- [x] CR-5.5 Footer link to zilpelwar.com — AppLayout — test AppLayout.test.tsx "links the author's other apps"
- [x] CR-5.6 Help panel from "?" on the player; About pointer — Problem player, About — test PlayerHelp.test.tsx, e2e/problem-player.spec.ts "the "?" on the player opens the help panel"
- [ ] CR-5.7 `make fresh-clone` in CI on a normal runner — CI — job `fresh-clone` (ticks when it passes on the PR)
- [x] CR-5.8 Host-proxy steps + loopback-only 8080 — docs/DEPLOY.md, docker-compose.prod.yml — CI job `fresh-clone` "Production ports" step; sandbox check D-054
- [x] CR-5.9 Spec audit counts updated — docs/SPEC-AUDIT.md — `make spec-audit`
