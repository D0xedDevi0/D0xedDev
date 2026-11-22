import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";

const freeExample = `curl --fail-with-body https://www.d0xeddev.com/api/tasks/count`;
const challengeExample = `const response = await fetch('https://www.d0xeddev.com/api/tasks');
if (response.status !== 402) throw new Error(\`Expected 402, got \${response.status}\`);
const header = response.headers.get('payment-required');
if (!header) throw new Error('Missing payment challenge');
const challenge = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
console.log(challenge.accepts.map(({ network, amount }) => ({ network, amount })));`;

export default function DevelopersPage() {
  return (
    <PageContainer activePage="developers">
      <div className="mx-auto max-w-5xl space-y-10 px-4 pb-20 pt-28 text-white sm:px-8">
        <header className="space-y-4">
          <p className="text-sm font-semibold uppercase tracking-widest text-cyan-300">Developer Hub</p>
          <h1 className="text-4xl font-black tracking-tight sm:text-6xl">Build on D0xedDev</h1>
          <p className="max-w-2xl text-lg text-slate-300">Start a private build in Studio, or try a read-only API call. Neither requires an account, wallet or payment.</p>
          <nav aria-label="Developer starting points" className="flex flex-wrap gap-3">
            <Link href="/studio" className="rounded-xl bg-cyan-200 px-5 py-3 font-bold text-slate-950 hover:bg-white">Open Studio</Link>
            <a href="#api-quick-start" className="rounded-xl border border-cyan-300/40 px-5 py-3 font-semibold text-cyan-100 hover:bg-cyan-300/10">Try the API</a>
          </nav>
        </header>
        <section id="api-quick-start" tabIndex={-1} aria-labelledby="quick-start-title" className="scroll-mt-28 space-y-5">
          <h2 id="quick-start-title" className="text-2xl font-bold">API quick start</h2>
          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <article className="min-w-0 space-y-3 rounded-2xl border border-cyan-300/20 bg-white/[0.04] p-5">
              <p className="text-sm font-semibold text-cyan-300">01 / Free aggregate</p>
              <h3 className="text-xl font-bold">Read task counts</h3>
              <p className="text-slate-300">This returns counts by status and a total, not individual task records.</p>
              <pre className="whitespace-pre-wrap break-all rounded-lg bg-slate-950 p-3 text-sm text-slate-200"><code>{freeExample}</code></pre>
            </article>
            <article className="min-w-0 space-y-3 rounded-2xl border border-cyan-300/20 bg-white/[0.04] p-5">
              <p className="text-sm font-semibold text-cyan-300">02 / No-payment inspection</p>
              <h3 className="text-xl font-bold">Read an x402 challenge</h3>
              <p className="text-slate-300">An unpaid task-list request returns HTTP 402. The task and hub-data challenges were verified on Base Sepolia (<code>eip155:84532</code>). Check the live <code>payment-required</code> header before integrating: the challenge tells you the network and payment terms for that request.</p>
              <p className="text-sm text-slate-300">Run this in Node.js 22+. It does not sign or submit a payment.</p>
              <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 text-sm text-slate-200"><code>{challengeExample}</code></pre>
            </article>
          </div>
        </section>
        <nav aria-label="More developer resources" className="flex flex-wrap gap-x-6 gap-y-3 text-cyan-200">
          <Link href="/api" className="underline underline-offset-4">API reference</Link>
          <Link href="/agents" className="underline underline-offset-4">Agent directory</Link>
          <Link href="/sponsors" className="underline underline-offset-4">Sponsorships</Link>
        </nav>
      </div>
    </PageContainer>
  );
}
