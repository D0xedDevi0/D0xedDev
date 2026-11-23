FROM node:20-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    PIP_BREAK_SYSTEM_PACKAGES=1

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       python3 \
       python3-pip \
       python3-venv \
       curl \
       ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json .npmrc ./
COPY devio-x402-server/package.json devio-x402-server/package-lock.json ./devio-x402-server/
# There is deliberately NO `npm ci` for the ROOT package.json. That tree belongs to the
# Next.js dashboard and the host-side scripts, and none of it runs in this container: the
# only JS entrypoint here is devio-x402-server/index.js (scripts/container/start-app-plane.sh).
# `node scripts/container/trace-runtime-closure.mjs` resolves that entrypoint's entire import
# graph with esbuild: 115 packages from devio-x402-server/node_modules and exactly three from
# the root tree -- bufferutil, node-gyp-build, utf-8-validate, the OPTIONAL native accelerators
# `ws` requires in a try/catch and runs fine without. Prisma generates into
# devio-x402-server/node_modules/.prisma/client, not the root, so it is unaffected. Installing
# the root tree cost ~1.9 GB of image in order to deliver those three packages.
# Re-run the trace if the entrypoint or either dependency tree changes.
#
# `npm cache clean` must run in the SAME layer as the install: the cache lives in
# /root/.npm and a later RUN cannot shrink an earlier layer (~900 MB measured inside
# the built image). The npm CLI is not needed at runtime; the deps stay. The root
# package.json/.npmrc stay COPYed above (four kilobytes, and it keeps the image
# self-describing) but nothing installs from them any more.
RUN npm --prefix devio-x402-server ci --omit=dev \
    && npm cache clean --force

COPY ml/requirements.txt ./ml/requirements.txt
RUN pip3 install --no-cache-dir -r ml/requirements.txt

# Build the baseline scam-detection artifact in its OWN cacheable layer, BEFORE the
# general `COPY . .`. Previously this ran after it, so every commit -- docs-only
# included -- retrained the model and cost ~9 minutes of build time. Only changes
# under ml/ invalidate this layer now. ml/ is self-contained (ml.* + stdlib/third
# party only), so it needs nothing from the repo root. Model artifacts are excluded
# in .dockerignore so a stray local file can never shadow the trained layer.
# The bundled 100-row dataset is a smoke test, not a claim of production
# generalization; evaluation.json preserves the observed baseline evidence.
COPY ml/ ./ml/
RUN python3 -m ml.pipelines.train --dataset ml/datasets/sample_tokens.csv --cv-folds 5 \
    && python3 -m ml.pipelines.evaluate --dataset ml/datasets/sample_tokens.csv \
    && python3 -c "import json, joblib; model = joblib.load('/app/ml/models/model.joblib'); report = json.load(open('/app/ml/models/evaluation.json')); assert hasattr(model, 'predict_proba'); assert report.get('roc_auc') is not None; print('ML artifacts verified')"

COPY . .

# Generate the Prisma client without shipping the dev-only Prisma CLI package in the
# runtime image. The generated client + engines remain in node_modules/.prisma and
# @prisma/client; the bulky prisma CLI package is kept out of the final layer.
# npx --package downloads the Prisma CLI into /root/.npm/_npx; drop that cache too --
# the generated client + engines in node_modules are what the runtime uses.
RUN npx --yes --package=prisma@6.19.2 prisma generate --schema devio-x402-server/prisma/schema.prisma \
    && rm -rf /root/.npm/_npx

EXPOSE 4020 5050

CMD ["bash", "scripts/container/start-app-plane.sh"]
