from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.schemas.match import JobMatchOut, MatchScoreIn
from app.services.matching import list_matches, score_job_against_profile

router = APIRouter(prefix="/api/matches", tags=["matches"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=list[JobMatchOut])
def list_matches_route(
    db: DbSession,
    job_id: Annotated[int | None, Query()] = None,
    profile_id: Annotated[int | None, Query()] = None,
) -> list[JobMatchOut]:
    return list_matches(db=db, job_id=job_id, profile_id=profile_id)


@router.post("/score", response_model=JobMatchOut)
def score_match_route(
    payload: MatchScoreIn,
    db: DbSession,
) -> JobMatchOut:
    return score_job_against_profile(db=db, payload=payload)
