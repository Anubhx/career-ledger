import json
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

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


def test_import_preview_commit_conflict_and_rollback(
    client: TestClient,
    tmp_path: Path,
) -> None:
    original_payload = {
        "basics": {"name": "Ada Lovelace", "location": "London"},
        "work": [{"company": "Analytical Engine Lab", "role": "Lead Mathematician"}],
        "custom_unmapped_field": "Keep this flagged as unresolved",
    }
    original_bytes = json.dumps(original_payload).encode("utf-8")
    source_file = tmp_path / "profile.json"
    source_file.write_bytes(original_bytes)

    # 1. Preview import
    with source_file.open("rb") as f:
        preview_res = client.post(
            "/api/imports/preview",
            files={"file": ("profile.json", f, "application/json")},
        )
    assert preview_res.status_code == 200
    preview = preview_res.json()
    assert preview["total_fields"] == 5
    assert preview["mapped_count"] == 4
    assert preview["unresolved_count"] == 1
    assert preview["conflict_count"] == 0

    # Original file is never mutated
    assert source_file.read_bytes() == original_bytes

    unresolved = [item for item in preview["items"] if item["mapping_status"] == "unresolved"]
    assert len(unresolved) == 1
    assert unresolved[0]["source_path"].endswith("$.custom_unmapped_field")

    # 2. Commit mapped items (skipping unresolved)
    decisions = [
        {
            "source_path": item["source_path"],
            "value": item["value"],
            "category": item["category"],
            "canonical_key": item["canonical_key"],
            "action": "skip" if item["mapping_status"] == "unresolved" else "commit",
        }
        for item in preview["items"]
    ]
    commit_res = client.post(
        "/api/imports/commit",
        json={"staged_file": preview["staged_file"], "decisions": decisions},
    )
    assert commit_res.status_code == 200
    committed = commit_res.json()
    assert committed["created_count"] == 4
    assert committed["skipped_count"] == 1

    # 3. Verify facts list
    facts_res = client.get("/api/facts")
    assert facts_res.status_code == 200
    facts_data = facts_res.json()
    assert len(facts_data["items"]) == 4
    assert facts_data["counts"]["imported"] == 4

    # 4. Import conflicting value for identity.location
    conflict_payload = {
        "basics": {"name": "Ada Lovelace", "location": "Somerset"},
    }
    conflict_preview_res = client.post(
        "/api/imports/preview",
        files={
            "file": (
                "profile_v2.json",
                json.dumps(conflict_payload).encode("utf-8"),
                "application/json",
            )
        },
    )
    assert conflict_preview_res.status_code == 200
    c_preview = conflict_preview_res.json()
    assert c_preview["duplicate_count"] == 1
    assert c_preview["conflict_count"] == 1

    c_decisions = [
        {
            "source_path": item["source_path"],
            "value": item["value"],
            "category": item["category"],
            "canonical_key": item["canonical_key"],
            "action": "skip" if item["mapping_status"] == "duplicate" else "commit",
        }
        for item in c_preview["items"]
    ]
    c_commit_res = client.post(
        "/api/imports/commit",
        json={"staged_file": c_preview["staged_file"], "decisions": c_decisions},
    )
    assert c_commit_res.status_code == 200
    assert c_commit_res.json()["conflict_count"] == 1

    # Both London and Somerset must be preserved with needs_review
    conflict_facts = client.get("/api/facts?conflicts_only=true").json()["items"]
    assert len(conflict_facts) == 2
    values = {f["value"] for f in conflict_facts}
    assert values == {"London", "Somerset"}
    assert all(f["verified_status"] == "needs_review" for f in conflict_facts)
    group_id = conflict_facts[0]["conflict_group_id"]
    assert group_id is not None

    # 5. Explicitly resolve conflict
    london = next(f for f in conflict_facts if f["value"] == "London")
    somerset = next(f for f in conflict_facts if f["value"] == "Somerset")
    resolve_res = client.post(
        f"/api/facts/conflicts/{group_id}/resolve",
        json={
            "verified_fact_ids": [london["id"]],
            "rejected_fact_ids": [somerset["id"]],
            "reason": "London is primary residence",
        },
    )
    assert resolve_res.status_code == 200
    resolved = {f["id"]: f for f in resolve_res.json()}
    assert resolved[london["id"]]["verified_status"] == "user_verified"
    assert resolved[somerset["id"]]["verified_status"] == "rejected"
    assert resolved[london["id"]]["conflict_group_id"] is None

    # 6. Manual edit + rollback
    edit_res = client.patch(
        f"/api/facts/{london['id']}",
        json={"value": "London, UK", "reason": "Add country"},
    )
    assert edit_res.status_code == 200
    assert edit_res.json()["value"] == "London, UK"

    detail = client.get(f"/api/facts/{london['id']}").json()
    update_event = next(e for e in detail["audit_events"] if e["action"] == "update")
    rb_res = client.post(f"/api/facts/{london['id']}/rollback/{update_event['id']}")
    assert rb_res.status_code == 200
    assert rb_res.json()["value"] == "London"
