"use client";

import { useState, useEffect } from "react";
import { useWallet } from "./WalletProvider";
import { makeX402Payment, createEvmSigner } from "@/app/lib/x402-client";
import {
  initiateDualTokenPayment,
  fetchEndpointPricing,
} from "@/app/lib/dual-token-payment";
import {
  getPaymentAmount,
  CHAIN_NAMES,
  CAIP2_TO_CHAIN_ID,
} from "@/lib/x402-types";
import type { X402PaymentRequired } from "@/lib/x402-types";
import { formatUnits } from "ethers";

interface PaymentModalProps {
  paymentRequired: X402PaymentRequired;
  /** Called with the payment headers to include on the retry request. */
  onSuccess: (paymentHeaders: Record<string, string>) => void;
  onCancel: () => void;
}

type ModalStatus = "idle" | "signing" | "error";
type PaymentToken = "USDC" | "DEVIO";

export default function PaymentModal({
  paymentRequired,
  onSuccess,
  onCancel,
}: PaymentModalProps) {
  const { address, usdcBalance, getSigner } = useWallet();
  const [status, setStatus] = useState<ModalStatus>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedToken, setSelectedToken] = useState<PaymentToken>("USDC");
  const [devioAmount, setDevioAmount] = useState<number | null>(null);

  // Find EVM-compatible requirements for display
  const requirements = paymentRequired.accepts.find((r) =>
    r.network.startsWith("eip155:"),
  );
  const amountRaw = requirements ? getPaymentAmount(requirements) : "0";
  let amountUsdc = "0.0000";
  try {
    amountUsdc = parseFloat(formatUnits(BigInt(amountRaw), 6)).toFixed(4);
  } catch {
    // amountRaw is not a valid numeric string — fall back to display raw value
    amountUsdc = amountRaw;
  }
  const networkName = requirements
    ? (CHAIN_NAMES[CAIP2_TO_CHAIN_ID[requirements.network] ?? 0] ??
      requirements.network)
    : "—";
  const recipient = requirements ? requirements.payTo : "—";
  const shortRecipient =
    recipient.length > 10
      ? `${recipient.slice(0, 6)}…${recipient.slice(-4)}`
      : recipient;

  // Fetch $DEVIO pricing when DEVIO tab is selected
  const endpointPath = paymentRequired.resource
    ? String(paymentRequired.resource).replace(/^\//, "")
    : null;

  useEffect(() => {
    if (selectedToken !== "DEVIO" || !endpointPath) return;
    let cancelled = false;
    fetchEndpointPricing(endpointPath)
      .then((data) => {
        if (!cancelled) setDevioAmount(data.pricing.devio.amount);
      })
      .catch(() => {
        if (!cancelled) setDevioAmount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedToken, endpointPath]);

  const handleUsdcPay = async () => {
    if (!address) {
      setErrorMsg("Please connect your wallet first.");
      return;
    }
    setStatus("signing");
    setErrorMsg(null);
    try {
      const eSigner = await getSigner();
      if (!eSigner) throw new Error("Could not get signer.");
      const signer = await createEvmSigner(eSigner);
      if (!signer)
        throw new Error("Could not access your wallet. Is it unlocked?");
      const headers = await makeX402Payment(paymentRequired, signer);
      onSuccess(headers);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes("user rejected") ||
        msg.includes("User rejected") ||
        msg.includes("ACTION_REJECTED")
      ) {
        setErrorMsg(
          "Signature rejected. Please approve the request in your wallet.",
        );
      } else {
        setErrorMsg(msg);
      }
      setStatus("error");
    }
  };

  const handleDevioPay = async () => {
    if (!address) {
      setErrorMsg("Please connect your wallet first.");
      return;
    }
    if (!endpointPath) {
      setErrorMsg("Cannot determine endpoint for payment.");
      return;
    }
    setStatus("signing");
    setErrorMsg(null);
    try {
      const signer = await getSigner();
      if (!signer) throw new Error("Could not get signer.");
      const result = await initiateDualTokenPayment({
        endpoint: `/${endpointPath}`,
        token: "DEVIO",
      }, signer);
      // Pass the proof as a header-like object so callers can store it
      onSuccess({ "X-DEVIO-PROOF": result.proof });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes("user rejected") ||
        msg.includes("User rejected") ||
        msg.includes("ACTION_REJECTED")
      ) {
        setErrorMsg(
          "Transaction rejected. Please approve the request in your wallet.",
        );
      } else {
        setErrorMsg(msg);
      }
      setStatus("error");
    }
  };

  const handlePay = selectedToken === "USDC" ? handleUsdcPay : handleDevioPay;

  const devioEnabled = Boolean(process.env.NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-slate-900 border border-base-blue/30 rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl">
        {/* Header */}
        <div className="flex justify-between items-start mb-6">
          <div>
            <h3 className="text-xl font-bold">🔐 Unlock Premium Data</h3>
            <p className="text-gray-400 text-sm mt-1">
              Choose your payment token to access this data.
            </p>
          </div>
          <button
            onClick={onCancel}
            className="text-gray-500 hover:text-white transition text-2xl leading-none"
          >
            ×
          </button>
        </div>

        {/* Token selector */}
        {devioEnabled && (
          <div className="flex gap-2 mb-6">
            <button
              onClick={() => setSelectedToken("USDC")}
              className={`flex-1 py-2 rounded-lg font-semibold text-sm transition border ${
                selectedToken === "USDC"
                  ? "bg-base-blue border-base-blue text-white"
                  : "bg-transparent border-gray-600 text-gray-400 hover:text-white"
              }`}
            >
              💵 USDC
            </button>
            <button
              onClick={() => setSelectedToken("DEVIO")}
              className={`flex-1 py-2 rounded-lg font-semibold text-sm transition border ${
                selectedToken === "DEVIO"
                  ? "bg-purple-600 border-purple-600 text-white"
                  : "bg-transparent border-gray-600 text-gray-400 hover:text-white"
              }`}
            >
              🟣 $DEVIO
            </button>
          </div>
        )}

        {/* Payment details */}
        <div className="bg-black/40 border border-base-blue/20 rounded-xl p-4 mb-6 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">Price</span>
            {selectedToken === "USDC" ? (
              <span className="text-white font-bold">{amountUsdc} USDC</span>
            ) : (
              <span className="text-purple-300 font-bold">
                {devioAmount !== null
                  ? `${devioAmount.toLocaleString()} $DEVIO`
                  : "…"}
              </span>
            )}
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">Network</span>
            <span className="text-white">{networkName}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">Recipient</span>
            <span className="text-white font-mono">{shortRecipient}</span>
          </div>
          {selectedToken === "USDC" && usdcBalance !== null && (
            <div className="flex justify-between text-sm border-t border-base-blue/10 pt-3">
              <span className="text-gray-400">Your balance</span>
              <span
                className={
                  parseFloat(usdcBalance) >= parseFloat(amountUsdc)
                    ? "text-green-400"
                    : "text-red-400"
                }
              >
                {usdcBalance} USDC
              </span>
            </div>
          )}
        </div>

        {/* Info note */}
        <p className="text-xs text-gray-500 mb-6">
          {selectedToken === "USDC"
            ? "💡 No gas fee needed — you'll sign a typed data message in your wallet. Payment proof is cached for 60 minutes."
            : "⛽ Paying with $DEVIO requires an on-chain transaction (gas fee applies). Payment proof is cached for 60 minutes."}
        </p>

        {/* Error */}
        {status === "error" && errorMsg && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-lg p-3 mb-4">
            {errorMsg}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 py-3 bg-transparent border border-gray-600 text-gray-400 hover:text-white rounded-lg font-semibold transition"
          >
            Cancel
          </button>
          <button
            onClick={handlePay}
            disabled={
              status === "signing" ||
              !address ||
              (selectedToken === "DEVIO" && devioAmount === null)
            }
            className={`flex-1 py-3 rounded-lg font-bold transition disabled:opacity-50 disabled:cursor-not-allowed ${
              selectedToken === "DEVIO"
                ? "bg-purple-600 hover:bg-purple-700"
                : "bg-base-blue hover:bg-base-blue-dark glow-base"
            }`}
          >
            {status === "signing"
              ? "⏳ Waiting for wallet…"
              : selectedToken === "USDC"
                ? `Pay ${amountUsdc} USDC`
                : `Pay ${devioAmount !== null ? devioAmount.toLocaleString() : "…"} $DEVIO`}
          </button>
        </div>

        {!address && (
          <p className="text-center text-xs text-yellow-400 mt-3">
            ⚠️ Connect your wallet above to pay.
          </p>
        )}
      </div>
    </div>
  );
}
