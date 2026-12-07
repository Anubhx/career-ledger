import json
import re
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adapters.jobs.greenhouse import GreenhouseFeedAdapter
from app.adapters.registry import select_adapter_for_url
from app.models.career import AuditEvent
from app.models.job import Job, JobStatus
from app.schemas.job import (
    JobDetailOut,
    JobImportResultOut,
    JobOut,
    JobRefreshIn,
    JobStatusUpdateIn,
    ManualJobImportIn,
)

_TRACKING_PARAMS = {
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "gh_src",
    "ref",
    "source",
}

_ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    JobStatus.DISCOVERED.value: {JobStatus.PARSED.value},
    JobStatus.PARSED.value: {JobStatus.SCORED.value},
    JobStatus.SCORED.value: {JobStatus.SAVED.value, JobStatus.DISMISSED.value},
    JobStatus.SAVED.value: {JobStatus.PREPARING.value, JobStatus.DISMISSED.value},
    JobStatus.PREPARING.value: {JobStatus.READY_FOR_REVIEW.value},
    JobStatus.READY_FOR_REVIEW.value: {JobStatus.USER_SUBMITTED.value},
    JobStatus.USER_SUBMITTED.value: {JobStatus.APPLIED.value},
    JobStatus.APPLIED.value: {
        JobStatus.INTERVIEW.value,
        JobStatus.REJECTED.value,
        JobStatus.WITHDRAWN.value,
        JobStatus.OFFER.value,
    },
    JobStatus.INTERVIEW.value: {
        JobStatus.REJECTED.value,
        JobStatus.WITHDRAWN.value,
        JobStatus.OFFER.value,
    },
}

_ANY_STATE_TARGETS = {JobStatus.EXPIRED.value, JobStatus.DUPLICATE.value}


def canonicalize_url(raw_url: str) -> str:
    parsed = urlparse(raw_url.strip())
    filtered_qs = [
        (k, v)
        for k, v in parse_qsl(parsed.query, keep_blank_values=False)
        if k.lower() not in _TRACKING_PARAMS
    ]
    clean_path = parsed.path.rstrip("/") or "/"
    return urlunparse(
        (
            parsed.scheme.lower(),
            parsed.netloc.lower(),
            clean_path,
            "",
            urlencode(sorted(filtered_qs)),
            "",
        )
    )


def _norm(val: str) -> str:
    return re.sub(r"\s+", " ", val.strip().lower())


def build_dedupe_key(
    company: str,
    title: str,
    location: str,
    posted_at: datetime | None,
) -> str:
    date_part = posted_at.date().isoformat() if posted_at is not None else "unknown"
    return f"{_norm(company)}|{_norm(title)}|{_norm(location)}|{date_part}"


def _find_canonical_match(
    db: Session,
    canonical_url: str,
    source: str,
    source_job_id: str | None,
    dedupe_key: str,
) -> tuple[Job | None, str | None]:
    # 1. Canonical URL
    by_url = db.scalars(
        select(Job)
        .where(
            Job.canonical_url == canonical_url,
            Job.status != JobStatus.DUPLICATE.value,
        )
        .order_by(Job.id.asc())
    ).first()
    if by_url is not None:
        return by_url, "canonical_url"

    # 2. Source + source_job_id
    if source_job_id:
        by_src = db.scalars(
            select(Job)
            .where(
                Job.source == source,
                Job.source_job_id == source_job_id,
                Job.status != JobStatus.DUPLICATE.value,
            )
            .order_by(Job.id.asc())
        ).first()
        if by_src is not None:
            return by_src, "source_job_id"

    # 3. Normalized company + title + location + posted_date
    by_key = db.scalars(
        select(Job)
        .where(
            Job.dedupe_key == dedupe_key,
            Job.status != JobStatus.DUPLICATE.value,
        )
        .order_by(Job.id.asc())
    ).first()
    if by_key is not None:
        return by_key, "normalized_key"

    return None, None


