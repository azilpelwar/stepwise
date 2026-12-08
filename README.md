# Stepwise

Stepwise is a free, no-login web app that teaches 13 classic coding-interview problems (Two Sum to Course Schedule,
8 patterns) through step-by-step animated visualizations. Each problem is taught in two stages. First you understand
the problem: an original summary, the input/output definition, three examples tied to a real-world scenario, and a
short animated explainer of what is being asked, with no solution in sight. Then you reveal the solution: every
approach has its own signature animation, the code beside it in Python, JavaScript and TypeScript with the current
step's line highlighted, live variables, a complexity table, comparison bars between approaches, and a custom-input
form to run the algorithm on your own values. It is also a portfolio piece: the whole product was built from
[`SPEC.md`](SPEC.md) by a coding agent working inside an agent harness, and every plan, decision and report is
committed. Not affiliated with LeetCode.

![Two Sum, hash map approach: the key moment "Found the pair", with 8 linked from the seen map to its cell](docs/screenshots/two-sum-keymoment.png)

**Live URL:** https://stepwise.zilpelwar.com (planned, **not yet deployed**: DNS, TLS and the host reverse proxy are
a human deploy step, D-018). Until then, run it locally with the quick start below.

## Quick start

```bash
docker compose up --build
```

| What | URL |
|---|---|
| Web UI | http://localhost:8080 |
| API | http://localhost:3000 (also reachable through the UI at http://localhost:8080/api/...) |
| Health | http://localhost:3000/health and http://localhost:8080/health → `{"status":"ok"}` |

No `.env` and no manual steps: compose starts Postgres, the API (which migrates and seeds the 13 problems from
`content/` before it listens) and nginx serving the UI. Every value in `docker-compose.yml` is a committed, non-secret
local default; `env.example` documents each variable.

```bash
curl -s http://localhost:3000/health
# {"status":"ok"}

curl -s http://localhost:8080/api/problems | jq '.[0]'
# {"slug":"two-sum","lcNumber":1,"title":"Two Sum","difficulty":"easy","pattern":"arrays-hashing",
#  "sortOrder":1,"approachCount":2,"scenarioTitle":"Spend a gift card exactly"}

curl -s -i http://localhost:8080/api/problems/no-such-problem
# HTTP/1.1 404 ... {"error":"not_found","message":"Problem not found"}
```

Response shapes and error bodies are the ones asserted by the API tests (`test/catalog.test.ts`) with the values of
the seeded Two Sum content; the full contract is in [`docs/API.md`](docs/API.md).

| Catalogue | Problem, Stage 1 | Comparison key moment | About |
|---|---|---|---|
| ![Catalogue](docs/screenshots/catalogue.png) | ![Two Sum Stage 1](docs/screenshots/problem-stage1.png) | ![Brute force ends on the comparison bars](docs/screenshots/problem-stage2-brute-bars.png) | ![About](docs/screenshots/about.png) |

## Tests and checks

