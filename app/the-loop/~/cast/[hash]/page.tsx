import { redirect } from "next/navigation";
import { api } from "../../../lib/loop";

export const dynamic = "force-dynamic";

/** Permalinks that only carry a cast hash resolve to the author's canonical thread URL. */
export default async function CastRedirect({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const data = await api.cast(hash);
  if (!data?.cast) redirect("/the-loop/~");
  redirect(`/the-loop/~/${data.cast.author_handle}/cast/${hash}`);
}
