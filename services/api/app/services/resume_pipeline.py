import json

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, settings
from app.models.career import AuditEvent
from app.models.profile import ProfileVariant
from app.models.resume import Resume
from app.schemas.resume import (
    PdfTextCheckReport,
    ResumeGenerateIn,
    ResumeGenerateOut,
    ResumeOut,
)
from app.services.claim_validator import ClaimValidationError, validate_resume_claims
from app.services.jd_parser import parse_job_description
from app.services.resume_planner import build_resume_plan
from app.services.resume_renderer import (
    build_resume_filepath,
    render_docx,
    render_latex_pdf,
    verify_pdf_text_extraction,
)
from app.services.resume_rewriter import rewrite_plan_controlled


def generate_resume_pipeline(
    db: Session,
    payload: ResumeGenerateIn,
) -> ResumeGenerateOut:
    variant = db.get(ProfileVariant, payload.variant_id)
    if variant is None:
        raise HTTPException(status_code=404, detail="Profile variant not found.")

    parsed_jd = parse_job_description(payload.job_description)
    use_gemini_full_pool = bool(
        payload.use_ai_rewrite and settings.configured_gemini_keys and settings.gemini_model.strip()
    )
    plan, facts_by_id = build_resume_plan(
        db=db,
        variant_id=payload.variant_id,
        parsed_jd=parsed_jd,
        max_projects=None if use_gemini_full_pool else 3,
        max_skills=None if use_gemini_full_pool else 18,
    )

    if not facts_by_id:
        raise HTTPException(
            status_code=400,
            detail="No user_verified career_facts available for this variant.",
        )

    rewritten_plan, model_used = rewrite_plan_controlled(
        plan=plan,
        parsed_jd=parsed_jd,
        facts_by_id=facts_by_id,
        use_ai=payload.use_ai_rewrite,
    )

    validation = validate_resume_claims(rewritten_plan, facts_by_id)
    if not validation.passed:
        raise ClaimValidationError(validation)

    max_ver = db.scalar(select(func.max(Resume.version)).where(Resume.variant_id == variant.id))
    next_version = (max_ver or 0) + 1
    prompt_version = "m3-v1"

    created_resumes: list[Resume] = []
    pdf_check: PdfTextCheckReport | None = None

    for fmt in payload.formats:
        out_path = build_resume_filepath(
            candidate_name=rewritten_plan.header.name,
            variant_name=variant.name,
            company_name=payload.company_name,
            version=next_version,
            fmt=fmt,
        )
        if fmt == "docx":
            rel_path, checksum = render_docx(rewritten_plan, out_path)
        else:
            rel_path, checksum = render_latex_pdf(rewritten_plan, out_path)
            pdf_check = verify_pdf_text_extraction(
                REPO_ROOT / rel_path,
                rewritten_plan,
            )
            if not pdf_check.passed:
                raise HTTPException(
                    status_code=500,
                    detail=(
                        "Generated PDF failed text-extraction check; "
                        f"missing tokens: {pdf_check.missing_tokens}"
                    ),
                )

        provenance_payload = {
            "traced_fact_ids": validation.traced_fact_ids,
            "checked_claims": validation.checked_claims,
            "parsed_jd_title": parsed_jd.title,
            "plan": rewritten_plan.model_dump(),
            "pdf_check": pdf_check.model_dump() if pdf_check else None,
        }
        resume_row = Resume(
            variant_id=variant.id,
            job_id=None,
            file_path=rel_path,
            format=fmt,
            checksum=checksum,
            version=next_version,
            model_used=model_used,
            prompt_version=prompt_version,
            provenance_json=json.dumps(provenance_payload),
        )
        db.add(resume_row)
        db.flush()
        created_resumes.append(resume_row)

        db.add(
            AuditEvent(
                actor="user",
                action="generate_resume",
                entity_type="resume",
                entity_id=str(resume_row.id),
                metadata_json=json.dumps(
                    {
                        "variant_id": variant.id,
                        "format": fmt,
                        "version": next_version,
                        "checksum": checksum,
                        "traced_fact_ids": validation.traced_fact_ids,
                    }
                ),
            )
        )

    db.commit()
    for r in created_resumes:
        db.refresh(r)

    return ResumeGenerateOut(
        parsed_jd=parsed_jd,
        plan=rewritten_plan,
        validation=validation,
        pdf_check=pdf_check,
        resumes=[ResumeOut.model_validate(r) for r in created_resumes],
    )


def list_resumes(db: Session) -> list[ResumeOut]:
    rows = db.scalars(select(Resume).order_by(Resume.id.desc())).all()
    return [ResumeOut.model_validate(r) for r in rows]
