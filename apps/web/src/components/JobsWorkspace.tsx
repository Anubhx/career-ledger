"use client";

import { MotionConfig, motion } from "framer-motion";
import { Plus, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { ImportJobForm, type JobDraft } from "@/components/jobs/ImportJobForm";
import { JobDetail } from "@/components/jobs/JobDetail";
import { JobList } from "@/components/jobs/JobList";
import { Sheet } from "@/components/ui/Sheet";
import { Button, Notice, Skeleton, field } from "@/components/ui/controls";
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
import { GROUPS, JOB_STATUS, filterJobs, latestByJob, statusInfo } from "@/lib/jobLabels";
import { cn } from "@/lib/utils";

const DESKTOP = 1024;

interface Data {
  jobs: JobRecord[];
  /** null when that part failed to load while the jobs did. */
  matches: JobMatchRecord[] | null;
  profiles: ProfileVariant[] | null;
  adapters: AdapterInfo[] | null;
}

const messageOf = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

async function loadAll(): Promise<Data> {
  const [jobs, matches, profiles, adapters] = await Promise.allSettled([
    fetchJobs(),
    fetchJobMatches(),
    fetchProfiles(),
    fetchJobAdapters(),
  ]);
  if (jobs.status === "rejected") throw jobs.reason;
  return {
    jobs: jobs.value,
    matches: matches.status === "fulfilled" ? matches.value : null,
    profiles: profiles.status === "fulfilled" ? profiles.value : null,
    adapters: adapters.status === "fulfilled" ? adapters.value : null,
  };
}

function useJobs() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(
    () =>
      loadAll().then(
        (next) => {
          setData(next);
          setFailed(false);
        },
        () => setFailed(true)
      ),
    []
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, failed, reload };
}

/** Linked duplicates of the open job. The rest of the record is already in the list. */
function useLinks(jobId: number | null, version: string | undefined) {
  const [result, setResult] = useState<{ id: number; links: JobDetailResponse | null } | null>(null);
  useEffect(() => {
    if (jobId === null) return;
    let cancelled = false;
    fetchJobDetail(jobId).then(
      (links) => !cancelled && setResult({ id: jobId, links }),
      () => !cancelled && setResult({ id: jobId, links: null })
    );
    return () => {
      cancelled = true;
    };
  }, [jobId, version]);
  const current = result?.id === jobId ? result : null;
  return { links: current?.links ?? null, failed: current !== null && current.links === null };
}

