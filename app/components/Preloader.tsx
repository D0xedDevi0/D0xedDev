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
const PRELOADER_DURATION_MS = 4_200;
const PRELOADER_PREVIEW_DURATION_MS = Number.POSITIVE_INFINITY;

const BASE_SIGNAL_STEPS = [
  "void link established",
  "coder core warming",
  "base handshake clean",
  "d0xed dev online",
] as const;

const PIXEL_COLORS = [
  BASE_BLUE,
  "#0a3cff",
  "#3c8aff",
  "#9fc6ff",
  "#ffffff",
  "#06112f",
] as const;

const SPIRAL_PIXELS = Array.from({ length: 72 }, (_, index) => {
  const turn = index * 0.47;
  const radius = 16 + index * 2.85;
  const size =
    index % 11 === 0 ? 14 : index % 7 === 0 ? 11 : index % 4 === 0 ? 8 : 6;
  const color = PIXEL_COLORS[index % PIXEL_COLORS.length];

  return {
    id: `pixel-${index}`,
    x: Math.cos(turn) * radius,
    y: Math.sin(turn) * radius,
    xEnd: Math.cos(turn) * radius * 1.12,
    yEnd: Math.sin(turn) * radius * 1.12,
    size,
    color,
    delay: `${0.48 + index * 0.018}s`,
    duration: `${2.45 + (index % 9) * 0.08}s`,
    opacity: 0.28 + (index % 7) * 0.07,
  };
});

const CIRCUIT_TRACES = Array.from({ length: 18 }, (_, index) => {
  const turn = index * 0.68;
  const radius = 44 + index * 10;
  return {
    id: `trace-${index}`,
    width: 34 + (index % 5) * 18,
    x: Math.cos(turn) * radius,
    y: Math.sin(turn) * radius,
    rotate: turn * 57.2958 + (index % 2 === 0 ? 0 : 90),
    delay: `${0.72 + index * 0.075}s`,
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
      window.setTimeout(() => onComplete(), 720);
      return true;
    });
  }, [onComplete]);

  const activeStep = BASE_SIGNAL_STEPS[stepIndex] ?? BASE_SIGNAL_STEPS[0];
  const pixels = useMemo(() => SPIRAL_PIXELS, []);
  const traces = useMemo(() => CIRCUIT_TRACES, []);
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
    }, 840);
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
      <div className="devio-preloader__void" aria-hidden="true" />
      <div className="devio-preloader__field" aria-hidden="true">
        <div className="devio-preloader__grid" />
        <div className="devio-preloader__scan" />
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

        <div className="devio-preloader__circuit">
          {traces.map((trace) => (
            <span
              key={trace.id}
              style={
                {
                  "--trace-width": `${trace.width}px`,
                  "--trace-x": `${trace.x}px`,
                  "--trace-y": `${trace.y}px`,
                  "--trace-rotate": `${trace.rotate}deg`,
                  "--trace-delay": trace.delay,
                } as CSSProperties
              }
            />
          ))}
        </div>

        <div className="devio-preloader__logo-halo" />
        <div className="devio-preloader__logo-core">
          <Image
            src={LOGO_URL}
            alt="D0xedDev logo"
            width={176}
            height={176}
            priority
            unoptimized
          />
        </div>
      </div>

      <div className="devio-preloader__copy">
        <p className="devio-preloader__eyebrow">BLACK VOID TERMINAL</p>
        <h1 className="devio-preloader__pixel-word" aria-label="D0xed Dev">
          D0xed Dev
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
