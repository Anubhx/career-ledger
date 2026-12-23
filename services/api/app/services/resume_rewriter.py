import json

import httpx

from app.core.config import settings
from app.models.career import CareerFact
from app.schemas.resume import ParsedJobDescription, ResumeClaimItem, StructuredResumePlan
from app.services.ai_router import call_gemini_json
from app.services.claim_validator import unsupported_terms

MAX_PROJECTS = 3
MAX_SKILLS = 18


def _is_supported(text: str, item: ResumeClaimItem, facts_by_id: dict[int, CareerFact]) -> bool:
    """A rewrite is used only if its facts back every word; otherwise the original stays."""
    if not all(fid in facts_by_id for fid in item.source_fact_ids):
        return False
    source = " ".join(facts_by_id[fid].value for fid in item.source_fact_ids)
    return not unsupported_terms(text, source)


def _apply_selection_and_rewrites(
    plan: StructuredResumePlan,
    parsed: dict[str, object],
    facts_by_id: dict[int, CareerFact],
) -> StructuredResumePlan:
    updated = plan.model_copy(deep=True)

    # 1. Select top 3 projects
    raw_proj_idx = parsed.get("selected_project_indices")
    if isinstance(raw_proj_idx, list) and updated.projects:
        chosen_p = [
            updated.projects[int(i)]
            for i in raw_proj_idx
            if isinstance(i, int) and 0 <= i < len(updated.projects)
        ]
        if chosen_p:
            updated.projects = chosen_p[:MAX_PROJECTS]
        else:
            updated.projects = updated.projects[:MAX_PROJECTS]
    else:
        updated.projects = updated.projects[:MAX_PROJECTS]

    # 2. Select top 18 skills
    raw_skill_idx = parsed.get("selected_skill_indices")
    if isinstance(raw_skill_idx, list) and updated.skills:
        chosen_s = [
            updated.skills[int(i)]
            for i in raw_skill_idx
            if isinstance(i, int) and 0 <= i < len(updated.skills)
        ]
        if chosen_s:
            updated.skills = chosen_s[:MAX_SKILLS]
        else:
            updated.skills = updated.skills[:MAX_SKILLS]
    else:
        updated.skills = updated.skills[:MAX_SKILLS]

    # 3. Optional concise summary rewrite
    new_summary = parsed.get("summary")
    if (
        isinstance(new_summary, str)
        and new_summary.strip()
        and updated.summary is not None
        and _is_supported(new_summary, updated.summary, facts_by_id)
    ):
        updated.summary.text = new_summary.strip()

    # 4. Optional concise bullet rewrites
    raw_bullets = parsed.get("bullets")
    if isinstance(raw_bullets, list):
        rewrites = {
            str(b["id"]): str(b["text"]).strip()
            for b in raw_bullets
            if isinstance(b, dict) and b.get("id") and b.get("text")
        }
        for exp_idx, exp in enumerate(updated.experience):
            for b_idx, bullet in enumerate(exp.bullets):
                key = f"exp_{exp_idx}_{b_idx}"
                if key in rewrites and _is_supported(rewrites[key], bullet, facts_by_id):
                    bullet.text = rewrites[key]
        for p_idx, proj in enumerate(updated.projects):
            for b_idx, bullet in enumerate(proj.bullets):
                key = f"proj_{p_idx}_{b_idx}"
                if key in rewrites and _is_supported(rewrites[key], bullet, facts_by_id):
                    bullet.text = rewrites[key]

    return updated


def rewrite_plan_controlled(
    plan: StructuredResumePlan,
    parsed_jd: ParsedJobDescription,
    facts_by_id: dict[int, CareerFact],
    use_ai: bool = False,
) -> tuple[StructuredResumePlan, str]:
    """Select best 3 projects + 18 skills and tighten bullets for 1-page fit."""
    if not use_ai:
        capped = plan.model_copy(deep=True)
        capped.projects = capped.projects[:MAX_PROJECTS]
        capped.skills = capped.skills[:MAX_SKILLS]
        return capped, "deterministic"

    projects_input = [
        {"idx": i, "name": p.name, "desc": (p.description or "")[:140]}
        for i, p in enumerate(plan.projects)
    ]
    skills_input = [{"idx": i, "name": s.text} for i, s in enumerate(plan.skills)]
    bullets_input = []
    for exp_idx, exp in enumerate(plan.experience):
        for b_idx, b in enumerate(exp.bullets):
            bullets_input.append({"id": f"exp_{exp_idx}_{b_idx}", "text": b.text})

    prompt = (
        f"Tailor this resume for: {parsed_jd.title or 'Target Role'} "
        f"(Skills: {', '.join(parsed_jd.required_skills[:10])}).\n"
        "Tasks:\n"
        "1. Pick the 3 best matching project indices (`selected_project_indices`, max 3).\n"
        "2. Pick up to 18 best matching skill indices (`selected_skill_indices`, max 18).\n"
        "3. Tighten `summary` (<= 2 lines) and `bullets` so the resume fits on 1 page.\n"
        "STRICT RULES: Keep all dates, numbers, percentages, employers, and tools "
        "truthful to the input — NEVER invent new numbers, dates, or claims.\n"
        'Return JSON: {"selected_project_indices":[...],"selected_skill_indices":[...],'
        '"summary":"...","bullets":[{"id":"...","text":"..."}]}\n\n'
        f"Summary: {plan.summary.text if plan.summary else ''}\n"
        f"Projects: {json.dumps(projects_input)}\n"
        f"Skills: {json.dumps(skills_input)}\n"
        f"Bullets: {json.dumps(bullets_input)}"
    )

    # 1. Try Gemini API router
    gemini_parsed, gemini_model_id = call_gemini_json(prompt)
    if gemini_parsed is not None and gemini_model_id is not None:
        return (
            _apply_selection_and_rewrites(plan, gemini_parsed, facts_by_id),
            gemini_model_id,
        )

    # 2. Fallback to local Ollama if configured
    if settings.ollama_model:
        try:
            with httpx.Client(timeout=20.0) as client:
                res = client.post(
                    f"{settings.ollama_base_url.rstrip('/')}/api/generate",
                    json={
                        "model": settings.ollama_model,
                        "prompt": prompt,
                        "stream": False,
                        "format": "json",
                    },
                )
                res.raise_for_status()
                body = res.json()
                parsed = json.loads(body.get("response", "{}"))
                if isinstance(parsed, dict):
                    return (
                        _apply_selection_and_rewrites(plan, parsed, facts_by_id),
                        f"ollama:{settings.ollama_model}",
                    )
        except Exception:
            pass

    capped = plan.model_copy(deep=True)
    capped.projects = capped.projects[:MAX_PROJECTS]
    capped.skills = capped.skills[:MAX_SKILLS]
    return capped, "deterministic-fallback"
