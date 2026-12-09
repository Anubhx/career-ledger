# Career Ledger

A local-first, evidence-grounded career operations workspace: one verified career library, honest role variants, deterministic claim-validated 1-page resumes, explainable job matching, and a human-approval gate on every external action.

![Career Ledger Demo](docs/media/career-ledger-demo.gif)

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
| **Career Library** | `/` | Immutable JSON import, dense mapping preview, conflict preservation, verification workflow, and audit-log rollback |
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

- **Automated verification**: `./scripts/check.sh` passes `ruff`, `mypy --strict`, `eslint`, `tsc --noEmit`, `next build`, and **17/17 pytest tests** (including golden 1-page LaTeX PDF checks, loud `422` validation failure on invented metrics, Playwright Chromium mock-form & CAPTCHA fixture tests, and SQLite backup/restore verification — see [docs/test-report.md](docs/test-report.md)).
- **Seeded demo (`scripts/seed_demo.py`)**: Imports `docs/demo-profile.json` (fictional persona Maya Lin), scores a sample role, generates a verified **1-page** LaTeX PDF, and drafts an approval-gated application packet.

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
