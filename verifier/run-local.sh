#!/usr/bin/env bash
# Runs the verifier on this machine without Docker: same runners as the image, host python3 and node, and the
# TypeScript 5 pinned in verifier/package-lock.json (installed into verifier/node_modules on first use).
# Usage: verifier/run-local.sh [content_dir]   (default: content/)
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
command -v python3 >/dev/null || { echo "run-local: python3 not found" >&2; exit 2; }
command -v node >/dev/null || { echo "run-local: node not found" >&2; exit 2; }
if [ -z "${TSC:-}" ]; then
  if [ ! -x "$here/node_modules/.bin/tsc" ]; then
    echo "run-local: installing TypeScript 5 into verifier/node_modules" >&2
    npm ci --prefix "$here" --no-audit --no-fund --silent >&2
  fi
  export TSC="$here/node_modules/.bin/tsc"
fi
case "$("$TSC" --version)" in
  "Version 5."*) ;;
  *) echo "run-local: $TSC is not TypeScript 5 ($("$TSC" --version))" >&2; exit 2 ;;
esac
exec "$here/verify.sh" "${1:-$here/../content}"
