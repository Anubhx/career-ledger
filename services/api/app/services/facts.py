import json

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.career import AuditEvent, CareerFact, VerifiedStatus
from app.schemas.career import (
    AuditEventOut,
    BulkVerifyIn,
    BulkVerifyOut,
    CareerFactOut,
    ConflictResolveIn,
    FactDetailOut,
    FactsListOut,
    FactUpdateIn,
)


def _snapshot(fact: CareerFact) -> dict[str, str | None]:
    return {
        "category": fact.category,
        "canonical_key": fact.canonical_key,
        "value": fact.value,
        "verified_status": fact.verified_status,
        "conflict_group_id": fact.conflict_group_id,
    }


def list_facts(
    db: Session,
    verified_status: str | None = None,
    category: str | None = None,
    q: str | None = None,
    conflicts_only: bool = False,
) -> FactsListOut:
    all_facts = db.scalars(
        select(CareerFact).order_by(CareerFact.updated_at.desc(), CareerFact.id.desc())
    ).all()

    counts: dict[str, int] = {status.value: 0 for status in VerifiedStatus}
    conflict_count = 0
    for f in all_facts:
        counts[f.verified_status] = counts.get(f.verified_status, 0) + 1
        if f.conflict_group_id is not None:
            conflict_count += 1

    filtered = all_facts
    if verified_status:
        filtered = [f for f in filtered if f.verified_status == verified_status]
    if category:
        filtered = [f for f in filtered if f.category == category]
    if conflicts_only:
        filtered = [f for f in filtered if f.conflict_group_id is not None]
    if q:
        needle = q.lower().strip()
        filtered = [
            f
            for f in filtered
            if needle in f.value.lower()
            or needle in f.canonical_key.lower()
            or needle in f.source_path.lower()
            or needle in f.category.lower()
        ]

    return FactsListOut(
        items=[CareerFactOut.model_validate(f) for f in filtered],
        counts=counts,
        conflict_count=conflict_count,
    )


def get_fact_detail(db: Session, fact_id: int) -> FactDetailOut:
    fact = db.get(CareerFact, fact_id)
    if fact is None:
        raise HTTPException(status_code=404, detail="Career fact not found.")

    events = db.scalars(
        select(AuditEvent)
        .where(
            AuditEvent.entity_type == "career_fact",
            AuditEvent.entity_id == str(fact_id),
        )
        .order_by(AuditEvent.id.desc())
    ).all()

    conflicts: list[CareerFact] = []
    if fact.conflict_group_id is not None:
        conflicts = list(
            db.scalars(
                select(CareerFact)
                .where(CareerFact.conflict_group_id == fact.conflict_group_id)
                .order_by(CareerFact.id.asc())
            ).all()
        )

    return FactDetailOut(
        fact=CareerFactOut.model_validate(fact),
        audit_events=[AuditEventOut.model_validate(e) for e in events],
        conflicts=[CareerFactOut.model_validate(c) for c in conflicts],
    )


def update_fact(db: Session, fact_id: int, payload: FactUpdateIn) -> CareerFactOut:
    fact = db.get(CareerFact, fact_id)
    if fact is None:
        raise HTTPException(status_code=404, detail="Career fact not found.")

    before = _snapshot(fact)
    action = "update"

    if payload.value is not None:
        fact.value = payload.value.strip()
    if payload.category is not None:
        fact.category = payload.category.strip()
    if payload.canonical_key is not None:
        fact.canonical_key = payload.canonical_key.strip()
    if payload.verified_status is not None:
        if payload.value is None and payload.category is None and payload.canonical_key is None:
            action = "status_change"
        fact.verified_status = payload.verified_status

    after = _snapshot(fact)
    if before == after:
        return CareerFactOut.model_validate(fact)

    db.add(
        AuditEvent(
            actor="user",
            action=action,
            entity_type="career_fact",
            entity_id=str(fact.id),
            metadata_json=json.dumps(
                {
                    "before": before,
                    "after": after,
                    "reason": payload.reason or "Manual edit",
                }
            ),
        )
    )
    db.commit()
    db.refresh(fact)
    return CareerFactOut.model_validate(fact)


