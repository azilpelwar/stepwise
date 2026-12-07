# Red team report

Latest run: **2026-12-07, step S11 (mid-way `/redteam`)**, black-box against the docker stack. Expectations come from
SPEC.md lines (cited per probe in the suite output), not from docs/API.md.

## Target and environment

| What | Value |
|---|---|
| Stack | `docker compose` (db, app, web) from `docker-compose.yml`, project `stepwise-rt`, images built from the working tree |
| Host ports | API `http://localhost:3100`, web `http://localhost:8180`. Local dev servers held 3000/8080, so a throw-away override (`ports: !override`) published the same containers on 3100/8180; inside, the app listens on 3000 and nginx on 80 as committed |
| App env | as committed (`NODE_ENV=production`, `RATE_LIMIT_MAX=300`, default `TRUST_PROXY`); pass 1 only: `RATE_LIMIT_MAX=100000` |
| Timers | none: the spec defines no TTL or expiry (FAILURE-DRILL #8 does not apply) |
| Outbound allowlist | none: the app makes no outbound requests |
| Suite | `BASE_URL=http://localhost:3100 WEB_URL=http://localhost:8180 COMPOSE="docker compose -p stepwise-rt -f docker-compose.yml -f <override>" ./redteam/run.sh <areas>` |

**Image build workaround (B-1).** `docker compose up --build` cannot run `npm ci` inside Docker in this sandbox (a
TLS-intercepting proxy whose CA the images don't trust). Images were built with `docker buildx build --network host
--build-context cacert=<dir with ~/.ccr/ca-bundle.crt>` from temporary copies of `Dockerfile` and `web/Dockerfile`
that add only `COPY --from=cacert ca.crt` + `ENV NODE_EXTRA_CA_CERTS` before `RUN npm ci` (plus the proxy build args),
tagged as the compose images, then started with `docker compose up -d --no-build`. The temporary files were deleted.
The committed Dockerfiles carry only the real fix below (RT-4). A real `docker compose up --build` from a fresh clone
is still to be run outside this sandbox (BLOCKERS.md B-1).

## Results

| Pass | Areas | Result |
|---|---|---|
| Baseline (before fixes) | ratelimit (default limit) | 1 PASS, 2 FAIL |
| Baseline (before fixes) | conformance, security, headers, concurrency, load, ui | 209 PASS, 56 FAIL (33 UI FAILs were an out-of-date web image: the committed web Dockerfile did not build, RT-5) |
| Pass 1 (after fixes), limit raised | conformance, security, headers, concurrency, load, ui, zz-logs | **314 PASS, 0 FAIL, 0 SKIP** |
| Pass 2 (after fixes), default limit | ratelimit | **7 PASS, 0 FAIL, 0 SKIP** |

Fresh boot: `down -v` → `up -d --no-build`: `/health` returned exactly `{"status":"ok"}` after **8 s** (prebuilt
images; build time not measured, B-1), web served after 8 s, no warnings or errors in the app log (Postgres printed
its usual initdb locale/trust notices). `docker compose restart app` under 20 concurrent readers: back in ~11 s,
data identical, no 5xx served after RT-3.

## Findings: probe | expected (SPEC line) | before | after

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

- **Conformance** (FR-53–FR-59, lines 183–222): exact field sets, `scenarioTitle` = Example 1, `approachCount`, token
  classes, no step markers, FR-57 body, `Cache-Control`/`ETag`/304 (exact, weak, list, stale → 200) on all three
  endpoints, directly and through the nginx `/api` proxy; `HEAD`; `application/json; charset=utf-8`.
- **Security**: 33 injection/traversal/encoding slugs + 4 multi-segment paths → FR-57 404; POST/PUT/PATCH/DELETE on
  every route → 405 in the spec shape, nothing written; TRACE/PROPFIND/FOO → 4xx; method-override header ignored;
  2 MB body refused; 8 KB `If-None-Match` → 200, 70 KB header → 431; odd `Accept` values → 200 JSON; no CORS for
  foreign origins; through nginx no traversal to `/etc/passwd`, `.env`, `.git`, nginx config; nginx hides its
  version; no stack trace, SQL or path in any response; no 5xx; app healthy afterwards.
- **Headers**: helmet on every API response (nosniff, CSP `frame-ancestors`, no `X-Powered-By`, no cookies); 404
  cacheable without ETag, 429 `no-store`, `/health` uncached (D-026); `Allow` on 405; web pages carry the CSP above,
  nosniff, no cookies; hashed assets `immutable`; a missing asset is 404, not `index.html`.
- **Concurrency**: 200 parallel detail reads and 100 list reads identical; re-seed by a second process (app's own
  seeder via `docker compose exec`, content hash marked stale first) under 20 concurrent readers: 0 non-200, every
  body complete, each ETag names exactly one body, ETag back to the content hash afterwards; restart under traffic
  as above.
- **UI** (Playwright on the nginx build, CSP on): 33 fuzzed deep links on `/p/two-sum` (bad/huge/nested/prototype
  `in`, HTML in `view`/`approach`, `frame`/`ex` edge values, duplicate params, broken encoding) → Two Sum renders, no
  uncaught error, no injected element, notice for every bad `in`; `Object.prototype` untouched; `/p/<html>` and
  `/p/TWO-SUM` → Not found; every external link `rel="noopener noreferrer"`; 0 requests to other origins; 0 cookies;
  0 CSP violations. Screenshot: `.harness/screenshots/redteam-two-sum-bad-in.png`.
- **Logs**: no error-level entries, no secrets, no stack traces.

## Load (short burst, `redteam/probes/load.mjs`)

3,000 requests, 50 concurrent, mixed `/api/problems`, `/api/patterns`, `/api/problems/two-sum`, unknown slug:
**~974 req/s, p50 48 ms, p95 78 ms, p99 106 ms, 0 errors** (only the expected 200/404). The spec has no API latency
target; the probe uses a 200 ms p95 budget (NFR-1, line 666). `make load` (k6) was not run: k6 is not installed here.

## Accepted risks (not fixed, with why)

- **A-1** `/p/..%2F..%2Fabout`: nginx refuses a path that escapes the web root with its own `400 Bad Request` page
  before the app loads. No crash, no leak; a traversal attempt is not a deep link. The probe accepts 400 or Not found.
- **A-2** (corrected after review) The earlier fix trusted every private/loopback peer, so behind Docker NAT a client
  whose address looked private could still pick its rate-limit key with a forged `X-Forwarded-For`. Now nginx
  overwrites the header and compose trusts only nginx's fixed address. What remains: nginx keys on its own peer
  address. If a host reverse proxy (or Docker's userland proxy) sits in front of nginx, that peer is the same for
  every visitor, so all visitors share one 300/min bucket; trusting the host proxy's `X-Forwarded-For` would need
  nginx `real_ip` configured for that proxy's address, which depends on the deployment. (For README Known limitations.)
- **A-3** The rate limit is in memory, per app instance (one instance here).
- **A-4** The stack was proven with images built through the B-1 workaround and on host ports 3100/8180; the committed
  `docker compose up --build` on 3000/8080 from a fresh clone is unproven in this sandbox (NFR-7, NFR-8, AC-6 rows
  stay `worked-around` / `partial`).
- **A-5** nginx `error_page 414 /index.html` is server-wide (nginx cannot choose an error page per location for a 414,
  which is raised before location matching), so an over-long `/api/...` URL gets the SPA's HTML with status 414 rather
  than a JSON error. Only URLs past nginx's header buffers (8 KB lines) are affected; no route takes such a URL.

## Skipped probes

None. (`ratelimit` SKIPs by design when the limit is raised, `load` when it is not; each ran in its own pass.)
