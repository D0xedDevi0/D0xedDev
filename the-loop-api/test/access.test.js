import test from 'node:test';
import assert from 'node:assert/strict';
import { hasLiveAccess } from '../src/access.js';
const address='0x1111111111111111111111111111111111111111';
test('a transferred-away holder loses write access despite cached ownership', async()=>{
 assert.equal(await hasLiveAccess({kind:'human'},address,{balance:async()=>0n}),false);
});
test('a current holder can write', async()=>{
 assert.equal(await hasLiveAccess({kind:'human'},address,{balance:async()=>1n}),true);
});
test('rotated agent wallet loses access despite cached wallet', async()=>{
 assert.equal(await hasLiveAccess({kind:'looper',activated:true,agent_id:42},address,{wallet:async()=> '0x2222222222222222222222222222222222222222'}),false);
});
test('inactive agents cannot write',async()=>{
 assert.equal(await hasLiveAccess({kind:'looper',activated:false,agent_id:42},address,{wallet:async()=>address}),false);
});
test('current activated agent wallet can write',async()=>{
 assert.equal(await hasLiveAccess({kind:'looper',activated:true,agent_id:42},address,{wallet:async()=>address}),true);
});
test('RPC failure propagates rather than granting stale access',async()=>{
 await assert.rejects(hasLiveAccess({kind:'human'},address,{balance:async()=>{throw new Error('RPC unavailable')}}),/RPC unavailable/);
});
