# Career Ledger — Skills Setup

Run these in your Antigravity / Claude Code environment on your own machine —
they install skills into *that* agent's workspace, not this chat.

## Install commands

```bash
# 1. UI/UX review skill (design critique pass)
git clone https://github.com/nextlevelbuilder/ui-ux-pro-max-skill

# 2. Web design guidelines (from Vercel Labs' skill collection)
git clone https://github.com/vercel-labs/agent-skills.git
cd agent-skills/skills/web-design-guidelines
cd ../../..   # back to project root when done

# 3. Anti-template / anti-"AI slop" writing & design pass
git clone https://github.com/heydamir/unslop

# 4. Taste / aesthetic judgment pass
git clone https://github.com/leonxlnx/taste-skill

# 5. System design skill, installed via the skills CLI
npx skills add miles990/claude-software-skills --skill system-design
```

Place the cloned repos wherever your Antigravity setup expects project skills
(commonly a `skills/` or `.agent-skills/` directory at the repo root — check
each tool's own README for the exact path its agent scans). Keep them out of
`data/` and out of anything your `.gitignore` already excludes.

## What each one is for, and when to invoke it

| Skill | Use it for | Invoke during |
|---|---|---|
| `ui-ux-pro-max-skill` | Structured UI/UX critique — layout, hierarchy, usability issues | End of every milestone that touches `apps/web`; before M9 portfolio screenshots |
| `web-design-guidelines` | Baseline web design conventions (semantics, responsive behavior, general best practice) | While building any new page/screen, before `ui-ux-pro-max` critique |
| `unslop` | Catches templated, generic-AI-tell copy and layout (the exact failure mode `design-system.md` warns against) | After drafting any UI copy or a new screen's first pass |
| `taste-skill` | A second, more subjective aesthetic-judgment pass once the structural issues are fixed | After `unslop`, before calling a screen "done" |
| `system-design` (claude-software-skills) | Architecture review — data model, adapter boundaries, queue design, API contracts | M0 (initial architecture), M5 (matching engine), M7 (browser worker), M8 (persistence) |

## Already available, no install needed

This project also benefits from Career Ledger's own built-in engineering
disciplines, which aren't separate skills but should be enforced the same way:

- Claim validation (deterministic code, not an LLM policing itself) — see `plan.md` §1
- Adapter policy registry defaulting to `manual_only` — see `plan.md` risk register
- Accessibility floor — see `design-system.md`

## Suggested review order per milestone

1. Build the feature (per `TODO.md`).
2. Run `system-design` review if the milestone touches data model, adapters,
   the queue, or the AI router.
3. Run `web-design-guidelines` + `unslop` + `taste-skill` on any new or changed
   screen, in that order.
4. Run `ui-ux-pro-max-skill` as a final structured critique before marking the
   milestone's exit condition met.
5. Update `docs/architecture.md` / `docs/runbook.md` if behavior changed.
