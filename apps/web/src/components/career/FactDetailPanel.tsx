"use client";

import { useState } from "react";

import { Button, Status, field } from "@/components/ui/controls";
import type { FactDetail, VerifiedStatus } from "@/lib/api";
import { factStatus, sentence } from "@/lib/jobLabels";
import { cn } from "@/lib/utils";

const when = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

function canRollBack(metadata: string) {
  try {
    return Boolean((JSON.parse(metadata) as { before?: unknown }).before);
  } catch {
    return false;
  }
}

const MOVES: { to: VerifiedStatus; label: string }[] = [
  { to: "user_verified", label: "Verify" },
  { to: "needs_review", label: "Needs review" },
  { to: "stale", label: "Mark out of date" },
  { to: "rejected", label: "Reject" },
];

export function FactDetailPanel({
  detail,
  busy,
  onStatus,
  onSave,
  onRollback,
  onResolve,
}: {
  detail: FactDetail;
  busy: boolean;
  onStatus: (status: VerifiedStatus) => void;
  onSave: (value: string, reason: string) => void;
  onRollback: (eventId: number) => void;
  onResolve: (keepId: number) => void;
}) {
  const { fact } = detail;
  const [value, setValue] = useState(fact.value);
  const [reason, setReason] = useState("");
  const status = factStatus(fact.verified_status);

  return (
    <article className="space-y-6 text-ui">
      <header>
        <Status tone={status.tone}>{status.label}</Status>
        <h2 className="mt-1 font-display text-title font-semibold break-words">{fact.value}</h2>
        <p className="mt-0.5 text-slate">{sentence(fact.category)}</p>
      </header>

      {detail.conflicts.length > 1 ? (
        <section className="rounded-panel border border-review bg-review-soft p-3">
          <h3 className="font-medium text-review">Two sources disagree</h3>
          <p className="mt-0.5">Keep one. The other is marked rejected, and both stay in the history.</p>
          <ul className="mt-2 space-y-2">
            {detail.conflicts.map((item) => (
              <li key={item.id} className="rounded-control bg-surface p-2.5">
                <p className="font-medium break-words">{item.value}</p>
                <p className="mb-2 font-mono text-caption break-all text-slate">{item.source_path}</p>
                <Button disabled={busy} onClick={() => onResolve(item.id)}>
                  Keep this one
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {MOVES.filter((move) => move.to !== fact.verified_status).map((move) => (
          <Button
            key={move.to}
            variant={move.to === "user_verified" ? "primary" : "secondary"}
            disabled={busy}
            onClick={() => onStatus(move.to)}
          >
            {move.label}
          </Button>
        ))}
      </div>

      <form
        className="space-y-3 border-t border-line pt-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(value, reason);
        }}
      >
        <div>
          <label htmlFor="fact-value" className="mb-1 block font-medium">
            Edit the claim
          </label>
          <textarea id="fact-value" rows={3} value={value} onChange={(e) => setValue(e.target.value)} className={cn(field, "py-2")} />
        </div>
        <div>
          <label htmlFor="fact-reason" className="mb-1 block text-slate">
            Why it changed (optional)
          </label>
          <input id="fact-reason" value={reason} onChange={(e) => setReason(e.target.value)} className={field} />
        </div>
        <Button type="submit" disabled={busy}>
          Save edit
        </Button>
      </form>

      <dl className="space-y-2 border-t border-line pt-4">
        <div>
          <dt className="text-slate">Imported from</dt>
          <dd className="font-mono text-caption break-all">{fact.source_path}</dd>
        </div>
        <div>
          <dt className="text-slate">Key</dt>
          <dd className="font-mono text-caption break-all">
            #{fact.id} {fact.canonical_key}
          </dd>
        </div>
        <div>
          <dt className="text-slate">Last updated</dt>
          <dd>{when(fact.updated_at)}</dd>
        </div>
      </dl>

      <section className="border-t border-line pt-4">
        <h3 className="mb-1 font-medium">History</h3>
        <ul className="divide-y divide-line">
          {detail.audit_events.map((event) => (
            <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {sentence(event.action.replace(/\./g, " "))}
                <span className="block text-caption text-slate">
                  {when(event.timestamp)}, by {event.actor}
                </span>
              </span>
              {canRollBack(event.metadata_json) ? (
                <Button disabled={busy} onClick={() => onRollback(event.id)}>
                  Undo this change
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
