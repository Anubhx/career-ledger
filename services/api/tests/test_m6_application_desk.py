from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base, get_db
from app.main import app
from app.models.career import CareerFact, VerifiedStatus


@pytest.fixture()
def db_and_client() -> Generator[tuple[sessionmaker[Session], TestClient], None, None]:
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine,
    )
    Base.metadata.create_all(bind=engine)

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield TestingSessionLocal, test_client
    app.dependency_overrides.clear()


def test_application_desk_guard_rails_and_approval_gate(
    db_and_client: tuple[sessionmaker[Session], TestClient],
) -> None:
    SessionLocal, client = db_and_client

    with SessionLocal() as db:
        db.add(
            CareerFact(
                category="experience",
                canonical_key="experience[0].highlight[0]",
                value="Built Python and FastAPI services for local-first document indexing.",
                source_path="data/imports/p.json#$.work[0].highlights[0]",
                verified_status=VerifiedStatus.USER_VERIFIED.value,
            )
        )
        db.commit()

    job = client.post(
        "/api/jobs/import-manual",
        json={
            "url": "https://example.com/jobs/app-1",
            "company": "Acme",
            "title": "Backend Engineer",
            "location": "Remote",
            "description": "Python FastAPI role.",
        },
    ).json()["job"]

    # 1. Draft application with screening + sensitive questions
    create_res = client.post(
        "/api/applications",
        json={
            "job_id": job["id"],
            "questions": [
                {"question": "Describe your experience with Python and FastAPI."},
                {"question": "What is your expected salary?"},
                {"question": "Are you authorized to work in the US?"},
                {"question": "Voluntary demographic self-identification: gender"},
            ],
        },
    )
    assert create_res.status_code == 201
    packet = create_res.json()
    assert packet["all_answers_approved"] is False
    answers = packet["answers"]
    assert len(answers) == 4

    screening = answers[0]
    salary = answers[1]
    legal = answers[2]
    demo = answers[3]

    # Screening question has evidence-backed draft, unapproved
    assert screening["field_class"] == "screening_question"
    assert "Python" in screening["answer"]
    assert len(screening["evidence_refs"]) >= 1
    assert screening["user_approved"] is False

    # Sensitive fields are NEVER inferred or pre-filled
    for sensitive, expected_cls in (
        (salary, "salary_notice"),
        (legal, "legal_declaration"),
        (demo, "demographic"),
    ):
        assert sensitive["field_class"] == expected_cls
        assert sensitive["answer"] == ""
        assert sensitive["evidence_refs"] == []
        assert sensitive["user_approved"] is False

    # 2. Cannot approve an empty answer
    empty_approve = client.patch(
        f"/api/applications/{packet['id']}/answers/{salary['id']}",
        json={"user_approved": True},
    )
    assert empty_approve.status_code == 400

    # 3. Cannot pass approval gate until all answers are filled & approved
    premature_gate = client.post(f"/api/applications/{packet['id']}/approve")
    assert premature_gate.status_code == 400

    # 4. User fills sensitive fields and explicitly approves every answer
    for ans_id, text in (
        (screening["id"], screening["answer"]),
        (salary["id"], "140,000 USD"),
        (legal["id"], "Yes"),
        (demo["id"], "Prefer not to say"),
    ):
        upd = client.patch(
            f"/api/applications/{packet['id']}/answers/{ans_id}",
            json={"answer": text, "user_approved": True},
        )
        assert upd.status_code == 200

    # 5. Approval gate now succeeds
    gate_res = client.post(f"/api/applications/{packet['id']}/approve")
    assert gate_res.status_code == 200
    assert gate_res.json()["status"] == "READY_FOR_REVIEW"
    assert gate_res.json()["all_answers_approved"] is True

    # 6. Mark manually submitted with confirmation reference
    sub_res = client.post(
        f"/api/applications/{packet['id']}/mark-submitted",
        json={"confirmation_ref": "ACME-CONF-991"},
    )
    assert sub_res.status_code == 200
    assert sub_res.json()["status"] == "USER_SUBMITTED"
    assert sub_res.json()["confirmation_ref"] == "ACME-CONF-991"
