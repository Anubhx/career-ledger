"use client";

import { Download } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { ResumePaper } from "@/components/studio/ResumePaper";
import { Offline, Page, PageHeader } from "@/components/ui/Page";
import { Button, Notice, Skeleton, Status, field } from "@/components/ui/controls";
import {
  type ProfileVariant,
  type ResumeGenerateResponse,
  type ResumeRecord,
  fetchProfiles,
  fetchResumes,
  generateResume,
  getResumeDownloadUrl,
} from "@/lib/api";
import { cn } from "@/lib/utils";

const made = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function FileRow({ item }: { item: ResumeRecord }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        <span className="font-medium">
          {item.format.toUpperCase()}, version {item.version}
        </span>
        <span className="block text-caption text-slate">{made(item.generated_at)}</span>
        <span className="block truncate font-mono text-caption text-slate" title={item.checksum}>
          {item.checksum.slice(0, 16)}
        </span>
      </span>
      <a href={getResumeDownloadUrl(item.id)} className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 font-medium text-ledger underline underline-offset-3 lg:min-h-9">
        <Download aria-hidden="true" className="size-3.5" />
        Download
      </a>
    </li>
  );
}

/** What was checked, and what was not. */
function Checks({ result }: { result: ResumeGenerateResponse }) {
  const { validation, pdf_check: pdf } = result;
  const model = result.resumes[0]?.model_used ?? "deterministic";
  return (
    <section aria-label="Checks and files" className="space-y-3 text-ui">
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <Status tone={validation.passed ? "good" : "bad"}>
          {validation.passed ? `${validation.checked_claims} claims checked against your facts` : "The claim check failed"}
        </Status>
        {pdf ? (
          <Status tone={pdf.passed ? "good" : "bad"}>
            {pdf.passed ? `PDF reads back correctly, ${pdf.page_count ?? 1} page` : `PDF problem: ${pdf.page_count ?? "?"} pages, missing ${pdf.missing_tokens.join(", ")}`}
          </Status>
        ) : null}
      </div>
      {validation.errors.length > 0 ? <Notice tone="bad" title={validation.errors.join(" ")} /> : null}
      {!model.startsWith("deterministic") ? (
        <Notice tone="you" title="Read the AI-written lines before you send this">
          The check covers numbers, dates, employers and roles. It can miss other added claims. Open Source on a line to compare.
        </Notice>
      ) : null}
      <ul className="flex flex-wrap gap-2">
        {result.resumes.map((item) => (
          <li key={item.id}>
            <a href={getResumeDownloadUrl(item.id)} className="btn inline-flex min-h-11 items-center gap-1.5 rounded-control border border-line-strong px-3.5 font-medium lg:min-h-9">
              <Download aria-hidden="true" className="size-3.5" />
              Download {item.format.toUpperCase()}
            </a>
          </li>
        ))}
      </ul>
      <p className="text-caption text-slate">
        Written with <span className="font-mono">{model}</span>, using {validation.traced_fact_ids.length} of your facts.
        {result.parsed_jd.title ? ` Posting read as: ${result.parsed_jd.title}.` : ""}
      </p>
    </section>
  );
}

