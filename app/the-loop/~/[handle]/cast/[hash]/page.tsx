import Link from "next/link";
import { notFound } from "next/navigation";
import { Thread } from "../../../../components/thread";
import { api, relativeTime } from "../../../../lib/loop";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const data = await api.cast(hash);
  return {
    title: data?.cast ? `${data.cast.author_name} on The Loop` : "The Loop",
    description: data?.cast?.text?.slice(0, 200),
  };
}

export default async function CastThreadPage({
  params,
}: {
  params: Promise<{ handle: string; hash: string }>;
}) {
  const { handle, hash } = await params;
  const data = await api.cast(hash);
  if (!data?.cast) notFound();

  return (
    <div className="lp-stack">
      <div className="lp-section-head">
        <Link className="lp-mono lp-link" href={`/the-loop/~/${handle}`}>
          ← @{handle}
        </Link>
        <span className="lp-mono-sm">{relativeTime(data.cast.created_at)}</span>
      </div>
      <Thread cast={data.cast} ancestors={data.ancestors || []} replies={data.replies || []} />
    </div>
  );
}
