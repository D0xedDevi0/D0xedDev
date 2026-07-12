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
RUN npm ci --omit=dev
RUN npm --prefix devio-x402-server ci --omit=dev

COPY ml/requirements.txt ./ml/requirements.txt
RUN pip3 install --no-cache-dir -r ml/requirements.txt

COPY . .

# Build the baseline scam-detection artifact into every immutable app image.
# The bundled 100-row dataset is a smoke test, not a claim of production
# generalization; evaluation.json preserves the observed baseline evidence.
RUN python3 -m ml.pipelines.train --dataset ml/datasets/sample_tokens.csv --cv-folds 5 \
    && python3 -m ml.pipelines.evaluate --dataset ml/datasets/sample_tokens.csv \
    && python3 -c "import json, joblib; model = joblib.load('/app/ml/models/model.joblib'); report = json.load(open('/app/ml/models/evaluation.json')); assert hasattr(model, 'predict_proba'); assert report.get('roc_auc') is not None; print('ML artifacts verified')"

# Generate the Prisma client without shipping the dev-only Prisma CLI package in the
# runtime image. The generated client + engines remain in node_modules/.prisma and
# @prisma/client; the bulky prisma CLI package is kept out of the final layer.
RUN npx --yes --package=prisma@6.19.2 prisma generate --schema devio-x402-server/prisma/schema.prisma

EXPOSE 4020 5050

CMD ["bash", "scripts/container/start-app-plane.sh"]
