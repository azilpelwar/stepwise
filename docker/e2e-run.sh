#!/usr/bin/env bash
# Entry point of the `e2e` service in docker-compose.e2e.yml: install Linux dependencies inside the pinned Playwright
# image, then run Playwright with the given arguments, e.g. `--project=visual` or `--project=chromium --shard=1/4`.
# If web/package-lock.json moves to another @playwright/test version, Playwright stops with "Executable doesn't
# exist": bump the image tag in docker-compose.e2e.yml to the same version, then `make visual UPDATE=1`.
set -euo pipefail
cd /work
npm ci --no-audit --no-fund --loglevel=error
npm ci --prefix web --no-audit --no-fund --loglevel=error
cd web
exec npx playwright test "$@"
