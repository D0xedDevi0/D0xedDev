#!/usr/bin/env tsx
/**
 * pm2-health-metrics.ts — PM2 Process Health Report
 *
 * Queries PM2 programmatically via `pm2 jlist` and outputs a structured JSON
 * health report suitable for external monitoring tools (Grafana, Datadog, etc.)
 *
 * Usage:
 *   npx tsx scripts/pm2-health-metrics.ts
 *   npx tsx scripts/pm2-health-metrics.ts --pretty   # Pretty-printed JSON
 *
 * Output format: structured JSON to stdout
 * Exit codes:
 *   0 — all processes online
 *   1 — one or more processes errored or stopped
 *   2 — pm2 not available
 */

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// ─── Colours (TTY only) ───────────────────────────────────────────────────────

const isTTY = process.stdout.isTTY;
const GREEN  = isTTY ? '\x1b[0;32m'  : '';
const YELLOW = isTTY ? '\x1b[1;33m'  : '';
const RED    = isTTY ? '\x1b[0;31m'  : '';
const CYAN   = isTTY ? '\x1b[0;36m'  : '';
const NC     = isTTY ? '\x1b[0m'     : '';

function info(msg: string)    { process.stderr.write(`${CYAN}[INFO]${NC}  ${msg}\n`); }
function warn(msg: string)    { process.stderr.write(`${YELLOW}[WARN]${NC}  ${msg}\n`); }
function err(msg: string)     { process.stderr.write(`${RED}[ERROR]${NC} ${msg}\n`); }

// ─── Types ────────────────────────────────────────────────────────────────────

interface Pm2ProcessEnv {
  status:           string;
  pm_uptime:        number;
  restart_time:     number;
  unstable_restarts: number;
  created_at:       number;
  pm_out_log_path:  string;
  pm_err_log_path:  string;
}

interface Pm2ProcessMonit {
  memory: number;
  cpu:    number;
}

interface Pm2Process {
  name:    string;
  pid:     number | null;
  pm_id:   number;
  pm2_env: Pm2ProcessEnv;
  monit:   Pm2ProcessMonit;
}

interface ProcessReport {
  name:              string;
  pm_id:             number;
  pid:               number | null;
  status:            string;
  memory_mb:         number;
  cpu_pct:           number;
  uptime_seconds:    number;
  restarts:          number;
  unstable_restarts: number;
  out_log:           string;
  err_log:           string;
}

interface SystemReport {
  disk_usage_pct:      number | null;
  available_memory_mb: number | null;
}

