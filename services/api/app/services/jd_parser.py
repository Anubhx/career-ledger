import re

from app.schemas.resume import ParsedJobDescription

_SENIORITY_PATTERNS = [
    ("staff", "Staff"),
    ("principal", "Principal"),
    ("lead", "Lead"),
    ("senior", "Senior"),
    ("sr.", "Senior"),
    ("mid-level", "Mid-level"),
    ("junior", "Junior"),
    ("entry-level", "Entry-level"),
    ("intern", "Intern"),
]

_KNOWN_SKILLS = [
    "python",
    "typescript",
    "javascript",
    "react",
    "next.js",
    "fastapi",
    "django",
    "sql",
    "postgresql",
    "sqlite",
    "docker",
    "kubernetes",
    "aws",
    "gcp",
    "playwright",
    "figma",
    "design systems",
    "accessibility",
    "wcag",
    "ux research",
    "llm",
    "rag",
    "agents",
    "evaluation",
    "pytorch",
    "tailwind",
    "git",
    "ci/cd",
]


def parse_job_description(raw_text: str) -> ParsedJobDescription:
    """Parse untrusted job description text into structured fields without executing it."""
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
    lower_full = raw_text.lower()

    title: str | None = None
    location: str | None = None
    seniority: str | None = None
    responsibilities: list[str] = []
    required_skills: list[str] = []
    preferred_skills: list[str] = []

    for line in lines[:5]:
        m_title = re.match(r"^(?:role|title|position)\s*:\s*(.+)$", line, re.I)
        if m_title:
            title = m_title.group(1).strip()
            break
    if title is None and lines:
        first = lines[0]
        if len(first) <= 100 and not first.endswith("."):
            title = first

    for line in lines:
        m_loc = re.match(r"^location\s*:\s*(.+)$", line, re.I)
        if m_loc:
            location = m_loc.group(1).strip()
            break
    if location is None:
        if "remote" in lower_full:
            location = "Remote"
        elif "hybrid" in lower_full:
            location = "Hybrid"

    for token, label in _SENIORITY_PATTERNS:
        if re.search(rf"\b{re.escape(token)}\b", lower_full):
            seniority = label
            break

    section = "general"
    for line in lines:
        low = line.lower().rstrip(":")
        if any(
            h in low for h in ("responsibilities", "what you'll do", "what you will do", "duties")
        ):
            section = "resp"
            continue
        if any(h in low for h in ("preferred", "nice to have", "bonus", "plus")):
            section = "pref"
            continue
        if any(
            h in low for h in ("requirements", "required", "qualifications", "skills", "must have")
        ):
            section = "req"
            continue

        bullet = re.sub(r"^[-*•]\s*", "", line).strip()
        if not bullet or len(bullet) < 4:
            continue
        if section == "resp":
            responsibilities.append(bullet)
        elif section == "req":
            required_skills.append(bullet)
        elif section == "pref":
            preferred_skills.append(bullet)

    # Also extract recognized skill tokens for deterministic tag matching
    for skill in _KNOWN_SKILLS:
        if re.search(rf"\b{re.escape(skill)}\b", lower_full):
            if skill not in [s.lower() for s in required_skills]:
                required_skills.append(skill)

    return ParsedJobDescription(
        title=title,
        seniority=seniority,
        location=location,
        responsibilities=responsibilities[:12],
        required_skills=required_skills[:20],
        preferred_skills=preferred_skills[:12],
    )
