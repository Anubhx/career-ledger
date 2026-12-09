# Career Ledger — Architecture & Model Routing

## System Overview

Career Ledger is a local-first career operations workspace built around a single permanent asset: a **verified `career_facts` library** with field-level provenance (`source_path`, `verified_status`, and `audit_events`).

```mermaid
flowchart TD
    UI["Next.js Dashboard (apps/web)"] -->|"REST JSON"| API["FastAPI Service (services/api)"]
    API -->|"SQLAlchemy + Alembic"| DB["SQLite (data/career_ledger.db)"]
    API -->|"Plan & Validate"| VAL["Deterministic Claim Validator"]
    VAL -->|"Tectonic / ReportLab / python-docx"| DOC["ATS DOCX & 1-Page PDF"]
    API -->|"Controlled Rewrite"| RTR["AI Router (ai_router.py)"]
    RTR -->|"Configured Cloud Key"| GEM["Gemini API"]
    RTR -->|"Local Fallback"| OLL["Ollama Local Model"]
    API -->|"Persistent Profile"| PW["Playwright Browser Worker"]
    PW -->|"Policy Gate (manual_only default)"| PORTAL["Local Fixtures / Manual Handoff"]
```

## Model Routing Policy

1. **Deterministic by default**: JD parsing (`jd_parser.py`), fact retrieval/ranking (`resume_planner.py`), eligibility gates & weighted fit scoring (`matching.py`), and claim validation (`claim_validator.py`) run in deterministic Python with zero LLM calls.
2. **Controlled AI tailoring (`ai_router.py` + `resume_rewriter.py`)**:
   - When enabled, the router sends only the selected `user_verified` facts (never the raw database or unverified entries) to the configured Gemini model (`GEMINI_MODEL`) or local Ollama (`OLLAMA_MODEL`).
   - Multiple API keys (`GEMINI_API_KEY`, `GEMINI_API_KEYS`, `GEMINI_API_KEY1..4`) are managed in memory with per-key `429` cooldown (`60s`) and permanent `401/403` disablement, falling back to Ollama or deterministic output if unavailable.
   - Raw API keys are never logged, printed, or persisted.
3. **Deterministic Claim Validation**:
   - Every generated resume passes through `validate_resume_claims()` **after** AI rewriting and **before** DOCX/PDF rendering or DB persistence.
   - Any unverified `fact_id`, missing `source_path`, altered employer/date/institution, or invented numeric/date token raises `ClaimValidationError` (`HTTP 422`).

## Data-Provenance Worked Example

1. **Import (`POST /api/imports/preview`)**: `docs/demo-profile.json` is copied read-only (`0o444`) to `data/imports/<timestamp>_<sha256>_demo-profile.json`.
2. **Row Storage**: `work[0].role` becomes a `career_facts` row with `canonical_key="experience[0].role"`, `value="Product & Design Engineer"`, `source_path="data/imports/...#$.work[0].role"`, and `verified_status="imported"`.
3. **Verification**: User reviews and marks the fact `user_verified` (logged in `audit_events` with `before`/`after` snapshots for rollback).
4. **Resume Output**: When **Resume Studio** generates a 1-page PDF, `resumes.provenance_json` records the exact `traced_fact_ids`, `checked_claims`, `checksum` (SHA-256), and `pdf_check` (`page_count`, `extracted_char_count`).
