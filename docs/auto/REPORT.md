# Auto-mode report

Run: `auto/20261207-022243`, from `main` (d119591), 2026-12-07. Orchestrator: Claude Code `/autopilot`.

## Not delivered

16 of 204 spec items are not verified on real data. None is accepted by a human yet.

```
GAP       fixture-only  EC-21      SPEC.md:697      Problem without watchOut → three chapters, three markers.
GAP       missing       S-14       SPEC.md:672      Served at stepwise.zilpelwar.com behind the host reverse proxy (live domain part of NFR-7)
GAP       partial       AC-9       SPEC.md:711      Two Sum matches the prototype (VS-60) at 1280px and 390px in both themes.
GAP       partial       CT-2       SPEC.md:455      The scenario must be one where this exact problem, with these exact inputs, is a reasonable way to model th...
GAP       partial       CT-3       SPEC.md:456      Edge-case examples use their scenario to explain the edge (e.g. "Ana's 4 hours + Ana's 4 hours = 8, but one...
GAP       partial       CT-4       SPEC.md:457      Names are original, plain, ≤ 12 characters, and contain no brands or real people.
GAP       partial       CT-6       SPEC.md:479      Summaries, examples, scenarios and tests are original; never LeetCode's text or example values.
GAP       partial       CT-7       SPEC.md:480      Hints point at the idea without naming the algorithm or data structure.
GAP       partial       CT-8       SPEC.md:481      Titles and numbers match leetcode.com; leetcodeUrl = https://leetcode.com/problems/<lc-slug>/.
GAP       partial       EC-9       SPEC.md:685      Trace > 2,000 frames → "too large to animate", no run.
GAP       partial       NFR-1      SPEC.md:666      Performance: catalogue interactive < 2 s on a mid-range phone over 4G; problem first frame < 1.5 s after th...
GAP       partial       NFR-8      SPEC.md:673      Runtime profile: API on port 3000, web on port 8080, GET /health → 200 {"status":"ok"} within 180 seconds o...
GAP       partial       P11        SPEC.md:620      · Longest Common Subsequence (#1143) · Medium · Dynamic Programming
GAP       partial       VS-60      SPEC.md:661      docs/design/prototype-two-sum.html is the approved look and feel: layout, spacing, type, colours, cell size...
GAP       worked-around AC-6       SPEC.md:708      A fresh clone serves the catalogue on 8080 and /health returns {"status":"ok"} within 180 s.
GAP       worked-around NFR-7      SPEC.md:672      Deployment: docker compose up --build starts db, app and web from a fresh clone with no manual steps; serve...
```

Counts: 188 delivered · 12 partial · 2 worked-around · 1 fixture-only · 1 missing.

What would close each group:
- **AC-6, NFR-7, NFR-8 (fresh Docker build, B-1):** `npm ci` cannot run inside `docker build` in this sandbox
  (TLS proxy). Images were built from host output. Run `make fresh-clone` once on a normal machine or in CI.
- **S-14 (live domain):** deploy behind the host reverse proxy and set `HOST_PROXY_CIDR` (D-045). Human step.
- **AC-9, VS-60:** sign off `.harness/screenshots/ac9/` (D-024, D-042). 1280: 0.004–0.011 (meets 0.05). 390 Stage 2:
  0.061–0.066, caused by the fixed one-row player bar VS-61 requires.
- **CT-2, CT-3, CT-4, CT-6, CT-7, CT-8:** a person reads the scenarios, names, hints and originality; compare
  titles/numbers with leetcode.com.
- **NFR-1:** measure on a real mid-range phone over 4G (`make perf` emulation passes all budgets).
- **P11:** look at the two-row exit animation in a browser (unit-tested).
- **EC-9, EC-21:** unreachable with published content (no input exceeds 2,000 frames; every problem has a watchOut).
  Accept as gaps or add content that triggers them.

## What was built

Stepwise, a visual LeetCode explainer: 13 problems, each with an animated explainer (Stage 1) and a bespoke
animation per approach (Stage 2) with step-synced code in Python, JavaScript and TypeScript, real-world scenarios
and custom input. Read-only Fastify + Postgres content API, React + Vite web app on nginx, a viz engine with
schema-checked frames, a verifier that runs every snippet in all three languages, and docs (README, API,
ARCHITECTURE, SCREENS, CONTENT-FORMAT, design notes, CHANGELOG).

## Review these first

1. 🔴 Security and proxy setup (D-038, D-041, D-045): nginx trusts X-Forwarded-For only from `HOST_PROXY_CIDR`
   (default the compose gateway). Port 8080 must be reachable only through the host proxy (firewall or loopback).
2. D-026 / D-043: 429 and 5xx send `Cache-Control: no-store`, a deliberate departure from FR-58's literal text.
3. Accepted risks in docs/REDTEAM.md A-1..A-6 (nginx 400 for traversal deep links, per-instance limiter, >12 KB
   URLs get nginx's 414 HTML, cacheable 405).
4. Spec interpretations where §9 was silent: EN-21 validation messages (D-039..D-041), comparison-bar units (D-025,
   D-040, D-041), P08 grid as row strings (D-041), P07/P09 example values copied verbatim from §9 though they look
   like LeetCode's (CT-6).
5. D-042 / D-024 amendment: AC-9 ceilings are regression guards; 0.05 stays the bar for delivered.
6. D-044: the per-version body cache was measured and not applied.

## Fallbacks still in place

- B-1 Docker build workaround (temporary Dockerfiles with the proxy CA, `--network host`) used only in this sandbox;
  the committed Dockerfiles are unchanged. No other fallbacks: the app needs no external service.

## Blockers

None open. B-1 is worked around (docs/auto/BLOCKERS.md).

## Check results

Every checkpoint commit on this branch is made only after `make check` passes (lint, typecheck, API tests, web unit
tests, Playwright functional e2e with axe, EN-27 visual regression and AC-9). The last checkpoint is the commit
that adds this report. Final red team: 763/763 probes. Load: 289 req/s, p95 383 ms, 0% errors, 13,826/13,826
integrity checks. NFR-1 (emulated): catalogue interactive 1773 ms, first frame 432–569 ms. Verifier: all 13
problems × every approach × 3 languages pass.

Per the human's request, the full suite ran once at the end rather than after each of the last steps (S27–S30).

## Commits

`git log --oneline main..HEAD` (checkpoints, newest last): plan, scaffold, content API/engine/verifier, primitives
and catalogue, Two Sum + About, problem screen, mid-way red team, batch 1, batch 2, batch 3 + red-team review, visual
regression + perf, edge cases + security audit, final red team + load test, and the final commit with the last
fixes, docs and this report.
