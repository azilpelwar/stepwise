# Preflight

Run: 2026-12-07, cloud build environment. Spec scan: 3 hits, all benign (leetcode.com URLs in content, `base64url` deep-link parameter). Suspicious spec content: none found.

## Tools (scripts/autopilot.sh doctor)

git, docker (daemon started with `dockerd`), node 22, jq, make, claude CLI, SPEC.md: all present.
Images pulled: `node:22-alpine`, `python:3.12-slim`, `postgres:16-alpine`. Chrome present for Playwright.

## What only a human can provide

| id | What | Why (SPEC.md) | How to provide | Status |
|---|---|---|---|---|
| P-1 | Public repository URL for the About page links | FR-44 (line 161), AC-10 | `VITE_REPO_URL` in `.env` | optional: default `https://github.com/azilpelwar/stepwise` baked in as build arg default; spec allows unset (file names without links) |
| P-2 | Live hosting at `stepwise.zilpelwar.com` behind the host's reverse proxy, DNS, TLS | NFR-7 (line 672), CT-10 live URL | Human deploys; DNS record + reverse proxy on their host | optional: build delivers `docker compose up --build` locally; deploy is irreversible and outside auto mode. README shows the URL as planned |
| P-3 | Visual regression baselines approved by a human | EN-27, VS-60, AC-9 | Review `.harness/screenshots/` and the baseline PNGs | optional: baselines generated from the build and compared against screenshots of `docs/design/prototype-two-sum.html` |
| P-4 | `test/human/` tests | — | Add tests under `test/human/` | optional, but the human's own tests are the strongest check auto mode has |

No API keys, logins, paid plans, OAuth apps or third-party services are needed: the app is read-only, no-login, and makes no third-party requests at runtime (NFR-6).

<!-- preflight:begin -->
VITE_REPO_URL optional default-github-url
<!-- preflight:end -->
