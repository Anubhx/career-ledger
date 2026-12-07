# Career Ledger — Design System

## Grounding

Career Ledger is a personal career-operations workspace, not a chat wrapper and
not a marketing site. The user is making real decisions in here — which claim is
verified, which job cleared eligibility, whether to approve a final submit. The
design's job is to make the data and the next action obvious, and to make trust
visible: provenance, confidence, and status are first-class visual elements, not
footnotes.

Treat this like a ledger, not a feed: entries, evidence, and a clear audit trail,
rendered with the restraint of financial/legal tooling rather than the energy of
a consumer AI product.

**Avoid by default** (these are the generic "AI-generated" tells — don't reach
for them here): warm cream background with a high-contrast serif + terracotta
accent; near-black background with one acid accent; identical rounded SaaS
cards with the same soft grey shadow on everything; tracked-out ALL-CAPS eyebrow
labels; em-dash labels; a monospace face used for every small data point; a "→"
tacked onto every button.

## Color

Calm neutral foundation, one deliberate accent, semantic colors reserved strictly
for status — never used decoratively elsewhere in the UI.

| Token | Hex | Use |
|---|---|---|
| `paper` | `#F1F0EB` | app background |
| `surface` | `#FFFFFF` | cards, panels, table rows |
| `ink` | `#1B1E1C` | primary text |
| `slate` | `#5A6460` | secondary text, captions, metadata |
| `line` | `#D9D7CE` | hairline borders, dividers |
| `ledger` (accent) | `#2C4A56` | primary actions, links, active states, focus ring |
| `verified` (status) | `#3C6B48` | "user_verified" / "Ready" / success only |
| `review` (status) | `#B2823A` | "needs_review" / "Needs review" only |
| `stale` (status) | `#9A5240` | "stale" / "Rejected" / "Expired" only |

Dark mode: invert to `ink` (`#17191A`) as background, `surface` → `#202322`,
`paper`-role text → `#ECEAE3`, keep `ledger` and the three status colors but
lift their lightness ~8–10% for contrast on the dark surface. Never recolor
status chips by background — always pair color with the text label and an icon.

## Typography

Two families, clearly distinct roles. Neither is the generic warm-serif-display
pairing called out above.

- **Display / headings:** Space Grotesk (500/600 weight). Used for page titles,
  section headers, and the one or two numbers per screen that matter most
  (match score, queue depth). Geometric and a little mechanical — fits a tool
  that's precise about evidence.
- **Body / UI / data:** Public Sans (400/500/600). Built for dense, legible
  government and civic data tables — exactly the density this app's job list,
  fact table, and application tracker need. Use it for everything else:
  labels, buttons, table cells, form fields.
- **Data tags / IDs / timestamps only:** JetBrains Mono (400), small size,
  `slate` color. Reserve monospace for things that are literally codes —
  job IDs, file checksums, source paths — not for ordinary labels.

Type scale (px / line-height):

| Role | Size | Line height | Weight |
|---|---|---|---|
| Display | 32 | 1.15 | 600 |
| H1 | 24 | 1.25 | 600 |
| H2 | 18 | 1.35 | 600 |
| Body | 15 | 1.5 | 400 |
| Small / caption | 13 | 1.45 | 400–500 |
| Mono tag | 12 | 1.4 | 400 |

Line length under ~80 characters for body copy. No single-word accenting in
headlines, no ALL-CAPS labels.

## Layout

Left-aligned, information-dense, three-zone dashboard rather than a centered
marketing layout. Prioritize desktop density; collapse to a single scrollable
column with the same component order on mobile.

```
+----------------------------------------------------------------+
| Career Ledger        [Career] [Profiles] [Jobs] [Apps]  ● synced|
+--------------+---------------------------------+----------------+
| Filters      |  Job / Fact / Application table  |  Detail panel |
| - status     |  (dense rows, sortable columns)   |  - evidence   |
| - source     |                                   |  - confidence |
| - tags       |  [row] -> selects right panel     |  - actions    |
+--------------+---------------------------------+----------------+
| health: worker ok · last sync 2m ago · queue 3   |  approve bar  |
+----------------------------------------------------------------+
```

Alignment: left-align all text and table content; right-align numeric columns
(scores, dates formatted consistently). No centered body copy anywhere.

## Status and provenance (core visual language)

- Every status is a text label + small icon, never color alone.
- Every AI-generated claim on screen that traces to a `career_facts` row shows
  a small provenance affordance on hover/focus (source + verified_status) —
  this is the app's signature interaction, make it feel reliable, not decorative.
- Confidence is shown as a short word ("High / Medium / Low confidence") next
  to the number, not just a numeric score or a bare progress bar.

## Components

- **Tables** are the primary surface, not cards. Compact row height, zebra via
  `surface`/`paper` alternation, not shadows.
- **Buttons:** one filled primary (`ledger` background) per screen max; the
  rest are outline or text buttons. Button copy is the action in active voice
  ("Approve application," not "Submit").
- **Approval gate:** the only element on screen allowed a slightly heavier
  visual weight than the primary button — it should read as a deliberate,
  separate control, not just another button in a row.
- **Empty states:** state what's missing and the one action that fixes it —
  never a mascot or a joke.
- **Motion:** one orchestrated reveal on first load of a panel; otherwise
  motion only responds to a user action (expand, confirm, approve). No
  hover-triggered card lifts applied uniformly across the grid.

## Accessibility floor (non-negotiable)

- Keyboard-operable primary flows, visible focus ring in `ledger` color
- Color contrast checked for all text/background pairs, including status chips
- `prefers-reduced-motion` respected — disable the load-reveal and any transition
- Semantic HTML landmarks and labels for every form field and status chip
