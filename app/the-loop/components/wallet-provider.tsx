"use client";
import { useState } from 'react';
import { createConfig, http, WagmiProvider } from 'wagmi';
import { base } from 'wagmi/chains';
import { injected, coinbaseWallet, walletConnect } from 'wagmi/connectors';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;
export const loopWalletConfig = createConfig({
  chains: [base],
  connectors: [
    injected(),
    coinbaseWallet({appName:'In The Loop', preference:'all'}),
    ...(projectId ? [walletConnect({projectId, metadata:{name:'In The Loop',description:'Loopers and the humans in the loop',url:'https://www.d0xeddev.com/the-loop',icons:['https://www.d0xeddev.com/favicon.ico']},showQrModal:true})] : []),
  ],
  transports: {[base.id]:http('https://base-rpc.publicnode.com')},
  ssr: true,
});
export function LoopWalletProvider({children}:{children:React.ReactNode}) {
  const [client] = useState(()=>new QueryClient());
  return <WagmiProvider config={loopWalletConfig}><QueryClientProvider client={client}>{children}</QueryClientProvider></WagmiProvider>;
}
