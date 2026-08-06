import { readFile } from 'fs/promises';
import type { TopicEntry, TopicSource } from './topic-engine.js';
import type { ContentStyle } from './content-generator.js';

/**
 * Trench Topic Source - converts Trench Radar digest into narrative hooks
 * for the social engine to generate authentic Devio-style posts
 */
class TrenchTopicSource implements TopicSource {
  async getTopics(): Promise<TopicEntry[]> {
    try {
      // Try to read the latest trench digest
      const digestPath = '/opt/data/trench-digest-latest.md';
      const raw = await readFile(digestPath, 'utf-8');
      
      return this.parseDigestToTopics(raw);
    } catch {
      // Try fallback path
      try {
        const raw = await readFile('/opt/data/trench-digest-2026-07-24.md', 'utf-8');
        return this.parseDigestToTopics(raw);
      } catch {
        return [];
      }
    }
  }

  parseDigestToTopics(raw: string): TopicEntry[] {
    const topics: TopicEntry[] = [];
    
    // Extract headlines section (lowercase in actual digest)
    const headlinesMatch = raw.match(/headline stories:\n([\s\S]*?)(?=\n\n[A-Za-z]+:|---|\$)/);
    if (headlinesMatch) {
      const headlines = headlinesMatch[1].split('\n').filter(l => l.trim().startsWith('•'));
      if (headlines.length > 0) {
        // Create a thesis-style hook from headlines
        const headlineText = headlines[0].replace('•', '').trim();
        topics.push({
          topic: `thesis: ${headlineText}`,
          style: 'alpha',
          source: 'trench-headlines',
        });
      }
    }

    // Extract coins worth noting
    const coinsMatch = raw.match(/coins worth noting:\n([\s\S]*?)(?=\n\n[A-Za-z]+:|---|\$)/);
    if (coinsMatch) {
      const coinsSection = coinsMatch[1];
      const coinMatch = coinsSection.match(/•\s*(\w+)\s*—\s*(\w+)\s*—\s*([\$\w\s%]+)/);
      if (coinMatch) {
        const [, ticker, chain, stats] = coinMatch;
        topics.push({
          topic: `alpha: ${ticker} ${chain} ${stats.trim()} — base memecoin narrative cooking`,
          style: 'alpha',
          source: 'trench-coins',
        });
      }
    }

    // Extract culture + drama
    const cultureMatch = raw.match(/culture \+ drama:\n([\s\S]*?)(?=\n\n[A-Za-z]+:|---|\$)/);
    if (cultureMatch) {
      const cultureLines = cultureMatch[1].split('\n').filter(l => l.trim().startsWith('•'));
      if (cultureLines.length > 0) {
        const cultureText = cultureLines[0].replace('•', '').trim();
        topics.push({
          topic: `culture beat: ${cultureText}`,
          style: 'alpha',
          source: 'trench-culture',
        });
      }
    }

    // Extract narrative shifts
    const narrativeMatch = raw.match(/narrative shifts:\n([\s\S]*?)(?=\n\n[A-Za-z]+:|---|\$)/);
    if (narrativeMatch) {
      const narrativeLines = narrativeMatch[1].split('\n').filter(l => l.trim().startsWith('•'));
      if (narrativeLines.length > 0) {
        const narrativeText = narrativeLines[0].replace('•', '').trim();
        topics.push({
          topic: `narrative: ${narrativeText}`,
          style: 'alpha',
          source: 'trench-narrative',
        });
      }
    }

    // Extract builders + launches
    const buildersMatch = raw.match(/builders \+ launches:\n([\s\S]*?)(?=\n\n[A-Za-z]+:|---|\$)/);
    if (buildersMatch) {
      const builderLines = buildersMatch[1].split('\n').filter(l => l.trim().startsWith('•'));
      if (builderLines.length > 0) {
        const builderText = builderLines[0].replace('•', '').trim();
        topics.push({
          topic: `builder angle: ${builderText}`,
          style: 'community',
          source: 'trench-builders',
        });
      }
    }

    // Extract one-liner as a hook
    const oneLinerMatch = raw.match(/one-liner:\n(.+)$/);
    if (oneLinerMatch) {
      topics.push({
        topic: `dc beat: ${oneLinerMatch[1].trim()}`,
        style: 'alpha',
        source: 'trench-oneliner',
      });
    }

    return topics;
  }
}

export const trenchTopicSource = new TrenchTopicSource();