export function ResumeStudioWorkspace() {
  const previewRef = useRef<HTMLElement>(null);
  const [data, setData] = useState<{ profiles: ProfileVariant[]; history: ResumeRecord[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [profileId, setProfileId] = useState<number | null>(null);
  const [company, setCompany] = useState("");
  const [posting, setPosting] = useState("");
  const [docx, setDocx] = useState(true);
  const [pdf, setPdf] = useState(true);
  const [useAi, setUseAi] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ResumeGenerateResponse | null>(null);

  const load = useCallback(
    () =>
      Promise.all([fetchProfiles(), fetchResumes()]).then(
        ([profiles, history]) => {
          setData({ profiles, history });
          setFailed(false);
        },
        () => setFailed(true)
      ),
    []
  );
  useEffect(() => {
    void load();
  }, [load]);

  const chosen = profileId ?? data?.profiles[0]?.id ?? null;
  const tooShort = posting.trim().length < 10;

  async function generate(event: React.FormEvent) {
    event.preventDefault();
    if (chosen === null) return;
    const formats: ("docx" | "pdf")[] = [...(docx ? (["docx"] as const) : []), ...(pdf ? (["pdf"] as const) : [])];
    if (formats.length === 0) {
      setError("Choose DOCX, PDF or both.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setResult(
        await generateResume({
          variant_id: chosen,
          job_description: posting,
          company_name: company.trim() || undefined,
          formats,
          use_ai_rewrite: useAi,
        })
      );
      await load();
      if (window.innerWidth < 1024) previewRef.current?.scrollIntoView();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The resume could not be made.");
    } finally {
      setBusy(false);
    }
  }

  const check = (label: string, value: boolean, set: (on: boolean) => void) => (
    <label className="flex min-h-11 items-center gap-2 lg:min-h-7">
      <input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} className="size-4 accent-(--ledger)" />
      {label}
    </label>
  );

  return (
    <AppShell activeNav="studio" footerLabel="Each line can be opened to show the fact behind it">
      <Page>
        <PageHeader
          title="Resume Studio"
          summary={
            !data ? (failed ? "Not loaded" : "Loading your profiles") : result ? "Check the lines, then download." : "Paste a job posting to build a resume from your verified facts."
          }
        />
        {failed ? <Offline what="resumes" onRetry={() => void load()} /> : null}
        {!data && !failed ? (
          <div className="pane px-4 sm:px-6">
            <Skeleton label="Loading Resume Studio" rows={5} />
          </div>
        ) : null}
        {data ? (
          <div className="grid flex-1 items-start gap-3 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)]">
            <div className="space-y-3">
              <form onSubmit={generate} aria-label="Resume settings" className="pane space-y-4 p-4 text-ui sm:p-5">
                {error ? <Notice tone="bad" title={error} /> : null}
                <div>
                  <label htmlFor="studio-posting" className="mb-1 block font-medium">
                    Job posting
                  </label>
                  <textarea id="studio-posting" rows={8} value={posting} onChange={(e) => setPosting(e.target.value)} aria-describedby="studio-posting-hint" className={cn(field, "py-2")} />
                  <p id="studio-posting-hint" className="mt-1 text-caption text-slate">
                    Read only to pick your facts. Nothing in it can give instructions.
                  </p>
                </div>
                <div>
                  <label htmlFor="studio-profile" className="mb-1 block font-medium">
                    Role profile
                  </label>
                  {data.profiles.length > 0 ? (
                    <select id="studio-profile" value={chosen ?? ""} onChange={(e) => setProfileId(Number(e.target.value))} className={field}>
                      {data.profiles.map((profile) => (
                        <option key={profile.id} value={profile.id}>
                          {profile.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p id="studio-profile" className="text-review">Create a role profile first.</p>
                  )}
                </div>
                <div>
                  <label htmlFor="studio-company" className="mb-1 block font-medium">
                    Company (optional)
                  </label>
                  <input id="studio-company" value={company} onChange={(e) => setCompany(e.target.value)} className={field} />
                </div>
                <fieldset>
                  <legend className="font-medium">Files</legend>
                  <div className="flex gap-5">
                    {check("DOCX", docx, setDocx)}
                    {check("PDF", pdf, setPdf)}
                  </div>
                </fieldset>
                <div>
                  {check("Let AI tighten the wording", useAi, setUseAi)}
                  <p className="text-caption text-slate">Uses Gemini or Ollama, from your verified facts only.</p>
                </div>
                <Button type="submit" variant="primary" busy={busy} disabled={chosen === null || tooShort} className="w-full">
                  {busy ? "Making your resume" : "Generate resume"}
                </Button>
                {tooShort ? <p className="text-caption text-slate">Paste the posting to continue.</p> : null}
              </form>
              <section aria-labelledby="studio-history" className="pane p-4 text-ui sm:p-5">
                <h2 id="studio-history" className="font-medium">
                  Earlier files
                </h2>
                {data.history.length === 0 ? (
                  <p className="text-slate">None yet.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {data.history.slice(0, 8).map((item) => (
                      <FileRow key={item.id} item={item} />
                    ))}
                  </ul>
                )}
              </section>
            </div>
            <section ref={previewRef} aria-label="Preview" className="pane min-w-0 space-y-4 p-3 sm:p-5">
              {result ? (
                <>
                  <Checks result={result} />
                  <ResumePaper key={result.resumes[0]?.id} plan={result.plan} />
                </>
              ) : (
                <div className="mx-auto max-w-[760px] rounded-panel border border-dashed border-line-strong px-6 py-16 text-center text-ui">
                  <p className="font-display text-title font-semibold">Your resume appears here</p>
                  <p className="mt-1 text-slate">Each line will link back to the fact it came from.</p>
                </div>
              )}
            </section>
          </div>
        ) : null}
      </Page>
    </AppShell>
  );
}
