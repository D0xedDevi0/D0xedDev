#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');
const strictMode = process.argv.includes('--strict');
const VALID_STATUSES: Array<'ok' | 'warn' | 'fail'> = ['ok', 'warn', 'fail'];

const dotenvCandidates = [
  process.env.DOTENV_CONFIG_PATH,
  join(repoRoot, '.env'),
  resolve(repoRoot, '..', '.env'),
].filter((value): value is string => Boolean(value));

for (const envPath of dotenvCandidates) {
  if (!existsSync(envPath)) continue;
  loadDotenv({ path: envPath });
  break;
}

const workflowPath = join(repoRoot, '.github/workflows/deploy-vps.yml');
const socialRuntimePath = join(repoRoot, 'skills/social-engine/scripts/social-runtime.ts');
const startEnginePath = join(repoRoot, 'skills/social-engine/scripts/start-engine.ts');
const contentGeneratorPath = join(repoRoot, 'skills/social-engine/scripts/content-generator.ts');
const llmRouterPath = join(repoRoot, 'lib/llm-router.ts');
const composeHealthPath = join(repoRoot, 'scripts/compose-health-check.sh');
const composeFilePath = join(repoRoot, 'docker-compose.yml');
const packageJsonPath = join(repoRoot, 'package.json');
const rootLockfilePath = join(repoRoot, 'package-lock.json');

const workflow = readTextIfExists(workflowPath);
const socialRuntime = readTextIfExists(socialRuntimePath);
const startEngine = readTextIfExists(startEnginePath);
const contentGenerator = readTextIfExists(contentGeneratorPath);
const llmRouter = readTextIfExists(llmRouterPath);
const composeHealth = readTextIfExists(composeHealthPath);
const rootComposeFile = readTextIfExists(composeFilePath);
const rootLockfile = readTextIfExists(rootLockfilePath);
const packageJson = readJsonIfExists(packageJsonPath);

interface CheckResult {
  status: 'ok' | 'warn' | 'fail';
  summary: string;
  details?: Record<string, unknown>;
}

interface PresenceResult {
  present: boolean;
  presentKeys: string[];
  missingKeys: string[];
}

function isSocialDryRun(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.SOCIAL_DRY_RUN !== 'false';
}

function readTextIfExists(path: string): string {
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

function readJsonIfExists(path: string): Record<string, any> {
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Record<string, any>;
  } catch {
    return {};
  }
}

function lockfileHasPackage(lockfileText: string, packagePath: string, versionRange: string | null): boolean {
  if (!lockfileText || !packagePath || !versionRange) return false;

  const packagePathJson = JSON.stringify(packagePath);
  const packageMarker = `${packagePathJson}: {`;
  const markerIndex = lockfileText.indexOf(packageMarker);
  if (markerIndex === -1) return false;

  const slice = lockfileText.slice(markerIndex, markerIndex + 400);
  const versionMatch = slice.match(/"version":\s*"([^"]+)"/);
  if (!versionMatch) return false;

  return versionSatisfiesRange(versionMatch[1], versionRange);
}

function versionSatisfiesRange(actualVersion: string, range: string): boolean {
  if (!actualVersion || !range) return false;

  const normalizedRange = range.trim();
  if (!normalizedRange) return false;

  if (normalizedRange.startsWith('^')) {
    const base = parseSemver(normalizedRange.slice(1));
    const actual = parseSemver(actualVersion);
    if (!base || !actual) return actualVersion === normalizedRange.slice(1);
    return actual.major === base.major && compareSemver(actual, base) >= 0;
  }

  if (normalizedRange.startsWith('~')) {
    const base = parseSemver(normalizedRange.slice(1));
    const actual = parseSemver(actualVersion);
    if (!base || !actual) return actualVersion === normalizedRange.slice(1);
    return actual.major === base.major && actual.minor === base.minor && compareSemver(actual, base) >= 0;
  }

  return actualVersion === normalizedRange;
}

function parseSemver(version: string): { major: number; minor: number; patch: number } | null {
  const match = version.trim().match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function compareSemver(
  a: { major: number; minor: number; patch: number },
  b: { major: number; minor: number; patch: number },
): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

function hasRequiredInstallMarker(dirPath: string, markerFile: string): boolean {
  return existsSync(join(dirPath, markerFile));
}

function presentKeys(keys: string[], env: NodeJS.ProcessEnv = process.env): PresenceResult {
  const present = keys.filter((key) => Boolean(env[key]?.trim()));
  const missing = keys.filter((key) => !present.includes(key));
  return {
    present: present.length > 0,
    presentKeys: present,
    missingKeys: missing,
  };
}

async function probeOllama(): Promise<CheckResult> {
  const baseUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) {
      return {
        status: 'warn',
        summary: `Ollama probe returned HTTP ${res.status}`,
        details: { baseUrl },
      };
    }

    return {
      status: 'ok',
      summary: 'Ollama is reachable',
      details: { baseUrl },
    };
  } catch (err) {
    return {
      status: 'warn',
      summary: `Ollama probe failed: ${(err as Error).message}`,
      details: { baseUrl },
    };
  }
}

