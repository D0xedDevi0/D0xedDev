import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { WalletProvider } from "./components/WalletProvider";
import { ErrorBoundary } from "./components/ErrorBoundary";
import ClientShell from "./components/ClientShell";
import "./globals.css";

export const metadata: Metadata = {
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
    images: [
      {
        url: "https://ik.imagekit.io/cgu27mrqq/DEVIO_LOGO.png?updatedAt=1772314468568",
        width: 800,
        height: 800,
        alt: "D0xedDev Logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "D0xedDev | Code. Culture. Base.",
    description: "Code. Culture. Base. — D0xedDev Agent Hub on Base L2",
    creator: "@D0xedDevi0",
    images: ["https://ik.imagekit.io/cgu27mrqq/DEVIO_LOGO.png?updatedAt=1772314468568"],
  },
  icons: {
    icon: "https://ik.imagekit.io/cgu27mrqq/DEVIO_LOGO.png?updatedAt=1772314468568",
    apple: "https://ik.imagekit.io/cgu27mrqq/DEVIO_LOGO.png?updatedAt=1772314468568",
  },
  themeColor: "#0052FF",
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
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&family=Space+Grotesk:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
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
      </body>
    </html>
  );
}
