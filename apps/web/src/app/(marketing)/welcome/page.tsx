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
  RevealBlock,
  SmoothScroll,
} from "@/components/marketing/MarketingMotion";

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
    <div className="min-h-screen flex flex-col bg-[var(--paper)] text-[var(--ink)]">
      {/* 1. Sticky glass header */}
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--surface)]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 py-3">
          <Link
            href="/welcome"
            className="flex items-center gap-2.5 text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ledger)]"
          >
            <FileCheck2
              aria-hidden="true"
              className="h-5 w-5 text-[var(--ledger)] shrink-0"
            />
            <span
              className="text-[17px] font-semibold tracking-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Career Ledger
            </span>
          </Link>

          <nav
            aria-label="Marketing navigation"
            className="hidden md:flex items-center gap-6 text-[14px] font-medium text-[var(--slate)]"
          >
            <a
              href="#trust"
              className="hover:text-[var(--ink)] transition-colors"
            >
              Trust
            </a>
            <a
              href="#features"
              className="hover:text-[var(--ink)] transition-colors"
            >
              Features
            </a>
            <a
              href="#resume-studio"
              className="hover:text-[var(--ink)] transition-colors"
            >
              Resume Studio
            </a>
            <a
              href="#application-desk"
              className="hover:text-[var(--ink)] transition-colors"
            >
              Approval Gate
            </a>
          </nav>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 min-h-[44px] rounded border border-[var(--ledger)] bg-[var(--ledger)] px-4 py-2 text-[14px] font-medium text-[var(--ledger-ink)] shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ledger)]"
          >
            <span>Open workspace</span>
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="flex-1">
        {/* 2. Hero with dotted matrix + ledger/highlight gradient-mesh & parallax mockup */}
        <section
          aria-labelledby="hero-heading"
          className="relative overflow-hidden bg-[var(--ink)] text-[var(--paper)] border-b border-[var(--line)]"
        >
          {/* Subtle dotted matrix + restrained ledger/highlight mesh (no rainbow) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                "radial-gradient(rgba(241, 240, 235, 0.28) 1px, transparent 1px)",
              backgroundSize: "22px 22px",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-32 left-1/4 h-[420px] w-[420px] rounded-full blur-3xl opacity-35"
            style={{ backgroundColor: "var(--ledger)" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-12 right-1/5 h-[320px] w-[320px] rounded-full blur-3xl opacity-20"
            style={{ backgroundColor: "var(--highlight)" }}
          />

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-14 pb-16 sm:pt-20 sm:pb-24">
            <div className="max-w-3xl">
              <h1
                id="hero-heading"
                className="text-[32px] sm:text-[48px] leading-[1.1] font-semibold tracking-tight text-[var(--paper)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Career operations built on verified evidence, not guesswork.
              </h1>
              <p className="mt-4 text-[16px] sm:text-[18px] leading-[1.55] text-[#C8CBC4] max-w-[60ch]">
                A local-first workspace that tracks your career facts with
                source provenance, validates every tailored resume claim
                deterministically, and keeps human approval on every submit.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-4">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 min-h-[44px] rounded border border-[var(--paper)]/20 bg-[var(--ledger)] px-5 py-2.5 text-[15px] font-medium text-[var(--ledger-ink)] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[var(--paper)]/50 hover:shadow-[0_0_0_1px_rgba(241,240,235,0.35),0_10px_28px_rgba(0,0,0,0.35)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--paper)]"
                >
                  <span>See it in action</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
                <a
                  href="#features"
                  className="inline-flex items-center min-h-[44px] px-2 text-[15px] font-medium text-[var(--paper)]/85 underline decoration-[var(--paper)]/35 underline-offset-4 transition-colors hover:text-[var(--paper)]"
                >
                  Read the architecture
                </a>
              </div>
            </div>

            <div className="mt-12">
              <HeroParallaxFrame>
                <div className="overflow-hidden rounded-lg border border-white/15 bg-[var(--surface)] shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
                  <Image
                    src="/media/03-resume-studio.png"
                    alt="Career Ledger Resume Studio showing verified resume tailoring and deterministic claim validation"
                    width={1440}
                    height={900}
                    priority
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 92vw, 1152px"
                    className="w-full h-auto block"
                  />
                </div>
              </HeroParallaxFrame>
            </div>
          </div>
        </section>

        {/* 3. Three-pillar trust strip */}
        <section
          id="trust"
          aria-labelledby="trust-heading"
          className="border-b border-[var(--line)] bg-[var(--surface)]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
            <h2 id="trust-heading" className="sr-only">
              Core trust guarantees
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {TRUST_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.title}
                    className="border border-[var(--line)] bg-[var(--paper)] p-5 space-y-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon
                        aria-hidden="true"
                        className="h-5 w-5 text-[var(--ledger)] shrink-0"
                      />
                      <h3
                        className="text-[18px] font-semibold text-[var(--ink)]"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {pillar.title}
                      </h3>
                    </div>
                    <p className="text-[15px] leading-[1.55] text-[var(--slate)]">
                      {pillar.description}
                    </p>
                  </div>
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
          <div className="max-w-2xl">
            <h2
              id="features-heading"
              className="text-[28px] sm:text-[32px] leading-[1.2] font-semibold text-[var(--ink)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Four focused workspaces, one evidence ledger.
            </h2>
            <p className="mt-2.5 text-[15px] sm:text-[16px] leading-[1.55] text-[var(--slate)]">
              Every screen is built to keep provenance, confidence, and human
              judgment visible instead of burying them in chat history.
            </p>
          </div>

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
                    className="text-[13px] font-medium text-[var(--highlight)]"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {feature.eyebrow}
                  </p>
                  <h3
                    className="text-[24px] leading-[1.25] font-semibold text-[var(--ink)]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {feature.title}
                  </h3>
                  <p className="text-[15px] leading-[1.6] text-[var(--slate)]">
                    {feature.description}
                  </p>
                  <ul className="space-y-2 pt-1">
                    {feature.bullets.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex items-start gap-2 text-[14px] leading-[1.5] text-[var(--ink)]"
                      >
                        <CheckCircle2
                          aria-hidden="true"
                          className="h-4 w-4 text-[var(--verified)] shrink-0 mt-0.5"
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2">
                    <Link
                      href={feature.href}
                      className="inline-flex items-center gap-2 min-h-[44px] rounded border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-[14px] font-medium text-[var(--ink)] transition-all hover:-translate-y-0.5 hover:border-[var(--ledger)] hover:shadow-[0_0_0_1px_rgba(44,74,86,0.28),0_8px_20px_rgba(27,30,28,0.08)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ledger)]"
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
                  <div className="group relative overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--surface)] shadow-[0_4px_16px_rgba(27,30,28,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--ledger)] hover:shadow-[0_0_0_1px_rgba(44,74,86,0.35),0_12px_32px_rgba(27,30,28,0.12)]">
                    <Image
                      src={feature.image}
                      alt={feature.alt}
                      width={1440}
                      height={900}
                      sizes="(max-width: 1024px) 100vw, 58vw"
                      className="w-full h-auto block"
                    />
                    {feature.overlayLabel ? (
                      <div className="hidden sm:inline-flex items-center gap-2 absolute bottom-3 left-3 rounded border border-white/30 bg-[var(--surface)]/85 backdrop-blur-md px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] shadow-sm">
                        <span
                          className="h-2 w-2 rounded-full bg-[var(--verified)]"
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
      <footer className="border-t border-[var(--line)] bg-[var(--surface)]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[13px] text-[var(--slate)]">
          <div>
            <span
              className="font-semibold text-[var(--ink)]"
              style={{ fontFamily: "var(--font-display)" }}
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
            <Link href="/" className="hover:text-[var(--ink)]">
              Career Library
            </Link>
            <Link href="/profiles" className="hover:text-[var(--ink)]">
              Role Profiles
            </Link>
            <Link href="/resumes" className="hover:text-[var(--ink)]">
              Resume Studio
            </Link>
            <Link href="/jobs" className="hover:text-[var(--ink)]">
              Job Inbox
            </Link>
            <Link href="/apps" className="hover:text-[var(--ink)]">
              Application Desk
            </Link>
          </nav>
        </div>
      </footer>
      <SmoothScroll />
    </div>
  );
}
