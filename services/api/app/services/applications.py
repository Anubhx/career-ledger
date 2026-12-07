import json
import re
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.application import Application, ApplicationAnswer
from app.models.career import AuditEvent, CareerFact, VerifiedStatus
from app.models.job import Job, JobStatus
from app.models.resume import Resume
from app.schemas.application import (
    AnswerFieldClass,
    ApplicationAnswerOut,
    ApplicationAnswerUpdateIn,
    ApplicationCreateIn,
    ApplicationOut,
    ApplicationSubmitIn,
    EvidenceRef,
)

_SENSITIVE_CLASSES: set[AnswerFieldClass] = {
    "salary_notice",
    "legal_declaration",
    "demographic",
}


def classify_question(question: str) -> AnswerFieldClass:
    low = question.lower()
    if any(
        kw in low
        for kw in (
            "salary",
            "compensation",
            "pay",
            "expected rate",
            "notice period",
            "start date",
            "availability",
        )
    ):
        return "salary_notice"
    if any(
        kw in low
        for kw in (
            "work authorization",
            "authorized to work",
            "visa",
            "sponsorship",
            "citizenship",
            "legal",
            "felony",
            "background check",
            "agree to terms",
            "certify",
        )
    ):
        return "legal_declaration"
    if any(
        kw in low
        for kw in (
            "gender",
            "race",
            "ethnicity",
            "veteran",
            "disability",
            "pronouns",
            "demographic",
            "eeo",
        )
    ):
        return "demographic"
    return "screening_question"


def _draft_screening_answer(
    db: Session,
    question: str,
) -> tuple[str, list[EvidenceRef]]:
    """Draft a concise evidence-grounded answer from user_verified career_facts only."""
    q_tokens = {t for t in re.findall(r"[a-z0-9+#.]{3,}", question.lower())}
    verified = list(
        db.scalars(
            select(CareerFact)
            .where(CareerFact.verified_status == VerifiedStatus.USER_VERIFIED.value)
            .order_by(CareerFact.id.asc())
        ).all()
    )
    if not verified:
        return "", []

    scored: list[tuple[int, CareerFact]] = []
    for fact in verified:
        f_tokens = set(re.findall(r"[a-z0-9+#.]{3,}", fact.value.lower()))
        overlap = len(q_tokens & f_tokens)
        if overlap > 0:
            scored.append((overlap, fact))

    scored.sort(key=lambda pair: (-pair[0], pair[1].id))
    top_facts = [f for _, f in scored[:3]]
    if not top_facts:
        # Fall back to top verified experience/summary facts if no direct token overlap
        top_facts = [f for f in verified if f.category in {"summary", "experience"}][:2]

    if not top_facts:
        return "", []

    draft_text = " ".join(f.value for f in top_facts)
    refs = [
        EvidenceRef(
            fact_id=f.id,
            canonical_key=f.canonical_key,
            value=f.value,
            source_path=f.source_path,
        )
        for f in top_facts
    ]
    return draft_text, refs


