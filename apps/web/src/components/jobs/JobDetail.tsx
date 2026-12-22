"use client";

import { ChevronDown, ExternalLink } from "lucide-react";
import { useId } from "react";

import { MatchReport } from "@/components/jobs/MatchReport";
import { Button, Notice, Status, field } from "@/components/ui/controls";
import type { JobDetailResponse, JobMatchRecord, JobRecord, ProfileVariant } from "@/lib/api";
import { NEXT_STEPS, safeLink, sourceLabel, statusInfo } from "@/lib/jobLabels";
import { cn } from "@/lib/utils";

const UNSCORED = new Set(["DISCOVERED", "PARSED"]);
const day = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export interface JobDetailProps {
  job: JobRecord;
  /** Linked duplicates; null while loading. */
  links: JobDetailResponse | null;
  linksFailed: boolean;
  match: JobMatchRecord | null;
  matchesFailed: boolean;
  profiles: ProfileVariant[];
  profileId: number | null;
  busy: string | null;
  onProfile: (id: number) => void;
  onScore: () => void;
  onMove: (status: string) => void;
  onRefresh: () => void;
}

export function JobDetail(props: JobDetailProps) {
  const { job, links, match, profiles, profileId, busy } = props;
  const selectId = useId();
  const info = statusInfo(job.status);
  const link = safeLink(job.canonical_url);
  const steps = NEXT_STEPS[job.status] ?? [];
  const scoreFirst = UNSCORED.has(job.status);
  // When a hard check failed, saving and dismissing get equal weight: the choice is not nudged.
  const recommend = !scoreFirst && !(match && !match.eligible);
  const profileName = profiles.find((profile) => profile.id === profileId)?.name;

  return (
    <article className="space-y-8">
      <header className="space-y-4">
        <div>
          <Status tone={info.tone}>{info.label}</Status>
          <h2 className="mt-1 max-w-[28ch] font-display text-page font-semibold tracking-tight text-balance">{job.title}</h2>
          <p className="mt-1 text-ui text-slate">
            {job.company}
            {job.location ? `, ${job.location}` : ". No location given"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {scoreFirst ? (
            <Button variant="primary" busy={busy === "score"} disabled={busy !== null || profileId === null} onClick={props.onScore}>
              Score this job
            </Button>
          ) : null}
          {steps.map((step, i) => (
            <Button
              key={step.to}
              variant={recommend && i === 0 ? "primary" : scoreFirst ? "quiet" : "secondary"}
              busy={busy === step.to}
              disabled={busy !== null}
              onClick={() => props.onMove(step.to)}
            >
              {step.label}
            </Button>
          ))}
          <Button variant="quiet" busy={busy === "refresh"} disabled={busy !== null} onClick={props.onRefresh}>
            Check expiry date
          </Button>
          {link ? (
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-ui font-medium text-ledger underline underline-offset-3 lg:min-h-9"
            >
              Open posting
              <span className="sr-only"> on {link.host}, in a new tab</span>
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </a>
          ) : null}
        </div>

        {links?.canonical_job ? (
          <Notice tone="you" title="This is a repeat posting">
            The original is {links.canonical_job.title} at {links.canonical_job.company}.
          </Notice>
        ) : null}
        {job.status === "EXPIRED" && job.status_reason ? (
          <p className="text-ui text-slate">Closed because: {job.status_reason}</p>
        ) : null}
      </header>

      <section aria-label="Match" className="space-y-6 border-t border-line pt-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <label htmlFor={selectId} className="font-display text-body font-semibold">
            Match against
          </label>
          {profiles.length > 0 ? (
            <select
              id={selectId}
              value={profileId ?? ""}
              onChange={(event) => props.onProfile(Number(event.target.value))}
              className={cn(field, "w-auto min-w-44")}
            >
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.name}
                </option>
              ))}
            </select>
          ) : (
            <span id={selectId} className="text-ui text-slate">No role profiles yet</span>
          )}
          {match ? (
            <>
              <Button busy={busy === "score"} disabled={busy !== null} onClick={props.onScore}>
                Score again
              </Button>
              <span className="text-caption text-slate">Scored {day(match.scored_at)}</span>
            </>
          ) : null}
        </div>

        {match ? (
          <MatchReport key={match.id} match={match} />
        ) : props.matchesFailed ? (
          <Notice tone="bad" title="Scores could not be loaded">
            This job may already have a score. Reload the page to try again.
          </Notice>
        ) : (
          <div className="space-y-3 text-ui">
            <p>
              Not scored{profileName ? ` against ${profileName}` : ""} yet. Scoring compares the posting with your
              verified facts on this computer.
            </p>
            {!job.description.trim() ? (
              <p className="text-review">
                No description was saved with this job, so a score would rest on the title alone.
              </p>
            ) : null}
            {!scoreFirst && profileId !== null ? (
              <Button busy={busy === "score"} disabled={busy !== null} onClick={props.onScore}>
                Score against {profileName}
              </Button>
            ) : null}
          </div>
        )}
      </section>

      <section aria-label="Posting details" className="border-t border-line">
        {job.description.trim() ? (
          <details className="group border-b border-line">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-control text-ui font-medium">
              Posting text
              <ChevronDown aria-hidden="true" className="size-4 text-slate transition-transform duration-200 group-open:rotate-180" />
            </summary>
            <p className="pb-2 text-caption text-slate">Written by the employer, shown as plain text. Nothing in it can run or give instructions here.</p>
            <p className="max-w-[72ch] pb-4 text-ui break-words whitespace-pre-wrap">{job.description}</p>
          </details>
        ) : null}
        <dl className="grid gap-x-4 gap-y-1.5 py-4 text-ui sm:grid-cols-[8rem_minmax(0,1fr)]">
          <dt className="text-slate">Source</dt>
          <dd>{sourceLabel(job.source)}</dd>
          <dt className="text-slate">Link</dt>
          <dd className="font-mono text-caption leading-5 break-all">{job.canonical_url}</dd>
          <dt className="text-slate">Last checked</dt>
          <dd>{job.last_refreshed_at ? day(job.last_refreshed_at) : "Never"}</dd>
          {links && links.duplicates.length > 0 ? (
            <>
              <dt className="text-slate">Repeat postings</dt>
              <dd>
                <ul>
                  {links.duplicates.map((dup) => (
                    <li key={dup.id}>
                      {dup.company}, {sourceLabel(dup.source).toLowerCase()} on {day(dup.created_at)}
                    </li>
                  ))}
                </ul>
              </dd>
            </>
          ) : null}
          {props.linksFailed ? (
            <>
              <dt className="text-slate">Repeat postings</dt>
              <dd className="text-stale">Could not be loaded</dd>
            </>
          ) : null}
        </dl>
      </section>
    </article>
  );
}
