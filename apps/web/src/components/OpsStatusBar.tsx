"use client";

import { useEffect, useState } from "react";

interface OpsHealth {
  worker_status: string;
  paused: boolean;
  last_heartbeat_at: string | null;
  last_sync_at: string | null;
  queue_depth: number;
  unknown_submit_count: number;
  last_error: string | null;
  disk_free_mb: number;
  model_service_ok: boolean;
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

export function OpsStatusBar({ rightLabel }: { rightLabel: string }) {
  const [ops, setOps] = useState<OpsHealth | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/api/ops/health`)
      .then((res) => (res.ok ? (res.json() as Promise<OpsHealth>) : null))
      .then((data) => {
        if (!cancelled && data) setOps(data);
      })
      .catch(() => {
        // ignore if API offline
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function togglePause() {
    if (!ops) return;
    setBusy(true);
    try {
      const endpoint = ops.paused ? "resume" : "pause";
      const res = await fetch(`${API_BASE}/api/ops/worker/${endpoint}`, {
        method: "POST",
      });
      if (res.ok) {
        setOps((await res.json()) as OpsHealth);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <footer className="border-t border-[var(--line)] bg-[var(--surface)]">
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-2.5 text-[12px] text-[var(--slate)]">
        <div
          className="flex flex-wrap items-center gap-3"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          <span>
            worker: {ops ? ops.worker_status : "offline"}
          </span>
          <span>·</span>
          <span>
            sync:{" "}
            {ops?.last_sync_at
              ? ops.last_sync_at.slice(0, 16).replace("T", " ")
              : "none"}
          </span>
          <span>·</span>
          <span>queue: {ops ? ops.queue_depth : 0}</span>
          {ops?.last_error ? (
            <>
              <span>·</span>
              <span className="text-[var(--stale)]">
                err: {ops.last_error}
              </span>
            </>
          ) : null}
          {ops ? (
            <button
              type="button"
              disabled={busy}
              onClick={togglePause}
              className="rounded border border-[var(--line)] bg-[var(--paper)] px-2 py-0.5 text-[11px] text-[var(--ink)] hover:border-[var(--ledger)]"
            >
              {ops.paused ? "Resume worker" : "Pause worker"}
            </button>
          ) : null}
        </div>
        <span>{rightLabel}</span>
      </div>
    </footer>
  );
}
