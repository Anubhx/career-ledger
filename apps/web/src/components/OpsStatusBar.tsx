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

/** The worker reports every 30 seconds, so after a few minutes of silence it is not running. */
const SILENT_AFTER_MS = 3 * 60_000;

function workerLabel(ops: OpsHealth, now: number): string {
  if (ops.paused) return "Background worker paused";
  if (!ops.last_heartbeat_at) return "Background worker has not run yet";
  // Stored in UTC without a zone
  const zoned = /Z|[+-]\d\d:\d\d$/.test(ops.last_heartbeat_at) ? ops.last_heartbeat_at : `${ops.last_heartbeat_at}Z`;
  if (now - Date.parse(zoned) > SILENT_AFTER_MS) return "Background worker is not running";
  return ops.worker_status === "ok" ? "Background worker running" : `Background worker: ${ops.worker_status}`;
}

export function OpsStatusBar({ rightLabel }: { rightLabel: string }) {
  const [ops, setOps] = useState<OpsHealth | null>(null);
  const [checkedAt, setCheckedAt] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/api/ops/health`)
      .then((res) => (res.ok ? (res.json() as Promise<OpsHealth>) : null))
      .then((data) => {
        if (!cancelled && data) {
          setOps(data);
          setCheckedAt(Date.now());
        }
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
        setCheckedAt(Date.now());
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <footer className="chrome border-t border-line bg-paper">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5 text-caption text-slate sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>{ops ? workerLabel(ops, checkedAt) : "Background worker status unknown"}</span>
          {ops ? (
            <span>{ops.queue_depth === 0 ? "Nothing queued" : `${ops.queue_depth} queued`}</span>
          ) : null}
          {ops?.last_sync_at ? (
            <span>Last sync {ops.last_sync_at.slice(0, 16).replace("T", " ")}</span>
          ) : null}
          {ops && ops.unknown_submit_count > 0 ? (
            <span className="font-medium text-review">
              {ops.unknown_submit_count} {ops.unknown_submit_count === 1 ? "submission needs" : "submissions need"} you to check
            </span>
          ) : null}
          {ops?.last_error ? <span className="text-stale">Last error: {ops.last_error}</span> : null}
          {ops ? (
            <button
              type="button"
              disabled={busy}
              onClick={togglePause}
              className="min-h-11 font-medium text-ledger underline underline-offset-3 disabled:opacity-55 lg:min-h-6"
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
