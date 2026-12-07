from collections.abc import Generator
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.adapters.base import FieldClass, FormField
from app.adapters.jobs.manual_url import ManualUrlAdapter
from app.core.db import Base, get_db
from app.main import app


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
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
        yield test_client
    app.dependency_overrides.clear()


def test_adapters_default_to_manual_only_and_requires_human(
    client: TestClient,
) -> None:
    res = client.get("/api/jobs/adapters")
    assert res.status_code == 200
    adapters = res.json()
    assert len(adapters) >= 2
    assert all(a["policy_status"] == "manual_only" for a in adapters)

    manual = ManualUrlAdapter()
    assert manual.can_handle("https://example.com/jobs/123")
    assert manual.requires_human(
        FormField(name="salary", label="Expected Salary", field_class=FieldClass.SALARY_NOTICE)
    )
    assert manual.requires_human(
        FormField(name="auth", label="Work Auth", field_class=FieldClass.LEGAL_DECLARATION)
    )
    assert not manual.requires_human(
        FormField(name="email", label="Email", field_class=FieldClass.KNOWN_BASIC)
    )


def test_deduplication_preserves_linked_duplicates_and_lifecycle(
    client: TestClient,
) -> None:
    posted = "2026-12-01T10:00:00Z"

    # 1. Manual import (canonical)
    r1 = client.post(
        "/api/jobs/import-manual",
        json={
            "url": "https://boards.greenhouse.io/acme/jobs/101?utm_source=linkedin",
            "company": "Acme Corp",
            "title": "Senior Backend Engineer",
            "location": "Remote",
            "description": "Build Python APIs.",
            "source_job_id": "gh-101",
            "posted_at": posted,
        },
    )
    assert r1.status_code == 200
    b1 = r1.json()
    assert b1["deduplicated"] is False
    canonical_id = b1["job"]["id"]
    assert b1["job"]["status"] == "PARSED"

    # 2. Duplicate by canonical_url (different tracking param)
    r2 = client.post(
        "/api/jobs/import-manual",
        json={
            "url": "https://boards.greenhouse.io/acme/jobs/101?ref=newsletter",
            "company": "Acme Corp",
            "title": "Senior Backend Engineer",
            "location": "Remote",
            "description": "Build Python APIs.",
            "posted_at": posted,
        },
    )
    assert r2.status_code == 200
    b2 = r2.json()
    assert b2["deduplicated"] is True
    assert b2["matched_by"] == "canonical_url"
    assert b2["job"]["status"] == "DUPLICATE"
    assert b2["job"]["canonical_job_id"] == canonical_id

    # 3. Duplicate by normalized_key via Greenhouse feed
    r3 = client.post(
        "/api/jobs/import-feed",
        json={
            "adapter": "greenhouse_feed",
            "company_fallback": "Acme Corp",
            "items": [
                {
                    "id": "gh-101",
                    "absolute_url": "https://acme.example.com/careers/101",
                    "title": "Senior Backend Engineer",
                    "location": {"name": "Remote"},
                    "content": "Build Python APIs.",
                    "updated_at": posted,
                }
            ],
        },
    )
    # Note: manual_url has source="manual_url", greenhouse_feed has source="greenhouse_feed",
    # so it matches via normalized_key!
    assert r3.status_code == 200
    b3 = r3.json()[0]
    assert b3["deduplicated"] is True
    assert b3["matched_by"] == "normalized_key"
    assert b3["job"]["canonical_job_id"] == canonical_id

    # Detail shows both linked duplicates preserved
    detail = client.get(f"/api/jobs/{canonical_id}").json()
    assert len(detail["duplicates"]) == 2

    # 4. Lifecycle transitions
    for next_status in (
        "SCORED",
        "SAVED",
        "PREPARING",
        "READY_FOR_REVIEW",
        "USER_SUBMITTED",
        "APPLIED",
        "INTERVIEW",
        "OFFER",
    ):
        tr = client.patch(
            f"/api/jobs/{canonical_id}/status",
            json={"status": next_status},
        )
        assert tr.status_code == 200
        assert tr.json()["status"] == next_status

    # Invalid transition rejected
    bad_tr = client.patch(
        f"/api/jobs/{canonical_id}/status",
        json={"status": "DISCOVERED"},
    )
    assert bad_tr.status_code == 400


def test_expiry_refresh_marks_stale_job_expired(client: TestClient) -> None:
    old_posted = (datetime.now(UTC) - timedelta(days=45)).isoformat()
    res = client.post(
        "/api/jobs/import-manual",
        json={
            "url": "https://example.com/jobs/old-1",
            "company": "OldCo",
            "title": "Staff Engineer",
            "location": "NYC",
            "description": "Legacy role.",
            "posted_at": old_posted,
        },
    )
    assert res.status_code == 200
    job_id = res.json()["job"]["id"]

    refreshed = client.post(
        f"/api/jobs/{job_id}/refresh",
        json={"mark_expired": False},
    )
    assert refreshed.status_code == 200
    assert refreshed.json()["status"] == "EXPIRED"
