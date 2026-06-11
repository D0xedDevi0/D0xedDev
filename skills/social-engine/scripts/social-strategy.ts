/**
 * Social Engine — Social Strategy
 *
 * Pure schedule-aware strategy helpers for mapping local time and optional
 * scheduler slot keys into audience state, mood, style, and prompt context.
 */

import type { ContentStyle } from './content-generator.js';

export type ScheduleSlotKey =
  | 'gmbm'
  | 'flagship_thread'
  | 'prime_engagement'
  | 'degen_pulse'
  | 'global_alpha_watch'
  | 'weekly_reset';

export interface ScheduleInput {
  now?: Date | string | number;
  timezone?: string;
  slotKey?: ScheduleSlotKey | null;
}

export interface ScheduleContext {
  slotKey: ScheduleSlotKey;
  timezone: string;
  isoNow: string;
  localDay: string;
  localWeekday: string;
  localDayIndex: number;
  localHour: number;
  localMinute: number;
  audienceState: string;
  mood: string;
  style: ContentStyle;
  behavior: string;
  slotLabel: string;
  promptAddenda: string[];
}

export interface ScheduleBrief {
  slotKey: ScheduleSlotKey;
  audienceState: string;
  mood: string;
  style: ContentStyle;
  behavior: string;
  intent: string;
  tone: string;
  authorityMode: boolean;
  slotLabel: string;
  summary: string;
  promptAddenda: string[];
}

interface SlotProfile {
  audienceState: string;
  mood: string;
  style: ContentStyle;
  behavior: string;
  intent: string;
  tone: string;
  authorityMode: boolean;
  slotLabel: string;
  promptAddenda: string[];
}

const DEFAULT_TIMEZONE = 'America/New_York';

const DAY_INDEX: Record<string, number> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

const SLOT_PROFILES: Record<ScheduleSlotKey, SlotProfile> = {
  gmbm: {
    audienceState: 'builder_morning',
    mood: 'optimistic',
    style: 'community',
    behavior: 'warm_open',
    intent: 'builder_roll_call',
    tone: 'warm human builder energy',
    authorityMode: false,
    slotLabel: 'Good morning, Based morning',
    promptAddenda: [
      'Lead with momentum and camaraderie for builders starting their day.',
      'Keep the tone lightweight, social, energizing, and life-like.',
      'A tiny lived-in detail like coffee, NYC morning light, or shipping energy is welcome when natural.',
    ],
  },
  flagship_thread: {
    audienceState: 'midday_decision_makers',
    mood: 'focused',
    style: 'alpha',
    behavior: 'flagship',
    intent: 'flagship_narrative',
    tone: 'authority-led builder conviction',
    authorityMode: true,
    slotLabel: 'Flagship thread',
    promptAddenda: [
      'Sound credible, high-signal, and worth bookmarking.',
      'Anchor the message in synthesis, insight, or sharp framing instead of generic hype.',
      'Feel human and confident, not robotic or over-polished.',
    ],
  },
  prime_engagement: {
    audienceState: 'active_feed_scrollers',
    mood: 'responsive',
    style: 'community',
    behavior: 'engagement',
    intent: 'conversation_hook',
    tone: 'magnetic conversational confidence',
    authorityMode: false,
    slotLabel: 'Prime engagement',
    promptAddenda: [
      'Bias toward replies, quotes, and conversation hooks.',
      'Make the post easy to react to without feeling empty or templated.',
    ],
  },
  degen_pulse: {
    audienceState: 'night_owl_degens',
    mood: 'charged',
    style: 'shitpost',
    behavior: 'pulse',
    intent: 'late_night_signal',
    tone: 'fast punchy degen charisma',
    authorityMode: false,
    slotLabel: 'Degen pulse',
    promptAddenda: [
      'Keep cadence fast, punchy, and slightly chaotic in a controlled way.',
      'Prioritize immediacy, nightlife energy, and insider-feeling language.',
    ],
  },
  global_alpha_watch: {
    audienceState: 'global_overseas_builders',
    mood: 'scanning',
    style: 'alpha',
    behavior: 'curated_signal',
    intent: 'based_chads_alpha_repost_watch',
    tone: 'sharp global alpha scout with builder conviction',
    authorityMode: true,
    slotLabel: 'Global alpha watch',
    promptAddenda: [
      'Scan for overseas Base ecosystem alpha and Based Chads signals that US hours may miss.',
      'Bias toward repost-worthy public alpha from Based Chads, Base, Coinbase, Base App, and trusted ecosystem builders.',
      'Synthesize a short D0xedDev take before posting; do not tag-spam, overclaim, or give financial advice.',
    ],
  },
  weekly_reset: {
    audienceState: 'macro_resetters',
    mood: 'reflective',
    style: 'alpha',
    behavior: 'reset',
    intent: 'weekly_reset',
    tone: 'clear reflective strategic energy',
    authorityMode: true,
    slotLabel: 'Weekly reset',
    promptAddenda: [
      'Zoom out and frame the week with priorities, lessons, or direction.',
      'Balance clarity and conviction without sounding corporate.',
    ],
  },
};

function isScheduleInput(value: unknown): value is ScheduleInput {
  return Boolean(
    value &&
      typeof value === 'object' &&
      ('now' in value || 'timezone' in value || 'slotKey' in value),
  );
}

function isScheduleContext(value: unknown): value is ScheduleContext {
  return Boolean(
    value &&
      typeof value === 'object' &&
      'isoNow' in value &&
      'localHour' in value &&
      'timezone' in value &&
      'slotKey' in value,
  );
}

function isScheduleBrief(value: unknown): value is ScheduleBrief {
  return Boolean(
    value &&
      typeof value === 'object' &&
      'intent' in value &&
      'tone' in value &&
      'authorityMode' in value,
  );
}

