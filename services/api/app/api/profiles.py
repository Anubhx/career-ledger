from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.schemas.profile import (
    ProfileResolvedFactsOut,
    ProfileVariantCreateIn,
    ProfileVariantOut,
    ProfileVariantUpdateIn,
)
from app.services.profiles import (
    create_variant,
    delete_variant,
    get_resolved_facts,
    list_variants,
    seed_starter_variants,
    update_variant,
)

router = APIRouter(prefix="/api/profiles", tags=["profiles"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=list[ProfileVariantOut])
def list_variants_route(db: DbSession) -> list[ProfileVariantOut]:
    return list_variants(db)


@router.post("/seed", response_model=list[ProfileVariantOut])
def seed_variants_route(db: DbSession) -> list[ProfileVariantOut]:
    return seed_starter_variants(db)


@router.post("", response_model=ProfileVariantOut, status_code=status.HTTP_201_CREATED)
def create_variant_route(
    payload: ProfileVariantCreateIn,
    db: DbSession,
) -> ProfileVariantOut:
    return create_variant(db, payload)


@router.patch("/{variant_id}", response_model=ProfileVariantOut)
def update_variant_route(
    variant_id: int,
    payload: ProfileVariantUpdateIn,
    db: DbSession,
) -> ProfileVariantOut:
    return update_variant(db, variant_id, payload)


@router.delete("/{variant_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_variant_route(variant_id: int, db: DbSession) -> Response:
    delete_variant(db, variant_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{variant_id}/resolved-facts", response_model=ProfileResolvedFactsOut)
def get_resolved_facts_route(
    variant_id: int,
    db: DbSession,
) -> ProfileResolvedFactsOut:
    return get_resolved_facts(db, variant_id)
