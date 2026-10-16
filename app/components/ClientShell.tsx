"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Preloader, { shouldShowPreloader } from "@/app/components/Preloader";
import Devi0Shell from "@/app/components/Devi0Shell";
import AskDevioChat from "@/app/components/AskDevioChat";

/**
 * ClientShell — handles first-visit preloader check + Devi0Shell wrapping.
 * Must be a Client Component so we can read sessionStorage on mount.
 */
export default function ClientShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isLoop = pathname === "/the-loop" || pathname?.startsWith("/the-loop/");
  const skipOptionalPreloader = isLoop || (pathname?.startsWith("/admin") ?? false);
  const initialSkipOptionalPreloaderRef = useRef(skipOptionalPreloader);
  const [showPreloader, setShowPreloader] = useState(false);
  const [ready, setReady] = useState(initialSkipOptionalPreloaderRef.current);

  useEffect(() => {
    if (initialSkipOptionalPreloaderRef.current) {
      setShowPreloader(false);
      setReady(true);
      return;
    }

    try {
      if (shouldShowPreloader()) {
        setShowPreloader(true);
      } else {
        setReady(true);
      }
    } catch {
      setShowPreloader(false);
      setReady(true);
    }
  }, []);

  const handlePreloaderComplete = () => {
    setShowPreloader(false);
    setReady(true);
  };

  // In The Loop owns its visual shell; keep the hub boot screen/chat off social routes.
  if (isLoop) return <>{children}</>;

  return (
    <Devi0Shell>
      {showPreloader && <Preloader onComplete={handlePreloaderComplete} />}
      <div
        style={{
          opacity: ready ? 1 : 0,
          transition: "opacity 400ms ease-in",
        }}
      >
        {children}
      </div>
      <AskDevioChat />
    </Devi0Shell>
  );
}
