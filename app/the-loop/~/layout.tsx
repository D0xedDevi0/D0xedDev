import { LoopWalletProvider } from "../components/wallet-provider";
import { AuthProvider } from "../components/auth";
import { Rail } from "../components/rail";
import { RightRail } from "../components/right-rail";
import { api } from "../lib/loop";

export const dynamic = "force-dynamic";

export default async function LoopAppLayout({ children }: { children: React.ReactNode }) {
  const stats = await api.stats();
  return (
    <LoopWalletProvider><AuthProvider>
      <div className="lp-shell">
        <Rail stats={stats} />
        <main className="lp-main">{children}</main>
        <RightRail />
      </div>
    </AuthProvider></LoopWalletProvider>
  );
}
