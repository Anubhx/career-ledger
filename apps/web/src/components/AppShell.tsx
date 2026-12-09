"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { HealthBadge } from "@/components/HealthBadge";
import { OpsStatusBar } from "@/components/OpsStatusBar";

export type NavKey = "career" | "profiles" | "studio" | "jobs" | "apps";

const NAV_ITEMS: { key: NavKey; label: string; href: string }[] = [
  { key: "career", label: "Career", href: "/" },
  { key: "profiles", label: "Profiles", href: "/profiles" },
  { key: "studio", label: "Studio", href: "/resumes" },
  { key: "jobs", label: "Jobs", href: "/jobs" },
  { key: "apps", label: "Apps", href: "/apps" },
];

function NavIcon({ itemKey }: { itemKey: NavKey }) {
  if (itemKey === "career") {
    return (
      <svg
        aria-hidden="true"
        className="h-4 w-4 shrink-0"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path d="M2.5 3.5h11v9h-11z" />
        <path d="M5 6.5h6M5 9.5h4" />
      </svg>
    );
  }
  if (itemKey === "profiles") {
    return (
      <svg
        aria-hidden="true"
        className="h-4 w-4 shrink-0"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <circle cx="8" cy="5.5" r="2.5" />
        <path d="M3.25 13.25c.75-2.25 2.5-3.25 4.75-3.25s4 1 4.75 3.25" />
      </svg>
    );
  }
  if (itemKey === "studio") {
    return (
      <svg
        aria-hidden="true"
        className="h-4 w-4 shrink-0"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path d="M4 2.5h5.5L12.5 5.5v8H4z" />
        <path d="M9.5 2.5v3h3M6 8.5h4.5M6 11h3" />
      </svg>
    );
  }
  if (itemKey === "jobs") {
    return (
      <svg
        aria-hidden="true"
        className="h-4 w-4 shrink-0"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <rect x="2.5" y="4.5" width="11" height="8.5" rx="1" />
        <path d="M5.5 4.5V3.25a.75.75 0 0 1 .75-.75h3.5a.75.75 0 0 1 .75.75V4.5" />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <circle cx="8" cy="8" r="5.5" />
      <path d="M5.5 8.25 7.25 10l3.25-3.5" />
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
    <div className="min-h-screen flex flex-col bg-[var(--paper)] text-[var(--ink)] pb-16 sm:pb-0">
      {/* Mobile top bar (<640px) */}
      <header className="flex sm:hidden items-center justify-between border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <svg
            aria-hidden="true"
            className="h-5 w-5 text-[var(--ledger)] shrink-0"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
          >
            <rect x="3" y="2.5" width="14" height="15" rx="1.5" />
            <path d="M6.5 7h7M6.5 10.5h7M6.5 14h4.5" />
          </svg>
          <span
            className="text-[16px] font-semibold tracking-tight text-[var(--ink)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Career Ledger
          </span>
        </div>
        <HealthBadge />
      </header>

      <div className="flex flex-1 flex-col sm:flex-row">
        {/* Left navigation sidebar (tablet 640px+ & desktop 1024px+) */}
        <aside
          aria-label="Primary navigation"
          className="hidden sm:flex sm:flex-col sm:justify-between border-r border-[var(--line)] bg-[var(--surface)] sm:w-[196px] lg:w-[220px] shrink-0"
        >
          <div>
            <div className="flex items-center gap-2.5 border-b border-[var(--line)] px-4 py-4">
              <svg
                aria-hidden="true"
                className="h-5 w-5 text-[var(--ledger)] shrink-0"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
              >
                <rect x="3" y="2.5" width="14" height="15" rx="1.5" />
                <path d="M6.5 7h7M6.5 10.5h7M6.5 14h4.5" />
              </svg>
              <span
                className="text-[17px] font-semibold tracking-tight text-[var(--ink)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Career Ledger
              </span>
            </div>

            <nav aria-label="Primary" className="flex flex-col gap-0.5 p-2">
              {NAV_ITEMS.map((item) => {
                const isActive = item.key === activeNav;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={
                      isActive
                        ? "flex items-center gap-2.5 rounded-r border-l-[3px] border-[var(--ledger)] bg-[var(--ledger)]/10 px-3 min-h-[44px] lg:min-h-0 lg:py-2 text-[14px] lg:text-[13px] font-medium text-[var(--ink)]"
                        : "flex items-center gap-2.5 rounded-r border-l-[3px] border-transparent px-3 min-h-[44px] lg:min-h-0 lg:py-2 text-[14px] lg:text-[13px] font-medium text-[var(--slate)] hover:bg-[var(--paper)] hover:text-[var(--ink)]"
                    }
                  >
                    <NavIcon itemKey={item.key} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-[var(--line)] px-4 py-3">
            <HealthBadge />
          </div>
        </aside>

        {/* Main content area */}
        <div className="flex flex-1 flex-col min-w-0">{children}</div>
      </div>

      {/* Mobile bottom tab bar (<640px) */}
      <nav
        aria-label="Mobile navigation"
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t border-[var(--line)] bg-[var(--surface)]"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = item.key === activeNav;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={
                isActive
                  ? "flex flex-col items-center justify-center gap-0.5 min-h-[52px] min-w-[44px] border-t-2 border-[var(--ledger)] bg-[var(--ledger)]/10 px-1 py-1.5 text-[11px] font-semibold text-[var(--ledger)]"
                  : "flex flex-col items-center justify-center gap-0.5 min-h-[52px] min-w-[44px] border-t-2 border-transparent px-1 py-1.5 text-[11px] font-medium text-[var(--slate)]"
              }
            >
              <NavIcon itemKey={item.key} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <OpsStatusBar rightLabel={footerLabel} />
    </div>
  );
}
