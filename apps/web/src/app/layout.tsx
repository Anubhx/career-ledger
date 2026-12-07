import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Career Ledger",
  description:
    "Local-first, evidence-grounded career operations workspace.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[var(--paper)] text-[var(--ink)] font-sans flex flex-col">
        {children}
      </body>
    </html>
  );
}
