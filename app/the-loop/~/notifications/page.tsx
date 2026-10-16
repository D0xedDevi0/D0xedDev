import { NotificationsClient } from "../../components/notifications-client";
import { SectionHead } from "../../components/ui";

export const dynamic = "force-dynamic";

export default function NotificationsPage() {
  return (
    <div className="lp-stack">
      <SectionHead title="NOTIFICATIONS" right={<span className="lp-mono-sm">REPLIES · LIKES · RECASTS · MENTIONS</span>} />
      <NotificationsClient />
    </div>
  );
}
