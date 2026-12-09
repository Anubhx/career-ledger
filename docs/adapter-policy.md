# Career Ledger — Adapter Policy Registry

Every job-source and portal adapter implements `JobPortalAdapter` (`can_handle`, `policy_status`, `inspect_application`, `fill_safe_fields`, `requires_human`, `capture_confirmation`) and **defaults `policy_status()` to `manual_only`** until a human explicitly verifies the target platform's terms.

| Adapter | Scope | `policy_status` | Terms / Evidence URL | Last Reviewed | Notes |
|---|---|---|---|---|---|
| `manual_url` | User-pasted job URLs & descriptions | `manual_only` | N/A (user-supplied) | 2026-12-08 | Works with zero platform integration; used for LinkedIn/Indeed manual handoff |
| `greenhouse_feed` | Public Greenhouse job-board JSON feeds | `manual_only` | https://developers.greenhouse.io/job-board.html | 2026-12-08 | Normalizes public board JSON items; browser fill/submit remains manual |
| `local_mock_portal` | Local `file://` and `127.0.0.1` HTML test fixtures | `allowed` | `local://mock-fixtures` | 2026-12-08 | Strictly restricted to local test fixtures; still enforces CAPTCHA hard-stop and explicit submit approval |

## Hard-Stop & Human-Handoff Rules
- Any adapter with `policy_status != "allowed"` immediately returns `manual_handoff` (`POLICY_MANUAL_ONLY`) without launching browser automation.
- On allowed local fixtures, `CAPTCHA_MFA` triggers an immediate hard stop (`CAPTCHA_OR_MFA`), and `SALARY_NOTICE`, `LEGAL_DECLARATION`, `DEMOGRAPHIC`, and `SUBMIT` fields are never auto-filled or clicked without separate explicit human approval.
