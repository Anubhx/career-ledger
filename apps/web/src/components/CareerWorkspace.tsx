"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { HeroKpiRow } from "@/components/HeroKpiRow";
import { MappingPreviewTable } from "@/components/MappingPreviewTable";
import {
  MobileDetailSheet,
  MobileFilterSheet,
} from "@/components/MobileSheets";
import { VerifiedStatusChip } from "@/components/StatusChip";
import {
  type CareerFact,
  type CommitMappingDecision,
  type FactDetail,
  type ImportPreviewResponse,
  type VerifiedStatus,
  bulkVerifyImported,
  commitImport,
  fetchFactDetail,
  fetchFacts,
  previewImportFile,
  resolveConflictGroup,
  rollbackFact,
  updateFact,
} from "@/lib/api";

const STATUS_FILTERS: { value: VerifiedStatus | ""; label: string }[] = [
  { value: "", label: "All statuses" },
  { value: "user_verified", label: "User verified" },
  { value: "needs_review", label: "Needs review" },
  { value: "imported", label: "Imported" },
  { value: "rejected", label: "Rejected" },
  { value: "stale", label: "Stale" },
];

const CATEGORY_FILTERS = [
  "",
  "identity",
  "summary",
  "experience",
  "education",
  "skill",
  "project",
  "certification",
];

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().slice(0, 16).replace("T", " ");
}

