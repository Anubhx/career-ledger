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


def test_explainable_match_gates_confidence_and_weights(
    db_and_client: tuple[sessionmaker[Session], TestClient],
) -> None:
    SessionLocal, client = db_and_client

    with SessionLocal() as db:
        db.add_all(
            [
                CareerFact(
                    category="skill",
                    canonical_key="skill[0].name",
                    value="Python",
                    source_path="data/imports/p.json#$.skills[0]",
                    verified_status=VerifiedStatus.USER_VERIFIED.value,
                ),
                CareerFact(
                    category="skill",
                    canonical_key="skill[1].name",
                    value="FastAPI",
                    source_path="data/imports/p.json#$.skills[1]",
                    verified_status=VerifiedStatus.USER_VERIFIED.value,
                ),
                CareerFact(
                    category="experience",
                    canonical_key="experience[0].highlight[0]",
                    value="Designed APIs and databases with Python, testing, and deployment.",
                    source_path="data/imports/p.json#$.work[0].highlights[0]",
                    verified_status=VerifiedStatus.USER_VERIFIED.value,
                ),
                CareerFact(
                    category="education",
                    canonical_key="education[0].degree",
                    value="B.S. Computer Science",
                    source_path="data/imports/p.json#$.edu[0].degree",
                    verified_status=VerifiedStatus.USER_VERIFIED.value,
                ),
            ]
        )
        db.commit()

    profiles = client.get("/api/profiles").json()
    swe = next(p for p in profiles if p["name"] == "Software Engineering")

    # 1. Complete JD -> High confidence, eligible=True, matched evidence populated
    rich_jd = (
        "Senior Software Engineer\n"
        "Location: Remote\n"
        "Responsibilities:\n"
        "- Design APIs and databases with Python and testing\n"
        "- Own deployment and maintainability\n"
        "Requirements:\n"
        "- Python\n"
        "- FastAPI\n"
        "- Kubernetes\n"
    )
    job_res = client.post(
        "/api/jobs/import-manual",
        json={
            "url": "https://example.com/jobs/swe-1",
            "company": "Acme",
            "title": "Senior Software Engineer",
            "location": "Remote",
            "description": rich_jd,
        },
    )
    assert job_res.status_code == 200
    job_id = job_res.json()["job"]["id"]

    score_res = client.post(
        "/api/matches/score",
        json={"job_id": job_id, "profile_id": swe["id"]},
    )
    assert score_res.status_code == 200
    match = score_res.json()
    assert match["eligible"] is True
    assert match["confidence_label"] == "High"
    assert match["confidence"] >= 75.0
    assert len(match["explanation"]["components"]) == 6
    assert len(match["explanation"]["matched_evidence"]) >= 2
    assert any("kubernetes" in req.lower() for req in match["explanation"]["missing_requirements"])
    assert len(match["explanation"]["assumptions"]) >= 1

    # 2. Hard eligibility gate failure is separate from fit score
    disq_res = client.post(
        "/api/matches/score",
        json={
            "job_id": job_id,
            "profile_id": swe["id"],
            "gates": {"non_negotiable_skills": ["Kubernetes"]},
        },
    )
    assert disq_res.status_code == 200
    disq = disq_res.json()
    assert disq["eligible"] is False
    assert disq["score"] == match["score"]  # score is NOT hidden/zeroed; gate is explicit
    failed_gates = [g for g in disq["explanation"]["gates"] if not g["passed"]]
    assert len(failed_gates) == 1
    assert failed_gates[0]["gate"] == "non_negotiable_skills"

    # 3. Sparse JD -> Low confidence
    sparse_job = client.post(
        "/api/jobs/import-manual",
        json={
            "url": "https://example.com/jobs/sparse-1",
            "company": "MysteryCo",
            "title": "Engineer",
            "location": "",
            "description": "Hiring now.",
        },
    ).json()["job"]

    sparse_match = client.post(
        "/api/matches/score",
        json={"job_id": sparse_job["id"], "profile_id": swe["id"]},
    ).json()
    assert sparse_match["confidence_label"] == "Low"

    # 4. Invalid weights rejected (422)
    bad_weights = client.post(
        "/api/matches/score",
        json={
            "job_id": job_id,
            "profile_id": swe["id"],
            "weights": {
                "skills": 0.9,
                "responsibilities": 0.9,
                "experience_fit": 0.1,
                "location_mode": 0.1,
                "domain_relevance": 0.1,
                "compensation": 0.1,
            },
        },
    )
    assert bad_weights.status_code == 422
