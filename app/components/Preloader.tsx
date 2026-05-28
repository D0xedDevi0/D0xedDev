"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import Image from "next/image";
import { LOGO_URL } from "@/app/lib/constants";

const SESSION_KEY = "devio_preloaded";
const PRELOADER_FORCE_QUERY = "devio-loader-preview";
const BASE_BLUE = "#0000ff";
const PRELOADER_DURATION_MS = 2_350;
const PRELOADER_PREVIEW_DURATION_MS = Number.POSITIVE_INFINITY;

const BASE_SIGNAL_STEPS = [
  "syncing 8453",
  "expanding pixel grid",
  "arming d0x signal",
  "devio online",
] as const;

const PIXEL_COLORS = [
  BASE_BLUE,
  "#3c8aff",
  "#ffffff",
  "#66c800",
  "#ffd12f",
  "#0a0b0d",
] as const;

const SPIRAL_PIXELS = Array.from({ length: 56 }, (_, index) => {
  const turn = index * 0.58;
  const radius = 22 + index * 3.55;
  const size =
    index % 9 === 0 ? 18 : index % 5 === 0 ? 14 : index % 3 === 0 ? 10 : 7;
  const color = PIXEL_COLORS[index % PIXEL_COLORS.length];

  return {
    id: `pixel-${index}`,
    x: Math.cos(turn) * radius,
    y: Math.sin(turn) * radius,
    xEnd: Math.cos(turn) * radius * 1.18,
    yEnd: Math.sin(turn) * radius * 1.18,
    size,
    color,
    delay: `${index * 0.024}s`,
    duration: `${1.28 + (index % 8) * 0.055}s`,
    opacity: 0.42 + (index % 6) * 0.08,
  };
});

interface PreloaderProps {
  onComplete: () => void;
}

export default function Preloader({ onComplete }: PreloaderProps) {
  const [exiting, setExiting] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const handleComplete = useCallback(() => {
    setExiting((wasExiting) => {
      if (wasExiting) return wasExiting;
      try {
        sessionStorage.setItem(SESSION_KEY, "1");
      } catch {
        // Storage can be unavailable in privacy/webview contexts. Still reveal app.
      }
      window.setTimeout(() => onComplete(), 560);
      return true;
    });
  }, [onComplete]);

  const activeStep = BASE_SIGNAL_STEPS[stepIndex] ?? BASE_SIGNAL_STEPS[0];
  const pixels = useMemo(() => SPIRAL_PIXELS, []);
  const isPreview = useMemo(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).has(
      PRELOADER_FORCE_QUERY,
    );
  }, []);

  useEffect(() => {
    const stepTimer = window.setInterval(() => {
      setStepIndex((current) =>
        Math.min(current + 1, BASE_SIGNAL_STEPS.length - 1),
      );
    }, 430);
    const completeTimer = isPreview
      ? undefined
      : window.setTimeout(handleComplete, PRELOADER_DURATION_MS);

    return () => {
      if (completeTimer !== undefined) window.clearTimeout(completeTimer);
      window.clearInterval(stepTimer);
    };
  }, [handleComplete, isPreview]);

  return (
    <div
      className="devio-preloader"
      data-exiting={exiting ? "true" : "false"}
      data-preview={isPreview ? "true" : "false"}
      data-preview-duration-ms={String(PRELOADER_PREVIEW_DURATION_MS)}
      role="status"
      aria-live="polite"
      aria-label="Loading D0xedDev"
    >
      <div className="devio-preloader__field" aria-hidden="true">
        <div className="devio-preloader__grid" />
        <div className="devio-preloader__scan" />
        <div className="devio-preloader__square-burst devio-preloader__square-burst--one" />
        <div className="devio-preloader__square-burst devio-preloader__square-burst--two" />
      </div>

      <div className="devio-preloader__stage" aria-hidden="true">
        <div className="devio-preloader__spiral">
          {pixels.map((pixel) => (
            <span
              key={pixel.id}
              className="devio-preloader__pixel"
              style={
                {
                  "--pixel-x": `${pixel.x}px`,
                  "--pixel-y": `${pixel.y}px`,
                  "--pixel-x-end": `${pixel.xEnd}px`,
                  "--pixel-y-end": `${pixel.yEnd}px`,
                  "--pixel-size": `${pixel.size}px`,
                  "--pixel-color": pixel.color,
                  "--pixel-delay": pixel.delay,
                  "--pixel-duration": pixel.duration,
                  "--pixel-opacity": pixel.opacity,
                } as CSSProperties
              }
            />
          ))}
        </div>

        <div className="devio-preloader__orbit devio-preloader__orbit--outer" />
        <div className="devio-preloader__orbit devio-preloader__orbit--inner" />

        <div className="devio-preloader__logo-core">
          <Image
            src={LOGO_URL}
            alt="D0xedDev logo"
            width={112}
            height={112}
            priority
            unoptimized
          />
        </div>
      </div>

      <div className="devio-preloader__copy">
        <p className="devio-preloader__eyebrow">D0X BOOT SEQUENCE</p>
        <h1>
          BASED PIXEL
          <span> EXPANSION</span>
        </h1>
        <p className="devio-preloader__status">{activeStep}</p>
        <div className="devio-preloader__progress" aria-hidden="true">
          <span />
        </div>
      </div>

      <button className="devio-preloader__skip" onClick={handleComplete}>
        SKIP BOOT →
      </button>
    </div>
  );
}

/** Returns true if preloader should be shown (first visit this session). */
export function shouldShowPreloader(): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  if (params.has(PRELOADER_FORCE_QUERY)) return true;
  try {
    return !sessionStorage.getItem(SESSION_KEY);
  } catch {
    return true;
  }
}
