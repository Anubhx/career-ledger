import { motion } from "framer-motion";

import { Button, Status, field } from "@/components/ui/controls";
import type { AnswerFieldClass, ApplicationAnswerRecord } from "@/lib/api";
import { factKind } from "@/lib/jobLabels";
import { cn } from "@/lib/utils";

const NOTICE: Record<AnswerFieldClass, string> = {
  screening_question: "Drafted from your facts. Check it before you approve.",
  salary_notice: "Salary and notice period: only you write this. It is never filled in for you.",
  legal_declaration: "Work permission and legal questions: only you write this. It is never filled in for you.",
  demographic: "Personal background: only you write this. It is never filled in for you.",
};

export function AnswerCard({
  answer,
  value,
  busy,
  onChange,
  onSave,
}: {
  answer: ApplicationAnswerRecord;
  value: string;
  busy: boolean;
  onChange: (value: string) => void;
  onSave: (approved: boolean) => void;
}) {
  const sensitive = answer.field_class !== "screening_question";
  const unsaved = value !== answer.answer;
  const id = `answer-${answer.id}`;
  return (
    <motion.li layout="position" transition={{ type: "spring", stiffness: 260, damping: 30 }} className="pane space-y-3 p-4 text-ui sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <label htmlFor={id} className="min-w-0 flex-1 basis-56 text-body font-medium">
          {answer.question}
        </label>
        {answer.user_approved && !unsaved ? (
          <Status tone="good">Approved</Status>
        ) : (
          <Status tone="you">{unsaved ? "Changes not saved" : answer.answer.trim() ? "Needs your approval" : "Not answered"}</Status>
        )}
      </div>
      <p id={`${id}-note`} className={cn("text-caption", sensitive ? "font-medium text-review" : "text-slate")}>
        {NOTICE[answer.field_class]}
      </p>
      <textarea
        id={id}
        rows={3}
        value={value}
        aria-describedby={`${id}-note`}
        placeholder={sensitive ? "Write your own answer" : "Edit the draft"}
        onChange={(event) => onChange(event.target.value)}
        className={cn(field, "py-2")}
      />
      {answer.evidence_refs.length > 0 ? (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center rounded-control font-medium text-ledger lg:min-h-7">
            Based on {answer.evidence_refs.length} of your facts
          </summary>
          <ul className="mt-1 space-y-2 border-l-2 border-ledger pl-3">
            {answer.evidence_refs.map((fact) => (
              <li key={fact.fact_id}>
                {fact.value}
                <span className="block text-caption text-slate">{factKind(fact.canonical_key)}</span>
                <span className="block font-mono text-caption break-all text-slate">
                  #{fact.fact_id} {fact.source_path}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {answer.user_approved && !unsaved ? (
          <Button disabled={busy} onClick={() => onSave(false)}>
            Withdraw approval
          </Button>
        ) : (
          <>
            <Button variant="primary" disabled={busy || !value.trim()} onClick={() => onSave(true)}>
              Approve this answer
            </Button>
            <Button disabled={busy} onClick={() => onSave(false)}>
              Save draft
            </Button>
          </>
        )}
      </div>
    </motion.li>
  );
}
