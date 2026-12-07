from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.schemas.career import (
    BulkVerifyIn,
    BulkVerifyOut,
    CareerFactOut,
    ConflictResolveIn,
    FactDetailOut,
    FactsListOut,
    FactUpdateIn,
)
from app.services.facts import (
    bulk_update_fact_status,
    get_fact_detail,
    list_facts,
    resolve_conflict_group,
    rollback_fact,
    update_fact,
)

router = APIRouter(prefix="/api/facts", tags=["facts"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=FactsListOut)
def list_facts_route(
    db: DbSession,
    verified_status: Annotated[str | None, Query()] = None,
    category: Annotated[str | None, Query()] = None,
    q: Annotated[str | None, Query()] = None,
    conflicts_only: Annotated[bool, Query()] = False,
) -> FactsListOut:
    return list_facts(
        db=db,
        verified_status=verified_status,
        category=category,
        q=q,
        conflicts_only=conflicts_only,
    )


@router.get("/{fact_id}", response_model=FactDetailOut)
def get_fact_detail_route(
    fact_id: int,
    db: DbSession,
) -> FactDetailOut:
    return get_fact_detail(db=db, fact_id=fact_id)


@router.patch("/{fact_id}", response_model=CareerFactOut)
def update_fact_route(
    fact_id: int,
    payload: FactUpdateIn,
    db: DbSession,
) -> CareerFactOut:
    return update_fact(db=db, fact_id=fact_id, payload=payload)


@router.post("/{fact_id}/rollback/{event_id}", response_model=CareerFactOut)
def rollback_fact_route(
    fact_id: int,
    event_id: int,
    db: DbSession,
) -> CareerFactOut:
    return rollback_fact(db=db, fact_id=fact_id, event_id=event_id)


@router.post("/conflicts/{conflict_group_id}/resolve", response_model=list[CareerFactOut])
def resolve_conflict_route(
    conflict_group_id: str,
    payload: ConflictResolveIn,
    db: DbSession,
) -> list[CareerFactOut]:
    return resolve_conflict_group(
        db=db,
        conflict_group_id=conflict_group_id,
        payload=payload,
    )


@router.post("/bulk-status", response_model=BulkVerifyOut)
def bulk_status_route(
    payload: BulkVerifyIn,
    db: DbSession,
) -> BulkVerifyOut:
    return bulk_update_fact_status(db=db, payload=payload)