function buildTwitterEnvCheck(env: NodeJS.ProcessEnv = process.env): CheckResult {
  const canonicalWrite = presentKeys([
    'TWITTER_API_KEY',
    'TWITTER_API_SECRET',
    'TWITTER_ACCESS_TOKEN',
    'TWITTER_ACCESS_SECRET',
  ], env);
  const aliasWrite = presentKeys([
    'X_API_KEY',
    'X_API_SECRET',
    'X_ACCESS_TOKEN',
    'X_ACCESS_SECRET',
    'X_ACCESS_TOKEN_SECRET',
  ], env);
  const canonicalRead = presentKeys(['TWITTER_BEARER_TOKEN'], env);
  const aliasRead = presentKeys(['X_BEARER_TOKEN'], env);
  const canonicalIdentity = presentKeys(['TWITTER_USER_ID', 'TWITTER_USERNAME', 'TWITTER_HANDLE'], env);
  const aliasIdentity = presentKeys(['X_USER_ID', 'X_USERNAME', 'X_HANDLE'], env);

  const writeReady = canonicalWrite.presentKeys.length === 4 || (
    presentKeys(['X_API_KEY', 'X_API_SECRET', 'X_ACCESS_TOKEN'], env).presentKeys.length === 3 &&
    presentKeys(['X_ACCESS_SECRET', 'X_ACCESS_TOKEN_SECRET'], env).present
  );
  const readReady = canonicalRead.present || aliasRead.present;
  const identityReady = canonicalIdentity.present || aliasIdentity.present;

  const aliasMode = canonicalWrite.present || canonicalRead.present || canonicalIdentity.present
    ? aliasWrite.present || aliasRead.present || aliasIdentity.present
      ? 'mixed'
      : 'canonical'
    : aliasWrite.present || aliasRead.present || aliasIdentity.present
      ? 'legacy-x'
      : 'missing';

  const dryRun = isSocialDryRun(env);
  const status: 'ok' | 'warn' | 'fail' = dryRun
    ? identityReady
      ? 'ok'
      : 'warn'
    : writeReady && readReady && identityReady
      ? 'ok'
      : 'fail';

  return {
    status,
    summary:
      status === 'ok'
        ? dryRun
          ? `Twitter dry-run readiness is satisfied via ${aliasMode} naming (identity present)`
          : `Twitter env ready via ${aliasMode} naming`
        : status === 'warn'
          ? dryRun
            ? `Twitter dry-run readiness is partial (identity missing) via ${aliasMode} naming`
            : `Twitter env partially configured via ${aliasMode} naming`
          : 'Twitter env missing for write/read/identity',
    details: {
      dryRun,
      aliasMode,
      writeReady,
      readReady,
      identityReady,
      canonicalWriteKeysPresent: canonicalWrite.presentKeys,
      aliasWriteKeysPresent: aliasWrite.presentKeys,
      canonicalReadKeysPresent: canonicalRead.presentKeys,
      aliasReadKeysPresent: aliasRead.presentKeys,
      canonicalIdentityKeysPresent: canonicalIdentity.presentKeys,
      aliasIdentityKeysPresent: aliasIdentity.presentKeys,
      notes: [
        'Checks canonical TWITTER_* envs and legacy X_* aliases without printing secret values.',
      ],
    },
  };
}

