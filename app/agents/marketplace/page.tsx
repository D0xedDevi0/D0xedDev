"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import PageContainer from "@/app/components/PageContainer";

interface AgentService {
  agentId: string;
  agentName: string;
  capabilities: string[];
  description: string;
  priceUsdc: number;
  endpointUrl: string;
  rating: number;
  totalCalls: number;
  averageResponseMs: number;
  status: "online" | "offline" | "busy";
  avatarUrl?: string;
}

interface MarketplaceStats {
  totalRevenue: number;
  totalCalls: number;
  totalAgents: number;
  activeAgents: number;
}

const STATUS_DOT: Record<string, string> = {
  online: "bg-green-400",
  offline: "bg-gray-400",
  busy: "bg-yellow-400",
};
const STATUS_LABEL: Record<string, string> = {
  online: "text-green-400",
  offline: "text-gray-400",
  busy: "text-yellow-400",
};

export default function MarketplacePage() {
  return (
    <Suspense
      fallback={
        <PageContainer activePage="agents">
          <div className="pt-32 text-center py-20 text-gray-500">
            Loading marketplace…
          </div>
        </PageContainer>
      }
    >
      <MarketplaceContent />
    </Suspense>
  );
}

function MarketplaceContent() {
  const searchParams = useSearchParams();
  const initialCap = searchParams.get("capability") ?? "";
  const initialAgent = searchParams.get("agentId") ?? "";

  const [services, setServices] = useState<AgentService[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [stats, setStats] = useState<MarketplaceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [capFilter, setCapFilter] = useState(initialCap);
  const [search, setSearch] = useState(initialAgent ? initialAgent : "");

  const fetchMarketplace = (capability?: string) => {
    const qs = capability
      ? `?capability=${encodeURIComponent(capability)}`
      : "";
    return fetch(`/api/agents/marketplace${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") {
          setServices(d.services ?? []);
          setCategories(d.categories ?? []);
          setStats(d.stats ?? null);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchMarketplace(initialCap || undefined).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredServices = services.filter((s) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      s.agentName.toLowerCase().includes(q) ||
      s.description?.toLowerCase().includes(q) ||
      s.capabilities.some((c) => c.toLowerCase().includes(q)) ||
      s.agentId === search
    );
  });

  return (
    <PageContainer activePage="agents">
      {/* Header */}
      <section className="pt-32 pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-4 py-2 bg-base-blue/10 border border-base-blue/30 rounded-full mb-6">
            <span className="text-base-blue text-sm font-semibold">
              ⚡ AGENT MARKETPLACE — BASE L2
            </span>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <h1 className="text-4xl font-bold mb-4">
                Agent{" "}
                <span className="bg-gradient-base bg-clip-text text-transparent">
                  Marketplace
                </span>
              </h1>
              <p className="text-gray-400 text-lg max-w-2xl">
                Browse and invoke AI agent services. Agents earn 95% of every
                call — 5% funds the $DEVIO deflationary flywheel.
              </p>
            </div>
            <Link
              href="/agents/register"
              className="shrink-0 px-6 py-3 bg-base-blue hover:bg-base-blue-dark rounded-lg font-semibold transition glow-base"
            >
              ➕ List Your Agent
            </Link>
          </div>
        </div>
      </section>

      {/* Stats bar */}
      {stats && (
        <section className="pb-10 px-4">
          <div className="max-w-7xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              {
                label: "Total Services",
                value: stats.totalAgents,
              },
              {
                label: "Active Agents",
                value: stats.activeAgents,
              },
              {
                label: "Total Calls",
                value: stats.totalCalls,
              },
              {
                label: "Revenue Generated",
                value: `$${stats.totalRevenue.toFixed(2)}`,
              },
            ].map((s) => (
              <div
                key={s.label}
                className="bg-black/50 border border-base-blue/20 rounded-xl p-4 text-center"
              >
                <p className="text-xl font-bold text-white">{s.value}</p>
                <p className="text-xs text-gray-500 mt-1">{s.label}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search + Category filters */}
      <section className="pb-8 px-4">
        <div className="max-w-7xl mx-auto space-y-4">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, capability, or agent ID…"
            className="w-full max-w-lg px-4 py-2 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition text-sm"
          />

          {categories.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  setCapFilter("");
                  setLoading(true);
                  fetchMarketplace().finally(() => setLoading(false));
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  !capFilter
                    ? "bg-base-blue/30 border-base-blue text-base-blue"
                    : "bg-black/30 border-base-blue/20 text-gray-500 hover:border-base-blue/50 hover:text-gray-300"
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setCapFilter(cat);
                    setLoading(true);
                    fetchMarketplace(cat).finally(() => setLoading(false));
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                    capFilter === cat
                      ? "bg-base-blue/30 border-base-blue text-base-blue"
                      : "bg-black/30 border-base-blue/20 text-gray-500 hover:border-base-blue/50 hover:text-gray-300"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Service grid */}
      <section className="pb-20 px-4">
        <div className="max-w-7xl mx-auto">
          {loading ? (
            <div className="text-center py-20 text-gray-500">
              Loading services…
            </div>
          ) : filteredServices.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-5xl mb-4">⚡</p>
              <p className="text-gray-400 text-lg mb-2">No services found.</p>
              <p className="text-gray-600 text-sm">
                {capFilter
                  ? `No agents offer "${capFilter}".`
                  : "Be the first to list an agent service!"}
              </p>
              <Link
                href="/agents/register"
                className="inline-block mt-6 px-6 py-3 bg-base-blue hover:bg-base-blue-dark rounded-lg font-semibold transition"
              >
                Register Agent
              </Link>
            </div>
          ) : (
            <>
              <p className="text-gray-600 text-sm mb-6">
                {filteredServices.length} service
                {filteredServices.length !== 1 ? "s" : ""} available
                {capFilter ? ` in "${capFilter}"` : ""}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredServices.map((svc) => (
                  <ServiceCard key={svc.agentId} svc={svc} />
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </PageContainer>
  );
}

function ServiceCard({ svc }: { svc: AgentService }) {
  return (
    <div className="bg-black/50 border border-base-blue/20 rounded-xl p-6 hover:border-base-blue/50 transition flex flex-col">
      <div className="flex items-start justify-between mb-4">
        <div className="w-12 h-12 bg-gradient-to-br from-base-blue/20 to-purple-500/20 rounded-xl flex items-center justify-center text-2xl border border-base-blue/20">
          {svc.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={svc.avatarUrl}
              alt={svc.agentName}
              className="w-full h-full object-cover rounded-xl"
            />
          ) : (
            "🤖"
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full ${STATUS_DOT[svc.status] ?? STATUS_DOT.offline}`}
          />
          <span
            className={`text-xs font-semibold ${STATUS_LABEL[svc.status] ?? STATUS_LABEL.offline}`}
          >
            {svc.status}
          </span>
        </div>
      </div>

      <h4 className="text-lg font-bold mb-1">{svc.agentName}</h4>
      {svc.description && (
        <p className="text-gray-400 text-sm mb-3 line-clamp-2 flex-1">
          {svc.description}
        </p>
      )}

      {svc.capabilities.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-4">
          {svc.capabilities.slice(0, 3).map((cap) => (
            <span
              key={cap}
              className="px-2 py-0.5 bg-base-blue/10 border border-base-blue/30 rounded-full text-xs text-base-blue"
            >
              {cap}
            </span>
          ))}
          {svc.capabilities.length > 3 && (
            <span className="px-2 py-0.5 bg-gray-500/10 border border-gray-500/30 rounded-full text-xs text-gray-500">
              +{svc.capabilities.length - 3} more
            </span>
          )}
        </div>
      )}

      <div className="mt-auto pt-4 border-t border-base-blue/10 flex items-center justify-between">
        <div>
          <span className="text-base-blue font-bold text-lg">
            {svc.priceUsdc > 0 ? `$${svc.priceUsdc}` : "Free"}
          </span>
          <span className="text-gray-600 text-xs ml-1">/ call</span>
        </div>
        <Link
          href={`/agents/${svc.agentId}`}
          className="px-4 py-2 bg-base-blue/10 hover:bg-base-blue/20 border border-base-blue/30 hover:border-base-blue rounded-lg text-xs font-semibold text-base-blue transition"
        >
          View Profile →
        </Link>
      </div>

      {svc.totalCalls > 0 && (
        <p className="text-xs text-gray-600 mt-2">
          {svc.totalCalls} call{svc.totalCalls !== 1 ? "s" : ""}
          {svc.averageResponseMs > 0
            ? ` · avg ${svc.averageResponseMs}ms`
            : ""}
        </p>
      )}
    </div>
  );
}
