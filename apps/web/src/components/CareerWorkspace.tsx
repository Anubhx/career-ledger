"use client";

import { Search, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { MappingPreviewTable } from "@/components/MappingPreviewTable";
import { FactDetailPanel } from "@/components/career/FactDetailPanel";
import { Page, PageHeader, Offline } from "@/components/ui/Page";
import { Sheet } from "@/components/ui/Sheet";
import { Button, Notice, Skeleton, Status, field } from "@/components/ui/controls";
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
import { FACT_STATUS, factStatus, sentence } from "@/lib/jobLabels";
import { cn } from "@/lib/utils";

const DESKTOP = 1024;
const CATEGORIES = ["identity", "summary", "experience", "education", "skill", "project", "certification"];

type Message = { tone: "good" | "bad"; title: string };

export function CareerWorkspace() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const request = useRef(0);

  const [data, setData] = useState<{ items: CareerFact[]; counts: Record<string, number>; conflicts: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [conflictsOnly, setConflictsOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<FactDetail | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);

  const load = useCallback(() => {
    const turn = ++request.current;
    return fetchFacts({
      verified_status: status || undefined,
      category: category || undefined,
      q: query || undefined,
      conflicts_only: conflictsOnly,
    }).then(
      (next) => {
        if (turn !== request.current) return; // a later search has already answered
        setData({ items: next.items, counts: next.counts, conflicts: next.conflict_count });
        setFailed(false);
      },
      () => {
        if (turn === request.current) setFailed(true);
      }
    );
  }, [status, category, query, conflictsOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadDetail = useCallback(
    (id: number) =>
      fetchFactDetail(id).then(setDetail, (err: unknown) =>
        setMessage({ tone: "bad", title: err instanceof Error ? err.message : "That entry could not be loaded." })
      ),
    []
  );

  function open(id: number) {
    setSelectedId(id);
    setMessage(null);
    void loadDetail(id);
    if (window.innerWidth < DESKTOP) setSheetOpen(true);
  }

  async function run(work: () => Promise<string>, fallback: string) {
    setBusy(true);
    setMessage(null);
    try {
      const title = await work();
      setMessage({ tone: "good", title });
    } catch (err) {
      setMessage({ tone: "bad", title: err instanceof Error ? err.message : fallback });
    } finally {
      setBusy(false);
    }
  }

  const shown = detail && detail.fact.id === selectedId ? detail : null;

  async function chooseFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setMessage(null);
    try {
      setPreview(await previewImportFile(file));
    } catch (err) {
      setMessage({ tone: "bad", title: err instanceof Error ? err.message : "That file could not be read." });
    }
  }

  async function saveImport(decisions: CommitMappingDecision[]) {
    if (!preview) return;
    await run(async () => {
      const result = await commitImport({ staged_file: preview.staged_file, decisions });
      setPreview(null);
      await load();
      const first = result.created_facts[0];
      if (first) {
        setSelectedId(first.id);
        await loadDetail(first.id);
      }
      return `Saved ${result.created_count} facts. ${result.conflict_count} disagree with saved ones, ${result.skipped_count} skipped.`;
    }, "The import could not be saved.");
  }

  const changeStatus = (next: VerifiedStatus) =>
    shown &&
    run(async () => {
      await updateFact(shown.fact.id, { verified_status: next, reason: `Status set to ${next}` });
      await Promise.all([load(), loadDetail(shown.fact.id)]);
      return `Marked ${factStatus(next).label.toLowerCase()}.`;
    }, "The status could not be changed.");

  const saveEdit = (value: string, reason: string) =>
    shown &&
    run(async () => {
      await updateFact(shown.fact.id, { value, reason: reason.trim() || "Manual edit" });
      await Promise.all([load(), loadDetail(shown.fact.id)]);
      return "Edit saved to the history.";
    }, "The edit could not be saved.");

  const rollback = (eventId: number) =>
    shown &&
    run(async () => {
      await rollbackFact(shown.fact.id, eventId);
      await Promise.all([load(), loadDetail(shown.fact.id)]);
      return "The earlier value is back.";
    }, "That change could not be undone.");

  const resolve = (keepId: number) => {
    const group = shown?.fact.conflict_group_id;
    if (!group) return;
    void run(async () => {
      await resolveConflictGroup(group, {
        verified_fact_ids: [keepId],
        rejected_fact_ids: shown.conflicts.filter((item) => item.id !== keepId).map((item) => item.id),
        reason: "User selected authoritative source value",
      });
      setSelectedId(keepId);
      await Promise.all([load(), loadDetail(keepId)]);
      return "Sorted. The choice is in the history.";
    }, "The disagreement could not be resolved.");
  };

  const verifyImported = () =>
    run(async () => {
      const result = await bulkVerifyImported(category || undefined);
      await load();
      if (selectedId !== null) await loadDetail(selectedId);
      return `Verified ${result.updated_count} imported facts.`;
    }, "The imported facts could not be verified.");

  const counts = data?.counts ?? {};
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const toReview = (counts.needs_review ?? 0) + (counts.imported ?? 0);
  const conflicts = data?.conflicts ?? 0;
  const imported = counts.imported ?? 0;
  const filtered = Boolean(status || category || query || conflictsOnly);
  const needs = [
    toReview > 0 && `${toReview} ${toReview === 1 ? "fact needs" : "facts need"} your review`,
    conflicts > 0 && `${conflicts} ${conflicts === 1 ? "disagreement" : "disagreements"} to settle`,
  ].filter(Boolean);
  const summary = !data ? (
    failed ? "Not loaded" : "Loading your facts"
  ) : total === 0 ? (
    "No facts yet"
  ) : needs.length > 0 ? (
    <>
      <span className="font-medium text-review">{needs.join(", ")}</span> out of {total}
    </>
  ) : (
    `Nothing needs you right now. ${total} facts on record.`
  );

  const messageBar = message ? <Notice tone={message.tone} title={message.title} /> : null;
  const panel = shown ? (
    <FactDetailPanel
      key={`${shown.fact.id}-${shown.fact.updated_at}`}
      detail={shown}
      busy={busy}
      onStatus={(next) => void changeStatus(next)}
      onSave={(value, reason) => void saveEdit(value, reason)}
      onRollback={(id) => void rollback(id)}
      onResolve={resolve}
    />
  ) : (
    <p className="text-ui text-slate">Choose a fact to see where it came from, edit it or undo a change.</p>
  );

  return (
    <AppShell activeNav="career" footerLabel="Nothing is sent anywhere without your approval">
      <Page>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={chooseFile}
          className="sr-only"
          tabIndex={-1}
          aria-label="Upload profile JSON"
        />
        <PageHeader
          title="Career Facts"
          summary={summary}
          actions={
            data && !preview ? (
              <>
                {imported > 0 ? (
                  <Button disabled={busy} onClick={() => void verifyImported()}>
                    Verify {category ? `imported ${category}` : `all ${imported} imported`}
                  </Button>
                ) : null}
                <Button variant="primary" onClick={() => fileInputRef.current?.click()}>
                  <Upload aria-hidden="true" className="size-4" />
                  Import profile
                </Button>
              </>
            ) : null
          }
        />
        {failed ? <Offline what="facts" onRetry={() => void load()} /> : null}
        {messageBar && !sheetOpen ? messageBar : null}

        {preview ? (
          <MappingPreviewTable preview={preview} submitting={busy} onCancel={() => setPreview(null)} onCommit={saveImport} />
        ) : !data ? (
          failed ? null : (
            <div className="pane px-4 sm:px-6">
              <Skeleton label="Loading career facts" rows={6} />
            </div>
          )
        ) : total === 0 && !filtered ? (
          <div className="pane px-4 py-10 sm:px-6">
            <p className="font-display text-title font-semibold">Import your first profile</p>
            <p className="mt-1 max-w-[56ch] text-ui text-slate">
              Choose a profile JSON file. You check every field before it is saved, and nothing counts until you verify it.
            </p>
          </div>
        ) : (
          <div className="grid flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
            <section aria-label="Facts" className="pane min-w-0 p-3 sm:p-4">
              <div className="mb-3 flex flex-wrap gap-2">
                <div className="relative min-w-0 flex-1 basis-52">
                  <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate" />
                  <input
                    type="search"
                    aria-label="Search facts by claim or source"
                    placeholder="Search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className={cn(field, "pl-9")}
                  />
                </div>
                <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className={cn(field, "w-auto")}>
                  <option value="">Any status</option>
                  {Object.entries(FACT_STATUS).map(([value, info]) => (
                    <option key={value} value={value}>
                      {info.label}
                      {counts[value] ? ` (${counts[value]})` : ""}
                    </option>
                  ))}
                </select>
                <select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)} className={cn(field, "w-auto")}>
                  <option value="">Any category</option>
                  {CATEGORIES.map((name) => (
                    <option key={name} value={name}>
                      {sentence(name)}
                    </option>
                  ))}
                </select>
                {conflicts > 0 || conflictsOnly ? (
                  <Button aria-pressed={conflictsOnly} variant={conflictsOnly ? "primary" : "secondary"} onClick={() => setConflictsOnly((on) => !on)}>
                    Disagreements only
                  </Button>
                ) : null}
              </div>

              {data.items.length === 0 ? (
                <div className="space-y-3 px-1 py-4 text-ui">
                  <p>No facts match these filters.</p>
                  <Button
                    onClick={() => {
                      setQuery("");
                      setStatus("");
                      setCategory("");
                      setConflictsOnly(false);
                    }}
                  >
                    Show all facts
                  </Button>
                </div>
              ) : (
                <table className="w-full table-fixed border-collapse text-left text-ui">
                  <thead>
                    <tr className="border-b border-line text-caption text-slate">
                      <th scope="col" className="px-2 py-2 font-medium">Claim</th>
                      <th scope="col" className="hidden w-32 px-2 py-2 font-medium sm:table-cell">Category</th>
                      <th scope="col" className="w-36 px-2 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((fact) => {
                      const info = factStatus(fact.verified_status);
                      const selected = fact.id === selectedId;
                      return (
                        <tr
                          key={fact.id}
                          onClick={() => open(fact.id)}
                          className={cn("cursor-pointer border-b border-line transition-colors hover:bg-ledger-soft", selected && "bg-ledger-soft")}
                        >
                          <td className="px-2 py-2.5 align-top">
                            <button type="button" aria-current={selected ? "true" : undefined} className="min-h-6 w-full text-left break-words">
                              {fact.value}
                            </button>
                            {fact.conflict_group_id ? <Status tone="you">Disagrees</Status> : null}
                            <span className="block text-caption text-slate sm:hidden">{sentence(fact.category)}</span>
                          </td>
                          <td className="hidden px-2 py-2.5 align-top text-slate sm:table-cell">{sentence(fact.category)}</td>
                          <td className="px-2 py-2.5 align-top">
                            <Status tone={info.tone}>{info.label}</Status>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </section>
            <aside
              aria-label="Entry details"
              className="pane hidden min-w-0 p-5 lg:sticky lg:top-3 lg:block lg:max-h-[calc(100dvh-1.5rem)] lg:self-start lg:overflow-y-auto"
            >
              {panel}
            </aside>
          </div>
        )}
      </Page>
      <Sheet open={sheetOpen && shown !== null} title="Entry" size="full" belowWidth={DESKTOP} onClose={() => setSheetOpen(false)}>
        {messageBar ? <div className="mb-4">{messageBar}</div> : null}
        {panel}
      </Sheet>
    </AppShell>
  );
}
