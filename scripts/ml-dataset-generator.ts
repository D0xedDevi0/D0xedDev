/**
 * ml-dataset-generator.ts
 * ------------------------
 * Generate ML training dataset from trading engine history.
 *
 * Reads:   skills/trading-engine/data/positions.json
 *          skills/trading-engine/data/signals-log.json
 * Outputs: ml/datasets/generated_training_data.csv
 *
 * Features per row:
 *   - token_address      (from trade)
 *   - pool_age_blocks    (age proxy from signal)
 *   - initial_liquidity  (from signal)
 *   - volume_1h          (from signal)
 *   - safety_score       (from signal)
 *   - pnl_usd            (realised profit/loss from closed position)
 *   - label              'scam' | 'legitimate'  (derived from pnl_usd)
 *
 * Label heuristic:
 *   profit (pnl_usd > 0) → legitimate
 *   loss   (pnl_usd ≤ 0) → scam
 */

import { readFileSync, writeFileSync } from 'fs';

interface ClosedPosition {
  token_address: string;
  entry_price: number;
  exit_price: number | null;
  pnl_usd: number;
  status: 'open' | 'closed';
  exit_reason?: string;
}

interface PositionsFile {
  openPositions: ClosedPosition[];
  closedPositions: ClosedPosition[];
}

interface Signal {
  timestamp: number;
  token_address: string;
  pool_age_blocks: number;
  initial_liquidity: number;
  volume_1h: number;
  safety_score: number;
}

interface SignalsFile {
  signals: Signal[];
}

interface TrainingRow {
  token_address: string;
  pool_age_blocks: number;
  initial_liquidity: number;
  volume_1h: number;
  safety_score: number;
  pnl_usd: number;
  label: 'scam' | 'legitimate';
}

function generateTrainingData(): void {
  // Load positions
  const positionsRaw = readFileSync('skills/trading-engine/data/positions.json', 'utf-8');
  const positionsFile: PositionsFile = JSON.parse(positionsRaw);
  const positions: ClosedPosition[] = positionsFile.closedPositions ?? [];

  // Load signals
  const signalsRaw = readFileSync('skills/trading-engine/data/signals-log.json', 'utf-8');
  const signalsFile: SignalsFile = JSON.parse(signalsRaw);
  const signals: Signal[] = signalsFile.signals ?? [];

  // Build signal lookup: token_address → most-recent signal
  const signalLookup = new Map<string, Signal>();
  for (const s of signals) {
    const existing = signalLookup.get(s.token_address);
    if (!existing || s.timestamp > existing.timestamp) {
      signalLookup.set(s.token_address, s);
    }
  }

  // Build training rows from closed positions
  const trainingData: TrainingRow[] = [];

  for (const pos of positions) {
    if (pos.status !== 'closed') continue;

    const signal = signalLookup.get(pos.token_address);
    if (!signal) continue;

    const label: 'scam' | 'legitimate' = pos.pnl_usd > 0 ? 'legitimate' : 'scam';

    trainingData.push({
      token_address: pos.token_address,
      pool_age_blocks: signal.pool_age_blocks,
      initial_liquidity: signal.initial_liquidity,
      volume_1h: signal.volume_1h,
      safety_score: signal.safety_score,
      pnl_usd: pos.pnl_usd,
      label,
    });
  }

  // Write CSV in one shot (more efficient than per-row appends)
  const csvPath = 'ml/datasets/generated_training_data.csv';
  const csvHeader = 'token_address,pool_age_blocks,initial_liquidity,volume_1h,safety_score,pnl_usd,label\n';
  const csvRows = trainingData.map((row) => {
    // Quote token_address to handle any special characters safely
    const addr = `"${row.token_address.replace(/"/g, '""')}"`;
    return `${addr},${row.pool_age_blocks},${row.initial_liquidity},${row.volume_1h},${row.safety_score},${row.pnl_usd},${row.label}`;
  });
  const csvContent = csvHeader + csvRows.join('\n') + (csvRows.length > 0 ? '\n' : '');
  writeFileSync(csvPath, csvContent);

  console.log(`✅ Generated ${trainingData.length} training samples from trading history`);
  console.log(`📁 Saved to: ${csvPath}`);
}

if (require.main === module) {
  generateTrainingData();
}

export { generateTrainingData };
