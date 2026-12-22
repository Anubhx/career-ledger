import { cva, type VariantProps } from "class-variance-authority";
import {
  Check,
  CircleAlert,
  CircleDashed,
  Hand,
  LoaderCircle,
  Minus,
  X,
  type LucideIcon,
} from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import type { Tone } from "@/lib/jobLabels";
import { cn } from "@/lib/utils";

const button = cva(
  "btn inline-flex items-center justify-center gap-2 rounded-control border px-3.5 text-ui font-medium whitespace-nowrap transition-colors duration-150 min-h-11 lg:min-h-9 disabled:cursor-not-allowed disabled:opacity-55",
  {
    variants: {
      variant: {
        primary: "border-ledger bg-ledger text-ledger-ink enabled:hover:bg-ledger/88",
        secondary: "border-line-strong bg-surface text-ink enabled:hover:bg-ledger-soft",
        quiet: "border-transparent bg-transparent text-slate enabled:hover:bg-ledger-soft enabled:hover:text-ink",
      },
    },
    defaultVariants: { variant: "secondary" },
  }
);

export function Button({
  variant,
  busy,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof button> & { busy?: boolean }) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(button({ variant }), className)}
      {...rest}
    >
      {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

export const field =
  "field w-full min-h-11 lg:min-h-9 rounded-control border border-line-strong bg-surface px-3 text-body lg:text-ui text-ink placeholder:text-slate";

const TONES: Record<Tone, { icon: LucideIcon; className: string }> = {
  you: { icon: Hand, className: "text-review" },
  active: { icon: CircleDashed, className: "text-ledger" },
  good: { icon: Check, className: "text-verified" },
  bad: { icon: X, className: "text-stale" },
  quiet: { icon: Minus, className: "text-slate" },
};

/** Always an icon plus a word, never colour alone. */
export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { icon: Icon, className } = TONES[tone];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-caption font-medium whitespace-nowrap", className)}>
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}

export function Notice({
  tone,
  title,
  children,
  action,
}: {
  tone: "bad" | "you" | "good";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const Icon = tone === "good" ? Check : CircleAlert;
  return (
    <div
      role={tone === "bad" ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-start gap-3 rounded-control px-4 py-3 text-ui",
        tone === "bad" && "bg-stale-soft text-stale",
        tone === "you" && "bg-review-soft text-review",
        tone === "good" && "bg-ledger-soft text-verified"
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-medium">{title}</p>
        {children ? <div className="mt-0.5 text-ink">{children}</div> : null}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-label={label} className="space-y-5 py-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton space-y-2" aria-hidden="true">
          <div className="h-3.5 w-3/5 rounded-control bg-line" />
          <div className="h-3 w-2/5 rounded-control bg-line" />
        </div>
      ))}
    </div>
  );
}
