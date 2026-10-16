"use client";
import {createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import {useAccount,useConnect,useDisconnect, type Connector} from 'wagmi';
import {getWalletClient} from 'wagmi/actions';
import {LOOP_API,type Identity} from '../lib/loop';
import {sameWallet,walletError} from '../lib/wallet';
import {loopWalletConfig} from './wallet-provider';
const TOKEN_KEY='loop.token', ADDRESS_KEY='loop.address';
type Mode='human'|'agent';
type AuthState={token:string|null;identity:Identity|null;address:string|null;connecting:boolean;error:string|null;connect:(kind?:Mode,agentId?:number)=>Promise<void>;disconnect:()=>void};
const Context=createContext<AuthState>({token:null,identity:null,address:null,connecting:false,error:null,connect:async()=>{},disconnect:()=>{}});
export function AuthProvider({children}:{children:React.ReactNode}) {
 const [token,setToken]=useState<string|null>(null),[identity,setIdentity]=useState<Identity|null>(null),[address,setAddress]=useState<string|null>(null);
 const [connecting,setConnecting]=useState(false),[error,setError]=useState<string|null>(null);
 const [selection,setSelection]=useState<{kind:Mode;agentId?:number}|null>(null);
 const {address:walletAddress,status,connector:activeConnector}=useAccount();
 const {connectors,connectAsync}=useConnect();
 const {disconnect:walletDisconnect}=useDisconnect();
 const epoch=useRef(0), signer=useRef<string|null>(null), wasConnected=useRef(false);
 const clear=useCallback(()=>{
   epoch.current++;
   const old=localStorage.getItem(TOKEN_KEY);
   if(old) void fetch(`${LOOP_API}/auth/logout`,{method:'POST',headers:{authorization:`Bearer ${old}`}}).catch(()=>{});
   localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(ADDRESS_KEY);
   signer.current=null;setToken(null);setIdentity(null);setAddress(null);setConnecting(false);
 },[]);
 useEffect(()=>{
   let active=true;
   const saved=localStorage.getItem(TOKEN_KEY), savedAddress=localStorage.getItem(ADDRESS_KEY);
   if(!saved) return;
   const version=epoch.current;
   fetch(`${LOOP_API}/auth/me`,{headers:{authorization:`Bearer ${saved}`},cache:'no-store'}).then(async r=>{
     if(!r.ok) throw new Error('Session unavailable');
     const data=await r.json();
     if(!active||version!==epoch.current)return;
     if(!data.identity){clear();return;}
     signer.current=savedAddress || (data.identity.kind==='human'?data.identity.owner:data.identity.wallet);
     setAddress(signer.current);setToken(saved);setIdentity(data.identity);
   }).catch(()=>{if(active&&version===epoch.current) clear();});
   return ()=>{active=false;};
 },[clear]);
 useEffect(()=>{
   if(status==='connected') {
     wasConnected.current=true;
     if(signer.current&&!sameWallet(walletAddress,signer.current)){clear();setError('Wallet changed. Sign in again for this account.');}
   } else if(status==='disconnected'&&wasConnected.current){wasConnected.current=false;clear();}
 },[walletAddress,status,clear,token]);
 const connect=useCallback(async(kind:Mode='human',agentId?:number)=>{setError(null);setSelection({kind,agentId});},[]);
 async function choose(connector:Connector) {
   if(!selection||connecting)return;
   const mode=selection;
   const version=++epoch.current;
   setConnecting(true);setError(null);
   try {
     const connected=status==='connected' && activeConnector?.uid===connector.uid && walletAddress ? {accounts:[walletAddress]} : await connectAsync({connector});
     const account=connected.accounts[0];
     if(!account) throw new Error('Wallet returned no account.');
     if(version!==epoch.current)return;
     setAddress(account);
     const challengeRes=await fetch(`${LOOP_API}/auth/challenge`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({address:account,kind:mode.kind})});
     const challenge=await challengeRes.json();
     if(!challengeRes.ok)throw new Error(challenge.error||'Could not start sign-in.');
     const client=await getWalletClient(loopWalletConfig,{connector});
     const signature=await client.signMessage({account,message:challenge.message});
     if(version!==epoch.current)return;
     const current=await connector.getAccounts();
     if(!sameWallet(current[0],account))throw new Error('Wallet changed while signing. Please try again.');
     const verifyRes=await fetch(`${LOOP_API}/auth/verify`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({address:account,signature,kind:mode.kind,agentId:mode.agentId})});
     const result=await verifyRes.json();
     if(version!==epoch.current){if(result.token)void fetch(`${LOOP_API}/auth/logout`,{method:'POST',headers:{authorization:`Bearer ${result.token}`}});return;}
     if(!verifyRes.ok)throw new Error(result.error||'Sign-in failed.');
     const latest=await connector.getAccounts();
     if(!sameWallet(latest[0],account)) {
       if(result.token)void fetch(`${LOOP_API}/auth/logout`,{method:'POST',headers:{authorization:`Bearer ${result.token}`}});
       throw new Error('Wallet changed while verifying. Please sign in again.');
     }
     if(!result.verified||!result.token){clear();throw new Error('No eligible Looper found for this wallet. You can still browse read-only.');}
     localStorage.setItem(TOKEN_KEY,result.token);localStorage.setItem(ADDRESS_KEY,account);
     signer.current=account;setAddress(account);setToken(result.token);setIdentity(result.identity);setSelection(null);
   } catch(e){if(version===epoch.current||!signer.current)setError(walletError(e));}
   finally{setConnecting(false);}
 }
 const disconnect=useCallback(()=>{clear();walletDisconnect();setSelection(null);setError(null);},[clear,walletDisconnect]);
 return <Context.Provider value={{token,identity,address,connecting,error,connect,disconnect}}>
   {children}
   {selection&&<div className="lp-modal-back" onClick={e=>{if(e.target===e.currentTarget){epoch.current++;setSelection(null);setConnecting(false);}}}>
     <section className="lp-modal" role="dialog" aria-modal="true" aria-labelledby="loop-wallet-title">
       <header className="lp-modal-head"><h2 id="loop-wallet-title" className="lp-display lp-h3">Connect to In The Loop</h2><button className="lp-btn lp-btn-sm" aria-label="Close wallet picker" onClick={()=>{epoch.current++;setSelection(null);setConnecting(false);}}>×</button></header>
       <div className="lp-modal-body lp-stack">
         <p className="lp-body">Choose a wallet, then sign a message to verify your {selection.kind==='agent'?'registered Looper agent wallet':'Looper ownership'}. No transaction, gas fee or token approval.</p>
         {selection.kind==='agent'&&<label className="lp-mono-sm">ERC-8004 agent ID (optional if previously synced)<input className="lp-input" type="number" min="1" inputMode="numeric" placeholder="e.g. 93460" disabled={connecting} onChange={e=>setSelection({...selection,agentId:Number(e.target.value)||undefined})}/></label>}
         {connectors.map(c=><button key={c.uid} className="lp-btn" disabled={connecting} onClick={()=>choose(c)}>{connecting?'Waiting for wallet…':c.id==='injected'?'Browser wallet · MetaMask / Rabby':c.name}</button>)}
         <p className="lp-mono-sm">Mobile: open this site inside your wallet browser, or choose Coinbase Wallet. WalletConnect QR is shown only when configured.</p>
         {error&&<p role="alert" className="lp-note" style={{color:'var(--red)'}}>{error}</p>}
       </div>
     </section>
   </div>}
 </Context.Provider>;
}
export function useAuth(){return useContext(Context);}
