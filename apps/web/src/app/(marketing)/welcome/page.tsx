import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  HardDrive,
  ShieldCheck,
  UserCheck,
} from "lucide-react";

import {
  HeroParallaxFrame,
  HeroTextMotion,
  RevealBlock,
  SmoothScroll,
} from "@/components/marketing/MarketingMotion";
import { LiquidButton } from "@/components/ui/liquid-glass-button";

const TRUST_PILLARS = [
  {
    icon: ShieldCheck,
    title: "Evidence-grounded",
    description:
      "Every generated bullet and screening draft traces back to a user-verified career fact with source path and audit history.",
  },
  {
    icon: UserCheck,
    title: "Human approval on every submit",
    description:
      "Salary, work authorization, and final submissions never auto-fire. You review every field and trigger the explicit approval gate.",
  },
  {
    icon: HardDrive,
    title: "Local-first",
    description:
      "Your career ledger, SQLite database, browser profile, and deterministic validators run locally on your own machine.",
  },
];

const FEATURE_SECTIONS = [
  {
    id: "career-library",
    eyebrow: "01 · Career Library",
    title: "Every claim verified, versioned, and traced to source.",
    description:
      "Import structured career JSON, stage changes in a mapping preview, preserve conflicting source values instead of silently overwriting them, and audit every edit with one-click rollback.",
    bullets: [
      "Status workflow across imported, needs review, user verified, and stale",
      "Full source-path provenance and immutable change log per fact",
    ],
    image: "/media/01-career-library.png",
    alt: "Career Ledger Career Library workspace showing verified career facts, filters, and entry provenance detail",
    overlayLabel: "72 verified facts · 0 conflicts",
    href: "/",
    cta: "Inspect Career Library",
    reverse: false,
  },
  {
    id: "resume-studio",
    eyebrow: "02 · Resume Studio",
    title: "Tailored resumes that cannot invent a date or metric.",
    description:
      "Paste any job description as untrusted input. Controlled tailoring selects and tightens only verified facts, then a deterministic validator and PDF text-extraction diff check every line before export.",
    bullets: [
      "Deterministic claim validator blocks unverified claims before rendering",
      "ATS-safe one-column DOCX and selectable-text PDF with SHA-256 checksums",
    ],
    image: "/media/03-resume-studio.png",
    alt: "Career Ledger Resume Studio workspace showing job description input, structured resume plan, and claim validation",
    href: "/resumes",
    cta: "Open Resume Studio",
    reverse: true,
  },
  {
    id: "job-matching",
    eyebrow: "03 · Job Matching",
    title: "Explainable eligibility gates and weighted fit scoring.",
    description:
      "Import job URLs manually with zero risky platform scraping. Deduplicate across canonical URLs and see plain-language matched evidence, missing requirements, and JD confidence before investing time.",
    bullets: [
      "Every job adapter defaults to manual_only until explicitly verified",
      "Transparent breakdown across eligibility gates and weighted fit criteria",
    ],
    image: "/media/04-job-inbox.png",
    alt: "Career Ledger Job Inbox workspace showing tracked jobs, manual_only adapters, and explainable match breakdown",
    href: "/jobs",
    cta: "Explore Job Inbox",
    reverse: false,
  },
  {
    id: "application-desk",
    eyebrow: "04 · Application Desk",
    title: "Drafted answers with evidence, gated by you.",
    description:
      "Review screening drafts linked to exact fact IDs, enter salary and work-authorization answers directly without inference, and unlock final readiness only after every answer is individually approved.",
    bullets: [
      "Sensitive salary, legal, and demographic fields are never guessed",
      "Deliberate Approval Gate checkpoint before marking a packet ready",
    ],
    image: "/media/05-application-desk.png",
    alt: "Career Ledger Application Desk workspace showing evidence-backed drafts and the human approval gate",
    href: "/apps",
    cta: "Review Application Desk",
    reverse: true,
  },
];

