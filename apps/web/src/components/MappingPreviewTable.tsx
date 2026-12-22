"use client";

import { useState } from "react";

import { Button, Status, field } from "@/components/ui/controls";
import type {
  CommitMappingDecision,
  ImportPreviewResponse,
} from "@/lib/api";
import { sentence, type Tone } from "@/lib/jobLabels";
import { cn } from "@/lib/utils";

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

const MAPPING: Record<string, { label: string; tone: Tone }> = {
  mapped: { label: "Ready", tone: "good" },
  duplicate: { label: "Already saved", tone: "quiet" },
  conflict: { label: "Disagrees", tone: "you" },
  unresolved: { label: "Needs a category", tone: "you" },
};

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

  const counts = [
    `${preview.total_fields} fields`,
    `${preview.mapped_count} ready`,
    preview.unresolved_count > 0 && `${preview.unresolved_count} need a category`,
    preview.conflict_count > 0 && `${preview.conflict_count} disagree with saved facts`,
    preview.duplicate_count > 0 && `${preview.duplicate_count} already saved`,
  ].filter(Boolean);

  return (
    <section className="pane space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-3">
        <div className="min-w-0">
          <h2 className="font-display text-title font-semibold">Check before saving</h2>
          <p className="mt-0.5 text-ui text-slate">{counts.join(", ")}. Rows set to skip are not saved.</p>
          <p className="mt-0.5 text-caption text-slate">
            A read-only copy of the file is at <span className="font-mono break-all">{preview.staged_file}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleCommit} busy={submitting} disabled={commitCount === 0}>
            Save {commitCount} {commitCount === 1 ? "fact" : "facts"}
          </Button>
        </div>
      </div>

      <ul className="divide-y divide-line">
        {rows.map((row, idx) => {
          const fragment = row.source_path.split("#")[1] ?? row.source_path;
          const status = MAPPING[row.mapping_status] ?? { label: sentence(row.mapping_status), tone: "quiet" as Tone };
          return (
            <li
              key={row.source_path}
              className="grid gap-x-4 gap-y-2 py-3 lg:grid-cols-[minmax(0,1fr)_11rem_14rem_9rem_6rem] lg:items-start"
            >
              <div className="min-w-0 text-ui">
                <p className="break-words">{row.value}</p>
                <p className="font-mono text-caption break-all text-slate">{fragment}</p>
                {row.mapping_status === "conflict" && row.existing_value ? (
                  <p className="text-caption text-review">Saved now: {row.existing_value}. Both are kept.</p>
                ) : null}
              </div>
              <select
                aria-label={`Category for ${fragment}`}
                value={row.category}
                onChange={(e) =>
                  updateRow(idx, {
                    category: e.target.value,
                    action: e.target.value && row.canonical_key ? "commit" : row.action,
                  })
                }
                className={field}
              >
                <option value="">Choose a category</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {sentence(cat)}
                  </option>
                ))}
              </select>
              <input
                aria-label={`Key for ${fragment}`}
                value={row.canonical_key}
                placeholder="e.g. identity.github"
                onChange={(e) =>
                  updateRow(idx, {
                    canonical_key: e.target.value,
                    action: row.category && e.target.value ? "commit" : row.action,
                  })
                }
                className={cn(field, "font-mono")}
              />
              <div className="lg:pt-2">
                <Status tone={status.tone}>{status.label}</Status>
              </div>
              <Button
                aria-pressed={row.action === "commit"}
                variant={row.action === "commit" ? "secondary" : "quiet"}
                onClick={() => updateRow(idx, { action: row.action === "commit" ? "skip" : "commit" })}
              >
                {row.action === "commit" ? "Include" : "Skip"}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
