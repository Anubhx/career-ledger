"use client";

import type { ReactNode } from "react";

/**
 * Bottom sheet used on mobile (<640px) for filter controls.
 */
export function MobileFilterSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-40 sm:hidden flex flex-col justify-end"
    >
      <button
        type="button"
        aria-label={`Close ${title}`}
        onClick={onClose}
        className="absolute inset-0 bg-[var(--ink)]/40"
      />
      <div className="relative z-10 max-h-[82vh] overflow-y-auto rounded-t-xl border-t border-[var(--line)] bg-[var(--paper)] p-5 pb-8 space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
          <h2
            className="text-[18px] font-semibold text-[var(--ink)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded border border-[var(--line)] bg-[var(--surface)] px-3 text-[15px] font-medium text-[var(--ink)]"
          >
            Done
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Full-screen slide-in sheet used below desktop (<1024px) for right-rail
 * detail, validation, and approval-gate panels.
 */
export function MobileDetailSheet({
  open,
  title,
  backLabel,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  backLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-40 lg:hidden flex flex-col bg-[var(--surface)] overflow-y-auto"
    >
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2.5">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 min-h-[44px] min-w-[44px] rounded border border-[var(--line)] bg-[var(--paper)] px-3 text-[15px] font-medium text-[var(--ink)] hover:border-[var(--ledger)]"
        >
          <span aria-hidden="true">←</span>
          <span>{backLabel}</span>
        </button>
        <h2
          className="text-[18px] font-semibold text-[var(--ink)] truncate"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {title}
        </h2>
      </div>
      <div className="flex-1 p-5 pb-20 space-y-5 text-[15px]">{children}</div>
    </div>
  );
}
