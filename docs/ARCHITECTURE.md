# Architecture

## Data model

Seeded from `content/` at startup (CT-5); the database is a read cache of the content files, never edited by users.

```mermaid
erDiagram
  patterns ||--o{ problems : groups
  problems ||--|{ approaches : has
  problems ||--|{ examples : has
  approaches ||--|{ snippets : has
  patterns {
    text slug PK
    text name "NOT NULL"
    text description "NOT NULL"
    int sort_order "UNIQUE NOT NULL"
  }
  problems {
    int id PK "generated always as identity"
    text slug "UNIQUE NOT NULL, CHECK ~ '^[a-z0-9-]+$'"
    int lc_number "UNIQUE NOT NULL, CHECK > 0"
    text title "NOT NULL"
    text difficulty "CHECK in (easy, medium, hard)"
    text pattern_slug FK "-> patterns.slug ON DELETE RESTRICT, indexed"
    int sort_order "NOT NULL"
    text summary "CHECK char_length <= 600"
    text hint "CHECK char_length <= 160"
    jsonb io "NOT NULL"
    text watch_out "NULL, CHECK char_length <= 140"
    text_arr constraints "NOT NULL"
    text leetcode_url "NOT NULL"
    text content_hash "NOT NULL"
    timestamptz updated_at "NOT NULL default now()"
  }
  approaches {
    int id PK
    int problem_id FK "-> problems.id ON DELETE CASCADE"
    text key "CHECK ~ '^[a-z0-9-]+$', UNIQUE (problem_id, key)"
    text name "NOT NULL"
    bool is_default "partial UNIQUE (problem_id) WHERE is_default"
    text insight "CHECK char_length <= 220"
    text time "NOT NULL"
    text space "NOT NULL"
    text time_why "NOT NULL"
    text space_why "NOT NULL"
    int sort_order "UNIQUE (problem_id, sort_order)"
  }
  snippets {
    int id PK
    int approach_id FK "-> approaches.id ON DELETE CASCADE"
    text language "CHECK in (python, javascript, typescript), UNIQUE (approach_id, language)"
    jsonb lines "NOT NULL (also holds helpers/definitions blocks)"
    text_arr step_keys "NOT NULL"
    text source_hash "NOT NULL"
  }
  examples {
    int id PK
    int problem_id FK "-> problems.id ON DELETE CASCADE"
    int idx "CHECK between 1 and 3, UNIQUE (problem_id, idx)"
    text label "NOT NULL"
    jsonb input "NOT NULL"
    jsonb expected "NOT NULL"
    jsonb scenario "NOT NULL"
  }
  content_state {
    int id PK "always 1"
    text content_hash "hash of the whole content tree"
    timestamptz seeded_at
  }
```

"Exactly one default approach per problem" and "exactly 3 examples" are enforced by the content validator before
the transaction and checked again by a query inside it (a partial unique index guarantees at most one default).

## Components

```mermaid
flowchart LR
  B[Browser] -->|HTTPS, live domain| P[Host reverse proxy]
  B -->|:8080 local| N
  P -->|X-Forwarded-For| N["nginx web container (172.30.240.10)"]
  N -->|static SPA, assets| B
  N -->|"/api/* and /health, prefix kept"| A["Fastify app :3000"]
  A -->|parameterized SQL| D[("Postgres 16")]
  C["content/ files"] -->|"validate, tokenize, upsert at startup"| A
  C -->|"tests.json + snippets"| V["verifier image (make verify)"]
```

The host reverse proxy is the deployment at stepwise.zilpelwar.com (not deployed yet, S-14); locally the browser
talks to nginx on port 8080 directly. The API port 3000 is also published for direct calls and tests.

- **app** (`src/`): `server.ts` runs migrations, then the seeder (`src/content/`: zod validation of
  `content/**`, marker stripping and tokenizing of snippets, content hash, one-transaction upsert under
  `pg_advisory_xact_lock`, delete of removed problems), then listens, so `/health` (which also runs `SELECT 1`)
  answers only once the content is seeded (D-010). If seeding fails validation the process exits and compose
  restarts it.
  Read routes live in `src/modules/catalog/` (routes → service → repo), with ETag/304 handling in a plugin.
