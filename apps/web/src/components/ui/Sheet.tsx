"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { Button } from "@/components/ui/controls";
import { cn } from "@/lib/utils";

/**
 * A panel over the page, built on the native dialog element: the browser traps focus,
 * closes on Escape and returns focus to whatever opened it.
 */
export function Sheet({
  open,
  title,
  size = "right",
  belowWidth,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  size?: "right" | "full";
  /** Close by itself when the window reaches this width, where the page shows the content inline. */
  belowWidth?: number;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open || !belowWidth) return;
    const wide = window.matchMedia(`(min-width: ${belowWidth}px)`);
    const check = () => wide.matches && onClose();
    wide.addEventListener("change", check);
    return () => wide.removeEventListener("change", check);
  }, [open, belowWidth, onClose]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={cn("sheet flex-col overflow-y-auto open:flex", size === "full" ? "sheet-full" : "sheet-right")}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface py-2 pr-2 pl-5">
        <p className="font-display text-body font-semibold">{title}</p>
        <Button variant="quiet" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          Close
        </Button>
      </div>
      <div className="flex-1 p-5">{open ? children : null}</div>
    </dialog>
  );
}