def import_job_record(
    db: Session,
    url: str,
    source: str,
    source_job_id: str | None,
    company: str,
    title: str,
    location: str,
    description: str,
    posted_at: datetime | None,
    expires_at: datetime | None = None,
) -> JobImportResultOut:
    adapter = select_adapter_for_url(url)
    if not adapter.can_handle(url):
        raise HTTPException(status_code=400, detail="Invalid job URL.")

    c_url = canonicalize_url(url)
    d_key = build_dedupe_key(company, title, location, posted_at)
    match, matched_by = _find_canonical_match(
        db=db,
        canonical_url=c_url,
        source=source,
        source_job_id=source_job_id,
        dedupe_key=d_key,
    )

    if match is not None:
        # Keep duplicate source record linked to the canonical job
        dup = Job(
            canonical_url=c_url,
            source=source,
            source_job_id=source_job_id,
            company=company.strip(),
            title=title.strip(),
            location=location.strip(),
            description=description,
            posted_at=posted_at,
            status=JobStatus.DUPLICATE.value,
            canonical_job_id=match.id,
            dedupe_key=d_key,
            status_reason=f"Matched canonical job #{match.id} by {matched_by}",
            last_refreshed_at=datetime.now(UTC),
            expires_at=expires_at,
        )
        db.add(dup)
        db.flush()
        db.add(
            AuditEvent(
                actor="importer",
                action="job_deduplicated",
                entity_type="job",
                entity_id=str(dup.id),
                metadata_json=json.dumps(
                    {
                        "canonical_job_id": match.id,
                        "matched_by": matched_by,
                        "source": source,
                    }
                ),
            )
        )
        db.commit()
        db.refresh(dup)
        return JobImportResultOut(
            job=JobOut.model_validate(dup),
            deduplicated=True,
            matched_by=matched_by,
        )

    initial_status = JobStatus.PARSED.value if description.strip() else JobStatus.DISCOVERED.value
    job = Job(
        canonical_url=c_url,
        source=source,
        source_job_id=source_job_id,
        company=company.strip(),
        title=title.strip(),
        location=location.strip(),
        description=description,
        posted_at=posted_at,
        status=initial_status,
        canonical_job_id=None,
        dedupe_key=d_key,
        last_refreshed_at=datetime.now(UTC),
        expires_at=expires_at,
    )
    db.add(job)
    db.flush()
    db.add(
        AuditEvent(
            actor="importer",
            action="job_imported",
            entity_type="job",
            entity_id=str(job.id),
            metadata_json=json.dumps(
                {
                    "source": source,
                    "canonical_url": c_url,
                    "status": initial_status,
                }
            ),
        )
    )
    db.commit()
    db.refresh(job)
    return JobImportResultOut(
        job=JobOut.model_validate(job),
        deduplicated=False,
        matched_by=None,
    )


def import_manual_job(db: Session, payload: ManualJobImportIn) -> JobImportResultOut:
    return import_job_record(
        db=db,
        url=payload.url,
        source="manual_url",
        source_job_id=payload.source_job_id,
        company=payload.company,
        title=payload.title,
        location=payload.location,
        description=payload.description,
        posted_at=payload.posted_at,
        expires_at=payload.expires_at,
    )


def import_greenhouse_feed(
    db: Session,
    items: list[dict[str, object]],
    company_fallback: str,
) -> list[JobImportResultOut]:
    results: list[JobImportResultOut] = []
    for raw in items:
        norm = GreenhouseFeedAdapter.normalize_feed_item(raw, company_fallback=company_fallback)
        if not norm["url"]:
            continue
        results.append(
            import_job_record(
                db=db,
                url=str(norm["url"]),
                source="greenhouse_feed",
                source_job_id=norm["source_job_id"],
                company=str(norm["company"]),
                title=str(norm["title"]),
                location=str(norm["location"]),
                description=str(norm["description"]),
                posted_at=norm["posted_at"],
            )
        )
    return results