export default function WelcomeMarketingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#000000] text-[#EBD5AB]">
      {/* 1. Sticky glass header */}
      <header className="sticky top-0 z-40 border-b border-[#628141]/40 bg-[#000000]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 py-3">
          <Link
            href="/welcome"
            className="flex items-center gap-2.5 text-[#EBD5AB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8BAE66]"
          >
            <FileCheck2
              aria-hidden="true"
              className="h-5 w-5 text-[#8BAE66] shrink-0"
            />
            <span
              className="text-[19px] font-medium tracking-tight"
              style={{ fontFamily: "var(--font-newsreader), serif" }}
            >
              Career Ledger
            </span>
          </Link>

          <nav
            aria-label="Marketing navigation"
            className="hidden md:flex items-center gap-6 text-[14px] font-medium text-[#EBD5AB]/75"
          >
            <a
              href="#trust"
              className="hover:text-[#EBD5AB] transition-colors"
            >
              Trust
            </a>
            <a
              href="#features"
              className="hover:text-[#EBD5AB] transition-colors"
            >
              Features
            </a>
            <a
              href="#resume-studio"
              className="hover:text-[#EBD5AB] transition-colors"
            >
              Resume Studio
            </a>
            <a
              href="#application-desk"
              className="hover:text-[#EBD5AB] transition-colors"
            >
              Approval Gate
            </a>
          </nav>

          <LiquidButton
            asChild
            size="lg"
            className="min-h-[44px] rounded-full border border-[#8BAE66]/65 bg-[#628141]/40 px-5 text-[14px] font-medium text-[#EBD5AB] hover:border-[#EBD5AB]/80 hover:bg-[#628141]/65"
          >
            <Link href="/">
              <span className="relative z-10 inline-flex items-center gap-2">
                <span>Open workspace</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </span>
            </Link>
          </LiquidButton>
        </div>
      </header>

      <main className="flex-1">
        {/* 2. Black hero with big macOS-framed looping GIF mockup */}
        <section
          aria-labelledby="hero-heading"
          className="relative overflow-hidden bg-[#000000] text-[#EBD5AB] border-b border-[#628141]/35"
        >
          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-14 pb-16 sm:pt-20 sm:pb-24">
            <div className="max-w-3xl">
              <p
                className="text-[13px] tracking-wide text-[#8BAE66] mb-4"
                style={{ fontFamily: "var(--font-geist-mono), monospace" }}
              >
                LOCAL-FIRST CAREER OPERATIONS
              </p>

              <h1
                id="hero-heading"
                className="text-[38px] sm:text-[58px] leading-[1.06] font-normal tracking-tight text-[#EBD5AB]"
                style={{ fontFamily: "var(--font-newsreader), serif" }}
              >
                Career operations built on{" "}
                <span className="italic text-[#8BAE66]">
                  verified evidence
                </span>
                , not guesswork.
              </h1>

              <HeroTextMotion delay={0.08}>
                <p
                  className="mt-5 text-[18px] sm:text-[22px] leading-[1.45] italic text-[#EBD5AB]/85 max-w-[54ch]"
                  style={{ fontFamily: "var(--font-newsreader), serif" }}
                >
                  Track every career fact with source provenance, validate
                  tailored resumes deterministically, and keep human approval on
                  every submit.
                </p>
              </HeroTextMotion>

              <HeroTextMotion delay={0.14}>
                <div className="mt-8 flex flex-wrap items-center gap-5">
                  <LiquidButton
                    asChild
                    size="xl"
                    className="min-h-[48px] rounded-full border border-[#8BAE66]/80 bg-gradient-to-r from-[#628141] to-[#8BAE66] px-7 text-[15px] font-medium text-[#1B211A] shadow-[0_0_28px_rgba(139,174,102,0.32)] hover:shadow-[0_0_36px_rgba(139,174,102,0.5)]"
                  >
                    <Link href="/">
                      <span className="relative z-10 inline-flex items-center gap-2 font-semibold">
                        <span>See it in action</span>
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </span>
                    </Link>
                  </LiquidButton>

                  <a
                    href="#features"
                    className="inline-flex items-center min-h-[44px] px-2 text-[15px] font-medium text-[#EBD5AB]/85 underline decoration-[#628141] underline-offset-4 transition-colors hover:text-[#EBD5AB] hover:decoration-[#8BAE66]"
                  >
                    Read the architecture
                  </a>
                </div>
              </HeroTextMotion>
            </div>

            {/* Big macOS-style window frame around the looping hero GIF */}
            <div className="mt-14">
              <HeroParallaxFrame>
                <div className="overflow-hidden rounded-2xl border border-[#628141]/65 bg-[#0A0D09] shadow-[0_28px_90px_rgba(0,0,0,0.75)] ring-1 ring-[#EBD5AB]/10">
                  {/* macOS window chrome */}
                  <div className="flex items-center border-b border-[#628141]/35 bg-[#0D100C] px-4 py-3">
                    <div className="flex items-center gap-2" aria-hidden="true">
                      <span className="h-3 w-3 rounded-full bg-[#EBD5AB]/85" />
                      <span className="h-3 w-3 rounded-full bg-[#8BAE66]" />
                      <span className="h-3 w-3 rounded-full bg-[#628141]" />
                    </div>
                  </div>

                  <div className="bg-[#FFFFFF]">
                    <Image
                      src="/media/career-ledger-demo.gif"
                      alt="Career Ledger interactive walkthrough across Career Library, Role Profiles, Resume Studio, Job Inbox, and Application Desk"
                      width={1440}
                      height={900}
                      unoptimized
                      priority
                      sizes="(max-width: 768px) 92vw, (max-width: 1200px) 94vw, 1152px"
                      className="w-full h-auto block"
                    />
                  </div>
                </div>
              </HeroParallaxFrame>
            </div>
          </div>
        </section>

        {/* 3. Three-pillar trust strip */}
        <section
          id="trust"
          aria-labelledby="trust-heading"
          className="border-b border-[#628141]/30 bg-[#050605]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
            <h2 id="trust-heading" className="sr-only">
              Core trust guarantees
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {TRUST_PILLARS.map((pillar, idx) => {
                const Icon = pillar.icon;
                return (
                  <RevealBlock key={pillar.title} delay={idx * 0.06}>
                    <div className="h-full rounded-xl border border-[#628141]/45 bg-[#1F261E] p-6 space-y-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#8BAE66] hover:shadow-[0_0_24px_rgba(139,174,102,0.16)]">
                      <div className="flex items-center gap-2.5">
                        <Icon
                          aria-hidden="true"
                          className="h-5 w-5 text-[#8BAE66] shrink-0"
                        />
                        <h3
                          className="text-[20px] font-medium text-[#EBD5AB]"
                          style={{
                            fontFamily: "var(--font-newsreader), serif",
                          }}
                        >
                          {pillar.title}
                        </h3>
                      </div>
                      <p className="text-[15px] leading-[1.55] text-[#EBD5AB]/80">
                        {pillar.description}
                      </p>
                    </div>
                  </RevealBlock>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Four alternating feature sections */}
        <section
          id="features"
          aria-labelledby="features-heading"
          className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24 space-y-20 sm:space-y-28"
        >
          <RevealBlock className="max-w-2xl">
            <h2
              id="features-heading"
              className="text-[32px] sm:text-[40px] leading-[1.15] font-normal text-[#EBD5AB]"
              style={{ fontFamily: "var(--font-newsreader), serif" }}
            >
              Four focused workspaces,{" "}
              <span className="italic text-[#8BAE66]">one evidence ledger</span>
              .
            </h2>
            <p className="mt-3 text-[16px] leading-[1.6] text-[#EBD5AB]/80">
              Every screen is built to keep provenance, confidence, and human
              judgment visible instead of burying them in chat history.
            </p>
          </RevealBlock>

          {FEATURE_SECTIONS.map((feature) => (
            <RevealBlock key={feature.id}>
              <article
                id={feature.id}
                className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-12"
              >
                <div
                  className={
                    feature.reverse
                      ? "lg:col-span-5 lg:order-2 space-y-4"
                      : "lg:col-span-5 space-y-4"
                  }
                >
                  <p
                    className="text-[13px] font-medium text-[#8BAE66]"
                    style={{ fontFamily: "var(--font-geist-mono), monospace" }}
                  >
                    {feature.eyebrow}
                  </p>
                  <h3
                    className="text-[26px] sm:text-[30px] leading-[1.2] font-normal text-[#EBD5AB]"
                    style={{ fontFamily: "var(--font-newsreader), serif" }}
                  >
                    {feature.title}
                  </h3>
                  <p className="text-[15px] leading-[1.6] text-[#EBD5AB]/80">
                    {feature.description}
                  </p>
                  <ul className="space-y-2 pt-1">
                    {feature.bullets.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex items-start gap-2 text-[14px] leading-[1.5] text-[#EBD5AB]/95"
                      >
                        <CheckCircle2
                          aria-hidden="true"
                          className="h-4 w-4 text-[#8BAE66] shrink-0 mt-0.5"
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2">
                    <Link
                      href={feature.href}
                      className="inline-flex items-center gap-2 min-h-[44px] rounded-full border border-[#628141]/75 bg-[#222920] px-5 py-2 text-[14px] font-medium text-[#EBD5AB] transition-all hover:-translate-y-0.5 hover:border-[#8BAE66] hover:bg-[#628141]/35 hover:shadow-[0_0_20px_rgba(139,174,102,0.22)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8BAE66]"
                    >
                      <span>{feature.cta}</span>
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Link>
                  </div>
                </div>

                <div
                  className={
                    feature.reverse
                      ? "lg:col-span-7 lg:order-1"
                      : "lg:col-span-7"
                  }
                >
                  <div className="group relative overflow-hidden rounded-xl border border-[#628141]/55 bg-[#151A14] shadow-[0_8px_32px_rgba(0,0,0,0.45)] transition-all duration-200 hover:-translate-y-1 hover:border-[#8BAE66] hover:shadow-[0_0_0_1px_rgba(139,174,102,0.45),0_16px_42px_rgba(98,129,65,0.28)]">
                    <Image
                      src={feature.image}
                      alt={feature.alt}
                      width={1440}
                      height={900}
                      sizes="(max-width: 1024px) 92vw, 58vw"
                      className="w-full h-auto block"
                    />
                    {feature.overlayLabel ? (
                      <div className="hidden sm:inline-flex items-center gap-2 absolute bottom-3 left-3 rounded-full border border-[#EBD5AB]/30 bg-[#1B211A]/85 backdrop-blur-md px-3.5 py-1.5 text-[12px] font-medium text-[#EBD5AB] shadow-sm">
                        <span
                          className="h-2 w-2 rounded-full bg-[#8BAE66]"
                          aria-hidden="true"
                        />
                        <span>{feature.overlayLabel}</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </article>
            </RevealBlock>
          ))}
        </section>
      </main>

      {/* 5. Plain footer */}
      <footer className="border-t border-[#628141]/35 bg-[#050605]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[13px] text-[#EBD5AB]/75">
          <div>
            <span
              className="text-[16px] font-medium text-[#EBD5AB]"
              style={{ fontFamily: "var(--font-newsreader), serif" }}
            >
              Career Ledger
            </span>
            <span className="ml-2">
              Local-first, evidence-grounded career operations.
            </span>
          </div>
          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-5"
          >
            <Link href="/" className="hover:text-[#EBD5AB] transition-colors">
              Career Library
            </Link>
            <Link
              href="/profiles"
              className="hover:text-[#EBD5AB] transition-colors"
            >
              Role Profiles
            </Link>
            <Link
              href="/resumes"
              className="hover:text-[#EBD5AB] transition-colors"
            >
              Resume Studio
            </Link>
            <Link
              href="/jobs"
              className="hover:text-[#EBD5AB] transition-colors"
            >
              Job Inbox
            </Link>
            <Link
              href="/apps"
              className="hover:text-[#EBD5AB] transition-colors"
            >
              Application Desk
            </Link>
          </nav>
        </div>
      </footer>
      <SmoothScroll />
    </div>
  );
}
