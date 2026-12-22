"use client";

import { useState } from "react";

import { type FactDetail, type StructuredResumePlan, fetchFactDetail } from "@/lib/api";

type Claim = StructuredResumePlan["skills"][number];

/** A line of the resume, which can be opened to show the facts behind it. */
function Line({ claim }: { claim: Claim }) {
  const [open, setOpen] = useState(false);
  const [facts, setFacts] = useState<FactDetail[] | "failed" | null>(null);

  function toggle() {
    setOpen((on) => !on);
    if (facts === null || facts === "failed") {
      Promise.all(claim.source_fact_ids.map((id) => fetchFactDetail(id))).then(setFacts, () => setFacts("failed"));
    }
  }

  return (
    <>
      {claim.text}{" "}
      <button type="button" aria-expanded={open} onClick={toggle} className="min-h-6 text-caption font-medium text-ledger underline underline-offset-3">
        {open ? "Hide source" : "Source"}
      </button>
      {open ? (
        <span className="mt-1 mb-2 block border-l-2 border-ledger pl-3 text-caption">
          {facts === null ? (
            "Loading the source"
          ) : facts === "failed" ? (
            <span className="text-stale">The source could not be loaded.</span>
          ) : (
            facts.map(({ fact }) => (
              <span key={fact.id} className="block">
                {fact.value}
                <span className="block font-mono break-all text-slate">
                  #{fact.id} {fact.source_path}
                </span>
              </span>
            ))
          )}
        </span>
      ) : null}
    </>
  );
}

function Bullets({ items }: { items: Claim[] }) {
  return (
    <ul className="mt-1 list-disc space-y-1 pl-5">
      {items.map((claim, i) => (
        <li key={i}>
          <Line claim={claim} />
        </li>
      ))}
    </ul>
  );
}

const Heading = ({ children }: { children: string }) => (
  <h3 className="mt-5 mb-1.5 border-b border-line pb-1 font-display text-body font-semibold">{children}</h3>
);

const dates = (start: string | null, end: string | null) => [start, end].filter(Boolean).join(" to ");

export function ResumePaper({ plan }: { plan: StructuredResumePlan }) {
  const { header } = plan;
  return (
    <article aria-label="Resume preview" className="mx-auto w-full max-w-[760px] rounded-panel border border-line bg-surface px-5 py-6 text-ui sm:px-10 sm:py-9">
      <h2 className="font-display text-title font-semibold">{header.name}</h2>
      <p className="text-caption break-words text-slate">
        {[header.location, header.email, header.phone, header.linkedin, header.github, header.website].filter(Boolean).join("  ·  ")}
      </p>
      {plan.summary ? (
        <>
          <Heading>Summary</Heading>
          <p>
            <Line claim={plan.summary} />
          </p>
        </>
      ) : null}
      {plan.skills.length > 0 ? (
        <>
          <Heading>Skills</Heading>
          <p>{plan.skills.map((skill) => skill.text).join(", ")}</p>
        </>
      ) : null}
      {plan.experience.length > 0 ? (
        <>
          <Heading>Experience</Heading>
          {plan.experience.map((job, i) => (
            <div key={i} className="mb-3">
              <p className="font-medium">
                {job.role}, {job.company} <span className="text-caption font-normal text-slate">{dates(job.start_date, job.end_date)}</span>
              </p>
              <Bullets items={job.bullets} />
            </div>
          ))}
        </>
      ) : null}
      {plan.projects.length > 0 ? (
        <>
          <Heading>Projects</Heading>
          {plan.projects.map((project, i) => (
            <div key={i} className="mb-3">
              <p className="font-medium">{project.name}</p>
              {project.description ? <p className="text-slate">{project.description}</p> : null}
              <Bullets items={project.bullets} />
            </div>
          ))}
        </>
      ) : null}
      {plan.education.length > 0 ? (
        <>
          <Heading>Education</Heading>
          {plan.education.map((school, i) => (
            <p key={i}>
              <span className="font-medium">{school.institution}</span>
              {[school.degree, school.field].filter(Boolean).length ? `, ${[school.degree, school.field].filter(Boolean).join(", ")}` : ""}{" "}
              <span className="text-caption text-slate">{dates(school.start_date, school.end_date)}</span>
            </p>
          ))}
        </>
      ) : null}
      {plan.certifications.length > 0 ? (
        <>
          <Heading>Certifications</Heading>
          <Bullets items={plan.certifications} />
        </>
      ) : null}
    </article>
  );
}
