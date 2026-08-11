"use client";

import { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createConfig, http, WagmiProvider } from "wagmi";
import { base } from "wagmi/chains";
import { OnchainKitProvider } from "@coinbase/onchainkit";
import { coinbaseWallet } from "wagmi/connectors";
import { USDC_BASE_ADDRESS } from "@/app/lib/constants";

// ── Context polyfill to avoid breaking old pages temporarily ──────────────
// In the next sprint we will swap all useWallet() calls to standard Wagmi hooks.
import { createContext, useContext } from "react";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useSignMessage,
  useSendTransaction,
  useBalance,
} from "wagmi";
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

interface WalletContextValue {
  address?: `0x${string}`;
  chainId: number;
  chainName: string;
  usdcBalance: string | null;
  isConnected: boolean;
  isConnecting: boolean;
  connect: () => void;
  disconnect: () => void;
  signMessage: (message: string) => Promise<`0x${string}`>;
  sendTransaction: ReturnType<
    typeof useSendTransaction
  >["sendTransactionAsync"];
  getSigner: () => Promise<null>;
}

export const WalletContext = createContext<WalletContextValue | null>(null);

export function useWallet() {
  const context = useContext(WalletContext);
  if (!context) throw new Error("useWallet must be used within WalletProvider");
  return context;
}

function WalletAdapter({ children }: { children: ReactNode }) {
  const { address, isConnected, isConnecting } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const { signMessageAsync } = useSignMessage();
  const { sendTransactionAsync } = useSendTransaction();
  const { data: balanceData } = useBalance({
    address,
    token: USDC_BASE_ADDRESS, // USDC on Base
    chainId: base.id,
  });

  const usdcBalance = balanceData
    ? parseFloat(formatUnits(balanceData.value, 6)).toFixed(2)
    : null;

  // Safe connectors resolution — never crash if connectors array is empty
  const safeConnect = () => {
    const connector = connectors?.[0];
    if (!connector) return;
    connect({ connector });
  };

  const safeSignMessage = async (message: string): Promise<`0x${string}`> => {
    if (typeof signMessageAsync !== "function") {
      throw new Error("Wallet not connected — please connect your wallet first.");
    }
    return signMessageAsync({ message });
  };

  return (
    <WalletContext.Provider
      value={{
        address,
        chainId: base.id,
        chainName: base.name,
        usdcBalance,
        isConnected,
        isConnecting,
        connect: safeConnect,
        disconnect: () => disconnect(),
        signMessage: safeSignMessage,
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