export function CareerWorkspace() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [facts, setFacts] = useState<CareerFact[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [conflictCount, setConflictCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [conflictsOnly, setConflictsOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedFactId, setSelectedFactId] = useState<number | null>(null);
  const [detail, setDetail] = useState<FactDetail | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editReason, setEditReason] = useState("");
  const [savingDetail, setSavingDetail] = useState(false);

  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [submittingImport, setSubmittingImport] = useState(false);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [detailSheetOpen, setDetailSheetOpen] = useState(false);

  const loadFacts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchFacts({
        verified_status: statusFilter || undefined,
        category: categoryFilter || undefined,
        q: searchQuery || undefined,
        conflicts_only: conflictsOnly,
      });
      setFacts(data.items);
      setCounts(data.counts);
      setConflictCount(data.conflict_count);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load facts.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, searchQuery, conflictsOnly]);

  const loadDetail = useCallback(async (factId: number) => {
    try {
      const data = await fetchFactDetail(factId);
      setDetail(data);
      setEditValue(data.fact.value);
      setEditReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load entry.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchFacts({
      verified_status: statusFilter || undefined,
      category: categoryFilter || undefined,
      q: searchQuery || undefined,
      conflicts_only: conflictsOnly,
    })
      .then((data) => {
        if (!cancelled) {
          setFacts(data.items);
          setCounts(data.counts);
          setConflictCount(data.conflict_count);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load facts."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [statusFilter, categoryFilter, searchQuery, conflictsOnly]);

  useEffect(() => {
    if (selectedFactId === null) return;
    let cancelled = false;
    fetchFactDetail(selectedFactId)
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
          setEditValue(data.fact.value);
          setEditReason("");
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load entry."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedFactId]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      const res = await previewImportFile(file);
      setPreview(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to preview JSON file."
      );
    }
  }

  async function handleCommitImport(decisions: CommitMappingDecision[]) {
    if (!preview) return;
    setSubmittingImport(true);
    setError(null);
    try {
      const result = await commitImport({
        staged_file: preview.staged_file,
        decisions,
      });
      setPreview(null);
      setNotice(
        `Committed ${result.created_count} entries (${result.conflict_count} conflicts flagged for review, ${result.skipped_count} skipped).`
      );
      await loadFacts();
      if (result.created_facts.length > 0) {
        setSelectedFactId(result.created_facts[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to commit import.");
    } finally {
      setSubmittingImport(false);
    }
  }

  async function handleStatusChange(nextStatus: VerifiedStatus) {
    if (!detail) return;
    setSavingDetail(true);
    setError(null);
    try {
      await updateFact(detail.fact.id, {
        verified_status: nextStatus,
        reason: `Status set to ${nextStatus}`,
      });
      await Promise.all([loadFacts(), loadDetail(detail.fact.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setSavingDetail(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setSavingDetail(true);
    setError(null);
    try {
      await updateFact(detail.fact.id, {
        value: editValue,
        reason: editReason.trim() || "Manual edit",
      });
      await Promise.all([loadFacts(), loadDetail(detail.fact.id)]);
      setNotice("Saved edit to audit log.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save edit.");
    } finally {
      setSavingDetail(false);
    }
  }

  async function handleRollback(eventId: number) {
    if (!detail) return;
    setSavingDetail(true);
    setError(null);
    try {
      await rollbackFact(detail.fact.id, eventId);
      await Promise.all([loadFacts(), loadDetail(detail.fact.id)]);
      setNotice("Rolled back entry to previous value.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rollback.");
    } finally {
      setSavingDetail(false);
    }
  }

  async function handleResolveConflict(keepFactId: number) {
    if (!detail?.fact.conflict_group_id) return;
    setSavingDetail(true);
    setError(null);
    try {
      const rejectIds = detail.conflicts
        .filter((c) => c.id !== keepFactId)
        .map((c) => c.id);
      await resolveConflictGroup(detail.fact.conflict_group_id, {
        verified_fact_ids: [keepFactId],
        rejected_fact_ids: rejectIds,
        reason: "User selected authoritative source value",
      });
      await Promise.all([loadFacts(), loadDetail(keepFactId)]);
      setSelectedFactId(keepFactId);
      setNotice("Conflict resolved and recorded in audit log.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to resolve conflict."
      );
    } finally {
      setSavingDetail(false);
    }
  }

  async function handleBulkVerify() {
    setSavingDetail(true);
    setError(null);
    setNotice(null);
    try {
      const res = await bulkVerifyImported(categoryFilter || undefined);
      await loadFacts();
      if (selectedFactId !== null) {
        await loadDetail(selectedFactId);
      }
      setNotice(`Verified ${res.updated_count} imported career facts.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to verify imported facts."
      );
    } finally {
      setSavingDetail(false);
    }
  }

  const totalCount = Object.values(counts).reduce((a, b) => a + b, 0);

  const filterContent = (
    <div className="space-y-5 text-[15px] sm:text-[13px]">
      <div>
        <label
          htmlFor="fact-search"
          className="block font-medium text-[var(--ink)] mb-1.5"
        >
          Search
        </label>
        <input
          id="fact-search"
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter value or path"
          className="w-full min-h-[44px] sm:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-[15px] sm:text-[13px] text-[var(--ink)]"
        />
      </div>

      <div>
        <p className="font-medium text-[var(--ink)] mb-1.5">
          Verification status
        </p>
        <ul className="space-y-1">
          {STATUS_FILTERS.map((sf) => {
            const count =
              sf.value === "" ? totalCount : (counts[sf.value] ?? 0);
            const active = statusFilter === sf.value && !conflictsOnly;
            return (
              <li key={sf.label}>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter(sf.value);
                    setConflictsOnly(false);
                  }}
                  className={
                    active
                      ? "w-full min-h-[44px] sm:min-h-0 flex items-center justify-between rounded px-2.5 py-2 sm:px-2 sm:py-1 text-left font-medium bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)]"
                      : "w-full min-h-[44px] sm:min-h-0 flex items-center justify-between rounded px-2.5 py-2 sm:px-2 sm:py-1 text-left text-[var(--slate)] hover:text-[var(--ink)]"
                  }
                >
                  <span>{sf.label}</span>
                  <span>{count}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="border-t border-[var(--line)] pt-3">
        <button
          type="button"
          onClick={() => setConflictsOnly((prev) => !prev)}
          className={
            conflictsOnly
              ? "w-full min-h-[44px] sm:min-h-0 flex items-center justify-between rounded px-2.5 py-2 sm:px-2 sm:py-1.5 text-left font-medium bg-[var(--surface)] text-[var(--review)] border border-[var(--review)]"
              : "w-full min-h-[44px] sm:min-h-0 flex items-center justify-between rounded px-2.5 py-2 sm:px-2 sm:py-1.5 text-left text-[var(--slate)] hover:text-[var(--ink)]"
          }
        >
          <span>Conflicts only</span>
          <span>{conflictCount}</span>
        </button>
      </div>

      <div className="border-t border-[var(--line)] pt-3">
        <label
          htmlFor="category-filter"
          className="block font-medium text-[var(--ink)] mb-1.5"
        >
          Category
        </label>
        <select
          id="category-filter"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="w-full min-h-[44px] sm:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-[15px] sm:text-[13px] text-[var(--ink)]"
        >
          {CATEGORY_FILTERS.map((cat) => (
            <option key={cat || "all"} value={cat}>
              {cat ? cat : "All categories"}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  const detailContent = !detail ? (
    <p className="text-[15px] lg:text-[13px] text-[var(--slate)]">
      Select a row in the table to inspect provenance, resolve conflicts, change
      verification status, or roll back edits.
    </p>
  ) : (
    <div className="space-y-4 text-[15px] lg:text-[13px]">
      <dl className="space-y-2.5 border-b border-[var(--line)] pb-3">
        <div>
          <dt className="text-[var(--slate)]">Status</dt>
          <dd className="mt-0.5">
            <VerifiedStatusChip status={detail.fact.verified_status} />
          </dd>
        </div>
        <div>
          <dt className="text-[var(--slate)]">Canonical key</dt>
          <dd
            className="mt-0.5 text-[12px] text-[var(--ink)]"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {detail.fact.canonical_key}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--slate)]">Source path</dt>
          <dd
            className="mt-0.5 text-[12px] text-[var(--slate)] break-all"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {detail.fact.source_path}
          </dd>
        </div>
      </dl>

      {/* Conflict Resolution */}
      {detail.conflicts.length > 1 ? (
        <div className="border border-[var(--review)] bg-[var(--surface)] p-3 space-y-2.5">
          <p className="font-medium text-[var(--review)]">
            Conflicting source values detected
          </p>
          <p className="text-[13px] lg:text-[12px] text-[var(--slate)]">
            Both values are preserved. Choose which source value to verify; the
            other will be marked rejected.
          </p>
          <ul className="space-y-2">
            {detail.conflicts.map((conflict) => (
              <li
                key={conflict.id}
                className="border border-[var(--line)] p-2.5 space-y-1.5"
              >
                <div className="font-medium text-[var(--ink)]">
                  {conflict.value}
                </div>
                <div
                  className="text-[11px] text-[var(--slate)] break-all"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {conflict.source_path}
                </div>
                <button
                  type="button"
                  disabled={savingDetail}
                  onClick={() => handleResolveConflict(conflict.id)}
                  className="min-h-[44px] lg:min-h-0 rounded border border-[var(--ledger)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] font-medium text-[var(--ledger)] hover:bg-[var(--paper)]"
                >
                  Verify this value
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Verification workflow */}
      <div className="space-y-2 border-b border-[var(--line)] pb-3">
        <p className="font-medium text-[var(--ink)]">Verification workflow</p>
        <div className="flex flex-wrap gap-2 lg:gap-1.5">
          <button
            type="button"
            disabled={savingDetail}
            onClick={() => handleStatusChange("user_verified")}
            className="min-h-[44px] lg:min-h-0 rounded border border-[var(--verified)] bg-[var(--surface)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] font-medium text-[var(--verified)]"
          >
            Verify
          </button>
          <button
            type="button"
            disabled={savingDetail}
            onClick={() => handleStatusChange("needs_review")}
            className="min-h-[44px] lg:min-h-0 rounded border border-[var(--review)] bg-[var(--surface)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] font-medium text-[var(--review)]"
          >
            Needs review
          </button>
          <button
            type="button"
            disabled={savingDetail}
            onClick={() => handleStatusChange("stale")}
            className="min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] font-medium text-[var(--slate)]"
          >
            Mark stale
          </button>
          <button
            type="button"
            disabled={savingDetail}
            onClick={() => handleStatusChange("rejected")}
            className="min-h-[44px] lg:min-h-0 rounded border border-[var(--stale)] bg-[var(--surface)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] font-medium text-[var(--stale)]"
          >
            Reject
          </button>
        </div>
      </div>

      {/* Manual Edit */}
      <form
        onSubmit={handleSaveEdit}
        className="space-y-2 border-b border-[var(--line)] pb-3"
      >
        <label
          htmlFor="edit-fact-value"
          className="block font-medium text-[var(--ink)]"
        >
          Edit value
        </label>
        <textarea
          id="edit-fact-value"
          rows={3}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          className="w-full rounded border border-[var(--line)] bg-[var(--surface)] p-2 text-[15px] lg:text-[13px] text-[var(--ink)]"
        />
        <label
          htmlFor="edit-fact-reason"
          className="block text-[13px] lg:text-[12px] text-[var(--slate)]"
        >
          Change reason
        </label>
        <input
          id="edit-fact-reason"
          type="text"
          value={editReason}
          onChange={(e) => setEditReason(e.target.value)}
          placeholder="Optional audit note"
          className="w-full min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[15px] lg:text-[13px] text-[var(--ink)]"
        />
        <button
          type="submit"
          disabled={savingDetail}
          className="min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 lg:px-3 lg:py-1.5 text-[14px] lg:text-[12px] font-medium text-[var(--ink)] hover:border-[var(--ledger)]"
        >
          Save edit
        </button>
      </form>

      {/* Audit Log & Rollback */}
      <div className="space-y-2">
        <p className="font-medium text-[var(--ink)]">Change log</p>
        <ul className="space-y-2">
          {detail.audit_events.map((ev) => {
            let hasBefore = false;
            try {
              const parsed = JSON.parse(ev.metadata_json) as {
                before?: unknown;
              };
              hasBefore = Boolean(parsed.before);
            } catch {
              hasBefore = false;
            }
            return (
              <li
                key={ev.id}
                className="border border-[var(--line)] bg-[var(--surface)] p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[var(--ink)]">
                    {ev.action}
                  </span>
                  <span
                    className="text-[11px] text-[var(--slate)]"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {formatDate(ev.timestamp)}
                  </span>
                </div>
                <div className="text-[12px] text-[var(--slate)]">
                  actor: {ev.actor}
                </div>
                {hasBefore ? (
                  <button
                    type="button"
                    disabled={savingDetail}
                    onClick={() => handleRollback(ev.id)}
                    className="mt-1 min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] px-3 py-1.5 lg:px-2 lg:py-0.5 text-[13px] lg:text-[12px] font-medium text-[var(--ledger)] hover:border-[var(--ledger)]"
                  >
                    Rollback to before
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );

  return (
    <AppShell
      activeNav="career"
      footerLabel="Human approval required for all external submissions"
    >
      {/* Three-zone workspace */}
      <main className="grid flex-1 grid-cols-1 sm:grid-cols-[172px_1fr] lg:grid-cols-[210px_1fr_320px]">
        {/* Left zone: Filters (tablet & desktop) */}
        <aside
          aria-label="Filters"
          className="hidden sm:block border-r border-[var(--line)] bg-[var(--paper)] p-4 lg:p-5"
        >
          <h2
            className="text-[15px] font-semibold text-[var(--ink)] mb-4"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Filters
          </h2>
          {filterContent}
        </aside>

        {/* Center zone: Mapping Preview or Career Facts Table */}
        <section
          aria-labelledby="ledger-heading"
          className="border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--surface)] p-5 min-w-0"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileSelect}
            className="sr-only"
            aria-label="Upload profile JSON"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h1
                id="ledger-heading"
                className="text-[24px] leading-[1.25] font-semibold text-[var(--ink)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Career Facts
              </h1>
              <p className="text-[13px] text-[var(--slate)] mt-0.5 max-w-[70ch]">
                Verified career entries with source provenance and audit
                history.
              </p>
            </div>
            {!preview ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(true)}
                  className="sm:hidden min-h-[44px] rounded border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[15px] font-medium text-[var(--ink)]"
                >
                  Filters
                </button>
                {(counts["imported"] ?? 0) > 0 ? (
                  <button
                    type="button"
                    disabled={savingDetail}
                    onClick={handleBulkVerify}
                    className="min-h-[44px] lg:min-h-0 rounded border border-[var(--verified)] bg-[var(--surface)] px-3 py-2 text-[15px] sm:text-[13px] font-medium text-[var(--verified)]"
                  >
                    Verify all imported ({counts["imported"]})
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] lg:min-h-0 rounded bg-[var(--ledger)] px-3.5 py-2 text-[15px] sm:text-[13px] font-medium text-[var(--ledger-ink)]"
                >
                  Import profile JSON
                </button>
              </div>
            ) : null}
          </div>

          {!preview ? (
            <HeroKpiRow
              items={[
                { label: "User verified", value: counts["user_verified"] ?? 0 },
                { label: "Needing review", value: counts["needs_review"] ?? 0 },
                { label: "Conflicts", value: conflictCount },
                { label: "Total facts", value: totalCount },
              ]}
            />
          ) : null}

          {error ? (
            <div
              role="alert"
              className="mb-4 border border-[var(--stale)] bg-[var(--paper)] px-3 py-2 text-[13px] text-[var(--stale)]"
            >
              {error}
            </div>
          ) : null}

          {notice ? (
            <div
              role="status"
              className="mb-4 border border-[var(--verified)] bg-[var(--paper)] px-3 py-2 text-[13px] text-[var(--verified)]"
            >
              {notice}
            </div>
          ) : null}

          {preview ? (
            <MappingPreviewTable
              preview={preview}
              submitting={submittingImport}
              onCancel={() => setPreview(null)}
              onCommit={handleCommitImport}
            />
          ) : (
            <>
              {/* Mobile stacked card rows (<640px) */}
              <div className="sm:hidden space-y-2.5">
                {loading ? (
                  <p className="py-4 text-[15px] text-[var(--slate)]">
                    Loading career facts...
                  </p>
                ) : facts.length === 0 ? (
                  <div className="border border-[var(--line)] bg-[var(--surface)] p-4 text-[15px] text-[var(--slate)]">
                    <p className="font-medium text-[var(--ink)] mb-1">
                      No career facts match the current filter
                    </p>
                    <p>
                      Import a JSON profile to stage fields in the mapping
                      preview, or clear your active filters.
                    </p>
                  </div>
                ) : (
                  facts.map((fact) => {
                    const selected = fact.id === selectedFactId;
                    const jsonFragment =
                      fact.source_path.split("#")[1] ?? fact.source_path;
                    return (
                      <div
                        key={fact.id}
                        className={
                          selected
                            ? "border border-[var(--ledger)] bg-[var(--paper)] p-3.5 space-y-2"
                            : "border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-2"
                        }
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFactId(fact.id);
                            setDetailSheetOpen(true);
                          }}
                          className="w-full min-h-[44px] flex items-start justify-between gap-2 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-medium text-[var(--slate)]">
                              {fact.category}
                            </div>
                            <div className="text-[15px] font-medium text-[var(--ink)] break-words mt-0.5">
                              {fact.value}
                            </div>
                          </div>
                          <div className="shrink-0">
                            <VerifiedStatusChip status={fact.verified_status} />
                          </div>
                        </button>
                        <details className="border-t border-[var(--line)] pt-1.5">
                          <summary className="cursor-pointer min-h-[44px] flex items-center text-[13px] font-medium text-[var(--ledger)] select-none">
                            View provenance
                          </summary>
                          <div
                            className="pb-1 space-y-1 text-[12px] text-[var(--slate)] break-all"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            <div>key: {fact.canonical_key}</div>
                            <div>path: {jsonFragment}</div>
                            <div>updated: {formatDate(fact.updated_at)}</div>
                          </div>
                        </details>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Tablet & Desktop dense table (640px+) */}
              <div className="hidden sm:block overflow-x-auto border border-[var(--line)]">
                <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--paper)] text-[var(--ink)]">
                    <th scope="col" className="px-3 py-2 font-medium">
                      Category
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Claim
                    </th>
                    <th
                      scope="col"
                      className="hidden lg:table-cell px-3 py-2 font-medium"
                    >
                      Source path
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Status
                    </th>
                    <th
                      scope="col"
                      className="hidden lg:table-cell px-3 py-2 font-medium text-right"
                    >
                      Updated
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-6 text-[13px] text-[var(--slate)]"
                      >
                        Loading career facts...
                      </td>
                    </tr>
                  ) : facts.length === 0 ? (
                    <tr className="bg-[var(--surface)]">
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-left text-[13px] text-[var(--slate)]"
                      >
                        <p className="font-medium text-[var(--ink)] mb-1">
                          No career facts match the current filter
                        </p>
                        <p className="max-w-[65ch]">
                          Import a JSON profile to stage fields in the mapping
                          preview, or clear your active filters.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    facts.map((fact, idx) => {
                      const selected = fact.id === selectedFactId;
                      const isZebra = idx % 2 === 1;
                      const jsonFragment =
                        fact.source_path.split("#")[1] ?? fact.source_path;
                      return (
                        <tr
                          key={fact.id}
                          onClick={() => {
                            setSelectedFactId(fact.id);
                            setDetailSheetOpen(true);
                          }}
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedFactId(fact.id);
                              setDetailSheetOpen(true);
                            }
                          }}
                          className={
                            selected
                              ? "cursor-pointer border-b border-[var(--line)] bg-[var(--paper)] ring-1 ring-inset ring-[var(--ledger)]"
                              : isZebra
                                ? "cursor-pointer border-b border-[var(--line)] bg-[var(--paper)] hover:bg-[var(--line)]/25"
                                : "cursor-pointer border-b border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--line)]/25"
                          }
                        >
                          <td className="px-2.5 lg:px-3 py-2 align-top font-medium text-[var(--ink)] max-w-[115px] break-words lg:max-w-none lg:whitespace-nowrap">
                            <div>{fact.category}</div>
                            <div
                              className="text-[12px] font-normal text-[var(--slate)]"
                              style={{ fontFamily: "var(--font-mono)" }}
                            >
                              {fact.canonical_key}
                            </div>
                          </td>
                          <td className="px-2.5 lg:px-3 py-2 align-top text-[var(--ink)] max-w-[150px] lg:max-w-[280px] break-words [overflow-wrap:anywhere]">
                            {fact.value}
                            {fact.conflict_group_id ? (
                              <span className="ml-2 inline-flex items-center gap-1 text-[12px] font-medium text-[var(--review)]">
                                (Conflict)
                              </span>
                            ) : null}
                          </td>
                          <td
                            className="hidden lg:table-cell px-3 py-2 align-top text-[12px] text-[var(--slate)] max-w-[180px] break-all"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {jsonFragment}
                          </td>
                          <td className="px-3 py-2 align-top whitespace-nowrap">
                            <VerifiedStatusChip status={fact.verified_status} />
                          </td>
                          <td
                            className="hidden lg:table-cell px-3 py-2 align-top text-right text-[12px] text-[var(--slate)] whitespace-nowrap"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {formatDate(fact.updated_at)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              </div>
            </>
          )}
        </section>

        {/* Right zone: Entry detail (desktop only; mobile/tablet use MobileDetailSheet) */}
        <aside
          aria-label="Entry details"
          className="hidden lg:flex bg-[var(--surface)] border-l border-[var(--line)] p-5 flex-col gap-5"
          style={{ boxShadow: "var(--shadow-sm)" }}
        >
          <div>
            <h2
              className="text-[15px] font-semibold text-[var(--ink)] mb-3"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Entry Detail
            </h2>
            {detailContent}
          </div>
        </aside>
      </main>

      <MobileFilterSheet
        open={filtersOpen}
        title="Filters"
        onClose={() => setFiltersOpen(false)}
      >
        {filterContent}
      </MobileFilterSheet>

      <MobileDetailSheet
        open={detailSheetOpen && detail !== null}
        title="Entry Detail"
        backLabel="Career Facts"
        onClose={() => setDetailSheetOpen(false)}
      >
        {detailContent}
      </MobileDetailSheet>
    </AppShell>
  );
}