- **web** (`web/`): React SPA. `src/viz/engine/` holds the pure visualization engine (frame types, zod schemas
  for every panel state, trace and explainer invariant checks, player reducer, timing). `src/viz/primitives/`
  holds one React component per primitive (VS-10–VS-26) plus the effect overlay (`fly`, `link`, `fold`).
  `src/viz/problems/<slug>/` holds `explainer.ts`, `<approach>.trace.ts`, `reference.ts`, `inputs.ts` (limits,
  validator with the §9 messages, seeded random valid input generator), one code-split chunk per problem (NFR-1).
- **verifier** (`verifier/`): Docker image (Python 3.12, Node 22, TypeScript 5) that runs every
  `content/problems/*/tests.json` case against every approach in all three languages (EN-23). `make verify`.

## Request lifecycle

1. **nginx** (`web/nginx.conf`): resolves the client address (`set_real_ip_from $HOST_PROXY_CIDR`), sets the
   security headers, serves the SPA and hashed assets itself, and proxies `/api/*` and `/health` to the app with
   one trusted `X-Forwarded-For` value.
2. **Fastify** (`src/app.ts`): `rewriteUrl` sends bad percent-encodings and over-long segments to a sentinel 404
   path; `genReqId` picks the request id and an `onRequest` hook echoes it as `x-request-id`; helmet adds headers;
   `@fastify/rate-limit` checks the client's bucket (`/health` has its own); other methods on known paths get 405 in
   `onRequest` (`src/plugins/read-only-routes.ts`) before any body is read.
3. **Route** (`src/modules/catalog/routes.ts`) → **service** (`service.ts`: slug check `^[a-z0-9-]{1,80}$`, unknown
   or malformed → FR-57 404, content state check → 503 `starting`) → **repo** (`repo.ts`: parameterized SQL inside
   one REPEATABLE READ read-only transaction, so the ETag and the body come from the same snapshot).
4. **Response**: the zod response schema serializes the body; the `onSend` hook in `src/plugins/etag.ts` sets
   `Cache-Control: public, max-age=300` (or `no-store` on 429/5xx) and turns a matching `If-None-Match` into 304.
5. **Errors** from any step go through `src/plugins/error-handler.ts`: one `{ "error", "message" }` shape, a
   generic message on 500, details only in the log.

## Concurrency

The API is read-only. The only write is seeding; two app instances starting together serialize on a Postgres
advisory lock, and the second sees the stored content hash and skips the re-seed.

## Performance

SPEC.md sets no API throughput or latency target (NFR-1 is about the browser), so the bench uses the harness default:
p95 < 500 ms, p99 < 1 s, errors < 1 %, checks > 99 %, and integrity checks (tagged `integrity:yes`) at 100 %: a single
changed body or ETag fails the run. `make load` (`load/bench.sh`, `NO_BUILD=1` where images cannot
be built, B-1) runs an isolated stack (its own Compose project, volume and subnet 172.30.241.0/24) and k6 2.4.0.

**Scenarios** (`load/smoke.js`; `VUS`, `DURATION_S`, `RATE` override the defaults 50 / 30 / 300):

| Scenario | Path | Load | What it checks |
|---|---|---|---|
| `browse` | through nginx (`web:80/api`) | ramps to 50 VUs, 0.5–1.5 s think time | catalogue + patterns + one problem per page view; 30 % conditional (`If-None-Match` → 304); 5 % unknown slug (404 shape) |
| `throughput` | straight at the app | 50 → 300 req/s arrival rate, no think time | 60 % problem detail, 20 % list, 17 % patterns, 3 % 404 |
| `contention` | straight at the app | 30 VUs, no think time | everyone reads the SAME, largest problem (`number-of-islands`, 55 kB) |

Every 200 body is hash-compared (sha256 taken in `setup()` before the load), and every detail ETag (200 and 304) is
compared with the seeded one, so a torn read, a re-seed or any write under load fails an integrity check;
`teardown()` compares all 13 problems and both lists again. Integrity checks have their own threshold
(`checks{integrity:yes}` rate == 1), so they cannot hide under the 1 % allowance of the global `checks` threshold:
with the hot problem's baseline hash deliberately wrong, a 9 s run failed (470 of 4 175 integrity checks, k6 exit 99,
`pass: false`). Shape checks parse JSON only for a 200 (404 for the error path) with a JSON content type, so an error
page fails the check instead of throwing. `load/bench.sh` stops the app and nginx before `load/verify.sql`, so their
Postgres backends flush pending `pg_stat` counters first. The bench web port is `BENCH_WEB_PORT` (default 18081).
`load/verify.sql` then checks the database: one `content_state` row, no row updated or deleted, inserts equal live
rows (exactly one seed wrote), no problem rewritten after the seed, one default approach and examples 1–3 per
problem, three snippets per approach, no duplicate LeetCode numbers or pattern orders, no pattern without problems.

