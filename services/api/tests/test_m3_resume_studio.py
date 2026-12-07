import hashlib
import json
from collections.abc import Generator

import pytest
from docx import Document
from fastapi.testclient import TestClient
from pypdf import PdfReader
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import REPO_ROOT
from app.core.db import Base, get_db
from app.main import app
from app.models.career import CareerFact, VerifiedStatus
from app.models.resume import Resume
from app.schemas.resume import ParsedJobDescription, StructuredResumePlan
from app.services import resume_pipeline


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


def _seed_golden_facts(SessionLocal: sessionmaker[Session]) -> None:
    facts = [
        CareerFact(
            category="identity",
            canonical_key="identity.name",
            value="Ada Lovelace",
            source_path="data/imports/golden.json#$.basics.name",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="identity",
            canonical_key="identity.location",
            value="London, UK",
            source_path="data/imports/golden.json#$.basics.location",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="summary",
            canonical_key="summary.text",
            value="Systems engineer building deterministic APIs and accessible interfaces.",
            source_path="data/imports/golden.json#$.basics.summary",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="skill",
            canonical_key="skill[0].name",
            value="Python",
            source_path="data/imports/golden.json#$.skills[0].name",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="skill",
            canonical_key="skill[1].name",
            value="FastAPI",
            source_path="data/imports/golden.json#$.skills[1].name",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="skill",
            canonical_key="skill[2].name",
            value="Information Architecture",
            source_path="data/imports/golden.json#$.skills[2].name",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="skill",
            canonical_key="skill[3].name",
            value="Affinity Mapping",
            source_path="data/imports/golden.json#$.skills[3].name",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="experience",
            canonical_key="experience[0].company",
            value="Analytical Engine Co",
            source_path="data/imports/golden.json#$.work[0].company",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="experience",
            canonical_key="experience[0].role",
            value="Backend Engineer",
            source_path="data/imports/golden.json#$.work[0].role",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="experience",
            canonical_key="experience[0].start_date",
            value="2021-03",
            source_path="data/imports/golden.json#$.work[0].start_date",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="experience",
            canonical_key="experience[0].end_date",
            value="2024-06",
            source_path="data/imports/golden.json#$.work[0].end_date",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="experience",
            canonical_key="experience[0].highlight[0]",
            value="Built Python and FastAPI services for local-first document indexing.",
            source_path="data/imports/golden.json#$.work[0].highlights[0]",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="education",
            canonical_key="education[0].institution",
            value="University of London",
            source_path="data/imports/golden.json#$.education[0].institution",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
        CareerFact(
            category="education",
            canonical_key="education[0].degree",
            value="B.S. Mathematics",
            source_path="data/imports/golden.json#$.education[0].degree",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        ),
    ]
    with SessionLocal() as db:
        db.add_all(facts)
        db.commit()


def test_golden_resume_generation_docx_and_pdf(
    db_and_client: tuple[sessionmaker[Session], TestClient],
) -> None:
    SessionLocal, client = db_and_client
    _seed_golden_facts(SessionLocal)

    variants = client.get("/api/profiles").json()
    swe = next(v for v in variants if v["name"] == "Software Engineering")
    ux = next(v for v in variants if v["name"] == "Product & UX")

    jd_text = (
        "Role: Senior Backend Engineer\n"
        "Location: Remote\n"
        "Requirements:\n"
        "- Python and FastAPI APIs\n"
        "- SQL databases and testing\n"
    )

    generated_paths = []
    try:
        for variant in (swe, ux):
            res = client.post(
                "/api/resumes/generate",
                json={
                    "variant_id": variant["id"],
                    "job_description": jd_text,
                    "company_name": "Acme",
                    "formats": ["docx", "pdf"],
                    "use_ai_rewrite": False,
                },
            )
            assert res.status_code == 200
            body = res.json()
            assert body["validation"]["passed"] is True
            assert body["validation"]["errors"] == []
            assert body["pdf_check"]["passed"] is True
            assert body["pdf_check"]["page_count"] <= 2
            assert len(body["plan"]["projects"]) <= 3
            assert len(body["resumes"]) == 2

            for r in body["resumes"]:
                full_path = REPO_ROOT / r["file_path"]
                generated_paths.append(full_path)
                assert full_path.exists()
                actual_sha = hashlib.sha256(full_path.read_bytes()).hexdigest()
                assert actual_sha == r["checksum"]
                prov = json.loads(r["provenance_json"])
                assert len(prov["traced_fact_ids"]) >= 8

                if r["format"] == "docx":
                    doc = Document(str(full_path))
                    docx_text = "\n".join(p.text for p in doc.paragraphs)
                    assert "Ada Lovelace" in docx_text
                    assert "Analytical Engine Co" in docx_text
                    assert "2021-03" in docx_text
                    assert "2024-06" in docx_text
                else:
                    reader = PdfReader(str(full_path))
                    pdf_text = "\n".join(p.extract_text() or "" for p in reader.pages)
                    assert "ada lovelace" in pdf_text.lower()
                    assert "Analytical Engine Co" in pdf_text
                    assert "University of London" in pdf_text
                    assert len(reader.pages) == 1
    finally:
        for p in generated_paths:
            if p.exists():
                p.unlink()


def test_validation_fails_loudly_on_invented_metric_or_date(
    db_and_client: tuple[sessionmaker[Session], TestClient],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    SessionLocal, client = db_and_client
    _seed_golden_facts(SessionLocal)

    variants = client.get("/api/profiles").json()
    swe = next(v for v in variants if v["name"] == "Software Engineering")

    def dishonest_rewriter(
        plan: StructuredResumePlan,
        parsed_jd: ParsedJobDescription,
        facts_by_id: dict[int, CareerFact],
        use_ai: bool = False,
    ) -> tuple[StructuredResumePlan, str]:
        tampered = plan.model_copy(deep=True)
        # Inject an invented percentage and year not present in career_facts
        tampered.experience[0].bullets[
            0
        ].text = "Built Python services reducing latency by 85% in 2026."
        return tampered, "tampered-test-model"

    monkeypatch.setattr(
        resume_pipeline,
        "rewrite_plan_controlled",
        dishonest_rewriter,
    )

    res = client.post(
        "/api/resumes/generate",
        json={
            "variant_id": swe["id"],
            "job_description": "Role: Backend Engineer\nRequirements: Python, FastAPI",
            "company_name": "EvilCorp",
            "formats": ["docx", "pdf"],
            "use_ai_rewrite": True,
        },
    )
    assert res.status_code == 422
    detail = res.json()["detail"]
    assert "Claim validation failed" in detail["message"]
    assert any("85%" in err or "2026" in err for err in detail["errors"])

    # Ensure no resume row was persisted
    with SessionLocal() as db:
        assert db.query(Resume).count() == 0
