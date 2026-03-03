"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { LOGO_URL } from "@/app/lib/constants";

const LOADING_VIDEO =
  "https://ik.imagekit.io/cgu27mrqq/Devio_loadscreen.mp4?updatedAt=1770830532620";
const SESSION_KEY = "devio_preloaded";

interface PreloaderProps {
  onComplete: () => void;
}

export default function Preloader({ onComplete }: PreloaderProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [exiting, setExiting] = useState(false);

  const handleComplete = () => {
    if (exiting) return;
    setExiting(true);
    sessionStorage.setItem(SESSION_KEY, "1");
    // Apple-style shutter: brief pause then notify parent
    setTimeout(() => onComplete(), 600);
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onEnded = () => handleComplete();
    video.addEventListener("ended", onEnded);

    // Fallback: if video hasn't ended in 12 s, skip
    const timeout = setTimeout(() => handleComplete(), 12_000);

    return () => {
      video.removeEventListener("ended", onEnded);
      clearTimeout(timeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center bg-[#000510] transition-opacity duration-600 ease-in-out ${
        exiting ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      style={{ transitionDuration: "600ms" }}
    >
      {/* Shutter panels — slide closed then open on exit */}
      <div
        className="absolute inset-0 pointer-events-none overflow-hidden"
        aria-hidden
      >
        {/* Left shutter */}
        <div
          className="absolute top-0 left-0 h-full w-1/2 bg-[#000510]"
          style={{
            transform: exiting ? "translateX(-100%)" : "translateX(0)",
            transition: "transform 600ms cubic-bezier(0.77,0,0.18,1)",
          }}
        />
        {/* Right shutter */}
        <div
          className="absolute top-0 right-0 h-full w-1/2 bg-[#000510]"
          style={{
            transform: exiting ? "translateX(100%)" : "translateX(0)",
            transition: "transform 600ms cubic-bezier(0.77,0,0.18,1)",
          }}
        />
      </div>

      {/* Video or fallback */}
      {!videoFailed ? (
        <video
          ref={videoRef}
          src={LOADING_VIDEO}
          autoPlay
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
          style={{ filter: "blur(0px)" }}
          onError={() => setVideoFailed(true)}
        />
      ) : (
        /* Static logo fallback */
        <div className="flex flex-col items-center gap-6 relative z-10">
          <Image
            src={LOGO_URL}
            alt="DEVIO"
            width={120}
            height={120}
            unoptimized
            className="rounded-2xl animate-pulse"
          />
          <p className="text-white/50 text-sm tracking-[0.3em] uppercase font-mono">
            Initializing…
          </p>
        </div>
      )}

      {/* Skip button */}
      <button
        onClick={handleComplete}
        className="absolute bottom-8 right-8 z-20 text-white/30 text-xs tracking-widest hover:text-white/70 transition font-mono"
      >
        SKIP →
      </button>

      {/* Base Blue glow overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(0,82,255,0.08) 0%, transparent 70%)",
        }}
      />
    </div>
  );
}

/** Returns true if preloader should be shown (first visit this session). */
export function shouldShowPreloader(): boolean {
  if (typeof window === "undefined") return false;
  return !sessionStorage.getItem(SESSION_KEY);
}
