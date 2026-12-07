# Red team report

Latest run: **2026-12-07, step S28 (final, pre-release `/redteam`)**, black-box against a fresh docker compose stack.
Expectations come from SPEC.md lines (cited per probe in the suite output and below), not from docs/API.md.
Previous run: S11 (mid-way); its findings RT-1 to RT-8 are kept at the end and were all re-probed here.
**S28 fix pass (same day):** host-proxy `real_ip` in nginx (A-2 resolved for the default deployment), 12 KB request
line (A-5 narrowed), FR-46 order probe, boot on its own compose project; the full suite re-run on a rebuilt web image:
**763 PASS, 0 FAIL, 0 SKIP** (boot 11, ratelimit 13, pass 1 739). Details in "Re-run after the S28 fix pass" below.

## Target and environment

| What | Value |
|---|---|
| Stack | `docker-compose.yml` unchanged, project `stepwise-rt` (`docker compose -p stepwise-rt -f docker-compose.yml`), committed host ports: API `http://localhost:3000`, web `http://localhost:8080` |
| Images | rebuilt from the current tree with the B-1 workaround (below) and tagged `stepwise-rt-app` / `stepwise-rt-web` (and `stepwise-app` / `stepwise-web`); app image rebuilt again after the RT-9 fix. Started with `up -d --no-build` |
| App env | as committed: `NODE_ENV=production`, `RATE_LIMIT_MAX=300`, `TRUST_PROXY=172.30.240.10` (nginx's fixed address), `DB_POOL_MAX=20`, `LOG_LEVEL=info` |
| Pass 1 override | `/tmp/raised.yml`: `services.app.environment.RATE_LIMIT_MAX: '100000'` (compose pins 300, so a shell variable cannot raise it) |
| Timers | none: the spec defines no TTL or expiry (FAILURE-DRILL #8 does not apply) |
| Outbound allowlist | none: the app makes no outbound requests |
| Browser | Playwright with the installed Google Chrome channel (CSP on, served by nginx) |
| Web env | `HOST_PROXY_CIDR=172.30.240.1/32` (compose default: the network gateway, i.e. a reverse proxy on the Docker host) |
| Dev db | stopped during the run (it shares the 172.30.240.0/24 subnet; `docker compose down` without `-v`, volume kept), restarted with `make db` afterwards. `boot` runs `down -v` only on project `stepwise-rt` and refuses the default project |

Commands (in this order):

```
C="docker compose -p stepwise-rt -f docker-compose.yml"
COMPOSE="$C" REDTEAM_BOOT=1 BOOT_UP_ARGS=--no-build ./redteam/run.sh boot       # pass 3: down -v on stepwise-rt only (BOOT_COMPOSE default)
COMPOSE="$C" ./redteam/run.sh ratelimit                                         # pass 2: default limit (300/min)
COMPOSE="$C -f /tmp/raised.yml"; $COMPOSE up -d --no-build app
COMPOSE="$COMPOSE" ./redteam/run.sh conformance content hardening security headers concurrency load ui zz-logs   # pass 1
NO_BUILD=1 ./load/bench.sh                                                      # make load (k6), own project + subnet
```

**Image build workaround (B-1).** `npm ci` inside `docker build` cannot reach npm through this sandbox's TLS-intercepting
proxy. Images were built with `docker buildx build --network host --build-context cacert=<dir with ~/.ccr/ca-bundle.crt>`
from temporary copies of `Dockerfile` and `web/Dockerfile` (in `/tmp`, deleted) that add only `COPY --from=cacert ca.crt`,
`NODE_EXTRA_CA_CERTS` and `npm config set cafile` before `npm ci`, plus the proxy build args. The committed Dockerfiles
are unchanged; a real `docker compose up --build` from a fresh clone is still to be run outside this sandbox
(BLOCKERS.md B-1). The first baseline attempt ran against stale S11 images (compose project `stepwise-rt` names its
images `stepwise-rt-*`); its results were discarded and the run repeated on the rebuilt images.

## Results

| Pass | Areas | Before fixes | After fixes |
|---|---|---|---|
| 1 (limit raised) | conformance 39, security 96, headers 72, concurrency 10, load 2, ui 91, zz-logs 4 (the S11 suite) | 314 PASS, 0 FAIL | 314 PASS, 0 FAIL |
| 1 (limit raised) | **content** 233, **hardening** 167 (new in S28) | 400 PASS, 0 FAIL | 400 PASS, 0 FAIL |
| 2 (default limit) | ratelimit (S11 probes, as they were) | 5 PASS, 2 FAIL | replaced, see below |
| 2 (default limit) | ratelimit (S28: real second clients) | 9 PASS, 1 FAIL (RT-9) | **10 PASS, 0 FAIL** |
| 3 (destructive) | **boot** (new in S28) | 11 PASS, 0 FAIL | **11 PASS, 0 FAIL** |
| **Total after fixes** | | | **735 PASS, 0 FAIL, 0 SKIP** |
| **S28 fix-pass re-run** | boot 11, ratelimit 13 (3 new host-proxy probes), pass 1 739 (content 246, hardening 179, the rest unchanged) | | **763 PASS, 0 FAIL, 0 SKIP** |

The two S11 ratelimit FAILs: "other clients unaffected" sent a different `X-Forwarded-For` from the same host and
expected a fresh bucket. Since the RT-1 fix pins `TRUST_PROXY` to nginx, that header from the host is ignored, so the
expectation was obsolete (a probe error, not an app bug); the probe now uses two real clients (containers on the
compose network with their own addresses). The other FAIL was real: RT-9.

Fresh boot (`boot` area): `down -v` → `up -d --no-build`: `/health` exactly `{"status":"ok"}` after **4.0 s**, web `/`
200 after **8.8 s** (prebuilt images; build time not measured, B-1); no warn/error line in the app log; "content seeded"
once. `restart app`: healthy 1.2 s after the restart returned, identical `/api/problems` body and ETag, log says "content
skipped". Concurrent starts: `down -v`, db only, then the compose app plus 3 × `compose run app` started together on
the empty database → **1 × "content seeded", 3 × "content skipped"**, 0 failures; problems 13/13 distinct, migrations
2/2 distinct, 39 examples.

## Findings in S28: probe | expected (SPEC line) | before | after

| Id | Probe | Expected (SPEC line) | Before | After (fix, regression test) |
|---|---|---|---|---|
| RT-9 | `GET /health` from a client that used up its 300/min `/api` budget | FR-56 "`GET /health` → `200 {"status":"ok"}` once seeding is done" (SPEC.md:186); NFR-7 "behind the host's reverse proxy" (672), where every visitor shares one address (A-2) | `429 {"error":"rate_limited",…}`: `/health` shared the client's global bucket, so busy traffic (or one abuser behind the shared proxy address) took health checks down | 200: `/health` gets its own bucket (same limit, per client) via `config: { rateLimit: { groupId: 'health' } }`, `src/modules/health/routes.ts:17`; still rate limited on its own. `test/redteam.test.ts` "/health keeps its own rate-limit bucket (RT-9, S28)" (both tests fail without the fix) |

No other FAIL. New probe areas in S28 (all in `redteam/probes/`):

- **content.mjs** (all 13 problems, FR-45, FR-48, FR-53..FR-59, §8.1-§8.3): patterns equal the §8.1 table (slug, name,
  sortOrder, problemCount); 13 list rows with exact fields, matching the P01-P13 headings (lcNumber, title, difficulty,
  pattern) in FR-45 order; every detail 200 with the exact field set, `leetcodeUrl`, §8.2 text limits, `io` and
  `constraints` shapes, exactly 3 examples with scenarios inside the §8.3 limits, `scenarioTitle` = Example 1,
  approach keys and the single default exactly as each P-section names them, `approachCount`, snippets in 3
  languages, FR-59 tokens and no markers; `Cache-Control` + ETag + 304 per problem, directly and via nginx (same body);
  FR-57 for near-miss slugs, directly and via nginx.
- **hardening.mjs** (D-043, NFR-5): on 14 response types directly on the API and 20 via nginx (200 list/detail, 304,
  HEAD, FR-57 404, unknown-route 404, bad-URL 404 `%C0%AF` / `%ff%fe`, 405 for DELETE / POST / OPTIONS / POST `/health`,
  200 KB body, `/health`, HTML pages, asset, missing asset 404, nginx's own 413 (2 MB), 414 (9 KB URI) and 400
  (no Host)): status as expected; CSP, nosniff, X-Frame-Options and Referrer-Policy **exactly once** (raw header
  lines counted); Cache-Control, ETag, Content-Type, HSTS, Allow, x-request-id at most once; no X-Powered-By or
  Set-Cookie; API CSP has no `unsafe-*`/wildcard and `frame-ancestors 'none'`; app errors in the FR-57 shape with
  `application/json; charset=utf-8`; 405 carries `Allow: GET, HEAD`; bad URLs get the FR-57 body, request id and one
  Cache-Control, and never echo the URL; still 13 problems after every write attempt.
- **ratelimit.mjs** (rewritten second half): with the limit used up from the host, `/health` still 200 (RT-9);
  container A through nginx with rotating forged XFF → 429 after 300 (nginx overwrites XFF, so A cannot pick a key);
  container B through nginx and directly → 200 (separate buckets); container B directly to the API with forged XFF
  (a private peer that is not nginx) → 429 after 294. Host bursts with forged XFF → 429 on the API port and via nginx.
- **boot.mjs** (opt-in, `REDTEAM_BOOT=1`): fresh boot, restart, concurrent seeding, as above.

## Re-probed S11 findings (all still fixed)

| Id | Probe | Expected (SPEC line) | Before | After (fix, regression test) |
|---|---|---|---|---|
| RT-1 | Forged `X-Forwarded-For` entries vs the rate limit, on the API port and via nginx | 429 once the 300/min limit is used up, whatever the client puts in XFF (no SPEC line; harness security.md "Abuse") | never limited: `trustProxy: true` keyed on the left-most, client-chosen XFF entry | 429 after 300. nginx overwrites XFF with `$remote_addr` (`web/nginx.conf`); compose gives the web service the fixed address `172.30.240.10` and sets `TRUST_PROXY` to it, so only nginx may set XFF and any other peer (incl. a private Docker NAT address) is keyed on itself. Default without compose: `loopback,linklocal,uniquelocal`. `src/config.ts`, `src/app.ts`, `docker-compose.yml`; `test/redteam.test.ts` "rate-limit key", "deployment config" (re-review fix; not re-probed on the docker stack) |
| RT-2 | `GET /api/problems/%C0%AF`, `%ff%fe` (invalid percent-encoding) | FR-57 404 `{"error":"not_found","message":"Problem not found"}` (220) | 400 Fastify default body `{"error":"Bad Request","code":"FST_ERR_BAD_URL","message":"'/api/problems/%C0%AF' is not a valid url component"}` (off-shape, echoes the URL) | 404 FR-57 body; elsewhere the unknown-route 404. Re-review fix: `rewriteBadUrl` (Fastify `rewriteUrl`) sends such URLs to a sentinel path through the normal pipeline, so they carry Cache-Control, helmet headers and `x-request-id` and are rate limited (the not-found handler is now rate limited too); `frameworkErrorHandler` is only a fallback (other framework errors → logged 500 `internal`, `no-store`). `src/plugins/error-handler.ts`; `test/redteam.test.ts` "URLs with invalid percent-encoding", "frameworkErrors fallback" |
| RT-3 | Requests during `docker compose restart app` | only complete 200s or refused connections; errors in the spec shape (220) | 12–17 × `503 {"error":"Service Unavailable","message":"Service Unavailable","statusCode":503}` (Fastify's own body, no `no-store`) | 0 × 5xx: `return503OnClosing: false`, requests arriving while closing are served with `Connection: close`. `test/redteam.test.ts` "shutdown" (fails with the old setting) |
| RT-4 | `Content-Security-Policy` on `/`, `/p/two-sum`, `/about`, unknown routes | same-origin scripts and styles plus the theme pre-paint script by hash (NFR-5, 670; D-019) | header absent | `default-src 'self'; script-src 'self' 'sha256-…'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`. The hash is computed from the built `index.html` by `web/vite-csp.ts` (Vite plugin) into `dist-nginx/csp.conf`; `web/Dockerfile` copies it to `/etc/nginx/stepwise-csp.conf`; `web/nginx.conf` includes it in `location /`. Probe recomputes the hash from the served HTML. `web/src/test/csp.test.ts` |
| RT-5 | Fresh boot: build the web image | `docker compose up --build` starts db, app and web with no manual steps (NFR-7, 672) | `npm run build` failed in Docker: `tsc -b` typechecked `Icon.test.tsx`, which imports `../content/icons.json` from outside the `web/` build context | `npm run build` runs `tsc -p tsconfig.app.json` (tests excluded); tests are typechecked by the new `tsconfig.test.json`, still part of `npm run typecheck` (`tsc -b`). `web/src/test/build-context.test.ts` |
| RT-6 | CSP violations while browsing (found once RT-4 was on) | 0 (NFR-5 670, NFR-6 671 "fonts self-hosted") | 533 × `font-src` blocks: Vite inlined small `@fontsource` subsets as `data:` fonts | fonts are never inlined (`build.assetsInlineLimit` in `web/vite.config.ts`); 0 violations. `web/src/test/csp.test.ts` |
| RT-7 | CSP violations while browsing | 0 (670) | 41 × `script-src eval`: zod's JIT probes `new Function('')` | zod runs jitless (`web/src/lib/zodConfig.ts`, imported first in `main.tsx`); 0 violations. `web/src/lib/zodConfig.test.ts` |
| RT-8 | `/p/two-sum?in=<100 KB>` (and a 5,000-deep nested array, a 100,000-item array) | FR-49 fallback: Example 1 plus "The shared input could not be loaded." (171), never a crash (EC-2, 678) | nginx's bare `414 Request-URI Too Large` page | `error_page 414 /index.html;` in `web/nginx.conf`: the app loads and shows the notice. `web/src/test/csp.test.ts` "over-long deep link" |

## Passing areas (evidence for docs/SPEC-AUDIT.md)

- **Conformance and content**: see content.mjs above; plus `/health` exact body, `application/json; charset=utf-8`,
  weak / list / stale `If-None-Match`, HEAD, ETag stable across requests.
- **Security**: 33 injection/traversal/encoding slugs + 4 multi-segment paths → FR-57 404; every write method on every
  route → 405 in the spec shape, nothing written; TRACE/PROPFIND/FOO → 4xx; method-override header ignored; 2 MB body
  refused; 8 KB `If-None-Match` → 200, 70 KB header → 431; no CORS for foreign origins; through nginx no traversal to
  `/etc/passwd`, `.env`, `.git`, nginx config; no stack trace, SQL or path in any response; no 5xx.
- **Headers / hardening**: as above; web pages carry the build-time CSP whose theme-script hash matches the served HTML.
- **Concurrency**: 200 parallel detail reads and 100 list reads identical; re-seed by a second process under 20
  concurrent readers: 0 non-200, each ETag names one body; restart under traffic: 0 × 5xx (RT-3).
- **UI** (Chrome on the nginx build, CSP on): 33 fuzzed deep links → Two Sum renders, no uncaught error, no injected
  element, FR-49 notice for every bad `in`; 0 third-party requests, 0 cookies, **0 CSP violations** (RT-6, RT-7 hold).
- **Logs** (zz-logs, 4c): no error-level entries, no secrets, no stack traces in `docker compose logs app`.

## Load

| Run | Requests | Throughput | p50 | p95 | p99 | Errors |
|---|---|---|---|---|---|---|
| redteam `load` burst (3,000 req, 50 concurrent, mixed list / patterns / detail / unknown slug, API port) | 3,000 | 568 req/s | 78 ms | 143 ms | 189 ms | 0 (only 200 / expected 404) |
| `make load` (`NO_BUILD=1 ./load/bench.sh`, k6 `grafana/k6:2.4.0`, browse + throughput + contention scenarios) | 15,368 | 297 req/s | | 313 ms | 367 ms | 0.00 %; 40,121 checks passed; 9 invariant queries in `load/verify.sql`: 0 violations |

The spec has no API latency target; the burst uses a 200 ms p95 budget and k6 the `load/smoke.js` thresholds
(p95 < 500 ms, p99 < 1 s); both pass. **The S28 k6 numbers above were not saved:** `load/results/latest.json` and
`latest-verify.txt` still hold the S27 run (15,150 requests, 289 req/s, p95 383 ms, p99 430 ms, 0 % errors), and that
S27 file is what docs/SPEC-AUDIT.md cites. The S28 fix-pass re-run measured only the redteam burst (3,000 requests,
704 req/s, p50 63 ms, p95 115 ms, p99 147 ms, 0 errors).

## Accepted risks (not fixed, with why)

- **A-1** `/p/..%2F..%2Fabout`: nginx refuses a path that escapes the web root with its own `400 Bad Request` page
  before the app loads. No crash, no leak; a traversal attempt is not a deep link.
- **A-2** (resolved for the default deployment in the S28 fix pass; what remains is configuration) Behind the host's
  reverse proxy (NFR-7, SPEC.md:672) every visitor reached nginx from one address and shared one 300/min bucket.
  Now nginx trusts `X-Forwarded-For` from `HOST_PROXY_CIDR` only (`set_real_ip_from ${HOST_PROXY_CIDR};
  real_ip_header X-Forwarded-For; real_ip_recursive on;`, `web/nginx.conf` rendered by the nginx image's envsubst
  templates, filter `^HOST_PROXY_`) and still sends the API exactly one value (`X-Forwarded-For $remote_addr`).
  Default `172.30.240.1/32`, the compose network gateway, where a proxy on the Docker host appears from. Probe
  (`ratelimit.mjs`, a container on the host network as the proxy): visitor v1 with forged left entries → first 429 at
  request 301; visitor v2 → 3 × 200; a compose-network container sending `X-Forwarded-For: <v1>` → 3 × 200 (ignored).
  Remaining risk: with the default, any process on the Docker host (and, on rootless / userland-proxy-only Docker,
  every client) can set the header, so port 8080 must be reachable only through the host proxy (firewall or
  `127.0.0.1:8080:80`); `HOST_PROXY_CIDR=127.0.0.1/32` trusts no one and brings back the shared bucket. The real
  host proxy on the live domain is not tested here (S-14). `env.example`, `docker-compose.yml`, docs/ARCHITECTURE.md.
- **A-3** The rate limit is in memory, per app instance (one instance here).
- **A-4** Proven with images built through the B-1 workaround (`up --no-build`); the committed `docker compose up
  --build` from a fresh clone, and its build time against NFR-8's 180 s, are unproven in this sandbox (NFR-7, NFR-8,
  AC-6 rows stay `worked-around` / `partial`).
- **A-5** (narrowed in the S28 fix pass) `large_client_header_buffers 4 12k` lets request lines up to 12 KB through
  to the app, so a 9 KB or 11.5 KB `/api/problems/<slug>` via nginx now gets the FR-57 JSON 404 (SPEC.md:220) with
  request id and one Cache-Control (hardening probe). Only a request line over 12 KB still gets nginx's 414, which
  `error_page 414 /index.html` (server-wide, for EC-2 deep links) answers with the SPA HTML; it carries every security
  header exactly once (probe "414 URI beyond 12 KB (A-5)"). 12 KB keeps the proxied request under Node's 16 KB header
  limit. No route takes such a URL.
- **A-6** 405 responses carry `Cache-Control: public, max-age=300` like the 404 (D-026): deterministic for a read-only
  API, so caching them is harmless.

## Re-run after the S28 fix pass

Web image rebuilt (B-1 workaround) with the nginx template; app image unchanged (no `src/` change). Same three passes
on project `stepwise-rt`.

| Change | Probe | Result |
|---|---|---|
| A-2 host proxy `real_ip` | `ratelimit.mjs` host-proxy block (new), client A now asserted to hit 429 at exactly the limit, containers started inside `try/finally` and labelled `stepwise.redteam=ratelimit` | 13 PASS |
| A-5 12 KB request line | `hardening.mjs` "404 long URI 9 KB / 11.5 KB" (status, FR-57 body, headers), "414 URI beyond 12 KB (A-5)" | PASS |
| FR-46 fixed order | `content.mjs` "approach order = spec bullet order" ×13 (served order compared unsorted to each P-section's bullets); also scenario `narration.watchOut` ≤ 140, scenario names and approach names non-empty | 13/13 PASS, content 246 PASS |
| boot isolation | `boot.mjs` uses `BOOT_COMPOSE` (default `-p stepwise-rt`), refuses the default project, seed containers named `rt-boot-seed-N` with label `stepwise.redteam=boot`, removed in `finally` | 11 PASS; the dev volume `stepwise_db-data` survived |

## Skipped probes

None. (`ratelimit` SKIPs by design when the limit is raised, `load` when it is not, `boot` without `REDTEAM_BOOT=1`;
each ran in its own pass.)
