import { readFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WATCHLIST_PATH = resolve(__dirname, '../data/watchlist.json');

export interface WatchlistLane {
  label: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  handles: string[];
  topics: string[];
}

export interface WatchlistConfig {
  version: number;
  updatedAt: string;
  description: string;
  lanes: Record<string, WatchlistLane>;
  engagementPolicy: {
    maxOriginalPostsPerRun: number;
    maxEngagementWritesPerRun: number;
    preferOriginalSynthesisWhenApiBlocksReplies: boolean;
    avoid: string[];
  };
}

export interface WatchlistLaneMatch {
  id: string;
  label: string;
  priority: WatchlistLane['priority'];
  handles: string[];
  topics: string[];
}

export function normalizeWatchlistHandle(handle: string): string {
  return handle.replace(/^@/, '').trim().toLowerCase();
}

export async function loadWatchlistConfig(): Promise<WatchlistConfig> {
  const raw = await readFile(WATCHLIST_PATH, 'utf-8');
  const parsed = JSON.parse(raw) as WatchlistConfig;
  return parsed;
}

export function flattenWatchlistHandles(config: WatchlistConfig): string[] {
  const handles = Object.values(config.lanes).flatMap((lane) => lane.handles);
  return Array.from(new Set(handles.map((handle) => handle.replace(/^@/, '').trim()).filter(Boolean)));
}

export function findWatchlistLaneForHandle(
  config: WatchlistConfig,
  handle: string | undefined,
): WatchlistLaneMatch | undefined {
  const normalized = handle ? normalizeWatchlistHandle(handle) : '';
  if (!normalized) return undefined;

  for (const [id, lane] of Object.entries(config.lanes)) {
    if (lane.handles.some((candidate) => normalizeWatchlistHandle(candidate) === normalized)) {
      return { id, ...lane };
    }
  }

  return undefined;
}

export function buildWatchlistPromptContext(config: WatchlistConfig): string {
  const laneLines = Object.entries(config.lanes).map(([id, lane]) => {
    const handles = lane.handles.map((handle) => `@${handle.replace(/^@/, '')}`).join(', ');
    return `- ${lane.label} (${id}, ${lane.priority}): ${handles}; topics: ${lane.topics.join(', ')}`;
  });

  return [
    'PUBLIC WATCHLIST LANES:',
    ...laneLines,
    '',
    'ENGAGEMENT POLICY:',
    `- max original posts/run: ${config.engagementPolicy.maxOriginalPostsPerRun}`,
    `- max engagement writes/run: ${config.engagementPolicy.maxEngagementWritesPerRun}`,
    `- avoid: ${config.engagementPolicy.avoid.join(', ')}`,
  ].join('\n');
}
