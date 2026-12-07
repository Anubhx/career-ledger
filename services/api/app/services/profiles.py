import json
import re

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.career import AuditEvent, CareerFact, VerifiedStatus
from app.models.profile import ProfileVariant
from app.schemas.career import CareerFactOut
from app.schemas.profile import (
    EmphasisConfig,
    ExclusionsConfig,
    ProfileResolvedFactsOut,
    ProfileVariantCreateIn,
    ProfileVariantOut,
    ProfileVariantUpdateIn,
)

STARTER_VARIANTS: list[dict[str, object]] = [
    {
        "name": "Product & UX",
        "target_titles": [
            "Product Designer",
            "UI/UX Designer",
            "UX Engineer",
        ],
        "themes": [
            "Research",
            "product thinking",
            "UX flows",
            "design systems",
            "usability",
            "accessibility",
            "shipped interfaces",
        ],
    },
    {
        "name": "Software Engineering",
        "target_titles": [
            "Frontend Developer",
            "Python Developer",
            "Software Engineer",
        ],
        "themes": [
            "Implementation",
            "APIs",
            "testing",
            "databases",
            "deployment",
            "maintainability",
        ],
    },
    {
        "name": "AI & FDE",
        "target_titles": [
            "AI Engineer",
            "AI Product Engineer",
            "Forward Deployed Engineer",
        ],
        "themes": [
            "Customer problem solving",
            "LLM integration",
            "RAG",
            "agents",
            "evaluation",
            "integrations",
            "deployment",
        ],
    },
]


def _to_out(variant: ProfileVariant) -> ProfileVariantOut:
    target_titles = json.loads(variant.target_titles_json)
    emphasis = EmphasisConfig.model_validate(json.loads(variant.emphasis_json))
    exclusions = ExclusionsConfig.model_validate(json.loads(variant.exclusions_json))
    return ProfileVariantOut(
        id=variant.id,
        name=variant.name,
        target_titles=[str(t) for t in target_titles],
        emphasis=emphasis,
        exclusions=exclusions,
        version=variant.version,
        created_at=variant.created_at,
        updated_at=variant.updated_at,
    )


def _clean_strings(values: list[str]) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for item in values:
        stripped = item.strip()
        if stripped and stripped not in seen:
            seen.add(stripped)
            cleaned.append(stripped)
    return cleaned


def _dedupe_ints(values: list[int]) -> list[int]:
    seen: set[int] = set()
    result: list[int] = []
    for v in values:
        if v not in seen:
            seen.add(v)
            result.append(v)
    return result


def validate_variant_fact_references(
    db: Session,
    emphasis: EmphasisConfig,
    exclusions: ExclusionsConfig,
) -> tuple[EmphasisConfig, ExclusionsConfig]:
    """Enforce in code that variants only reference existing verified facts."""
    ordered_ids = _dedupe_ints(emphasis.ordered_fact_ids)
    excluded_ids = _dedupe_ints(exclusions.excluded_fact_ids)

    overlap = set(ordered_ids) & set(excluded_ids)
    if overlap:
        raise HTTPException(
            status_code=400,
            detail=f"Fact IDs cannot be both emphasized and excluded: {sorted(overlap)}",
        )

    referenced_ids = list(set(ordered_ids) | set(excluded_ids))
    if referenced_ids:
        found = db.scalars(select(CareerFact).where(CareerFact.id.in_(referenced_ids))).all()
        by_id = {f.id: f for f in found}

        missing = [fid for fid in referenced_ids if fid not in by_id]
        if missing:
            raise HTTPException(
                status_code=400,
                detail=f"Unknown career_fact IDs: {missing}. Variants cannot invent facts.",
            )

        for fid in ordered_ids:
            fact = by_id[fid]
            if fact.verified_status != VerifiedStatus.USER_VERIFIED.value:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Fact {fid} has status '{fact.verified_status}' and must be "
                        "'user_verified' before it can be emphasized in a variant."
                    ),
                )

    clean_emphasis = EmphasisConfig(
        themes=_clean_strings(emphasis.themes),
        ordered_fact_ids=ordered_ids,
    )
    clean_exclusions = ExclusionsConfig(
        excluded_fact_ids=excluded_ids,
        excluded_categories=_clean_strings(exclusions.excluded_categories),
    )
    return clean_emphasis, clean_exclusions


def seed_starter_variants(db: Session) -> list[ProfileVariantOut]:
    existing_count = db.scalars(select(ProfileVariant.id)).first()
    if existing_count is not None:
        return list_variants(db)

    created: list[ProfileVariant] = []
    for item in STARTER_VARIANTS:
        name = str(item["name"])
        titles = [str(t) for t in item["target_titles"]]  # type: ignore[attr-defined]
        themes = [str(t) for t in item["themes"]]  # type: ignore[attr-defined]
        variant = ProfileVariant(
            name=name,
            target_titles_json=json.dumps(titles),
            emphasis_json=json.dumps({"themes": themes, "ordered_fact_ids": []}),
            exclusions_json=json.dumps({"excluded_fact_ids": [], "excluded_categories": []}),
            version=1,
        )
        db.add(variant)
        db.flush()
        created.append(variant)
        db.add(
            AuditEvent(
                actor="system",
                action="seed",
                entity_type="profile_variant",
                entity_id=str(variant.id),
                metadata_json=json.dumps({"name": name, "version": 1}),
            )
        )

    db.commit()
    for v in created:
        db.refresh(v)
    return [_to_out(v) for v in created]


