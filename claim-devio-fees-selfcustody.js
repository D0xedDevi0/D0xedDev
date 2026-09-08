// Claim DEVIO fees as the beneficiary 0x2312 (we hold the key):
// 1. POST /public/doppler/build-claim (no auth) → unsigned tx
// 2. Sign with agent-wallet.key
// 3. Broadcast on Base
const fs = require('fs');
const { Wallet, JsonRpcProvider } = require('/opt/data/D0XEDDEV/devio-contracts/node_modules/ethers');

const API = 'https://api.bankr.bot';
const BENEFICIARY = '0x23129c0472172d75bed1e6dd061301796760ecd9';
const TOKEN = '0x112fd9bb2f09777cfcadefed92b3935568f20ba3';
const provider = new JsonRpcProvider('https://mainnet.base.org');

(async () => {
  const pk = fs.readFileSync('/opt/data/.secrets/agent-wallet.key', 'utf8').trim();
  const wallet = new Wallet(pk, provider);
  if (wallet.address.toLowerCase() !== BENEFICIARY.toLowerCase()) {
    console.error('KEY MISMATCH:', wallet.address, '!=', BENEFICIARY);
    process.exit(2);
  }
  console.log('signer:', wallet.address);

  // 1. Build claim tx
  const resp = await fetch(`${API}/public/doppler/build-claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ beneficiaryAddress: BENEFICIARY, tokenAddresses: [TOKEN] }),
  });
  const data = await resp.json();
  if (!resp.ok) { console.error('build-claim failed:', JSON.stringify(data).slice(0, 300)); process.exit(2); }
  const tx0 = (data.transactions || [])[0];
  if (!tx0) { console.error('no claim tx returned:', JSON.stringify(data).slice(0, 300)); process.exit(2); }
  console.log('claim tx:', tx0.description, '| gas est', tx0.gasEstimate);

  // 2. Sign + broadcast
  const tx = await wallet.sendTransaction({
    to: tx0.to,
    data: tx0.data,
    gasLimit: tx0.gasEstimate ? BigInt(tx0.gasEstimate) : undefined,
    maxFeePerGas: tx0.maxFeePerGas ? BigInt(tx0.maxFeePerGas) : undefined,
    maxPriorityFeePerGas: tx0.maxPriorityFeePerGas ? BigInt(tx0.maxPriorityFeePerGas) : undefined,
  });
  console.log('TX SENT:', tx.hash);
  const rcpt = await tx.wait();
  console.log('MINED block', rcpt.blockNumber, 'status', rcpt.status === 1 ? 'SUCCESS ✅' : 'FAILED ❌');
  console.log('explorer: https://basescan.org/tx/' + tx.hash);
})();
