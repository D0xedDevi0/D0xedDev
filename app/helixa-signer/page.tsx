"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { getAddress, verifyMessage } from "ethers";

type WalletProviderLike = {
  isRabby?: boolean;
  isMetaMask?: boolean;
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
};

type Eip6963ProviderDetail = {
  info: {
    uuid: string;
    name: string;
    icon?: string;
    rdns?: string;
  };
  provider: WalletProviderLike;
};

type WalletChoice = {
  id: string;
  label: string;
  detail: string;
  provider: WalletProviderLike;
  preferred?: boolean;
};

type StatusTone = "idle" | "good" | "warn" | "bad";

type StatusState = {
  tone: StatusTone;
  message: string;
};

type RuntimeWalletWindow = Window &
  typeof globalThis & {
    ethereum?: WalletProviderLike & { providers?: WalletProviderLike[] };
    rabby?: WalletProviderLike;
    __DEVIO_MOBILE_SIGNER_TEST__?: {
      buildSiwaMessage: (address: string, timestamp: string) => string;
      detectEnvironment: () => string[];
    };
  };

function getRuntimeWindow() {
  return window as RuntimeWalletWindow;
}

const HELIXA_ORIGIN = "api.helixa.xyz";
const REQUIRED_ADDRESS = "0x23129c0472172D75bEd1e6dd061301796760Ecd9";
const BASE_CHAIN_ID = 8453;
const BASE_CHAIN_HEX = "0x2105";
const WALLETCONNECT_PROJECT_ID =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ||
  process.env.NEXT_PUBLIC_REOWN_PROJECT_ID ||
  "";

function buildSiwaMessage(address: string, timestamp: string) {
  return [
    `Sign-In With Agent: ${HELIXA_ORIGIN} wants you to sign in with your wallet`,
    "",
    `Address: ${address}`,
    `Timestamp: ${timestamp}`,
  ].join("\n");
}

function shortAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function normalizeAddress(address: string) {
  try {
    return getAddress(address);
  } catch {
    return address;
  }
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Unknown wallet error";
}

function uniqueProviders(providers: WalletChoice[]) {
  const seen = new Set<WalletProviderLike>();
  return providers.filter((choice) => {
    if (seen.has(choice.provider)) return false;
    seen.add(choice.provider);
    return true;
  });
}

function detectMobileHints() {
  if (typeof window === "undefined") return [];
  const runtimeWindow = getRuntimeWindow();
  const userAgent = runtimeWindow.navigator.userAgent.toLowerCase();
  const hints: string[] = [];
  if (/iphone|ipad|ipod|android/.test(userAgent)) hints.push("Mobile browser");
  if (/telegram|twitter|fbav|instagram|discord/.test(userAgent)) {
    hints.push("In-app browser detected — wallet injection may be blocked");
  }
  if (runtimeWindow.rabby || runtimeWindow.ethereum?.isRabby) hints.push("Rabby detected");
  if (runtimeWindow.ethereum?.providers?.some((provider) => provider.isRabby)) {
    hints.push("Rabby detected in injected providers");
  }
  if (runtimeWindow.ethereum) hints.push("Injected wallet available");
  return hints;
}

async function switchToBase(provider: WalletProviderLike) {
  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: BASE_CHAIN_HEX }],
    });
  } catch (error) {
    const maybeCode = (error as { code?: number })?.code;
    if (maybeCode !== 4902) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: BASE_CHAIN_HEX,
          chainName: "Base Mainnet",
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: ["https://mainnet.base.org"],
          blockExplorerUrls: ["https://basescan.org"],
        },
      ],
    });
  }
}

function createInjectedWalletChoices(details: Eip6963ProviderDetail[]) {
  if (typeof window === "undefined") return [];
  const runtimeWindow = getRuntimeWindow();
  const choices: WalletChoice[] = [];

  for (const detail of details) {
    choices.push({
      id: `eip6963:${detail.info.uuid}`,
      label: detail.info.name,
      detail: detail.info.rdns || "Injected wallet",
      provider: detail.provider,
      preferred: /rabby/i.test(`${detail.info.name} ${detail.info.rdns || ""}`),
    });
  }

  if (runtimeWindow.rabby) {
    choices.push({
      id: "window.rabby",
      label: "Rabby",
      detail: "Rabby mobile/browser provider",
      provider: runtimeWindow.rabby,
      preferred: true,
    });
  }

  const injected = runtimeWindow.ethereum;
  if (injected?.providers?.length) {
    injected.providers.forEach((provider, index) => {
      choices.push({
        id: `window.ethereum.providers.${index}`,
        label: provider.isRabby ? "Rabby" : provider.isMetaMask ? "MetaMask" : "Injected wallet",
        detail: "Browser injected provider",
        provider,
        preferred: provider.isRabby,
      });
    });
  } else if (injected) {
    choices.push({
      id: "window.ethereum",
      label: injected.isRabby ? "Rabby" : injected.isMetaMask ? "MetaMask" : "Injected wallet",
      detail: "Browser injected provider",
      provider: injected,
      preferred: injected.isRabby,
    });
  }

  return uniqueProviders(choices).sort((a, b) => Number(Boolean(b.preferred)) - Number(Boolean(a.preferred)));
}

