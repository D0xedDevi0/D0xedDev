/**
 * Social Engine — Runtime Diagnostics + Env Normalization
 *
 * Centralizes startup diagnostics, platform parsing, and X/Twitter env alias
 * resolution so the engine can boot safely in dry-run mode even when live
 * platform dependencies are not fully installed yet.
 */

import { createRequire } from 'module';

export type SocialPlatform = 'twitter' | 'farcaster' | 'moltbook';

export interface TwitterEnvConfig {
  apiKey?: string;
  apiSecret?: string;
  accessToken?: string;
  accessSecret?: string;
  bearerToken?: string;
  userId?: string;
  username?: string;
  handle?: string;
  usesLegacyAliases: boolean;
}

export interface SocialRuntimeDiagnostics {
  cwd: string;
  dryRun: boolean;
  enabledPlatforms: SocialPlatform[];
  twitter: {
    enabled: boolean;
    dependencyAvailable: boolean;
    writeConfigured: boolean;
    liveWriteApproved: boolean;
    readConfigured: boolean;
    identityConfigured: boolean;
    aliases: 'canonical' | 'legacy-x';
  };
  farcaster: {
    enabled: boolean;
    configured: boolean;
    dryRun: boolean;
  };
  moltbook: {
    enabled: boolean;
    configured: boolean;
    dryRun: boolean;
  };
}

function firstDefined(...values: Array<string | undefined>): string | undefined {
  return values.find((value) => typeof value === 'string' && value.trim().length > 0);
}

export function resolveTwitterEnv(
  env: NodeJS.ProcessEnv = process.env,
): TwitterEnvConfig {
  const apiKey = firstDefined(env.TWITTER_API_KEY, env.X_API_KEY);
  const apiSecret = firstDefined(env.TWITTER_API_SECRET, env.X_API_SECRET);
  const accessToken = firstDefined(env.TWITTER_ACCESS_TOKEN, env.X_ACCESS_TOKEN);
  const accessSecret = firstDefined(
    env.TWITTER_ACCESS_SECRET,
    env.TWITTER_ACCESS_TOKEN_SECRET,
    env.X_ACCESS_SECRET,
    env.X_ACCESS_TOKEN_SECRET,
  );
  const bearerToken = firstDefined(env.TWITTER_BEARER_TOKEN, env.X_BEARER_TOKEN);
  const userId = firstDefined(env.TWITTER_USER_ID, env.X_USER_ID);
  const username = firstDefined(env.TWITTER_USERNAME, env.X_USERNAME, env.TWITTER_HANDLE, env.X_HANDLE);

  const usesLegacyAliases = Boolean(
    (!env.TWITTER_API_KEY && env.X_API_KEY) ||
      (!env.TWITTER_API_SECRET && env.X_API_SECRET) ||
      (!env.TWITTER_ACCESS_TOKEN && env.X_ACCESS_TOKEN) ||
      (!env.TWITTER_ACCESS_SECRET && !env.TWITTER_ACCESS_TOKEN_SECRET && (env.X_ACCESS_SECRET || env.X_ACCESS_TOKEN_SECRET)) ||
      (!env.TWITTER_BEARER_TOKEN && env.X_BEARER_TOKEN) ||
      (!env.TWITTER_USERNAME && !env.TWITTER_HANDLE && (env.X_USERNAME || env.X_HANDLE)) ||
      (!env.TWITTER_USER_ID && env.X_USER_ID),
  );

  return {
    apiKey,
    apiSecret,
    accessToken,
    accessSecret,
    bearerToken,
    userId,
    username,
    handle: username,
    usesLegacyAliases,
  };
}

export function parseEnabledPlatforms(
  env: NodeJS.ProcessEnv = process.env,
): SocialPlatform[] {
  const raw = env.SOCIAL_PLATFORMS_ENABLED ?? 'twitter';
  const seen = new Set<SocialPlatform>();

  for (const candidate of raw.split(',')) {
    const normalized = candidate.trim().toLowerCase();
    if (
      normalized === 'twitter' ||
      normalized === 'farcaster' ||
      normalized === 'moltbook'
    ) {
      seen.add(normalized);
    }
  }

  return seen.size > 0 ? Array.from(seen) : ['twitter'];
}

export function hasTwitterApiDependency(probe?: () => boolean): boolean {
  if (probe) {
    return probe();
  }

  try {
    const require = createRequire(import.meta.url);
    require.resolve('twitter-api-v2');
    return true;
  } catch {
    return false;
  }
}

