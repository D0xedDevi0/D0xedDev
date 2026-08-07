import fs from 'fs'; import { ethers } from 'ethers';
function loadKey(){for(const f of ['/opt/data/.env.d0xeddev_populated','/opt/data/.env']){if(!fs.existsSync(f))continue;for(const ln of fs.readFileSync(f,'utf8').split('\n')){const m=ln.match(/TRADING_WALLET_PRIVATE_KEY\s*=\s*["']?([0-9a-fA-Fx]{64})["']?/);if(m)return m[1];}}return null;}
const wallet=new ethers.Wallet(loadKey());
const prov=new ethers.JsonRpcProvider('https://mainnet.base.org');
const bal=await prov.getBalance(wallet.address);
const fd=await prov.getFeeData();
console.log('WALLET',wallet.address);
console.log('BASE_ETH',ethers.formatEther(bal));
console.log('maxFeeGwei',fd.maxFeePerGas?ethers.formatUnits(fd.maxFeePerGas,'gwei'):'n/a');
console.log('EST_BURN_COST_ETH', fd.maxFeePerGas?ethers.formatEther(fd.maxFeePerGas*80000n):'n/a');
