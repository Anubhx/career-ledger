import type { JobMatchRecord, JobRecord } from "@/lib/api";

export type Tone = "you" | "active" | "good" | "bad" | "quiet";
export type JobGroup = "you" | "waiting" | "closed";

interface StatusInfo {
  label: string;
  tone: Tone;
  group: JobGroup;
}

/** Plain words for every stored status. "you" means the next move belongs to a person. */
export const JOB_STATUS: Record<string, StatusInfo> = {
  DISCOVERED: { label: "Not scored", tone: "you", group: "you" },
  PARSED: { label: "Not scored", tone: "you", group: "you" },
  SCORED: { label: "Save or dismiss", tone: "you", group: "you" },
  SAVED: { label: "Saved", tone: "you", group: "you" },
  PREPARING: { label: "Preparing", tone: "active", group: "you" },
  READY_FOR_REVIEW: { label: "Ready to submit", tone: "you", group: "you" },
  USER_SUBMITTED: { label: "Submitted by you", tone: "active", group: "waiting" },
  APPLIED: { label: "Applied", tone: "active", group: "waiting" },
  INTERVIEW: { label: "Interview", tone: "active", group: "waiting" },
  OFFER: { label: "Offer", tone: "good", group: "waiting" },
  REJECTED: { label: "Rejected", tone: "bad", group: "closed" },
  WITHDRAWN: { label: "Withdrawn", tone: "quiet", group: "closed" },
  DISMISSED: { label: "Dismissed", tone: "quiet", group: "closed" },
  EXPIRED: { label: "Expired", tone: "quiet", group: "closed" },
  DUPLICATE: { label: "Duplicate", tone: "quiet", group: "closed" },
};

export function statusInfo(status: string): StatusInfo {
  return JOB_STATUS[status] ?? { label: sentence(status), tone: "quiet", group: "you" };
}

export const GROUPS: { key: JobGroup; label: string }[] = [
  { key: "you", label: "Needs you" },
  { key: "waiting", label: "Waiting on them" },
  { key: "closed", label: "Closed" },
];

/** Allowed next steps, first one recommended. Mirrors _ALLOWED_TRANSITIONS in the API. */
export const NEXT_STEPS: Record<string, { to: string; label: string }[]> = {
  DISCOVERED: [{ to: "PARSED", label: "Mark as read" }],
  PARSED: [{ to: "SCORED", label: "Mark as scored" }],
  SCORED: [
    { to: "SAVED", label: "Save job" },
    { to: "DISMISSED", label: "Dismiss" },
  ],
  SAVED: [
    { to: "PREPARING", label: "Start preparing" },
    { to: "DISMISSED", label: "Dismiss" },
  ],
  PREPARING: [{ to: "READY_FOR_REVIEW", label: "Mark ready to submit" }],
  READY_FOR_REVIEW: [{ to: "USER_SUBMITTED", label: "I submitted this" }],
  USER_SUBMITTED: [{ to: "APPLIED", label: "Mark as applied" }],
  APPLIED: [
    { to: "INTERVIEW", label: "Move to interview" },
    { to: "OFFER", label: "Record offer" },
    { to: "REJECTED", label: "Mark rejected" },
    { to: "WITHDRAWN", label: "Withdraw" },
  ],
  INTERVIEW: [
    { to: "OFFER", label: "Record offer" },
    { to: "REJECTED", label: "Mark rejected" },
    { to: "WITHDRAWN", label: "Withdraw" },
  ],
};

export const GATE_LABELS: Record<string, string> = {
  location: "Location",
  work_authorization: "Work authorization",
  mandatory_qualifications: "Required qualifications",
  seniority_range: "Seniority",
  non_negotiable_skills: "Must-have skills",
};

export const DIMENSION_LABELS: Record<string, string> = {
  skills: "Skills",
  responsibilities: "Responsibilities",
  experience_fit: "Experience",
  location_mode: "Location",
  domain_relevance: "Relevance to profile",
  compensation: "Pay",
};

const SOURCE_LABELS: Record<string, string> = {
  manual_url: "Added by you from a link",
  greenhouse_feed: "Greenhouse job board",
};
export const sourceLabel = (source: string) => SOURCE_LABELS[source] ?? sentence(source);

const POLICY_LABELS: Record<string, string> = {
  manual_only: "By hand only. Nothing is fetched or submitted for you.",
};
export const policyLabel = (policy: string) => POLICY_LABELS[policy] ?? sentence(policy);

const FACT_KINDS: Record<string, string> = {
  experience: "Experience",
  project: "Project",
  skill: "Skill list",
  summary: "Summary",
  education: "Education",
  certification: "Certification",
  identity: "Profile",
};
export const factKind = (canonicalKey: string) =>
  FACT_KINDS[canonicalKey.split(/[.[]/)[0]] ?? "Fact";

const ACRONYMS = new Set(["llm", "rag", "aws", "gcp", "wcag", "sql", "ci/cd", "ux"]);
/** The API caps responsibility text at 60 characters, so a term of that length was cut. */
const TERM_LIMIT = 60;

export function termLabel(term: string): string {
  if (ACRONYMS.has(term.toLowerCase())) return term.toUpperCase();
  const text = term.charAt(0).toUpperCase() + term.slice(1);
  return term.length >= TERM_LIMIT ? `${text.trimEnd()}…` : text;
}

/** Explanations come from the API with a few internal terms and list brackets left in. */
export const plainReason = (text: string) =>
  text.replace(/[[\]']/g, "").replace(/\b(the )?JD\b/g, "the posting");

export function sentence(raw: string): string {
  const text = raw.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Only http(s) links from a posting are ever made clickable. */
export function safeLink(raw: string): { href: string; host: string } | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return { href: url.href, host: url.host };
  } catch {
    return null;
  }
}

/** Matches arrive newest first, so the first one seen for a job is its latest. */
export function latestByJob(matches: JobMatchRecord[]): Map<number, JobMatchRecord> {
  const latest = new Map<number, JobMatchRecord>();
  for (const match of matches) if (!latest.has(match.job_id)) latest.set(match.job_id, match);
  return latest;
}

export function filterJobs(jobs: JobRecord[], query: string, status: string): JobRecord[] {
  const needle = query.trim().toLowerCase();
  return jobs.filter(
    (job) =>
      (!status || job.status === status) &&
      (!needle ||
        [job.title, job.company, job.location, job.canonical_url].some((field) =>
          field.toLowerCase().includes(needle)
        ))
  );
}

/** How sure we are of a career fact. */
export const FACT_STATUS: Record<string, { label: string; tone: Tone }> = {
  user_verified: { label: "Verified", tone: "good" },
  needs_review: { label: "Needs review", tone: "you" },
  imported: { label: "Not verified yet", tone: "you" },
  rejected: { label: "Rejected", tone: "bad" },
  stale: { label: "Out of date", tone: "quiet" },
};
export const factStatus = (status: string) => FACT_STATUS[status] ?? { label: sentence(status), tone: "quiet" as Tone };
