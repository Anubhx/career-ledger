# Career Ledger — Project Plan

A local-first, evidence-grounded career operations app: one verified career library,
multiple honest resume variants, explainable job matching, and a human-approval
gate on every automated action. It is not a mass-apply bot.

## 1. Thesis

> Build a trustworthy career agent, not an indiscriminate application cannon.

Career Ledger's only permanent asset is the **verified career library** plus the
resume generation pipeline built on top of it. Job-board scraping and browser
automation are replaceable integration layers — never the foundation.

Non-negotiable rules (do not let any later decision violate these):

1. Never invent a missing employment date, numerical impact, degree, certification,
   or skill level. If it isn't in the source profile, it doesn't go in a resume.
2. Every factual claim in a generated resume must trace back to a `career_facts`
   row with a `source_path` and a `verified_status`.
3. Conflicting source values are preserved and surfaced for resolution — never
   silently overwritten.
4. No automated final submission, legal declaration, salary claim, or demographic
   answer without explicit human approval.
5. Default every job-source adapter to `manual_only` until a human has verified
   its current terms.
6. Keep a full audit/change log so any edit can be rolled back.

## 2. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js + TypeScript + Tailwind + shadcn/ui | fast iteration, accessible primitives |
| Backend | Python + FastAPI + Pydantic | typed contracts, strong document/AI ecosystem |
| Browser automation | Playwright, dedicated persistent profile | reliable locators, isolated from daily Chrome |
| Database | SQLite + Alembic migrations | simple, portable, easy backup/restore |
| Queue | SQLite-backed job queue (upgrade to Redis only if needed) | no infra until proven necessary |
| Local inference | Ollama (`qwen3:4b` to start) | private, cheap, repeatable extraction |
| Cloud reasoning | Gemini API, routed only for high-value tasks | quality-sensitive rewriting, nuanced answers |
| Documents | python-docx + ReportLab / controlled HTML→PDF | testable, ATS-safe output |
| Search | SQL filters first; local embeddings only if proven to help | avoid premature complexity |
| Background ops | macOS `launchd` LaunchAgent | survives UI closure, restarts on crash |

## 3. Repository structure

```
career-ledger/
  apps/
    web/                    # Next.js dashboard
  services/
    api/
      app/
        api/                # routes
        core/                # config, logging, security
        schemas/             # Pydantic contracts
        services/            # domain logic
        adapters/
          jobs/               # source discovery adapters
          portals/            # application portal adapters
        workers/              # queue workers
        models/               # DB models
      migrations/
      tests/
  packages/
    shared-types/
    ui/
  data/                     # gitignored local workspace
    imports/ resumes/ exports/ browser-profile/ logs/ backups/
  scripts/
  docs/
    architecture.md  privacy.md  adapter-policy.md  runbook.md
    plan.md  design-system.md  TODO.md  skills-setup.md  prompts.md
  .env.example
  .gitignore
  README.md
```

## 4. Core data model

| Entity | Key fields |
|---|---|
| `career_facts` | id, category, value, source_path, verified_status, created_at, updated_at |
| `profile_variants` | id, name, target_titles_json, emphasis_json, exclusions_json, version |
| `resumes` | id, variant_id, job_id, file_path, format, checksum, generated_at |
| `jobs` | id, canonical_url, source, source_job_id, company, title, location, description, posted_at, status |
| `job_matches` | job_id, profile_id, score, confidence, explanation_json, scored_at |
| `applications` | id, job_id, resume_id, status, submitted_at, confirmation_ref |
| `application_answers` | application_id, question, answer, evidence_refs_json, user_approved |
| `automation_runs` | id, adapter, policy_status, started_at, ended_at, result, error_code |
| `audit_events` | id, actor, action, entity_type, entity_id, timestamp, metadata_json |
| `model_calls` | id, provider, model, task, latency_ms, status, token_usage, cost_estimate |

`verified_status` is one of: `imported`, `needs_review`, `user_verified`, `rejected`, `stale`.

Job status lifecycle:
```
DISCOVERED -> PARSED -> SCORED -> SAVED / DISMISSED
SAVED -> PREPARING -> READY_FOR_REVIEW
READY_FOR_REVIEW -> USER_SUBMITTED -> APPLIED
APPLIED -> INTERVIEW / REJECTED / WITHDRAWN / OFFER
Any state -> EXPIRED / DUPLICATE (with audit reason)
```

## 5. Milestones

| # | Build | Exit condition |
|---|---|---|
| M0 Foundation | Repo, lint, formatting, env config, SQLite, FastAPI health, Next.js shell | App runs locally; checks pass |
| M1 Career Library | JSON import, mapping UI, canonical schema, provenance, verification | Import and edit master profile safely |
| M2 Role Profiles | Create/edit variants: target titles, emphasis, exclusions | Three variants saved and editable |
| M3 Resume Studio | Template system, generation pipeline, claim validation, DOCX/PDF export | Two role resumes pass text + fact checks |
| M4 Job Inbox | Manual URL/import, permitted adapters, parsing, dedupe, filters | Jobs saved with provenance |
| M5 Matching | Explainable score, eligibility gates, evidence, confidence | Scores explainable and tunable |
| M6 Application Desk | Answer drafts, form schema, review UI, approval checkpoint | Application packet ready for manual submission |
| M7 Browser Worker | Dedicated profile, mock forms, adapter policies, safe fill | Works on fixtures; unsupported sites hand off |
| M8 Persistence | launchd, queue recovery, logs, backups, health view | Survives restart and UI closure |
| M9 Portfolio Release | Demo data, README, architecture docs, tests, screenshots, demo | Public-safe case study |

Work one milestone at a time. Small commits. No milestone starts until the prior
one's exit condition is demonstrably true.

## 6. Risk register (condensed)

| Risk | Mitigation |
|---|---|
| Platform blocks automation | adapter policy registry defaulting to `manual_only`, prefer official APIs |
| Incorrect resume claim | deterministic claim validation against source facts, human review |
| Duplicate application | idempotency keys, canonical job keys, submit checkpoint |
| API quota / cost spike | per-key budgets, local fallback, quota-aware routing |
| Laptop sleeps mid-job | launchd recovery, visible health checks, no silent replay of a submit |
| Sensitive data leak | local-first storage, Keychain, log redaction, minimal cloud context |
| Prompt injection from a job page | untrusted-content boundary, strict tool allowlist, human approval gates |

## 7. MVP acceptance checklist

- [ ] Import existing JSON without modifying the original file
- [ ] Mapping preview with unresolved fields surfaced before commit
- [ ] Create and edit three role profiles
- [ ] Generate DOCX and PDF resumes from verified facts only
- [ ] Import a job manually and explain the match score
- [ ] Save and deduplicate jobs across repeated imports
- [ ] Draft screening answers with evidence references and approval status
- [ ] Launch a dedicated browser profile and fill a local mock form
- [ ] Cannot submit without explicit user approval
- [ ] Pause/restart the worker and recover queued work safely
- [ ] Export complete application history and restore from backup
