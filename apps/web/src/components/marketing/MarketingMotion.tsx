"use client";

import {
  LazyMotion,
  MotionConfig,
  m,
  useScroll,
  useTransform,
} from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";

const loadFeatures = () =>
  import("framer-motion").then((mod) => mod.domAnimation);

export function SmoothScroll() {
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let destroyLenis: (() => void) | undefined;

    const timer = window.setTimeout(() => {
      import("lenis").then(({ default: Lenis }) => {
        if (cancelled) return;
        const lenis = new Lenis({
          duration: 1.05,
          smoothWheel: true,
        });
        function raf(time: number) {
          lenis.raf(time);
          rafId = requestAnimationFrame(raf);
        }
        rafId = requestAnimationFrame(raf);
        destroyLenis = () => lenis.destroy();
      });
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(rafId);
      destroyLenis?.();
    };
  }, []);

  return null;
}

export function HeroParallaxFrame({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });

  const y = useTransform(scrollYProgress, [0, 1], [0, 36]);
  const rotateX = useTransform(scrollYProgress, [0, 1], [6, 0]);

  return (
    <LazyMotion features={loadFeatures}>
      <MotionConfig reducedMotion="user">
        <div ref={ref} style={{ perspective: "1200px" }}>
          <m.div style={{ y, rotateX }}>{children}</m.div>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}

export function RevealBlock({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <LazyMotion features={loadFeatures}>
      <MotionConfig reducedMotion="user">
        <m.div
          className={className}
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </m.div>
      </MotionConfig>
    </LazyMotion>
  );
}
