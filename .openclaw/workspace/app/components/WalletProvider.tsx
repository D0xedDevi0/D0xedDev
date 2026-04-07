"use client";

import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from "react";
import { WagmiProvider, useAccount, useDisconnect, useWalletClient, useSignMessage, useSendTransaction, useChainId, createStorage, cookieStorage } from "wagmi";
import { base, baseSepolia } from "wagmi/chains";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RainbowKitProvider, getDefaultConfig, useConnectModal } from "@rainbow-me/rainbowkit";
import "@rainbow-me/rainbowkit/styles.css";

import { BrowserProvider, JsonRpcSigner, Contract, formatUnits } from "ethers";
import { type WalletClient } from "viem";

import { USDC_ADDRESSES, CHAIN_NAMES } from "@/lib/x402-types";

const queryClient = new QueryClient();

export const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "c06282ebbc6da3818e1d53037eb9db4e";

function walletClientToSigner(walletClient: WalletClient) {
  const { account, chain, transport } = walletClient;
  if (!chain || !account) return null;
  const network = {
    chainId: chain.id,
    name: chain.name,
    ensAddress: chain.contracts?.ensRegistry?.address,
  };
  const provider = new BrowserProvider(transport, network);
  const signer = new JsonRpcSigner(provider, account.address);
  return signer;
}

interface WalletContextType {
  address: string | null;
  chainId: number | null;
  chainName: string | null;
  usdcBalance: string | null;
  isConnected: boolean;
  isConnecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  getSigner: () => Promise<JsonRpcSigner | null>;
  signMessage: (message: string) => Promise<string>;
  sendTransaction: (tx: {
    to: string;
    value?: bigint;
    data?: string;
  }) => Promise<string>;
}

export const WalletContext = createContext<WalletContextType>({
  address: null,
  chainId: null,
  chainName: null,
  usdcBalance: null,
  isConnected: false,
  isConnecting: false,
  connect: async () => {},
  disconnect: () => {},
  getSigner: async () => null,
  signMessage: async () => { throw new Error("Not mounted"); },
  sendTransaction: async () => { throw new Error("Not mounted"); },
});

export function WalletProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const wagmiConfig = useMemo(() => {
    if (typeof window === "undefined") return null;
    return getDefaultConfig({
      appName: "Based Dev Bro",
      projectId,
      chains: [base, baseSepolia],
      ssr: true,
    });
  }, []);

  if (!mounted || !wagmiConfig) {
    return <WalletContext.Provider value={{
      address: null,
      chainId: null,
      chainName: null,
      usdcBalance: null,
      isConnected: false,
      isConnecting: false,
      connect: async () => {},
      disconnect: () => {},
      getSigner: async () => null,
      signMessage: async () => { throw new Error("Not mounted"); },
      sendTransaction: async () => { throw new Error("Not mounted"); },
    }}>{children}</WalletContext.Provider>;
  }

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider>
          <WalletProviderInner>{children}</WalletProviderInner>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

const USDC_ABI = ["function balanceOf(address owner) view returns (uint256)"];

function WalletProviderInner({ children }: { children: ReactNode }) {
  const { address, isConnected, isConnecting } = useAccount();
  const chainId = useChainId();
  const { disconnect } = useDisconnect();
  const { data: walletClient } = useWalletClient();
  const { signMessageAsync } = useSignMessage();
  const { sendTransactionAsync } = useSendTransaction();
  const { openConnectModal } = useConnectModal();

  const [usdcBalance, setUsdcBalance] = useState<string | null>(null);

  const chainName = chainId ? (CHAIN_NAMES[chainId] ?? `Chain ${chainId}`) : null;

  useEffect(() => {
    async function fetchUsdc() {
      if (!address || !chainId) {
        setUsdcBalance(null);
        return;
      }
      const usdcAddress = USDC_ADDRESSES[chainId];
      if (!usdcAddress || !walletClient) {
        setUsdcBalance(null);
        return;
      }
      try {
        const provider = new BrowserProvider(walletClient.transport, { chainId, name: chainName || "" });
        const usdc = new Contract(usdcAddress, USDC_ABI, provider);
        const raw: bigint = await usdc.balanceOf(address);
        setUsdcBalance(parseFloat(formatUnits(raw, 6)).toFixed(2));
      } catch (err) {
        console.error("USDC fetch err:", err);
        setUsdcBalance(null);
      }
    }
    fetchUsdc();
  }, [address, chainId, walletClient, chainName]);

  const connect = useCallback(async () => {
    if (openConnectModal) {
      openConnectModal();
    }
  }, [openConnectModal]);

  const getSigner = useCallback(async (): Promise<JsonRpcSigner | null> => {
    if (!walletClient) return null;
    return walletClientToSigner(walletClient);
  }, [walletClient]);

  const signMessage = useCallback(async (message: string) => {
    return await signMessageAsync({ message });
  }, [signMessageAsync]);

  const sendTransaction = useCallback(async (tx: { to: string; value?: bigint; data?: string }) => {
    const hash = await sendTransactionAsync({
      to: tx.to as `0x${string}`,
      value: tx.value,
      data: tx.data as `0x${string}`
    });
    return hash;
  }, [sendTransactionAsync]);

  return (
    <WalletContext.Provider
      value={{
        address: address ? (address as string) : null,
        chainId: chainId || null,
        chainName,
        usdcBalance,
        isConnected,
        isConnecting,
        connect,
        disconnect: () => disconnect(),
        getSigner,
        signMessage,
        sendTransaction,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextType {
  return useContext(WalletContext);
}
