import hashlib
import json
import re
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT
from app.models.career import AuditEvent, CareerFact, VerifiedStatus
from app.schemas.career import (
    CareerFactOut,
    CommitMappingDecision,
    ImportCommitOut,
    ImportPreviewOut,
    MappingPreviewItem,
    MappingStatusLiteral,
)

IMPORTS_DIR = REPO_ROOT / "data" / "imports"

_IDENTITY_FIELDS = {
    "name": "identity.name",
    "full_name": "identity.name",
    "fullname": "identity.name",
    "email": "identity.email",
    "phone": "identity.phone",
    "location": "identity.location",
    "city": "identity.city",
    "country": "identity.country",
    "countrycode": "identity.country",
    "region": "identity.region",
    "website": "identity.website",
    "portfolio": "identity.website",
    "url": "identity.website",
    "linkedin": "identity.linkedin",
    "github": "identity.github",
    "behance": "identity.behance",
}

_SUMMARY_FIELDS = {
    "summary": "summary.text",
    "headline": "summary.headline",
    "label": "summary.headline",
    "bio": "summary.text",
    "objective": "summary.objective",
}

_SECTION_ALIASES: dict[str, str] = {
    "basics": "identity",
    "profile": "identity",
    "personal": "identity",
    "personal_info": "identity",
    "work": "experience",
    "experience": "experience",
    "experiences": "experience",
    "employment": "experience",
    "jobs": "experience",
    "education": "education",
    "academics": "education",
    "skills": "skill",
    "technologies": "skill",
    "tools": "skill",
    "projects": "project",
    "certifications": "certification",
    "certificates": "certification",
    "awards": "award",
    "publications": "publication",
}

_EXPERIENCE_FIELDS = {
    "company": "company",
    "name": "company",
    "organization": "company",
    "employer": "company",
    "position": "role",
    "role": "role",
    "title": "role",
    "start_date": "start_date",
    "startdate": "start_date",
    "from": "start_date",
    "end_date": "end_date",
    "enddate": "end_date",
    "to": "end_date",
    "location": "location",
    "summary": "summary",
    "description": "summary",
    "highlights": "highlight",
    "bullets": "highlight",
    "achievements": "highlight",
}

_EDUCATION_FIELDS = {
    "institution": "institution",
    "school": "institution",
    "university": "institution",
    "studytype": "degree",
    "degree": "degree",
    "area": "field",
    "major": "field",
    "field": "field",
    "start_date": "start_date",
    "startdate": "start_date",
    "end_date": "end_date",
    "enddate": "end_date",
    "score": "gpa",
    "gpa": "gpa",
}

_PROJECT_FIELDS = {
    "name": "name",
    "title": "name",
    "category": "category",
    "description": "description",
    "summary": "description",
    "url": "url",
    "highlights": "highlight",
    "keywords": "keyword",
    "technologies": "keyword",
}

_CERT_FIELDS = {
    "name": "name",
    "title": "name",
    "issuer": "issuer",
    "date": "date",
    "url": "url",
}


def _safe_filename(filename: str) -> str:
    base = Path(filename).name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned or "profile.json"


def stage_immutable_import(raw_bytes: bytes, original_filename: str) -> tuple[str, str]:
    """Save a read-only copy under data/imports without mutating any original file."""
    IMPORTS_DIR.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256(raw_bytes).hexdigest()
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    safe_name = _safe_filename(original_filename)
    dest = IMPORTS_DIR / f"{stamp}_{digest[:8]}_{safe_name}"
    dest.write_bytes(raw_bytes)
    dest.chmod(0o444)
    rel_path = str(dest.relative_to(REPO_ROOT))
    return rel_path, digest


def _flatten_json(node: Any, prefix: str = "$") -> list[tuple[str, str]]:
    items: list[tuple[str, str]] = []
    if isinstance(node, dict):
        for key, val in node.items():
            child_prefix = f"{prefix}.{key}"
            items.extend(_flatten_json(val, child_prefix))
    elif isinstance(node, list):
        for idx, val in enumerate(node):
            child_prefix = f"{prefix}[{idx}]"
            items.extend(_flatten_json(val, child_prefix))
    elif node is not None:
        text_val = str(node).strip()
        if text_val:
            items.append((prefix, text_val))
    return items


