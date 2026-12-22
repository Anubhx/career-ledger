"use client";

import { motion } from "framer-motion";

import { Status } from "@/components/ui/controls";
import type { JobMatchRecord, JobRecord } from "@/lib/api";
import { GROUPS, statusInfo } from "@/lib/jobLabels";

export function JobList({
  jobs,
  matches,
  activeId,
  onOpen,
}: {
  jobs: JobRecord[];
  matches: Map<number, JobMatchRecord>;
  activeId: number | null;
  onOpen: (id: number) => void;
}) {
  return (
    <div className="space-y-6">
      {GROUPS.map((group) => {
        const rows = jobs.filter((job) => statusInfo(job.status).group === group.key);
        if (rows.length === 0) return null;
        return (
          <section key={group.key} aria-labelledby={`group-${group.key}`}>
            <h2 id={`group-${group.key}`} className="flex justify-between px-3 pb-1 text-caption font-medium text-slate">
              {group.label}
              <span className="tabular-nums">{rows.length}</span>
            </h2>
            <ul>
              {rows.map((job) => {
                const info = statusInfo(job.status);
                const match = matches.get(job.id);
                const active = job.id === activeId;
                return (
                  <motion.li
                    layout="position"
                    key={job.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 30, delay: Math.min(rows.indexOf(job), 8) * 0.035 }}
                    className="relative border-t border-line first:border-t-0"
                  >
                    {active ? (
                      <motion.span
                        layoutId="job-marker"
                        aria-hidden="true"
                        transition={{ type: "spring", stiffness: 420, damping: 38 }}
                        className="job-row absolute inset-0 hidden rounded-control bg-ledger-soft lg:block"
                      />
                    ) : null}
                    <button
                      type="button"
                      aria-current={active ? "true" : undefined}
                      onClick={() => onOpen(job.id)}
                      className="job-row group relative grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 rounded-control px-3 py-3 text-left"
                    >
                      <span className="text-body leading-snug font-medium decoration-line-strong underline-offset-3 group-hover:underline lg:text-ui">
                        {job.title}
                      </span>
                      <span className="text-right text-body font-semibold tabular-nums lg:text-ui">
                        {match ? (
                          <>
                            <span className="sr-only">Score </span>
                            {match.score}
                          </>
                        ) : null}
                      </span>
                      <span className="min-w-0 text-caption text-slate">
                        {job.company}
                        {job.location ? `, ${job.location}` : ""}
                      </span>
                      <span className="flex justify-end">
                        {match && !match.eligible && info.group === "you" ? (
                          <Status tone="bad">Not eligible</Status>
                        ) : (
                          <Status tone={info.tone}>{info.label}</Status>
                        )}
                      </span>
                    </button>
                  </motion.li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