def rollback_fact(db: Session, fact_id: int, event_id: int) -> CareerFactOut:
    fact = db.get(CareerFact, fact_id)
    if fact is None:
        raise HTTPException(status_code=404, detail="Career fact not found.")

    event = db.get(AuditEvent, event_id)
    if event is None or event.entity_type != "career_fact" or event.entity_id != str(fact_id):
        raise HTTPException(status_code=404, detail="Audit event not found.")

    meta = json.loads(event.metadata_json)
    before_state = meta.get("before")
    if not isinstance(before_state, dict):
        raise HTTPException(
            status_code=400,
            detail="This audit event does not have a rollback snapshot.",
        )

    current = _snapshot(fact)
    fact.category = str(before_state["category"])
    fact.canonical_key = str(before_state["canonical_key"])
    fact.value = str(before_state["value"])
    fact.verified_status = str(before_state["verified_status"])
    conflict_group = before_state.get("conflict_group_id")
    fact.conflict_group_id = str(conflict_group) if conflict_group is not None else None

    after = _snapshot(fact)
    db.add(
        AuditEvent(
            actor="user",
            action="rollback",
            entity_type="career_fact",
            entity_id=str(fact.id),
            metadata_json=json.dumps(
                {
                    "rolled_back_event_id": event.id,
                    "before": current,
                    "after": after,
                }
            ),
        )
    )
    db.commit()
    db.refresh(fact)
    return CareerFactOut.model_validate(fact)


def resolve_conflict_group(
    db: Session,
    conflict_group_id: str,
    payload: ConflictResolveIn,
) -> list[CareerFactOut]:
    facts = list(
        db.scalars(
            select(CareerFact).where(CareerFact.conflict_group_id == conflict_group_id)
        ).all()
    )
    if not facts:
        raise HTTPException(status_code=404, detail="Conflict group not found.")

    verified_set = set(payload.verified_fact_ids)
    rejected_set = set(payload.rejected_fact_ids)

    if not verified_set and not rejected_set:
        raise HTTPException(
            status_code=400,
            detail="Explicitly select at least one fact to verify or reject.",
        )

    if verified_set & rejected_set:
        raise HTTPException(
            status_code=400,
            detail="A fact cannot be both verified and rejected.",
        )

    for fact in facts:
        if fact.id not in verified_set and fact.id not in rejected_set:
            continue
        before = _snapshot(fact)
        if fact.id in verified_set:
            fact.verified_status = VerifiedStatus.USER_VERIFIED.value
            fact.conflict_group_id = None
        elif fact.id in rejected_set:
            fact.verified_status = VerifiedStatus.REJECTED.value
            fact.conflict_group_id = None
        after = _snapshot(fact)
        db.add(
            AuditEvent(
                actor="user",
                action="conflict_resolved",
                entity_type="career_fact",
                entity_id=str(fact.id),
                metadata_json=json.dumps(
                    {
                        "conflict_group_id": conflict_group_id,
                        "before": before,
                        "after": after,
                        "reason": payload.reason,
                    }
                ),
            )
        )

    db.commit()
    for fact in facts:
        db.refresh(fact)
    return [CareerFactOut.model_validate(f) for f in facts]


def bulk_update_fact_status(
    db: Session,
    payload: BulkVerifyIn,
) -> BulkVerifyOut:
    stmt = select(CareerFact).where(
        CareerFact.verified_status == payload.from_status,
        CareerFact.conflict_group_id.is_(None),
    )
    if payload.category:
        stmt = stmt.where(CareerFact.category == payload.category)

    facts = list(db.scalars(stmt).all())
    for fact in facts:
        before = _snapshot(fact)
        fact.verified_status = payload.to_status
        after = _snapshot(fact)
        db.add(
            AuditEvent(
                actor="user",
                action="bulk_status_change",
                entity_type="career_fact",
                entity_id=str(fact.id),
                metadata_json=json.dumps(
                    {
                        "before": before,
                        "after": after,
                        "reason": payload.reason,
                    }
                ),
            )
        )

    db.commit()
    return BulkVerifyOut(updated_count=len(facts))
