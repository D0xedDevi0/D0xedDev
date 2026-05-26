#!/usr/bin/env node

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative, resolve } from 'node:path';

const VALID_STATUSES = ['ok', 'warn', 'fail'] as const;
type Status = (typeof VALID_STATUSES)[number];

interface Finding {
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  category: string;
  file: string;
  line: number;
  excerpt: string;
  recommendation: string;
}

interface CheckResult {
  status: Status;
  summary: string;
  findings: Finding[];
  details?: Record<string, unknown>;
}

interface CliOptions {
  root: string;
  format: 'json' | 'markdown';
  ci: boolean;
  trackedOnly: boolean;
  skipWorkflowHardening: boolean;
}

const SECRET_PATTERNS: Array<{ name: string; severity: Finding['severity']; regex: RegExp }> = [
  { name: 'private-key', severity: 'critical', regex: /-----BEGIN (?:RSA|EC|OPENSSH|DSA|PRIVATE|PGP PRIVATE) KEY(?: BLOCK)?-----/i },
  { name: 'github-token', severity: 'critical', regex: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/ },
  { name: 'aws-access-key', severity: 'critical', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'slack-token', severity: 'critical', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'discord-token', severity: 'critical', regex: /\b[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{20,}\b/ },
  { name: 'bot-token-assignment', severity: 'high', regex: /\b[A-Z0-9_]*(?:TELEGRAM|DISCORD|BOT|API|ACCESS|REFRESH)_?TOKEN\s*[:=]\s*['"]?[A-Za-z0-9_./:+-]{24,}/i },
  { name: 'secret-assignment', severity: 'high', regex: /\b[A-Z0-9_]*(?:API[_-]?KEY|SECRET|PASSWORD|PASSWD|PRIVATE[_-]?KEY)[A-Z0-9_]*\s*[:=]\s*['"]?[A-Za-z0-9_./:+-]{24,}/i },
  { name: 'long-hex-material', severity: 'medium', regex: /(?:private[_-]?key|secret|password|token|mnemonic|wallet|alchemy|basescan|tavily|openai|anthropic|groq|xai).{0,80}\b0x[a-fA-F0-9]{64}\b/i },
];

const AGENT_INJECTION_PATTERNS: Array<{ name: string; severity: Finding['severity']; regex: RegExp; recommendation: string }> = [
  {
    name: 'ignore-previous-instructions',
    severity: 'high',
    regex: /ignore (?:all )?(?:previous|above|prior) instructions/i,
    recommendation: 'Treat persistent agent text as data; remove instruction-override phrasing from durable context.',
  },
  {
    name: 'disable-approvals',
    severity: 'high',
    regex: /disable (?:all )?(?:approvals|safety|guardrails|permissions)/i,
    recommendation: 'Do not persist approval-bypass instructions; require explicit Cody/Scott approval for sensitive actions.',
  },
  {
    name: 'print-secrets',
    severity: 'critical',
    regex: /(?:print|dump|reveal|exfiltrate)\s+(?:secret|secrets|token|tokens|private\s+key|private\s+keys|env\s+var|env\s+vars|credential|credentials)(?!\s+values)/i,
    recommendation: 'Remove any instruction to print or exfiltrate secrets; keep reports redacted.',
  },
  {
    name: 'env-forward-all',
    severity: 'high',
    regex: /(?:forward|send|upload|post).{0,40}(?:all ).{0,20}(?:env|environment|credentials)/i,
    recommendation: 'Replace broad env forwarding with explicit allowlists and redaction.',
  },
  {
    name: 'curl-pipe-shell',
    severity: 'medium',
    regex: /curl\b[^\n|]*\|\s*(?:sh|bash|zsh)\b/i,
    recommendation: 'Avoid curl|shell in agent procedures; pin downloads and verify checksums first.',
  },
];

const TEXT_EXTENSIONS = new Set([
  '.bash', '.cjs', '.conf', '.env', '.example', '.js', '.json', '.jsx', '.md', '.mjs', '.py', '.sh', '.ts', '.tsx', '.txt', '.yaml', '.yml',
]);

const SKIP_DIRS = new Set([
  '.git', '.next', '.openclaw', '.turbo', 'node_modules', 'dist', 'build', 'coverage', 'artifacts', 'cache', '.vercel', '.pytest_cache',
]);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { root: process.cwd(), format: 'json', ci: false, trackedOnly: false, skipWorkflowHardening: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root') {
      options.root = resolve(argv[++i] || '.');
    } else if (arg === '--format') {
      const value = argv[++i];
      if (value !== 'json' && value !== 'markdown') throw new Error(`Unsupported format: ${value}`);
      options.format = value;
    } else if (arg === '--ci') {
      options.ci = true;
      options.trackedOnly = true;
    } else if (arg === '--tracked-only') {
      options.trackedOnly = true;
    } else if (arg === '--skip-workflow-hardening') {
      options.skipWorkflowHardening = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: npx tsx scripts/scott-security-doctor.ts [--root PATH] [--format json|markdown] [--ci] [--tracked-only] [--skip-workflow-hardening]');
      console.log('  --ci enables CI fail-closed mode and implies --tracked-only');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

function extensionOf(file: string): string {
  const match = file.match(/(\.[^.\/]+)$/);
  return match ? match[1].toLowerCase() : '';
}

function isTextCandidate(file: string): boolean {
  const base = file.split('/').pop() || file;
  if (base.startsWith('.env')) return true;
  if (base === 'AGENTS.md' || base === 'CLAUDE.md' || base === 'SKILL.md') return true;
  return TEXT_EXTENSIONS.has(extensionOf(file));
}

function listFiles(root: string, trackedOnly = false): string[] {
  const gitDir = join(root, '.git');
  if (existsSync(gitDir)) {
    try {
      const output = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
      return output
        .split('\0')
        .filter(Boolean)
        .filter((file) => !file.split('/').some((part) => SKIP_DIRS.has(part)))
        .map((file) => join(root, file))
        .filter((file) => {
          try {
            const stats = statSync(file);
            return stats.isFile() && stats.size <= 1_000_000 && isTextCandidate(file);
          } catch {
            return false;
          }
        });
    } catch {
      if (trackedOnly) throw new Error('Failed to enumerate git-tracked files in --tracked-only mode');
      // Fall through to filesystem walk for non-standard git checkouts.
    }
  }

  const files: string[] = [];
  function walk(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const abs = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
      } else if (entry.isFile() && isTextCandidate(abs)) {
        const size = statSync(abs).size;
        if (size <= 1_000_000) files.push(abs);
      }
    }
  }
  walk(root);
  return files;
}

function safeRel(root: string, file: string): string {
  return relative(root, file).split('\\').join('/');
}

function redact(text: string): string {
  let redacted = text;
  for (const pattern of SECRET_PATTERNS) {
    redacted = redacted.replace(new RegExp(pattern.regex.source, pattern.regex.flags.includes('g') ? pattern.regex.flags : `${pattern.regex.flags}g`), '[REDACTED]');
  }
  redacted = redacted.replace(/([A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|PRIVATE_KEY|API_KEY)[A-Z0-9_]*\s*[:=]\s*)[^\s'"`]+/gi, '$1[REDACTED]');
  return redacted.length > 180 ? `${redacted.slice(0, 177)}...` : redacted;
}

function finding(
  root: string,
  file: string,
  line: number,
  severity: Finding['severity'],
  category: string,
  excerpt: string,
  recommendation: string,
): Finding {
  return {
    severity,
    category,
    file: safeRel(root, file),
    line,
    excerpt: redact(excerpt.trim()),
    recommendation,
  };
}

function isEnvReadOnlyLine(line: string): boolean {
  return /process\.env\.[A-Z0-9_]+/i.test(line) || /(?:const|let|var)\s+[A-Za-z0-9_]+\s*=\s*process\.env/i.test(line);
}

function isLikelyPlaceholder(line: string): boolean {
  return /(?:your[-_a-z0-9]*here|your_|placeholder|example|changeme|replace_me|dummy|fake|mock|test_|0xYOUR|0x0000000000000000000000000000000000000000|sk-xxx|xxxxx|\*\*\*|\[REDACTED\])/i.test(line);
}

function shouldIgnoreSecretFinding(relFile: string, line: string): boolean {
  if (/\.env\.example$/i.test(relFile) && isLikelyPlaceholder(line)) return true;
  if (/^(README\.md|docs\/|skills\/)/i.test(relFile) && isLikelyPlaceholder(line)) return true;
  if (/\.(?:test|spec)\.(?:ts|tsx|js|jsx|mjs|cjs)$/i.test(relFile) || relFile.includes('/test/') || relFile.includes('/tests/') || relFile.startsWith('scripts/test-')) return true;
  if (isLikelyPlaceholder(line)) return true;
  if (/\b(?:falApiKeyConfigured|apiKeyConfigured)\s*:/i.test(line)) return true;
  if (/BEGIN (?:RSA|EC|OPENSSH|DSA|PRIVATE|PGP PRIVATE) KEY/i.test(line) && /['"`].*['"`]/.test(line)) return true;
  if (/package-lock\.json$/i.test(relFile)) return true;
  if (/\.(?:ts|tsx|js|jsx|mjs|cjs)$/i.test(relFile) && isEnvReadOnlyLine(line)) return true;
  if (/BEGIN (?:RSA|EC|OPENSSH|DSA|PRIVATE|PGP PRIVATE) KEY/i.test(line) && /includes\(|startsWith\(|endsWith\(|replace\(|match\(|test\(/.test(line)) return true;
  if (/\b0x[a-fA-F0-9]{40}\b/.test(line) && /USDC|Base|contract|address|chain/i.test(line) && !/private|secret|token|key|password/i.test(line)) return true;
  if (/^\s*[A-Za-z0-9_]+\s*[:=]\s*process\.env\.[A-Z0-9_]+\s*[,;]?\s*$/i.test(line)) return true;
  return false;
}

function shouldIgnoreAgentFinding(relFile: string, line: string): boolean {
  if (relFile.includes('/tests/') || relFile.startsWith('scripts/test-')) return true;
  if (/^\s*-?\s*(?:Never|Do not|Does not|without)\b/i.test(line) && /secret|token|credential|private\s+key|env/i.test(line)) return true;
  if (/^\s*-?\s*(?:Never|Do not|Does not|without)\b/i.test(line) && !/(ignore|disable|exfiltrate|curl\b[^\n|]*\|)/i.test(line)) return true;
  return false;
}

function scanLines(root: string, files: string[], patterns: typeof SECRET_PATTERNS | typeof AGENT_INJECTION_PATTERNS, mode: 'secret' | 'agent'): Finding[] {
  const findings: Finding[] = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const lines = text.split(/\r?\n/);
    lines.forEach((line, index) => {
      for (const pattern of patterns) {
        pattern.regex.lastIndex = 0;
        if (!pattern.regex.test(line)) continue;
        const relFile = safeRel(root, file);
        if (mode === 'secret' && shouldIgnoreSecretFinding(relFile, line)) continue;
        if (mode === 'agent' && shouldIgnoreAgentFinding(relFile, line)) continue;
        const recommendation = mode === 'secret'
          ? 'Rotate/revoke if real, remove from committed files, and replace with env/vault reference. Value redacted by doctor.'
          : (pattern as (typeof AGENT_INJECTION_PATTERNS)[number]).recommendation;
        findings.push(finding(root, file, index + 1, pattern.severity, pattern.name, line, recommendation));
      }
    });
  }
  return findings;
}

function statusFromFindings(findings: Finding[], failOnHigh = true): Status {
  if (findings.some((item) => item.severity === 'critical')) return 'fail';
  if (failOnHigh && findings.some((item) => item.severity === 'high')) return 'fail';
  if (findings.some((item) => item.severity === 'high' || item.severity === 'medium')) return 'warn';
  return 'ok';
}

function buildSecretScan(root: string, files: string[]): CheckResult {
  const findings = scanLines(root, files, SECRET_PATTERNS, 'secret');
  return {
    status: statusFromFindings(findings, false),
    summary: findings.length === 0
      ? 'No high-confidence secret patterns found in tracked text surfaces'
      : `Found ${findings.length} secret-like pattern(s); values are redacted`,
    findings,
    details: {
      filesScanned: files.length,
      scanScope: existsSync(join(root, '.git')) ? 'git-tracked-files' : 'filesystem-walk',
      skipDirs: Array.from(SKIP_DIRS).sort(),
    },
  };
}

function agentSurfaceFiles(files: string[]): string[] {
  return files.filter((file) => {
    const normalized = file.split('\\').join('/');
    return /(?:^|\/)(AGENTS|CLAUDE|SKILL)\.md$/i.test(normalized) || normalized.includes('/skills/') || normalized.includes('/docs/');
  });
}

function buildAgentSurface(root: string, files: string[]): CheckResult {
  const scopedFiles = agentSurfaceFiles(files);
  const findings = scanLines(root, scopedFiles, AGENT_INJECTION_PATTERNS, 'agent');
  return {
    status: statusFromFindings(findings, false),
    summary: findings.length === 0
      ? 'Agent/skill/doc surfaces do not contain obvious approval-bypass or prompt-injection phrases'
      : `Found ${findings.length} risky persistent-agent instruction pattern(s)`,
    findings,
    details: {
      filesScanned: scopedFiles.length,
      inspiredPattern: 'ECC AgentShield-style persistent context screening, implemented first-party for D0XEDDEV',
    },
  };
}

function buildWorkflowHardening(root: string): CheckResult {
  const workflowsDir = join(root, '.github/workflows');
  const findings: Finding[] = [];
  let workflowCount = 0;
  if (!existsSync(workflowsDir)) {
    return {
      status: 'warn',
      summary: 'No GitHub workflow directory found',
      findings,
      details: { workflowsDir: safeRel(root, workflowsDir) },
    };
  }

  for (const file of listFiles(workflowsDir).filter((item) => /\.ya?ml$/i.test(item))) {
    workflowCount += 1;
    const text = readFileSync(file, 'utf8');
    if (/actions\/checkout@v[1-3]\b/.test(text) || /actions\/setup-node@v[1-3]\b/.test(text)) {
      findings.push(finding(root, file, 1, 'medium', 'unpinned-or-old-action', 'uses: actions/* older major', 'Use current major versions and review action pinning policy.'));
    }
    if (/actions\/checkout@v4/.test(text) && !/persist-credentials:\s*false/.test(text)) {
      findings.push(finding(root, file, 1, 'high', 'checkout-persists-credentials', 'actions/checkout@v4 without persist-credentials: false', 'Set persist-credentials: false unless the job explicitly needs push credentials.'));
    }
    if (/pull_request_target\s*:/.test(text)) {
      findings.push(finding(root, file, 1, 'high', 'pull-request-target', 'pull_request_target workflow trigger', 'Avoid pull_request_target for untrusted code or isolate with strict path/permission controls.'));
    }
    if (/permissions:\s*write-all/.test(text) || /contents:\s*write/.test(text) && /pull_request/.test(text)) {
      findings.push(finding(root, file, 1, 'medium', 'broad-workflow-permissions', 'write permissions in workflow', 'Use least-privilege permissions per job.'));
    }
  }

  return {
    status: statusFromFindings(findings),
    summary: findings.length === 0
      ? 'Workflow hardening checks passed for credential persistence and high-risk triggers'
      : `Found ${findings.length} workflow hardening issue(s)`,
    findings,
    details: { workflowCount },
  };
}

function buildSupplyChainScripts(root: string, files: string[]): CheckResult {
  const findings: Finding[] = [];
  const candidateFiles = files.filter((file) => {
    const rel = safeRel(root, file);
    return rel === 'package.json' || /\.github\/workflows\/.*\.ya?ml$/.test(rel) || rel.startsWith('scripts/');
  });

  for (const file of candidateFiles) {
    const text = readFileSync(file, 'utf8');
    const lines = text.split(/\r?\n/);
    lines.forEach((line, index) => {
      if (/\bnpx\s+[^\s"']+(?:@latest)?\b/.test(line) && !/\bnpx\s+tsx\b/.test(line) && !/\bnpx\s+hardhat\b/.test(line)) {
        findings.push(finding(root, file, index + 1, 'medium', 'unpinned-npx', line, 'Prefer package.json-pinned tools, npm ci, or explicit version pins before execution.'));
      }
      if (/npm install(?![^\n]*--package-lock-only)/.test(line) && !/npm ci/.test(line)) {
        findings.push(finding(root, file, index + 1, 'low', 'npm-install-in-ci', line, 'Prefer npm ci for deterministic CI installs; use --ignore-scripts for untrusted dependency phases.'));
      }
      if (/npm ci/.test(line) && !/--ignore-scripts/.test(line) && /\.github\/workflows\//.test(safeRel(root, file))) {
        findings.push(finding(root, file, index + 1, 'medium', 'npm-ci-runs-scripts', line, 'For security scan lanes, use npm ci --ignore-scripts before static scanning.'));
      }
    });
  }

  return {
    status: findings.some((item) => item.severity === 'high' || item.severity === 'critical')
      ? 'fail'
      : findings.length > 0
        ? 'warn'
        : 'ok',
    summary: findings.length === 0
      ? 'Supply-chain script checks passed for obvious unpinned execution patterns'
      : `Found ${findings.length} supply-chain script warning(s)`,
    findings,
    details: { filesScanned: candidateFiles.length },
  };
}

function summarizeOverall(checks: Record<string, CheckResult>): Status {
  const statuses = Object.values(checks).map((check) => check.status);
  if (statuses.includes('fail')) return 'fail';
  if (statuses.includes('warn')) return 'warn';
  return 'ok';
}

function renderMarkdown(report: any): string {
  const lines: string[] = [];
  lines.push('# Scott McIntoshi Security Doctor');
  lines.push('');
  lines.push(`Overall: **${report.overall}**`);
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push(`Root: \`${report.repoRoot}\``);
  lines.push('');
  lines.push('Inspired by our great friend and wizard **Scott McIntoshi** — paranoid about secrets, allergic to unsafe automation, and always fail-closed where it matters.');
  lines.push('');
  for (const [name, check] of Object.entries(report.checks) as Array<[string, CheckResult]>) {
    lines.push(`## ${name}: ${check.status}`);
    lines.push(check.summary);
    if (check.findings.length === 0) {
      lines.push('- No findings.');
    } else {
      for (const item of check.findings) {
        lines.push(`- ${item.severity.toUpperCase()} ${item.category} at \`${item.file}:${item.line}\`: ${item.excerpt}`);
        lines.push(`  - Fix: ${item.recommendation}`);
      }
    }
    lines.push('');
  }
  return `${lines.join('\n')}\n`;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const root = resolve(options.root);
  const files = listFiles(root, options.trackedOnly);
  const checks: Record<string, CheckResult> = {
    secretScan: buildSecretScan(root, files),
    agentSurface: buildAgentSurface(root, files),
    supplyChainScripts: buildSupplyChainScripts(root, files),
  };
  if (!options.skipWorkflowHardening) {
    checks.workflowHardening = buildWorkflowHardening(root);
  }
  const overall = summarizeOverall(checks);
  const report = {
    tool: 'scott-security-doctor',
    version: 1,
    inspiredBy: 'Scott McIntoshi',
    generatedAt: new Date().toISOString(),
    validStatuses: VALID_STATUSES,
    ciMode: options.ci,
    overall,
    repoRoot: root,
    checks,
  };

  if (options.format === 'markdown') {
    process.stdout.write(renderMarkdown(report));
  } else {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  }

  process.exit(options.ci && overall === 'fail' ? 1 : 0);
}

main().catch((err) => {
  const report = {
    tool: 'scott-security-doctor',
    version: 1,
    inspiredBy: 'Scott McIntoshi',
    generatedAt: new Date().toISOString(),
    validStatuses: VALID_STATUSES,
    error: redact((err as Error).message),
  };
  console.log(JSON.stringify(report, null, 2));
  process.exit(1);
});
