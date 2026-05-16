"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { LOGO_URL } from "@/app/lib/constants";

const LOADING_VIDEO =
  "https://ik.imagekit.io/cgu27mrqq/D0xed_Dev_loading_screen.mp4";
const SESSION_KEY = "devio_preloaded";

interface PreloaderProps {
  onComplete: () => void;
}

export default function Preloader({ onComplete }: PreloaderProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [exiting, setExiting] = useState(false);

  const handleComplete = useCallback(() => {
    if (exiting) return;
    setExiting(true);
    sessionStorage.setItem(SESSION_KEY, "1");
    // Fade out then notify parent
    setTimeout(() => onComplete(), 700);
  }, [exiting, onComplete]);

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
  }, [handleComplete]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "#000510",
        opacity: exiting ? 0 : 1,
        pointerEvents: exiting ? "none" : "auto",
        transition: "opacity 700ms cubic-bezier(0.77,0,0.18,1)",
        overflow: "hidden",
      }}
    >
      {/* Video Container with Sleek Border */}
      {!videoFailed && (
        <div
          style={{
            position: "relative",
            width: "90%",
            maxWidth: "400px",
            aspectRatio: "9/16",
            border: "2px solid rgba(0, 82, 255, 0.6)",
            boxShadow:
              "0 0 50px rgba(0, 82, 255, 0.4), inset 0 0 30px rgba(0, 82, 255, 0.3)",
            borderRadius: "20px",
            overflow: "hidden",
            backgroundColor: "#00020a",
            zIndex: 10,
          }}
        >
          <video
            ref={videoRef}
            src={LOADING_VIDEO}
            autoPlay
            muted
            playsInline
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
            onError={() => setVideoFailed(true)}
          />
        </div>
      )}

      {/* Static logo fallback (shown while video loads or if it fails) */}
      {videoFailed && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 24,
            position: "relative",
            zIndex: 10,
          }}
        >
          <Image
            src={LOGO_URL}
            alt="DEVIO"
            width={96}
            height={96}
            unoptimized
            style={{ borderRadius: 16, animation: "pulse 2s infinite" }}
          />
          <p
            style={{
              color: "rgba(255,255,255,0.5)",
              fontSize: 11,
              letterSpacing: "0.3em",
              textTransform: "uppercase",
              fontFamily: "monospace",
            }}
          >
            Initializing…
          </p>
        </div>
      )}

      {/* Base Blue glow overlay */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background:
            "radial-gradient(ellipse at center, rgba(0,82,255,0.1) 0%, transparent 70%)",
        }}
      />

      {/* Skip button */}
      <button
        onClick={handleComplete}
        style={{
          position: "absolute",
          bottom: 32,
          right: 32,
          zIndex: 20,
          color: "rgba(255,255,255,0.35)",
          fontSize: 11,
          letterSpacing: "0.2em",
          fontFamily: "monospace",
          background: "none",
          border: "none",
          cursor: "pointer",
          transition: "color 200ms",
        }}
        onMouseEnter={(e) =>
          ((e.target as HTMLButtonElement).style.color =
            "rgba(255,255,255,0.8)")
        }
        onMouseLeave={(e) =>
          ((e.target as HTMLButtonElement).style.color =
            "rgba(255,255,255,0.35)")
        }
      >
        SKIP →
      </button>
    </div>
  );
}

/** Returns true if preloader should be shown (first visit this session). */
export function shouldShowPreloader(): boolean {
  if (typeof window === "undefined") return false;
  return !sessionStorage.getItem(SESSION_KEY);
}
