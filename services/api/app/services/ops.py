import hashlib
import json
import shutil
import sqlite3
import subprocess
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
from alembic import command
from alembic.config import Config
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, settings
from app.models.career import AuditEvent
from app.models.ops import QueuedJob, WorkerHeartbeat

BACKUPS_DIR = REPO_ROOT / "data" / "backups"
DATA_DIR = REPO_ROOT / "data"
API_DIR = REPO_ROOT / "services" / "api"


@dataclass(frozen=True)
class WorkerGuardrailConfig:
    pause_on_battery: bool = True
    quiet_start_hour: int = 23
    quiet_end_hour: int = 7
    max_concurrent_browser_sessions: int = 1
    max_daily_discovery_runs: int = 10
    min_disk_free_mb: int = 250


def run_migrations() -> None:
    alembic_ini = API_DIR / "alembic.ini"
    if alembic_ini.exists():
        cfg = Config(str(alembic_ini))
        cfg.set_main_option("script_location", str(API_DIR / "migrations"))
        command.upgrade(cfg, "head")


def check_disk_space_mb(path: Path = DATA_DIR) -> int:
    path.mkdir(parents=True, exist_ok=True)
    usage = shutil.disk_usage(str(path))
    return int(usage.free // (1024 * 1024))


def check_model_service_health() -> bool:
    try:
        with httpx.Client(timeout=2.0) as client:
            res = client.get(f"{settings.ollama_base_url.rstrip('/')}/api/tags")
            return res.status_code == 200
    except Exception:
        return False


def is_on_battery() -> bool:
    try:
        out = subprocess.check_output(
            ["pmset", "-g", "batt"],
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=2,
        )
        return "Battery Power" in out
    except Exception:
        return False


def is_in_quiet_hours(now: datetime, start_hour: int, end_hour: int) -> bool:
    h = now.hour
    if start_hour == end_hour:
        return False
    if start_hour < end_hour:
        return start_hour <= h < end_hour
    return h >= start_hour or h < end_hour


def recover_stale_leases(
    db: Session,
    now: datetime | None = None,
) -> dict[str, int]:
    """Recover expired queue leases; NEVER auto-replay a final_submit job."""
    ref_now = now or datetime.now(UTC)
    leased = list(db.scalars(select(QueuedJob).where(QueuedJob.status == "leased")).all())
    requeued = 0
    marked_unknown = 0

    for job in leased:
        if job.lease_expires_at is None:
            continue
        exp = (
            job.lease_expires_at.replace(tzinfo=UTC)
            if job.lease_expires_at.tzinfo is None
            else job.lease_expires_at
        )
        if exp > ref_now:
            continue

        if job.job_type == "final_submit":
            job.status = "unknown_needs_user"
            job.lease_owner = None
            job.lease_expires_at = None
            job.last_error = (
                "Worker restarted during final_submit. "
                "Verify submission status manually; never auto-replayed."
            )
            marked_unknown += 1
            db.add(
                AuditEvent(
                    actor="worker",
                    action="final_submit_unknown",
                    entity_type="queued_job",
                    entity_id=str(job.id),
                    metadata_json=json.dumps({"idempotency_key": job.idempotency_key}),
                )
            )
        else:
            job.status = "queued"
            job.lease_owner = None
            job.lease_expires_at = None
            requeued += 1
            db.add(
                AuditEvent(
                    actor="worker",
                    action="stale_lease_recovered",
                    entity_type="queued_job",
                    entity_id=str(job.id),
                    metadata_json=json.dumps({"idempotency_key": job.idempotency_key}),
                )
            )

    db.commit()
    return {"requeued": requeued, "marked_unknown": marked_unknown}


def enqueue_job(
    db: Session,
    idempotency_key: str,
    job_type: str,
    payload: dict[str, object] | None = None,
) -> tuple[QueuedJob, bool]:
    """Enqueue a job idempotently; returns (job, created_new)."""
    existing = db.scalars(
        select(QueuedJob).where(QueuedJob.idempotency_key == idempotency_key)
    ).first()
    if existing is not None:
        return existing, False

    row = QueuedJob(
        idempotency_key=idempotency_key,
        job_type=job_type,
        payload_json=json.dumps(payload or {}),
        status="queued",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, True


def can_lease_job(
    db: Session,
    job_type: str,
    cfg: WorkerGuardrailConfig,
    now: datetime | None = None,
    battery_override: bool | None = None,
) -> tuple[bool, str | None]:
    ref_now = now or datetime.now(UTC)

    hb = db.scalars(select(WorkerHeartbeat).where(WorkerHeartbeat.worker_name == "default")).first()
    if hb is not None and hb.paused:
        return False, "worker_paused_by_user"

    on_batt = battery_override if battery_override is not None else is_on_battery()
    if cfg.pause_on_battery and on_batt:
        return False, "paused_on_battery"

    if is_in_quiet_hours(ref_now, cfg.quiet_start_hour, cfg.quiet_end_hour):
        return False, "paused_quiet_hours"

    if job_type in {"browser_fill", "final_submit"}:
        active_browser = (
            db.scalar(
                select(func.count(QueuedJob.id)).where(
                    QueuedJob.status == "leased",
                    QueuedJob.job_type.in_(["browser_fill", "final_submit"]),
                )
            )
            or 0
        )
        if active_browser >= cfg.max_concurrent_browser_sessions:
            return False, "max_concurrent_browser_sessions_reached"

    if job_type == "discovery":
        cutoff = ref_now - timedelta(days=1)
        daily_disc = (
            db.scalar(
                select(func.count(QueuedJob.id)).where(
                    QueuedJob.job_type == "discovery",
                    QueuedJob.created_at >= cutoff,
                    QueuedJob.status != "queued",
                )
            )
            or 0
        )
        if daily_disc >= cfg.max_daily_discovery_runs:
            return False, "max_daily_discovery_runs_reached"

    return True, None


def run_worker_startup_sequence(
    db: Session,
    execute_migrations: bool = True,
    cfg: WorkerGuardrailConfig | None = None,
) -> dict[str, object]:
    """Startup sequence: migrations -> disk space -> model health -> stale-lease recovery."""
    g_cfg = cfg or WorkerGuardrailConfig()
    if execute_migrations:
        run_migrations()

    free_mb = check_disk_space_mb()
    model_ok = check_model_service_health()
    recovered = recover_stale_leases(db)

    hb = db.scalars(select(WorkerHeartbeat).where(WorkerHeartbeat.worker_name == "default")).first()
    if hb is None:
        hb = WorkerHeartbeat(worker_name="default")
        db.add(hb)

    hb.last_heartbeat_at = datetime.now(UTC)
    hb.disk_free_mb = free_mb
    hb.model_service_ok = model_ok
    if free_mb < g_cfg.min_disk_free_mb:
        hb.status = "degraded"
        hb.last_error = f"Low disk space: {free_mb} MB free"
    else:
        hb.status = "paused" if hb.paused else "ok"

    db.commit()
    db.refresh(hb)
    return {
        "disk_free_mb": free_mb,
        "model_service_ok": model_ok,
        "recovered": recovered,
        "status": hb.status,
    }


def _sqlite_path_from_url(url: str) -> Path:
    if url.startswith("sqlite:///"):
        return Path(url.removeprefix("sqlite:///"))
    raise ValueError(f"Backup only supports SQLite URLs, got: {url}")


def create_backup(
    source_db_path: Path | None = None,
    backup_dir: Path | None = None,
) -> dict[str, str]:
    src = source_db_path or _sqlite_path_from_url(settings.resolved_database_url)
    dest_dir = backup_dir or BACKUPS_DIR
    dest_dir.mkdir(parents=True, exist_ok=True)

    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    backup_file = dest_dir / f"career_ledger_{stamp}.db"

    with sqlite3.connect(str(src)) as src_conn:
        with sqlite3.connect(str(backup_file)) as dst_conn:
            src_conn.backup(dst_conn)

    digest = hashlib.sha256(backup_file.read_bytes()).hexdigest()
    manifest = backup_file.with_suffix(".sha256.json")
    manifest.write_text(
        json.dumps({"file": backup_file.name, "sha256": digest, "created_at": stamp}),
        encoding="utf-8",
    )
    return {
        "backup_file": str(backup_file),
        "checksum": digest,
        "manifest": str(manifest),
    }


def restore_backup(backup_file: Path, target_db_path: Path) -> dict[str, object]:
    """Verify backup checksum and restore SQLite database to target_db_path."""
    manifest = backup_file.with_suffix(".sha256.json")
    if manifest.exists():
        meta = json.loads(manifest.read_text(encoding="utf-8"))
        actual = hashlib.sha256(backup_file.read_bytes()).hexdigest()
        if actual != meta.get("sha256"):
            raise ValueError("Backup checksum mismatch; restore aborted.")

    target_db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(str(backup_file)) as src_conn:
        with sqlite3.connect(str(target_db_path)) as dst_conn:
            src_conn.backup(dst_conn)

    with sqlite3.connect(str(target_db_path)) as verify_conn:
        tables = [
            row[0]
            for row in verify_conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
        ]
    return {"restored_to": str(target_db_path), "tables": tables}
