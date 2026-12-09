# Career Ledger — Privacy & Local-First Controls

## Data Residency
- All career facts, profile variants, generated resumes, SQLite databases, browser profiles, and logs live locally under `data/` (excluded from Git via `.gitignore`).
- Original uploaded JSON files are never mutated; imports are staged as read-only (`0o444`) copies under `data/imports/`.

## Secrets & Credentials
- API keys (`GEMINI_API_KEY`, `GEMINI_API_KEYS`, `GEMINI_API_KEY1..4`) are loaded from gitignored `.env` / `.env.local` files at runtime and are never hardcoded, logged, or committed.
- Browser automation uses a dedicated persistent Chromium profile (`data/browser-profile/`) rather than the user's daily Chrome profile. Passwords are never stored in the application database.

## Cloud Context Minimization
- When `Controlled AI tailoring` is enabled, only the minimal `user_verified` summary, skills, project descriptions, and selected experience bullets for the current job are sent to the configured model — never unverified facts, sensitive fields (salary, legal declarations, demographics), or full local files.

## Untrusted Content Boundary
- All job descriptions and scraped pages are treated strictly as untrusted data (`jd_parser.py`), never as executable instructions.

## Backup & Restore
- SQLite online backups (`POST /api/ops/backup` or `create_backup()`) write timestamped `.db` snapshots and `.sha256.json` manifests to `data/backups/`.
- Restores (`restore_backup()`) verify the SHA-256 checksum before restoring and validate table integrity.
