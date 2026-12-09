# Career Ledger — Test & Verification Report

## Automated Checks (`./scripts/check.sh`)
- **Backend lint & format**: `ruff check` and `ruff format --check` (0 errors across all Python files)
- **Backend typecheck**: `mypy app tests` (`strict = true`, 0 issues)
- **Backend test suite (`pytest`)**: **17 passed**
  - `test_health.py` (1 test): `/health` endpoint & SQLite connectivity
  - `test_m1_career_library.py` (1 test): immutable JSON import preview, conflict preservation, explicit human resolution, manual edit & audit rollback
  - `test_m2_profiles.py` (3 tests): starter variant seeding, CRUD + versioning, schema/DB guard rails forbidding unverified/invented facts, group-level exclusion cascade
  - `test_m3_resume_studio.py` (2 tests): golden DOCX + 1-page LaTeX (`tectonic` + `resume.cls`) PDF generation with `pypdf` ligature/de-hyphenation text check, and loud `HTTP 422` failure when an invented metric/date (`85%` / `2026`) is injected
  - `test_m4_job_inbox.py` (3 tests): `manual_only` adapter policy defaults, 3-tier deduplication preserving linked duplicates, end-to-end lifecycle transitions, staleness/expiry refresh
  - `test_m5_matching.py` (1 test): hard eligibility gates separated from 6-factor weighted fit score, JD completeness confidence, invalid weight rejection
  - `test_m6_application_desk.py` (1 test): evidence-backed screening drafts, un-inferred sensitive fields (`salary_notice`, `legal_declaration`, `demographic`), per-answer approval gate
  - `test_m7_browser_worker.py` (2 tests): real Chromium persistent profile (`launch_persistent_context`) against local HTML fixtures (`mock_application_form.html`, `mock_captcha_form.html`), CAPTCHA hard-stop, `manual_only` handoff
  - `test_m8_persistence.py` (3 tests): idempotent job enqueue, stale-lease recovery marking `final_submit` as `unknown_needs_user`, battery/quiet-hours/concurrency guardrails, SQLite online backup + verified restore
- **Frontend lint, typecheck & build**: `eslint`, `tsc --noEmit`, and `next build` (0 errors across `/`, `/profiles`, `/resumes`, `/jobs`, `/apps`).

## What Is Not Covered by Automated Tests
- Live external job portals (e.g., LinkedIn, Workday, Greenhouse production sites) — intentionally excluded per adapter policy (`manual_only`) and tested instead against deterministic local HTML fixtures.
- Live Gemini API quota exhaustion under sustained production traffic — tested via unit/config checks and single-call connectivity verification.
