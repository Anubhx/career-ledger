import json

import httpx

from app.core.config import settings
from app.models.career import CareerFact
from app.schemas.resume import ParsedJobDescription, StructuredResumePlan
from app.services.ai_router import call_gemini_json


def rewrite_plan_controlled(
    plan: StructuredResumePlan,
    parsed_jd: ParsedJobDescription,
    facts_by_id: dict[int, CareerFact],
    use_ai: bool = False,
) -> tuple[StructuredResumePlan, str]:
    """Select/rewrite only verified facts via Gemini or Ollama, never inventing claims."""
    if not use_ai:
        return plan, "deterministic"

    selected_bullets = []
    for exp_idx, exp in enumerate(plan.experience):
        for b_idx, bullet in enumerate(exp.bullets):
            selected_bullets.append(
                {
                    "id": f"exp_{exp_idx}_{b_idx}",
                    "text": bullet.text,
                    "source_fact_ids": bullet.source_fact_ids,
                }
            )

    if not selected_bullets:
        return plan, "deterministic"

    prompt = (
        "Rewrite each resume bullet to be concise and action-oriented for the target "
        f"role ({parsed_jd.title or 'target role'}) so the resume fits cleanly on 1 page. "
        "STRICT RULES: Do NOT add any new numbers, percentages, dates, tools, "
        "employers, or claims that are not in the input text. "
        'Return JSON: {"bullets": [{"id": "...", "text": "..."}]}.\n\n'
        f"Input: {json.dumps(selected_bullets)}"
    )

    # 1. Try Gemini API router if configured
    gemini_parsed, gemini_model_id = call_gemini_json(prompt)
    if gemini_parsed is not None and gemini_model_id is not None:
        raw_bullets = gemini_parsed.get("bullets", [])
        if isinstance(raw_bullets, list):
            rewrites = {
                str(b["id"]): str(b["text"]).strip()
                for b in raw_bullets
                if isinstance(b, dict) and b.get("id") and b.get("text")
            }
            updated = plan.model_copy(deep=True)
            for exp_idx, exp in enumerate(updated.experience):
                for b_idx, bullet in enumerate(exp.bullets):
                    key = f"exp_{exp_idx}_{b_idx}"
                    if key in rewrites and all(
                        fid in facts_by_id for fid in bullet.source_fact_ids
                    ):
                        bullet.text = rewrites[key]
            return updated, gemini_model_id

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
                rewrites = {
                    str(b["id"]): str(b["text"]).strip()
                    for b in parsed.get("bullets", [])
                    if b.get("id") and b.get("text")
                }
                updated = plan.model_copy(deep=True)
                for exp_idx, exp in enumerate(updated.experience):
                    for b_idx, bullet in enumerate(exp.bullets):
                        key = f"exp_{exp_idx}_{b_idx}"
                        if key in rewrites and all(
                            fid in facts_by_id for fid in bullet.source_fact_ids
                        ):
                            bullet.text = rewrites[key]
                return updated, f"ollama:{settings.ollama_model}"
        except Exception:
            pass

    return plan, "deterministic-fallback"
