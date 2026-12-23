"""Public demo: made-up data in a throwaway folder, with uploads and automation off."""

import shutil
from pathlib import Path

SEED_DIR = Path(__file__).resolve().parent.parent / "demo"

# Each of these would store a visitor's own file, drive a browser, or write outside the database.
BLOCKED_PREFIXES = ("/api/imports/", "/api/automation/", "/api/ops/backup")


def seed_demo_data(root: Path, seed: Path = SEED_DIR) -> None:
    """Copy the seed into `root` on a fresh server. An existing copy is left alone."""
    database = root / "data" / "demo.db"
    if database.exists():
        return
    database.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(seed / "resumes", root / "data" / "resumes", dirs_exist_ok=True)
    shutil.copy2(seed / "seed.db", database)
