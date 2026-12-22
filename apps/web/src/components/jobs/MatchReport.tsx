import { ChevronDown } from "lucide-react";

import { EvidenceThreads } from "@/components/jobs/EvidenceThreads";
import { Status } from "@/components/ui/controls";
import type { JobMatchRecord } from "@/lib/api";
import { DIMENSION_LABELS, GATE_LABELS, plainReason, sentence, type Tone } from "@/lib/jobLabels";

type Gate = JobMatchRecord["explanation"]["gates"][number];

type GateState = "failed" | "confirm" | "unset" | "passed";

/**
 * The API reports a check as passed when it could not decide, or when no limit was set.
 * Those are not the same as a pass, so its reason is read before calling it one.
 */
function gateState(gate: Gate): GateState {
  if (!gate.passed) return "failed";
  if (/confirm/i.test(gate.reason)) return "confirm";
  if (/^No .* configured/i.test(gate.reason)) return "unset";
  return "passed";
}

const GATE_STATES: Record<GateState, { tone: Tone; word: string }> = {
  failed: { tone: "bad", word: "Failed" },
  confirm: { tone: "you", word: "Confirm" },
  unset: { tone: "quiet", word: "No limit set" },
  passed: { tone: "good", word: "Clear" },
};
const GATE_ORDER: GateState[] = ["failed", "confirm", "passed", "unset"];
const gateLabel = (gate: Gate) => GATE_LABELS[gate.gate] ?? sentence(gate.gate);

function Eligibility({ match }: { match: JobMatchRecord }) {
  const gates = match.explanation.gates
    .map((gate) => ({ gate, state: gateState(gate) }))
    .sort((a, b) => GATE_ORDER.indexOf(a.state) - GATE_ORDER.indexOf(b.state));
  const failed = gates.filter(({ state }) => state === "failed");
  const unsure = gates.filter(({ state }) => state === "confirm");
  const tone: Tone = failed.length ? "bad" : unsure.length ? "you" : "good";
  const names = (list: typeof gates) => list.map(({ gate }) => gateLabel(gate).toLowerCase()).join(", ");
  const headline = failed.length
    ? `Not eligible: ${names(failed)}`
    : unsure.length
      ? `You need to confirm: ${names(unsure)}`
      : "No dealbreakers found";

  return (
    <details className="group" open={tone !== "good"}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control lg:min-h-9">
        <span className="[&>span]:text-ui [&>span]:whitespace-normal">
          <Status tone={tone}>{headline}</Status>
        </span>
        <ChevronDown aria-hidden="true" className="size-4 text-slate transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <ul className="mb-2 divide-y divide-line">
        {gates.map(({ gate, state }) => (
          <li key={gate.gate} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2 text-ui">
            <span className="font-medium">{gateLabel(gate)}</span>
            <Status tone={GATE_STATES[state].tone}>{GATE_STATES[state].word}</Status>
            <span className="col-span-2 text-caption text-slate">{plainReason(gate.reason)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Breakdown({ match }: { match: JobMatchRecord }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {match.explanation.components.map((part) => (
        <li key={part.dimension} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)_6rem]">
          <span className="text-ui font-medium">{DIMENSION_LABELS[part.dimension] ?? sentence(part.dimension)}</span>
          <span aria-hidden="true" className="order-last col-span-2 h-1 overflow-hidden rounded-full bg-line sm:order-none sm:col-span-1">
            <span className="meter block h-full rounded-full bg-ledger" style={{ width: `${part.raw_score}%` }} />
          </span>
          <span className="text-right text-ui tabular-nums">
            {part.weighted_contribution.toFixed(1)}
            <span className="text-slate"> of {Math.round(part.weight * 100)}</span>
          </span>
          <span className="order-last col-span-2 text-caption text-slate sm:col-span-3 sm:col-start-2">{plainReason(part.summary)}</span>
        </li>
      ))}
    </ul>
  );
}

export function MatchReport({ match }: { match: JobMatchRecord }) {
  const { matched_evidence: evidence, missing_requirements: missing, assumptions, completeness_notes: notes } = match.explanation;
  return (
    <div className="space-y-8">
      <div className="grid items-start gap-x-8 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)]">
        <p className="font-display">
          <span className="text-score font-medium tracking-tight">{match.score}</span>
          <span className="ml-1.5 font-sans text-ui text-slate">out of 100</span>
        </p>
        <div className="space-y-1">
          <Eligibility match={match} />
          <p className="text-ui text-slate">
            <span className="font-medium text-ink">{match.confidence_label} confidence.</span>{" "}
            {notes.length > 0 ? notes.map(plainReason).join(" ") : "The posting had every section needed to score it."}
          </p>
        </div>
      </div>

      <section aria-label="Evidence">
        {evidence.length + missing.length > 0 ? (
          <EvidenceThreads evidence={evidence} missing={missing} />
        ) : (
          <p className="text-ui text-slate">
            Inconclusive: no requirements could be read from this posting, so there is nothing to compare.
          </p>
        )}
      </section>

      <section>
        <h3 className="mb-2 font-display text-body font-semibold">How the score adds up</h3>
        <Breakdown match={match} />
        {assumptions.length > 0 ? (
          <div className="mt-3 text-ui">
            <p className="font-medium">Assumed, not known</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate">
              {assumptions.map((text) => (
                <li key={text}>{plainReason(text)}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
