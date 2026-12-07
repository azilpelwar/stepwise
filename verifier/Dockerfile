# Verifier image (EN-23, D-015): Python 3.12 for .py snippets, Node 22 for .js, TypeScript 5 (tsc --strict) for .ts.
# Build: docker build -t stepwise-verifier verifier
# Run:   docker run --rm -v "$PWD/content:/work/content:ro" stepwise-verifier
FROM node:22-slim AS node

FROM python:3.12-slim
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
WORKDIR /verifier
# TypeScript version pinned by verifier/package-lock.json, the same one run-local.sh uses.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force
ENV PATH="/verifier/node_modules/.bin:${PATH}" TSC=tsc PYTHONDONTWRITEBYTECODE=1
COPY run.py run.mjs verify.sh ./
RUN useradd --create-home verifier
USER verifier
ENTRYPOINT ["/verifier/verify.sh"]
CMD ["/work/content"]
