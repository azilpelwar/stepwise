# Human-only needs

Worked around, blocked or resolved. Format: harness/rules/auto-mode.md.

## B-1 · S02 · worked-around
Need: `docker compose up --build` builds images that run `npm ci` inside Docker.
Why: NFR-7, AC-6 (SPEC.md:672, 708); `make fresh-clone`.
Alternative used: in this cloud sandbox, outbound HTTPS from `docker build` goes through a TLS-intercepting proxy whose CA the images don't trust, so `npm ci` fails. Images were built from temporary Dockerfile variants that add the proxy CA (`--network host`), then run with `--no-build`. The committed Dockerfiles are unchanged and unproven here.
What you do: on your machine or in GitHub Actions, run `docker compose up --build` (or `make fresh-clone`) once.
Then: AC-6 / NFR-7 rows move from `partial` to `delivered` when that passes.
