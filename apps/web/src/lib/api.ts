export type VerifiedStatus =
  | "imported"
  | "needs_review"
  | "user_verified"
  | "rejected"
  | "stale";

export type MappingStatus = "mapped" | "unresolved" | "conflict" | "duplicate";

export interface CareerFact {
  id: number;
  category: string;
  canonical_key: string;
  value: string;
  source_path: string;
  verified_status: VerifiedStatus;
  conflict_group_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditEvent {
  id: number;
  actor: string;
  action: string;
  entity_type: string;
  entity_id: string;
  timestamp: string;
  metadata_json: string;
}

export interface FactDetail {
  fact: CareerFact;
  audit_events: AuditEvent[];
  conflicts: CareerFact[];
}

export interface FactsListResponse {
  items: CareerFact[];
  counts: Record<string, number>;
  conflict_count: number;
}

export interface MappingPreviewItem {
  source_path: string;
  value: string;
  category: string | null;
  canonical_key: string | null;
  mapping_status: MappingStatus;
  existing_fact_id: number | null;
  existing_value: string | null;
  conflict_reason: string | null;
}

export interface ImportPreviewResponse {
  staged_file: string;
  sha256: string;
  total_fields: number;
  mapped_count: number;
  unresolved_count: number;
  conflict_count: number;
  duplicate_count: number;
  items: MappingPreviewItem[];
}

export interface CommitMappingDecision {
  source_path: string;
  value: string;
  category: string | null;
  canonical_key: string | null;
  action: "commit" | "skip";
}

export interface ImportCommitResponse {
  created_count: number;
  conflict_count: number;
  skipped_count: number;
  created_facts: CareerFact[];
}

export interface EmphasisConfig {
  themes: string[];
  ordered_fact_ids: number[];
}

export interface ExclusionsConfig {
  excluded_fact_ids: number[];
  excluded_categories: string[];
}

export interface ProfileVariant {
  id: number;
  name: string;
  target_titles: string[];
  emphasis: EmphasisConfig;
  exclusions: ExclusionsConfig;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ResumeClaimItem {
  text: string;
  source_fact_ids: number[];
  source_paths: string[];
}

export interface StructuredResumePlan {
  header: {
    name: string;
    email: string | null;
    phone: string | null;
    location: string | null;
    website: string | null;
    linkedin: string | null;
    github: string | null;
    source_fact_ids: number[];
  };
  summary: ResumeClaimItem | null;
  skills: ResumeClaimItem[];
  experience: {
    company: string;
    role: string;
    start_date: string | null;
    end_date: string | null;
    location: string | null;
    bullets: ResumeClaimItem[];
    source_fact_ids: number[];
    source_paths: string[];
  }[];
  projects: {
    name: string;
    description: string | null;
    bullets: ResumeClaimItem[];
    source_fact_ids: number[];
    source_paths: string[];
  }[];
  education: {
    institution: string;
    degree: string | null;
    field: string | null;
    start_date: string | null;
    end_date: string | null;
    source_fact_ids: number[];
    source_paths: string[];
  }[];
  certifications: ResumeClaimItem[];
}

export interface ResumeRecord {
  id: number;
  variant_id: number;
  job_id: number | null;
  file_path: string;
  format: "docx" | "pdf";
  checksum: string;
  version: number;
  model_used: string;
  prompt_version: string;
  provenance_json: string;
  generated_at: string;
}

export interface ResumeGenerateResponse {
  parsed_jd: {
    title: string | null;
    seniority: string | null;
    location: string | null;
    responsibilities: string[];
    required_skills: string[];
    preferred_skills: string[];
  };
  plan: StructuredResumePlan;
  validation: {
    passed: boolean;
    errors: string[];
    checked_claims: number;
    traced_fact_ids: number[];
  };
  pdf_check: {
    passed: boolean;
    page_count?: number;
    missing_tokens: string[];
    extracted_char_count: number;
  } | null;
  resumes: ResumeRecord[];
}

export interface JobRecord {
  id: number;
  canonical_url: string;
  source: string;
  source_job_id: string | null;
  company: string;
  title: string;
  location: string;
  description: string;
  posted_at: string | null;
  status: string;
  canonical_job_id: number | null;
  dedupe_key: string;
  status_reason: string | null;
  last_refreshed_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobDetailResponse {
  job: JobRecord;
  duplicates: JobRecord[];
  canonical_job: JobRecord | null;
}

export interface AdapterInfo {
  name: string;
  policy_status: string;
  terms_url: string;
}

export interface JobMatchRecord {
  id: number;
  job_id: number;
  profile_id: number;
  eligible: boolean;
  score: number;
  confidence: number;
  confidence_label: "High" | "Medium" | "Low";
  explanation: {
    gates: { gate: string; passed: boolean; reason: string }[];
    components: {
      dimension: string;
      weight: number;
      raw_score: number;
      weighted_contribution: number;
      summary: string;
    }[];
    matched_evidence: {
      fact_id: number;
      canonical_key: string;
      value: string;
      source_path: string;
      matched_term: string;
    }[];
    missing_requirements: string[];
    assumptions: string[];
    completeness_notes: string[];
  };
  scored_at: string;
}

export type AnswerFieldClass =
  | "screening_question"
  | "salary_notice"
  | "legal_declaration"
  | "demographic";

export interface ApplicationAnswerRecord {
  id: number;
  application_id: number;
  question: string;
  field_class: AnswerFieldClass;
  answer: string;
  evidence_refs: {
    fact_id: number;
    canonical_key: string;
    value: string;
    source_path: string;
  }[];
  user_approved: boolean;
  created_at: string;
  updated_at: string;
}

export interface ApplicationRecord {
  id: number;
  job_id: number;
  resume_id: number | null;
  status: string;
  submitted_at: string | null;
  confirmation_ref: string | null;
  answers: ApplicationAnswerRecord[];
  all_answers_approved: boolean;
  created_at: string;
  updated_at: string;
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function fetchFacts(params?: {
  verified_status?: string;
  category?: string;
  q?: string;
  conflicts_only?: boolean;
}): Promise<FactsListResponse> {
  const qs = new URLSearchParams();
  if (params?.verified_status) qs.set("verified_status", params.verified_status);
  if (params?.category) qs.set("category", params.category);
  if (params?.q) qs.set("q", params.q);
  if (params?.conflicts_only) qs.set("conflicts_only", "true");
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const res = await fetch(`${API_BASE}/api/facts${suffix}`);
  return handleJson<FactsListResponse>(res);
}

export async function fetchFactDetail(factId: number): Promise<FactDetail> {
  const res = await fetch(`${API_BASE}/api/facts/${factId}`);
  return handleJson<FactDetail>(res);
}

export async function updateFact(
  factId: number,
  payload: {
    value?: string;
    category?: string;
    canonical_key?: string;
    verified_status?: VerifiedStatus;
    reason?: string;
  }
): Promise<CareerFact> {
  const res = await fetch(`${API_BASE}/api/facts/${factId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<CareerFact>(res);
}

export async function bulkVerifyImported(
  category?: string
): Promise<{ updated_count: number }> {
  const res = await fetch(`${API_BASE}/api/facts/bulk-status`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      from_status: "imported",
      to_status: "user_verified",
      category: category || null,
      reason: "User verified imported career facts",
    }),
  });
  return handleJson<{ updated_count: number }>(res);
}

export async function rollbackFact(
  factId: number,
  eventId: number
): Promise<CareerFact> {
  const res = await fetch(
    `${API_BASE}/api/facts/${factId}/rollback/${eventId}`,
    { method: "POST" }
  );
  return handleJson<CareerFact>(res);
}

export async function resolveConflictGroup(
  conflictGroupId: string,
  payload: {
    verified_fact_ids: number[];
    rejected_fact_ids: number[];
    reason?: string;
  }
): Promise<CareerFact[]> {
  const res = await fetch(
    `${API_BASE}/api/facts/conflicts/${encodeURIComponent(conflictGroupId)}/resolve`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  return handleJson<CareerFact[]>(res);
}

export async function previewImportFile(
  file: File
): Promise<ImportPreviewResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/api/imports/preview`, {
    method: "POST",
    body: form,
  });
  return handleJson<ImportPreviewResponse>(res);
}

export async function commitImport(payload: {
  staged_file: string;
  decisions: CommitMappingDecision[];
}): Promise<ImportCommitResponse> {
  const res = await fetch(`${API_BASE}/api/imports/commit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<ImportCommitResponse>(res);
}

export async function fetchProfiles(): Promise<ProfileVariant[]> {
  const res = await fetch(`${API_BASE}/api/profiles`);
  return handleJson<ProfileVariant[]>(res);
}

export async function createProfile(payload: {
  name: string;
  target_titles: string[];
  emphasis: EmphasisConfig;
  exclusions: ExclusionsConfig;
}): Promise<ProfileVariant> {
  const res = await fetch(`${API_BASE}/api/profiles`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<ProfileVariant>(res);
}

export async function updateProfile(
  variantId: number,
  payload: {
    name?: string;
    target_titles?: string[];
    emphasis?: EmphasisConfig;
    exclusions?: ExclusionsConfig;
  }
): Promise<ProfileVariant> {
  const res = await fetch(`${API_BASE}/api/profiles/${variantId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<ProfileVariant>(res);
}

export async function deleteProfile(variantId: number): Promise<void> {
  const res = await fetch(`${API_BASE}/api/profiles/${variantId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
}

export async function fetchResumes(): Promise<ResumeRecord[]> {
  const res = await fetch(`${API_BASE}/api/resumes`);
  return handleJson<ResumeRecord[]>(res);
}

export async function generateResume(payload: {
  variant_id: number;
  job_description: string;
  company_name?: string;
  formats: ("docx" | "pdf")[];
  use_ai_rewrite: boolean;
}): Promise<ResumeGenerateResponse> {
  const res = await fetch(`${API_BASE}/api/resumes/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<ResumeGenerateResponse>(res);
}

export function getResumeDownloadUrl(resumeId: number): string {
  return `${API_BASE}/api/resumes/${resumeId}/download`;
}

export async function fetchJobs(params?: {
  status?: string;
  q?: string;
  include_duplicates?: boolean;
}): Promise<JobRecord[]> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.q) qs.set("q", params.q);
  if (params?.include_duplicates === false) qs.set("include_duplicates", "false");
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const res = await fetch(`${API_BASE}/api/jobs${suffix}`);
  return handleJson<JobRecord[]>(res);
}

export async function fetchJobDetail(jobId: number): Promise<JobDetailResponse> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}`);
  return handleJson<JobDetailResponse>(res);
}

export async function fetchJobAdapters(): Promise<AdapterInfo[]> {
  const res = await fetch(`${API_BASE}/api/jobs/adapters`);
  return handleJson<AdapterInfo[]>(res);
}

export async function importManualJob(payload: {
  url: string;
  company: string;
  title: string;
  location: string;
  description: string;
}): Promise<{ job: JobRecord; deduplicated: boolean; matched_by: string | null }> {
  const res = await fetch(`${API_BASE}/api/jobs/import-manual`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateJobStatus(
  jobId: number,
  payload: { status: string; reason?: string }
): Promise<JobRecord> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<JobRecord>(res);
}

export async function refreshJob(jobId: number): Promise<JobRecord> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mark_expired: false }),
  });
  return handleJson<JobRecord>(res);
}

/** Newest first. Without a job id, returns the matches of every job. */
export async function fetchJobMatches(jobId?: number): Promise<JobMatchRecord[]> {
  const res = await fetch(`${API_BASE}/api/matches${jobId === undefined ? "" : `?job_id=${jobId}`}`);
  return handleJson<JobMatchRecord[]>(res);
}

export async function scoreJobMatch(payload: {
  job_id: number;
  profile_id: number;
}): Promise<JobMatchRecord> {
  const res = await fetch(`${API_BASE}/api/matches/score`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<JobMatchRecord>(res);
}

export async function fetchApplications(): Promise<ApplicationRecord[]> {
  const res = await fetch(`${API_BASE}/api/applications`);
  return handleJson<ApplicationRecord[]>(res);
}

export async function createApplicationPacket(payload: {
  job_id: number;
  resume_id: number | null;
  questions: { question: string }[];
}): Promise<ApplicationRecord> {
  const res = await fetch(`${API_BASE}/api/applications`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<ApplicationRecord>(res);
}

export async function updateApplicationAnswer(
  appId: number,
  answerId: number,
  payload: { answer?: string; user_approved?: boolean }
): Promise<ApplicationRecord> {
  const res = await fetch(
    `${API_BASE}/api/applications/${appId}/answers/${answerId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  return handleJson<ApplicationRecord>(res);
}

export async function approveApplication(
  appId: number
): Promise<ApplicationRecord> {
  const res = await fetch(`${API_BASE}/api/applications/${appId}/approve`, {
    method: "POST",
  });
  return handleJson<ApplicationRecord>(res);
}

export async function markApplicationSubmitted(
  appId: number,
  confirmationRef: string
): Promise<ApplicationRecord> {
  const res = await fetch(
    `${API_BASE}/api/applications/${appId}/mark-submitted`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation_ref: confirmationRef }),
    }
  );
  return handleJson<ApplicationRecord>(res);
}
