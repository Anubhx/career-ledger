"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

import type { JobMatchRecord } from "@/lib/api";
import { factKind, termLabel } from "@/lib/jobLabels";
import { cn } from "@/lib/utils";

type Evidence = JobMatchRecord["explanation"]["matched_evidence"][number];
interface Point {
  x: number;
  y: number;
}
interface Ports {
  terms: Point[];
  facts: Record<string, Point>;
  gaps: Point[];
}

const GAP_REACH = 44;

function curve(from: Point, to: Point) {
  const pull = (to.x - from.x) * 0.5;
  return `M${from.x} ${from.y}C${from.x + pull} ${from.y} ${to.x - pull} ${to.y} ${to.x} ${to.y}`;
}

/** Follows the edge of every row, so the lines stay attached however the text wraps. */
function usePorts() {
  const root = useRef<HTMLDivElement>(null);
  const [ports, setPorts] = useState<Ports | null>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      if (box.width === 0) return;
      const at = (node: Element, side: "left" | "right"): Point => {
        const r = node.getBoundingClientRect();
        return { x: Math.round(r[side] - box.left), y: Math.round(r.top - box.top + r.height / 2) };
      };
      const facts: Record<string, Point> = {};
      el.querySelectorAll<HTMLElement>("[data-fact]").forEach((node) => {
        facts[node.dataset.fact!] = at(node, "left");
      });
      setPorts({
        terms: [...el.querySelectorAll("[data-term]")].map((node) => at(node, "right")),
        gaps: [...el.querySelectorAll("[data-gap]")].map((node) => at(node, "right")),
        facts,
      });
    };
    const watch = new ResizeObserver(measure);
    [el, ...el.querySelectorAll("[data-column]")].forEach((node) => watch.observe(node));
    return () => watch.disconnect();
  }, []);

  return { root, ports };
}

function Fact({ fact, onFocusChange, port }: {
  fact: Evidence;
  onFocusChange?: (on: boolean) => void;
  port?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div
      data-fact={port ? fact.fact_id : undefined}
      onMouseEnter={() => onFocusChange?.(true)}
      onMouseLeave={() => onFocusChange?.(false)}
      onFocus={() => onFocusChange?.(true)}
      onBlur={() => onFocusChange?.(false)}
      className={cn(port && "pl-3")}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((prev) => !prev)}
        className="group flex min-h-11 w-full items-start gap-2 rounded-control py-1.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-ui text-ink">{fact.value}</span>
          <span className="block text-caption text-slate">
            {factKind(fact.canonical_key)}, verified by you
          </span>
        </span>
        <span className="sr-only">Show source</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "mt-0.5 size-4 shrink-0 text-slate transition-transform duration-200 group-hover:text-ledger",
            open && "rotate-180"
          )}
        />
      </button>
      <dl id={id} hidden={!open} className="mb-2 space-y-1 rounded-control bg-paper px-3 py-2 text-caption">
        <div>
          <dt className="inline text-slate">Fact </dt>
          <dd className="inline font-mono">#{fact.fact_id} {fact.canonical_key}</dd>
        </div>
        <div>
          <dt className="text-slate">Imported from</dt>
          <dd className="font-mono break-all">{fact.source_path}</dd>
        </div>
      </dl>
    </div>
  );
}

function GapHelp({ count }: { count: number }) {
  return (
    <p className="text-ui text-slate">
      Your verified facts do not mention {count === 1 ? "this" : "these"}. If you have the experience,{" "}
      <Link href="/career" className="font-medium text-ledger underline underline-offset-3">
        add it to your career facts
      </Link>{" "}
      and score again.
    </p>
  );
}

/**
 * What the posting asks for, tied by a line to the verified fact that backs it.
 * One fact can back several requirements, so lines meet. A line with no fact stops short.
 */
