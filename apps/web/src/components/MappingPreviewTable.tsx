"use client";

import { useState } from "react";

import { MappingStatusChip } from "@/components/StatusChip";
import type {
  CommitMappingDecision,
  ImportPreviewResponse,
} from "@/lib/api";

const CATEGORIES = [
  "identity",
  "summary",
  "experience",
  "education",
  "skill",
  "project",
  "certification",
  "award",
  "publication",
];

interface EditableRow {
  source_path: string;
  value: string;
  category: string;
  canonical_key: string;
  mapping_status: ImportPreviewResponse["items"][number]["mapping_status"];
  existing_value: string | null;
  action: "commit" | "skip";
}

export function MappingPreviewTable({
  preview,
  submitting,
  onCancel,
  onCommit,
}: {
  preview: ImportPreviewResponse;
  submitting: boolean;
  onCancel: () => void;
  onCommit: (decisions: CommitMappingDecision[]) => Promise<void>;
}) {
  const [rows, setRows] = useState<EditableRow[]>(() =>
    preview.items.map((item) => ({
      source_path: item.source_path,
      value: item.value,
      category: item.category ?? "",
      canonical_key: item.canonical_key ?? "",
      mapping_status: item.mapping_status,
      existing_value: item.existing_value,
      action:
        item.mapping_status === "duplicate" ||
        item.mapping_status === "unresolved"
          ? "skip"
          : "commit",
    }))
  );

  function updateRow(idx: number, patch: Partial<EditableRow>) {
    setRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  }

  const commitCount = rows.filter(
    (r) => r.action === "commit" && r.category.trim() && r.canonical_key.trim()
  ).length;

  async function handleCommit() {
    const decisions: CommitMappingDecision[] = rows.map((r) => ({
      source_path: r.source_path,
      value: r.value,
      category: r.category.trim() || null,
      canonical_key: r.canonical_key.trim() || null,
      action:
        r.action === "commit" && r.category.trim() && r.canonical_key.trim()
          ? "commit"
          : "skip",
    }));
    await onCommit(decisions);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--line)] pb-3">
        <div>
          <h2
            className="text-[18px] font-semibold text-[var(--ink)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Mapping preview
          </h2>
          <p className="text-[13px] text-[var(--slate)] mt-0.5 max-w-[70ch]">
            Original file was copied read-only to{" "}
            <span
              className="text-[12px] text-[var(--ink)]"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {preview.staged_file}
            </span>
            . Assign canonical fields to unresolved rows or leave them skipped
            before committing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--paper)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCommit}
            disabled={submitting || commitCount === 0}
            className="rounded bg-[var(--ledger)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--ledger-ink)] disabled:opacity-50"
          >
            {submitting
              ? "Committing..."
              : `Commit ${commitCount} entries`}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-6 text-[13px] text-[var(--slate)]">
        <span>Total fields: {preview.total_fields}</span>
        <span>Mapped: {preview.mapped_count}</span>
        <span className="text-[var(--review)] font-medium">
          Unresolved: {preview.unresolved_count}
        </span>
        <span className="text-[var(--review)] font-medium">
          Conflicts: {preview.conflict_count}
        </span>
        <span>Duplicates: {preview.duplicate_count}</span>
      </div>

      <div className="overflow-x-auto border border-[var(--line)]">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-[var(--line)] bg-[var(--paper)] text-[var(--ink)]">
              <th scope="col" className="px-3 py-2 font-medium">
                Source path
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Value
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Canonical category
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Canonical key
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Status
              </th>
              <th scope="col" className="px-3 py-2 font-medium text-right">
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const jsonFragment = row.source_path.split("#")[1] ?? row.source_path;
              const isZebra = idx % 2 === 1;
              return (
                <tr
                  key={row.source_path}
                  className={
                    isZebra
                      ? "border-b border-[var(--line)] bg-[var(--paper)]"
                      : "border-b border-[var(--line)] bg-[var(--surface)]"
                  }
                >
                  <td
                    className="px-3 py-2 align-top text-[12px] text-[var(--slate)] break-all max-w-[220px]"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {jsonFragment}
                  </td>
                  <td className="px-3 py-2 align-top text-[var(--ink)] max-w-[260px]">
                    <div className="break-words">{row.value}</div>
                    {row.mapping_status === "conflict" && row.existing_value ? (
                      <div className="mt-1 text-[12px] text-[var(--review)]">
                        Existing: {row.existing_value} (both preserved on commit)
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 align-top">
                    <select
                      aria-label={`Category for ${jsonFragment}`}
                      value={row.category}
                      onChange={(e) =>
                        updateRow(idx, {
                          category: e.target.value,
                          action:
                            e.target.value && row.canonical_key
                              ? "commit"
                              : row.action,
                        })
                      }
                      className="w-full rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[13px] text-[var(--ink)]"
                    >
                      <option value="">Unresolved</option>
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2 align-top">
                    <input
                      aria-label={`Canonical key for ${jsonFragment}`}
                      type="text"
                      value={row.canonical_key}
                      placeholder="e.g. identity.github"
                      onChange={(e) =>
                        updateRow(idx, {
                          canonical_key: e.target.value,
                          action:
                            row.category && e.target.value
                              ? "commit"
                              : row.action,
                        })
                      }
                      className="w-full rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[12px] text-[var(--ink)]"
                      style={{ fontFamily: "var(--font-mono)" }}
                    />
                  </td>
                  <td className="px-3 py-2 align-top whitespace-nowrap">
                    <MappingStatusChip status={row.mapping_status} />
                  </td>
                  <td className="px-3 py-2 align-top text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        updateRow(idx, {
                          action: row.action === "commit" ? "skip" : "commit",
                        })
                      }
                      className={
                        row.action === "commit"
                          ? "rounded border border-[var(--ledger)] px-2.5 py-1 text-[12px] font-medium text-[var(--ledger)] bg-[var(--surface)]"
                          : "rounded border border-[var(--line)] px-2.5 py-1 text-[12px] font-medium text-[var(--slate)] bg-[var(--surface)]"
                      }
                    >
                      {row.action === "commit" ? "Include" : "Skip"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
