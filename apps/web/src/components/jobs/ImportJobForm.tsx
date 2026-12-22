"use client";

import { useState } from "react";

import { Button, Notice, field } from "@/components/ui/controls";
import type { AdapterInfo } from "@/lib/api";
import { policyLabel, sourceLabel } from "@/lib/jobLabels";
import { cn } from "@/lib/utils";

const EMPTY = { url: "", company: "", title: "", location: "", description: "" };
export type JobDraft = typeof EMPTY;

const INPUTS = [
  { name: "url", label: "Link to the posting", type: "url", required: true, placeholder: "https://" },
  { name: "title", label: "Role", type: "text", required: true, placeholder: "" },
  { name: "company", label: "Company", type: "text", required: true, placeholder: "" },
  { name: "location", label: "Location (optional)", type: "text", required: false, placeholder: "Remote, or a city" },
] as const;

export function ImportJobForm({
  adapters,
  error,
  busy,
  onSubmit,
}: {
  adapters: AdapterInfo[];
  error: string | null;
  busy: boolean;
  onSubmit: (draft: JobDraft) => void;
}) {
  const [draft, setDraft] = useState(EMPTY);
  const set = (name: keyof JobDraft, value: string) => setDraft((prev) => ({ ...prev, [name]: value }));

  return (
    <div className="space-y-6">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(draft);
        }}
      >
        {error ? <Notice tone="bad" title="The job was not added">{error}</Notice> : null}
        {INPUTS.map((input) => (
          <div key={input.name}>
            <label htmlFor={`job-${input.name}`} className="mb-1 block text-ui font-medium">
              {input.label}
            </label>
            <input
              id={`job-${input.name}`}
              type={input.type}
              required={input.required}
              placeholder={input.placeholder}
              value={draft[input.name]}
              onChange={(event) => set(input.name, event.target.value)}
              className={field}
            />
          </div>
        ))}
        <div>
          <label htmlFor="job-description" className="mb-1 block text-ui font-medium">
            Posting text (optional)
          </label>
          <textarea
            id="job-description"
            rows={8}
            aria-describedby="job-description-hint"
            value={draft.description}
            onChange={(event) => set("description", event.target.value)}
            className={cn(field, "py-2")}
          />
          <p id="job-description-hint" className="mt-1 text-caption text-slate">
            Paste the full text. Without it there is nothing to match your facts against.
          </p>
        </div>
        <Button type="submit" variant="primary" busy={busy}>
          Add job
        </Button>
      </form>

      {adapters.length > 0 ? (
        <section className="border-t border-line pt-4">
          <h3 className="text-ui font-medium">Where jobs can come from</h3>
          <ul className="mt-2 space-y-2 text-ui">
            {adapters.map((adapter) => (
              <li key={adapter.name}>
                {sourceLabel(adapter.name)}
                <span className="block text-caption text-slate">{policyLabel(adapter.policy_status)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