export function JobsWorkspace() {
  const { data, failed, reload } = useJobs();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [profileChoice, setProfileChoice] = useState<{ jobId: number; profileId: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "good" | "bad"; title: string } | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const latest = useMemo(() => latestByJob(data?.matches ?? []), [data]);
  const visible = useMemo(() => filterJobs(data?.jobs ?? [], query, status), [data, query, status]);
  const firstInList = GROUPS.map(({ key }) => visible.find((job) => statusInfo(job.status).group === key)).find(Boolean);
  const job = visible.find((item) => item.id === openId) ?? firstInList ?? null;

  const profiles = data?.profiles ?? [];
  // Open on the profile the latest score was made with, so a score is never shown under another name.
  const profileId =
    (profileChoice?.jobId === job?.id ? profileChoice?.profileId : undefined) ??
    (job ? latest.get(job.id)?.profile_id : undefined) ??
    profiles[0]?.id ??
    null;
  const match =
    data?.matches?.find((item) => item.job_id === job?.id && item.profile_id === profileId) ?? null;
  const { links, failed: linksFailed } = useLinks(job?.id ?? null, job?.updated_at);

  const waitingOnYou = (data?.jobs ?? []).filter((item) => statusInfo(item.status).group === "you").length;
  const total = data?.jobs.length ?? 0;
  const closeSheet = useCallback(() => setSheetOpen(false), []);
  const closeImport = useCallback(() => setImportOpen(false), []);

  function openJob(id: number) {
    setOpenId(id);
    setMessage(null);
    if (window.innerWidth < DESKTOP) setSheetOpen(true);
    else if ((detailRef.current?.getBoundingClientRect().top ?? 0) < 0) detailRef.current?.scrollIntoView();
  }

  async function run(key: string, work: () => Promise<string>, fallback: string) {
    setBusy(key);
    setMessage(null);
    try {
      const title = await work();
      await reload();
      setMessage({ tone: "good", title });
    } catch (err) {
      setMessage({ tone: "bad", title: messageOf(err, fallback) });
    } finally {
      setBusy(null);
    }
  }

  function score() {
    if (!job || profileId === null) return;
    const id = job.id;
    setOpenId(id);
    void run(
      "score",
      async () => {
        const result = await scoreJobMatch({ job_id: id, profile_id: profileId });
        return `Scored ${result.score} out of 100.`;
      },
      "The job could not be scored."
    );
  }

  function move(next: string) {
    if (!job) return;
    const { id, title } = job;
    setOpenId(id);
    void run(
      next,
      async () => {
        await updateJobStatus(id, { status: next });
        return `${title} is now: ${statusInfo(next).label.toLowerCase()}.`;
      },
      "The status could not be changed."
    );
  }

  function refresh() {
    if (!job) return;
    const id = job.id;
    setOpenId(id);
    void run(
      "refresh",
      async () => {
        const updated = await refreshJob(id);
        return updated.status === "EXPIRED"
          ? "This posting is past its date and is now marked expired."
          : "Not past its date. The site itself was not visited.";
      },
      "The expiry date could not be checked."
    );
  }

  async function addJob(draft: JobDraft) {
    setBusy("import");
    setImportError(null);
    try {
      const result = await importManualJob(draft);
      await reload();
      setQuery("");
      setStatus("");
      setOpenId(result.job.id);
      setImportOpen(false);
      setMessage({
        tone: "good",
        title: result.deduplicated
          ? "You already had this job, so it was linked to the original as a repeat posting."
          : `Added ${result.job.title} at ${result.job.company}.`,
      });
    } catch (err) {
      setImportError(messageOf(err, "Check the details and try again."));
    } finally {
      setBusy(null);
    }
  }

  const addButton = (
    <Button
      onClick={() => {
        setImportError(null);
        setImportOpen(true);
      }}
    >
      <Plus aria-hidden="true" className="size-4" />
      Add job
    </Button>
  );
  const messageBar = message ? <Notice tone={message.tone} title={message.title} /> : null;
  const detail = job ? (
    <JobDetail
      job={job}
      links={links}
      linksFailed={linksFailed}
      match={match}
      matchesFailed={data?.matches === null}
      profiles={profiles}
      profileId={profileId}
      busy={busy}
      onProfile={(id) => setProfileChoice({ jobId: job.id, profileId: id })}
      onScore={score}
      onMove={move}
      onRefresh={refresh}
    />
  ) : null;

  return (
    <MotionConfig reducedMotion="user">
      <AppShell activeNav="jobs" footerLabel="Text from postings is treated as untrusted">
        <main className="flex min-w-0 flex-1 flex-col gap-3 p-2 sm:p-3">
          <header className="pane flex flex-wrap items-end justify-between gap-4 px-4 py-4 sm:px-6">
            <div>
              <h1 className="font-display text-page font-semibold tracking-tight">Job Inbox</h1>
              <p aria-live="polite" className="mt-0.5 text-ui text-slate">
                {!data ? (
                  failed ? "Not loaded" : "Loading your jobs"
                ) : total === 0 ? (
                  "No jobs yet"
                ) : waitingOnYou > 0 ? (
                  <>
                    <span className="font-medium text-review">
                      {waitingOnYou} {waitingOnYou === 1 ? "job needs" : "jobs need"} your decision
                    </span>{" "}
                    out of {total}
                  </>
                ) : (
                  `Nothing needs you right now. ${total} tracked.`
                )}
              </p>
            </div>
            {data ? addButton : null}
          </header>

          {failed ? (
            <div className="px-4 pb-6 sm:px-6">
              <Notice tone="bad" title="Career Ledger's local service is not answering" action={<Button onClick={() => void reload()}>Try again</Button>}>
                Your jobs are safe on this computer, but they cannot be shown until the service is running.
              </Notice>
            </div>
          ) : null}
          {data && (data.matches === null || data.profiles === null || data.adapters === null) ? (
            <div className="px-4 pb-4 sm:px-6">
              <Notice tone="you" title="Some information is missing" action={<Button onClick={() => void reload()}>Try again</Button>}>
                Jobs loaded, but{" "}
                {[
                  data.matches === null && "scores",
                  data.profiles === null && "role profiles",
                  data.adapters === null && "job sources",
                ]
                  .filter(Boolean)
                  .join(" and ")}{" "}
                did not.
              </Notice>
            </div>
          ) : null}

          {!data && !failed ? (
            <div className="pane px-4 sm:px-6 lg:max-w-[400px]">
              <Skeleton label="Loading jobs" rows={6} />
            </div>
          ) : null}

          {data && total === 0 ? (
            <div className="pane px-4 py-10 sm:px-6">
              <p className="font-display text-title font-semibold">Add the first job you are considering</p>
              <p className="mt-1 max-w-[56ch] text-ui text-slate">
                Paste a link and the posting text. You will see which requirements your verified facts back, and which they do not.
              </p>
            </div>
          ) : null}

          {data && total > 0 ? (
            <div className="grid flex-1 gap-3 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
              <div className="pane min-w-0 px-1 py-4 sm:px-3 lg:sticky lg:top-3 lg:max-h-[calc(100dvh-1.5rem)] lg:self-start lg:overflow-y-auto">
                <div className="mb-5 flex gap-2 px-3">
                  <div className="relative min-w-0 flex-1">
                    <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate" />
                    <input
                      type="search"
                      aria-label="Search jobs by role, company, place or link"
                      placeholder="Search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      className={cn(field, "pl-9")}
                    />
                  </div>
                  <select
                    aria-label="Filter by status"
                    value={status}
                    onChange={(event) => setStatus(event.target.value)}
                    className={cn(field, "w-36 shrink-0")}
                  >
                    <option value="">Any status</option>
                    {Object.entries(JOB_STATUS).map(([value, info]) => (
                      <option key={value} value={value}>
                        {value === "DISCOVERED" ? "Not read" : info.label}
                      </option>
                    ))}
                  </select>
                </div>
                {visible.length > 0 ? (
                  <JobList jobs={visible} matches={latest} activeId={job?.id ?? null} onOpen={openJob} />
                ) : (
                  <div className="space-y-3 px-3 text-ui">
                    <p>No jobs match this search.</p>
                    <Button
                      onClick={() => {
                        setQuery("");
                        setStatus("");
                      }}
                    >
                      Show all jobs
                    </Button>
                  </div>
                )}
              </div>

              <div ref={detailRef} className="pane hidden min-w-0 px-8 py-6 lg:block xl:px-10">
                {messageBar ? <div className="mb-5">{messageBar}</div> : null}
                {job ? (
                  <motion.div
                    key={job.id}
                    initial={{ opacity: 0, y: 16, filter: "blur(8px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    transition={{ duration: 0.42, ease: [0.22, 0.8, 0.24, 1] }}
                    className="max-w-[920px]"
                  >
                    {detail}
                  </motion.div>
                ) : null}
              </div>
            </div>
          ) : null}
        </main>
      </AppShell>

      <Sheet open={sheetOpen && job !== null} title="Job" size="full" belowWidth={DESKTOP} onClose={closeSheet}>
        {messageBar ? <div className="mb-5">{messageBar}</div> : null}
        {detail}
      </Sheet>
      <Sheet open={importOpen} title="Add a job" onClose={closeImport}>
        <ImportJobForm adapters={data?.adapters ?? []} error={importError} busy={busy === "import"} onSubmit={(draft) => void addJob(draft)} />
      </Sheet>
    </MotionConfig>
  );
}
