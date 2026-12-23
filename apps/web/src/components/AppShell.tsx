"use client";

import Link from "next/link";
import { BookOpenCheck, Briefcase, FileText, SendHorizontal, UserRound, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { FluidBackdrop } from "@/components/FluidBackdrop";
import { HealthBadge } from "@/components/HealthBadge";
import { OpsStatusBar } from "@/components/OpsStatusBar";
import { IS_DEMO } from "@/lib/apiBase";

export type NavKey = "career" | "profiles" | "studio" | "jobs" | "apps";

const NAV_ITEMS: { key: NavKey; label: string; href: string; icon: LucideIcon }[] = [
  { key: "career", label: "Career", href: "/career", icon: BookOpenCheck },
  { key: "profiles", label: "Profiles", href: "/profiles", icon: UserRound },
  { key: "studio", label: "Studio", href: "/resumes", icon: FileText },
  { key: "jobs", label: "Jobs", href: "/jobs", icon: Briefcase },
  { key: "apps", label: "Apps", href: "/apps", icon: SendHorizontal },
];

/** Two entries joined by a thread. */
function Mark() {
  return (
    <svg aria-hidden="true" className="size-6 shrink-0 text-ledger" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
      <path d="M3 6h5M3 11h3M16 18h5M18 13h3" />
      <path d="M8 6c7 0 1 12 8 12" />
      <circle cx="8" cy="6" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="16" cy="18" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function AppShell({
  activeNav,
  footerLabel,
  children,
}: {
  activeNav: NavKey;
  footerLabel: string;
  children: ReactNode;
}) {
  return (
    <div data-glass className="flex min-h-dvh flex-col bg-paper pb-16 text-ink sm:pb-0">
      <FluidBackdrop />
      <a
        href="#content"
        className="fixed top-2 left-2 z-50 -translate-y-20 rounded-control bg-ledger px-3 py-2 text-ui font-medium text-ledger-ink focus:translate-y-0"
      >
        Skip to content
      </a>

      {IS_DEMO && (
        <p className="chrome border-b border-line bg-ledger-soft px-4 py-2 text-center text-ui text-ink">
          Demo with a made-up person, Maya Lin. Visitors share it and it resets now and then, so do not type
          anything personal.{" "}
          <a className="font-medium underline" href="https://github.com/Anubhx/career-ledger">Source on GitHub</a>
        </p>
      )}

      <header className="chrome flex items-center justify-between border-b border-line bg-surface px-4 py-2.5 sm:hidden">
        <span className="flex items-center gap-2 font-display text-body font-semibold tracking-tight">
          <Mark />
          Career Ledger
        </span>
        <HealthBadge />
      </header>

      <div className="flex flex-1 flex-col sm:flex-row">
        {/* A slim rail on tablets, a labelled sidebar from 1024px */}
        <aside
          aria-label="Primary navigation"
          className="chrome sticky top-0 hidden h-dvh w-[76px] shrink-0 flex-col justify-between border-r border-line bg-surface sm:flex lg:w-[208px]"
        >
          <div>
            <div className="flex items-center justify-center gap-2.5 px-4 pt-6 pb-5 lg:justify-start">
              <Mark />
              <span className="hidden font-display text-body font-semibold tracking-tight lg:inline">Career Ledger</span>
            </div>
            <nav aria-label="Primary" className="flex flex-col gap-1 px-2">
              {NAV_ITEMS.map(({ key, label, href, icon: Icon }) => (
                <Link
                  key={key}
                  href={href}
                  aria-current={key === activeNav ? "page" : undefined}
                  className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-control text-caption font-medium text-slate transition-colors duration-150 hover:text-ink aria-[current=page]:bg-ledger-soft aria-[current=page]:text-ink lg:min-h-9 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-ui"
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  {label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="hidden px-5 py-4 lg:block">
            <HealthBadge />
          </div>
        </aside>

        <div id="content" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">{children}</div>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="chrome fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface sm:hidden"
      >
        {NAV_ITEMS.map(({ key, label, href, icon: Icon }) => (
          <Link
            key={key}
            href={href}
            aria-current={key === activeNav ? "page" : undefined}
            className="flex min-h-14 flex-col items-center justify-center gap-1 text-caption font-medium text-slate aria-[current=page]:text-ledger"
          >
            <Icon aria-hidden="true" className="size-5" />
            {label}
          </Link>
        ))}
      </nav>

      <OpsStatusBar rightLabel={footerLabel} />
    </div>
  );
}
