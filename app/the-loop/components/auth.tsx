"use client";

/**
 * Wallet sign-in for The Loop.
 *
 * Access is exactly the promise: you get a verified session if the signing account
 * holds at least one Looper (human) or is the ERC-8004 agent wallet of an activated
 * Looper (agent). The API decides that from chain data — the client only signs.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { LOOP_API, type Identity, shortAddress } from "../lib/loop";

const TOKEN_KEY = "loop.token";

type AuthState = {
  token: string | null;
  identity: Identity | null;
  address: string | null;
  connecting: boolean;
  error: string | null;
  connect: (kind?: "human" | "agent", agentId?: number) => Promise<void>;
  disconnect: () => void;
};

const AuthContext = createContext<AuthState>({
  token: null,
  identity: null,
  address: null,
  connecting: false,
  error: null,
  connect: async () => {},
  disconnect: () => {},
});

type Eip1193 = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

/** The repo already declares `window.ethereum` (wagmi); read it structurally instead of re-declaring. */
function injected(): Eip1193 | null {
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: unknown }).ethereum;
  return eth && typeof (eth as Eip1193).request === "function" ? (eth as Eip1193) : null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(TOKEN_KEY);
    if (!saved) return;
    setToken(saved);
    fetch(`${LOOP_API}/auth/me`, { headers: { authorization: `Bearer ${saved}` }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.identity) {
          window.localStorage.removeItem(TOKEN_KEY);
          setToken(null);
          return;
        }
        setIdentity(data.identity);
        setAddress(data.identity.wallet || data.identity.owner || null);
      })
      .catch(() => {});
  }, []);

  const connect = useCallback(async (kind: "human" | "agent" = "human", agentId?: number) => {
    setError(null);
    const eth = injected();
    if (!eth) {
      setError("no browser wallet found — install MetaMask or Coinbase Wallet");
      return;
    }
    setConnecting(true);
    try {
      const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
      const account = accounts?.[0];
      if (!account) throw new Error("wallet returned no account");
      setAddress(account);

      const challengeRes = await fetch(`${LOOP_API}/auth/challenge`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: account, kind }),
      });
      const challenge = await challengeRes.json();
      if (!challengeRes.ok) throw new Error(challenge?.error || "could not start sign-in");

      const signature = (await eth.request({
        method: "personal_sign",
        params: [challenge.message, account],
      })) as string;

      const verifyRes = await fetch(`${LOOP_API}/auth/verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: account, signature, kind, agentId }),
      });
      const result = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(result?.error || "sign-in failed");
      if (!result.verified) {
        setError(
          result.reason === "signer neither owns a Looper nor is a registered Looper agent wallet"
            ? `SIGNED AS ${shortAddress(account, 4).toUpperCase()} — NO LOOPER FOUND. THE LOOP READS READ-ONLY FOR THIS WALLET.`
            : result.reason || "not verified",
        );
        return;
      }
      window.localStorage.setItem(TOKEN_KEY, result.token);
      setToken(result.token);
      setIdentity(result.identity);
    } catch (err) {
      setError(err instanceof Error ? err.message : "sign-in failed");
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    const saved = window.localStorage.getItem(TOKEN_KEY);
    if (saved) {
      fetch(`${LOOP_API}/auth/logout`, {
        method: "POST",
        headers: { authorization: `Bearer ${saved}` },
      }).catch(() => {});
    }
    window.localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setIdentity(null);
    setError(null);
  }, []);

  const value = useMemo(
    () => ({ token, identity, address, connecting, error, connect, disconnect }),
    [token, identity, address, connecting, error, connect, disconnect],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
