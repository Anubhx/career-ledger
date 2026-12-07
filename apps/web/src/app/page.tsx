import { HealthBadge } from "@/components/HealthBadge";

const NAV_ITEMS = [
  { label: "Career", href: "#career", active: true },
  { label: "Profiles", href: "#profiles", active: false },
  { label: "Jobs", href: "#jobs", active: false },
  { label: "Apps", href: "#apps", active: false },
];

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--paper)] text-[var(--ink)]">
      {/* Top navigation bar */}
      <header className="border-b border-[var(--line)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-3">
          <div className="flex items-center gap-8">
            <span
              className="text-[18px] font-semibold tracking-tight text-[var(--ink)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Career Ledger
            </span>
            <nav aria-label="Primary" className="flex items-center gap-1">
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  className={
                    item.active
                      ? "rounded px-3 py-1.5 text-[13px] font-medium bg-[var(--paper)] text-[var(--ink)] border border-[var(--line)]"
                      : "rounded px-3 py-1.5 text-[13px] font-medium text-[var(--slate)] hover:text-[var(--ink)]"
                  }
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>
          <HealthBadge />
        </div>
      </header>

      {/* Three-zone workspace */}
      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 lg:grid-cols-[220px_1fr_320px]">
        {/* Left zone: Filters */}
        <aside
          aria-label="Filters"
          className="border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--paper)] p-5"
        >
          <h2
            className="text-[15px] font-semibold text-[var(--ink)] mb-4"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Filters
          </h2>
          <div className="space-y-4 text-[13px]">
            <div>
              <p className="font-medium text-[var(--ink)] mb-1.5">
                Verification status
              </p>
              <ul className="space-y-1 text-[var(--slate)]">
                <li>User verified (0)</li>
                <li>Needs review (0)</li>
                <li>Imported (0)</li>
                <li>Stale (0)</li>
              </ul>
            </div>
            <div className="border-t border-[var(--line)] pt-3">
              <p className="font-medium text-[var(--ink)] mb-1.5">Source</p>
              <p className="text-[var(--slate)]">No sources imported yet</p>
            </div>
            <div className="border-t border-[var(--line)] pt-3">
              <p className="font-medium text-[var(--ink)] mb-1.5">Tags</p>
              <p className="text-[var(--slate)]">No tags indexed</p>
            </div>
          </div>
        </aside>

        {/* Center zone: Ledger table */}
        <section
          aria-labelledby="ledger-heading"
          className="border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--surface)] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h1
                id="ledger-heading"
                className="text-[24px] leading-[1.25] font-semibold text-[var(--ink)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Career Facts
              </h1>
              <p className="text-[13px] text-[var(--slate)] mt-0.5 max-w-[70ch]">
                Verified entries with source provenance. Foundation workspace
                ready for M1 import.
              </p>
            </div>
            <button
              type="button"
              disabled
              title="Available in M1 Career Library"
              className="rounded px-3.5 py-2 text-[13px] font-medium bg-[var(--ledger)] text-[var(--ledger-ink)] opacity-60 cursor-not-allowed"
            >
              Import profile JSON
            </button>
          </div>

          <div className="overflow-x-auto border border-[var(--line)]">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--paper)] text-[var(--ink)]">
                  <th scope="col" className="px-3 py-2 font-medium">
                    Category
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Claim
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Source path
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium text-right">
                    Updated
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-[var(--surface)]">
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-left text-[13px] text-[var(--slate)]"
                  >
                    <p className="font-medium text-[var(--ink)] mb-1">
                      No career facts recorded
                    </p>
                    <p className="max-w-[65ch]">
                      Database schema and API health check are active. Import a
                      source JSON profile in Milestone 1 to populate verified
                      facts with provenance.
                    </p>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Right zone: Detail panel */}
        <aside
          aria-label="Entry details"
          className="bg-[var(--paper)] p-5 flex flex-col justify-between gap-6"
        >
          <div>
            <h2
              className="text-[15px] font-semibold text-[var(--ink)] mb-3"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Entry Detail
            </h2>
            <dl className="space-y-3 text-[13px]">
              <div className="border-b border-[var(--line)] pb-2.5">
                <dt className="text-[var(--slate)]">Selected record</dt>
                <dd className="mt-0.5 text-[var(--ink)]">None selected</dd>
              </div>
              <div className="border-b border-[var(--line)] pb-2.5">
                <dt className="text-[var(--slate)]">Provenance</dt>
                <dd
                  className="mt-0.5 text-[12px] text-[var(--slate)]"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  source_path: —
                </dd>
              </div>
              <div>
                <dt className="text-[var(--slate)]">Confidence</dt>
                <dd className="mt-0.5 text-[var(--ink)]">
                  Pending source import
                </dd>
              </div>
            </dl>
          </div>

          <div className="border-t border-[var(--line)] pt-4">
            <p className="text-[13px] text-[var(--slate)] mb-2">
              Approval gate
            </p>
            <button
              type="button"
              disabled
              className="w-full rounded border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-[13px] font-medium text-[var(--slate)] opacity-60 cursor-not-allowed"
            >
              Select an entry to verify
            </button>
          </div>
        </aside>
      </main>

      {/* Bottom status bar */}
      <footer className="border-t border-[var(--line)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-2.5 text-[12px] text-[var(--slate)]">
          <span style={{ fontFamily: "var(--font-mono)" }}>
            milestone: m0-foundation · queue: 0 · mode: local-first
          </span>
          <span>Human approval required for all external submissions</span>
        </div>
      </footer>
    </div>
  );
}