function normalizeScheduleInput(
  first?: ScheduleInput | ScheduleContext | Date | string | number,
  second?: Omit<ScheduleInput, 'now'>,
): ScheduleInput {
  if (isScheduleContext(first)) {
    return {
      now: first.isoNow,
      timezone: first.timezone,
      slotKey: first.slotKey,
      ...second,
    };
  }

  if (isScheduleInput(first)) {
    return { ...first, ...second };
  }

  return {
    now: first,
    ...(second ?? {}),
  };
}

function coerceDate(input?: Date | string | number): Date {
  if (input instanceof Date) {
    return new Date(input.getTime());
  }

  if (typeof input === 'string' || typeof input === 'number') {
    return new Date(input);
  }

  return new Date();
}

function resolveFormatter(timezone: string): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      hourCycle: 'h23',
    });
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      hourCycle: 'h23',
    });
  }
}

function getLocalParts(date: Date, timezone: string): {
  timezone: string;
  localDay: string;
  localDayIndex: number;
  localHour: number;
  localMinute: number;
} {
  const formatter = resolveFormatter(timezone);
  const parts = formatter.formatToParts(date);
  const localDay = parts.find((part) => part.type === 'weekday')?.value ?? 'Monday';
  const hourValue = parts.find((part) => part.type === 'hour')?.value ?? '00';
  const minuteValue = parts.find((part) => part.type === 'minute')?.value ?? '00';

  return {
    timezone: formatter.resolvedOptions().timeZone,
    localDay,
    localDayIndex: DAY_INDEX[localDay] ?? 1,
    localHour: Number(hourValue),
    localMinute: Number(minuteValue),
  };
}

function inferSlotKey(localDay: string, localHour: number): ScheduleSlotKey {
  if (localDay === 'Thursday' && localHour >= 11 && localHour < 15) {
    return 'flagship_thread';
  }

  if (localDay === 'Sunday' && localHour >= 17 && localHour < 23) {
    return 'weekly_reset';
  }

  if (localHour >= 2 && localHour < 8) {
    return 'global_alpha_watch';
  }

  if (localHour >= 8 && localHour < 11) {
    return 'gmbm';
  }

  if (localHour >= 11 && localHour < 20) {
    return 'prime_engagement';
  }

  if (localHour >= 20 || localHour < 2) {
    return 'degen_pulse';
  }

  return 'weekly_reset';
}

export function resolveScheduleContext(
  first?: ScheduleInput | ScheduleContext | Date | string | number,
  second?: Omit<ScheduleInput, 'now'>,
): ScheduleContext {
  const input = normalizeScheduleInput(first, second);
  const date = coerceDate(input.now);
  const safeDate = new Date(Number.isNaN(date.getTime()) ? Date.now() : date.getTime());
  const parts = getLocalParts(safeDate, input.timezone ?? DEFAULT_TIMEZONE);
  const slotKey = input.slotKey ?? inferSlotKey(parts.localDay, parts.localHour);
  const profile = SLOT_PROFILES[slotKey];

  return {
    slotKey,
    timezone: parts.timezone,
    isoNow: safeDate.toISOString(),
    localDay: parts.localDay,
    localWeekday: parts.localDay,
    localDayIndex: parts.localDayIndex,
    localHour: parts.localHour,
    localMinute: parts.localMinute,
    audienceState: profile.audienceState,
    mood: profile.mood,
    style: profile.style,
    behavior: profile.behavior,
    slotLabel: profile.slotLabel,
    promptAddenda: [...profile.promptAddenda],
  };
}

export function inferScheduleBrief(
  first?: ScheduleInput | ScheduleContext | Date | string | number,
  second?: Omit<ScheduleInput, 'now'>,
): ScheduleBrief {
  const context = isScheduleContext(first)
    ? first
    : resolveScheduleContext(first, second);
  const profile = SLOT_PROFILES[context.slotKey];

  return {
    slotKey: context.slotKey,
    audienceState: context.audienceState,
    mood: context.mood,
    style: context.style,
    behavior: context.behavior,
    intent: profile.intent,
    tone: profile.tone,
    authorityMode: profile.authorityMode,
    slotLabel: profile.slotLabel,
    summary: `${context.localWeekday} ${String(context.localHour).padStart(2, '0')}:${String(
      context.localMinute,
    ).padStart(2, '0')} ${context.timezone} is a ${profile.intent} window for ${context.audienceState}.`,
    promptAddenda: [...context.promptAddenda],
  };
}

export function buildSchedulePromptContext(
  first?: ScheduleInput | ScheduleContext | Date | string | number,
  second?: ScheduleBrief | Omit<ScheduleInput, 'now'>,
): string {
  const context = isScheduleContext(first)
    ? first
    : resolveScheduleContext(first, isScheduleBrief(second) ? undefined : second);
  const brief = isScheduleBrief(second)
    ? second
    : inferScheduleBrief(context);

  return [
    `Schedule slot: ${context.slotKey}`,
    `Signature label: ${brief.slotLabel}`,
    `Local time (${context.timezone}): ${context.localWeekday} ${String(context.localHour).padStart(2, '0')}:${String(context.localMinute).padStart(2, '0')}`,
    `Audience state: ${context.audienceState}`,
    `Mood: ${context.mood}`,
    `Style: ${context.style}`,
    `Behavior: ${context.behavior}`,
    `Intent: ${brief.intent}`,
    `Tone: ${brief.tone}`,
    `Authority mode: ${brief.authorityMode ? 'enabled' : 'disabled'}`,
    'Humanization reminders: sound life-like, vary rhythm, and avoid templated assistant phrasing.',
    'Prompt addenda:',
    ...brief.promptAddenda.map((line) => `- ${line}`),
  ].join('\n');
}
