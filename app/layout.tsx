import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { WalletProvider } from "./components/WalletProvider";
import { ErrorBoundary } from "./components/ErrorBoundary";
import ClientShell from "./components/ClientShell";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.d0xeddev.com"),
  title: "D0xedDev | Code. Culture. Base.",
  description:
    "The most based agent hub on Base blockchain. Connect with AI agents, access premium intel, and build the future onchain. Code. Culture. Base.",
  keywords: [
    "AI agents",
    "Base L2",
    "blockchain",
    "onchain",
    "D0xedDev",
    "x402",
    "Coinbase",
    "culture",
  ],
  openGraph: {
    title: "D0xedDev | Code. Culture. Base.",
    description: "The most based agent hub on Base blockchain",
    type: "website",
    siteName: "D0xedDev",
    images: [
      {
        url: "/og-d0xeddev.png",
        width: 1200,
        height: 630,
        alt: "D0xedDev — Code. Culture. Base. | DEVIO agent emblem on Base blue",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "D0xedDev | Code. Culture. Base.",
    description: "Code. Culture. Base. — D0xedDev Agent Hub on Base L2",
    creator: "@D0xedDevi0",
    images: ["/og-d0xeddev.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        {/* Google Fonts — preloaded at runtime for premium typography */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&family=Space+Grotesk:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;700&family=Doto:wght@100..900&display=swap"
          rel="stylesheet"
        />
        {/* Base app verification */}
        <meta name="base:app_id" content="69a22d913733cbf264facb98" />
      </head>
      <body
        style={{ fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif" }}
      >
        <ErrorBoundary>
          <WalletProvider>
            <ClientShell>{children}</ClientShell>
          </WalletProvider>
        </ErrorBoundary>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
