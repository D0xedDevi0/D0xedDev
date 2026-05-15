import { X402_ENDPOINTS } from "@/lib/x402-config";

const ENDPOINTS = Object.values(X402_ENDPOINTS);

export default function X402Catalog() {
  return (
    <section className="pb-20 px-4">
      <div className="max-w-7xl mx-auto">
        <div className="rounded-2xl border border-base-blue/20 bg-black/50 p-8">
          <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-base-blue">
                x402 endpoint catalog
              </p>
              <h3 className="mt-2 text-2xl font-black text-white">
                Free surface + premium USDC lanes
              </h3>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/55">
                Paid endpoints unlock data/API access only. Payment does not buy
                recommendations, token promotion, priority hype, or investment
                advice. Treat all trading and social intel as research inputs.
              </p>
            </div>
            <a
              href="/api"
              className="inline-flex rounded-xl border border-base-blue/35 px-4 py-2 text-sm font-bold text-base-blue-light hover:bg-base-blue/10"
            >
              Full API docs →
            </a>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {ENDPOINTS.map((endpoint) => (
              <div
                key={`${endpoint.method ?? "GET"}:${endpoint.path}`}
                className="rounded-xl border border-white/10 bg-white/[0.02] p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="rounded-full border border-white/10 bg-black/35 px-2.5 py-1 font-mono text-[11px] text-white/60">
                    {endpoint.method ?? "GET"}
                  </span>
                  <span className="rounded-full border border-base-blue/25 bg-base-blue/10 px-2.5 py-1 text-xs font-bold text-base-blue-light">
                    {endpoint.price} USDC
                  </span>
                </div>
                <h4 className="font-bold text-white">{endpoint.label}</h4>
                <code className="mt-2 block break-all text-xs text-base-blue/90">
                  {endpoint.path}
                </code>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
