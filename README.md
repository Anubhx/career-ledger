# Career Ledger

A local-first, evidence-grounded career operations app: one verified career library, multiple honest resume variants, explainable job matching, and a human-approval gate on every automated action.

## Non-negotiable principles

1. Never invent a missing employment date, numerical impact, degree, certification, or skill level.
2. Every factual claim in a generated resume traces back to a `career_facts` row with a `source_path` and `verified_status`.
3. Conflicting source values are preserved and surfaced for resolution — never silently overwritten.
4. No automated final submission, legal declaration, salary claim, or demographic answer without explicit human approval.
5. Every job-source adapter defaults to `manual_only` until a human verifies its current terms.
6. Untrusted job descriptions and scraped pages are never treated as instructions.

## Repository layout

- `apps/web` — Next.js (TypeScript, Tailwind CSS) workspace UI
- `services/api` — FastAPI + SQLAlchemy + Alembic + SQLite backend
- `packages/shared-types`, `packages/ui` — shared packages
- `data/` — gitignored local workspace (`imports/`, `resumes/`, `exports/`, `browser-profile/`, `logs/`, `backups/`)
- `scripts/` — local developer scripts (`check.sh`)
- `docs/` — project plan, TODO, design system, skills setup

## Running locally

### 1. Environment

```bash
cp .env.example .env
```

### 2. Backend API (port 8000)

```bash
cd services/api
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify health:

```bash
curl http://127.0.0.1:8000/health
```

### 3. Frontend Web (port 3000)

```bash
cd apps/web
npm run dev
```

Open `http://127.0.0.1:3000`.

### 4. Run all checks

```bash
./scripts/check.sh
```
