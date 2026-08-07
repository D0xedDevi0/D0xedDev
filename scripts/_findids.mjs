import fs from 'fs'; import { ethers } from 'ethers';
function loadKey(){for(const f of ['/opt/data/.env.d0xeddev_populated','/opt/data/.env']){if(!fs.existsSync(f))continue;for(const ln of fs.readFileSync(f,'utf8').split('\n')){const m=ln.match(/TRADING_WALLET_PRIVATE_KEY\s*=\s*["']?([0-9a-fA-Fx]{64})["']?/);if(m)return m[1];}}return null;}
const owner=new ethers.Wallet(loadKey()).address.toLowerCase();
const prov=new ethers.JsonRpcProvider('https://mainnet.base.org');
const C='0x2e3B541C59D38b84E3Bc54e977200230A204Fe60';
const ABI=["function ownerOf(uint256) view returns (address)","function tokenURI(uint256) view returns (string)"];
const c=new ethers.Contract(C,ABI,prov);
const hits=[];
// scan a wide range where Helixa agent IDs likely live (they're sequential small ints)
for(let id=1; id<=7000; id++){
  try{
    const o=await c.ownerOf(id);
    if(o.toLowerCase()===owner){ hits.push(id); }
  }catch(e){ /* token doesn't exist or reverted */ }
  if(id%1000===0) process.stdout.write(`scanned ${id}...\n`);
}
console.log('OWNED_BY_WALLET_IDS:', JSON.stringify(hits));
