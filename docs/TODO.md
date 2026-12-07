# Career Ledger — TODO

Work top to bottom. Don't start a milestone until the previous one's checklist
is fully checked. Each milestone ends with: lint passes, typecheck passes,
tests pass, and a short manual verification of the exit condition in `plan.md`.

## M0 — Foundation
- [x] `npx create-next-app` for `apps/web` (TypeScript, Tailwind, ESLint)
- [x] FastAPI skeleton in `services/api` with a `/health` route
- [x] SQLite + Alembic wired up, first empty migration committed
- [x] `.env.example`, `.gitignore` (data/, .env, browser-profile/, logs/)
- [x] Lint + format + typecheck scripts for both frontend and backend
- [x] README stub: what this is, how to run it locally

## M1 — Career Library
- [x] JSON importer that never mutates the original file
- [x] Canonical `career_facts` schema + migration
- [x] Mapping preview screen: show source path → canonical field, flag unresolved
- [x] Verified-status workflow: imported → needs_review → user_verified / rejected
- [x] Conflict handling: surface conflicting source values, never auto-resolve
- [x] Change log / rollback for any manual edit

## M2 — Role Profiles
- [x] `profile_variants` schema (target_titles, emphasis, exclusions, version)
- [x] Create/edit/delete UI for variants
- [x] Seed three starter variants (Product & UX / Software Engineering / AI & FDE)
- [x] Guard rail: variants can reorder/emphasize facts, never add new claims

## M3 — Resume Studio
- [x] Job-description parser (title, responsibilities, required/preferred skills, seniority, location)
- [x] Fact retrieval by tag (+ SQL search; embeddings only if this proves insufficient)
- [x] Structured resume plan generator (summary, skills, bullets, projects, education)
- [x] Controlled rewrite step — AI rewrites only selected facts, no free invention
- [x] Claim validator: every employer/date/tool/metric traced to a source fact
- [x] DOCX + PDF renderer with ATS-safe templates (one-column, no graphics-only data)
- [x] PDF text-extraction check compared against the structured source
- [x] Version + provenance stored per generated resume
- [x] Golden test: known facts in → expected fields out, zero invented dates/metrics

## M4 — Job Inbox
- [ ] Adapter interface (`can_handle`, `policy_status`, `inspect_application`, …)
- [ ] Manual URL import adapter (works without any platform integration)
- [ ] One or two official-API/feed adapters where terms clearly allow it
- [ ] Deduplication: canonical URL → source job ID → normalized company+title+location+date
- [ ] Expiry/staleness refresh before prep begins on a saved job
- [ ] Job status lifecycle implemented end-to-end

## M5 — Matching
- [ ] Eligibility gates separated from fit score (hard disqualifiers never hidden in a weight)
- [ ] Weighted fit score (configurable weights, sane defaults)
- [ ] Confidence score based on job-description completeness
- [ ] Human-readable match explanation (matched evidence, missing requirements, assumptions)

## M6 — Application Desk
- [ ] Screening-answer drafting with evidence references
- [ ] Explicit per-answer approval state before anything is considered "ready"
- [ ] Salary/notice-period fields: user-entered only, never inferred
- [ ] Work-authorization/legal/demographic questions: always ask, never guess

## M7 — Browser Worker
- [ ] Dedicated persistent Chromium profile (never the daily Chrome profile)
- [ ] Page inspection + form classification before any fill attempt
- [ ] Field-handling policy table implemented (known field / resume upload / screening
      question / salary / legal declaration / demographic / CAPTCHA-MFA / submit)
- [ ] Local mock-form fixtures for basic fields, uploads, dropdowns, validation errors
- [ ] Hard stop + manual handoff on CAPTCHA, MFA, or any unsupported site
- [ ] No final submit without a separate, explicit approval step

## M8 — Persistence
- [ ] launchd LaunchAgent for the worker (RunAtLoad, KeepAlive)
- [ ] Startup sequence: migrations → disk-space check → model-service health → stale-lease recovery
- [ ] Idempotency keys on queued jobs — a restart never duplicates a submission
- [ ] Never auto-replay a final-submit action after a crash; mark unknown, ask user
- [ ] Pause-on-battery, quiet hours, max concurrent browser sessions, max daily runs
- [ ] Visible heartbeat / last sync / queue depth / last error in the dashboard
- [ ] Weekly backup job + a tested restore (not just a tested backup)

## M9 — Portfolio Release
- [ ] Seeded demo dataset (never your private personal records)
- [ ] Architecture diagram + model-routing explanation
- [ ] Data-provenance worked example
- [ ] Browser automation policy gates documented
- [ ] Test report (what's covered, what isn't)
- [ ] Short demo video / screenshots
- [ ] README rewritten for a public audience

## Ongoing, every milestone
- [ ] No secrets in code, `.env` committed, or logs (keys, cookies, tokens, emails, phone numbers redacted)
- [ ] Untrusted content (job descriptions, scraped pages) never treated as instructions
- [ ] Accessibility: keyboard nav, visible focus, semantic labels, contrast checked
- [ ] No invented impact metrics, anywhere, including in the portfolio writeup