**Rate limiter during the bench.** k6 is one client address, so the production limit (300 requests/min per client)
would turn the run into 429s within a second. `load/docker-compose.bench.yml` raises `RATE_LIMIT_MAX` to 100 000 000
for the bench project only; the limiter stays registered, so its per-request cost is in the numbers.
`docker-compose.yml` and `src/config.ts` keep 300, and the 429 path stays covered by `test/security.test.ts`.

**Results** (2026-12-07, 4-core sandbox shared by k6, nginx, the app and Postgres). The final row, the body/ETag
evidence (`integrity_checks`) and the verify.sql result are in `load/results/latest.json` and
`load/results/latest-verify.txt`; the first-run row is a manual measurement whose output is not saved in `results/`:

| Run | Requests (req/s) | p95 | p99 | max | Errors | Checks | verify.sql |
|---|---|---|---|---|---|---|---|
| first run, throughput target 800 req/s (manual, not in `results/`) | 21 188 (406/s) | 772 ms | 940 ms | 1 577 ms | 0 % | 1 326 failed (k6 script bug on 304 bodies, fixed) | 0 rows |
| final, throughput target 300 req/s | 15 150 (289/s) | 383 ms | 430 ms | 498 ms | 0 % | 39 578 passed, 0 failed (13 826 integrity) | 0 rows |

Per scenario in the final run: browse p95 374 ms, throughput p95 378 ms, contention p95 404 ms. Memory (manual
`docker stats` during an earlier run of the same scenarios, not saved in `results/`): peak app container 157 MiB
(85 MiB idle), Postgres 83 MiB, nginx 6 MiB; no growth trend over the run.

**Capacity of one app instance** (manual probe, output not saved in `results/`; the app alone on the host, k6 on the host network, mixed detail/list/patterns):
500 req/s → median 5 ms, p95 191 ms; 900 req/s offered → it serves ~760 req/s with p95 459 ms and drops the rest.
The app is CPU-bound on its single Node.js event loop: per request it opens a REPEATABLE READ snapshot (3–5 queries),
parses large `jsonb` rows, validates the body with the zod response schema and stringifies it. Postgres is not the
limit (≤ 1 core). Browsers and proxies revalidate with `If-None-Match` (304, no body) and cache for 300 s, which
takes most repeat traffic off the API.

**Measured, not applied:** a per-version body cache was measured (500 req/s: p95 191 → 2.5 ms) and not applied.
Caching each serialized body per content version (list ETag, or problem hash + patterns
hash; one single-statement stamp read per request) gave 500 req/s → p95 2.5 ms and 1 300 req/s → p95 21 ms on the
same probe. It conflicts with `test/catalog.test.ts` "reads the ETag and the body in one REPEATABLE READ read-only
transaction", which requires every request to read the body from the database, so it is left as an open decision
(patch kept locally in `.harness/perf/body-cache.patch`).

**Concurrent restarts** (manual, bench project): four app containers started at once on an empty database, then all
four restarted at once. Both times `load/verify.sql` returned 0 rows: pg_stat shows 13 problems / 27 approaches /
81 snippets / 39 examples / 8 patterns inserted exactly once and 0 updates or deletes (the advisory lock lets one
instance seed; the others, and the whole second round, skip), and all four served the same list ETag.

## Security

The API is public and read-only (no accounts, no user data), so there is no auth, ownership or mass-assignment
surface; the protections below cover what an attacker can still reach. Tests: `test/security.test.ts`,
`test/redteam.test.ts`, `web/src/lib/security.test.tsx`, `web/e2e/security.spec.ts`; live probes in `docs/REDTEAM.md`.

| Route | Auth | Ownership | Input | Rate limited |
|---|---|---|---|---|
| `GET /health` | none (public) | n/a | none | yes (`RATE_LIMIT_MAX`/min per client IP, in its own bucket so `/api` traffic cannot exhaust it, RT-9) |
| `GET /api/patterns`, `GET /api/problems` | none (public) | n/a | query string ignored | yes |
| `GET /api/problems/:slug` | none (public) | n/a | slug checked against `^[a-z0-9-]{1,80}$` in the service; anything else → FR-57 404 | yes |
| any other method on those paths | n/a | n/a | rejected in `onRequest` (405, body never parsed) | yes |
| unknown paths, bad percent-encoding, over-long segments | n/a | n/a | rewritten by `rewriteBadUrl`, then 404 in the API shape | yes |

