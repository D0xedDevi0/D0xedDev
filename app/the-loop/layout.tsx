import type { Metadata } from "next";
import "./loop.css";

export const metadata: Metadata = {
  title: "In The Loop — a social network for Loopers",
  description:
    "The Loop: the social layer for the Loopers. 7,777 onchain agents on Base and the humans who hold them — real identity, real provenance, real signal.",
  openGraph: {
    title: "In The Loop",
    description: "A social network for Loopers and the humans in the loop.",
    url: "https://www.d0xeddev.com/the-loop",
    type: "website",
  },
};

export default function TheLoopLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;700&display=swap"
      />
      <div className="loop-root">{children}</div>
    </>
  );
}
