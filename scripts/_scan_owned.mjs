import { ethers } from 'ethers';
import fs from 'fs';
const C='0x2e3B541C59D38b84E3Bc54e977200230A204Fe60';
const W='0x23129c0472172D75bEd1e6dd061301796760Ecd9';
const prov=new ethers.JsonRpcProvider('https://mainnet.base.org', undefined, {staticNetwork:true});
const TOPIC=ethers.id('Transfer(address,address,uint256)');
const toTopic='0x'+W.slice(2).toLowerCase().padStart(64,'0');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const latest=await prov.getBlockNumber();
const START=1887181n;
const WIN=9000n;
const CH=Number((BigInt(latest)-START)/WIN)+1;
const ids=new Set();
async function getLogs(from,to){
  for(let attempt=0;attempt<5;attempt++){
    try{ return await prov.getLogs({address:C,topics:[TOPIC,null,toTopic],fromBlock:from,toBlock:to}); }
    catch(e){
      const m=e.message||'';
      if(m.includes('rate limit')||m.includes('over rate')){ await sleep(700*(attempt+1)); continue; }
      if(m.includes('413')||m.includes('10000')){ // shrink window
        const mid=(BigInt(from)+BigInt(to))/2n;
        const a=await getLogs(from,Number(mid)); const b=await getLogs(Number(mid)+1,to);
        return [...a,...b];
      }
      throw e;
    }
  }
  throw new Error('rate-limit exhausted '+from+'-'+to);
}
for(let b=0;b<CH;b++){
  const from=Number(START+BigInt(b)*WIN);
  const to=Number((START+BigInt(b+1)*WIN-1n)<BigInt(latest)?(START+BigInt(b+1)*WIN-1n):BigInt(latest));
  try{ const logs=await getLogs(from,to); for(const l of logs) ids.add(Number(BigInt(l.topics[3]))); }
  catch(e){ console.error('CHUNK FAIL',from,to,e.message); }
  if(b%40===0) console.error('progress',b,'/',CH,'found',ids.size);
  await sleep(120); // polite pacing
}
const owned=[];
for(const id of ids){ try{ const o=await prov.getAddress(await prov.send?undefined:undefined);}catch(e){} }
console.log('TRANSFER_TO_WALLET_IDS', [...ids].sort((a,b)=>a-b));
// confirm still owned
const ABI=["function ownerOf(uint256) view returns (address)","function tokenURI(uint256) view returns (string)"];
const c=new ethers.Contract(C,ABI,prov);
const still=[];
for(const id of [...ids].sort((a,b)=>a-b)){
  for(let a=0;a<4;a++){ try{ const o=await c.ownerOf(id); if(o.toLowerCase()===W.toLowerCase()){still.push(id);} break;}catch(e){await sleep(400);} }
}
still.sort((a,b)=>a-b);
console.log('STILL_OWNED', still);
const out={};
for(const id of still){ try{ out[id]={uri:await c.tokenURI(id)}; }catch(e){ out[id]={uriErr:e.message}; } }
fs.writeFileSync('/tmp/owned_tokens.json', JSON.stringify(out,null,2));
console.log('WROTE /tmp/owned_tokens.json');
