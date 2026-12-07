import type { MappingStatus, VerifiedStatus } from "@/lib/api";

const VERIFIED_LABELS: Record<VerifiedStatus, string> = {
  user_verified: "User verified",
  needs_review: "Needs review",
  imported: "Imported",
  rejected: "Rejected",
  stale: "Stale",
};

export function VerifiedStatusChip({ status }: { status: VerifiedStatus }) {
  if (status === "user_verified") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--verified)]">
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
        >
          <circle cx="8" cy="8" r="6.25" />
          <path d="M5.25 8.25 7 10l3.75-4" />
        </svg>
        {VERIFIED_LABELS[status]}
      </span>
    );
  }

  if (status === "needs_review") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--review)]">
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
        >
          <path d="M8 2.25 14.25 13H1.75L8 2.25Z" />
          <path d="M8 6.5v3M8 11.25h.01" />
        </svg>
        {VERIFIED_LABELS[status]}
      </span>
    );
  }

  if (status === "rejected" || status === "stale") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--stale)]">
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
        >
          <circle cx="8" cy="8" r="6.25" />
          <path d="M5.75 5.75 10.25 10.25M10.25 5.75 5.75 10.25" />
        </svg>
        {VERIFIED_LABELS[status]}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--slate)]">
      <svg
        aria-hidden="true"
        className="h-3.5 w-3.5 shrink-0"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      >
        <circle cx="8" cy="8" r="6.25" />
        <path d="M8 5.25v5.5M5.25 8h5.5" />
      </svg>
      {VERIFIED_LABELS[status]}
    </span>
  );
}

export function MappingStatusChip({ status }: { status: MappingStatus }) {
  if (status === "mapped") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--verified)]">
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
        >
          <circle cx="8" cy="8" r="6.25" />
          <path d="M5.25 8.25 7 10l3.75-4" />
        </svg>
        Mapped
      </span>
    );
  }

  if (status === "unresolved" || status === "conflict") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--review)]">
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
        >
          <path d="M8 2.25 14.25 13H1.75L8 2.25Z" />
          <path d="M8 6.5v3M8 11.25h.01" />
        </svg>
        {status === "conflict" ? "Conflict" : "Unresolved"}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--slate)]">
      <svg
        aria-hidden="true"
        className="h-3.5 w-3.5 shrink-0"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      >
        <rect x="3" y="3" width="10" height="10" rx="1.5" />
      </svg>
      Duplicate
    </span>
  );
}
