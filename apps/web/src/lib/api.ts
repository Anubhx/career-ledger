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