def _answer_to_out(row: ApplicationAnswer) -> ApplicationAnswerOut:
    raw_refs = json.loads(row.evidence_refs_json)
    refs = [EvidenceRef.model_validate(r) for r in raw_refs]
    fclass: AnswerFieldClass = (
        row.field_class  # type: ignore[assignment]
        if row.field_class
        in {
            "screening_question",
            "salary_notice",
            "legal_declaration",
            "demographic",
        }
        else "screening_question"
    )
    return ApplicationAnswerOut(
        id=row.id,
        application_id=row.application_id,
        question=row.question,
        field_class=fclass,
        answer=row.answer,
        evidence_refs=refs,
        user_approved=row.user_approved,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _app_to_out(db: Session, app_row: Application) -> ApplicationOut:
    answers = list(
        db.scalars(
            select(ApplicationAnswer)
            .where(ApplicationAnswer.application_id == app_row.id)
            .order_by(ApplicationAnswer.id.asc())
        ).all()
    )
    answer_outs = [_answer_to_out(a) for a in answers]
    all_approved = bool(answer_outs) and all(
        a.user_approved and bool(a.answer.strip()) for a in answer_outs
    )
    return ApplicationOut(
        id=app_row.id,
        job_id=app_row.job_id,
        resume_id=app_row.resume_id,
        status=app_row.status,
        submitted_at=app_row.submitted_at,
        confirmation_ref=app_row.confirmation_ref,
        answers=answer_outs,
        all_answers_approved=all_approved,
        created_at=app_row.created_at,
        updated_at=app_row.updated_at,
    )


def create_application_packet(
    db: Session,
    payload: ApplicationCreateIn,
) -> ApplicationOut:
    job = db.get(Job, payload.job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")

    if payload.resume_id is not None:
        resume = db.get(Resume, payload.resume_id)
        if resume is None:
            raise HTTPException(status_code=404, detail="Resume not found.")

    app_row = Application(
        job_id=job.id,
        resume_id=payload.resume_id,
        status="PREPARING",
    )
    db.add(app_row)
    db.flush()

    for q_in in payload.questions:
        fclass = q_in.field_class or classify_question(q_in.question)
        if fclass in _SENSITIVE_CLASSES:
            # Never infer, guess, or pre-fill salary, notice period, legal, or demographic answers
            draft_text = ""
            refs: list[EvidenceRef] = []
        else:
            draft_text, refs = _draft_screening_answer(db, q_in.question)

        db.add(
            ApplicationAnswer(
                application_id=app_row.id,
                question=q_in.question.strip(),
                field_class=fclass,
                answer=draft_text,
                evidence_refs_json=json.dumps([r.model_dump() for r in refs]),
                user_approved=False,
            )
        )

    if job.status in {JobStatus.SAVED.value, JobStatus.SCORED.value}:
        job.status = JobStatus.PREPARING.value

    db.add(
        AuditEvent(
            actor="user",
            action="application_drafted",
            entity_type="application",
            entity_id=str(app_row.id),
            metadata_json=json.dumps({"job_id": job.id, "resume_id": payload.resume_id}),
        )
    )
    db.commit()
    db.refresh(app_row)
    return _app_to_out(db, app_row)


def list_applications(db: Session) -> list[ApplicationOut]:
    rows = db.scalars(select(Application).order_by(Application.id.desc())).all()
    return [_app_to_out(db, r) for r in rows]


def get_application(db: Session, app_id: int) -> ApplicationOut:
    app_row = db.get(Application, app_id)
    if app_row is None:
        raise HTTPException(status_code=404, detail="Application not found.")
    return _app_to_out(db, app_row)


def update_application_answer(
    db: Session,
    app_id: int,
    answer_id: int,
    payload: ApplicationAnswerUpdateIn,
) -> ApplicationOut:
    app_row = db.get(Application, app_id)
    if app_row is None:
        raise HTTPException(status_code=404, detail="Application not found.")

    ans = db.get(ApplicationAnswer, answer_id)
    if ans is None or ans.application_id != app_id:
        raise HTTPException(status_code=404, detail="Application answer not found.")

    if payload.answer is not None:
        ans.answer = payload.answer.strip()
        # Editing an answer resets approval unless explicitly approved in same request
        if payload.user_approved is None:
            ans.user_approved = False

    if payload.user_approved is not None:
        if payload.user_approved and not ans.answer.strip():
            raise HTTPException(
                status_code=400,
                detail="Cannot approve an empty answer. Enter a response first.",
            )
        ans.user_approved = payload.user_approved

    db.commit()
    return _app_to_out(db, app_row)


def approve_application(db: Session, app_id: int) -> ApplicationOut:
    app_row = db.get(Application, app_id)
    if app_row is None:
        raise HTTPException(status_code=404, detail="Application not found.")

    answers = list(
        db.scalars(
            select(ApplicationAnswer)
            .where(ApplicationAnswer.application_id == app_id)
            .order_by(ApplicationAnswer.id.asc())
        ).all()
    )
    unapproved = [a.question for a in answers if not a.user_approved or not a.answer.strip()]
    if unapproved:
        raise HTTPException(
            status_code=400,
            detail=(
                "Every answer must be filled and explicitly approved before the "
                f"application can be marked ready. Pending: {unapproved}"
            ),
        )

    app_row.status = "READY_FOR_REVIEW"
    job = db.get(Job, app_row.job_id)
    if job is not None and job.status == JobStatus.PREPARING.value:
        job.status = JobStatus.READY_FOR_REVIEW.value

    db.add(
        AuditEvent(
            actor="user",
            action="application_approved",
            entity_type="application",
            entity_id=str(app_row.id),
            metadata_json=json.dumps({"job_id": app_row.job_id}),
        )
    )
    db.commit()
    db.refresh(app_row)
    return _app_to_out(db, app_row)


def mark_application_submitted(
    db: Session,
    app_id: int,
    payload: ApplicationSubmitIn,
) -> ApplicationOut:
    app_row = db.get(Application, app_id)
    if app_row is None:
        raise HTTPException(status_code=404, detail="Application not found.")
    if app_row.status != "READY_FOR_REVIEW":
        raise HTTPException(
            status_code=400,
            detail="Application must pass the approval gate before recording submission.",
        )

    app_row.status = "USER_SUBMITTED"
    app_row.submitted_at = datetime.now(UTC)
    app_row.confirmation_ref = payload.confirmation_ref.strip()

    job = db.get(Job, app_row.job_id)
    if job is not None:
        job.status = JobStatus.USER_SUBMITTED.value

    db.add(
        AuditEvent(
            actor="user",
            action="application_user_submitted",
            entity_type="application",
            entity_id=str(app_row.id),
            metadata_json=json.dumps({"confirmation_ref": app_row.confirmation_ref}),
        )
    )
    db.commit()
    db.refresh(app_row)
    return _app_to_out(db, app_row)
