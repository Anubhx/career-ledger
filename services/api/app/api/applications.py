from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.schemas.application import (
    ApplicationAnswerUpdateIn,
    ApplicationCreateIn,
    ApplicationOut,
    ApplicationSubmitIn,
)
from app.services.applications import (
    approve_application,
    create_application_packet,
    get_application,
    list_applications,
    mark_application_submitted,
    update_application_answer,
)

router = APIRouter(prefix="/api/applications", tags=["applications"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=list[ApplicationOut])
def list_applications_route(db: DbSession) -> list[ApplicationOut]:
    return list_applications(db)


@router.post("", response_model=ApplicationOut, status_code=status.HTTP_201_CREATED)
def create_application_route(
    payload: ApplicationCreateIn,
    db: DbSession,
) -> ApplicationOut:
    return create_application_packet(db, payload)


@router.get("/{app_id}", response_model=ApplicationOut)
def get_application_route(app_id: int, db: DbSession) -> ApplicationOut:
    return get_application(db, app_id)


@router.patch("/{app_id}/answers/{answer_id}", response_model=ApplicationOut)
def update_answer_route(
    app_id: int,
    answer_id: int,
    payload: ApplicationAnswerUpdateIn,
    db: DbSession,
) -> ApplicationOut:
    return update_application_answer(db, app_id, answer_id, payload)


@router.post("/{app_id}/approve", response_model=ApplicationOut)
def approve_application_route(app_id: int, db: DbSession) -> ApplicationOut:
    return approve_application(db, app_id)


@router.post("/{app_id}/mark-submitted", response_model=ApplicationOut)
def mark_submitted_route(
    app_id: int,
    payload: ApplicationSubmitIn,
    db: DbSession,
) -> ApplicationOut:
    return mark_application_submitted(db, app_id, payload)
