from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.ops import QueuedJob, WorkerHeartbeat
from app.services.ops import (
    check_disk_space_mb,
    create_backup,
)

router = APIRouter(prefix="/api/ops", tags=["ops"])
DbSession = Annotated[Session, Depends(get_db)]


class OpsHealthOut(BaseModel):
    worker_status: str
    paused: bool
    last_heartbeat_at: datetime | None
    last_sync_at: datetime | None
    queue_depth: int
    unknown_submit_count: int
    last_error: str | None
    disk_free_mb: int
    model_service_ok: bool


@router.get("/health", response_model=OpsHealthOut)
def get_ops_health(db: DbSession) -> OpsHealthOut:
    hb = db.scalars(select(WorkerHeartbeat).where(WorkerHeartbeat.worker_name == "default")).first()
    queue_depth = (
        db.scalar(
            select(func.count(QueuedJob.id)).where(QueuedJob.status.in_(["queued", "leased"]))
        )
        or 0
    )
    unknown_count = (
        db.scalar(select(func.count(QueuedJob.id)).where(QueuedJob.status == "unknown_needs_user"))
        or 0
    )

    if hb is None:
        return OpsHealthOut(
            worker_status="ok",
            paused=False,
            last_heartbeat_at=None,
            last_sync_at=None,
            queue_depth=queue_depth,
            unknown_submit_count=unknown_count,
            last_error=None,
            disk_free_mb=check_disk_space_mb(),
            model_service_ok=False,
        )

    return OpsHealthOut(
        worker_status=hb.status,
        paused=hb.paused,
        last_heartbeat_at=hb.last_heartbeat_at,
        last_sync_at=hb.last_sync_at,
        queue_depth=queue_depth,
        unknown_submit_count=unknown_count,
        last_error=hb.last_error,
        disk_free_mb=hb.disk_free_mb,
        model_service_ok=hb.model_service_ok,
    )


@router.post("/worker/pause", response_model=OpsHealthOut)
def pause_worker(db: DbSession) -> OpsHealthOut:
    hb = db.scalars(select(WorkerHeartbeat).where(WorkerHeartbeat.worker_name == "default")).first()
    if hb is None:
        hb = WorkerHeartbeat(worker_name="default", paused=True, status="paused")
        db.add(hb)
    else:
        hb.paused = True
        hb.status = "paused"
    db.commit()
    return get_ops_health(db)


@router.post("/worker/resume", response_model=OpsHealthOut)
def resume_worker(db: DbSession) -> OpsHealthOut:
    hb = db.scalars(select(WorkerHeartbeat).where(WorkerHeartbeat.worker_name == "default")).first()
    if hb is None:
        hb = WorkerHeartbeat(worker_name="default", paused=False, status="ok")
        db.add(hb)
    else:
        hb.paused = False
        hb.status = "ok"
    db.commit()
    return get_ops_health(db)


@router.post("/backup")
def trigger_backup() -> dict[str, str]:
    return create_backup()
