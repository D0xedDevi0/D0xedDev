import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });
import { ethers } from 'ethers';
import { buyToken } from './skills/trading-engine/scripts/trade-executor.js';

async function run() {
  const provider = new ethers.JsonRpcProvider(process.env.BASE_NODE_RPC_URL);
  const wallet = new ethers.Wallet(process.env.DEVIO_WALLET_KEY!, provider);

  const signal = {
    tokenAddress: '0xa140438827e1ab9ee27018eedcc7aad9136033d8', // PIXEL
    symbol: 'PIXEL',
    poolAddress: '0x0000000000000000000000000000000000000000', // Router resolves route
    initialLiquidityEth: 15,
    safetyScore: 78
  };

  console.log(`Executing manual buy for ${signal.symbol} (${signal.tokenAddress})`);
  try {
    const result = await buyToken(signal, wallet);
    console.log('Trade Result:', result);
  } catch (err: any) {
    console.error('Trade Failed:', err.message || err);
  }
}

run();