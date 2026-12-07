from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT
from app.core.db import get_db
from app.models.resume import Resume
from app.schemas.resume import ResumeGenerateIn, ResumeGenerateOut, ResumeOut
from app.services.claim_validator import ClaimValidationError
from app.services.resume_pipeline import generate_resume_pipeline, list_resumes

router = APIRouter(prefix="/api/resumes", tags=["resumes"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=list[ResumeOut])
def list_resumes_route(db: DbSession) -> list[ResumeOut]:
    return list_resumes(db)


@router.post("/generate", response_model=ResumeGenerateOut)
def generate_resume_route(
    payload: ResumeGenerateIn,
    db: DbSession,
) -> ResumeGenerateOut:
    try:
        return generate_resume_pipeline(db=db, payload=payload)
    except ClaimValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail={
                "message": "Claim validation failed. Resume generation aborted.",
                "errors": exc.report.errors,
            },
        ) from exc


@router.get("/{resume_id}/download")
def download_resume_route(resume_id: int, db: DbSession) -> FileResponse:
    row = db.get(Resume, resume_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Resume not found.")
    full_path = (REPO_ROOT / row.file_path).resolve()
    if not full_path.exists():
        raise HTTPException(status_code=404, detail="Resume file missing on disk.")
    return FileResponse(path=str(full_path), filename=full_path.name)
