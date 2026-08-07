import { ethers } from 'ethers';
const C='0x2e3B541C59D38b84E3Bc54e977200230A204Fe60';
const W='0x23129c0472172D75bEd1e6dd061301796760Ecd9';
const prov=new ethers.JsonRpcProvider('https://mainnet.base.org');
const ABI=["event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)","function ownerOf(uint256) view returns (address)","function tokenURI(uint256) view returns (string)"];
const c=new ethers.Contract(C,ABI,prov);
const TOPIC=ethers.id('Transfer(address,address,uint256)');
const toTopic='0x'+W.slice(2).toLowerCase().padStart(64,'0');
const latest=await prov.getBlockNumber();
const WIN=9000;
let ids=new Set();
let from=0; let chunks=0;
while(from<=latest){
  const to=Math.min(from+WIN-1, latest);
  try{
    const logs=await prov.getLogs({address:C, topics:[TOPIC,null,toTopic], fromBlock:from, toBlock:to});
    for(const l of logs) ids.add(Number(BigInt(l.topics[3])));
  }catch(e){ console.log('chunk err',from,'-',to, e.message); }
  chunks++; from=to+1;
}
console.log('CHUNKS_SCANNED', chunks, 'Transfer->wallet tokenIds:', [...ids].sort((a,b)=>a-b));
const owned=[];
for(const id of ids){
  try{ const o=await c.ownerOf(id); if(o.toLowerCase()===W.toLowerCase()) owned.push(id); }catch(e){}
}
console.log('STILL OWNED:', owned.sort((a,b)=>a-b));
for(const id of owned){
  try{ const uri=await c.tokenURI(id); console.log(`#${id} => ${uri}`); }catch(e){ console.log(`#${id} uriErr`, e.message); }
}
