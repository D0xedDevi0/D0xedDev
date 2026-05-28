"use client";

import { useEffect, useRef } from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const MAX_TRANSLATE = 14;

type MagneticTarget = HTMLElement & {
  dataset: HTMLElement["dataset"] & {
    premiumIntensity?: "strong" | "soft";
  };
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function magneticStrength(target: MagneticTarget) {
  return target.dataset.premiumIntensity === "strong" ? 0.24 : 0.14;
}

export default function PremiumInteractionLayer() {
  const layerRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const trailRef = useRef<HTMLDivElement>(null);
  const activeTargetRef = useRef<MagneticTarget | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const shouldDisable = () => reducedMotion.matches || !finePointer.matches;

    if (shouldDisable()) {
      if (layerRef.current) layerRef.current.dataset.enabled = "false";
      return;
    }

    const layer = layerRef.current;
    const cursor = cursorRef.current;
    const trail = trailRef.current;
    if (!layer || !cursor || !trail) return;

    layer.dataset.enabled = "true";
    let frame = 0;
    let cursorX = window.innerWidth / 2;
    let cursorY = window.innerHeight / 2;
    let trailX = cursorX;
    let trailY = cursorY;

    const targets = Array.from(
      document.querySelectorAll("[data-magnetic-target]"),
    ) as MagneticTarget[];

    const resetTarget = (target: MagneticTarget | null) => {
      if (!target) return;
      target.style.removeProperty("--magnetic-x");
      target.style.removeProperty("--magnetic-y");
      target.dataset.magneticActive = "false";
    };

    const schedulePaint = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        trailX += (cursorX - trailX) * 0.2;
        trailY += (cursorY - trailY) * 0.2;
        cursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0) translate(-50%, -50%)`;
        trail.style.transform = `translate3d(${trailX}px, ${trailY}px, 0) translate(-50%, -50%)`;
        layer.dataset.active = "true";
      });
    };

    const updateMagneticTarget = (event: PointerEvent) => {
      const target = (event.target as Element | null)?.closest(
        "[data-magnetic-target]",
      ) as MagneticTarget | null;

      if (activeTargetRef.current && activeTargetRef.current !== target) {
        resetTarget(activeTargetRef.current);
      }
      activeTargetRef.current = target;
      if (!target) return;

      const rect = target.getBoundingClientRect();
      const offsetX = event.clientX - (rect.left + rect.width / 2);
      const offsetY = event.clientY - (rect.top + rect.height / 2);
      const strength = magneticStrength(target);
      target.style.setProperty(
        "--magnetic-x",
        `${clamp(offsetX * strength, -MAX_TRANSLATE, MAX_TRANSLATE)}px`,
      );
      target.style.setProperty(
        "--magnetic-y",
        `${clamp(offsetY * strength, -MAX_TRANSLATE, MAX_TRANSLATE)}px`,
      );
      target.dataset.magneticActive = "true";
    };

    const onPointerMove = (event: PointerEvent) => {
      if (shouldDisable()) {
        layer.dataset.enabled = "false";
        deactivate();
        return;
      }
      cursorX = event.clientX;
      cursorY = event.clientY;
      updateMagneticTarget(event);
      schedulePaint();
    };

    const deactivate = () => {
      window.cancelAnimationFrame(frame);
      layer.dataset.active = "false";
      resetTarget(activeTargetRef.current);
      activeTargetRef.current = null;
    };

    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget === null) deactivate();
    };
    const onVisibilityChange = () => {
      if (document.hidden) deactivate();
    };
    const onCapabilityChange = () => {
      if (shouldDisable()) deactivate();
      layer.dataset.enabled = shouldDisable() ? "false" : "true";
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerout", onPointerOut);
    window.addEventListener("blur", deactivate);
    document.addEventListener("visibilitychange", onVisibilityChange);
    reducedMotion.addEventListener("change", onCapabilityChange);
    finePointer.addEventListener("change", onCapabilityChange);

    return () => {
      window.cancelAnimationFrame(frame);
      targets.forEach(resetTarget);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("blur", deactivate);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotion.removeEventListener("change", onCapabilityChange);
      finePointer.removeEventListener("change", onCapabilityChange);
    };
  }, []);

  return (
    <div
      ref={layerRef}
      className="premium-interaction-layer"
      data-premium-interaction-layer
      data-enabled="pending"
      data-active="false"
      aria-hidden="true"
    >
      <div
        ref={trailRef}
        className="premium-interaction-layer__trail"
        data-cursor-trail
      />
      <div
        ref={cursorRef}
        className="premium-interaction-layer__cursor"
        data-cursor-ring
      />
    </div>
  );
}
