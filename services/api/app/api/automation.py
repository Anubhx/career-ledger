from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.application import Application, ApplicationAnswer
from app.models.automation import AutomationRun
from app.models.job import Job
from app.services.jobs import canonicalize_url
from app.workers.browser_worker import BrowserFillResult, run_browser_fill

router = APIRouter(prefix="/api/automation", tags=["automation"])
DbSession = Annotated[Session, Depends(get_db)]


class BrowserFillRequestIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    url: str = Field(min_length=5)
    profile: dict[str, str] = Field(default_factory=dict)
    answers: dict[str, dict[str, Any]] = Field(default_factory=dict)
    submit_approved: bool = False
    application_id: int | None = None


class AutomationRunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    adapter: str
    policy_status: str
    started_at: datetime
    ended_at: datetime | None
    result: str
    error_code: str | None


@router.get("/runs", response_model=list[AutomationRunOut])
def list_automation_runs_route(db: DbSession) -> list[AutomationRunOut]:
    rows = db.scalars(select(AutomationRun).order_by(AutomationRun.id.desc())).all()
    return [AutomationRunOut.model_validate(r) for r in rows]


def _check_submit_allowed(db: Session, payload: BrowserFillRequestIn) -> None:
    """A submit must match an application the person approved; the flag alone is not enough."""

    def refuse(reason: str) -> HTTPException:
        return HTTPException(status_code=403, detail=reason)

    application = db.get(Application, payload.application_id) if payload.application_id else None
    if application is None or application.status != "READY_FOR_REVIEW":
        raise refuse("Submitting needs an approved application.")
    job = db.get(Job, application.job_id)
    if job is None or canonicalize_url(payload.url) != canonicalize_url(job.canonical_url):
        raise refuse("This address is not the approved application's job.")
    rows = db.scalars(
        select(ApplicationAnswer).where(ApplicationAnswer.application_id == application.id)
    ).all()
    if not rows or not all(row.user_approved for row in rows):
        raise refuse("Every answer must be approved before submitting.")
    approved = {row.answer for row in rows}
    if any(answer.get("answer") not in approved for answer in payload.answers.values()):
        raise refuse("An answer differs from the approved one.")


@router.post("/fill", response_model=BrowserFillResult)
def browser_fill_route(
    payload: BrowserFillRequestIn,
    db: DbSession,
) -> BrowserFillResult:
    if payload.submit_approved:
        _check_submit_allowed(db, payload)
    return run_browser_fill(
        db=db,
        url=payload.url,
        profile=payload.profile,
        answers=payload.answers,
        submit_approved=payload.submit_approved,
    )
