#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

function parseArgs(argv) {
  const args = { hermesHome: process.env.HERMES_HOME || '/opt/data', publicBaseUrl: process.env.BASE_MCP_CALLBACK_BASE_URL || '', mode: 'print' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--hermes-home') args.hermesHome = argv[++i];
    else if (arg === '--public-base-url') args.publicBaseUrl = argv[++i];
    else if (arg === '--mode') args.mode = argv[++i];
    else if (arg === '--help' || arg === '-h') {
      console.log(`Usage: node scripts/base-mcp-oauth-helper.mjs [--public-base-url URL]\n\nRuns 'hermes mcp login base-mcp', captures the Base OAuth URL, and prints operator steps.\nFor headless hosts, forward/callback handling still requires the browser callback to reach 127.0.0.1:<port>/callback on this host.\n`);
      process.exit(0);
    }
  }
  return args;
}

function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function extractAuthorizeUrl(text) {
  const match = text.match(/https:\/\/mcp\.base\.org\/authorize\?[^\s)]+/);
  return match ? match[0] : '';
}

function extractRedirectPort(authorizeUrl) {
  try {
    const u = new URL(authorizeUrl);
    const redirect = new URL(u.searchParams.get('redirect_uri'));
    return redirect.port;
  } catch {
    return '';
  }
}

function redactOAuthLog(text, authorizeUrl) {
  let redacted = text;
  if (authorizeUrl) {
    redacted = redacted.split(authorizeUrl).join('[BASE_MCP_AUTHORIZE_URL_REDACTED]');
  }
  return redacted.replace(/\b(code|state|token)=([^\s&,;"']+)/gi, '$1=[REDACTED]');
}

async function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = createServer();
    socket.once('error', () => resolve(true));
    socket.once('listening', () => socket.close(() => resolve(false)));
    socket.listen(Number(port), '127.0.0.1');
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = '/tmp/d0xeddev-base-mcp-oauth';
  mkdirSync(outDir, { recursive: true });
  const logPath = join(outDir, `login-${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
  const latestPath = join(outDir, 'latest.json');

  const env = { ...process.env, HERMES_HOME: args.hermesHome };
  const child = spawn('/opt/hermes/.venv/bin/hermes', ['mcp', 'login', 'base-mcp'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let combined = '';
  let authUrl = '';
  let port = '';
  let callbackListenerLikelyRunning = null;

  function consume(chunk) {
    const text = chunk.toString('utf8');
    combined += text;
    if (!authUrl) {
      authUrl = extractAuthorizeUrl(combined);
      if (authUrl) port = extractRedirectPort(authUrl);
    }
  }
  child.stdout.on('data', consume);
  child.stderr.on('data', consume);

  const started = Date.now();
  while (!authUrl && Date.now() - started < 45000 && child.exitCode === null) {
    await wait(250);
  }

  if (!authUrl) {
    writeFileSync(logPath, redactOAuthLog(combined, ''));
    console.error(`No Base OAuth URL captured yet. Log: ${logPath}`);
    child.kill('SIGTERM');
    process.exit(1);
  }

  if (port) {
    callbackListenerLikelyRunning = await isPortOpen(port);
  }

  const payload = {
    capturedAt: new Date().toISOString(),
    authorizeUrl: authUrl,
    redirectPort: port,
    callbackLocal: port ? `http://127.0.0.1:${port}/callback` : null,
    callbackPublicHint: args.publicBaseUrl && port ? `${args.publicBaseUrl.replace(/\/$/, '')}/callback -> 127.0.0.1:${port}/callback` : null,
    callbackListenerLikelyRunning,
    pid: child.pid,
    logPath,
  };
  writeFileSync(latestPath, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
  console.error(`\nOpen the authorizeUrl in a browser and complete Base Account auth. Keep this process alive until callback completes. Latest JSON: ${latestPath}\n`);

  const waitStarted = Date.now();
  while (Date.now() - waitStarted < 330000 && child.exitCode === null) {
    await wait(1000);
  }
  if (child.exitCode === null) child.kill('SIGTERM');
  writeFileSync(logPath, redactOAuthLog(combined, authUrl));

  const tokenPath = join(args.hermesHome, 'mcp-tokens', 'base-mcp.json');
  const tokenExists = existsSync(tokenPath);
  console.log(JSON.stringify({ completedAt: new Date().toISOString(), childExitCode: child.exitCode, tokenExists }, null, 2));
  process.exit(tokenExists ? 0 : 2);
}

main().catch((error) => {
  console.error(error?.stack || String(error));
  process.exit(1);
});
