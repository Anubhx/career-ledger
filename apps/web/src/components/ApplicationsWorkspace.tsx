"use client";

import { MotionConfig } from "framer-motion";
import { Plus, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { AnswerCard } from "@/components/apps/AnswerCard";
import { Offline, Page, PageHeader } from "@/components/ui/Page";
import { Sheet } from "@/components/ui/Sheet";
import { Button, Notice, Skeleton, Status, field } from "@/components/ui/controls";
import {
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
import { statusInfo } from "@/lib/jobLabels";
import { cn } from "@/lib/utils";

const DEFAULT_QUESTIONS =
  "Describe your relevant experience.\nWhat is your expected salary?\nAre you authorized to work in this location?";

/** Unanswered first, then drafts waiting for approval, then approved. Typing does not reorder. */
const rank = (answer: ApplicationAnswerRecord) => (answer.user_approved ? 2 : answer.answer.trim() ? 1 : 0);

export function ApplicationsWorkspace() {
  const [data, setData] = useState<{ apps: ApplicationRecord[]; jobs: JobRecord[]; resumes: ResumeRecord[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [newOpen, setNewOpen] = useState(false);
  const [jobChoice, setJobChoice] = useState<number | null>(null);
  const [resumeChoice, setResumeChoice] = useState<number | "" | null>(null);
  const [questions, setQuestions] = useState(DEFAULT_QUESTIONS);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "good" | "bad"; title: string } | null>(null);

  const load = useCallback(
    () =>
      Promise.all([fetchApplications(), fetchJobs(), fetchResumes()]).then(
        ([apps, jobs, resumes]) => {
          setData({ apps, jobs, resumes });
          setFailed(false);
        },
        () => setFailed(true)
      ),
    []
  );
  useEffect(() => {
    void load();
  }, [load]);

  const apps = data?.apps ?? [];
  const app = apps.find((item) => item.id === selectedId) ?? apps[0] ?? null;
  const jobId = jobChoice ?? data?.jobs[0]?.id ?? null;
  const resumeId = resumeChoice ?? data?.resumes[0]?.id ?? "";
  const jobName = (id: number) => {
    const job = data?.jobs.find((item) => item.id === id);
    return job ? `${job.title}, ${job.company}` : `Job ${id}`;
  };

  const answers = app ? [...app.answers].sort((a, b) => rank(a) - rank(b) || a.id - b.id) : [];
  const approved = app ? app.answers.filter((a) => a.user_approved && a.answer.trim()).length : 0;
  const waiting = (app?.answers.length ?? 0) - approved;
  const unsaved = app?.answers.some((a) => drafts[a.id] !== undefined && drafts[a.id] !== a.answer) ?? false;
  const submitted = app?.status === "USER_SUBMITTED";

  async function run(work: () => Promise<ApplicationRecord>, done: string, fallback: string) {
    setBusy(true);
    setMessage(null);
    try {
      const updated = await work();
      setData((prev) =>
        prev && {
          ...prev,
          apps: prev.apps.some((a) => a.id === updated.id) ? prev.apps.map((a) => (a.id === updated.id ? updated : a)) : [updated, ...prev.apps],
        }
      );
      if (done) setMessage({ tone: "good", title: done });
      return updated;
    } catch (err) {
      setMessage({ tone: "bad", title: err instanceof Error ? err.message : fallback });
      return null;
    } finally {
      setBusy(false);
    }
  }

  function saveAnswer(answer: ApplicationAnswerRecord, approve: boolean) {
    if (!app) return;
    const text = drafts[answer.id] ?? answer.answer;
    void run(
      () => updateApplicationAnswer(app.id, answer.id, { answer: text, user_approved: approve }),
      "",
      "The answer could not be saved."
    ).then((updated) => {
      if (updated) setDrafts((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => Number(id) !== answer.id)));
    });
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    const list = questions.split("\n").map((q) => q.trim()).filter(Boolean).map((question) => ({ question }));
    if (jobId === null || list.length === 0) return;
    const created = await run(
      () => createApplicationPacket({ job_id: jobId, resume_id: resumeId === "" ? null : resumeId, questions: list }),
      "Application drafted. Nothing has been sent.",
      "The application could not be drafted."
    );
    if (created) {
      setSelectedId(created.id);
      setNewOpen(false);
    }
  }

  const summary = !data ? (
    failed ? "Not loaded" : "Loading your applications"
  ) : !app ? (
    "No applications yet"
  ) : waiting > 0 ? (
    <>
      <span className="font-medium text-review">
        {waiting} {waiting === 1 ? "answer needs" : "answers need"} your approval
      </span>{" "}
      for {jobName(app.job_id)}
    </>
  ) : (
    `All answers approved for ${jobName(app.job_id)}.`
  );

  return (
    <MotionConfig reducedMotion="user">
      <AppShell activeNav="apps" footerLabel="This app never submits an application for you">
        <Page>
          <PageHeader
            title="Application Desk"
            summary={summary}
            actions={
              data ? (
                <Button onClick={() => { setMessage(null); setNewOpen(true); }}>
                  <Plus aria-hidden="true" className="size-4" />
                  New application
                </Button>
              ) : null
            }
          />
          {failed ? <Offline what="applications" onRetry={() => void load()} /> : null}
          {message && !newOpen ? <Notice tone={message.tone} title={message.title} /> : null}
          {!data && !failed ? (
            <div className="pane px-4 sm:px-6">
              <Skeleton label="Loading applications" rows={5} />
            </div>
          ) : null}
          {data && !app ? (
            <div className="pane px-4 py-10 sm:px-6">
              <p className="font-display text-title font-semibold">Draft your first application</p>
              <p className="mt-1 max-w-[56ch] text-ui text-slate">
                Choose a job and paste its questions. You approve every answer, and you send it yourself.
              </p>
            </div>
          ) : null}
          {app ? (
            <div className="grid flex-1 items-start gap-3 lg:grid-cols-[230px_minmax(0,1fr)_300px]">
              <nav aria-label="Applications" className="pane p-2">
                <ul className="flex gap-1 overflow-x-auto lg:block">
                  {apps.map((item) => {
                    const active = item.id === app.id;
                    const info = statusInfo(item.status);
                    return (
                      <li key={item.id} className="shrink-0">
                        <button
                          type="button"
                          aria-current={active ? "true" : undefined}
                          onClick={() => { setSelectedId(item.id); setMessage(null); }}
                          className={cn("row w-full max-w-60 px-3 py-2 text-left text-ui lg:max-w-none", active && "bg-ledger-soft")}
                        >
                          <span className="block font-medium">{jobName(item.job_id)}</span>
                          <Status tone={info.tone}>{info.label}</Status>
                          <span className="block text-caption text-slate">
                            {item.answers.filter((a) => a.user_approved).length} of {item.answers.length} approved
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </nav>

              <ul aria-label="Questions" className="min-w-0 space-y-3">
                {answers.map((answer) => (
                  <AnswerCard
                    key={answer.id}
                    answer={answer}
                    value={drafts[answer.id] ?? answer.answer}
                    busy={busy || submitted}
                    onChange={(value) => setDrafts((prev) => ({ ...prev, [answer.id]: value }))}
                    onSave={(approve) => saveAnswer(answer, approve)}
                  />
                ))}
              </ul>

              {/* The gate is set apart on purpose: nothing else looks like it */}
              <section
                aria-labelledby="gate-heading"
                className="pane space-y-3 !border-2 !border-ledger p-5 text-ui lg:sticky lg:top-3"
              >
                <h2 id="gate-heading" className="flex items-center gap-2 font-display text-title font-semibold">
                  <ShieldCheck aria-hidden="true" className="size-5 text-ledger" />
                  Your approval
                </h2>
                <p>
                  {approved} of {app.answers.length} answers approved.
                </p>
                {submitted ? (
                  <p>
                    <Status tone="active">Submitted by you</Status>
                    <span className="block font-mono text-caption break-all">{app.confirmation_ref}</span>
                  </p>
                ) : app.status === "READY_FOR_REVIEW" ? (
                  <form
                    className="space-y-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!reference.trim()) return;
                      void run(() => markApplicationSubmitted(app.id, reference.trim()), "Recorded as submitted by you.", "That could not be recorded.").then(
                        (updated) => updated && setReference("")
                      );
                    }}
                  >
                    <Status tone="good">Approved, ready for you to send</Status>
                    <label htmlFor="reference" className="block font-medium">
                      After you send it, record the confirmation
                    </label>
                    <input id="reference" required value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Confirmation number or email" className={field} />
                    <Button type="submit" disabled={busy} className="w-full">
                      I have submitted it
                    </Button>
                  </form>
                ) : (
                  <>
                    <p className="text-slate">Every answer needs your approval before this is marked ready. You still send it yourself.</p>
                    <Button
                      variant="primary"
                      className="min-h-12 w-full lg:min-h-12"
                      busy={busy}
                      disabled={!app.all_answers_approved || unsaved}
                      onClick={() => void run(() => approveApplication(app.id), "Approved. It is ready for you to send.", "The approval did not go through.")}
                    >
                      Approve application
                    </Button>
                    {unsaved ? <p className="text-caption text-review">Save or approve your changes first.</p> : null}
                  </>
                )}
              </section>
            </div>
          ) : null}
        </Page>

        <Sheet open={newOpen} title="New application" onClose={() => setNewOpen(false)}>
          <form onSubmit={create} className="space-y-4 text-ui">
            {message?.tone === "bad" ? <Notice tone="bad" title={message.title} /> : null}
            <div>
              <label htmlFor="new-job" className="mb-1 block font-medium">
                Job
              </label>
              <select id="new-job" value={jobId ?? ""} onChange={(e) => setJobChoice(Number(e.target.value))} className={field}>
                {data?.jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title}, {job.company}
                  </option>
                ))}
              </select>
              {data && data.jobs.length === 0 ? <p className="mt-1 text-review">Add a job in the Job Inbox first.</p> : null}
            </div>
            <div>
              <label htmlFor="new-resume" className="mb-1 block font-medium">
                Resume (optional)
              </label>
              <select id="new-resume" value={resumeId} onChange={(e) => setResumeChoice(e.target.value ? Number(e.target.value) : "")} className={field}>
                <option value="">None attached</option>
                {data?.resumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>
                    {resume.format.toUpperCase()}, version {resume.version} (#{resume.id})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-questions" className="mb-1 block font-medium">
                Questions, one per line
              </label>
              <textarea id="new-questions" rows={7} value={questions} onChange={(e) => setQuestions(e.target.value)} className={cn(field, "py-2")} />
            </div>
            <Button type="submit" variant="primary" busy={busy} disabled={jobId === null}>
              Draft answers
            </Button>
          </form>
        </Sheet>
      </AppShell>
    </MotionConfig>
  );
}
