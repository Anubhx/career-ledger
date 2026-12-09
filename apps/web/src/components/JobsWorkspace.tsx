"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { HealthBadge } from "@/components/HealthBadge";
import { OpsStatusBar } from "@/components/OpsStatusBar";
import {
  type AdapterInfo,
  type JobDetailResponse,
  type JobMatchRecord,
  type JobRecord,
  type ProfileVariant,
  fetchJobAdapters,
  fetchJobDetail,
  fetchJobMatches,
  fetchJobs,
  fetchProfiles,
  importManualJob,
  refreshJob,
  scoreJobMatch,
  updateJobStatus,
} from "@/lib/api";

const NAV_ITEMS = [
  { label: "Career", href: "/", active: false },
  { label: "Profiles", href: "/profiles", active: false },
  { label: "Studio", href: "/resumes", active: false },
  { label: "Jobs", href: "/jobs", active: true },
  { label: "Apps", href: "/apps", active: false },
];

const STATUS_OPTIONS = [
  "",
  "DISCOVERED",
  "PARSED",
  "SCORED",
  "SAVED",
  "PREPARING",
  "READY_FOR_REVIEW",
  "USER_SUBMITTED",
  "APPLIED",
  "INTERVIEW",
  "OFFER",
  "REJECTED",
  "DISMISSED",
  "EXPIRED",
  "DUPLICATE",
];

const NEXT_STEPS: Record<string, string[]> = {
  DISCOVERED: ["PARSED"],
  PARSED: ["SCORED"],
  SCORED: ["SAVED", "DISMISSED"],
  SAVED: ["PREPARING", "DISMISSED"],
  PREPARING: ["READY_FOR_REVIEW"],
  READY_FOR_REVIEW: ["USER_SUBMITTED"],
  USER_SUBMITTED: ["APPLIED"],
  APPLIED: ["INTERVIEW", "REJECTED", "WITHDRAWN", "OFFER"],
  INTERVIEW: ["REJECTED", "WITHDRAWN", "OFFER"],
};

const ACTION_LABELS: Record<string, string> = {
  PARSED: "Mark parsed",
  SCORED: "Mark scored",
  SAVED: "Save job",
  DISMISSED: "Dismiss",
  PREPARING: "Start prep",
  READY_FOR_REVIEW: "Mark ready for review",
  USER_SUBMITTED: "Mark submitted",
  APPLIED: "Mark applied",
  INTERVIEW: "Move to interview",
  REJECTED: "Mark rejected",
  WITHDRAWN: "Withdraw",
  OFFER: "Record offer",
};