def _map_path(json_path: str) -> tuple[str | None, str | None]:
    # Strip leading "$."
    rel = json_path[2:] if json_path.startswith("$.") else json_path
    parts = re.split(r"\.", rel)
    if not parts or not parts[0]:
        return None, None

    # Parse root segment e.g. "work[0]" -> ("work", "0")
    root_match = re.match(r"^([A-Za-z0-9_-]+)(?:\[(\d+)\])?$", parts[0])
    if not root_match:
        return None, None

    raw_root = root_match.group(1).lower()
    root_idx = root_match.group(2)

    # Top-level scalar identity / summary fields
    if len(parts) == 1 and root_idx is None:
        if raw_root in _IDENTITY_FIELDS:
            return "identity", _IDENTITY_FIELDS[raw_root]
        if raw_root in _SUMMARY_FIELDS:
            return "summary", _SUMMARY_FIELDS[raw_root]

    section = _SECTION_ALIASES.get(raw_root)
    if section is None:
        return None, None

    if section == "identity":
        leaf = parts[-1].lower()
        leaf_base = re.sub(r"\[\d+\]$", "", leaf)
        if leaf_base in _IDENTITY_FIELDS:
            return "identity", _IDENTITY_FIELDS[leaf_base]
        if leaf_base in _SUMMARY_FIELDS:
            return "summary", _SUMMARY_FIELDS[leaf_base]
        return None, None

    if section == "experience" and root_idx is not None and len(parts) >= 2:
        field_match = re.match(r"^([A-Za-z0-9_-]+)(?:\[(\d+)\])?$", parts[1])
        if not field_match:
            return None, None
        field_name = field_match.group(1).lower()
        field_idx = field_match.group(2)
        mapped_field = _EXPERIENCE_FIELDS.get(field_name)
        if mapped_field:
            suffix = f"[{field_idx}]" if field_idx is not None else ""
            return "experience", f"experience[{root_idx}].{mapped_field}{suffix}"
        return None, None

    if section == "education" and root_idx is not None and len(parts) >= 2:
        field_name = re.sub(r"\[\d+\]$", "", parts[1]).lower()
        mapped_field = _EDUCATION_FIELDS.get(field_name)
        if mapped_field:
            return "education", f"education[{root_idx}].{mapped_field}"
        return None, None

    if section == "skill":
        if root_idx is not None and len(parts) == 1:
            return "skill", f"skill[{root_idx}].name"
        if root_idx is None and len(parts) == 2:
            group_match = re.match(r"^([A-Za-z0-9_-]+)\[(\d+)\]$", parts[1])
            if group_match:
                gname = group_match.group(1).lower()
                gidx = group_match.group(2)
                return "skill", f"skill.{gname}[{gidx}].name"
        if root_idx is not None and len(parts) >= 2:
            field_match = re.match(r"^([A-Za-z0-9_-]+)(?:\[(\d+)\])?$", parts[1])
            if field_match:
                fname = field_match.group(1).lower()
                fidx = field_match.group(2)
                if fname in {"name", "skill", "level", "keywords"}:
                    suffix = f"[{fidx}]" if fidx is not None else ""
                    return "skill", f"skill[{root_idx}].{fname}{suffix}"
        return None, None

    if section == "project" and root_idx is not None and len(parts) >= 2:
        field_match = re.match(r"^([A-Za-z0-9_-]+)(?:\[(\d+)\])?$", parts[1])
        if field_match:
            fname = field_match.group(1).lower()
            fidx = field_match.group(2)
            mapped_field = _PROJECT_FIELDS.get(fname)
            if mapped_field:
                suffix = f"[{fidx}]" if fidx is not None else ""
                return "project", f"project[{root_idx}].{mapped_field}{suffix}"
        return None, None

    if section == "certification" and root_idx is not None and len(parts) >= 2:
        field_name = re.sub(r"\[\d+\]$", "", parts[1]).lower()
        mapped_field = _CERT_FIELDS.get(field_name)
        if mapped_field:
            return "certification", f"certification[{root_idx}].{mapped_field}"
        return None, None

    if section == "publication" and root_idx is not None and len(parts) >= 2:
        field_name = re.sub(r"\[\d+\]$", "", parts[1]).lower()
        if field_name in {"title", "name", "publisher", "platform", "url", "date", "summary"}:
            return "publication", f"publication[{root_idx}].{field_name}"
        return None, None

    return None, None


