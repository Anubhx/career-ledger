import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Career Ledger — Evidence-Grounded Career Operations",
  description:
    "Local-first career ledger for provenance-tracked facts, deterministic resume validation, explainable job matching, and human-approved applications.",
};

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      style={
        {
          "--font-newsreader": "'Newsreader Variable', Georgia, serif",
          "--font-geist": "var(--font-geist-sans), system-ui, sans-serif",
          fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}