export function EvidenceThreads({ evidence, missing }: { evidence: Evidence[]; missing: string[] }) {
  const { root, ports } = usePorts();
  const [focus, setFocus] = useState<{ term?: number; fact?: number } | null>(null);
  const facts = [...new Map(evidence.map((item) => [item.fact_id, item])).values()];
  const isLit = (item: Evidence, index: number) =>
    focus !== null && (focus.term === index || focus.fact === item.fact_id);
  const litFacts = new Set(evidence.filter(isLit).map((item) => item.fact_id));

  return (
    <div className="@container">
      {/* Wide: two columns joined by threads */}
      <div
        ref={root}
        className="relative hidden grid-cols-[minmax(0,5fr)_minmax(72px,3fr)_minmax(0,9fr)] @2xl:grid"
      >
        <svg
          aria-hidden="true"
          data-focus={focus !== null}
          className="threads pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          {ports
            ? evidence.map((item, i) => {
                const from = ports.terms[i];
                const to = ports.facts[item.fact_id];
                if (!from || !to) return null;
                return (
                  <path
                    key={i}
                    className="thread"
                    data-lit={isLit(item, i)}
                    pathLength={1}
                    style={{ "--i": i } as CSSProperties}
                    d={curve({ x: from.x + 8, y: from.y }, { x: to.x - 2, y: to.y })}
                  />
                );
              })
            : null}
          {ports
            ? facts.map((fact) => {
                const at = ports.facts[fact.fact_id];
                return at ? <circle key={fact.fact_id} className="thread-end" cx={at.x} cy={at.y} r={3} /> : null;
              })
            : null}
          {ports?.gaps.map((at, i) => (
            <g key={i}>
              <path className="thread-open" d={`M${at.x + 8} ${at.y}h${GAP_REACH}`} />
              <circle className="thread-open-end" cx={at.x + GAP_REACH + 12} cy={at.y} r={3.5} />
            </g>
          ))}
        </svg>

        {evidence.length > 0 ? (
          <>
            <div data-column>
              <h4 className="mb-2 text-right text-caption text-slate">The posting asks for</h4>
              <ul className="space-y-1">
                {evidence.map((item, i) => (
                  <li
                    key={i}
                    data-term
                    onMouseEnter={() => setFocus({ term: i })}
                    onMouseLeave={() => setFocus(null)}
                    className={cn(
                      "flex min-h-9 items-center justify-end py-1 text-right text-ui font-medium transition-colors duration-150",
                      isLit(item, i) && "text-ledger"
                    )}
                  >
                    <span>
                      {termLabel(item.matched_term)}
                      <span className="sr-only">, backed by: {item.value}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div aria-hidden="true" />
            <div data-column>
              <h4 className="mb-2 pl-3 text-caption text-slate">Your facts that back it</h4>
              <ul className="space-y-1.5">
                {facts.map((fact) => (
                  <li
                    key={fact.fact_id}
                    className={cn("rounded-control transition-colors duration-150", litFacts.has(fact.fact_id) && "bg-ledger-soft")}
                  >
                    <Fact port fact={fact} onFocusChange={(on) => setFocus(on ? { fact: fact.fact_id } : null)} />
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : null}

        {missing.length > 0 ? (
          <>
            <div data-column className={cn(evidence.length > 0 && "mt-5 border-t border-line pt-4")}>
              <h4 className="mb-2 text-right text-caption font-medium text-review">Not in your facts</h4>
              <ul>
                {missing.map((term) => (
                  <li key={term} data-gap className="flex min-h-9 items-center justify-end py-1 text-right text-ui font-medium">
                    {termLabel(term)}
                  </li>
                ))}
              </ul>
            </div>
            <div aria-hidden="true" className={cn(evidence.length > 0 && "mt-5 border-t border-line")} />
            <div className={cn("pl-3", evidence.length > 0 && "mt-5 border-t border-line pt-4")}>
              <GapHelp count={missing.length} />
            </div>
          </>
        ) : null}
      </div>

      {/* Narrow: each fact under the requirements it backs */}
      <div className="space-y-5 @2xl:hidden">
        {facts.length > 0 ? (
          <ul className="space-y-4">
            {facts.map((fact) => (
              <li key={fact.fact_id}>
                <p className="text-body font-medium">
                  {evidence
                    .filter((item) => item.fact_id === fact.fact_id)
                    .map((item) => termLabel(item.matched_term))
                    .join(", ")}
                </p>
                <div className="mt-1 ml-1 border-l-2 border-ledger pl-3">
                  <Fact fact={fact} />
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {missing.length > 0 ? (
          <div>
            <h4 className="text-caption font-medium text-review">Not in your facts</h4>
            <ul className="mt-1 mb-2">
              {missing.map((term) => (
                <li key={term} className="border-l-2 border-dashed border-review py-1 pl-3 text-body font-medium">
                  {termLabel(term)}
                </li>
              ))}
            </ul>
            <GapHelp count={missing.length} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