def list_jobs(
    db: Session,
    status: str | None = None,
    source: str | None = None,
    q: str | None = None,
    include_duplicates: bool = True,
) -> list[JobOut]:
    rows = db.scalars(select(Job).order_by(Job.updated_at.desc(), Job.id.desc())).all()
    filtered = rows
    if not include_duplicates:
        filtered = [j for j in filtered if j.status != JobStatus.DUPLICATE.value]
    if status:
        filtered = [j for j in filtered if j.status == status]
    if source:
        filtered = [j for j in filtered if j.source == source]
    if q:
        needle = q.lower().strip()
        filtered = [
            j
            for j in filtered
            if needle in j.title.lower()
            or needle in j.company.lower()
            or needle in j.location.lower()
            or needle in j.canonical_url.lower()
        ]
    return [JobOut.model_validate(j) for j in filtered]


def get_job_detail(db: Session, job_id: int) -> JobDetailOut:
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")

    duplicates = list(
        db.scalars(select(Job).where(Job.canonical_job_id == job.id).order_by(Job.id.asc())).all()
    )
    canonical = db.get(Job, job.canonical_job_id) if job.canonical_job_id is not None else None
    return JobDetailOut(
        job=JobOut.model_validate(job),
        duplicates=[JobOut.model_validate(d) for d in duplicates],
        canonical_job=JobOut.model_validate(canonical) if canonical else None,
    )


def transition_job_status(
    db: Session,
    job_id: int,
    payload: JobStatusUpdateIn,
) -> JobOut:
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")

    current = job.status
    target = payload.status
    if current == target:
        return JobOut.model_validate(job)

    if target in _ANY_STATE_TARGETS:
        if not payload.reason or not payload.reason.strip():
            raise HTTPException(
                status_code=400,
                detail=f"Transitioning to {target} requires an audit reason.",
            )
    else:
        allowed = _ALLOWED_TRANSITIONS.get(current, set())
        if target not in allowed:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid job status transition: {current} -> {target}",
            )

    # Expiry/staleness check before prep begins (SAVED -> PREPARING)
    if (
        current == JobStatus.SAVED.value
        and target == JobStatus.PREPARING.value
        and job.expires_at is not None
    ):
        exp = (
            job.expires_at.replace(tzinfo=UTC) if job.expires_at.tzinfo is None else job.expires_at
        )
        if exp < datetime.now(UTC):
            raise HTTPException(
                status_code=400,
                detail="Job has expired; run staleness refresh before preparing.",
            )

    job.status = target
    if payload.reason:
        job.status_reason = payload.reason.strip()

    db.add(
        AuditEvent(
            actor="user",
            action="job_status_change",
            entity_type="job",
            entity_id=str(job.id),
            metadata_json=json.dumps(
                {
                    "from": current,
                    "to": target,
                    "reason": payload.reason or "",
                }
            ),
        )
    )
    db.commit()
    db.refresh(job)
    return JobOut.model_validate(job)


def refresh_job_staleness(
    db: Session,
    job_id: int,
    payload: JobRefreshIn,
) -> JobOut:
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")

    now = datetime.now(UTC)
    job.last_refreshed_at = now

    expired_by_date = False
    if job.expires_at is not None:
        exp = (
            job.expires_at.replace(tzinfo=UTC) if job.expires_at.tzinfo is None else job.expires_at
        )
        expired_by_date = exp < now
    elif job.posted_at is not None:
        posted = (
            job.posted_at.replace(tzinfo=UTC) if job.posted_at.tzinfo is None else job.posted_at
        )
        expired_by_date = (now - posted) > timedelta(days=30)

    if payload.mark_expired or expired_by_date:
        prev = job.status
        job.status = JobStatus.EXPIRED.value
        job.status_reason = payload.reason or "Expired during staleness refresh"
        db.add(
            AuditEvent(
                actor="system",
                action="job_expired",
                entity_type="job",
                entity_id=str(job.id),
                metadata_json=json.dumps(
                    {"from": prev, "to": JobStatus.EXPIRED.value, "reason": job.status_reason}
                ),
            )
        )

    db.commit()
    db.refresh(job)
    return JobOut.model_validate(job)
