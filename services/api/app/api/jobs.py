from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.adapters.registry import get_adapters
from app.core.db import get_db
from app.schemas.job import (
    AdapterInfoOut,
    FeedJobImportIn,
    JobDetailOut,
    JobImportResultOut,
    JobOut,
    JobRefreshIn,
    JobStatusUpdateIn,
    ManualJobImportIn,
)
from app.services.jobs import (
    get_job_detail,
    import_greenhouse_feed,
    import_manual_job,
    list_jobs,
    refresh_job_staleness,
    transition_job_status,
)

router = APIRouter(prefix="/api/jobs", tags=["jobs"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("/adapters", response_model=list[AdapterInfoOut])
def list_adapters_route() -> list[AdapterInfoOut]:
    return [
        AdapterInfoOut(
            name=a.name,
            policy_status=a.policy_status(),
            terms_url=a.terms_url,
        )
        for a in get_adapters()
    ]


@router.get("", response_model=list[JobOut])
def list_jobs_route(
    db: DbSession,
    status: Annotated[str | None, Query()] = None,
    source: Annotated[str | None, Query()] = None,
    q: Annotated[str | None, Query()] = None,
    include_duplicates: Annotated[bool, Query()] = True,
) -> list[JobOut]:
    return list_jobs(
        db=db,
        status=status,
        source=source,
        q=q,
        include_duplicates=include_duplicates,
    )


@router.post("/import-manual", response_model=JobImportResultOut)
def import_manual_route(
    payload: ManualJobImportIn,
    db: DbSession,
) -> JobImportResultOut:
    return import_manual_job(db=db, payload=payload)


@router.post("/import-feed", response_model=list[JobImportResultOut])
def import_feed_route(
    payload: FeedJobImportIn,
    db: DbSession,
) -> list[JobImportResultOut]:
    return import_greenhouse_feed(
        db=db,
        items=payload.items,
        company_fallback=payload.company_fallback,
    )


@router.get("/{job_id}", response_model=JobDetailOut)
def get_job_detail_route(job_id: int, db: DbSession) -> JobDetailOut:
    return get_job_detail(db=db, job_id=job_id)


@router.patch("/{job_id}/status", response_model=JobOut)
def transition_job_status_route(
    job_id: int,
    payload: JobStatusUpdateIn,
    db: DbSession,
) -> JobOut:
    return transition_job_status(db=db, job_id=job_id, payload=payload)


@router.post("/{job_id}/refresh", response_model=JobOut)
def refresh_job_route(
    job_id: int,
    payload: JobRefreshIn,
    db: DbSession,
) -> JobOut:
    return refresh_job_staleness(db=db, job_id=job_id, payload=payload)
