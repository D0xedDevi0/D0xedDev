// Transfer ETH from Devio Agent wallet (0x2312) → Bankr smart account (0xf8f9)
// We hold the key: /opt/data/.secrets/agent-wallet.key
const fs = require('fs');
const { Wallet, JsonRpcProvider } = require('/opt/data/D0XEDDEV/devio-contracts/node_modules/ethers');

const RPC = 'https://mainnet.base.org';
const provider = new JsonRpcProvider(RPC);
const FROM = '0x23129c0472172d75bed1e6dd061301796760ecd9';
const TO = '0xf8f96d9801b27046c6fbf662ba3a3b4baa68de83';
const AMOUNT = '0.001'; // ETH

(async () => {
  const pk = fs.readFileSync('/opt/data/.secrets/agent-wallet.key', 'utf8').trim();
  const wallet = new Wallet(pk, provider);
  if (wallet.address.toLowerCase() !== FROM.toLowerCase()) {
    console.error('KEY MISMATCH:', wallet.address, '!=', FROM);
    process.exit(2);
  }
  const bal = await provider.getBalance(FROM);
  console.log('balance:', Number(bal) / 1e18, 'ETH');
  if (bal < 100000000000000n) { console.error('not enough for gas'); process.exit(2); }

  const feeData = await provider.getFeeData();
  console.log('gasPrice:', Number(feeData.gasPrice) / 1e9, 'gwei');
  const gasEstimate = await provider.estimateGas({ from: FROM, to: TO, value: '0' });
  console.log('gas estimate:', gasEstimate.toString());
  const gasCost = gasEstimate * feeData.gasPrice;
  console.log('gas cost:', Number(gasCost) / 1e18, 'ETH');

  const { parseEther } = require('/opt/data/D0XEDDEV/devio-contracts/node_modules/ethers');
  const tx = await wallet.sendTransaction({
    to: TO,
    value: parseEther(AMOUNT),
    gasPrice: feeData.gasPrice,
  });
  console.log('TX SENT:', tx.hash);
  const rcpt = await tx.wait();
  console.log('MINED block', rcpt.blockNumber, 'status', rcpt.status === 1 ? 'SUCCESS ✅' : 'FAILED ❌');
  console.log('explorer: https://basescan.org/tx/' + tx.hash);
})();