export function JobsWorkspace() {
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [adapters, setAdapters] = useState<AdapterInfo[]>([]);
  const [profiles, setProfiles] = useState<ProfileVariant[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<number | null>(
    null
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<JobDetailResponse | null>(null);
  const [matchResult, setMatchResult] = useState<JobMatchRecord | null>(null);

  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showImportForm, setShowImportForm] = useState(false);

  const [url, setUrl] = useState("");
  const [company, setCompany] = useState("");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reloadJobs = useCallback(async () => {
    const list = await fetchJobs({
      status: statusFilter || undefined,
      q: searchQuery || undefined,
    });
    setJobs(list);
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchJobs({
        status: statusFilter || undefined,
        q: searchQuery || undefined,
      }),
      fetchJobAdapters(),
      fetchProfiles(),
    ])
      .then(([jList, aList, pList]) => {
        if (cancelled) return;
        setJobs(jList);
        setAdapters(aList);
        setProfiles(pList);
        if (pList[0]) setSelectedProfileId((prev) => prev ?? pList[0].id);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load Job Inbox."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    if (selectedId === null) return;
    let cancelled = false;
    Promise.all([fetchJobDetail(selectedId), fetchJobMatches(selectedId)])
      .then(([d, matches]) => {
        if (!cancelled) {
          setDetail(d);
          setMatchResult(matches[0] ?? null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load job detail."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  async function handleManualImport(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await importManualJob({
        url,
        company,
        title,
        location,
        description,
      });
      await reloadJobs();
      setSelectedId(res.job.id);
      setShowImportForm(false);
      setUrl("");
      setCompany("");
      setTitle("");
      setLocation("");
      setDescription("");
      setNotice(
        res.deduplicated
          ? `Linked as DUPLICATE of canonical job #${res.job.canonical_job_id} (${res.matched_by}).`
          : `Imported job #${res.job.id} (${res.job.status}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleTransition(nextStatus: string) {
    if (!detail) return;
    setSaving(true);
    setError(null);
    try {
      await updateJobStatus(detail.job.id, { status: nextStatus });
      await reloadJobs();
      const updated = await fetchJobDetail(detail.job.id);
      setDetail(updated);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Status transition failed."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRefresh() {
    if (!detail) return;
    setSaving(true);
    setError(null);
    try {
      await refreshJob(detail.job.id);
      await reloadJobs();
      const updated = await fetchJobDetail(detail.job.id);
      setDetail(updated);
      setNotice("Staleness refresh complete.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleScoreMatch() {
    if (!detail || selectedProfileId === null) return;
    setSaving(true);
    setError(null);
    try {
      const scored = await scoreJobMatch({
        job_id: detail.job.id,
        profile_id: selectedProfileId,
      });
      setMatchResult(scored);
      await reloadJobs();
      const updated = await fetchJobDetail(detail.job.id);
      setDetail(updated);
      setNotice("Match scored with evidence breakdown.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to score match.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--paper)] text-[var(--ink)]">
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
                <Link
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
                </Link>
              ))}
            </nav>
          </div>
          <HealthBadge />
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 lg:grid-cols-[220px_1fr_340px]">
        <aside
          aria-label="Job filters and adapters"
          className="border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--paper)] p-5 space-y-5 text-[13px]"
        >
          <h2
            className="text-[15px] font-semibold text-[var(--ink)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Filters
          </h2>

          <div>
            <label
              htmlFor="job-search"
              className="block font-medium text-[var(--ink)] mb-1"
            >
              Search
            </label>
            <input
              id="job-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Title, company, URL"
              className="w-full rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-[13px] text-[var(--ink)]"
            />
          </div>

          <div>
            <label
              htmlFor="job-status-filter"
              className="block font-medium text-[var(--ink)] mb-1"
            >
              Lifecycle status
            </label>
            <select
              id="job-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-[13px] text-[var(--ink)]"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s || "all"} value={s}>
                  {s || "All statuses"}
                </option>
              ))}
            </select>
          </div>

          <div className="border-t border-[var(--line)] pt-3 space-y-2">
            <p className="font-medium text-[var(--ink)]">Source adapters</p>
            <ul className="space-y-1.5">
              {adapters.map((a) => (
                <li
                  key={a.name}
                  className="border border-[var(--line)] bg-[var(--surface)] p-2"
                >
                  <div
                    className="text-[12px] font-medium text-[var(--ink)]"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {a.name}
                  </div>
                  <div className="text-[12px] text-[var(--review)]">
                    {a.policy_status}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <section
          aria-labelledby="jobs-heading"
          className="border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--surface)] p-5 min-w-0 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1
                id="jobs-heading"
                className="text-[24px] leading-[1.25] font-semibold text-[var(--ink)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Job Inbox
              </h1>
              <p className="text-[13px] text-[var(--slate)] mt-0.5">
                Canonical job records with provenance, deduplication, and
                lifecycle tracking.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowImportForm((prev) => !prev)}
              className="rounded bg-[var(--ledger)] px-3.5 py-2 text-[13px] font-medium text-[var(--ledger-ink)]"
            >
              {showImportForm ? "Close import form" : "Import job URL"}
            </button>
          </div>

          {error ? (
            <div
              role="alert"
              className="border border-[var(--stale)] bg-[var(--paper)] px-3 py-2 text-[13px] text-[var(--stale)]"
            >
              {error}
            </div>
          ) : null}

          {notice ? (
            <div
              role="status"
              className="border border-[var(--verified)] bg-[var(--paper)] px-3 py-2 text-[13px] text-[var(--verified)]"
            >
              {notice}
            </div>
          ) : null}

          {showImportForm ? (
            <form
              onSubmit={handleManualImport}
              className="border border-[var(--line)] bg-[var(--paper)] p-4 space-y-3 text-[13px]"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="m-url" className="block font-medium mb-1">
                    Job URL
                  </label>
                  <input
                    id="m-url"
                    type="url"
                    required
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="m-company" className="block font-medium mb-1">
                    Company
                  </label>
                  <input
                    id="m-company"
                    type="text"
                    required
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="m-title" className="block font-medium mb-1">
                    Role title
                  </label>
                  <input
                    id="m-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="m-loc" className="block font-medium mb-1">
                    Location
                  </label>
                  <input
                    id="m-loc"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Remote / City"
                    className="w-full rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="m-desc" className="block font-medium mb-1">
                  Description (untrusted data)
                </label>
                <textarea
                  id="m-desc"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded border border-[var(--line)] bg-[var(--surface)] p-2"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="rounded border border-[var(--ledger)] bg-[var(--surface)] px-3 py-1.5 font-medium text-[var(--ledger)]"
              >
                {saving ? "Importing..." : "Save to Job Inbox"}
              </button>
            </form>
          ) : null}

          <div className="overflow-x-auto border border-[var(--line)]">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--paper)] text-[var(--ink)]">
                  <th scope="col" className="px-3 py-2 font-medium">
                    Role & Company
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Location
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Source
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium text-right">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-[var(--slate)]">
                      Loading jobs...
                    </td>
                  </tr>
                ) : jobs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-[var(--slate)]">
                      <p className="font-medium text-[var(--ink)] mb-1">
                        No jobs in inbox
                      </p>
                      <p>
                        Click &ldquo;Import job URL&rdquo; to add a role
                        manually with zero platform integration.
                      </p>
                    </td>
                  </tr>
                ) : (
                  jobs.map((job, idx) => {
                    const selected = job.id === selectedId;
                    const isZebra = idx % 2 === 1;
                    return (
                      <tr
                        key={job.id}
                        onClick={() => setSelectedId(job.id)}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedId(job.id);
                          }
                        }}
                        className={
                          selected
                            ? "cursor-pointer border-b border-[var(--line)] bg-[var(--paper)] ring-1 ring-inset ring-[var(--ledger)]"
                            : isZebra
                              ? "cursor-pointer border-b border-[var(--line)] bg-[var(--paper)]"
                              : "cursor-pointer border-b border-[var(--line)] bg-[var(--surface)]"
                        }
                      >
                        <td className="px-3 py-2 align-top">
                          <div className="font-medium text-[var(--ink)]">
                            {job.title}
                          </div>
                          <div className="text-[12px] text-[var(--slate)]">
                            {job.company}
                          </div>
                        </td>
                        <td className="px-3 py-2 align-top text-[var(--ink)]">
                          {job.location || "—"}
                        </td>
                        <td
                          className="px-3 py-2 align-top text-[12px] text-[var(--slate)]"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {job.source}
                        </td>
                        <td className="px-3 py-2 align-top text-right font-medium text-[var(--ink)] whitespace-nowrap">
                          {job.status}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside
          aria-label="Job details"
          className="bg-[var(--paper)] p-5 space-y-4 text-[13px]"
        >
          <h2
            className="text-[15px] font-semibold text-[var(--ink)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Job Detail
          </h2>

          {!detail ? (
            <p className="text-[var(--slate)]">
              Select a job row to inspect canonical provenance, linked
              duplicates, staleness, and lifecycle transitions.
            </p>
          ) : (
            <div className="space-y-4">
              <dl className="space-y-2 border-b border-[var(--line)] pb-3">
                <div>
                  <dt className="text-[var(--slate)]">Status</dt>
                  <dd className="mt-0.5 font-medium text-[var(--ink)]">
                    {detail.job.status}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--slate)]">Canonical URL</dt>
                  <dd
                    className="mt-0.5 text-[11px] text-[var(--slate)] break-all"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {detail.job.canonical_url}
                  </dd>
                </div>
                {detail.canonical_job ? (
                  <div>
                    <dt className="text-[var(--slate)]">Duplicate of</dt>
                    <dd className="mt-0.5 text-[var(--review)]">
                      #{detail.canonical_job.id} {detail.canonical_job.title}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <div className="space-y-2 border-b border-[var(--line)] pb-3">
                <p className="font-medium text-[var(--ink)]">
                  Lifecycle actions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(NEXT_STEPS[detail.job.status] ?? []).map((next) => (
                    <button
                      key={next}
                      type="button"
                      disabled={saving}
                      onClick={() => handleTransition(next)}
                      className="rounded border border-[var(--ledger)] bg-[var(--surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--ledger)]"
                    >
                      {ACTION_LABELS[next] ?? next}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleRefresh}
                    className="rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[12px] text-[var(--ink)]"
                  >
                    Refresh staleness
                  </button>
                </div>
              </div>

              {detail.duplicates.length > 0 ? (
                <div className="space-y-1.5 border-b border-[var(--line)] pb-3">
                  <p className="font-medium text-[var(--ink)]">
                    Linked duplicate sources ({detail.duplicates.length})
                  </p>
                  <ul className="space-y-1">
                    {detail.duplicates.map((dup) => (
                      <li
                        key={dup.id}
                        className="border border-[var(--line)] bg-[var(--surface)] p-2 text-[12px]"
                      >
                        #{dup.id} · {dup.source} · {dup.status_reason}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Explainable Match Scoring */}
              <div className="space-y-3">
                <p className="font-medium text-[var(--ink)]">
                  Explainable match
                </p>
                <div className="flex gap-2">
                  <select
                    aria-label="Profile variant for scoring"
                    value={selectedProfileId ?? ""}
                    onChange={(e) =>
                      setSelectedProfileId(Number(e.target.value))
                    }
                    className="flex-1 rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[12px] text-[var(--ink)]"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={saving || selectedProfileId === null}
                    onClick={handleScoreMatch}
                    className="rounded border border-[var(--ledger)] bg-[var(--surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--ledger)]"
                  >
                    Score match
                  </button>
                </div>

                {matchResult ? (
                  <div className="space-y-3 border border-[var(--line)] bg-[var(--surface)] p-3">
                    <div className="flex items-baseline justify-between gap-2 border-b border-[var(--line)] pb-2">
                      <div>
                        <span
                          className="text-[24px] font-semibold text-[var(--ink)]"
                          style={{ fontFamily: "var(--font-display)" }}
                        >
                          {matchResult.score}
                        </span>
                        <span className="text-[12px] text-[var(--slate)]">
                          {" "}
                          / 100
                        </span>
                      </div>
                      <span className="text-[12px] text-[var(--slate)]">
                        {matchResult.confidence_label} confidence (
                        {matchResult.confidence}%)
                      </span>
                    </div>

                    <div className="space-y-1">
                      <p
                        className={
                          matchResult.eligible
                            ? "font-medium text-[var(--verified)]"
                            : "font-medium text-[var(--stale)]"
                        }
                      >
                        {matchResult.eligible
                          ? "Eligibility gates: Passed"
                          : "Eligibility gates: Disqualified"}
                      </p>
                      <ul className="space-y-1 text-[12px] text-[var(--slate)]">
                        {matchResult.explanation.gates.map((g) => (
                          <li key={g.gate}>
                            {g.passed ? "Pass" : "Fail"} · {g.gate}: {g.reason}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {matchResult.explanation.matched_evidence.length > 0 ? (
                      <div className="space-y-1 border-t border-[var(--line)] pt-2">
                        <p className="font-medium text-[var(--ink)]">
                          Matched evidence
                        </p>
                        <ul className="space-y-1 text-[12px]">
                          {matchResult.explanation.matched_evidence.map(
                            (ev, idx) => (
                              <li key={`${ev.fact_id}-${idx}`}>
                                <span className="text-[var(--ink)]">
                                  {ev.matched_term}: {ev.value}
                                </span>{" "}
                                <span
                                  className="text-[11px] text-[var(--slate)]"
                                  style={{ fontFamily: "var(--font-mono)" }}
                                >
                                  [fact #{ev.fact_id}]
                                </span>
                              </li>
                            )
                          )}
                        </ul>
                      </div>
                    ) : null}

                    {matchResult.explanation.missing_requirements.length > 0 ? (
                      <div className="space-y-1 border-t border-[var(--line)] pt-2">
                        <p className="font-medium text-[var(--review)]">
                          Missing requirements
                        </p>
                        <p className="text-[12px] text-[var(--slate)]">
                          {matchResult.explanation.missing_requirements.join(
                            ", "
                          )}
                        </p>
                      </div>
                    ) : null}

                    {matchResult.explanation.assumptions.length > 0 ? (
                      <div className="space-y-1 border-t border-[var(--line)] pt-2">
                        <p className="font-medium text-[var(--ink)]">
                          Assumptions
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5 text-[12px] text-[var(--slate)]">
                          {matchResult.explanation.assumptions.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </aside>
      </main>

      <OpsStatusBar rightLabel="All scraped job descriptions treated as untrusted data" />
    </div>
  );
}
