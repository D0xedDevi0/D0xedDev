"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { LOGO_URL } from "@/app/lib/constants";

const NOISE_TEXTURE_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.75' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)' opacity='0.04'/%3E%3C/svg%3E\")";

interface Devi0ShellProps {
  children: React.ReactNode;
}

/**
 * Devi0Shell — global Institutional Cyberpunk wrapper.
 *
 * Responsibilities:
 *  - Void-black body background (#050505)
 *  - Subtle noise texture overlay
 *  - DEVIO_LOGO.png 5% opacity fixed watermark bottom-right
 *  - Lightweight CSS heartbeat particle canvas (Phase 4)
 */
export default function Devi0Shell({ children }: Devi0ShellProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // ── Heartbeat particle network ───────────────────────────────────────────
  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    // Particles
    const COUNT = 55;
    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      alpha: number;
      pulse: number;
    }

    const particles: Particle[] = Array.from({ length: COUNT }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      r: Math.random() * 1.5 + 0.5,
      alpha: Math.random() * 0.4 + 0.1,
      pulse: Math.random() * Math.PI * 2,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.pulse += 0.018;

        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;

        const a = p.alpha * (0.7 + 0.3 * Math.sin(p.pulse));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(0,82,255,${a})`;
        ctx.fill();
      }

      // Draw edges between nearby particles
      for (let i = 0; i < COUNT; i++) {
        for (let j = i + 1; j < COUNT; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 140) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(0,82,255,${0.08 * (1 - dist / 140)})`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        }
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div
      style={{
        background: "#050505",
        minHeight: "100vh",
        position: "relative",
        isolation: "isolate",
      }}
    >
      {/* Noise texture */}
      <div
        aria-hidden
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 0,
          pointerEvents: "none",
          backgroundImage: NOISE_TEXTURE_DATA_URI,
          backgroundRepeat: "repeat",
          opacity: 0.6,
        }}
      />

      {/* Particle canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 0,
          pointerEvents: "none",
          opacity: 0.5,
        }}
      />

      {/* Page content */}
      <div style={{ position: "relative", zIndex: 1 }}>{children}</div>

      {/* DEVIO_LOGO watermark — 5% opacity fixed bottom-right */}
      <div
        aria-hidden
        style={{
          position: "fixed",
          bottom: 24,
          right: 24,
          zIndex: 10,
          pointerEvents: "none",
          opacity: 0.05,
          userSelect: "none",
        }}
      >
        <Image
          src={LOGO_URL}
          alt=""
          width={64}
          height={64}
          unoptimized
          loading="lazy"
          className="rounded-xl"
        />
      </div>
    </div>
  );
}
