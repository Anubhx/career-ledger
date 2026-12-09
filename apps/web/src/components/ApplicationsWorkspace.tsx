"use client";

import { useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { HeroKpiRow } from "@/components/HeroKpiRow";
import { MobileDetailSheet } from "@/components/MobileSheets";
import {
  type AnswerFieldClass,
  type ApplicationAnswerRecord,
  type ApplicationRecord,
  type JobRecord,
  type ResumeRecord,
  approveApplication,
  createApplicationPacket,
  fetchApplications,
  fetchJobs,
  fetchResumes,
  markApplicationSubmitted,
  updateApplicationAnswer,
} from "@/lib/api";

const FIELD_CLASS_NOTICE: Record<AnswerFieldClass, string> = {
  screening_question: "Evidence-backed draft — verify before approval",
  salary_notice: "Salary / notice period — user-entered only, never inferred",
  legal_declaration:
    "Work auth / legal declaration — always ask, never auto-filled",
  demographic: "Demographic question — always ask, never auto-filled",
};

export function ApplicationsWorkspace() {
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<number | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);

  const [newJobId, setNewJobId] = useState<number | null>(null);
  const [newResumeId, setNewResumeId] = useState<number | null>(null);
  const [questionsText, setQuestionsText] = useState(
    "Describe your relevant experience.\nWhat is your expected salary?\nAre you authorized to work in this location?"
  );
  const [draftEdits, setDraftEdits] = useState<Record<number, string>>({});
  const [confirmationRef, setConfirmationRef] = useState("");

  const [saving, setSaving] = useState(false);
  const [gateSheetOpen, setGateSheetOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchApplications(), fetchJobs(), fetchResumes()])
      .then(([aList, jList, rList]) => {
        if (cancelled) return;
        setApps(aList);
        setJobs(jList);
        setResumes(rList);
        if (aList[0]) setSelectedAppId(aList[0].id);
        if (jList[0]) setNewJobId(jList[0].id);
        if (rList[0]) setNewResumeId(rList[0].id);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load Application Desk."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeApp = apps.find((a) => a.id === selectedAppId) ?? null;

  function syncAppInList(updated: ApplicationRecord) {
    setApps((prev) => {
      const exists = prev.some((a) => a.id === updated.id);
      if (exists) return prev.map((a) => (a.id === updated.id ? updated : a));
      return [updated, ...prev];
    });
  }

  async function handleCreatePacket(e: React.FormEvent) {
    e.preventDefault();
    if (newJobId === null) return;
    const questions = questionsText
      .split("\n")
      .map((q) => q.trim())
      .filter(Boolean)
      .map((question) => ({ question }));
    if (questions.length === 0) return;

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createApplicationPacket({
        job_id: newJobId,
        resume_id: newResumeId,
        questions,
      });
      syncAppInList(created);
      setSelectedAppId(created.id);
      setShowNewForm(false);
      setNotice(`Drafted application packet #${created.id}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to draft packet."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAnswer(
    ans: ApplicationAnswerRecord,
    nextApproved?: boolean
  ) {
    if (!activeApp) return;
    const text = draftEdits[ans.id] ?? ans.answer;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateApplicationAnswer(activeApp.id, ans.id, {
        answer: text,
        user_approved: nextApproved ?? ans.user_approved,
      });
      syncAppInList(updated);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update answer."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleApprovalGate() {
    if (!activeApp) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await approveApplication(activeApp.id);
      syncAppInList(updated);
      setNotice(
        "Application approved and marked READY_FOR_REVIEW. Ready for manual submission."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Approval gate check failed."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkSubmitted(e: React.FormEvent) {
    e.preventDefault();
    if (!activeApp || !confirmationRef.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await markApplicationSubmitted(
        activeApp.id,
        confirmationRef.trim()
      );
      syncAppInList(updated);
      setConfirmationRef("");
      setNotice("Recorded manual submission confirmation.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to record submission."
      );
    } finally {
      setSaving(false);
    }
  }

  const approvedCount = activeApp
    ? activeApp.answers.filter((a) => a.user_approved && a.answer.trim()).length
    : 0;

  const totalAnswers = activeApp ? activeApp.answers.length : 0;
  const pendingCount = Math.max(0, totalAnswers - approvedCount);

  const approvalGateContent = !activeApp ? (
    <p className="text-[15px] lg:text-[13px] text-[var(--slate)]">
      Select an application packet to review readiness and trigger the explicit
      approval checkpoint.
    </p>
  ) : (
    <div className="space-y-4 text-[15px] lg:text-[13px]">
      <dl className="space-y-2 border-b border-[var(--line)] pb-3">
        <div>
          <dt className="text-[var(--slate)]">Packet status</dt>
          <dd className="mt-0.5 font-medium text-[var(--ink)]">
            {activeApp.status}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--slate)]">Answers approved</dt>
          <dd className="mt-0.5 font-medium text-[var(--ink)]">
            {approvedCount} of {activeApp.answers.length}
          </dd>
        </div>
        {activeApp.confirmation_ref ? (
          <div>
            <dt className="text-[var(--slate)]">Confirmation ref</dt>
            <dd
              className="mt-0.5 text-[12px] text-[var(--verified)]"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {activeApp.confirmation_ref}
            </dd>
          </div>
        ) : null}
      </dl>

      {/* Distinct, deliberate Approval Gate control */}
      <div className="border-2 border-[var(--ledger)] bg-[var(--surface)] p-4 space-y-3">
        <p className="font-semibold text-[var(--ink)]">
          Human approval checkpoint
        </p>
        <p className="text-[13px] lg:text-[12px] text-[var(--slate)]">
          All screening, salary, legal, and demographic answers must be
          individually approved before this packet is marked ready for manual
          submission.
        </p>
        <button
          type="button"
          disabled={
            saving ||
            !activeApp.all_answers_approved ||
            activeApp.status === "USER_SUBMITTED"
          }
          onClick={handleApprovalGate}
          className="w-full min-h-[48px] rounded border-2 border-[var(--ledger)] bg-[var(--ledger)] px-4 py-3 text-[15px] lg:text-[14px] font-semibold text-[var(--ledger-ink)] disabled:opacity-45"
        >
          Approve application
        </button>
      </div>

      {activeApp.status === "READY_FOR_REVIEW" ? (
        <form
          onSubmit={handleMarkSubmitted}
          className="border border-[var(--line)] bg-[var(--surface)] p-3 space-y-2"
        >
          <label
            htmlFor="conf-ref"
            className="block font-medium text-[var(--ink)]"
          >
            Record manual submission reference
          </label>
          <input
            id="conf-ref"
            type="text"
            required
            value={confirmationRef}
            onChange={(e) => setConfirmationRef(e.target.value)}
            placeholder="Confirmation ID or email ref"
            className="w-full min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1.5 text-[15px] lg:text-[13px]"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] lg:min-h-0 rounded border border-[var(--verified)] bg-[var(--surface)] px-3 py-1.5 text-[13px] lg:text-[12px] font-medium text-[var(--verified)]"
          >
            Confirm submitted
          </button>
        </form>
      ) : null}
    </div>
  );

  return (
    <AppShell
      activeNav="apps"
      footerLabel="No automated final submission without explicit approval"
    >
      <main className="grid flex-1 grid-cols-1 sm:grid-cols-[195px_1fr] lg:grid-cols-[220px_1fr_320px]">
        {/* Left zone: Application packets */}
        <aside
          aria-label="Application packets"
          className="border-b sm:border-b-0 sm:border-r border-[var(--line)] bg-[var(--paper)] p-4 lg:p-5 space-y-4 text-[15px] sm:text-[13px]"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              className="text-[15px] font-semibold text-[var(--ink)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Packets
            </h2>
            <button
              type="button"
              onClick={() => setShowNewForm((prev) => !prev)}
              className="min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] font-medium text-[var(--ink)] hover:border-[var(--ledger)]"
            >
              {showNewForm ? "Close" : "New packet"}
            </button>
          </div>

          <ul className="space-y-1.5">
            {apps.map((app) => {
              const active = app.id === selectedAppId;
              const job = jobs.find((j) => j.id === app.job_id);
              return (
                <li key={app.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedAppId(app.id)}
                    className={
                      active
                        ? "w-full min-h-[44px] text-left rounded border border-[var(--ledger)] bg-[var(--surface)] px-2.5 py-2"
                        : "w-full min-h-[44px] text-left rounded border border-transparent px-2.5 py-2 hover:bg-[var(--surface)]"
                    }
                  >
                    <div className="font-medium text-[var(--ink)] truncate">
                      {job ? `${job.title} — ${job.company}` : `Job #${app.job_id}`}
                    </div>
                    <div className="text-[11px] text-[var(--slate)] mt-0.5">
                      {app.status} · {app.answers.filter((a) => a.user_approved).length}/{app.answers.length} approved
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Center zone: Review answers & evidence */}
        <section
          aria-labelledby="apps-heading"
          className="border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--surface)] p-5 min-w-0 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
            <div>
              <h1
                id="apps-heading"
                className="text-[24px] leading-[1.25] font-semibold text-[var(--ink)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Application Desk
              </h1>
              <p className="text-[15px] sm:text-[13px] text-[var(--slate)] mt-0.5 max-w-[70ch]">
                Review evidence-grounded drafts, enter sensitive fields
                directly, and approve every answer before marking the packet
                ready.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGateSheetOpen(true)}
              className="lg:hidden min-h-[44px] rounded border-2 border-[var(--ledger)] bg-[var(--surface)] px-3.5 py-2 text-[15px] sm:text-[13px] font-semibold text-[var(--ledger)]"
            >
              Approval Gate ({approvedCount}/{totalAnswers})
            </button>
          </div>

          <HeroKpiRow
            items={[
              { label: "Application packets", value: apps.length },
              {
                label: "Answers approved",
                value: activeApp ? `${approvedCount} / ${totalAnswers}` : "—",
              },
              { label: "Pending approval", value: pendingCount },
              {
                label: "Packet status",
                value: activeApp
                  ? activeApp.status
                      .replace(/_/g, " ")
                      .toLowerCase()
                      .replace(/^\w/, (c) => c.toUpperCase())
                  : "—",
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

          {notice ? (
            <div
              role="status"
              className="border border-[var(--verified)] bg-[var(--paper)] px-3 py-2 text-[13px] text-[var(--verified)]"
            >
              {notice}
            </div>
          ) : null}

          {showNewForm ? (
            <form
              onSubmit={handleCreatePacket}
              className="border border-[var(--line)] bg-[var(--paper)] p-4 space-y-3 text-[13px]"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="app-job" className="block font-medium mb-1">
                    Target job
                  </label>
                  <select
                    id="app-job"
                    value={newJobId ?? ""}
                    onChange={(e) => setNewJobId(Number(e.target.value))}
                    className="w-full rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5"
                  >
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title} — {j.company}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="app-resume"
                    className="block font-medium mb-1"
                  >
                    Approved resume (optional)
                  </label>
                  <select
                    id="app-resume"
                    value={newResumeId ?? ""}
                    onChange={(e) =>
                      setNewResumeId(
                        e.target.value ? Number(e.target.value) : null
                      )
                    }
                    className="w-full rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5"
                  >
                    <option value="">None attached</option>
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        #{r.id} · {r.format.toUpperCase()} v{r.version}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="app-qs" className="block font-medium mb-1">
                  Application questions (one per line)
                </label>
                <textarea
                  id="app-qs"
                  rows={4}
                  value={questionsText}
                  onChange={(e) => setQuestionsText(e.target.value)}
                  className="w-full rounded border border-[var(--line)] bg-[var(--surface)] p-2"
                />
              </div>
              <button
                type="submit"
                disabled={saving || newJobId === null}
                className="rounded bg-[var(--ledger)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--ledger-ink)]"
              >
                {saving ? "Drafting..." : "Create packet"}
              </button>
            </form>
          ) : null}

          {!activeApp ? (
            <p className="text-[13px] text-[var(--slate)]">
              Select a packet or click &ldquo;New packet&rdquo; to draft
              screening answers.
            </p>
          ) : (
            <div className="space-y-4">
              {activeApp.answers.map((ans) => {
                const value = draftEdits[ans.id] ?? ans.answer;
                const isSensitive = ans.field_class !== "screening_question";
                return (
                  <div
                    key={ans.id}
                    className="border border-[var(--line)] bg-[var(--paper)] p-4 space-y-2.5 text-[13px]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-[var(--ink)]">
                          {ans.question}
                        </p>
                        <p
                          className={
                            isSensitive
                              ? "text-[12px] font-medium text-[var(--review)]"
                              : "text-[12px] text-[var(--slate)]"
                          }
                        >
                          {FIELD_CLASS_NOTICE[ans.field_class]}
                        </p>
                      </div>
                      <span
                        className={
                          ans.user_approved
                            ? "text-[12px] font-medium text-[var(--verified)]"
                            : "text-[12px] font-medium text-[var(--review)]"
                        }
                      >
                        {ans.user_approved ? "Approved" : "Needs approval"}
                      </span>
                    </div>

                    <textarea
                      aria-label={`Answer for ${ans.question}`}
                      rows={3}
                      value={value}
                      placeholder={
                        isSensitive
                          ? "Enter your own response directly (never inferred)..."
                          : "Edit drafted answer..."
                      }
                      onChange={(e) =>
                        setDraftEdits((prev) => ({
                          ...prev,
                          [ans.id]: e.target.value,
                        }))
                      }
                      className="w-full rounded border border-[var(--line)] bg-[var(--surface)] p-2 text-[13px] text-[var(--ink)]"
                    />

                    {ans.evidence_refs.length > 0 ? (
                      <div className="text-[12px] text-[var(--slate)] space-y-0.5">
                        <p className="font-medium text-[var(--ink)]">
                          Evidence references:
                        </p>
                        {ans.evidence_refs.map((ref) => (
                          <div
                            key={ref.fact_id}
                            style={{ fontFamily: "var(--font-mono)" }}
                            className="text-[11px]"
                          >
                            [fact #{ref.fact_id}] {ref.canonical_key} (
                            {ref.source_path})
                          </div>
                        ))}
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSaveAnswer(ans, false)}
                        className="min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] text-[var(--ink)]"
                      >
                        Save draft
                      </button>
                      <button
                        type="button"
                        disabled={saving || !value.trim()}
                        onClick={() =>
                          handleSaveAnswer(ans, !ans.user_approved)
                        }
                        className={
                          ans.user_approved
                            ? "min-h-[44px] lg:min-h-0 rounded border border-[var(--verified)] bg-[var(--surface)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] font-medium text-[var(--verified)]"
                            : "min-h-[44px] lg:min-h-0 rounded border border-[var(--ledger)] bg-[var(--surface)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] font-medium text-[var(--ledger)] disabled:opacity-40"
                        }
                      >
                        {ans.user_approved
                          ? "Revoke approval"
                          : "Approve answer"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right zone: Deliberate Approval Gate (desktop only) */}
        <aside
          aria-label="Approval gate"
          className="hidden lg:flex bg-[var(--surface)] border-l border-[var(--line)] p-5 flex-col justify-between gap-6 text-[13px]"
          style={{ boxShadow: "var(--shadow-sm)" }}
        >
          <div className="space-y-4">
            <h2
              className="text-[15px] font-semibold text-[var(--ink)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Approval Gate
            </h2>
            {approvalGateContent}
          </div>
        </aside>
      </main>

      <MobileDetailSheet
        open={gateSheetOpen}
        title="Approval Gate"
        backLabel="Application Desk"
        onClose={() => setGateSheetOpen(false)}
      >
        {approvalGateContent}
      </MobileDetailSheet>
    </AppShell>
  );
}
