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


def test_starter_variants_seeded_and_crud(
    db_and_client: tuple[sessionmaker[Session], TestClient],
) -> None:
    _, client = db_and_client

    # 1. Starter variants seeded automatically on first GET /api/profiles
    res = client.get("/api/profiles")
    assert res.status_code == 200
    variants = res.json()
    names = [v["name"] for v in variants]
    assert names == ["Product & UX", "Software Engineering", "AI & FDE"]
    assert variants[0]["emphasis"]["themes"] == [
        "Research",
        "product thinking",
        "UX flows",
        "design systems",
        "usability",
        "accessibility",
        "shipped interfaces",
    ]
    assert variants[1]["target_titles"] == [
        "Frontend Developer",
        "Python Developer",
        "Software Engineer",
    ]
    assert variants[2]["emphasis"]["themes"] == [
        "Customer problem solving",
        "LLM integration",
        "RAG",
        "agents",
        "evaluation",
        "integrations",
        "deployment",
    ]

    # 2. Create custom variant
    create_res = client.post(
        "/api/profiles",
        json={
            "name": "Platform Systems",
            "target_titles": ["Staff Engineer", "Platform Engineer"],
            "emphasis": {"themes": ["reliability", "observability"], "ordered_fact_ids": []},
            "exclusions": {"excluded_fact_ids": [], "excluded_categories": []},
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["version"] == 1

    # 3. Update increments version
    patch_res = client.patch(
        f"/api/profiles/{created['id']}",
        json={"target_titles": ["Platform Engineer", "Distributed Systems Engineer"]},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["version"] == 2

    # 4. Delete custom variant
    del_res = client.delete(f"/api/profiles/{created['id']}")
    assert del_res.status_code == 204


def test_guard_rail_forbids_new_claims_and_unverified_facts(
    db_and_client: tuple[sessionmaker[Session], TestClient],
) -> None:
    SessionLocal, client = db_and_client

    # Seed one user_verified fact and one imported (unverified) fact
    with SessionLocal() as db:
        f_verified_1 = CareerFact(
            category="experience",
            canonical_key="experience[0].role",
            value="Senior Software Engineer",
            source_path="data/imports/p.json#$.work[0].role",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        )
        f_verified_2 = CareerFact(
            category="skill",
            canonical_key="skill[0].name",
            value="Python",
            source_path="data/imports/p.json#$.skills[0].name",
            verified_status=VerifiedStatus.USER_VERIFIED.value,
        )
        f_unverified = CareerFact(
            category="skill",
            canonical_key="skill[1].name",
            value="Rust",
            source_path="data/imports/p.json#$.skills[1].name",
            verified_status=VerifiedStatus.IMPORTED.value,
        )
        db.add_all([f_verified_1, f_verified_2, f_unverified])
        db.commit()
        db.refresh(f_verified_1)
        db.refresh(f_verified_2)
        db.refresh(f_unverified)
        v1_id = f_verified_1.id
        v2_id = f_verified_2.id
        unv_id = f_unverified.id

    # 1. Extra claim fields rejected at schema boundary (422)
    extra_res = client.post(
        "/api/profiles",
        json={
            "name": "Bad Variant",
            "target_titles": ["Engineer"],
            "claims": ["Led 50 engineers and grew revenue 300%"],
        },
    )
    assert extra_res.status_code == 422

    # 2. Unknown fact ID rejected (400)
    missing_res = client.post(
        "/api/profiles",
        json={
            "name": "Missing Fact Variant",
            "target_titles": ["Engineer"],
            "emphasis": {"themes": ["APIs"], "ordered_fact_ids": [99999]},
        },
    )
    assert missing_res.status_code == 400

    # 3. Unverified fact ID rejected (400)
    unverified_res = client.post(
        "/api/profiles",
        json={
            "name": "Unverified Fact Variant",
            "target_titles": ["Engineer"],
            "emphasis": {"themes": ["APIs"], "ordered_fact_ids": [unv_id]},
        },
    )
    assert unverified_res.status_code == 400

    # 4. Valid reordering + exclusion of user_verified facts succeeds
    ok_res = client.post(
        "/api/profiles",
        json={
            "name": "Backend Focus",
            "target_titles": ["Python Developer"],
            "emphasis": {"themes": ["APIs"], "ordered_fact_ids": [v2_id]},
            "exclusions": {"excluded_fact_ids": [v1_id], "excluded_categories": []},
        },
    )
    assert ok_res.status_code == 201
    variant_id = ok_res.json()["id"]

    resolved = client.get(f"/api/profiles/{variant_id}/resolved-facts")
    assert resolved.status_code == 200
    facts = resolved.json()["facts"]
    assert [f["id"] for f in facts] == [v2_id]
