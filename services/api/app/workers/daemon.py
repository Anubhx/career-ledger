import time
from datetime import UTC, datetime

from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.ops import WorkerHeartbeat
from app.services.ops import (
    WorkerGuardrailConfig,
    check_disk_space_mb,
    check_model_service_health,
    run_worker_startup_sequence,
)


def run_once(cfg: WorkerGuardrailConfig | None = None) -> None:
    with SessionLocal() as db:
        run_worker_startup_sequence(db, execute_migrations=True, cfg=cfg)


def main() -> None:
    cfg = WorkerGuardrailConfig()
    run_once(cfg)
    while True:
        with SessionLocal() as db:
            hb = db.scalars(
                select(WorkerHeartbeat).where(WorkerHeartbeat.worker_name == "default")
            ).first()
            if hb is not None:
                hb.last_heartbeat_at = datetime.now(UTC)
                hb.disk_free_mb = check_disk_space_mb()
                hb.model_service_ok = check_model_service_health()
                db.commit()
        time.sleep(30)


if __name__ == "__main__":
    main()
