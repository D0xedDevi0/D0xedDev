import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dockerfile = readFileSync(resolve(root, 'Dockerfile'), 'utf8');

assert.match(
  dockerfile,
  /python3 -m ml\.pipelines\.train --dataset ml\/datasets\/sample_tokens\.csv --cv-folds 5/,
  'runtime image must contain a reproducibly trained baseline model artifact',
);
assert.match(
  dockerfile,
  /python3 -m ml\.pipelines\.evaluate --dataset ml\/datasets\/sample_tokens\.csv/,
  'runtime image must contain evaluation metadata for the bundled baseline',
);
assert.ok(
  dockerfile.includes("joblib.load('/app/ml/models/model.joblib')") &&
    dockerfile.includes("json.load(open('/app/ml/models/evaluation.json'))"),
  'Docker build must load and validate both generated ML artifacts',
);
assert.ok(
  dockerfile.indexOf('python3 -m ml.pipelines.train') < dockerfile.indexOf('CMD ['),
  'model generation must happen before the runtime command',
);

console.log('ML image artifact contract passed');