function buildDependencyCheck(): CheckResult {
  const declaredVersion =
    packageJson?.dependencies?.['twitter-api-v2'] ||
    packageJson?.devDependencies?.['twitter-api-v2'] ||
    null;
  const tsxDeclaredVersion =
    packageJson?.dependencies?.tsx ||
    packageJson?.devDependencies?.tsx ||
    null;

  const rootLockfilePresent = existsSync(rootLockfilePath);
  const composeDeployMode = rootComposeFile.includes('image: ${APP_IMAGE:?APP_IMAGE must be set (pin to immutable digest/tag)}');
  const runtimeDepsProvidedByImage = composeDeployMode;
  const hostWorkspaceInstallRequired = !runtimeDepsProvidedByImage;

  const twitterLockSatisfied = lockfileHasPackage(rootLockfile, 'node_modules/twitter-api-v2', declaredVersion);
  const tsxLockSatisfied = lockfileHasPackage(rootLockfile, 'node_modules/tsx', tsxDeclaredVersion);
  const tsxBinaryPresent = hasRequiredInstallMarker(join(repoRoot, 'node_modules/tsx'), 'package.json');
  const localNpxCacheTolerated = true;

  const blockers: string[] = [];
  if (!declaredVersion) {
    blockers.push('twitter-api-v2 missing from package.json');
  }
  if (!rootLockfilePresent) {
    blockers.push('package-lock.json missing at repo root');
  }
  if (!twitterLockSatisfied) {
    blockers.push('package-lock.json does not pin twitter-api-v2 at the declared version');
  }
  if (!tsxDeclaredVersion) {
    blockers.push('tsx missing from package.json devDependencies');
  }
  if (!tsxLockSatisfied) {
    blockers.push('package-lock.json does not pin tsx at the declared version');
  }
  if (hostWorkspaceInstallRequired && !tsxBinaryPresent) {
    blockers.push('host workspace requires tsx to be installed locally, but node_modules/tsx/package.json is missing');
  }

  const status: 'ok' | 'warn' | 'fail' = blockers.length === 0
    ? 'ok'
    : runtimeDepsProvidedByImage && blockers.every((item) => item.includes('node_modules/tsx/package.json is missing'))
      ? 'warn'
      : 'fail';

  return {
    status,
    summary:
      status === 'ok'
        ? runtimeDepsProvidedByImage
          ? 'Dependency declarations and lockfile are ready; compose image is expected to provide runtime packages'
          : 'Dependency declarations, lockfile, and host workspace install markers are ready'
        : status === 'warn'
          ? 'Compose image should provide runtime packages, but local workspace install markers are incomplete'
          : 'Dependency readiness is incomplete for the selected deploy mode',
    details: {
      declaredVersion,
      tsxDeclaredVersion,
      packageLockPath: rootLockfilePath,
      packageLockPresent: rootLockfilePresent,
      twitterLockSatisfied,
      tsxLockSatisfied,
      composeDeployMode,
      runtimeDepsProvidedByImage,
      hostWorkspaceInstallRequired,
      tsxBinaryPresent,
      localNpxCacheTolerated,
      blockers,
      notes: [
        'For compose deploys, APP_IMAGE is expected to contain runtime dependencies; the host repo only needs consistent manifests and lockfile state.',
        'Using npx tsx is acceptable even if local node_modules/tsx was pruned, as long as package.json and package-lock.json remain consistent.',
      ],
    },
  };
}

function buildDeployPathCheck(): CheckResult {
  const hasResolveTargetPath = workflow.includes('resolve_target_path');
  const usesVpsDeployPath = workflow.includes('VPS_DEPLOY_PATH');
  const logsResolvedRepoPath = workflow.includes('Resolved repo path: $TARGET_PATH');
  const logsRawInputPath = workflow.includes('__DEPLOY_INPUT_PATH__=$DEPLOY_PATH');
  const logsResolvedMarkerPath = workflow.includes('__RESOLVED_TARGET_PATH__=$TARGET_PATH');
  const exportsDeployPathOutputs = workflow.includes('deploy_path_input: ${{ steps.run-deploy.outputs.deploy_path_input }}');
  const exportsResolvedPathOutputs = workflow.includes('resolved_target_path: ${{ steps.run-deploy.outputs.resolved_target_path }}');
  const exportsVerifyPathOutputs = workflow.includes('verify_path_input: ${{ steps.verify.outputs.deploy_path_input }}');
  const exportsVerifyResolvedPathOutputs = workflow.includes('verify_resolved_target_path: ${{ steps.verify.outputs.resolved_target_path }}');
  const usesComposeScript = workflow.includes('scripts/deploy-compose.sh');

  return {
    status:
      hasResolveTargetPath &&
      usesVpsDeployPath &&
      logsResolvedRepoPath &&
      logsRawInputPath &&
      logsResolvedMarkerPath &&
      exportsDeployPathOutputs &&
      exportsResolvedPathOutputs &&
      exportsVerifyPathOutputs &&
      exportsVerifyResolvedPathOutputs
        ? 'ok'
        : hasResolveTargetPath || usesVpsDeployPath
          ? 'warn'
          : 'fail',
    summary:
      hasResolveTargetPath && usesVpsDeployPath
        ? 'Deploy workflow resolves VPS_DEPLOY_PATH upward to the nearest parent containing .git and surfaces both raw and resolved paths'
        : 'Deploy workflow path resolution logic appears incomplete',
    details: {
      sourcePathInspected: repoRoot,
      workflowPath,
      runtimePathRule: 'nearest parent containing .git starting from VPS_DEPLOY_PATH',
      hasResolveTargetPath,
      usesVpsDeployPath,
      logsResolvedRepoPath,
      logsRawInputPath,
      logsResolvedMarkerPath,
      exportsDeployPathOutputs,
      exportsResolvedPathOutputs,
      exportsVerifyPathOutputs,
      exportsVerifyResolvedPathOutputs,
      usesComposeScript,
      composeHealthPath,
      composeDiagnosticsOptIn: composeHealth.includes('COMPOSE_FAILURE_DIAGNOSTICS="${COMPOSE_FAILURE_DIAGNOSTICS:-false}"'),
    },
  };
}

