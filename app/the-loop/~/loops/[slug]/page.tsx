import Link from "next/link";
import { notFound } from "next/navigation";
import { Feed } from "../../../components/feed";
import { api, compact } from "../../../lib/loop";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await api.loop(slug);
  return {
    title: `/${slug} · The Loop`,
    description: data?.loop?.description || `Casts in /${slug} on The Loop.`,
  };
}

export default async function LoopChannelPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await api.loop(slug);
  if (!data?.loop) notFound();
  const { loop, casts } = data;

  return (
    <div className="lp-stack">
      <div className="lp-section-head">
        <Link className="lp-mono lp-link" href="/the-loop/~/loops">
          ← all loops
        </Link>
        <span className="lp-mono-sm">{compact(loop.casts)} CASTS · {compact(loop.casts_24h)} / 24H</span>
      </div>

      <section className="lp-card" style={{ padding: 18 }}>
        <div className="lp-display lp-h1" style={{ fontSize: "clamp(34px,6vw,64px)", color: loop.accent || "var(--navy)" }}>
          /{loop.slug}
        </div>
        <p className="lp-body" style={{ marginTop: 14, maxWidth: 620 }}>
          {loop.description}
        </p>
      </section>

      <Feed initialTab="recent" loop={slug} initialCasts={casts || []} hideComposer />
    </div>
  );
}
