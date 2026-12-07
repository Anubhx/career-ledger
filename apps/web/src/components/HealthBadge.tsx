"use client";

import { useEffect, useState } from "react";

type HealthState =
  | { kind: "checking" }
  | { kind: "ok"; database: string; version: string }
  | { kind: "error"; message: string };

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

export function HealthBadge() {
  const [state, setState] = useState<HealthState>({ kind: "checking" });

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/health`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json() as Promise<{
          status: string;
          database: string;
          version: string;
        }>;
      })
      .then((data) => {
        if (!cancelled) {
          if (data.status === "ok") {
            setState({
              kind: "ok",
              database: data.database,
              version: data.version,
            });
          } else {
            setState({
              kind: "error",
              message: `API ${data.status} (db: ${data.database})`,
            });
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({ kind: "error", message: "API offline" });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (state.kind === "checking") {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-[13px] text-[var(--slate)]"
        role="status"
      >
        <span
          aria-hidden="true"
          className="inline-block h-2 w-2 rounded-full bg-[var(--slate)]"
        />
        Checking API
      </span>
    );
  }

  if (state.kind === "ok") {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--verified)]"
        role="status"
      >
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
        >
          <circle cx="8" cy="8" r="6.25" />
          <path d="M5.25 8.25 7 10l3.75-4" />
        </svg>
        API ok · DB {state.database}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--stale)]"
      role="status"
    >
      <svg
        aria-hidden="true"
        className="h-3.5 w-3.5"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      >
        <circle cx="8" cy="8" r="6.25" />
        <path d="M8 5v3.5M8 11h.01" />
      </svg>
      {state.message}
    </span>
  );
}
