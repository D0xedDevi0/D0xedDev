"use client";

import { useState, useEffect, useCallback } from "react";
import { useWallet } from "./WalletProvider";
import PaymentModal from "./PaymentModal";
import {
  decodePaymentRequired,
  getProofFromCache,
  cacheProof,
} from "@/app/lib/x402-client";
import type { X402PaymentRequired } from "@/lib/x402-types";

interface PremiumDataSectionProps<T> {
  /** Path of the x402-gated endpoint, e.g. "/api/trading/positions" */
  endpoint: string;
  /** Human-readable USDC price shown in the locked CTA, e.g. "0.02" */
  priceUsdc: string;
  /** Section title shown in the locked state header */
  title: string;
  /** Short description shown below the lock icon */
  description: string;
  /** HTTP method for the endpoint (default: "GET") */
  method?: "GET" | "POST";
  /** Additional request body for POST endpoints */
  body?: unknown;
  /** Render function called with the unlocked data once the payment succeeds */
  children: (data: T) => React.ReactNode;
}

/**
 * PremiumDataSection
 *
 * Wraps any premium data section with the full x402 lock → pay → unlock flow:
 * 1. Locked state: shows price badge and "Pay to Unlock" CTA
 * 2. Clicking CTA triggers a fetch that receives a 402 → opens PaymentModal
 * 3. On payment success the data is fetched and rendered via `children`
 * 4. Unlocked state is cached in sessionStorage (keyed by endpoint + wallet)
 *    so users don't re-pay on page navigation within the same session
 */
export default function PremiumDataSection<T>({
  endpoint,
  priceUsdc,
  title,
  description,
  method = "GET",
  body,
  children,
}: PremiumDataSectionProps<T>) {
  const { address } = useWallet();
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "loaded" | "error">(
    "idle",
  );
  const [paymentRequired, setPaymentRequired] =
    useState<X402PaymentRequired | null>(null);

  // Session-storage cache key per endpoint + wallet
  const sessionKey = address
    ? `pds_${encodeURIComponent(endpoint)}_${address.toLowerCase()}`
    : null;

  // Restore from sessionStorage on mount / wallet change
  useEffect(() => {
    if (!sessionKey) return;
    try {
      const cached = sessionStorage.getItem(sessionKey);
      if (cached) {
        setData(JSON.parse(cached) as T);
        setStatus("loaded");
      }
    } catch (err) {
      // sessionStorage unavailable or data was invalid JSON — ignore
      console.debug("[PremiumDataSection] sessionStorage restore failed:", err);
    }
  }, [sessionKey]);

  const fetchData = useCallback(
    async (extraHeaders?: Record<string, string>) => {
      if (!address) return;
      setStatus("loading");

      const headers: Record<string, string> = {};
      const cachedProof = getProofFromCache(endpoint, address);
      if (cachedProof) Object.assign(headers, cachedProof);
      if (extraHeaders) Object.assign(headers, extraHeaders);
      if (method === "POST") headers["Content-Type"] = "application/json";

      try {
        const res = await fetch(endpoint, {
          method,
          headers,
          body: method === "POST" ? JSON.stringify(body) : undefined,
        });

        if (res.status === 402) {
          const headerVal = res.headers.get("payment-required");
          if (headerVal) setPaymentRequired(decodePaymentRequired(headerVal));
          setStatus("idle");
          return;
        }
        if (!res.ok) {
          setStatus("error");
          return;
        }
        const json = (await res.json()) as T;
        setData(json);
        setStatus("loaded");

        // Persist to sessionStorage so the section stays unlocked this session
        if (sessionKey) {
          try {
            sessionStorage.setItem(sessionKey, JSON.stringify(json));
          } catch {
            // Non-fatal
          }
        }
      } catch {
        setStatus("error");
      }
    },
    [address, endpoint, method, body, sessionKey],
  );

  const handlePaymentSuccess = useCallback(
    async (paymentHeaders: Record<string, string>) => {
      if (address) cacheProof(endpoint, address, paymentHeaders);
      setPaymentRequired(null);
      await fetchData(paymentHeaders);
    },
    [address, endpoint, fetchData],
  );

  return (
    <>
      <div className="bg-black/50 border border-base-blue/20 rounded-2xl p-8">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h3 className="text-2xl font-bold">{title}</h3>
            <p className="text-gray-400 text-sm mt-1">{description}</p>
          </div>
          <span className="px-3 py-1 bg-base-blue/10 border border-base-blue/30 rounded-full text-xs text-base-blue font-semibold">
            {priceUsdc} USDC
          </span>
        </div>

        {/* Idle / locked */}
        {status === "idle" && !data && (
          <div className="text-center py-8">
            <p className="text-5xl mb-4">🔒</p>
            {!address ? (
              <p className="text-gray-400">
                Connect your wallet to unlock this data.
              </p>
            ) : (
              <>
                <p className="text-gray-400 mb-4">{description}</p>
                <button
                  onClick={() => fetchData()}
                  className="px-6 py-3 bg-base-blue hover:bg-base-blue-dark rounded-lg font-bold transition glow-base"
                >
                  Pay {priceUsdc} USDC to Unlock
                </button>
              </>
            )}
          </div>
        )}

        {/* Loading */}
        {status === "loading" && (
          <div className="text-center py-8 text-base-blue">
            <div className="text-4xl mb-3 animate-spin">⏳</div>
            <p>Loading…</p>
          </div>
        )}

        {/* Error */}
        {status === "error" && (
          <div className="text-center py-8 text-red-400">
            <p>⚠️ Failed to load data. Please try again.</p>
            <button
              onClick={() => fetchData()}
              className="mt-3 px-4 py-2 bg-red-500/10 border border-red-500/30 rounded-lg text-sm hover:bg-red-500/20 transition"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loaded */}
        {status === "loaded" && data !== null && children(data)}
      </div>

      {/* Payment modal */}
      {paymentRequired && (
        <PaymentModal
          paymentRequired={paymentRequired}
          onSuccess={handlePaymentSuccess}
          onCancel={() => setPaymentRequired(null)}
        />
      )}
    </>
  );
}