export function getSocialRuntimeDiagnostics(
  env: NodeJS.ProcessEnv = process.env,
  options: {
    twitterDependencyAvailable?: boolean;
    cwd?: string;
  } = {},
): SocialRuntimeDiagnostics {
  const enabledPlatforms = parseEnabledPlatforms(env);
  const twitter = resolveTwitterEnv(env);
  const dryRun = env.SOCIAL_DRY_RUN !== 'false';
  const farcasterDryRun =
    env.FARCASTER_DRY_RUN !== undefined
      ? env.FARCASTER_DRY_RUN !== 'false'
      : dryRun;
  const moltbookDryRun =
    env.MOLTBOOK_DRY_RUN !== undefined
      ? env.MOLTBOOK_DRY_RUN !== 'false'
      : dryRun;
  const dependencyAvailable =
    options.twitterDependencyAvailable ?? hasTwitterApiDependency();
  const liveWriteApproved = env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION';

  return {
    cwd: options.cwd ?? process.cwd(),
    dryRun,
    enabledPlatforms,
    twitter: {
      enabled: enabledPlatforms.includes('twitter'),
      dependencyAvailable,
      writeConfigured: Boolean(
        twitter.apiKey &&
          twitter.apiSecret &&
          twitter.accessToken &&
          twitter.accessSecret,
      ),
      liveWriteApproved,
      readConfigured: Boolean(twitter.bearerToken),
      identityConfigured: Boolean(twitter.userId || twitter.username),
      aliases: twitter.usesLegacyAliases ? 'legacy-x' : 'canonical',
    },
    farcaster: {
      enabled: enabledPlatforms.includes('farcaster'),
      configured: Boolean(env.FARCASTER_API_KEY && env.FARCASTER_SIGNER_UUID),
      dryRun: farcasterDryRun,
    },
    moltbook: {
      enabled: enabledPlatforms.includes('moltbook'),
      configured: Boolean(env.MOLTBOOK_API_KEY),
      dryRun: moltbookDryRun,
    },
  };
}

export function canPollTwitterMentions(
  diagnostics: SocialRuntimeDiagnostics,
): boolean {
  return Boolean(
    diagnostics.twitter.enabled &&
      diagnostics.twitter.dependencyAvailable &&
      diagnostics.twitter.readConfigured &&
      diagnostics.twitter.identityConfigured,
  );
}

export function canStartListenerOnly(
  diagnostics: SocialRuntimeDiagnostics,
): boolean {
  return canPollTwitterMentions(diagnostics);
}

export function canStartLivePosting(
  diagnostics: SocialRuntimeDiagnostics,
): boolean {
  return Boolean(
    diagnostics.twitter.enabled &&
      diagnostics.twitter.dependencyAvailable &&
      diagnostics.twitter.writeConfigured &&
      diagnostics.twitter.liveWriteApproved &&
      diagnostics.twitter.readConfigured &&
      diagnostics.twitter.identityConfigured,
  );
}

export function formatSocialRuntimeDiagnostics(
  diagnostics: SocialRuntimeDiagnostics,
): string[] {
  return [
    `[social-runtime] cwd: ${diagnostics.cwd}`,
    `[social-runtime] dry run: ${diagnostics.dryRun}`,
    `[social-runtime] platforms: ${diagnostics.enabledPlatforms.join(', ')}`,
    `[social-runtime] twitter dependency: ${diagnostics.twitter.dependencyAvailable ? 'ready' : 'missing'}`,
    `[social-runtime] twitter aliases: ${diagnostics.twitter.aliases}`,
    `[social-runtime] twitter write: ${diagnostics.twitter.writeConfigured ? 'ready' : 'missing'}`,
    `[social-runtime] twitter live approval: ${diagnostics.twitter.liveWriteApproved ? 'approved' : 'locked'}`,
    `[social-runtime] twitter read: ${diagnostics.twitter.readConfigured ? 'ready' : 'missing'}`,
    `[social-runtime] twitter identity: ${diagnostics.twitter.identityConfigured ? 'ready' : 'missing'}`,
    `[social-runtime] farcaster: ${diagnostics.farcaster.enabled ? (diagnostics.farcaster.configured ? (diagnostics.farcaster.dryRun ? 'enabled-dry-run' : 'enabled-live') : 'enabled-unconfigured') : 'disabled'}`,
    `[social-runtime] moltbook: ${diagnostics.moltbook.enabled ? (diagnostics.moltbook.configured ? (diagnostics.moltbook.dryRun ? 'enabled-dry-run' : 'enabled-live') : 'enabled-unconfigured') : 'disabled'}`,
  ];
}