def list_variants(db: Session) -> list[ProfileVariantOut]:
    variants = db.scalars(select(ProfileVariant).order_by(ProfileVariant.id.asc())).all()
    if not variants:
        return seed_starter_variants(db)
    return [_to_out(v) for v in variants]


def create_variant(
    db: Session,
    payload: ProfileVariantCreateIn,
) -> ProfileVariantOut:
    name = payload.name.strip()
    existing = db.scalars(select(ProfileVariant).where(ProfileVariant.name == name)).first()
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail=f"A profile variant named '{name}' already exists.",
        )

    clean_emphasis, clean_exclusions = validate_variant_fact_references(
        db=db,
        emphasis=payload.emphasis,
        exclusions=payload.exclusions,
    )
    titles = _clean_strings(payload.target_titles)

    variant = ProfileVariant(
        name=name,
        target_titles_json=json.dumps(titles),
        emphasis_json=clean_emphasis.model_dump_json(),
        exclusions_json=clean_exclusions.model_dump_json(),
        version=1,
    )
    db.add(variant)
    db.flush()
    db.add(
        AuditEvent(
            actor="user",
            action="create",
            entity_type="profile_variant",
            entity_id=str(variant.id),
            metadata_json=json.dumps({"name": name, "version": 1}),
        )
    )
    db.commit()
    db.refresh(variant)
    return _to_out(variant)


def update_variant(
    db: Session,
    variant_id: int,
    payload: ProfileVariantUpdateIn,
) -> ProfileVariantOut:
    variant = db.get(ProfileVariant, variant_id)
    if variant is None:
        raise HTTPException(status_code=404, detail="Profile variant not found.")

    current = _to_out(variant)

    next_name = payload.name.strip() if payload.name is not None else current.name
    if next_name != current.name:
        dup = db.scalars(
            select(ProfileVariant).where(
                ProfileVariant.name == next_name,
                ProfileVariant.id != variant_id,
            )
        ).first()
        if dup is not None:
            raise HTTPException(
                status_code=409,
                detail=f"A profile variant named '{next_name}' already exists.",
            )

    next_titles = (
        _clean_strings(payload.target_titles)
        if payload.target_titles is not None
        else current.target_titles
    )
    next_emphasis_raw = payload.emphasis if payload.emphasis is not None else current.emphasis
    next_exclusions_raw = (
        payload.exclusions if payload.exclusions is not None else current.exclusions
    )

    clean_emphasis, clean_exclusions = validate_variant_fact_references(
        db=db,
        emphasis=next_emphasis_raw,
        exclusions=next_exclusions_raw,
    )

    variant.name = next_name
    variant.target_titles_json = json.dumps(next_titles)
    variant.emphasis_json = clean_emphasis.model_dump_json()
    variant.exclusions_json = clean_exclusions.model_dump_json()
    variant.version += 1

    db.add(
        AuditEvent(
            actor="user",
            action="update",
            entity_type="profile_variant",
            entity_id=str(variant.id),
            metadata_json=json.dumps(
                {
                    "name": next_name,
                    "version": variant.version,
                }
            ),
        )
    )
    db.commit()
    db.refresh(variant)
    return _to_out(variant)


def delete_variant(db: Session, variant_id: int) -> None:
    variant = db.get(ProfileVariant, variant_id)
    if variant is None:
        raise HTTPException(status_code=404, detail="Profile variant not found.")

    db.add(
        AuditEvent(
            actor="user",
            action="delete",
            entity_type="profile_variant",
            entity_id=str(variant.id),
            metadata_json=json.dumps({"name": variant.name, "version": variant.version}),
        )
    )
    db.delete(variant)
    db.commit()


def get_resolved_facts(db: Session, variant_id: int) -> ProfileResolvedFactsOut:
    """Return only existing user_verified facts ordered and filtered by the variant."""
    variant = db.get(ProfileVariant, variant_id)
    if variant is None:
        raise HTTPException(status_code=404, detail="Profile variant not found.")

    out = _to_out(variant)
    verified_facts = list(
        db.scalars(
            select(CareerFact)
            .where(CareerFact.verified_status == VerifiedStatus.USER_VERIFIED.value)
            .order_by(CareerFact.id.asc())
        ).all()
    )

    excluded_ids = set(out.exclusions.excluded_fact_ids)
    excluded_cats = set(out.exclusions.excluded_categories)

    excluded_prefixes: set[str] = set()
    for f in verified_facts:
        if f.id in excluded_ids:
            m = re.match(
                r"^((?:project|experience|education)\[\d+\]\.)(?:name|company|institution)$",
                f.canonical_key,
            )
            if m:
                excluded_prefixes.add(m.group(1))

    eligible = [
        f
        for f in verified_facts
        if f.id not in excluded_ids
        and f.category not in excluded_cats
        and not any(f.canonical_key.startswith(pfx) for pfx in excluded_prefixes)
    ]
    by_id = {f.id: f for f in eligible}

    ordered: list[CareerFact] = []
    seen: set[int] = set()
    for fid in out.emphasis.ordered_fact_ids:
        if fid in by_id and fid not in seen:
            ordered.append(by_id[fid])
            seen.add(fid)
    for f in eligible:
        if f.id not in seen:
            ordered.append(f)

    return ProfileResolvedFactsOut(
        variant=out,
        facts=[CareerFactOut.model_validate(f) for f in ordered],
    )
