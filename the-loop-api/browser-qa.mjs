const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
import {privateKeyToAccount} from 'viem/accounts';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
// Test double only: no private key ever enters the browser. The Node signer signs the
// server's actual challenge for the operator's own holder wallet, against the LIVE API.
const raw=readFileSync(process.env.LOOP_TEST_KEY_FILE || '/opt/data/.secrets/agent-wallet.key','utf8').trim();
const account=privateKeyToAccount(raw.startsWith('0x')?raw:`0x${raw}`);
const browser=await chromium.connectOverCDP(process.env.QA_CDP || 'http://127.0.0.1:9222');
const context=await browser.newContext();
await context.exposeFunction('qaSign',async(message)=>account.signMessage({message:{raw:message}}));
await context.addInitScript(({address})=>{
 const listeners={};let current=address;
 const provider={isMetaMask:true,on:(e,cb)=>{(listeners[e]??=[]).push(cb)},removeListener:(e,cb)=>{listeners[e]=(listeners[e]||[]).filter(x=>x!==cb)},request:async({method,params})=>{
   if(method==='eth_requestAccounts'||method==='eth_accounts')return [current];
   if(method==='eth_chainId')return '0x2105';
   if(method==='wallet_requestPermissions')return [{parentCapability:'eth_accounts'}];
   if(method==='wallet_getPermissions')return [{parentCapability:'eth_accounts'}];
   if(method==='personal_sign') {window.__qaEncoded=/^0x[0-9a-f]+$/i.test(params[0]); if(window.__qaReject)throw Object.assign(new Error('User rejected request'),{code:4001});return window.qaSign(params[0]);}
   if(method==='eth_getBalance')return '0x0';
   throw new Error(`Unexpected wallet method: ${method}`);
 }};
 Object.defineProperty(window,'ethereum',{value:provider,configurable:true});
 window.__qaSwitch=()=>{current='0x1111111111111111111111111111111111111111';(listeners.accountsChanged||[]).forEach(cb=>cb([current]));};
}, {address:account.address});
const page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(String(e)));
const base=process.env.QA_SITE || 'http://127.0.0.1:3132';
await page.goto(`${base}/the-loop/~`);await page.getByRole('button',{name:'connect',exact:true}).waitFor();
assert.equal(await page.getByText('SKIP BOOT →',{exact:true}).count(),0);
assert.match(await page.locator('.lp-logo').innerText(),/IN THE LOOP/i);
console.log('PASS branding + no boot overlay');
await page.getByRole('button',{name:'connect',exact:true}).click();
await page.getByRole('dialog').waitFor();
assert.ok(await page.getByRole('button',{name:'Coinbase Wallet',exact:true}).count());
console.log('PASS wallet picker: injected + Coinbase choices');
await page.getByRole('button',{name:/Browser wallet/}).click();
await page.getByRole('button',{name:'sign out',exact:true}).waitFor({timeout:45000});
assert.equal(await page.evaluate(()=>window.__qaEncoded),true);
assert.ok(await page.evaluate(()=>!!localStorage.getItem('loop.token')));
console.log('PASS real API holder authentication through browser (injected test double, hex personal_sign)');
await page.reload();
await page.getByRole('button',{name:'sign out',exact:true}).waitFor({timeout:45000});
console.log('PASS session restoration after reload');
await page.evaluate(()=>window.__qaSwitch());
await page.getByRole('button',{name:'connect',exact:true}).waitFor({timeout:15000});
assert.equal(await page.evaluate(()=>localStorage.getItem('loop.token')),null);
console.log('PASS wallet account switch clears session');
await page.setViewportSize({width:390,height:844});
await page.getByRole('button',{name:'connect',exact:true}).click();
await page.getByRole('dialog').waitFor();
console.log('PASS mobile-size wallet dialog');
console.log('Browser errors:',JSON.stringify(errors));
assert.deepEqual(errors,[]);
await context.close();await browser.close();
