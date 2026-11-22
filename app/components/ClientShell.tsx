"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Preloader, { shouldShowPreloader } from "@/app/components/Preloader";
import Devi0Shell from "@/app/components/Devi0Shell";
import AskDevioChat from "@/app/components/AskDevioChat";

/** Keep routes usable on first paint. The cinematic boot is an opt-in preview. */
export default function ClientShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoop = pathname === "/the-loop" || pathname?.startsWith("/the-loop/");
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    setShowPreview(pathname === "/" && shouldShowPreloader());
  }, [pathname]);

  // In The Loop owns its visual shell; keep the hub boot screen/chat off social routes.
  if (isLoop) return <>{children}</>;

  return (
    <Devi0Shell>
      {pathname === "/" && showPreview && <Preloader onComplete={() => setShowPreview(false)} />}
      {children}
      {pathname !== "/studio" && <AskDevioChat />}
    </Devi0Shell>
  );
}
