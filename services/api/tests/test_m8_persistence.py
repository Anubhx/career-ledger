import sqlite3
from collections.abc import Generator
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base
from app.models.ops import QueuedJob
from app.services.ops import (
    WorkerGuardrailConfig,
    can_lease_job,
    create_backup,
    enqueue_job,
    recover_stale_leases,
    restore_backup,
    run_worker_startup_sequence,
)


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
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
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


def test_idempotency_and_stale_lease_recovery(db_session: Session) -> None:
    # 1. Idempotency: duplicate key returns existing row
    j1, created1 = enqueue_job(db_session, "disc-2026-12-08", "discovery", {"q": "swe"})
    j2, created2 = enqueue_job(db_session, "disc-2026-12-08", "discovery", {"q": "swe"})
    assert created1 is True
    assert created2 is False
    assert j1.id == j2.id

    # 2. Simulate crashed leases for discovery and final_submit
    expired_at = datetime.now(UTC) - timedelta(minutes=10)
    j1.status = "leased"
    j1.lease_owner = "crashed-worker"
    j1.lease_expires_at = expired_at

    submit_job, _ = enqueue_job(db_session, "submit-app-99", "final_submit", {"app_id": 99})
    submit_job.status = "leased"
    submit_job.lease_owner = "crashed-worker"
    submit_job.lease_expires_at = expired_at
    db_session.commit()

    # 3. Startup sequence recovers stale leases safely
    startup = run_worker_startup_sequence(db_session, execute_migrations=False)
    disk_mb = startup["disk_free_mb"]
    assert isinstance(disk_mb, int) and disk_mb > 0
    assert startup["recovered"] == {"requeued": 1, "marked_unknown": 1}

    db_session.refresh(j1)
    db_session.refresh(submit_job)
    assert j1.status == "queued"
    assert submit_job.status == "unknown_needs_user"
    assert "never auto-replayed" in (submit_job.last_error or "")

    # Re-running recovery does not change unknown_needs_user
    second = recover_stale_leases(db_session)
    assert second == {"requeued": 0, "marked_unknown": 0}


def test_worker_guardrails(db_session: Session) -> None:
    cfg = WorkerGuardrailConfig(
        pause_on_battery=True,
        quiet_start_hour=23,
        quiet_end_hour=7,
        max_concurrent_browser_sessions=1,
        max_daily_discovery_runs=1,
    )
    daytime = datetime(2026, 12, 8, 14, 0, tzinfo=UTC)
    quiet_night = datetime(2026, 12, 8, 2, 0, tzinfo=UTC)

    # Battery pause
    ok, reason = can_lease_job(db_session, "discovery", cfg, now=daytime, battery_override=True)
    assert not ok
    assert reason == "paused_on_battery"

    # Quiet hours pause
    ok, reason = can_lease_job(
        db_session, "discovery", cfg, now=quiet_night, battery_override=False
    )
    assert not ok
    assert reason == "paused_quiet_hours"

    # Max concurrent browser sessions
    b_job = QueuedJob(
        idempotency_key="bf-1",
        job_type="browser_fill",
        status="leased",
        lease_owner="w1",
        lease_expires_at=daytime + timedelta(minutes=5),
    )
    db_session.add(b_job)
    db_session.commit()

    ok, reason = can_lease_job(db_session, "browser_fill", cfg, now=daytime, battery_override=False)
    assert not ok
    assert reason == "max_concurrent_browser_sessions_reached"


def test_backup_and_tested_restore(tmp_path: Path) -> None:
    src_db = tmp_path / "source.db"
    restored_db = tmp_path / "restored.db"
    backup_dir = tmp_path / "backups"

    with sqlite3.connect(str(src_db)) as conn:
        conn.execute("CREATE TABLE career_facts (id INTEGER PRIMARY KEY, value TEXT)")
        conn.execute("INSERT INTO career_facts (value) VALUES ('Verified Python skill')")
        conn.commit()

    backup_info = create_backup(source_db_path=src_db, backup_dir=backup_dir)
    backup_file = Path(backup_info["backup_file"])
    assert backup_file.exists()

    # Simulate loss of original DB
    src_db.unlink()
    assert not src_db.exists()

    # Restore and verify actual queryable data
    restore_info = restore_backup(backup_file=backup_file, target_db_path=restored_db)
    tables = restore_info["tables"]
    assert isinstance(tables, list) and "career_facts" in tables

    with sqlite3.connect(str(restored_db)) as conn:
        rows = conn.execute("SELECT value FROM career_facts").fetchall()
        assert rows == [("Verified Python skill",)]
