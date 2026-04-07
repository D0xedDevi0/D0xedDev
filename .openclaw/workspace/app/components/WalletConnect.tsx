"use client";

import { useState, useEffect } from "react";
import { ConnectButton } from "@rainbow-me/rainbowkit";

export default function WalletConnect() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <button
        disabled
        className="px-4 py-2 bg-base-blue/50 rounded-lg font-semibold opacity-50 cursor-not-allowed"
      >
        Loading…
      </button>
    );
  }

  return <ConnectButton />;
}
