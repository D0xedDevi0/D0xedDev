"use client";

import { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createConfig, http, WagmiProvider } from "wagmi";
import { base } from "wagmi/chains";
import { OnchainKitProvider } from "@coinbase/onchainkit";
import { coinbaseWallet } from "wagmi/connectors";

// ── Context polyfill to avoid breaking old pages temporarily ──────────────
// In the next sprint we will swap all useWallet() calls to standard Wagmi hooks.
import { createContext, useContext, useEffect, useState } from "react";
import { useAccount, useConnect, useDisconnect, useSignMessage, useSendTransaction, useBalance } from "wagmi";
import { formatUnits } from "ethers";

const queryClient = new QueryClient();

const wagmiConfig = createConfig({
  chains: [base],
  connectors: [
    coinbaseWallet({
      appName: "D0xedDev Hub",
    }),
  ],
  transports: {
    [base.id]: http(),
  },
});

export const WalletContext = createContext<any>({});

export function useWallet() {
  return useContext(WalletContext);
}

function WalletAdapter({ children }: { children: ReactNode }) {
  const { address, isConnected, isConnecting } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const { signMessageAsync } = useSignMessage();
  const { sendTransactionAsync } = useSendTransaction();
  const { data: balanceData } = useBalance({
    address,
    token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", // USDC on Base
    chainId: base.id,
  });

  const usdcBalance = balanceData ? parseFloat(formatUnits(balanceData.value, 6)).toFixed(2) : null;

  return (
    <WalletContext.Provider
      value={{
        address,
        chainId: base.id,
        chainName: base.name,
        usdcBalance,
        isConnected,
        isConnecting,
        connect: () => connect({ connector: connectors[0] }),
        disconnect: () => disconnect(),
        signMessage: signMessageAsync,
        sendTransaction: sendTransactionAsync,
        getSigner: async () => null, // Deprecated in favor of Wagmi hooks
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function WalletProvider({ children }: { children: ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <OnchainKitProvider
          apiKey={process.env.NEXT_PUBLIC_CDP_API_KEY}
          chain={base}
        >
          <WalletAdapter>{children}</WalletAdapter>
        </OnchainKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
