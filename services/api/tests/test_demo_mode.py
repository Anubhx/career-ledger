from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import demo
from app.core.config import settings
from app.main import app


@pytest.mark.parametrize(
    "path",
    ["/api/imports/preview", "/api/imports/commit", "/api/automation/fill", "/api/ops/backup"],
)
def test_demo_switches_off_uploads_and_automation(
    path: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "demo_mode", True)
    response = TestClient(app).post(path, json={})
    assert response.status_code == 403
    assert "demo" in response.json()["detail"]


def test_local_mode_leaves_them_on(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "demo_mode", False)
    assert TestClient(app).post("/api/automation/fill", json={}).status_code == 422


def test_seed_is_copied_once_and_never_overwritten(tmp_path: Path) -> None:
    seed, root = tmp_path / "seed", tmp_path / "root"
    (seed / "resumes").mkdir(parents=True)
    (seed / "seed.db").write_bytes(b"first")
    (seed / "resumes" / "a.pdf").write_bytes(b"pdf")
    demo.seed_demo_data(root, seed)
    assert (root / "data" / "demo.db").read_bytes() == b"first"
    assert (root / "data" / "resumes" / "a.pdf").exists()
    (root / "data" / "demo.db").write_bytes(b"changed")
    demo.seed_demo_data(root, seed)
    assert (root / "data" / "demo.db").read_bytes() == b"changed"


def test_shipped_seed_holds_only_the_made_up_person() -> None:
    import sqlite3

    with sqlite3.connect(demo.SEED_DIR / "seed.db") as db:
        names = db.execute("select value from career_facts where canonical_key='identity.name'")
        assert [row[0] for row in names] == ["Maya Lin"]