function buildRepoStructureCheck(): CheckResult {
  const runtimeModuleReady = socialRuntime.includes('resolveTwitterEnv') && socialRuntime.includes('X_API_KEY');
  const entrypointReady = (startEngine.includes("import 'dotenv/config';") || startEngine.includes('loadRuntimeEnv')) && startEngine.includes('startSocialEngine');
  const generatorReady = contentGenerator.includes('generateTweet(') && contentGenerator.includes('callLlmWithFallback');

  return {
    status: runtimeModuleReady && entrypointReady && generatorReady ? 'ok' : 'warn',
    summary: runtimeModuleReady && entrypointReady && generatorReady
      ? 'Social engine runtime, entrypoint, and content generator files are present'
      : 'One or more social engine runtime files are missing expected wiring',
    details: {
      socialRuntimePath,
      startEnginePath,
      contentGeneratorPath,
      runtimeModuleReady,
      entrypointReady,
      generatorReady,
    },
  };
}

function buildLiveWriteApprovalCheck(env: NodeJS.ProcessEnv = process.env): CheckResult {
  const dryRun = isSocialDryRun(env);
  const approved = env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION';

  return {
    status: dryRun || approved ? 'ok' : 'fail',
    summary: dryRun
      ? 'Live social writes are locked by dry-run mode'
      : approved
        ? 'Live social write approval gate is explicitly satisfied'
        : 'Live social writes locked: SOCIAL_LIVE_POSTING_APPROVED approval phrase is absent',
    details: {
      dryRun,
      approved,
      requiredEnv: 'SOCIAL_LIVE_POSTING_APPROVED',
      notes: [
        'Doctor reports approval posture without printing the approval phrase or any secret values.',
        'Live posting requires SOCIAL_DRY_RUN=false plus the explicit approval phrase; dry-run remains safe when approval is absent.',
      ],
    },
  };
}

function buildLlmCheck(ollama: CheckResult, env: NodeJS.ProcessEnv = process.env): CheckResult {
  const groq = presentKeys(['GROQ_API_KEY'], env).present;
  const openrouter = presentKeys(['OPENROUTER_API_KEY', 'OPENROUTER_API_KEYS'], env).present;
  const xai = presentKeys(['XAI_API_KEY'], env).present;
  const openai = presentKeys(['OPENAI_API_KEY'], env).present;
  const anthropic = presentKeys(['ANTHROPIC_API_KEY'], env).present;

  const cloudReady = groq || openrouter || xai || openai || anthropic;
  const ollamaReady = ollama.status === 'ok';
  const fallbackOrderDetected =
    llmRouter.includes('ProviderName = "ollama" | "groq" | "openrouter" | "xai"') &&
    llmRouter.includes('XAI_API_KEY missing');

  const dryRun = isSocialDryRun(env);
  const dryRunFallbackAvailable = contentGenerator.includes('buildDryRunFallbackTweet(') &&
    contentGenerator.includes('buildDryRunFallbackReply(') &&
    contentGenerator.includes('LLM unavailable in DRY_RUN');

  const status: 'ok' | 'warn' | 'fail' = dryRun && dryRunFallbackAvailable
    ? 'ok'
    : ollamaReady || cloudReady
      ? xai || openrouter || groq || openai || anthropic
        ? 'ok'
        : 'warn'
      : 'fail';

  const blockers: string[] = [];
  if (!ollamaReady && !cloudReady && !(dryRun && dryRunFallbackAvailable)) {
    blockers.push('No reachable Ollama instance and no LLM API key configured for content generation.');
  }
  if (!xai && !openrouter && !groq && !openai && !anthropic && !(dryRun && dryRunFallbackAvailable)) {
    blockers.push('No cloud LLM API key is configured; content generation depends on local Ollama being live.');
  }

  return {
    status,
    summary:
      status === 'ok'
        ? dryRun && dryRunFallbackAvailable
          ? 'Dry-run content generation path is configured via deterministic fallback'
          : 'At least one content-generation path is configured'
        : status === 'warn'
          ? 'LLM fallback is degraded; content generation may depend on a single path'
          : 'Content generation is blocked because no LLM path is ready',
    details: {
      dryRun,
      dryRunFallbackAvailable,
      providerEnv: {
        GROQ_API_KEY: groq,
        OPENROUTER_API_KEY: openrouter,
        XAI_API_KEY: xai,
        OPENAI_API_KEY: openai,
        ANTHROPIC_API_KEY: anthropic,
      },
      ollama,
      blockers,
      notes: [
        'The social content generator calls callLlmWithFallback from lib/llm-router.ts.',
        'Doctor checks provider readiness without printing secret values.',
      ],
    },
  };
}