def preview_json_import(
    db: Session,
    raw_bytes: bytes,
    filename: str,
) -> ImportPreviewOut:
    data = json.loads(raw_bytes.decode("utf-8"))
    staged_file, digest = stage_immutable_import(raw_bytes, filename)
    flattened = _flatten_json(data)

    existing_facts = db.scalars(
        select(CareerFact).where(CareerFact.verified_status != VerifiedStatus.REJECTED.value)
    ).all()
    existing_by_key: dict[str, list[CareerFact]] = {}
    for fact in existing_facts:
        existing_by_key.setdefault(fact.canonical_key, []).append(fact)

    preview_items: list[MappingPreviewItem] = []
    mapped_count = 0
    unresolved_count = 0
    conflict_count = 0
    duplicate_count = 0

    for json_path, val in flattened:
        source_path = f"{staged_file}#{json_path}"
        category, canonical_key = _map_path(json_path)

        status: MappingStatusLiteral
        existing_fact_id: int | None = None
        existing_value: str | None = None
        conflict_reason: str | None = None

        if category is None or canonical_key is None:
            status = "unresolved"
            unresolved_count += 1
        else:
            matches = existing_by_key.get(canonical_key, [])
            exact = next((m for m in matches if m.value == val), None)
            diff = next((m for m in matches if m.value != val), None)

            if diff is not None:
                status = "conflict"
                existing_fact_id = diff.id
                existing_value = diff.value
                conflict_reason = f"Existing value '{diff.value}' differs from incoming '{val}'"
                conflict_count += 1
            elif exact is not None:
                status = "duplicate"
                existing_fact_id = exact.id
                existing_value = exact.value
                duplicate_count += 1
            else:
                status = "mapped"
                mapped_count += 1

        preview_items.append(
            MappingPreviewItem(
                source_path=source_path,
                value=val,
                category=category,
                canonical_key=canonical_key,
                mapping_status=status,
                existing_fact_id=existing_fact_id,
                existing_value=existing_value,
                conflict_reason=conflict_reason,
            )
        )

    return ImportPreviewOut(
        staged_file=staged_file,
        sha256=digest,
        total_fields=len(preview_items),
        mapped_count=mapped_count,
        unresolved_count=unresolved_count,
        conflict_count=conflict_count,
        duplicate_count=duplicate_count,
        items=preview_items,
    )


def commit_import(
    db: Session,
    staged_file: str,
    decisions: list[CommitMappingDecision],
) -> ImportCommitOut:
    created_facts: list[CareerFact] = []
    conflict_count = 0
    skipped_count = 0

    for decision in decisions:
        if decision.action == "skip":
            skipped_count += 1
            continue

        if not decision.category or not decision.canonical_key:
            skipped_count += 1
            continue

        category = decision.category.strip()
        canonical_key = decision.canonical_key.strip()
        value = decision.value.strip()

        existing_matches = db.scalars(
            select(CareerFact).where(
                CareerFact.canonical_key == canonical_key,
                CareerFact.verified_status != VerifiedStatus.REJECTED.value,
            )
        ).all()

        conflicting = [m for m in existing_matches if m.value != value]

        if conflicting:
            group_id = conflicting[0].conflict_group_id or uuid.uuid4().hex[:12]
            for existing in conflicting:
                existing.conflict_group_id = group_id
                if existing.verified_status == VerifiedStatus.IMPORTED.value:
                    existing.verified_status = VerifiedStatus.NEEDS_REVIEW.value

            new_fact = CareerFact(
                category=category,
                canonical_key=canonical_key,
                value=value,
                source_path=decision.source_path,
                verified_status=VerifiedStatus.NEEDS_REVIEW.value,
                conflict_group_id=group_id,
            )
            db.add(new_fact)
            db.flush()
            created_facts.append(new_fact)
            conflict_count += 1

            db.add(
                AuditEvent(
                    actor="importer",
                    action="conflict_detected",
                    entity_type="career_fact",
                    entity_id=str(new_fact.id),
                    metadata_json=json.dumps(
                        {
                            "conflict_group_id": group_id,
                            "staged_file": staged_file,
                            "canonical_key": canonical_key,
                            "incoming_value": value,
                            "existing_fact_ids": [c.id for c in conflicting],
                        }
                    ),
                )
            )
        else:
            new_fact = CareerFact(
                category=category,
                canonical_key=canonical_key,
                value=value,
                source_path=decision.source_path,
                verified_status=VerifiedStatus.IMPORTED.value,
                conflict_group_id=None,
            )
            db.add(new_fact)
            db.flush()
            created_facts.append(new_fact)

            db.add(
                AuditEvent(
                    actor="importer",
                    action="import",
                    entity_type="career_fact",
                    entity_id=str(new_fact.id),
                    metadata_json=json.dumps(
                        {
                            "staged_file": staged_file,
                            "source_path": decision.source_path,
                            "after": {
                                "category": category,
                                "canonical_key": canonical_key,
                                "value": value,
                                "verified_status": VerifiedStatus.IMPORTED.value,
                            },
                        }
                    ),
                )
            )

    db.commit()
    for fact in created_facts:
        db.refresh(fact)

    return ImportCommitOut(
        created_count=len(created_facts),
        conflict_count=conflict_count,
        skipped_count=skipped_count,
        created_facts=[CareerFactOut.model_validate(fact) for fact in created_facts],
    )
