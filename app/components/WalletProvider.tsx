"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import {
  BrowserProvider,
  Contract,
  formatUnits,
  type JsonRpcSigner,
  type Eip1193Provider,
} from "ethers";
import { USDC_ADDRESSES, CHAIN_NAMES } from "@/lib/x402-types";

// Augment the Window interface for EIP-1193 wallet providers
declare global {
  interface Window {
    ethereum?: Eip1193Provider & {
      on: (event: string, handler: (...args: unknown[]) => void) => void;
      removeListener: (
        event: string,
        handler: (...args: unknown[]) => void,
      ) => void;
    };
  }
}

const USDC_ABI = ["function balanceOf(address owner) view returns (uint256)"];

// ── Context type ───────────────────────────────────────────────────────────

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

// ── Context ────────────────────────────────────────────────────────────────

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
  signMessage: async () => {
    throw new Error("WalletProvider not mounted.");
  },
  sendTransaction: async () => {
    throw new Error("WalletProvider not mounted.");
  },
});

// ── Provider ───────────────────────────────────────────────────────────────

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  const chainName =
    chainId !== null ? (CHAIN_NAMES[chainId] ?? `Chain ${chainId}`) : null;

  const isConnected = address !== null;

  const fetchUsdcBalance = useCallback(async (addr: string, cId: number) => {
    const usdcAddress = USDC_ADDRESSES[cId];
    if (!usdcAddress || typeof window === "undefined" || !window.ethereum)
      return;
    try {
      const provider = new BrowserProvider(window.ethereum);
      const usdc = new Contract(usdcAddress, USDC_ABI, provider);
      const raw: bigint = await usdc.balanceOf(addr);
      setUsdcBalance(parseFloat(formatUnits(raw, 6)).toFixed(2));
    } catch {
      setUsdcBalance(null);
    }
  }, []);

  const connect = useCallback(async () => {
    if (typeof window === "undefined" || !window.ethereum) {
      alert("No wallet detected. Please install MetaMask or Coinbase Wallet.");
      return;
    }
    setIsConnecting(true);
    try {
      const provider = new BrowserProvider(window.ethereum);
      const accounts: string[] = await provider.send("eth_requestAccounts", []);
      const network = await provider.getNetwork();
      const addr = accounts[0];
      const cId = Number(network.chainId);
      setAddress(addr);
      setChainId(cId);
      await fetchUsdcBalance(addr, cId);
    } catch (err) {
      console.error("Wallet connect failed:", err);
    } finally {
      setIsConnecting(false);
    }
  }, [fetchUsdcBalance]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setChainId(null);
    setUsdcBalance(null);
  }, []);

  const getSigner = useCallback(async (): Promise<JsonRpcSigner | null> => {
    if (typeof window === "undefined" || !window.ethereum || !address)
      return null;
    try {
      const provider = new BrowserProvider(window.ethereum);
      return await provider.getSigner();
    } catch {
      return null;
    }
  }, [address]);

  const signMessage = useCallback(
    async (message: string): Promise<string> => {
      if (typeof window === "undefined" || !window.ethereum || !address)
        throw new Error("Wallet not connected.");
      const provider = new BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      return await signer.signMessage(message);
    },
    [address],
  );

  const sendTransaction = useCallback(
    async (tx: {
      to: string;
      value?: bigint;
      data?: string;
    }): Promise<string> => {
      if (typeof window === "undefined" || !window.ethereum || !address)
        throw new Error("Wallet not connected.");
      const provider = new BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const txResponse = await signer.sendTransaction(tx);
      return txResponse.hash;
    },
    [address],
  );

  // Listen for wallet account / chain changes
  useEffect(() => {
    if (typeof window === "undefined" || !window.ethereum) return;
    const eth = window.ethereum;

    const handleAccountsChanged = (...args: unknown[]) => {
      const accs = args[0];
      if (!Array.isArray(accs)) return;
      if (!accs.length) {
        disconnect();
      } else {
        const addr = accs[0];
        if (typeof addr !== "string") return;
        setAddress(addr);
        if (chainId) fetchUsdcBalance(addr, chainId);
      }
    };
    const handleChainChanged = (...args: unknown[]) => {
      const chainIdHex = args[0];
      if (typeof chainIdHex !== "string") return;
      const newId = parseInt(chainIdHex, 16);
      if (isNaN(newId)) return;
      setChainId(newId);
      if (address) fetchUsdcBalance(address, newId);
    };

    eth.on("accountsChanged", handleAccountsChanged);
    eth.on("chainChanged", handleChainChanged);
    return () => {
      eth.removeListener("accountsChanged", handleAccountsChanged);
      eth.removeListener("chainChanged", handleChainChanged);
    };
  }, [address, chainId, disconnect, fetchUsdcBalance]);

  return (
    <WalletContext.Provider
      value={{
        address,
        chainId,
        chainName,
        usdcBalance,
        isConnected,
        isConnecting,
        connect,
        disconnect,
        getSigner,
        signMessage,
        sendTransaction,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function useWallet(): WalletContextType {
  return useContext(WalletContext);
}
