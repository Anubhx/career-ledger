#!/usr/bin/env python3
"""Seed an isolated SQLite database with the public-safe Maya Lin demo dataset."""

from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
API_DIR = REPO_ROOT / "services" / "api"
sys.path.insert(0, str(API_DIR))

from app.core.db import Base, SessionLocal, engine  # noqa: E402
from app.models.career import CareerFact, VerifiedStatus  # noqa: E402
from app.schemas.application import ApplicationCreateIn, QuestionDraftIn  # noqa: E402
from app.schemas.job import ManualJobImportIn  # noqa: E402
from app.schemas.match import MatchScoreIn  # noqa: E402
from app.schemas.resume import ResumeGenerateIn  # noqa: E402
from app.services.applications import create_application_packet  # noqa: E402
from app.services.importer import commit_import, preview_json_import  # noqa: E402
from app.services.jobs import import_manual_job  # noqa: E402
from app.services.matching import score_job_against_profile  # noqa: E402
from app.services.profiles import list_variants  # noqa: E402
from app.services.resume_pipeline import generate_resume_pipeline  # noqa: E402


def main() -> None:
    demo_json_path = REPO_ROOT / "docs" / "demo-profile.json"
    raw_bytes = demo_json_path.read_bytes()

    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        if db.query(CareerFact).count() == 0:
            preview = preview_json_import(db, raw_bytes, "demo-profile.json")
            decisions = [
                {
                    "source_path": item.source_path,
                    "value": item.value,
                    "category": item.category,
                    "canonical_key": item.canonical_key,
                    "action": "commit",
                }
                for item in preview.items
                if item.category and item.canonical_key
            ]
            from app.schemas.career import CommitMappingDecision

            commit_import(
                db,
                preview.staged_file,
                [CommitMappingDecision.model_validate(d) for d in decisions],
            )
            for fact in db.query(CareerFact).all():
                fact.verified_status = VerifiedStatus.USER_VERIFIED.value
            db.commit()

        variants = list_variants(db)
        ai_variant = next((v for v in variants if v.name == "AI & FDE"), variants[0])

        job_res = import_manual_job(
            db,
            ManualJobImportIn(
                url="https://careers.example.com/jobs/ai-product-engineer-402",
                company="Harbor Systems",
                title="AI Product Engineer",
                location="Remote",
                description=(
                    "Role: AI Product Engineer\n"
                    "Location: Remote\n"
                    "Responsibilities:\n"
                    "- Build Python and FastAPI document pipelines with deterministic validation\n"
                    "- Design accessible React and TypeScript interfaces\n"
                    "Requirements:\n"
                    "- Python\n- FastAPI\n- TypeScript\n- React\n- SQLite\n- Playwright\n"
                ),
            ),
        )
        score_job_against_profile(
            db,
            MatchScoreIn(job_id=job_res.job.id, profile_id=ai_variant.id),
        )
        res_out = generate_resume_pipeline(
            db,
            ResumeGenerateIn(
                variant_id=ai_variant.id,
                job_description=job_res.job.description,
                company_name=job_res.job.company,
                formats=["pdf"],
                use_ai_rewrite=False,
            ),
        )
        create_application_packet(
            db,
            ApplicationCreateIn(
                job_id=job_res.job.id,
                resume_id=res_out.resumes[0].id if res_out.resumes else None,
                questions=[
                    QuestionDraftIn(
                        question="Describe your experience with Python and FastAPI."
                    ),
                    QuestionDraftIn(question="What is your expected salary?"),
                    QuestionDraftIn(
                        question="Are you authorized to work in this location?"
                    ),
                ],
            ),
        )
        print(
            json.dumps(
                {
                    "facts": db.query(CareerFact).count(),
                    "variants": len(variants),
                    "job_id": job_res.job.id,
                    "resume_file": res_out.resumes[0].file_path
                    if res_out.resumes
                    else None,
                }
            )
        )


if __name__ == "__main__":
    main()
