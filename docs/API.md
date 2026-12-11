# API contract

Read-only JSON API (SPEC.md §5, lines 177-222). Served by the `app` container on port 3000; the `web` container
(nginx, port 8080) proxies `/api/*` to it **without stripping the prefix** (the spec puts the routes under `/api`).
No auth, no request bodies, no writes. Every response: `Content-Type: application/json; charset=utf-8`.

## Common rules

| Rule | Value | SPEC |
|---|---|---|
| Caching | `Cache-Control: public, max-age=300` on every `/api/*` response except 429 and every 5xx (those send `no-store`); not on `/health` (D-026) | FR-58, line 221 |
| ETag | Strong ETag `"<hash>"`. Per problem: the problem's `content_hash`. Lists: sha256 of the sorted list of every problem's `content_hash` plus the patterns file hash | FR-58 |
| Conditional GET | `If-None-Match` matching the current ETag (also `*`, or a list containing it, or a `W/` weak form) → `304`, empty body, same `ETag` and `Cache-Control` | FR-58 |
| Error shape | `{ "error": "<snake_code>", "message": "<human text>" }` (spec shape, FR-57; replaces the harness default shape, D-003) | FR-57, line 220 |
| Methods | `GET` and `HEAD` only. Other methods on a known route → `405 {"error":"method_not_allowed","message":"Method not allowed"}` with `Allow: GET, HEAD` | D-009 |
| Unknown route | `404 {"error":"not_found","message":"Route not found"}`, rate limited like any route | D-009 |
| Rate limit | 300 requests/min per client IP (`/health` counts in its own bucket of the same size, so using up the `/api` budget never turns health checks into 429, RT-9) → `429 {"error":"rate_limited","message":"Too many requests"}`, `no-store`, `Retry-After`. The client IP comes from `X-Forwarded-For` only when the peer is a trusted proxy (`TRUST_PROXY`): `docker compose` trusts only nginx's fixed address `172.30.240.10`, and nginx overwrites the header with its own peer address, so a client-sent value never counts; any other caller is keyed on its own address. Without compose the default is `loopback,linklocal,uniquelocal`; a hop count (e.g. `1`) is accepted but trusts no peer. In front of nginx, a host reverse proxy is trusted only from `HOST_PROXY_CIDR` (default `172.30.240.1/32`), so each visitor behind it keeps their own bucket (D-045, docs/ARCHITECTURE.md "Client address and rate limiting") | harness security rule, docs/REDTEAM.md RT-1 |
| Invalid URL encoding | A path with a bad percent-encoding (e.g. `/api/problems/%C0%AF`) → under `/api/problems/` the FR-57 404; elsewhere the unknown-route 404. Same headers as any response (Cache-Control, security headers, `x-request-id`) and rate limited. A path segment over 100 characters is treated the same way | FR-57, FR-58, RT-2 |
| Shutdown | Requests that arrive while the app is stopping are still answered normally (no off-shape 503) | RT-3 |
| Server error | `500 {"error":"internal","message":"Internal server error"}`; never a stack | harness |
| Other client errors | Bodies are never read (GET/HEAD only), but Fastify's own client errors keep the shape: `413 payload_too_large` (body limit 100 kB), `415 unsupported_media_type`, `400 bad_request`, `400 validation_error`; message `"Request is not valid"` | harness |
| Before seeding finishes | The server listens only after migrations and seeding (D-010), so this is normally unreachable; if the content state is missing (e.g. another instance is mid-seed on a shared database) every `/api/*` route returns `503 {"error":"starting","message":"Content is still loading"}`, `no-store` | CT-5, D-010 |
| Request id | Every response carries `x-request-id`: the caller's value when it matches `^[A-Za-z0-9._:-]{1,64}$`, else a fresh UUID | harness |
| Security headers | helmet on every API response: `Content-Security-Policy` (`default-src 'self'`, no `'unsafe-inline'`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`. Through nginx (`:8080/api/*`, `:8080/health`) nginx sets the same set once and hides helmet's copies. No CORS headers (same origin) | NFR-5, D-043 |
| Rate-limit headers | `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset` on every response; `retry-after` on 429 | harness |

## Endpoints

### `GET /api/patterns` (FR-53)

Only patterns that have at least one problem, ordered by `sortOrder` ascending.

```json
[
  { "slug": "arrays-hashing", "name": "Arrays & Hashing", "description": "Count, look up and group values in one pass.", "sortOrder": 1, "problemCount": 2 }
]
```

| Field | Type | Notes |
|---|---|---|
| slug | string | `^[a-z0-9-]+$` |
| name | string | |
| description | string | one sentence, from `content/patterns.json` |
| sortOrder | integer | 1-8 (SPEC §8.1) |
| problemCount | integer | ≥ 1 |

### `GET /api/problems` (FR-54)

Every problem, ordered by pattern `sortOrder`, then problem `sortOrder`, then `lcNumber` (FR-45).

```json
[
  { "id": 1, "slug": "two-sum", "lcNumber": 1, "title": "Two Sum", "difficulty": "easy", "pattern": "arrays-hashing",
    "sortOrder": 1, "approachCount": 2, "scenarioTitle": "Spend a gift card exactly" }
]
```

| Field | Type | Notes |
|---|---|---|
| id | integer | Stepwise's own short, permanent problem id, 1-9999; the web page is `/p/<id>` (D-057) |
| slug | string | equals the LeetCode slug (CT-8) |
| lcNumber | integer | |
| title | string | |
| difficulty | `"easy" \| "medium" \| "hard"` | lowercase |
| pattern | string | the pattern **slug** (spec line 184 names the field only; D-022) |
| sortOrder | integer | within the pattern |
| approachCount | integer | 1-3 |
| scenarioTitle | string | Example 1's scenario title |

### `GET /api/problems/:ref` (FR-55)

`:ref` is the problem's `id` (`/api/problems/1`, digits `^[1-9][0-9]{0,3}$`) or its slug (`/api/problems/two-sum`,
`^[a-z0-9-]{1,80}$`); both answer the same body and ETag (D-057). Anything else, or an unknown id or slug →
`404 {"error":"not_found","message":"Problem not found"}` (FR-57: malformed refs are also "not found", never 400,
D-011). `/api/problems/01` is a 404: each problem has exactly one id spelling.

```jsonc
{
  "id": 1, "slug": "two-sum", "lcNumber": 1, "title": "Two Sum", "difficulty": "easy",
  "pattern": { "slug": "arrays-hashing", "name": "Arrays & Hashing" },
  "leetcodeUrl": "https://leetcode.com/problems/two-sum/",
  "summary": "…",                     // ≤ 600 chars (FR-8, AC-7)
  "hint": "…",                        // ≤ 160 chars
  "watchOut": "You may not use the same element twice.",   // ≤ 140 chars or null
  "io": {
    "inputs": [{ "name": "nums", "type": "int[]", "description": "…" }, { "name": "target", "type": "int", "description": "…" }],
    "output": { "type": "int[]", "description": "…" }
  },
  "constraints": ["…"],
  "examples": [{
    "idx": 1, "label": "Example 1",
    "input": { "nums": [3, 8, 11, 5], "target": 13 }, "expected": [1, 3],
    "scenario": {
      "icon": "gift", "title": "Spend a gift card exactly",
      "story": "You have a $13 gift card and want two different items that use it up exactly.",
      "names": { "nums": ["Pens", "Notebook", "Mug", "Socks"] },
      "mapping": [["nums", "item prices"], ["target", "gift card value"], ["answer", "the two items to buy"]],
      "narration": { "goal": "…", "answer": "…", "watchOut": "…" }
    }
  }],
  "approaches": [{
    "key": "hash-map", "name": "Hash map", "isDefault": true,
    "insight": "…", "time": "O(n)", "space": "O(n)", "timeWhy": "…", "spaceWhy": "…",
    "snippets": {
      "python":     { "lines": [{ "tokens": [{ "t": "kw", "v": "for" }, { "t": "ws", "v": " " }], "steps": ["loop"] }],
                      "helpers": null, "definitions": null },
      "javascript": { "lines": [], "helpers": null, "definitions": null },
      "typescript": { "lines": [], "helpers": null, "definitions": null }
    }
  }]
}
```

- `examples`: exactly 3, `idx` 1-3 in order (FR-48). `label` is "Example 1", "Example 2" or "Edge: <edge>".
- `approaches`: 1-3, fixed order, exactly one `isDefault: true` (FR-46). `key` matches `^[a-z0-9-]+$`.
- `snippets`: exactly the keys `python`, `javascript`, `typescript` (FR-47).
- `lines[].tokens[].t` ∈ `kw | num | str | com | id | punct | ws` (FR-59). Step markers (`#@ …`, `//@ …`) and the
  trailing whitespace before them are removed before tokenizing; their keys go to `lines[].steps` (EN-12). Lines
  with no marker have `steps: []`.
- `helpers` / `definitions`: optional collapsed blocks (EN-18 MinHeap, EN-20 ListNode/TreeNode), same `{ lines }`
  shape, or `null`.
- `scenario.names` values: an array (per index) or an object (per key, e.g. P13 dish names by value).

### `GET /health` (FR-56, NFR-8)

`200 {"status":"ok"}` (exactly that body). The handler runs `SELECT 1` against Postgres, so a lost database
connection gives the generic `500 {"error":"internal","message":"Internal server error"}`. The server listens only
after migrations and seeding finish (D-010), so the route is reachable only once seeding is done.

- Not under `/api`; also exposed by nginx at `http://localhost:8080/health`. No `Cache-Control`/`ETag` (D-026).
- Rate limited in its **own bucket** (same `RATE_LIMIT_MAX` per client, `groupId: 'health'`), so a client that used
  up its `/api` budget, or every visitor behind one proxy, cannot turn health checks into 429 (RT-9, D-045).
- Other methods → the same `405 method_not_allowed` with `Allow: GET, HEAD`.

```bash
curl -s http://localhost:3000/health        # {"status":"ok"}
curl -s -X POST -i http://localhost:3000/health   # 405, Allow: GET, HEAD
```

Examples in this file come from the API tests (`test/catalog.test.ts`, `test/health.test.ts`, `test/security.test.ts`,
`test/redteam.test.ts`) and the seeded Two Sum content; they were not re-run against a live stack in the docs step.
