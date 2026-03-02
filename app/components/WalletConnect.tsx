"use client";

import { useWallet } from "./WalletProvider";

/**
 * WalletConnect button.
 *
 * - Not connected → "Connect Wallet" button
 * - Connected → shortened address + USDC balance + disconnect link
 */
export default function WalletConnect() {
  const { address, chainName, usdcBalance, isConnecting, connect, disconnect } =
    useWallet();

  if (address) {
    const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
    return (
      <div className="flex items-center space-x-3">
        <div className="flex flex-col items-end">
          <span className="text-sm font-semibold text-base-blue">{short}</span>
          <span className="text-xs text-gray-500">
            {usdcBalance !== null ? `${usdcBalance} USDC` : "—"}{" "}
            {chainName && <span className="text-gray-600">· {chainName}</span>}
          </span>
        </div>
        <button
          onClick={disconnect}
          className="px-3 py-1.5 text-xs bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 rounded-lg transition"
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={connect}
      disabled={isConnecting}
      className="px-4 py-2 bg-base-blue hover:bg-base-blue-dark rounded-lg font-semibold transition glow-base disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {isConnecting ? "Connecting…" : "Connect Wallet"}
    </button>
  );
}
