"use client";

import { useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { HeroKpiRow } from "@/components/HeroKpiRow";
import { MobileDetailSheet } from "@/components/MobileSheets";
import {
  type ProfileVariant,
  type ResumeGenerateResponse,
  type ResumeRecord,
  fetchProfiles,
  fetchResumes,
  generateResume,
  getResumeDownloadUrl,
} from "@/lib/api";

export function ResumeStudioWorkspace() {
  const [variants, setVariants] = useState<ProfileVariant[]>([]);
  const [history, setHistory] = useState<ResumeRecord[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(
    null
  );
  const [companyName, setCompanyName] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [includeDocx, setIncludeDocx] = useState(true);
  const [includePdf, setIncludePdf] = useState(true);
  const [useAiRewrite, setUseAiRewrite] = useState(true);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ResumeGenerateResponse | null>(null);
  const [validationSheetOpen, setValidationSheetOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchProfiles(), fetchResumes()])
      .then(([vList, rList]) => {
        if (cancelled) return;
        setVariants(vList);
        setHistory(rList);
        if (vList[0]) {
          setSelectedVariantId(vList[0].id);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load Resume Studio."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (selectedVariantId === null) return;
    const formats: ("docx" | "pdf")[] = [];
    if (includeDocx) formats.push("docx");
    if (includePdf) formats.push("pdf");
    if (formats.length === 0) {
      setError("Select at least one export format (DOCX or PDF).");
      return;
    }

    setGenerating(true);
    setError(null);
    try {
      const res = await generateResume({
        variant_id: selectedVariantId,
        job_description: jobDescription,
        company_name: companyName.trim() || undefined,
        formats,
        use_ai_rewrite: useAiRewrite,
      });
      setResult(res);
      const updatedHistory = await fetchResumes();
      setHistory(updatedHistory);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Resume generation failed."
      );
    } finally {
      setGenerating(false);
    }
  }

  const validationContent = !result ? (
    <p className="text-[15px] lg:text-[13px] text-[var(--slate)]">
      Paste a job description and generate a resume to inspect deterministic
      claim validation, PDF text extraction, and file checksums.
    </p>
  ) : (
    <div className="space-y-4 text-[15px] lg:text-[13px]">
      <dl className="space-y-2.5 border-b border-[var(--line)] pb-3">
        <div>
          <dt className="text-[var(--slate)]">Claim validator</dt>
          <dd
            className={
              result.validation.passed
                ? "mt-0.5 font-medium text-[var(--verified)]"
                : "mt-0.5 font-medium text-[var(--stale)]"
            }
          >
            {result.validation.passed
              ? `Passed (${result.validation.checked_claims} claims checked)`
              : "Failed"}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--slate)]">Model engine</dt>
          <dd
            className="mt-0.5 text-[12px] text-[var(--ink)]"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {result.resumes[0]?.model_used ?? "deterministic"}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--slate)]">Traced career_facts</dt>
          <dd className="mt-1">
            <details className="border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1.5">
              <summary className="cursor-pointer min-h-[44px] lg:min-h-0 flex items-center text-[13px] lg:text-[12px] font-medium text-[var(--ledger)]">
                View traced facts ({result.validation.traced_fact_ids.length})
              </summary>
              <div
                className="mt-1.5 text-[11px] text-[var(--slate)] break-words"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                [{result.validation.traced_fact_ids.join(", ")}]
              </div>
            </details>
          </dd>
        </div>
        {result.pdf_check ? (
          <div>
            <dt className="text-[var(--slate)]">PDF text extraction</dt>
            <dd
              className={
                result.pdf_check.passed
                  ? "mt-0.5 font-medium text-[var(--verified)]"
                  : "mt-0.5 font-medium text-[var(--stale)]"
              }
            >
              {result.pdf_check.passed
                ? `Passed (${result.pdf_check.page_count ?? 1} page · ${result.pdf_check.extracted_char_count} chars)`
                : `Failed (${result.pdf_check.page_count ?? "?"} pages · Missing: ${result.pdf_check.missing_tokens.join(", ")})`}
            </dd>
          </div>
        ) : null}
      </dl>

      <div className="space-y-2">
        <p className="font-medium text-[var(--ink)]">Generated files</p>
        {result.resumes.map((r) => (
          <div
            key={r.id}
            className="border border-[var(--line)] bg-[var(--surface)] p-2.5 space-y-1"
          >
            <div className="flex items-center justify-between">
              <span className="font-medium uppercase text-[12px]">
                {r.format} · v{r.version}
              </span>
              <a
                href={getResumeDownloadUrl(r.id)}
                className="min-h-[44px] lg:min-h-0 inline-flex items-center text-[13px] lg:text-[12px] font-medium text-[var(--ledger)] underline"
              >
                Download
              </a>
            </div>
            <div
              className="text-[11px] text-[var(--slate)] break-all"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {r.file_path}
            </div>
            <div
              className="text-[11px] text-[var(--slate)] break-all"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              sha256: {r.checksum.slice(0, 16)}...
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <AppShell
      activeNav="studio"
      footerLabel="Every claim traced to user_verified career_facts"
    >
      {/* Three-zone workspace */}
      <main className="grid flex-1 grid-cols-1 sm:grid-cols-[195px_1fr] lg:grid-cols-[220px_1fr_320px]">
        {/* Left zone: Configuration & History */}
        <aside
          aria-label="Generation options"
          className="border-b sm:border-b-0 sm:border-r border-[var(--line)] bg-[var(--paper)] p-4 lg:p-5 space-y-5 text-[15px] sm:text-[13px]"
        >
          <h2
            className="text-[15px] font-semibold text-[var(--ink)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Configuration
          </h2>

          <div>
            <label
              htmlFor="studio-variant"
              className="block font-medium text-[var(--ink)] mb-1"
            >
              Role profile
            </label>
            <select
              id="studio-variant"
              value={selectedVariantId ?? ""}
              onChange={(e) => setSelectedVariantId(Number(e.target.value))}
              className="w-full min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-[15px] sm:text-[13px] text-[var(--ink)]"
            >
              {variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} (v{v.version})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="studio-company"
              className="block font-medium text-[var(--ink)] mb-1"
            >
              Target company (optional)
            </label>
            <input
              id="studio-company"
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Acme"
              className="w-full min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-[15px] sm:text-[13px] text-[var(--ink)]"
            />
          </div>

          <div className="space-y-1">
            <p className="font-medium text-[var(--ink)]">Export formats</p>
            <label className="min-h-[44px] lg:min-h-0 flex items-center gap-2 text-[var(--ink)]">
              <input
                type="checkbox"
                checked={includeDocx}
                onChange={(e) => setIncludeDocx(e.target.checked)}
                className="h-4 w-4"
              />
              DOCX (ATS one-column)
            </label>
            <label className="min-h-[44px] lg:min-h-0 flex items-center gap-2 text-[var(--ink)]">
              <input
                type="checkbox"
                checked={includePdf}
                onChange={(e) => setIncludePdf(e.target.checked)}
                className="h-4 w-4"
              />
              PDF (selectable text)
            </label>
          </div>

          <div className="border-t border-[var(--line)] pt-3">
            <label className="min-h-[44px] lg:min-h-0 flex items-center gap-2 text-[var(--ink)]">
              <input
                type="checkbox"
                checked={useAiRewrite}
                onChange={(e) => setUseAiRewrite(e.target.checked)}
                className="h-4 w-4"
              />
              Controlled AI tailoring (Gemini / Ollama)
            </label>
            <p className="mt-1 text-[12px] text-[var(--slate)]">
              Selects top 3 projects and tightens bullets from verified facts
              only; deterministic validator blocks any invented date or metric.
            </p>
          </div>

          <div className="border-t border-[var(--line)] pt-3 space-y-2">
            <p className="font-medium text-[var(--ink)]">Recent exports</p>
            {history.length === 0 ? (
              <p className="text-[12px] text-[var(--slate)]">
                No resumes generated yet.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {history.slice(0, 8).map((item) => (
                  <li
                    key={item.id}
                    className="border border-[var(--line)] bg-[var(--surface)] p-2 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[var(--ink)] uppercase text-[11px]">
                        {item.format} · v{item.version}
                      </span>
                      <a
                        href={getResumeDownloadUrl(item.id)}
                        className="text-[12px] font-medium text-[var(--ledger)] underline"
                      >
                        Download
                      </a>
                    </div>
                    <div
                      className="text-[11px] text-[var(--slate)] truncate"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {item.checksum.slice(0, 12)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Center zone: JD Input & Provenance-grounded Plan Preview */}
        <section
          aria-labelledby="studio-heading"
          className="border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--surface)] p-5 min-w-0 space-y-5"
        >
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <h1
                  id="studio-heading"
                  className="text-[24px] leading-[1.25] font-semibold text-[var(--ink)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Resume Studio
                </h1>
                <p className="text-[13px] text-[var(--slate)] mt-0.5 max-w-[70ch]">
                  Generate ATS-safe DOCX and PDF resumes strictly from verified
                  Career Library facts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setValidationSheetOpen(true)}
                  className="lg:hidden min-h-[44px] rounded border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[15px] sm:text-[13px] font-medium text-[var(--ink)]"
                >
                  Claim Validation
                </button>
                <button
                  type="submit"
                  disabled={
                    generating ||
                    selectedVariantId === null ||
                    jobDescription.trim().length < 10
                  }
                  className="min-h-[44px] lg:min-h-0 rounded bg-[var(--ledger)] px-3.5 py-2 text-[15px] sm:text-[13px] font-medium text-[var(--ledger-ink)] disabled:opacity-50"
                >
                  {generating ? "Generating..." : "Generate resume"}
                </button>
              </div>
            </div>

            <HeroKpiRow
              items={[
                {
                  label: "Claims checked",
                  value: result ? result.validation.checked_claims : 0,
                },
                {
                  label: "PDF pages",
                  value: result?.pdf_check ? result.pdf_check.page_count ?? 1 : "—",
                },
                {
                  label: "Projects selected",
                  value: result ? result.plan.projects.length : 0,
                },
                {
                  label: "Total exports",
                  value: history.length,
                },
              ]}
            />

            {error ? (
              <div
                role="alert"
                className="border border-[var(--stale)] bg-[var(--paper)] px-3 py-2 text-[13px] text-[var(--stale)]"
              >
                {error}
              </div>
            ) : null}

            <div className="text-[13px]">
              <label
                htmlFor="jd-input"
                className="block font-medium text-[var(--ink)] mb-1"
              >
                Target job description (untrusted data — parsed only)
              </label>
              <textarea
                id="jd-input"
                rows={7}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste job title, responsibilities, and requirements..."
                className="w-full rounded border border-[var(--line)] bg-[var(--surface)] p-2.5 text-[13px] text-[var(--ink)]"
              />
            </div>
          </form>

          {result ? (
            <div className="space-y-4 border-t border-[var(--line)] pt-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  className="text-[18px] font-semibold text-[var(--ink)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Structured Resume Plan
                </h2>
                <span className="text-[12px] text-[var(--slate)]">
                  Parsed role: {result.parsed_jd.title ?? "Unspecified"}
                </span>
              </div>

              <div className="border border-[var(--line)] bg-[var(--paper)] p-4 space-y-4 text-[13px]">
                <div>
                  <div className="text-[16px] font-semibold text-[var(--ink)]">
                    {result.plan.header.name}
                  </div>
                  <div className="text-[12px] text-[var(--slate)]">
                    {[
                      result.plan.header.location,
                      result.plan.header.email,
                      result.plan.header.linkedin,
                    ]
                      .filter(Boolean)
                      .join(" | ")}
                  </div>
                </div>

                {result.plan.summary ? (
                  <div>
                    <p className="font-semibold text-[var(--ink)] mb-1">
                      Summary
                    </p>
                    <p className="text-[var(--ink)]">
                      {result.plan.summary.text}
                    </p>
                    <p
                      className="text-[11px] text-[var(--slate)] mt-0.5"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      facts: [{result.plan.summary.source_fact_ids.join(", ")}]
                    </p>
                  </div>
                ) : null}

                {result.plan.skills.length > 0 ? (
                  <div>
                    <p className="font-semibold text-[var(--ink)] mb-1">
                      Skills
                    </p>
                    <p className="text-[var(--ink)]">
                      {result.plan.skills.map((s) => s.text).join(", ")}
                    </p>
                  </div>
                ) : null}

                {result.plan.experience.length > 0 ? (
                  <div className="space-y-3">
                    <p className="font-semibold text-[var(--ink)]">
                      Experience
                    </p>
                    {result.plan.experience.map((exp, i) => (
                      <div key={`${exp.company}-${i}`} className="space-y-1">
                        <div className="font-medium text-[var(--ink)]">
                          {exp.role} — {exp.company}{" "}
                          <span className="text-[12px] font-normal text-[var(--slate)]">
                            {[exp.start_date, exp.end_date]
                              .filter(Boolean)
                              .join(" - ")}
                          </span>
                        </div>
                        <ul className="list-disc pl-5 space-y-1">
                          {exp.bullets.map((b, bi) => (
                            <li key={bi} className="text-[var(--ink)]">
                              <span>{b.text}</span>{" "}
                              <span
                                className="text-[11px] text-[var(--slate)]"
                                style={{ fontFamily: "var(--font-mono)" }}
                              >
                                [fact #{b.source_fact_ids.join(",")}]
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>

        {/* Right zone: Validation & Provenance (desktop only) */}
        <aside
          aria-label="Validation and provenance"
          className="hidden lg:block bg-[var(--surface)] border-l border-[var(--line)] p-5 space-y-4 text-[13px]"
          style={{ boxShadow: "var(--shadow-sm)" }}
        >
          <h2
            className="text-[15px] font-semibold text-[var(--ink)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Claim Validation
          </h2>
          {validationContent}
        </aside>
      </main>

      <MobileDetailSheet
        open={validationSheetOpen}
        title="Claim Validation"
        backLabel="Resume Studio"
        onClose={() => setValidationSheetOpen(false)}
      >
        {validationContent}
      </MobileDetailSheet>
    </AppShell>
  );
}