function buildBootBlockers(
  twitter: CheckResult,
  dependency: CheckResult,
  llm: CheckResult,
  liveWriteApproval: CheckResult,
): CheckResult {
  const dryRun = isSocialDryRun();
  const blockers: string[] = [];
  const nonBlockingWarnings: string[] = [];
  const dependencyBlockers = Array.isArray(dependency.details?.blockers)
    ? (dependency.details?.blockers as string[])
    : [];
  const runtimeDepsProvidedByImage = dependency.details?.runtimeDepsProvidedByImage === true;

  if (dependency.status !== 'ok') {
    if (runtimeDepsProvidedByImage) {
      blockers.push(`Dependency manifest/lockfile issue: ${dependencyBlockers.join('; ') || 'compose dependency readiness incomplete.'}`);
    } else {
      blockers.push(`Host dependency issue: ${dependencyBlockers.join('; ') || 'workspace install incomplete.'}`);
    }
  }
  if (dryRun) {
    if (twitter.status !== 'ok') {
      nonBlockingWarnings.push('Twitter live write/read paths are incomplete (acceptable in dry-run).');
    }
    if (llm.status !== 'ok') {
      nonBlockingWarnings.push('LLM live provider paths are incomplete (acceptable in dry-run with fallback).');
    }
  } else {
    if (liveWriteApproval.status !== 'ok') {
      blockers.push('Live social write approval gate is missing.');
    }
    if (llm.status === 'fail') {
      blockers.push('No LLM provider path is ready for content generation.');
    } else if (llm.status === 'warn') {
      blockers.push('LLM fallback is degraded; a single provider outage may stop content generation.');
    }
  }

  return {
    status: blockers.length === 0 ? 'ok' : blockers.length === 1 ? 'warn' : 'fail',
    summary: blockers.length === 0 ? 'No obvious social deploy blockers detected' : 'Social deploy blockers detected',
    details: {
      dryRun,
      blockers,
      nonBlockingWarnings,
    },
  };
}

async function main(): Promise<void> {
  const deployPath = buildDeployPathCheck();
  const repoStructure = buildRepoStructureCheck();
  const twitterEnv = buildTwitterEnvCheck();
  const dependency = buildDependencyCheck();
  const ollama = await probeOllama();
  const llm = buildLlmCheck(ollama);
  const liveWriteApproval = buildLiveWriteApprovalCheck();
  const boot = buildBootBlockers(twitterEnv, dependency, llm, liveWriteApproval);

  const overall: 'ok' | 'warn' | 'fail' = [
    deployPath.status,
    repoStructure.status,
    twitterEnv.status,
    liveWriteApproval.status,
    dependency.status,
    llm.status,
    boot.status,
  ].includes('fail')
    ? 'fail'
    : [
          deployPath.status,
          repoStructure.status,
          twitterEnv.status,
          liveWriteApproval.status,
          dependency.status,
          llm.status,
          boot.status,
        ].includes('warn')
      ? 'warn'
      : 'ok';

  const report = {
    tool: 'social-deploy-doctor',
    version: 1,
    generatedAt: new Date().toISOString(),
    validStatuses: VALID_STATUSES,
    strictMode,
    overall,
    repoRoot,
    checks: {
      deployPath,
      repoStructure,
      twitterEnv,
      liveWriteApproval,
      dependency,
      llm,
      boot,
    },
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(overall === "fail" || (strictMode && overall !== "ok") ? 1 : 0);
}

main().catch((err) => {
  const report = {
    tool: 'social-deploy-doctor',
    version: 1,
    generatedAt: new Date().toISOString(),
    validStatuses: VALID_STATUSES,
    repoRoot,
    error: (err as Error).message,
  };
  console.log(JSON.stringify(report, null, 2));
  process.exit(1);
});
