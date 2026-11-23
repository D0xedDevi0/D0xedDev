#!/usr/bin/env node
/**
 * trace-runtime-closure.mjs -- what does the app image ACTUALLY need?
 *
 * The container ships exactly two processes (scripts/container/start-app-plane.sh):
 *   node devio-x402-server/index.js   and   python3 -m ml.inference.predict
 * Everything else in the checkout -- the Next.js dashboard, the social engine, the
 * trading engine -- runs on the HOST, not in the container. This resolves the JS
 * entrypoint's entire import graph with esbuild and reports which packages are reachable
 * and which tree they resolve from, so the Dockerfile can avoid installing the rest.
 *
 *   node scripts/container/trace-runtime-closure.mjs          # report
 *   node scripts/container/trace-runtime-closure.mjs --json   # machine-readable
 *   ... --entry devio-x402-server/routes/agents.js            # trace something else
 *
 * Measured 2026-11-23 on this repo: 2,651 files, 115 packages from
 * devio-x402-server/node_modules, 3 from the root tree (bufferutil, node-gyp-build,
 * utf-8-validate -- `ws`'s optional native accelerators, loaded in a try/catch), and
 * 683 root-tree packages / 1.81 GB unreachable. That is why the Dockerfile has no
 * `npm ci` for the root package.json.
 *
 * Disclaimer: static analysis. A non-literal `require(variable)` is invisible here, so
 * esbuild's warnings are printed, not swallowed -- read them before trusting a prune.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; };
const entry = opt('--entry', 'devio-x402-server/index.js');
const asJson = argv.includes('--json');
const root = process.cwd();
const out = mkdtempSync(path.join(tmpdir(), 'closure-'));

const local = path.join(root, 'node_modules', '.bin', 'esbuild');
const cmd = existsSync(local) ? local : 'npx';
const pre = existsSync(local) ? [] : ['--yes', 'esbuild@0.27.2'];
execFileSync(cmd, [...pre, entry, '--bundle', '--platform=node', '--target=node20', '--format=cjs',
  `--outfile=${path.join(out, 'bundle.cjs')}`, `--metafile=${path.join(out, 'meta.json')}`,
  '--external:*.node', '--log-level=warning', '--log-limit=0'], { stdio: ['ignore', 'ignore', 'inherit'] });

const inputs = Object.keys(JSON.parse(readFileSync(path.join(out, 'meta.json'), 'utf8')).inputs || {});
const pkgOf = (rel) => {
  const seg = rel.split('node_modules/')[1];
  if (!seg) return null;
  const parts = seg.split('/');
  return parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
};
const reached = { 'devio-x402-server': new Set(), root: new Set() };
for (const f of inputs) {
  if (!f.includes('node_modules/')) continue;
  reached[f.startsWith('devio-x402-server/') ? 'devio-x402-server' : 'root'].add(pkgOf(f));
}
const nm = path.join(root, 'node_modules');
const dirSize = (p) => {
  let total = 0;
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f); else { try { total += statSync(f).size; } catch { /* unreadable */ } }
    }
  };
  walk(p);
  return total;
};
const unreachable = [];
let reachableRootSize = 0;
for (const e of readdirSync(nm, { withFileTypes: true })) {
  if (!e.isDirectory() || e.name.startsWith('.')) continue;
  const size = dirSize(path.join(nm, e.name));
  if (reached.root.has(e.name)) reachableRootSize += size; else unreachable.push([e.name, size]);
}
unreachable.sort((a, b) => b[1] - a[1]);

const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
if (asJson) {
  console.log(JSON.stringify({
    entry,
    files: inputs.length,
    reached: Object.fromEntries(Object.entries(reached).map(([k, v]) => [k, [...v].sort()])),
    unreachable: unreachable.map(([name, size]) => ({ name, bytes: size })),
    unreachableBytes: unreachable.reduce((a, [, s]) => a + s, 0),
  }, null, 2));
} else {
  const bytes = unreachable.reduce((a, [, s]) => a + s, 0);
  console.log(`entry          : ${entry}`);
  console.log(`closure files  : ${inputs.length}`);
  console.log(`reached pkgs   : ${reached['devio-x402-server'].size} from devio-x402-server/node_modules`
    + `, ${reached.root.size} from node_modules (${mb(reachableRootSize)})`);
  console.log(`  root reached : ${[...reached.root].sort().join(', ') || '(none)'}`);
  console.log(`UNREACHABLE    : ${unreachable.length} root packages, ${mb(bytes)}`);
  for (const [name, size] of unreachable.slice(0, 30)) console.log(`  ${mb(size).padStart(10)}  ${name}`);
  if (unreachable.length > 30) console.log(`  ... ${unreachable.length - 30} more`);
  console.log('\nIf the root tree is not installed in the image, only the "root reached" packages');
  console.log('must be provided another way -- and only if a runtime path actually needs them.');
}