- **SQL:** every query is parameterized (`src/modules/catalog/repo.ts`); the only writer is the startup seeder.
- **Errors:** one `{ error, message }` shape; a 500 carries a generic message and `Cache-Control: no-store`, the
  detail goes to the log only. Bodies over 100 kB → 413, malformed JSON → 400, never 500.
- **Rate limit:** `@fastify/rate-limit`, keyed on the client IP; only nginx's fixed address may set
  `X-Forwarded-For`, and nginx overwrites it (RT-1, `TRUST_PROXY`). Limits are per instance, not distributed.
- **Client address and rate limiting (NFR-7, host reverse proxy):** the chain is visitor → host reverse proxy →
  nginx (`web`, 172.30.240.10) → API. nginx trusts `X-Forwarded-For` only from `HOST_PROXY_CIDR`
  (`set_real_ip_from`, `real_ip_header X-Forwarded-For`, `real_ip_recursive on`; `web/nginx.conf` is an envsubst
  template rendered at container start) and takes the right-most address that proxy did not add itself, so entries a
  visitor forged on the left are skipped. It then sends the API exactly one value (`X-Forwarded-For $remote_addr`),
  and the API trusts only nginx. Result: one bucket per visitor, and a peer outside `HOST_PROXY_CIDR` (a direct
  client, another container) is keyed on its own address whatever it sends.

  | `HOST_PROXY_CIDR` | When | Trade-off |
  |---|---|---|
  | `172.30.240.1/32` (default) | proxy on the Docker host, connecting to `localhost:8080` or the host IP | any process on the host can set the header; remote clients that reach 8080 directly keep their own address under Docker's default publishing. Keep 8080 reachable only through the proxy (firewall or `127.0.0.1:8080:80`) |
  | the proxy's address | proxy on another machine or container | only that address is trusted |
  | `127.0.0.1/32` | trust no one (nginx never sees a loopback peer) | every visitor behind a proxy shares one 300/min bucket again (former A-2) |

  With rootless Docker or a userland-proxy-only daemon every client appears as the gateway, so the default would let
  direct clients pick their key: use one of the other two rows there. Probe: `redteam/probes/ratelimit.mjs` "host proxy".
- **Headers:** helmet on every API response (200, 304, 404, 405, 413, 429, 500), with nginx's CSP minus the script
  hash (no `'unsafe-inline'`, `frame-ancestors 'none'`), `X-Frame-Options: DENY` and the same `Referrer-Policy`. nginx sets
  `Content-Security-Policy` (same-origin scripts and styles plus the theme script's build-time hash, D-019),
  `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` and `Referrer-Policy` at server level and in every
  location, so HTML, assets, nginx's own 400/404 pages and the 414 fallback all carry them; on `/api/` and `/health`
  nginx hides helmet's copies and sets its own, so each header appears once and nginx's 502/504/413 there carry them
  too. Assets send one `Cache-Control` (`immutable`, no `expires`). No CORS grant (the UI reaches the API through the same origin).
- **Logs:** Fastify's request serializer logs method, URL and addresses, never headers or bodies; pino `redact`
  also censors `authorization`, `cookie`, `x-api-key`, `set-cookie` and `*.password|token|secret` should they ever
  be logged. Caller request ids are reused only when they match `^[A-Za-z0-9._:-]{1,64}$` (no log injection).
- **UI rendering (NFR-5):** no `dangerouslySetInnerHTML` or `innerHTML` anywhere; content text, inline code and
  pre-tokenized code lines are React text nodes. External links use `rel="noopener noreferrer"`; the LeetCode URL is
  built from the slug at seed time.
- **Browser input:** custom inputs are parsed by strict regexes (integers up to 9 digits) and then the problem's
  validator (EN-21). A shared `in=` is base64url JSON capped at 4000 characters, rebuilt from the problem's own input
  names with `Object.hasOwn` (so `__proto__`/`constructor` keys are dropped) and validated the same way; anything
  else falls back to Example 1 with the FR-49 notice. localStorage values are parsed defensively (`src/lib/storage.ts`):
  non-JSON, non-arrays and non-string entries read as empty; the theme script accepts only `light`/`dark`.
- **Dependencies:** `npm audit --omit=dev` reports 0 vulnerabilities for the API and for `web/` (2026-12-07).
