/**
 * Trench Digest Reader - parses Trench Radar digest files
 * Used by trench-post-processor.ts and trench-topic-source.ts
 */

export interface TrenchDigest {
  headlines?: string[];
  coins?: Array<{
    name: string;
    fdvs: number[];
    pumpPercent: number;
  }>;
  builders?: string[];
  culture?: string[];
  narrative?: string[];
  oneLiner?: string;
}

export class TrenchReader {
  async readDigest(path: string): Promise<TrenchDigest> {
    // Implementation would read and parse Trench digest markdown
    return {};
  }
}