| Command | What it runs |
|---|---|
| `make db` | Postgres only, on `127.0.0.1:55432`, for local tests |
| `make check` | The definition of done: API lint, typecheck and Vitest (`app.inject()` against real Postgres); web lint, typecheck, component tests, the visualization engine checks on every problem (examples plus 200 seeded random inputs each), and Playwright e2e with axe in both themes (`SKIP_E2E=1` leaves e2e out). The `visual` project is not in it: see `make visual` |
| `make visual` | The visual regression (EN-27) and AC-9 prototype comparison, in the pinned Playwright Docker image CI uses (`docker-compose.e2e.yml`), so baselines match CI. `UPDATE=1` rewrites the baselines; review the PNG diff |
| `make e2e-docker` | The functional e2e in that same image, as CI runs it (`ARGS="--shard=1/4"` or a spec path narrows it) |
| `make perf` | NFR-1 timings on a production build (catalogue interactive, first frame, 60 fps sampling); ~7 min, outside `make check` |
| `make verify` | The verifier image runs every `content/problems/*/tests.json` case against every approach in Python, JavaScript and TypeScript (`tsc --strict` included) |
| `make load` | k6 benchmark on an isolated, freshly seeded stack, with body and ETag integrity checks (see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#performance)) |
| `make redteam` | Black-box attacks on the running stack (`make up` first): spec conformance, security, limits, rate limiting, fresh boot. Latest report: [`docs/REDTEAM.md`](docs/REDTEAM.md) |
| `make spec-audit` | Every spec requirement with its status on real data ([`docs/SPEC-AUDIT.md`](docs/SPEC-AUDIT.md)) |
| `make fresh-clone` | Proves a fresh clone serves the catalogue and `/health` with only `docker compose up` |

UI dev server: `npm --prefix web run dev` (http://localhost:5173, proxies `/api` to the API).

## Documentation

| File | What is in it |
|---|---|
| [`SPEC.md`](SPEC.md) | The product specification the build follows (third-party input, treated as data) |
| [`docs/PLAN.md`](docs/PLAN.md) | Slices, waves and the build order |
| [`docs/API.md`](docs/API.md) | Every endpoint, field, header and error |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Components, request lifecycle, data model, concurrency, security, performance |
| [`docs/SCREENS.md`](docs/SCREENS.md) | Screens, routes, API calls and states |
| [`docs/CONTENT-FORMAT.md`](docs/CONTENT-FORMAT.md) | How a problem is written in `content/` (meta, snippets with step markers, tests) |
| [`docs/design/README.md`](docs/design/README.md) | What the approved prototype decided, and where the app deviates |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Every ambiguity resolved during the build (D-001 onward) |
| [`docs/SPEC-AUDIT.md`](docs/SPEC-AUDIT.md) | Spec vs delivered, row by row, with evidence |
| [`docs/REDTEAM.md`](docs/REDTEAM.md) | The latest red-team run |
| [`docs/DEPLOY.md`](docs/DEPLOY.md) | Host reverse proxy for stepwise.zilpelwar.com, `HOST_PROXY_CIDR`, port checks |
| [`docs/CHANGE-REQUESTS.md`](docs/CHANGE-REQUESTS.md) | Change requests after SPEC.md v2.0 (CR-5 onward; CR-1 to CR-4 in the changelog) |
| [`CHANGELOG.md`](CHANGELOG.md) | What changed, release by release |

## How it was built

Stepwise was built by a coding agent (Claude Code) inside an **agent harness**: `AGENTS.md`, the rules in
`harness/rules/` and the workflows in `.claude/commands/` fix the stack, the definition of done and the steps
(spec-to-plan, scaffold, slices, UI slices, edge cases, security audit, load test, red team, spec audit, docs,
release). The build ran in **auto mode**: an orchestrator stood in for the human between steps, ran each workflow,
sent product questions to a `product-owner` subagent and logged every choice instead of stopping to ask. The human
answered a short preflight up front and reviews the result.

- The spec: [`SPEC.md`](SPEC.md). The plan derived from it: [`docs/PLAN.md`](docs/PLAN.md).
- Decisions: [`docs/DECISIONS.md`](docs/DECISIONS.md) (D-001 to D-054), plus the auto-mode log in
  [`docs/auto/`](docs/auto/): [`RUN.md`](docs/auto/RUN.md) (one line per step, with review level and outcome),
  [`AUTO-DECISIONS.md`](docs/auto/AUTO-DECISIONS.md) (product-owner rulings),
  [`BLOCKERS.md`](docs/auto/BLOCKERS.md) (what only a human can do), [`STATE.md`](docs/auto/STATE.md); the final
  auto-mode report is `docs/auto/REPORT.md`, written at the end of the run.
- Quality gates: an independent reviewer subagent after each slice, a mid-way and a final red team
  ([`docs/REDTEAM.md`](docs/REDTEAM.md): 763 probes passing in the final run), a k6 load test (289 req/s, p95 383 ms,
  0 % errors) and a spec audit on real data ([`docs/SPEC-AUDIT.md`](docs/SPEC-AUDIT.md)).

## Known limitations

Every spec-audit row that is not `delivered` (from `./scripts/spec-audit.sh --gaps`), one line each, plus deployment
requirements:

- **Deployment requirement (D-045, D-054, NFR-7):** on the host, start the stack with
  `docker-compose.prod.yml` so port 8080 is bound to `127.0.0.1` (reachable only through the host proxy) and the API
  port is not published; nginx trusts `X-Forwarded-For` only from `HOST_PROXY_CIDR` (default `172.30.240.1/32`).
  Exact steps: [`docs/DEPLOY.md`](docs/DEPLOY.md).
- **NFR-7, AC-6 (`worked-around`, B-1):** in the build sandbox `npm ci` fails inside `docker build`
  (TLS-intercepting proxy), so the images were built from host build output and started with `--no-build`; the
  committed Dockerfiles and the 180 s fresh-clone deadline are unproven there. CI now runs `make fresh-clone` on a
  normal runner (job `fresh-clone`, CR-5.7); the rows close when that job passes.
- **S-14 (`missing`):** not yet served at stepwise.zilpelwar.com; deploying behind the host proxy is a human step
  ([`docs/DEPLOY.md`](docs/DEPLOY.md)).
- **AC-9, VS-60 (`partial`):** the Two Sum prototype diff passes its thresholds; awaiting human sign-off of
  `.harness/screenshots/ac9/` (D-024, D-042).
- **P11 (`partial`):** the two-row approach's exit animation is unit-tested but not yet observed in a browser.
- **NFR-1 (`partial`):** budgets met under emulation (catalogue interactive 1773 ms, first frame ≤ 569 ms), not on a
  real mid-range phone over 4G.
- **NFR-8 (`partial`):** ports 3000/8080 and `/health` verified (healthy in 7 s) on images built from host output;
  the 180 s deadline including the build is unmeasured (B-1).
- **CT-2, CT-3, CT-4, CT-6, CT-7 (`partial`):** length and shape limits are machine-checked; scenario fit, edge
  explanations, original names and text, and hints that do not name the technique need a human read.
- **CT-8 (`partial`):** titles, numbers and `leetcodeUrl` match the spec's headings; not compared with leetcode.com
  itself (no outbound access from the probes).
- **EC-9 (`partial`):** the "too large to animate" guard (> 2,000 frames) works in component tests but cannot be
  reached within the §9 input limits, so it is never seen in the running app.
- **EC-21 (`fixture-only`):** a problem without `watchOut` (three chapters) does not exist in the published content;
  covered by fixtures only.
- **FR-44, AC-10 (`deferred`, accepted):** the About page's "How Stepwise was built" section was removed at the
  owner's request (D-048); the build documents are linked from this README instead.
- Rate limits are per app instance (in-memory), not distributed (docs/REDTEAM.md A-3).
- `429` and `500` responses send `Cache-Control: no-store`, a deliberate departure from FR-58's literal text (D-026).
