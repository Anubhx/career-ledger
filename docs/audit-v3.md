# Career Ledger audit (23 December 2026)

Scope: the web app and local API on branch `redesign-v3`, run against a copy of
the fictional demo database. The real database was not opened. Checks on the
API were single local requests, all on 127.0.0.1.

## Design critique

| # | Problem | Severity | Fix | State |
|---|---|---|---|---|
| D1 | Jobs: a score could appear under the wrong role profile, because the menu defaulted to the first one | High | Open on the profile that produced the score | Fixed |
| D2 | API offline shows "0 User verified", as if the library were empty | High | Say it is not loaded, offer a retry | Fixed |
| D3 | Career: Status column clipped, source paths wrap to five lines | High | Claim, category, status. Paths move to the detail panel | Fixed |
| D4 | Text contrast as low as 2.6:1 (`ledger`, dark) and 3.0:1 (`review`, light) | High | New colour values | Fixed on all screens |
| D5 | Jobs: the match result was squeezed into 320px, and the score breakdown was never shown | High | Wide detail area with evidence threads and breakdown | Fixed |
| D6 | Four equal KPI cards on each screen, often showing zeros | Medium | One summary sentence | Fixed |
| D7 | Permanent filter column takes a third of the width on tablets | Medium | Toolbar | Fixed |
| D8 | Raw values such as `manual_only` and `PREPARING` | Medium | Plain words | Fixed |
| D9 | "Worker: ok" even when no worker had ever run | Medium | Read the time of its last report | Fixed on all screens |
| D10 | Fonts were declared but never loaded | Medium | `next/font` | Fixed on all screens |
| D11 | Mobile sheets lack Escape and focus trapping | Medium | Native `<dialog>` | Fixed |
| D12 | Eligibility checks with no limit set, or needing you to confirm, were shown as passed | Medium | Separate "No limit set" and "Confirm" from "Clear" | Fixed |

Already good: no sideways scrolling at any size, no console errors, colours
from tokens, a bottom tab bar on phones, a distinct approval gate.

## Second critique, after all screens

| # | Still not right | Severity | Suggested fix |
|---|---|---|---|
| R1 | Profiles lists every verified fact with no search or grouping, so it is very long | Medium | Search, or group by job and project |
| R2 | The ink is strong for the first seconds after a screen opens | Low | Start with a smaller burst |
| R3 | Long job names make the list in Application Desk tall | Low | Show company first, title in two lines |
| R4 | Career leaves a large empty detail panel until a fact is chosen | Low | Select the first fact that needs review |

Checked on all five screens at 1440px in light and dark, and at 768px and 375px
in light: no sideways scroll, no console errors, no text under 4.5:1 among the
text sampled, and an offline message instead of an empty screen.

## Security findings

These are in the backend, which this redesign was told not to change.
None is fixed.

| ID | Finding | Severity | Status | Where |
|---|---|---|---|---|
| S1 | AI-written bullets can contain invented claims | High | Confirmed | `claim_validator.py` |
| S2 | Other websites can trigger actions that need no request body | Medium | Confirmed on the worker pause route | API routes, `POST` without a body |
| S3 | The API accepts any `Host` header | Not rated | Precondition confirmed, attack not attempted | API middleware |
| S4 | Short skills are dropped from postings | Accuracy bug | Confirmed | `jd_parser.py` |
| S5 | The Gemini key is sent in the URL | Note | By code reading | `ai_router.py` |

**S1.** The validator checks numbers, dates, employers and roles. "Led a
company-wide Kubernetes migration and managed a team of engineers at Google"
passed against an unrelated FastAPI fact, while "Cut costs by 40%" was
rejected. Fix: reject names and skills that are not in the cited fact, and show
the rewrite beside its source for approval.

**S2.** A `POST` to `/api/ops/worker/pause` with a foreign `Origin` returned 200
and paused the worker (since resumed). From the code,
`/api/applications/{id}/approve` is open in the same way, though it still needs
every answer approved first. That route was not tested. Fix: reject writes whose
`Origin` is not the app.

**S3.** `Host: attacker.example` on `/api/facts` returned 200. This is what a DNS
rebinding attack needs to let a website read career data. Fix: allow only
`127.0.0.1` and `localhost` (Starlette's `TrustedHostMiddleware`).

**S4.** Requirements under four characters are discarded unless already known.
"React, Vue, Go, PHP" kept only React, so gaps can be missing from a match.

**S5.** URLs tend to be logged. Fix: send the key in a header.

### Checked and fine

- A posting containing `<img onerror>` shows as text, and no script ran
- `javascript:` job links are rejected
- LaTeX text is escaped
- `npm audit --omit=dev`: 0 known vulnerabilities
- A pattern search of tracked files, history and browser files found no secrets

### Not checked

- Python dependencies (no `pip-audit` or `osv-scanner` on this machine)
- gitleaks and semgrep, which are not installed
- Hosting, DNS and email. The app runs locally
- Screen readers. Labels and keyboard use were checked, not a real reader
- Safari, Firefox and a real phone

`website-builder` is a WordPress skill. Only its general rules were used: one
main heading, one main action, short forms, a phone check.
