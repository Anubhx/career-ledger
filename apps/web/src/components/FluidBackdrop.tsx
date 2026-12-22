"use client";

import { useEffect, useRef } from "react";

import { fluidSimulation } from "@/lib/fluidInk";

const AWAKE_MS = 4000;

/**
 * The landing page's ink, very pale, behind the glass. It moves while the pointer does
 * and then holds still, so nothing keeps animating while someone is reading.
 */
export function FluidBackdrop() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    const canvas = document.createElement("canvas");
    canvas.className = "ink-canvas";
    parent.append(canvas);

    const motion = { paused: false };
    let destroy: (() => void) | undefined;
    try {
      destroy = fluidSimulation(canvas, motion);
    } catch {
      canvas.remove(); // no WebGL: the pale wash behind the panels remains
      return;
    }

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer = window.setTimeout(() => (motion.paused = true), still.matches ? 900 : AWAKE_MS);
    const wake = () => {
      if (still.matches) return;
      motion.paused = false;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => (motion.paused = true), AWAKE_MS);
    };
    window.addEventListener("pointermove", wake, { passive: true });
    window.addEventListener("pointerdown", wake, { passive: true });

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      destroy?.();
      // browsers allow only a few graphics contexts, so hand this one back
      canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };
  }, []);

  return <div ref={host} aria-hidden="true" className="ink" />;
}
