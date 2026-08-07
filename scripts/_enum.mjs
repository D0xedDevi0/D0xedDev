import fs from 'fs'; import { ethers } from 'ethers';
function loadKey(){for(const f of ['/opt/data/.env.d0xeddev_populated','/opt/data/.env']){if(!fs.existsSync(f))continue;for(const ln of fs.readFileSync(f,'utf8').split('\n')){const m=ln.match(/TRADING_WALLET_PRIVATE_KEY\s*=\s*["']?([0-9a-fA-Fx]{64})["']?/);if(m)return m[1];}}return null;}
const key=loadKey(); if(!key){console.log('NO KEY');process.exit(1);}
const wallet=new ethers.Wallet(key);
const RPC='https://mainnet.base.org';
const prov=new ethers.JsonRpcProvider(RPC);
const C='0x2e3B541C59D38b84E3Bc54e977200230A204Fe60';
const ABI=["function balanceOf(address) view returns (uint256)","function tokenOfOwnerByIndex(address,uint256) view returns (uint256)","function ownerOf(uint256) view returns (address)","function tokenURI(uint256) view returns (string)","function burn(uint256)"];
const c=new ethers.Contract(C,ABI,prov);
const owner=wallet.address;
console.log('WALLET',owner);
try{
  const bal=await c.balanceOf(owner);
  console.log('BALANCE_OF (agent NFTs):',bal.toString());
  const ids=[];
  for(let i=0;i<bal;i++){const t=await c.tokenOfOwnerByIndex(owner,i);ids.push(t.toString());}
  console.log('TOKEN_IDS:',JSON.stringify(ids));
  for(const id of ids){try{const o=await c.ownerOf(id);console.log(`  #${id} owner=${o} match=${o.toLowerCase()===owner.toLowerCase()}`);}catch(e){console.log(`  #${id} ownerOf err`,e.message);}}
}catch(e){console.log('BALANCE_ERR',e.message);}
// Base ETH + gas
try{
  const ethBal=await prov.getBalance(owner);
  const gp=await prov.getGasPrice();
  console.log('BASE_ETH:',ethers.formatEther(ethBal));
  console.log('GAS_PRICE_GWEI:',ethers.formatUnits(gp,'gwei'));
  const estWei=gp*60000n; // rough burn gas
  console.log('EST_BURN_COST_ETH:',ethers.formatEther(estWei));
}catch(e){console.log('RPC_ERR',e.message);}
