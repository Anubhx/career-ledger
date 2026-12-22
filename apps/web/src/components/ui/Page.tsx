import type { ReactNode } from "react";

import { Button, Notice } from "@/components/ui/controls";

export function Page({ children }: { children: ReactNode }) {
  return <main className="flex min-w-0 flex-1 flex-col gap-3 p-2 sm:p-3">{children}</main>;
}

/** Title, one sentence about what needs the person, and the screen's actions. */
export function PageHeader({ title, summary, actions }: { title: string; summary: ReactNode; actions?: ReactNode }) {
  return (
    <header className="pane flex flex-wrap items-end justify-between gap-4 px-4 py-4 sm:px-6">
      <div className="min-w-0">
        <h1 className="font-display text-page font-semibold tracking-tight">{title}</h1>
        <p aria-live="polite" className="mt-0.5 text-ui text-slate">
          {summary}
        </p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** A screen that could not load is never shown as an empty one. */
export function Offline({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <Notice tone="bad" title="Career Ledger's local service is not answering" action={<Button onClick={onRetry}>Try again</Button>}>
      Your {what} are safe on this computer, but cannot be shown until the service is running.
    </Notice>
  );
}