interface HealthReport {
  generated_at:     string;
  pm2_available:    boolean;
  processes:        ProcessReport[];
  aggregate: {
    total:          number;
    online:         number;
    errored:        number;
    stopped:        number;
    total_memory_mb: number;
  };
  system:           SystemReport;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getPm2List(): Pm2Process[] | null {
  try {
    const raw = execSync('pm2 jlist', { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
    return JSON.parse(raw) as Pm2Process[];
  } catch {
    return null;
  }
}

function getDiskUsage(): number | null {
  try {
    const out = execSync("df / | awk 'NR==2{print $5}'", { stdio: ['ignore', 'pipe', 'pipe'] })
      .toString()
      .trim()
      .replace('%', '');
    const val = parseInt(out, 10);
    return isNaN(val) ? null : val;
  } catch {
    return null;
  }
}

function getAvailableMemoryMb(): number | null {
  // Linux: read /proc/meminfo; macOS: use vm_stat
  try {
    const meminfo = readFileSync('/proc/meminfo', 'utf-8');
    const match = meminfo.match(/MemAvailable:\s+(\d+)\s+kB/);
    if (match) {
      return Math.round(parseInt(match[1], 10) / 1024);
    }
  } catch {
    // Not Linux — try macOS
    try {
      const vmStat = execSync('vm_stat', { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
      const pagesFreeMatch = vmStat.match(/Pages free:\s+(\d+)/);
      const pagesInactiveMatch = vmStat.match(/Pages inactive:\s+(\d+)/);
      if (pagesFreeMatch && pagesInactiveMatch) {
        const pagesFree     = parseInt(pagesFreeMatch[1], 10);
        const pagesInactive = parseInt(pagesInactiveMatch[1], 10);
        return Math.round(((pagesFree + pagesInactive) * 4096) / (1024 * 1024));
      }
    } catch {
      // Ignore
    }
  }
  return null;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const pretty = args.includes('--pretty');

info('Querying PM2 process list…');
const pm2List = getPm2List();

const report: HealthReport = {
  generated_at:  new Date().toISOString(),
  pm2_available: pm2List !== null,
  processes:     [],
  aggregate: {
    total:           0,
    online:          0,
    errored:         0,
    stopped:         0,
    total_memory_mb: 0,
  },
  system: {
    disk_usage_pct:      getDiskUsage(),
    available_memory_mb: getAvailableMemoryMb(),
  },
};

if (pm2List === null) {
  err('pm2 command not found or failed. Is PM2 installed and running?');
  err('  Install: npm install -g pm2');
  err('  Start:   pm2 start ecosystem.config.js');
  console.log(JSON.stringify(report, null, pretty ? 2 : 0));
  process.exit(2);
}

const now = Date.now();

for (const proc of pm2List) {
  const status        = proc.pm2_env?.status ?? 'unknown';
  const memBytes      = proc.monit?.memory ?? 0;
  const memMb         = Math.round((memBytes / (1024 * 1024)) * 100) / 100;
  const cpu           = proc.monit?.cpu ?? 0;
  const uptimeMs      = proc.pm2_env?.pm_uptime
    ? now - proc.pm2_env.pm_uptime
    : 0;
  const uptimeSec     = Math.floor(uptimeMs / 1000);
  const restarts      = proc.pm2_env?.restart_time ?? 0;
  const unstableRestarts = proc.pm2_env?.unstable_restarts ?? 0;

  const processReport: ProcessReport = {
    name:              proc.name,
    pm_id:             proc.pm_id,
    pid:               proc.pid ?? null,
    status,
    memory_mb:         memMb,
    cpu_pct:           cpu,
    uptime_seconds:    uptimeSec,
    restarts,
    unstable_restarts: unstableRestarts,
    out_log:           proc.pm2_env?.pm_out_log_path ?? '',
    err_log:           proc.pm2_env?.pm_err_log_path ?? '',
  };

  report.processes.push(processReport);
  report.aggregate.total++;
  report.aggregate.total_memory_mb += memMb;

  if (status === 'online') {
    report.aggregate.online++;
  } else if (status === 'errored') {
    report.aggregate.errored++;
  } else {
    report.aggregate.stopped++;
  }
}

report.aggregate.total_memory_mb = Math.round(report.aggregate.total_memory_mb * 100) / 100;

// ─── TTY summary ─────────────────────────────────────────────────────────────

if (isTTY) {
  info(`Found ${report.aggregate.total} PM2 processes`);

  for (const p of report.processes) {
    const statusColor = p.status === 'online'  ? GREEN
                      : p.status === 'errored' ? RED
                      : YELLOW;
    const line = `  ${statusColor}${p.status.padEnd(8)}${NC} ` +
                 `${p.name.padEnd(24)} ` +
                 `pid=${String(p.pid ?? '-').padEnd(8)} ` +
                 `mem=${p.memory_mb.toFixed(1)}MB  ` +
                 `cpu=${p.cpu_pct}%  ` +
                 `up=${p.uptime_seconds}s  ` +
                 `restarts=${p.restarts}`;
    process.stderr.write(line + '\n');
  }

  const diskStr = report.system.disk_usage_pct !== null
    ? `${report.system.disk_usage_pct}%`
    : 'n/a';
  const memStr  = report.system.available_memory_mb !== null
    ? `${report.system.available_memory_mb}MB`
    : 'n/a';

  info(`System: disk used=${diskStr}  avail_mem=${memStr}`);
  info(`Aggregate: online=${report.aggregate.online}/${report.aggregate.total}  errored=${report.aggregate.errored}  total_mem=${report.aggregate.total_memory_mb}MB`);
}

// ─── JSON output (always to stdout) ─────────────────────────────────────────

console.log(JSON.stringify(report, null, pretty ? 2 : 0));

// ─── Exit code ───────────────────────────────────────────────────────────────

if (report.aggregate.errored > 0) {
  process.exit(1);
}
