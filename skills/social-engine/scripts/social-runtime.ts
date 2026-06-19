/**
 * Social Engine — Runtime Diagnostics + Env Normalization
 *
 * Centralizes startup diagnostics, platform parsing, and X/Twitter env alias
 * resolution so the engine can boot safely in dry-run mode even when live
 * platform dependencies are not fully installed yet.
 */

import { createRequire } from 'module';

export type PublishPlatform = 'twitter' | 'farcaster' | 'moltbook';
export type SocialPlatform = PublishPlatform | 'telegram' | 'discord';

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
  telegram: {
    enabled: boolean;
    configured: boolean;
    dryRun: boolean;
    nukemMode: 'disabled' | 'dry-run' | 'live';
    model: string;
  };
  discord: {
    enabled: boolean;
    configured: boolean;
    dryRun: boolean;
  };
}

export function isPublishPlatform(platform: SocialPlatform): platform is PublishPlatform {
  return platform === 'twitter' || platform === 'farcaster' || platform === 'moltbook';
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
      normalized === 'moltbook' ||
      normalized === 'telegram' ||
      normalized === 'discord'
    ) {
      seen.add(normalized);
    }
  }

  return seen.size > 0 ? Array.from(seen) : ['twitter'];
}

/**
 * Default LLM model for the Based NUKEM Telegram bot (@D0xDevbot).
 * Claude Haiku is the cost-efficient default — Opus-tier is too pricey for
 * always-on chat. Override per-deploy with BASED_NUKEM_TELEGRAM_MODEL.
 */
export const DEFAULT_BASED_NUKEM_TELEGRAM_MODEL = 'claude-haiku-4-5';

/**
 * Resolve the selectable model for the Based NUKEM Telegram bot.
 * Operator-configurable via BASED_NUKEM_TELEGRAM_MODEL (preferred) or the
 * shared BASED_NUKEM_MODEL fallback. The value is passed through to the LLM
 * router (see lib/llm-router) — e.g. "claude-haiku-4-5", "claude-opus-4-8",
 * "deepseek/deepseek-chat".
 */
export function resolveBasedNukemTelegramModel(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return (
    firstDefined(env.BASED_NUKEM_TELEGRAM_MODEL, env.BASED_NUKEM_MODEL) ??
    DEFAULT_BASED_NUKEM_TELEGRAM_MODEL
  );
}

export function hasTwitterApiDependency(probe?: () => boolean): boolean {
  if (probe) {
    return probe();
  }

  try {
    const require = createRequire(process.cwd() + '/skills/social-engine/scripts/social-runtime.ts');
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
  const telegramDryRun =
    env.BASED_NUKEM_TELEGRAM_DRY_RUN !== undefined
      ? env.BASED_NUKEM_TELEGRAM_DRY_RUN !== 'false'
      : dryRun;
  const discordDryRun =
    env.BASED_NUKEM_DISCORD_DRY_RUN !== undefined
      ? env.BASED_NUKEM_DISCORD_DRY_RUN !== 'false'
      : dryRun;
  const telegramToken = firstDefined(
    env.BASED_NUKEM_TELEGRAM_BOT_TOKEN,
    env.TELEGRAM_BASED_NUKEM_BOT_TOKEN,
    env.NUKEM_TELEGRAM_BOT_TOKEN,
    env.BASED_NUKEM_TELEGRAM_ALLOW_GENERIC_TOKEN === 'true' ? env.TELEGRAM_BOT_TOKEN : undefined,
  );
  const discordToken = firstDefined(
    env.BASED_NUKEM_DISCORD_BOT_TOKEN,
    env.DISCORD_BASED_NUKEM_BOT_TOKEN,
    env.NUKEM_DISCORD_BOT_TOKEN,
    env.DISCORD_BOT_TOKEN,
  );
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
    telegram: {
      enabled: enabledPlatforms.includes('telegram'),
      configured: Boolean(telegramToken),
      dryRun: telegramDryRun,
      nukemMode: enabledPlatforms.includes('telegram') && telegramToken
        ? telegramDryRun
          ? 'dry-run'
          : 'live'
        : 'disabled',
      model: resolveBasedNukemTelegramModel(env),
    },
    discord: {
      enabled: enabledPlatforms.includes('discord'),
      configured: Boolean(discordToken),
      dryRun: discordDryRun,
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
    `[social-runtime] telegram: ${diagnostics.telegram.enabled ? (diagnostics.telegram.configured ? diagnostics.telegram.nukemMode : 'enabled-unconfigured') : 'disabled'} (model: ${diagnostics.telegram.model})`,
    `[social-runtime] discord: ${diagnostics.discord.enabled ? (diagnostics.discord.configured ? (diagnostics.discord.dryRun ? 'enabled-dry-run' : 'enabled-live') : 'enabled-unconfigured') : 'disabled'}`,
  ];
}
