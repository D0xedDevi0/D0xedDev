import { NextResponse } from "next/server";

/**
 * RFC 9727 API catalog (linkset+json) for d0xeddev.com.
 *
 * Discovery entry point for agents: points at the machine-readable descriptors
 * this origin actually serves. Companion documents are advertised through the
 * `Link` response header on `/` (see next.config.mjs).
 *
 * Only resources that are reachable in production belong in this list. Verify
 * with a live request before adding one.
 */
const API_CATALOG = {
  linkset: [
    {
      anchor: "https://www.d0xeddev.com",
      item: [
        {
          href: "https://www.d0xeddev.com/llms.txt",
          type: "text/plain",
          title: "D0xedDev agent index (llms.txt)",
        },
      ],
      "service-desc": [
        {
          href: "https://www.d0xeddev.com/.well-known/agent.json",
          type: "application/json",
          title: "D0xedDev agent card",
        },
        {
          href: "https://www.d0xeddev.com/a2a",
          type: "application/json",
          title: "D0xedDev A2A endpoint",
        },
      ],
      "service-doc": [
        {
          href: "https://www.d0xeddev.com/developers",
          type: "text/html",
          title: "D0xedDev developer documentation",
        },
      ],
      status: [
        {
          href: "https://www.d0xeddev.com/api/health",
          type: "application/json",
          title: "D0xedDev service health",
        },
      ],
      describedby: [
        {
          href: "https://www.d0xeddev.com/.well-known/ai-catalog.json",
          type: "application/json",
          title: "D0xedDev AI agent capability catalog",
        },
      ],
      author: [
        {
          href: "https://x.com/D0xedDevi0",
          type: "text/html",
          title: "D0xedDev",
        },
      ],
    },
  ],
};

export async function GET() {
  return new NextResponse(JSON.stringify(API_CATALOG), {
    status: 200,
    headers: {
      "Content-Type": "application/linkset+json",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
