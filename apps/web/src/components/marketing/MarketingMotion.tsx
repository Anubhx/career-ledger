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

export function AmbientForestGlow() {
  return (
    <>
      {/* Lightweight static radial glow on mobile for fast LCP */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 sm:hidden"
        style={{
          background:
            "radial-gradient(circle at 30% 10%, rgba(98,129,65,0.36), transparent 55%), radial-gradient(circle at 80% 25%, rgba(139,174,102,0.22), transparent 50%)",
        }}
      />
      <LazyMotion features={loadFeatures}>
        <MotionConfig reducedMotion="user">
          <div
            aria-hidden="true"
            className="pointer-events-none hidden sm:block absolute inset-0 overflow-hidden"
          >
            <m.div
              animate={{
                scale: [1, 1.08, 1],
                opacity: [0.3, 0.45, 0.3],
              }}
              transition={{
                duration: 9,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="absolute -top-40 left-1/5 h-[480px] w-[480px] rounded-full blur-[120px]"
              style={{ backgroundColor: "#628141" }}
            />
            <m.div
              animate={{
                scale: [1, 1.12, 1],
                opacity: [0.18, 0.3, 0.18],
              }}
              transition={{
                duration: 11,
                repeat: Infinity,
                ease: "easeInOut",
                delay: 1.5,
              }}
              className="absolute top-10 right-1/6 h-[360px] w-[360px] rounded-full blur-[110px]"
              style={{ backgroundColor: "#8BAE66" }}
            />
          </div>
        </MotionConfig>
      </LazyMotion>
    </>
  );
}

export function HeroTextMotion({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <LazyMotion features={loadFeatures}>
      <MotionConfig reducedMotion="user">
        <m.div
          className={className}
          initial={{ y: 12 }}
          animate={{ y: 0 }}
          transition={{
            duration: 0.5,
            delay,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {children}
        </m.div>
      </MotionConfig>
    </LazyMotion>
  );
}

export function HeroParallaxFrame({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });

  const y = useTransform(scrollYProgress, [0, 1], [0, 44]);
  const rotateX = useTransform(scrollYProgress, [0, 1], [5, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [1, 0.98]);

  return (
    <LazyMotion features={loadFeatures}>
      <MotionConfig reducedMotion="user">
        <div ref={ref} style={{ perspective: "1400px" }}>
          <m.div style={{ y, rotateX, scale }}>{children}</m.div>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}

export function RevealBlock({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <LazyMotion features={loadFeatures}>
      <MotionConfig reducedMotion="user">
        <m.div
          className={className}
          initial={{ opacity: 0, y: 24, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.18 }}
          transition={{
            duration: 0.5,
            delay,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {children}
        </m.div>
      </MotionConfig>
    </LazyMotion>
  );
}