export default function MobileHelixaSignerPage() {
  const [address, setAddress] = useState(REQUIRED_ADDRESS);
  const [timestamp, setTimestamp] = useState(() => new Date().toISOString());
  const [signature, setSignature] = useState("");
  const [connectedAddress, setConnectedAddress] = useState("");
  const [providerLabel, setProviderLabel] = useState("");
  const [walletChoices, setWalletChoices] = useState<WalletChoice[]>([]);
  const [environmentHints, setEnvironmentHints] = useState<string[]>([]);
  const [status, setStatus] = useState<StatusState>({ tone: "idle", message: "Ready for mobile signing." });
  const [copied, setCopied] = useState<string | null>(null);
  const activeProviderRef = useRef<WalletProviderLike | null>(null);

  const effectiveAddress = useMemo(() => normalizeAddress(connectedAddress || address), [address, connectedAddress]);
  const siwaMessage = useMemo(() => buildSiwaMessage(effectiveAddress, timestamp), [effectiveAddress, timestamp]);
  const token = useMemo(() => (signature ? `${effectiveAddress}:${timestamp}:${signature}` : ""), [effectiveAddress, signature, timestamp]);
  const authHeader = useMemo(() => (token ? `Authorization: ${"Bearer"} ${token}` : ""), [token]);

  const refreshWallets = useCallback(() => {
    setEnvironmentHints(detectMobileHints());
    setWalletChoices((current) => createInjectedWalletChoices([]).concat(current.filter((choice) => choice.id.startsWith("eip6963:"))));
  }, []);

  useEffect(() => {
    const details = new Map<string, Eip6963ProviderDetail>();
    const onAnnounce = (event: Event) => {
      const providerEvent = event as CustomEvent<Eip6963ProviderDetail>;
      if (!providerEvent.detail?.provider || !providerEvent.detail?.info?.uuid) return;
      details.set(providerEvent.detail.info.uuid, providerEvent.detail);
      setWalletChoices(createInjectedWalletChoices(Array.from(details.values())));
      setEnvironmentHints(detectMobileHints());
    };

    const runtimeWindow = getRuntimeWindow();

    runtimeWindow.addEventListener("eip6963:announceProvider", onAnnounce as EventListener);
    runtimeWindow.dispatchEvent(new Event("eip6963:requestProvider"));
    setWalletChoices(createInjectedWalletChoices([]));
    setEnvironmentHints(detectMobileHints());

    runtimeWindow.__DEVIO_MOBILE_SIGNER_TEST__ = {
      buildSiwaMessage,
      detectEnvironment: detectMobileHints,
    };

    return () => {
      runtimeWindow.removeEventListener("eip6963:announceProvider", onAnnounce as EventListener);
      delete runtimeWindow.__DEVIO_MOBILE_SIGNER_TEST__;
    };
  }, []);

  const copyText = useCallback(async (label: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 1600);
    } catch (error) {
      setStatus({ tone: "warn", message: `Copy failed: ${getErrorMessage(error)}` });
    }
  }, []);

  const sharePage = useCallback(async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: "D0xedDev Helixa Signer", url: shareUrl });
        return;
      }
      await copyText("page link", shareUrl);
    } catch (error) {
      setStatus({ tone: "warn", message: `Share failed: ${getErrorMessage(error)}` });
    }
  }, [copyText]);

  const connectWithProvider = useCallback(
    async (choice: WalletChoice) => {
      setStatus({ tone: "idle", message: `Opening ${choice.label}…` });
      try {
        const accounts = (await choice.provider.request({ method: "eth_requestAccounts" })) as string[];
        const selected = normalizeAddress(accounts?.[0] || "");
        if (!selected) throw new Error("No account returned by wallet.");
        activeProviderRef.current = choice.provider;
        setConnectedAddress(selected);
        setProviderLabel(choice.label);
        setAddress(selected);
        await switchToBase(choice.provider);
        setStatus({ tone: "good", message: `${choice.label} connected on Base: ${shortAddress(selected)}` });
      } catch (error) {
        activeProviderRef.current = null;
        setConnectedAddress("");
        setProviderLabel("");
        setSignature("");
        setStatus({ tone: "bad", message: getErrorMessage(error) });
      }
    },
    [],
  );

  const connectWalletConnect = useCallback(async () => {
    if (!WALLETCONNECT_PROJECT_ID) {
      setStatus({
        tone: "warn",
        message: "WalletConnect needs NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID or NEXT_PUBLIC_REOWN_PROJECT_ID on the deployed site.",
      });
      return;
    }

    setStatus({ tone: "idle", message: "Opening WalletConnect mobile modal…" });
    try {
      const { default: EthereumProvider } = await import("@walletconnect/ethereum-provider");
      const provider = await EthereumProvider.init({
        projectId: WALLETCONNECT_PROJECT_ID,
        chains: [BASE_CHAIN_ID],
        optionalChains: [BASE_CHAIN_ID],
        methods: ["eth_requestAccounts", "personal_sign", "wallet_switchEthereumChain", "wallet_addEthereumChain"],
        showQrModal: true,
        metadata: {
          name: "D0xedDev Helixa Signer",
          description: "Mobile SIWA signer for the D0xedDev Helixa agent profile.",
          url: window.location.origin,
          icons: ["https://ik.imagekit.io/cgu27mrqq/DEVIO_LOGO.png?updatedAt=1772314468568"],
        },
      });

      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      const selected = normalizeAddress(accounts?.[0] || "");
      if (!selected) throw new Error("WalletConnect returned no account.");
      activeProviderRef.current = provider as WalletProviderLike;
      setConnectedAddress(selected);
      setProviderLabel("WalletConnect");
      setAddress(selected);
      await switchToBase(provider as WalletProviderLike);
      setStatus({ tone: "good", message: `WalletConnect paired on Base: ${shortAddress(selected)}` });
    } catch (error) {
      activeProviderRef.current = null;
      setConnectedAddress("");
      setProviderLabel("");
      setSignature("");
      setStatus({ tone: "bad", message: getErrorMessage(error) });
    }
  }, []);

  const signWithActiveWallet = useCallback(async () => {
    const provider = activeProviderRef.current;
    if (!provider || !connectedAddress) {
      setStatus({ tone: "warn", message: "Connect Rabby/mobile wallet first, then sign." });
      return;
    }

    setStatus({ tone: "idle", message: "Requesting wallet signature…" });
    try {
      const signed = (await provider.request({
        method: "personal_sign",
        params: [siwaMessage, connectedAddress],
      })) as string;
      setSignature(signed);
      const recovered = verifyMessage(siwaMessage, signed);
      const expected = normalizeAddress(connectedAddress);
      if (normalizeAddress(recovered) !== expected) {
        setStatus({ tone: "warn", message: `Signature recovered ${shortAddress(recovered)}, expected ${shortAddress(expected)}.` });
        return;
      }
      setStatus({ tone: "good", message: "Signature verified locally. Token ready to copy." });
    } catch (error) {
      setStatus({ tone: "bad", message: getErrorMessage(error) });
    }
  }, [connectedAddress, siwaMessage]);

  const statusClasses = {
    idle: "border-white/10 bg-white/5 text-slate-200",
    good: "border-emerald-400/35 bg-emerald-400/10 text-emerald-100",
    warn: "border-amber-300/35 bg-amber-300/10 text-amber-100",
    bad: "border-red-400/40 bg-red-500/10 text-red-100",
  }[status.tone];

  return (
    <main className="min-h-screen overflow-x-hidden bg-black text-white">
      <section className="relative isolate px-4 pb-28 pt-24 sm:px-6 lg:px-8">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top,rgba(0,82,255,0.35),transparent_34%),radial-gradient(circle_at_85%_20%,rgba(0,212,255,0.18),transparent_30%),linear-gradient(180deg,#02040f_0%,#000_74%)]" />
        <div className="absolute left-1/2 top-10 -z-10 h-64 w-64 -translate-x-1/2 rounded-full bg-base-blue/20 blur-3xl" />

        <div className="mx-auto flex max-w-3xl flex-col gap-5">
          <Link href="/" className="w-fit rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs font-black uppercase tracking-[0.2em] text-cyan-100">
            ← D0xedDev Hub
          </Link>

          <div className="rounded-[2rem] border border-base-blue/25 bg-black/55 p-5 shadow-[0_0_60px_rgba(0,82,255,0.22)] backdrop-blur-xl sm:p-7">
            <div className="mb-5 inline-flex rounded-full border border-cyan-300/25 bg-cyan-300/10 px-3 py-1 text-[11px] font-black uppercase tracking-[0.22em] text-cyan-100">
              Phone-first Helixa SIWA
            </div>
            <h1 className="text-4xl font-black leading-[0.95] tracking-tight sm:text-6xl">
              Mobile signer for <span className="bg-gradient-electric bg-clip-text text-transparent">DEVIO</span>
            </h1>
            <p className="mt-4 text-base leading-7 text-slate-300 sm:text-lg">
              Connect Rabby/mobile wallet or WalletConnect, sign the Helixa SIWA message locally, then copy the authorization token. No private keys. No server upload. Just wallet proof.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 text-xs text-slate-300 sm:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Network</p>
                <p className="mt-1 font-bold text-cyan-100">Base</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Mode</p>
                <p className="mt-1 font-bold text-cyan-100">Local Sign</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Wallet</p>
                <p className="mt-1 font-bold text-cyan-100">Rabby/WC</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Upload</p>
                <p className="mt-1 font-bold text-cyan-100">None</p>
              </div>
            </div>
          </div>

          <div className={`rounded-3xl border p-4 text-sm ${statusClasses}`} role="status" aria-live="polite">
            <span className="font-bold">Status:</span> {status.message}
          </div>

          {environmentHints.length > 0 && (
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
              <p className="mb-2 text-xs font-black uppercase tracking-[0.2em] text-slate-400">Phone/browser readout</p>
              <div className="flex flex-wrap gap-2">
                {environmentHints.map((hint) => (
                  <span key={hint} className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-xs text-cyan-100">
                    {hint}
                  </span>
                ))}
              </div>
            </div>
          )}

          <section className="rounded-[2rem] border border-base-blue/20 bg-black/55 p-5 backdrop-blur-xl sm:p-7">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.22em] text-base-blue-light">Step 1</p>
                <h2 className="mt-1 text-2xl font-black">Connect from phone</h2>
              </div>
              <button onClick={refreshWallets} className="rounded-full border border-white/10 px-3 py-2 text-xs font-bold text-slate-200 hover:border-cyan-300/40">
                Rescan
              </button>
            </div>

            <div className="grid gap-3">
              {walletChoices.map((choice) => (
                <button
                  key={choice.id}
                  onClick={() => connectWithProvider(choice)}
                  className="min-h-16 rounded-2xl border border-cyan-300/25 bg-cyan-300/10 px-4 py-3 text-left transition hover:border-cyan-200/60 active:scale-[0.99]"
                >
                  <span className="block text-base font-black text-cyan-50">Connect {choice.label}</span>
                  <span className="text-xs text-cyan-100/70">{choice.detail}</span>
                </button>
              ))}

              <button
                onClick={connectWalletConnect}
                className="min-h-16 rounded-2xl border border-base-blue/35 bg-base-blue px-4 py-3 text-left font-black text-white shadow-[0_0_30px_rgba(0,82,255,0.28)] transition hover:bg-base-blue-dark active:scale-[0.99]"
              >
                <span className="block text-base">Connect with WalletConnect</span>
                <span className="text-xs text-white/75">Best fallback for mobile wallet apps and HTTPS deploys</span>
              </button>

              <button
                onClick={sharePage}
                className="min-h-14 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-left font-bold text-slate-100 transition hover:border-white/25"
              >
                Share/copy this page link for wallet browser
              </button>
            </div>

            <p className="mt-4 text-sm leading-6 text-slate-400">
              Best mobile route: open this HTTPS page inside Rabby/mobile wallet browser. If Telegram/Discord opens it internally, use share/copy and reopen in wallet browser or Safari/Chrome + WalletConnect.
            </p>
          </section>

          <section className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl sm:p-7">
            <p className="text-xs font-black uppercase tracking-[0.22em] text-base-blue-light">Step 2</p>
            <h2 className="mt-1 text-2xl font-black">Confirm message</h2>
            <label className="mt-5 block text-sm font-bold text-slate-300" htmlFor="signer-address">
              Wallet address
            </label>
            <input
              id="signer-address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              disabled={Boolean(connectedAddress)}
              className="mt-2 w-full rounded-2xl border border-white/10 bg-black/60 px-4 py-4 font-mono text-sm text-white outline-none transition focus:border-cyan-300/50 disabled:cursor-not-allowed disabled:opacity-60"
            />
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => setAddress(REQUIRED_ADDRESS)}
                disabled={Boolean(connectedAddress)}
                className="rounded-full border border-white/10 px-3 py-2 text-xs font-bold text-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Use DEVIO wallet
              </button>
              <button onClick={() => setTimestamp(new Date().toISOString())} className="rounded-full border border-white/10 px-3 py-2 text-xs font-bold text-slate-200">
                Refresh timestamp
              </button>
            </div>
            <textarea
              readOnly
              value={siwaMessage}
              className="mt-4 min-h-40 w-full rounded-2xl border border-white/10 bg-black/70 p-4 font-mono text-xs leading-5 text-cyan-50 outline-none"
            />
            <button onClick={() => copyText("message", siwaMessage)} className="mt-3 min-h-12 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-black text-white">
              {copied === "message" ? "Copied message ✅" : "Copy message"}
            </button>
          </section>

          <section className="rounded-[2rem] border border-base-blue/20 bg-black/55 p-5 backdrop-blur-xl sm:p-7">
            <p className="text-xs font-black uppercase tracking-[0.22em] text-base-blue-light">Step 3</p>
            <h2 className="mt-1 text-2xl font-black">Sign + copy token</h2>
            <button onClick={signWithActiveWallet} className="mt-5 min-h-16 w-full rounded-2xl bg-gradient-electric px-5 py-4 text-left font-black text-black shadow-[0_0_36px_rgba(0,212,255,0.28)] active:scale-[0.99]">
              <span className="block text-lg">Sign with {providerLabel || "connected wallet"}</span>
              <span className="text-xs text-black/65">Uses personal_sign and verifies locally</span>
            </button>

            <label className="mt-5 block text-sm font-bold text-slate-300">Signature</label>
            <textarea readOnly value={signature} placeholder="Wallet signature appears here" className="mt-2 min-h-28 w-full rounded-2xl border border-white/10 bg-black/70 p-4 font-mono text-xs leading-5 text-cyan-50 outline-none" />

            <label className="mt-4 block text-sm font-bold text-slate-300">Token only</label>
            <textarea readOnly value={token} placeholder="address:timestamp:signature" className="mt-2 min-h-28 w-full rounded-2xl border border-white/10 bg-black/70 p-4 font-mono text-xs leading-5 text-cyan-50 outline-none" />
            <button onClick={() => copyText("token", token)} disabled={!token} className="mt-3 min-h-12 w-full rounded-2xl border border-base-blue/30 bg-base-blue/15 px-4 py-3 text-sm font-black text-cyan-50 disabled:cursor-not-allowed disabled:opacity-40">
              {copied === "token" ? "Copied token ✅" : "Copy token"}
            </button>

            <label className="mt-4 block text-sm font-bold text-slate-300">Authorization header</label>
            <textarea readOnly value={authHeader} placeholder="Authorization header appears here" className="mt-2 min-h-28 w-full rounded-2xl border border-white/10 bg-black/70 p-4 font-mono text-xs leading-5 text-cyan-50 outline-none" />
            <button onClick={() => copyText("auth", authHeader)} disabled={!authHeader} className="mt-3 min-h-12 w-full rounded-2xl border border-emerald-300/25 bg-emerald-300/10 px-4 py-3 text-sm font-black text-emerald-50 disabled:cursor-not-allowed disabled:opacity-40">
              {copied === "auth" ? "Copied auth header ✅" : "Copy authorization header"}
            </button>
          </section>

          <section className="rounded-[2rem] border border-amber-300/20 bg-amber-300/10 p-5 text-sm leading-6 text-amber-50 sm:p-7">
            <h2 className="text-xl font-black">Mobile ops notes</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>Use HTTPS for WalletConnect. Local files and in-app browsers are unreliable.</li>
              <li>Private keys never touch this page. The wallet only signs the visible message.</li>
              <li>If the token is for a profile update, paste it only into the trusted Helixa/API workflow.</li>
              <li>WalletConnect requires a public project ID configured at deploy time.</li>
            </ul>
          </section>
        </div>
      </section>
    </main>
  );
}
