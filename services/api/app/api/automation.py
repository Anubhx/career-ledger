from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.automation import AutomationRun
from app.workers.browser_worker import BrowserFillResult, run_browser_fill

router = APIRouter(prefix="/api/automation", tags=["automation"])
DbSession = Annotated[Session, Depends(get_db)]


class BrowserFillRequestIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    url: str = Field(min_length=5)
    profile: dict[str, str] = Field(default_factory=dict)
    answers: dict[str, dict[str, Any]] = Field(default_factory=dict)
    submit_approved: bool = False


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


@router.post("/fill", response_model=BrowserFillResult)
def browser_fill_route(
    payload: BrowserFillRequestIn,
    db: DbSession,
) -> BrowserFillResult:
    return run_browser_fill(
        db=db,
        url=payload.url,
        profile=payload.profile,
        answers=payload.answers,
        submit_approved=payload.submit_approved,
    )
