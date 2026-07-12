import { assertLiveWriteApprovedUnlessDryRun } from './live-write-approval.js';

export interface DiscordRuntimeConfig {
  token?: string;
  guildId?: string;
  channelId?: string;
  dryRun: boolean;
  configured: boolean;
}

export interface DiscordSendResult {
  ok: boolean;
  dryRun: boolean;
  messageId?: string;
}

export type DiscordFetcher = typeof fetch;

function firstDefined(...values: Array<string | undefined>): string | undefined {
  return values.find((value) => Boolean(value?.trim()))?.trim();
}

export function resolveDiscordRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env,
): DiscordRuntimeConfig {
  const token = firstDefined(
    env.BASED_NUKEM_DISCORD_BOT_TOKEN,
    env.DISCORD_BASED_NUKEM_BOT_TOKEN,
    env.NUKEM_DISCORD_BOT_TOKEN,
    env.DISCORD_BOT_TOKEN,
  );
  const guildId = firstDefined(env.BASED_NUKEM_DISCORD_SERVER_ID, env.DISCORD_SERVER_ID);
  const channelId = firstDefined(env.BASED_NUKEM_DISCORD_CHANNEL_ID, env.DISCORD_CHANNEL_ID);
  const dryRun = env.BASED_NUKEM_DISCORD_DRY_RUN !== 'false';
  return {
    token,
    guildId,
    channelId,
    dryRun,
    configured: Boolean(token && channelId),
  };
}

export class DiscordAdapter {
  private readonly config: DiscordRuntimeConfig;
  private readonly fetcher: DiscordFetcher;

  constructor(options: { env?: NodeJS.ProcessEnv; fetcher?: DiscordFetcher } = {}) {
    this.config = resolveDiscordRuntimeConfig(options.env ?? process.env);
    this.fetcher = options.fetcher ?? fetch;
  }

  getStatus(): DiscordRuntimeConfig {
    return { ...this.config, token: this.config.token ? '[SET]' : undefined };
  }

  async sendMessage(content: string): Promise<DiscordSendResult> {
    const normalized = content.trim();
    if (!normalized) throw new Error('Discord message content is required.');
    if (normalized.length > 2000) throw new Error('Discord message exceeds 2000 characters.');

    assertLiveWriteApprovedUnlessDryRun('Based NUKEM Discord message', this.config.dryRun);
    if (this.config.dryRun) return { ok: true, dryRun: true };
    if (!this.config.token || !this.config.channelId) {
      throw new Error('Discord bot token and channel ID are required for live writes.');
    }

    const response = await this.fetcher(
      `https://discord.com/api/v10/channels/${encodeURIComponent(this.config.channelId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bot ${this.config.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: normalized,
          allowed_mentions: { parse: [] },
        }),
      },
    );
    const body = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!response.ok) {
      throw new Error(`Discord API returned HTTP ${response.status}: ${body.message ?? 'request failed'}`);
    }
    return { ok: true, dryRun: false, messageId: body.id };
  }
}
