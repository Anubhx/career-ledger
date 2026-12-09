import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Career Ledger — Evidence-Grounded Career Operations",
  description:
    "Local-first career ledger for provenance-tracked facts, deterministic resume validation, explainable job matching, and human-approved applications.",
};

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return children;
}
