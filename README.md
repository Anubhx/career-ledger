# Career Ledger

A local-first, evidence-grounded career operations workspace: one verified career library, honest role variants, deterministic claim-validated 1-page resumes, explainable job matching, and a human-approval gate on every external action.

**[Try the live demo](https://careerledger-anubhav.vercel.app)**: no sign-in. It holds a made-up person, is shared by visitors and resets now and then, so do not type anything personal. Uploads, form automation, backup and AI rewriting are off.

A short path through it: [Job Inbox](https://careerledger-anubhav.vercel.app/jobs) (open a job and see why it scored that way), [Resume Studio](https://careerledger-anubhav.vercel.app/resumes) (paste a posting, then click a line's source), [Application Desk](https://careerledger-anubhav.vercel.app/apps).

## Launch video

[![Career Ledger launch video. Opens the portfolio page with the player.](docs/brag.jpg)](https://anubhx.runs-on.dev/#/works/career-ledger)

Watch it on [my portfolio](https://anubhx.runs-on.dev/#/works/career-ledger) or download [docs/brag.mp4](docs/brag.mp4). About 20 seconds, with sound.

## Tour

All clips use a made-up person, Maya Lin. Each one links to a 4K video.

### Landing page

What the app is for, and the way in.

[![Landing page](docs/media/demo/01-landing.gif)](docs/media/demo/01-landing-4k.mp4)

### One library of verified facts

Search it, then open a fact to see where it came from and its history.

[![One library of verified facts](docs/media/demo/02-career-facts.gif)](docs/media/demo/02-career-facts-4k.mp4)

### Check before saving

An imported profile is mapped field by field. Nothing is saved until you say so.

[![Check before saving](docs/media/demo/03-import-preview.gif)](docs/media/demo/03-import-preview-4k.mp4)

### Role profiles

Choose what each kind of role puts first or leaves out.

[![Role profiles](docs/media/demo/04-role-profiles.gif)](docs/media/demo/04-role-profiles-4k.mp4)

### Resume Studio

Paste a posting, generate a resume, and trace a line back to its fact.

[![Resume Studio](docs/media/demo/05-resume-studio.gif)](docs/media/demo/05-resume-studio-4k.mp4)

### Explainable job matching

Dealbreakers, a score, the facts that back it and how it adds up.

[![Explainable job matching](docs/media/demo/06-job-matching.gif)](docs/media/demo/06-job-matching-4k.mp4)

### Add a job

Add a posting by link. The app does not fetch or submit anything.

[![Add a job](docs/media/demo/07-add-job.gif)](docs/media/demo/07-add-job-4k.mp4)

### You approve every answer

Salary and work-permission answers are yours to write.

[![You approve every answer](docs/media/demo/08-approval-desk.gif)](docs/media/demo/08-approval-desk-4k.mp4)

## 1. Problem

Job seekers reuse fragmented resumes and copy-paste answers across portals, risking hallucinated metrics from generic AI writers, silent contradictions between resume versions, and brittle browser bots that violate platform terms.

## 2. Product Thesis

> Build a trustworthy career agent, not an indiscriminate application cannon.

Career Ledger treats a **verified `career_facts` library** as its only permanent asset. Every generated resume claim and screening answer traces back to a `user_verified` fact with a `source_path`, and every external submission stops at an explicit human-approval gate.

## 3. System Design

- **Frontend**: Next.js (App Router) + TypeScript + Tailwind CSS (`apps/web`), implementing a dense three-zone ledger UI ([design-system.md](docs/design-system.md)).
- **Backend**: FastAPI + SQLAlchemy + Alembic + SQLite (`services/api`).
- **Documents**: `tectonic` (`resume.cls`) for crisp 1-page LaTeX PDFs (with ReportLab fallback), `python-docx` for ATS-safe DOCX, and `pypdf` for post-render text extraction verification.
- **Browser Worker**: Playwright with a dedicated persistent Chromium profile (`data/browser-profile/`) tested against local HTML fixtures.
- **Persistence**: `launchd` LaunchAgent, startup migrations/disk/health/lease recovery, idempotency keys, and SQLite online backup with tested restore.

See [docs/architecture.md](docs/architecture.md) for the full system diagram and model-routing policy.

## 4. Key Interactions

| Workspace | Route | What it does |
|---|---|---|
| **Career Library** | `/career` | Immutable JSON import, dense mapping preview, conflict preservation, verification workflow, and audit-log rollback |
| **Role Profiles** | `/profiles` | Starter & custom variants (`Product & UX`, `Software Engineering`, `AI & FDE`) with role-group combinators and code-enforced guard rails |
| **Resume Studio** | `/resumes` | JD parser, top-3 project & skill selection, controlled Gemini/Ollama tailoring, deterministic claim validation, 1-page LaTeX PDF + DOCX export |
| **Job Inbox** | `/jobs` | Manual URL & feed import, 3-tier deduplication, staleness refresh, lifecycle tracking, and 6-factor explainable match scoring with separate eligibility gates |
| **Application Desk** | `/apps` | Evidence-backed screening drafts, user-only sensitive fields, per-answer approval, and a distinct Approval Gate |

## 5. Engineering Decisions

- **Deterministic validation over LLM self-policing**: `validate_resume_claims()` verifies every employer, role, date, and numeric/date token against `user_verified` `career_facts` before rendering or saving.
- **Separation of eligibility and fit**: Hard disqualifiers (location, work authorization, mandatory qualifications, seniority, non-negotiable skills) are evaluated separately from the 6-factor weighted fit score.
- **Crash-safe queue**: Stale `final_submit` leases are marked `unknown_needs_user` on restart rather than auto-replayed.

## 6. Responsible Automation

- Every job/portal adapter defaults to `manual_only` ([docs/adapter-policy.md](docs/adapter-policy.md)).
- Job descriptions and scraped pages are treated strictly as untrusted data, never as instructions.
- Salary, notice period, work authorization, legal declarations, and demographic questions are never inferred or auto-filled.
- CAPTCHA/MFA triggers an immediate hard stop and manual handoff.

See [docs/privacy.md](docs/privacy.md) for local-first storage and key-handling controls.

## 7. Measured Results (Seeded Demo & Test Runs)

- **Automated checks**: 34 backend tests pass (including 1-page PDF checks, claim rejection, host and origin refusal, and Playwright mock-form and CAPTCHA tests), along with `ruff`, `mypy --strict`, `eslint`, `tsc --noEmit` and `next build`.
- **Seeded demo (`scripts/seed_demo.py`)**: Imports `docs/demo-profile.json` (fictional persona Maya Lin), scores a sample role, generates a verified **1-page** LaTeX PDF, and drafts an approval-gated application packet.

## Not done yet

- The background queue has no producer or consumer, and there is no scheduled backup or restore screen.
- Very short skills such as "Go" or "PHP" can be missed when reading a posting.
- The claim check rejects new words, but not real words rearranged into a different claim. Read AI-written lines before sending a resume.

It is built to run on your own computer. It has no sign-in, so do not expose the API to a network. See [docs/audit-v3.md](docs/audit-v3.md).

## Running Locally

```bash
cp .env.example .env

# Backend (port 8000)
cd services/api
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000

# Frontend (port 3000)
cd apps/web
npm run build && npm run start -- -H 127.0.0.1 -p 3000

# Run all checks
./scripts/check.sh
```
